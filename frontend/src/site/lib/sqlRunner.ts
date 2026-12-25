import type { ExecuteResult, ResultDiagnosis, SubmitResult } from "../../types";
import { compareResults, diagnoseResults, normalizeCell, rowDiff, type ColumnTypes, type OrderKey } from "./resultCompare";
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
  /** PostgreSQL type id of each column (`fields[].dataTypeID`), when the driver reports it: the grader compares by column type. */
  types?: (number | undefined)[];
}

/**
 * Run SQL inside a transaction that is always rolled back, so a stray
 * DELETE or DROP never damages the visitor's in-browser copy of Northwind.
 */
export async function runRaw(db: SqlDb, sql: string, opts: RunOptions = {}): Promise<RawResult> {
  // One wrapped transaction at a time per database (stage 3 QA). Two callers on the same connection, for example the visualizer
  // still stepping while Submit grades, otherwise interleave their BEGIN / setup / ROLLBACK: the grader's hidden rows then meet
  // rows another run inserted ("duplicate key value violates unique constraint"), and a correct answer fails at random.
  // Across tabs too (stage 3, S18): tabs on one dataset share one PGlite connection, so the lock is a Web Lock there (withTxLock).
  return withTxLock(db, async (tx) => {
    if (opts.signal?.aborted) throw new RunCancelled();
    return runRawNow(tx, sql, opts);
  }, { signal: opts.signal, fresh: true });
}

/* ───────────── the transaction lock: in this tab, and across tabs that share one connection ───────────── */

const txLocks = new WeakMap<object, Promise<void>>();

/** The part of the Web Locks API the runner uses (`navigator.locks`); tests pass a shared mock to simulate several tabs. */
export interface TxLockManager {
  request<T>(name: string, options: { mode: "exclusive"; signal?: AbortSignal; ifAvailable?: boolean }, callback: (lock?: unknown) => Promise<T>): Promise<T>;
}

interface SharedConnection {
  /** Web Lock name, the same in every tab that reaches this connection (`sqlp-tx-<dataset>`). */
  name: string;
  /** The handle the lock holder uses: same connection, no lock of its own (calling the locked handle inside would deadlock). */
  inner: SqlDb;
  /** Rejects when this tab throws the connection away (worker killed): a holder waiting on it gives the lock back. */
  closed?: Promise<never>;
}

const shared = new WeakMap<object, SharedConnection>();
let lockOverride: TxLockManager | null | undefined;

/**
 * Declare that `outer` reaches a connection other tabs may share (browserDb: one PGlite worker per dataset, elected across tabs).
 * Every transaction on it then holds the Web Lock `name` for its whole BEGIN … ROLLBACK, and the holder works on `inner`.
 */
export function shareConnection(outer: SqlDb, conn: SharedConnection): void {
  shared.set(outer, conn);
}

/** Tests: replace `navigator.locks` (null = none, undefined = the real one). */
export function setTxLockManager(m: TxLockManager | null | undefined): void {
  lockOverride = m;
}

function lockManager(): TxLockManager | null {
  if (lockOverride !== undefined) return lockOverride;
  const nav = (globalThis as { navigator?: { locks?: TxLockManager } }).navigator;
  return nav?.locks ?? null;
}

/**
 * Run `fn` holding the database's transaction lock; `fn` gets the handle to use while holding it.
 * - Shared connection with Web Locks: an exclusive Web Lock per dataset, so tabs never interleave. A tab that closed mid-transaction
 *   leaves the transaction open on the shared connection; with `fresh` (callers that open their own transaction) the holder first
 *   ends it (a plain WARNING when there is none). Single statements do not, so a caller's own BEGIN … COMMIT is left alone.
 * - Otherwise (node, no Web Locks): the in-tab queue, as before.
 * Cancellation: an aborted signal while waiting for the Web Lock gives up the request (RunCancelled); nothing was sent.
 */
export async function withTxLock<T>(db: SqlDb, fn: (tx: SqlDb) => Promise<T>, opts: { signal?: AbortSignal; fresh?: boolean } = {}): Promise<T> {
  const conn = shared.get(db);
  const locks = conn ? lockManager() : null;
  if (conn && locks) {
    if (opts.signal?.aborted) throw new RunCancelled();
    try {
      return await locks.request(conn.name, { mode: "exclusive", ...(opts.signal ? { signal: opts.signal } : {}) }, async () => {
        const work = (async () => {
          if (opts.fresh) await conn.inner.exec("ROLLBACK");
          return fn(conn.inner);
        })();
        return conn.closed ? Promise.race([work, conn.closed]) : work;
      });
    } catch (err) {
      if (opts.signal?.aborted && (err as { name?: string })?.name === "AbortError") throw new RunCancelled();
      throw err;
    }
  }
  const prev = txLocks.get(db) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => { release = r; });
  txLocks.set(db, prev.then(() => mine));
  txPending.set(db, (txPending.get(db) ?? 0) + 1);
  try {
    await prev;
    return await fn(conn?.inner ?? db);
  } finally {
    txPending.set(db, (txPending.get(db) ?? 1) - 1);
    release();
  }
}

/** In-tab queue only: callers holding or waiting for the lock (so `tryWithTxLock` can tell "free" without waiting). */
const txPending = new WeakMap<object, number>();
const LOCK_BUSY = Symbol("lock-busy");

/**
 * Like `withTxLock`, but never waits: when the lock is held or requested (in this tab, or by another tab through the Web Lock), it
 * resolves to `{ ran: false }` at once and `fn` is not called. For background work that must never delay a learner's Run (the
 * editor's pre-run check, lib/prepareCheck.ts). The holder gets the unlocked inner handle, as in `withTxLock`.
 */
export async function tryWithTxLock<T>(db: SqlDb, fn: (tx: SqlDb) => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
  const conn = shared.get(db);
  const locks = conn ? lockManager() : null;
  if (conn && locks) {
    const out = await locks.request(conn.name, { mode: "exclusive", ifAvailable: true }, async (lock) => {
      if (!lock) return LOCK_BUSY;
      const work = fn(conn.inner);
      return conn.closed ? Promise.race([work, conn.closed]) : work;
    });
    return out === LOCK_BUSY ? { ran: false } : { ran: true, value: out as T };
  }
  if ((txPending.get(db) ?? 0) > 0) return { ran: false };
  return { ran: true, value: await withTxLock(db, fn) };
}

/** Unique per run (tab id + counter): a cursor or savepoint name can never meet one left open by another tab or run. */
const TAB_ID = Math.random().toString(36).slice(2, 8);
let runNo = 0;
export function uniqueName(base: string): string {
  return `${base}_${TAB_ID}_${++runNo}`;
}

const NO_POSITION = Number.MAX_SAFE_INTEGER;

/**
 * True when `sql` is one plain query a cursor can read: a single SELECT / WITH / VALUES / TABLE statement with no data-modifying
 * CTE and no SELECT INTO (PostgreSQL refuses both in DECLARE). Lexical on purpose (sync, no parser chunk): a false "no" only
 * means the old path is used (no row cap), and PostgreSQL itself refuses a cursor over anything else.
 * Strings, comments and quoted identifiers are blanked first. INTO is reserved, so any bare INTO is SELECT INTO (or INSERT INTO);
 * INSERT / UPDATE / DELETE / MERGE are unreserved (a column may be named "update"), so only a CTE body that starts with one counts.
 */
export function cursorable(sql: string): boolean {
  const s = stripComments(sql).trim().replace(/;\s*$/, "");
  if (!s || s.includes(";")) return false;
  if (!/^\(*\s*(select|with|values|table)\b/i.test(s)) return false;
  if (/\binto\b/i.test(s)) return false;
  return !/\bas\s+(not\s+)?(materialized\s+)?\(\s*(insert|update|delete|merge)\b/i.test(s);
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
  const CURSOR = uniqueName("__df_cap");
  const SP = `${CURSOR}_sp`;
  // Plan for the whole result, as a plain query would (a cursor otherwise optimises for the first 10%).
  const declare = `SET LOCAL cursor_tuple_fraction = 1.0;\nDECLARE ${CURSOR} NO SCROLL CURSOR FOR\n`;
  await db.exec(`SAVEPOINT ${SP}`);
  try {
    await db.exec(`${declare}${body}`);
  } catch {
    // The statement could not be declared as a cursor (or has a parse error): undo and let the plain path run it, so its error and
    // position are exactly what PostgreSQL reports for the learner's own text.
    await db.exec(`ROLLBACK TO SAVEPOINT ${SP}`);
    return null;
  }
  // The query runs at FETCH time. A position PostgreSQL reports then is in the cursor's source text (the DECLARE string), so it
  // is shifted back by the DECLARE prefix to point into the learner's SQL (runtime errors usually carry none).
  const [res] = await exec(db, `FETCH FORWARD ${max + 1} FROM ${CURSOR}`, declare.length, "array");
  await db.exec(`CLOSE ${CURSOR}`);
  const rows = res.rows as unknown[][];
  const truncated = rows.length > max;
  let rowCount: number | undefined = truncated ? undefined : rows.length;
  if (truncated && countAll) {
    const [c] = await exec(db, `SELECT count(*) FROM (\n${body}\n) AS __df_n`, NO_POSITION, "array");
    rowCount = Number((c.rows as unknown[][])[0]?.[0]);
  }
  await db.exec(`RELEASE SAVEPOINT ${SP}`);
  return { columns: res.fields.map((f) => f.name), types: res.fields.map((f) => f.dataTypeID), rows: truncated ? rows.slice(0, max) : rows, truncated, rowCount };
}

/**
 * True for a failure of the engine rather than of the learner's SQL: the worker died or was reset, wasm trapped or ran out of
 * memory (a runaway CROSS JOIN), the run was cancelled. PostgreSQL's own errors are not: in process they carry a SQLSTATE `code`;
 * through the worker RPC only the message survives, so those are told apart by the engine-failure patterns below.
 * submit() rethrows these, so the caller shows a runtime error and does not count a (wrong) attempt (PracticePanel: CLIENT).
 */
export function isRuntimeFailure(err: unknown): boolean {
  if (err instanceof RunCancelled) return true;
  if (!(err instanceof Error)) return true;
  if (err instanceof PolicyRefusal) return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return false;
  if (["RuntimeError", "RangeError", "AbortError", "InternalError"].includes(err.name)) return true;
  return /database (was )?restarted|leader changed|worker|terminated|unreachable|memory access out of bounds|out of memory|allocation failed|aborted\(|is closed|has been closed/i.test(err.message);
}

/** The capability policy check (no database involved): throws PolicyRefusal; returns whether the transaction must be READ ONLY. */
async function policyCheck(sql: string, opts: RunOptions): Promise<boolean> {
  let readOnly = Boolean(opts.readOnly);
  if (opts.policy) {
    const { checkSqlPolicy, levelOf } = await import("../workspace/adapters/sql/policy");
    const verdict = await checkSqlPolicy(sql, opts.policy);
    readOnly ||= levelOf(opts.policy) === "read-only";
    if (!verdict.allowed) {
      // A statement that starts with a word no SQL command starts with (SELEC 1) is a typo: PostgreSQL rejects it as a syntax
      // error, so say that rather than "changes data". It is still refused here; nothing is sent to the database.
      const typo = await unknownCommandWord(sql);
      if (typo) throw typo;
      throw new PolicyRefusal(verdict.reasons, levelOf(opts.policy) === "read-only");
    }
  }
  return readOnly;
}

/** Words a PostgreSQL statement can start with (its grammar's top-level commands). Anything else is a syntax error at that word. */
const COMMAND_WORDS = new Set([
  "abort", "alter", "analyse", "analyze", "begin", "call", "checkpoint", "close", "cluster", "comment", "commit", "copy", "create",
  "deallocate", "declare", "delete", "discard", "do", "drop", "end", "execute", "explain", "fetch", "grant", "import", "insert", "listen",
  "load", "lock", "merge", "move", "notify", "prepare", "reassign", "refresh", "reindex", "release", "reset", "revoke", "rollback",
  "savepoint", "security", "select", "set", "show", "start", "table", "truncate", "unlisten", "update", "vacuum", "values", "with",
]);

/**
 * PostgreSQL's own syntax error for the first statement that starts with a word no command starts with (e.g. `SELEC 1`), with
 * SQLSTATE 42601 and the word's 1-based position; null when every statement starts like a command (or the text cannot be read).
 */
export async function unknownCommandWord(sql: string): Promise<Error | null> {
  const { lex, splitStatements } = await import("../workspace/adapters/sql/lexer");
  const lx = lex(sql);
  if (lx.error) return null;
  for (const statement of splitStatements(lx.tokens)) {
    const first = statement[0];
    if (!first || (first.kind === "punct" && first.text === "(")) continue;
    if (first.kind === "word" && COMMAND_WORDS.has(first.text)) continue;
    const err = new Error(`syntax error at or near "${sql.slice(first.start, first.end)}"`) as Error & { code: string; position: number };
    err.code = "42601";
    err.position = first.start + 1;
    return err;
  }
  return null;
}

async function runRawNow(db: SqlDb, sql: string, opts: RunOptions): Promise<RawResult> {
  // The capability policy comes before the first statement of any kind reaches the database.
  const readOnly = await policyCheck(sql, opts);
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
      types: last ? last.fields.map((f) => f.dataTypeID) : [],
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

/**
 * The SQL with comments removed and every string literal, quoted identifier and dollar-quoted body blanked ('' / ""), for the
 * lexical checks above (transaction control, cursorable). One left-to-right pass, so whichever token starts first wins: a '--'
 * inside a string is string text, and a quote inside a comment is comment text (audit AR-F: comments were stripped before
 * strings, so `SELECT '--'; COMMIT` hid its COMMIT). Function bodies ($$ … $$) contain BEGIN/END of their own; they are blanked.
 */
export function stripComments(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    const next = sql[i + 1];
    if (c === "-" && next === "-") {
      const eol = sql.indexOf("\n", i);
      i = eol < 0 ? n : eol;
      out += " ";
    } else if (c === "/" && next === "*") {
      // Block comments nest in PostgreSQL.
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") { depth++; i += 2; }
        else if (sql[i] === "*" && sql[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      out += " ";
    } else if (c === "'") {
      // E'…' allows backslash escapes; a doubled quote is a quote in every string form.
      const escapes = /[eE]/.test(sql[i - 1] ?? "") && !/[\w$]/.test(sql[i - 2] ?? "");
      i++;
      while (i < n) {
        if (escapes && sql[i] === "\\") { i += 2; continue; }
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      out += "''";
    } else if (c === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"') {
          if (sql[i + 1] === '"') { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      out += '""';
    } else if (c === "$" && !/[\w$]/.test(sql[i - 1] ?? "")) {
      const tag = /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i, i + 64))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        i = end < 0 ? n : end + tag.length;
        out += "''";
      } else {
        out += c;
        i++;
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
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
export const HIDDEN_ROWS_BASE = `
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

/**
 * The full hidden test (audit R04): HIDDEN_ROWS_BASE plus rows that tell apart answers the visible data cannot.
 * Explicit ids far above the data's own (90+), so sequences and INSERT exercises are untouched.
 * - outer joins: an empty category (90), two suppliers with no products (90, 91), a shipper with no orders (90),
 *   a product with no category and no supplier (79), an order with no customer (90003), a German customer with no orders (ZZBER)
 *   and a French one (ZZTIE)
 * - ties: two customers share the top revenue (ZZEDG and ZZTOP, 20000.00 each), two products of category 91 tie for its best
 *   product (80, 81: 400.00 each), and employee 90's two customers tie (18971.00 each)
 * The no-customer order has no order lines on purpose: revenue without a customer makes "total revenue" mean two things (all
 * lines, or customers' lines), and correct answers to share-of-total or average questions would then disagree.
 * - set operators (UNION vs UNION ALL): a second customer with ZZEDG's contact and city (ZZTIE), duplicate supplier rows, a shipper named
 *   like a supplier, a category named like a product
 * A reference that cannot run on these rows (a constraint they break; none in the bank today) is graded on HIDDEN_ROWS_BASE
 * instead: see hiddenCheck().
 */
export const HIDDEN_ROWS = `${HIDDEN_ROWS_BASE}
INSERT INTO categories (category_id, category_name, description) VALUES
  (90, 'Loose Leaf', 'New range, no products listed yet'),
  (91, 'Tasting Sets', 'Two sampler sets');
INSERT INTO suppliers (supplier_id, company_name, contact_name, contact_title, address, city, region, postal_code, country, phone) VALUES
  (90, 'Idle Supply Co', 'Ivo Lind', 'Owner', '3 Dock Road', 'Bergen', NULL, '5003', 'Norway', '55-30-0090'),
  (91, 'Idle Supply Co', 'Ivo Lind', 'Owner', '3 Dock Road', 'Bergen', NULL, '5003', 'Norway', '55-30-0090');
INSERT INTO shippers (shipper_id, company_name, phone) VALUES
  (90, 'Idle Supply Co', '(503) 555-0190');
INSERT INTO customers (customer_id, company_name, contact_name, contact_title, address, city, region, postal_code, country, phone) VALUES
  ('ZZTIE', 'Tie Break SARL', 'Rae Moss', 'Owner', '7 Quai Test', 'Lyon', NULL, '69002', 'France', '04-7212-0003'),
  ('ZZTOP', 'Top Tier AB', 'Lena Ek', 'Purchasing Manager', '4 Testgatan', 'Stockholm', NULL, '111 20', 'Sweden', '08-555-0005'),
  ('ZZBER', 'Idle Berlin GmbH', 'Uwe Brandt', 'Owner', '5 Teststrasse', 'Berlin', NULL, '10115', 'Germany', '030-0000004');
INSERT INTO employees (employee_id, last_name, first_name, title, title_of_courtesy, birth_date, hire_date, address, city, region, postal_code, country, home_phone, reports_to) VALUES
  (90, 'Hale', 'Robin', 'Sales Representative', 'Mx.', '1990-04-02', '1998-10-01', '2 Test Lane', 'London', NULL, 'EC1 1AA', 'UK', '(71) 555-0090', 2);
INSERT INTO products (product_id, product_name, supplier_id, category_id, quantity_per_unit, unit_price, units_in_stock, units_on_order, reorder_level, discontinued) VALUES
  (79, 'Loose Leaf', NULL, NULL, '1 kg bag', 229.00, 4, 0, 0, false),
  (80, 'Tasting Set Green', 1, 91, '6 tins', 400.00, 10, 0, 2, false),
  (81, 'Tasting Set Black', 1, 91, '6 tins', 400.00, 10, 0, 2, false);
INSERT INTO orders (order_id, customer_id, employee_id, order_date, required_date, shipped_date, ship_via, freight, ship_name, ship_address, ship_city, ship_region, ship_postal_code, ship_country) VALUES
  (90003, NULL, NULL, '1998-12-29', '1999-01-26', '1999-01-05', 1, 30.00, 'Walk-in sale', '1 Counter St', 'Lyon', NULL, '69001', 'France'),
  (90004, 'ZZTOP', 3, '1998-12-29', '1999-01-26', '1999-01-05', 2, 25.00, 'Top Tier AB', '4 Testgatan', 'Stockholm', NULL, '111 20', 'Sweden'),
  (90005, 'ZZEDG', 90, '1998-12-29', '1999-01-26', NULL, 3, 5.00, 'Edge Analytics Co', '1 Rue Test', 'Lyon', NULL, '69001', 'France'),
  (90006, 'ZZTOP', 90, '1998-12-29', '1999-01-26', NULL, 3, 5.00, 'Top Tier AB', '4 Testgatan', 'Stockholm', NULL, '111 20', 'Sweden');
INSERT INTO order_details (order_id, product_id, unit_price, quantity, discount) VALUES
  (90004, 79, 229.00, 1, 0), (90004, 80, 500.00, 1, 0.2), (90004, 81, 400.00, 1, 0),
  (90005, 79, 18971.00, 1, 0),
  (90006, 79, 18971.00, 1, 0);
`;

/** Hidden data to grade on instead when the reference itself cannot run on a fuller set (a constraint the extra rows break). */
const HIDDEN_FALLBACK = new Map<string, string>([[HIDDEN_ROWS, HIDDEN_ROWS_BASE]]);

const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * The diagnosis when the learner's rows were cut at expected + 1: only that prefix is known, so it says so, and names repeated
 * rows when the prefix already has some (UNION ALL for UNION, or a fan-out join).
 */
/**
 * How many of the learner's rows submit reads (audit AR-D): bounded, so a runaway CROSS JOIN stops inside the database instead of
 * freezing the page, but roomy enough (10x the expected count + 100) that a fan-out join or UNION ALL is still read whole and
 * diagnosed. The verdict needs only expected + 1; the rest serves the diagnosis.
 */
export function gradeRowCap(expected: number): number {
  return Math.max(expected + 1, Math.min(expected * 10 + 100, expected + 50_000));
}

function rowLimitDiagnosis(expected: number, prefix: unknown[][], types?: (number | undefined)[]): ResultDiagnosis[] {
  const keys = prefix.map((r) => JSON.stringify(r.map((v, i) => normalizeCell(v, types?.[i]))));
  const repeats = keys.length - new Set(keys).size;
  const out: ResultDiagnosis[] = [];
  if (repeats) {
    out.push({
      kind: "duplicates",
      message: `Rows repeat in your result (${repeats} repeat(s) in the first ${prefix.length} rows) — UNION ALL keeps duplicates that UNION removes, a join may be multiplying rows (fan-out), or DISTINCT is missing.`,
    });
  }
  out.push({
    kind: "row_limit",
    message: `Your query returns more than ${prefix.length} rows where ${expected} are expected, so the grader stopped reading there — a join condition may be missing (an accidental CROSS JOIN multiplies rows), or a filter is.`,
  });
  return out;
}

/**
 * Grade `userSql` against `referenceSql`. The reference runs first (it is trusted), so the learner's query is read only up to
 * gradeRowCap(expected count) rows (audit AR-D): a runaway CROSS JOIN stops inside the database instead of freezing the page.
 * A wrong result carries `diagnosis` (why the rows differ; resultCompare.diagnoseResults), whose messages also lead `feedback`.
 */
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
  // A refused statement is refused before anything (even the reference) reaches the database.
  try {
    await policyCheck(userSql, opts);
  } catch (err) {
    if (err instanceof PolicyRefusal) return fail("This statement is not allowed in this exercise.", err.reasons);
    // A typo in the first word (SELEC 1) is reported as PostgreSQL's syntax error, the same verdict as any query that errors.
    if (!isRuntimeFailure(err)) return fail("Your query has an error.", [err instanceof Error ? err.message : String(err)]);
    throw err;
  }

  const expected = await runRaw(db, referenceSql);
  let user: RawResult;
  let userMs: number | undefined;
  try {
    const t0 = clock();
    user = await runRaw(db, userSql, { ...opts, maxRows: gradeRowCap(expected.rows.length) });
    userMs = Math.round((clock() - t0) * 10) / 10;
  } catch (err) {
    if (err instanceof PolicyRefusal) return fail("This statement is not allowed in this exercise.", err.reasons);
    // The engine failed, not the SQL: no verdict (the caller shows a runtime error and counts no attempt).
    if (isRuntimeFailure(err)) throw err;
    return fail("Your query has an error.", [err instanceof Error ? err.message : String(err)]);
  }
  const types: ColumnTypes = { user: user.types, expected: expected.types };
  const cmp = compareResults(user.columns, user.rows, expected.columns, expected.rows, sortRequired, orderBy, types);
  // Hidden test: the same comparison on data the learner hasn't seen. Only after the visible check passes.
  if (cmp.match && hiddenRows) {
    const hidden = await hiddenCheck(db, userSql, referenceSql, hiddenRows, sortRequired, orderBy, opts);
    if (hidden) return { ...hidden, execution_time_ms: userMs };
  }
  if (cmp.match) {
    return { correct: true, message: cmp.message, execution_time_ms: userMs, feedback: cmp.feedback, your_row_count: cmp.yourRowCount, expected_row_count: cmp.expectedRowCount, level_changed: false, diff: null };
  }
  const truncated = Boolean(user.truncated);
  const diagnosis = truncated ? rowLimitDiagnosis(expected.rows.length, user.rows, user.types) : diagnoseResults(user.columns, user.rows, expected.columns, expected.rows, types);
  // compareResults already says "the order is not right" in its own words; the diagnosis line would repeat it.
  const lead = diagnosis.filter((d) => !(d.kind === "order" && cmp.feedback.some((f) => /order/i.test(f))));
  const feedback = truncated
    ? [...lead.map((d) => d.message), `Expected result: ${expected.rows.length} rows`]
    : [...lead.map((d) => d.message), ...cmp.feedback];
  return {
    correct: false,
    message: cmp.message,
    execution_time_ms: userMs,
    // Specific, result-derived reasons first; the generic checklist after.
    feedback,
    your_row_count: cmp.yourRowCount,
    expected_row_count: cmp.expectedRowCount,
    level_changed: false,
    diff: user.columns.length === expected.columns.length ? { columns: expected.columns, ...rowDiff(user.rows, expected.rows, 5, types) } : null,
    diagnosis,
    ...(truncated ? { rows_truncated: true } : {}),
  };
}

/** The hidden test: null when it passes (or cannot run for the reference), otherwise the failing result. */
async function hiddenCheck(
  db: SqlDb,
  userSql: string,
  referenceSql: string,
  hiddenRows: string,
  sortRequired: boolean,
  orderBy: OrderKey[] | null,
  opts: Pick<RunOptions, "policy">,
): Promise<SubmitResult | null> {
  // The reference is trusted: when it cannot run on the hidden rows, the next smaller set is used; with none left there is no hidden test.
  let rows: string | undefined = hiddenRows;
  let he: RawResult | null = null;
  while (rows && !he) {
    try {
      he = await runRaw(db, `${rows};\n${referenceSql}`);
    } catch (err) {
      // Only a PostgreSQL error (a constraint the extra rows break) moves to the smaller set; an engine failure is no verdict at all,
      // never a silent pass.
      if (isRuntimeFailure(err)) throw err;
      rows = HIDDEN_FALLBACK.get(rows);
    }
  }
  if (!he || !rows) return null;
  let hu: RawResult;
  try {
    // The learner's run keeps the policy (hidden rows are trusted setup, then the transaction is narrowed).
    hu = await runRaw(db, userSql, { ...opts, setup: rows, maxRows: gradeRowCap(he.rows.length) });
  } catch (err) {
    if (isRuntimeFailure(err)) throw err;
    return { correct: false, message: "Your query errors on the hidden test data.", feedback: [err instanceof Error ? err.message : String(err)], level_changed: false };
  }
  const types: ColumnTypes = { user: hu.types, expected: he.types };
  const h = compareResults(hu.columns, hu.rows, he.columns, he.rows, sortRequired, orderBy, types);
  if (h.match) return null;
  const diagnosis = hu.truncated ? rowLimitDiagnosis(he.rows.length, hu.rows, hu.types) : diagnoseResults(hu.columns, hu.rows, he.columns, he.rows, types);
  return {
    correct: false,
    message: "Matches the sample data, but fails a hidden test case.",
    feedback: [
      ...diagnosis.map((d, i) => (i === 0 ? `On the hidden test data: ${d.message}` : d.message)),
      "Your query gives a different result on hidden test data (new rows the reference handles).",
      "Check for hard-coded values (ids, dates, names), assumptions about ties, and rows that have no match in a join.",
    ],
    hidden_failed: true,
    level_changed: false,
    diagnosis,
  };
}
