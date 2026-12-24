/**
 * The stage batch (C_AUDIT §4 "X"): every derived stage query of one visualization runs in ONE transaction that is
 * READ ONLY and always rolled back, with a SAVEPOINT per stage so a failing stage does not abort the others.
 *
 * Why one transaction: all stages see one snapshot, and stable functions (now(), current_date, current_timestamp) keep one value
 * for the whole visualization, so their stages are as exact as any other. Why READ ONLY: PostgreSQL itself refuses any write a
 * stage could contain (nextval included), so no sequence snapshot is needed.
 *
 * Rows are read through a cursor (`DECLARE … NO SCROLL CURSOR`): at most `maxRows` + 1 rows leave the database, the result says
 * `truncated`, and the exact count is one `SELECT count(*)` over the same query in the same savepoint. PostgreSQL refuses a cursor
 * over a data-changing statement, a third layer after the policy check and READ ONLY.
 *
 * Cancellation: the batch checks its AbortSignal before every stage. An aborted batch issues nothing more, rolls back and releases
 * the per-database lock (shared with sqlRunner.runRaw, so it never interleaves with a run or a submit). A statement already running
 * cannot be interrupted inside wasm; browserDb's budget kills the worker for that.
 */
import { RunCancelled, decodeDbError, uniqueName, withTxLock, type SqlDb } from "../../sqlRunner";

export interface BatchItem {
  /** Caller's id for the item (the stage id). */
  key: string;
  /** One plain query (SELECT / WITH / VALUES / TABLE). Anything else is refused without being sent. */
  sql: string;
  /** Bound parameters ($1, $2 …), e.g. outer-row values for a correlated subquery. Needs `SqlDb.query`. */
  params?: unknown[];
  /** Rows to return at most. */
  maxRows: number;
  /** Also return the exact row count when there are more than `maxRows` rows. */
  count?: boolean;
  /** Count at most this many rows (default COUNT_CAP); above it the count is unknown (`rowCount` null, `countCapped`). */
  countCap?: number;
}

/**
 * Counting stops after this many rows (R13): a stage that reads a recursive CTE with no stop condition (the learner's query
 * ends with LIMIT) would otherwise count forever. The rows themselves come through the cursor, which is lazy.
 */
export const COUNT_CAP = 100_000;

export interface BatchColumn {
  name: string;
  /** PostgreSQL type name (format_type), or null when unknown. */
  type: string | null;
}

export type BatchOutcome =
  | { ok: true; key: string; columns: BatchColumn[]; rows: unknown[][]; truncated: boolean; rowCount: number | null; elapsedMs: number; countCapped?: boolean }
  | { ok: false; key: string; error: { message: string; position?: number }; elapsedMs: number; cancelled?: boolean; refused?: boolean };

export interface BatchOptions {
  signal?: AbortSignal;
  /** Called as each item finishes (lets the caller stream results and keep partial results on a budget timeout). */
  onItem?: (index: number, outcome: BatchOutcome) => void;
  /**
   * Second round in the SAME transaction (same snapshot, same now()): items that depend on the first round's results, e.g. one
   * correlated-subquery evaluation per sampled outer row. Their outcomes follow the first round's, in order.
   */
  followUp?: (first: BatchOutcome[]) => BatchItem[];
}

/**
 * True when `sql` is one plain query (SELECT, WITH, VALUES or TABLE) with no data-changing statement inside it.
 * Keywords are checked where a STATEMENT can start (the beginning, or a CTE body), not as words anywhere: an output column
 * named `copy` or `update` is an identifier, not a statement (VZ-L). COPY, CALL and DO cannot occur inside a query at all.
 * `INTO` is a reserved word, so a bare INTO can only be SELECT … INTO. Strings, quoted identifiers, dollar quotes and comments
 * are blanked first. READ ONLY and the cursor refuse writes anyway; this check only avoids sending them.
 */
export function plainStageQuery(sql: string): boolean {
  const s = sql
    .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, "''")
    .replace(/--.*$/gm, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .trim()
    .replace(/;\s*$/, "");
  if (!s || s.includes(";")) return false;
  if (!/^\(*\s*(select|with|values|table)\b/i.test(s)) return false;
  // A data-changing statement can only sit in a CTE body: `name AS [NOT] [MATERIALIZED] (INSERT|UPDATE|DELETE|MERGE …)`.
  if (/\bas\s*(?:not\s+)?(?:materialized\s*)?\(\s*(insert\s+into|update\b|delete\s+from|merge\s+into)/i.test(s)) return false;
  return !/\binto\b/i.test(s);
}

const NO_POSITION = Number.MAX_SAFE_INTEGER;
const typeNames = new WeakMap<object, Map<number, string>>();

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const cancelled = (key: string): BatchOutcome => ({ ok: false, key, error: { message: "Cancelled: a newer visualization replaced this one." }, elapsedMs: 0, cancelled: true });

async function q(db: SqlDb, sql: string, params: unknown[] | undefined, shift: number) {
  try {
    if (params?.length) {
      if (!db.query) throw new Error("This database handle cannot bind parameters.");
      return await db.query(sql, params, { rowMode: "array" });
    }
    const res = await db.exec(sql, { rowMode: "array" });
    return res[res.length - 1];
  } catch (err) {
    throw decodeDbError(err, shift);
  }
}

async function types(db: SqlDb): Promise<Map<number, string>> {
  let m = typeNames.get(db);
  if (m) return m;
  m = new Map();
  const [r] = await db.exec("SELECT oid::int, format_type(oid, NULL) FROM pg_type", { rowMode: "array" });
  for (const [oid, name] of r.rows as [number, string][]) m.set(Number(oid), name);
  typeNames.set(db, m);
  return m;
}

/** Run the items in one READ ONLY, rolled-back transaction. Results are in item order. */
export async function runBatch(db: SqlDb, items: BatchItem[], opts: BatchOptions = {}): Promise<BatchOutcome[]> {
  const out: BatchOutcome[] = [];
  const done = (i: number, o: BatchOutcome) => { out[i] = o; opts.onItem?.(i, o); };
  if (opts.signal?.aborted) { items.forEach((it, i) => done(i, cancelled(it.key))); return out; }
  try {
    return await withTxLock(db, (tx) => runLocked(tx, items, opts, out, done), { signal: opts.signal, fresh: true });
  } catch (err) {
    // Aborted while waiting for the (cross-tab) lock: nothing was sent.
    if (!(err instanceof RunCancelled)) throw err;
    items.forEach((it, i) => { if (!out[i]) done(i, cancelled(it.key)); });
    return out;
  }
}

/** The batch itself, on the handle the lock holder uses. Cursor and savepoint names are unique per batch (defence in depth). */
async function runLocked(db: SqlDb, items: BatchItem[], opts: BatchOptions, out: BatchOutcome[], done: (i: number, o: BatchOutcome) => void): Promise<BatchOutcome[]> {
  {
    if (opts.signal?.aborted) { items.forEach((it, i) => done(i, cancelled(it.key))); return out; }
    const CURSOR = uniqueName("__df_stage");
    const SP = `${CURSOR}_sp`;
    const PREFIX = `DECLARE ${CURSOR} NO SCROLL CURSOR FOR\n`;
    const names = await types(db);
    await db.exec("BEGIN");
    try {
      await db.exec("SET TRANSACTION READ ONLY");
      const all = [...items];
      let round2 = false;
      for (let i = 0; ; i++) {
        if (i === items.length && !round2) {
          round2 = true;
          if (opts.followUp && !opts.signal?.aborted) all.push(...opts.followUp(out.slice(0, items.length)));
        }
        if (i >= all.length) break;
        const it = all[i];
        if (opts.signal?.aborted) { done(i, cancelled(it.key)); continue; }
        const t0 = now();
        if (!plainStageQuery(it.sql)) {
          done(i, { ok: false, key: it.key, error: { message: "Not run: a stage must be one plain query (SELECT, WITH, VALUES or TABLE)." }, elapsedMs: 0, refused: true });
          continue;
        }
        const body = it.sql.replace(/\s*;\s*$/, ""); // start kept, so an error position maps back into it.sql
        await db.exec(`SAVEPOINT ${SP}`);
        try {
          await db.exec("SET LOCAL cursor_tuple_fraction = 1.0");
          await q(db, `${PREFIX}${body}`, it.params, PREFIX.length);
          const res = await q(db, `FETCH FORWARD ${it.maxRows + 1} FROM ${CURSOR}`, undefined, NO_POSITION);
          await db.exec(`CLOSE ${CURSOR}`);
          const rows = res.rows as unknown[][];
          const truncated = rows.length > it.maxRows;
          let rowCount: number | null = truncated ? null : rows.length;
          let countCapped = false;
          if (truncated && it.count) {
            const cap = it.countCap ?? COUNT_CAP;
            const c = await q(db, `SELECT count(*) FROM (SELECT 1 FROM (\n${body}\n) AS __df_n LIMIT ${cap + 1}) AS __df_c`, it.params, NO_POSITION);
            const n = Number((c.rows as unknown[][])[0]?.[0]);
            if (n > cap) countCapped = true;
            else rowCount = n;
          }
          await db.exec(`RELEASE SAVEPOINT ${SP}`);
          done(i, {
            ok: true,
            key: it.key,
            columns: res.fields.map((f) => ({ name: f.name, type: f.dataTypeID !== undefined ? names.get(f.dataTypeID) ?? null : null })),
            rows: truncated ? rows.slice(0, it.maxRows) : rows,
            truncated,
            rowCount,
            ...(countCapped ? { countCapped } : {}),
            elapsedMs: Math.round((now() - t0) * 10) / 10,
          });
        } catch (err) {
          await db.exec(`ROLLBACK TO SAVEPOINT ${SP}`);
          const e = err as { message?: string; position?: number };
          done(i, { ok: false, key: it.key, error: { message: e?.message ?? String(err), ...(e?.position ? { position: e.position } : {}) }, elapsedMs: Math.round((now() - t0) * 10) / 10 });
        }
      }
    } finally {
      await db.exec("ROLLBACK");
    }
    return out;
  }
}
