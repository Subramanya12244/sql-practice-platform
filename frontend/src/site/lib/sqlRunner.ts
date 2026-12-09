import type { ExecuteResult, SubmitResult } from "../../types";
import { compareResults, diagnose, rowDiff, type OrderKey } from "./resultCompare";
import { classifyError } from "./diagnostics";
import type { PolicyOption } from "../workspace/adapters/sql/policy";

/** The subset of PGlite / PGliteWorker this module uses. */
export interface SqlDb {
  exec(
    sql: string,
    options?: { rowMode?: "array" | "object" },
  ): Promise<{ rows: unknown[]; fields: { name: string; dataTypeID?: number }[] }[]>;
  /** Extended-protocol query with bound parameters (PGlite and PGliteWorker both have it). Optional: only the stage batch uses it. */
  query?(
    sql: string,
    params?: unknown[],
    options?: { rowMode?: "array" | "object" },
  ): Promise<{ rows: unknown[]; fields: { name: string; dataTypeID?: number }[] }>;
}

export const MAX_DISPLAY_ROWS = 1000;

/**
 * Optional capability policy (additive: callers that pass nothing behave exactly as before, e.g. the Playground).
 * With a policy the SQL is checked by `checkSqlPolicy` (workspace/adapters/sql/policy.ts) BEFORE anything is sent to the database,
 * and a "read-only" policy also opens the transaction READ ONLY, so PostgreSQL itself refuses writes.
 */
export interface RunOptions {
  policy?: PolicyOption;
  /** Trusted setup SQL (the hidden test rows). Not checked; it runs before the transaction is narrowed to READ ONLY. */
  setup?: string;
  /**
   * Row cap applied inside the database (additive, sqlviz stage 2): a single plain query is read through a cursor, so at most
   * `maxRows` + 1 rows ever leave the worker. The result then says `truncated`, and `rowCount` is exact when `countAll` is set
   * (one `SELECT count(*)` over the same query, same transaction). Statements that are not one plain query run as before.
   */
  maxRows?: number;
  countAll?: boolean;
  /** Cancellation: checked after the per-database lock is acquired; an aborted run sends nothing to the database. */
  signal?: AbortSignal;
  /** Open the transaction READ ONLY even without a policy (plain EXPLAIN in Plan Mode: PostgreSQL then refuses any write). */
  readOnly?: boolean;
}

/** Thrown when a run was cancelled (stale visualization) before it reached the database. */
export class RunCancelled extends Error {
  constructor() {
    super("Cancelled: a newer run replaced this one.");
    this.name = "RunCancelled";
  }
}

/**
 * PostgreSQL's error `position` (1-based, in the text that was sent). The PGlite worker RPC only forwards `message`, so the worker
 * appends the position as a marker (pglite.worker.ts) and this strips it again; an in-process PGlite error already has `position`.
 */
export const PG_POSITION_MARKER = "\n@@df-pg-position=";
/** Remove every position marker (and its number) from a text: for messages that bypassed decodeDbError. */
export function stripPositionMarker(text: string): string {
  return text.split(PG_POSITION_MARKER).map((part, i) => (i === 0 ? part : part.replace(/^\d+/, ""))).join("");
}

export function decodeDbError(err: unknown, shift = 0): unknown {
  if (!(err instanceof Error)) return err;
  const at = err.message.indexOf(PG_POSITION_MARKER);
  let pos = Number((err as { position?: string | number }).position) || undefined;
  if (at >= 0) {
    pos = Number(err.message.slice(at + PG_POSITION_MARKER.length)) || pos;
    err.message = err.message.slice(0, at);
  }
  if (err.stack?.includes(PG_POSITION_MARKER)) err.stack = stripPositionMarker(err.stack);
  if (pos !== undefined) {
    const p = pos - shift;
    (err as { position?: number }).position = p > 0 ? p : undefined;
  }
  return err;
}

/** The statement was refused by the policy; nothing was sent to the database. */
export class PolicyRefusal extends Error {
  constructor(public reasons: string[], public readOnly: boolean) {
    super(reasons.join(" "));
    this.name = "PolicyRefusal";
  }
}

interface RawResult {
  columns: string[];
  rows: unknown[][];
  /** Set only with `maxRows`: more rows existed than were fetched. */
  truncated?: boolean;
  /** Set only with `maxRows`: the exact number of rows (with `countAll`, or when not truncated). */
  rowCount?: number;
}

/**
 * Run SQL inside a transaction that is always rolled back, so a stray
 * DELETE or DROP never damages the visitor's in-browser copy of Northwind.
 */
export async function runRaw(db: SqlDb, sql: string, opts: RunOptions = {}): Promise<RawResult> {
  // One wrapped transaction at a time per database (stage 3 QA). Two callers on the same connection, for example the visualizer
  // still stepping while Submit grades, otherwise interleave their BEGIN / setup / ROLLBACK: the grader's hidden rows then meet
  // rows another run inserted ("duplicate key value violates unique constraint"), and a correct answer fails at random.
  const prev = txLocks.get(db) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => { release = r; });
  txLocks.set(db, prev.then(() => mine));
  await prev;
  try {
    if (opts.signal?.aborted) throw new RunCancelled();
    return await runRawNow(db, sql, opts);
  } finally {
    release();
  }
}

const txLocks = new WeakMap<object, Promise<void>>();

/** Run `fn` holding the same per-database lock as `runRaw` (the stage batch uses it so it never interleaves with a run or a submit). */
export async function withTxLock<T>(db: SqlDb, fn: () => Promise<T>): Promise<T> {
  const prev = txLocks.get(db) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => { release = r; });
  txLocks.set(db, prev.then(() => mine));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

const CURSOR = "__df_cap";
const NO_POSITION = Number.MAX_SAFE_INTEGER;
const CURSOR_PREFIX = `DECLARE ${CURSOR} NO SCROLL CURSOR FOR\n`;

/**
 * True when `sql` is one plain query a cursor can read: a single SELECT / WITH / VALUES / TABLE statement with no data-changing
 * keyword and no SELECT INTO (PostgreSQL refuses both in DECLARE). Lexical on purpose (sync, no parser chunk): a false "no" only
 * means the old path is used, and PostgreSQL itself refuses a cursor over anything else.
 */
export function cursorable(sql: string): boolean {
  const s = stripComments(sql).replace(/"(?:[^"]|"")*"/g, '""').trim().replace(/;\s*$/, "");
  if (!s || s.includes(";")) return false;
  if (!/^\(*\s*(select|with|values|table)\b/i.test(s)) return false;
  return !/\b(insert|update|delete|merge|into|copy|call|do)\b/i.test(s);
}

async function exec(db: SqlDb, sql: string, shift = 0, rowMode?: "array") {
  try {
    return await db.exec(sql, rowMode ? { rowMode } : undefined);
  } catch (err) {
    throw decodeDbError(err, shift);
  }
}

/** Read a plain query through a cursor: at most `max` + 1 rows are fetched. Runs inside the caller's transaction. */
async function capped(db: SqlDb, sql: string, max: number, countAll: boolean): Promise<RawResult | null> {
  const body = sql.replace(/\s*;\s*$/, "");
  await db.exec("SAVEPOINT __df_cap_sp");
  try {
    // Plan for the whole result, as a plain query would (a cursor otherwise optimises for the first 10%).
    await db.exec(`SET LOCAL cursor_tuple_fraction = 1.0;\n${CURSOR_PREFIX}${body}`);
  } catch {
    // The statement could not be declared as a cursor (or has a parse error): undo and let the plain path run it, so its error and
    // position are exactly what PostgreSQL reports for the learner's own text.
    await db.exec("ROLLBACK TO SAVEPOINT __df_cap_sp");
    return null;
  }
  // A position reported while fetching would point into the FETCH text, not the learner's: drop it.
  const [res] = await exec(db, `FETCH FORWARD ${max + 1} FROM ${CURSOR}`, NO_POSITION, "array");
  await db.exec(`CLOSE ${CURSOR}`);
  const rows = res.rows as unknown[][];
  const truncated = rows.length > max;
  let rowCount: number | undefined = truncated ? undefined : rows.length;
  if (truncated && countAll) {
    const [c] = await exec(db, `SELECT count(*) FROM (\n${body}\n) AS __df_n`, NO_POSITION, "array");
    rowCount = Number((c.rows as unknown[][])[0]?.[0]);
  }
  await db.exec("RELEASE SAVEPOINT __df_cap_sp");
  return { columns: res.fields.map((f) => f.name), rows: truncated ? rows.slice(0, max) : rows, truncated, rowCount };
}

async function runRawNow(db: SqlDb, sql: string, opts: RunOptions): Promise<RawResult> {
  // The capability policy comes before the first statement of any kind reaches the database.
  let readOnly = Boolean(opts.readOnly);
  if (opts.policy) {
    const { checkSqlPolicy, levelOf } = await import("../workspace/adapters/sql/policy");
    const verdict = await checkSqlPolicy(sql, opts.policy);
    readOnly ||= levelOf(opts.policy) === "read-only";
    if (!verdict.allowed) throw new PolicyRefusal(verdict.reasons, levelOf(opts.policy) === "read-only");
  }
  // Savepoints are fine inside the wrapper; a statement that would end it is not.
  // Only statement starts count, so ON COMMIT DROP or a column named "end" is fine.
  if (/(^|;)\s*(commit|begin|start\s+transaction|abort|end|rollback(?!\s+(transaction\s+|work\s+)?to\b))\b/i.test(stripComments(sql))) {
    throw new Error("Transaction control statements are not allowed here.");
  }
  // Sequences ignore ROLLBACK; snapshot them so an INSERT doesn't shift ids for the next run.
  const [seqs] = await db.exec("SELECT schemaname, sequencename, last_value FROM pg_sequences", { rowMode: "array" });
  await db.exec("BEGIN");
  try {
    // Read-only exercises: PostgreSQL is the second layer. The trusted setup (hidden rows) runs first, then the transaction is narrowed.
    if (opts.setup) await db.exec(opts.setup);
    if (readOnly) await db.exec("SET TRANSACTION READ ONLY");
    if (opts.maxRows !== undefined && cursorable(sql)) {
      const r = await capped(db, sql, opts.maxRows, Boolean(opts.countAll));
      if (r) return r;
    }
    const results = await exec(db, sql, 0, "array");
    const last = [...results].reverse().find((r) => r.fields.length > 0) ?? results[results.length - 1];
    return {
      columns: last ? last.fields.map((f) => f.name) : [],
      rows: last ? (last.rows as unknown[][]) : [],
    };
  } finally {
    await db.exec("ROLLBACK");
    const restore = (seqs?.rows as [string, string, string | null][] | undefined ?? [])
      .map(([schema, name, last]) => {
        const seq = `'${schema.replace(/'/g, "''")}.${name.replace(/'/g, "''")}'`;
        return last === null ? `SELECT setval(${seq}, 1, false)` : `SELECT setval(${seq}, ${Number(last)}, true)`;
      })
      .join(";");
    if (restore) await db.exec(restore);
  }
}

function stripComments(sql: string): string {
  // Function bodies ($$ … $$ or $tag$ … $tag$) contain BEGIN/END of their own; they aren't transaction control.
  return sql
    .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, "''")
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/'(?:[^']|'')*'/g, "''");
}

/**
 * Errors from the worker lose PostgreSQL's `position`. Recover it only when the message names a
 * quoted identifier that appears exactly once in the SQL as a whole word; otherwise return null
 * (no marker beats a wrong marker).
 */
export function errorPositionFromMessage(sql: string, message: string): number | null {
  const name = message.match(/"([^"]{1,63})"/)?.[1];
  if (!name) return null;
  const re = new RegExp(`(?<![\\w."])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w"])`, "gi");
  const hits = [...sql.matchAll(re)];
  return hits.length === 1 ? hits[0].index! + 1 : null;
}

export async function execute(db: SqlDb, sql: string, opts: RunOptions = {}): Promise<ExecuteResult> {
  if (!sql.trim()) {
    return { success: false, columns: [], rows: [], error_type: "EMPTY", message: "Write a query first." };
  }
  const started = performance.now();
  try {
    // The display cap is applied in the database (cursor) for a plain query; the count stays exact.
    const { columns, rows, truncated, rowCount } = await runRaw(db, sql, { maxRows: MAX_DISPLAY_ROWS, countAll: true, ...opts });
    return {
      success: true,
      columns,
      rows: rows.slice(0, MAX_DISPLAY_ROWS),
      row_count: rowCount ?? rows.length,
      truncated: truncated ?? rows.length > MAX_DISPLAY_ROWS,
      execution_time_ms: Math.round(performance.now() - started),
    };
  } catch (err) {
    if (err instanceof PolicyRefusal) {
      return { success: false, columns: [], rows: [], error_type: err.readOnly ? "READ_ONLY" : "SQL_POLICY", message: err.message, execution_time_ms: Math.round(performance.now() - started) };
    }
    if (err instanceof RunCancelled) {
      return { success: false, columns: [], rows: [], error_type: "CANCELLED", message: err.message, execution_time_ms: 0 };
    }
    classifyError(err, "SQL_ENGINE_ERROR", "sql_practice");
    return {
      success: false,
      columns: [],
      rows: [],
      error_type: "SQL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      error_position: Number((err as { position?: string | number }).position) || errorPositionFromMessage(sql, err instanceof Error ? err.message : String(err)),
      execution_time_ms: Math.round(performance.now() - started),
    };
  }
}

/**
 * Hidden test data, added inside the same rolled-back transaction as the graded query. It follows the
 * dataset's own patterns (region is always NULL; some orders aren't shipped) and adds:
 * - a customer with two orders on a new latest date (ties; anything hard-coded to "latest" breaks)
 * - a customer with no orders (inner vs outer join)
 * - a product with zero stock
 * Northwind only: other datasets skip the hidden check.
 */
export const HIDDEN_ROWS = `
INSERT INTO customers (customer_id, company_name, contact_name, contact_title, address, city, region, postal_code, country, phone) VALUES
  ('ZZEDG', 'Edge Analytics Co', 'Rae Moss', 'Owner', '1 Rue Test', 'Lyon', NULL, '69001', 'France', '04-7212-0001'),
  ('ZZQUI', 'Quiet Trading Ltd', 'Ola Berg', 'Sales Manager', '9 Fjord Gate', 'Oslo', NULL, '0150', 'Norway', '22-11-0002');
INSERT INTO products (product_id, product_name, supplier_id, category_id, quantity_per_unit, unit_price, units_in_stock, units_on_order, reorder_level, discontinued) VALUES
  (78, 'Edge Tea Blend', 1, 1, '10 boxes x 20 bags', 18.00, 0, 10, 5, false);
INSERT INTO orders (order_id, customer_id, employee_id, order_date, required_date, shipped_date, ship_via, freight, ship_name, ship_address, ship_city, ship_region, ship_postal_code, ship_country) VALUES
  (90001, 'ZZEDG', 3, '1998-12-30', '1999-01-27', NULL, 2, 48.50, 'Edge Analytics Co', '1 Rue Test', 'Lyon', NULL, '69001', 'France'),
  (90002, 'ZZEDG', 3, '1998-12-30', '1999-01-27', '1999-01-04', 1, 12.00, 'Edge Analytics Co', '1 Rue Test', 'Lyon', NULL, '69001', 'France');
INSERT INTO order_details (order_id, product_id, unit_price, quantity, discount) VALUES
  (90001, 11, 21.00, 30, 0), (90001, 42, 14.00, 15, 0.1), (90002, 72, 34.80, 5, 0), (90002, 78, 18.00, 2, 0);
`;

export async function submit(
  db: SqlDb,
  userSql: string,
  referenceSql: string,
  sortRequired: boolean,
  orderBy: OrderKey[] | null = null,
  hiddenRows: string | null = null,
  opts: Pick<RunOptions, "policy"> = {},
): Promise<SubmitResult> {
  const fail = (message: string, feedback: string[] = []): SubmitResult => ({
    correct: false,
    message,
    feedback,
    level_changed: false,
  });
  if (!userSql.trim()) return fail("Write a query first.");

  let user: RawResult;
  let userMs: number | undefined;
  try {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    user = await runRaw(db, userSql, opts);
    userMs = Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10;
  } catch (err) {
    if (err instanceof PolicyRefusal) return fail("This statement is not allowed in this exercise.", err.reasons);
    return fail("Your query has an error.", [err instanceof Error ? err.message : String(err)]);
  }
  const expected = await runRaw(db, referenceSql);
  const cmp = compareResults(user.columns, user.rows, expected.columns, expected.rows, sortRequired, orderBy);
  // Hidden test: the same comparison on data the learner hasn't seen. Only after the visible check passes.
  if (cmp.match && hiddenRows) {
    try {
      // The learner's run keeps the policy (hidden rows are trusted setup, then the transaction is narrowed); the reference is trusted.
      const [hu, he] = [await runRaw(db, userSql, { ...opts, setup: hiddenRows }), await runRaw(db, `${hiddenRows};\n${referenceSql}`)];
      const h = compareResults(hu.columns, hu.rows, he.columns, he.rows, sortRequired, orderBy);
      if (!h.match) {
        return {
          correct: false,
          message: "Matches the sample data, but fails a hidden test case.",
          execution_time_ms: userMs,
          feedback: [
            "Your query gives a different result on hidden test data (new rows the reference handles).",
            "Check for hard-coded values (ids, dates, names), assumptions about ties, and rows that have no match in a join.",
          ],
          hidden_failed: true,
          level_changed: false,
        };
      }
    } catch (err) {
      return fail("Your query errors on the hidden test data.", [err instanceof Error ? err.message : String(err)]);
    }
  }
  return {
    correct: cmp.match,
    message: cmp.message,
    execution_time_ms: userMs,
    // Specific, result-derived reasons first; the generic checklist after.
    feedback: cmp.match ? cmp.feedback : [...diagnose(user.columns, user.rows, expected.columns, expected.rows), ...cmp.feedback],
    your_row_count: cmp.yourRowCount,
    expected_row_count: cmp.expectedRowCount,
    level_changed: false,
    diff:
      !cmp.match && user.columns.length === expected.columns.length
        ? { columns: expected.columns, ...rowDiff(user.rows, expected.rows) }
        : null,
  };
}
