import type { ExecuteResult, SubmitResult, TableSchema } from "../../types";
import { HIDDEN_ROWS, decodeDbError, execute, shareConnection, submit, withTxLock, type RunOptions, type SqlDb } from "./sqlRunner";
import type { BatchItem, BatchOutcome } from "./visual/exec/batch";
import type { OrderKey } from "./resultCompare";

export const QUERY_TIMEOUT_MS = 8000;

interface Handle {
  db: SqlDb;
  terminate: () => void;
}

/** Where a dataset's SQL comes from: a shipped file, or SQL held in this browser. */
export type DatasetSource = { id: string; url: string } | { id: string; sql: string };
export const NORTHWIND: DatasetSource = { id: "northwind", url: "/data/northwind.sql" };

const handles = new Map<string, Promise<Handle>>();
/** Handles that have finished loading (same objects as `handles` resolves to): lets background work skip a database still starting. */
const loaded = new Map<string, Handle>();
/** Runs, submits and visualizer batches in progress per dataset (the editor's pre-run check waits its turn by skipping). */
const inFlight = new Map<string, number>();
const sources = new Map<string, DatasetSource>([[NORTHWIND.id, NORTHWIND]]);

/** Tell the runner how to load a dataset before querying it by id. */
export function registerDataset(src: DatasetSource) {
  const prev = sources.get(src.id);
  sources.set(src.id, src);
  // Changed content (e.g. a regenerated custom dataset): drop the old instance.
  if (prev && JSON.stringify(prev) !== JSON.stringify(src)) resetDb(src.id);
}

/** Start (once per dataset) a PGlite worker seeded with that dataset. Browser only. */
export function getDb(dataset = NORTHWIND.id): Promise<Handle> {
  let h = handles.get(dataset);
  if (!h) {
    const src = sources.get(dataset);
    if (!src) return Promise.reject(new Error(`Unknown dataset "${dataset}"`));
    h = (async () => {
      const { PGliteWorker } = await import("@electric-sql/pglite/worker");
      const w = new Worker(new URL("./pglite.worker.ts", import.meta.url), { type: "module" });
      const meta = "sql" in src ? { sql: src.sql } : { url: src.url };
      // A distinct id per dataset keeps PGlite's tab-leader election per instance.
      const db = await PGliteWorker.create(w, { id: `sqlp-${dataset}`, meta });
      // Tabs on one dataset share this connection (PGlite's leader election), so transactions take a cross-tab lock (stage 3, S18).
      const inner = withErrorPositions(db as unknown as SqlDb);
      let kill!: (e: Error) => void;
      const closed = new Promise<never>((_, reject) => { kill = reject; });
      closed.catch(() => undefined);
      const outer = withSharedLock(inner);
      shareConnection(outer, { name: `sqlp-tx-${dataset}`, inner, closed });
      const handle: Handle = { db: outer, terminate: () => { kill(new Error("The database was restarted.")); w.terminate(); } };
      if (handles.get(dataset) === h) loaded.set(dataset, handle);
      return handle;
    })().catch((err) => {
      handles.delete(dataset);
      throw err;
    });
    handles.set(dataset, h);
  }
  return h;
}

/**
 * Single statements sent straight to the handle (schema reads, the playground …) wait for the transaction lock too, so they never
 * land inside another tab's (or another caller's) BEGIN … ROLLBACK. Transactions themselves use the unlocked inner handle.
 */
function withSharedLock(inner: SqlDb): SqlDb {
  const target = inner as unknown as Record<string | symbol, unknown>;
  const outer: SqlDb = new Proxy(target, {
    get(t, key) {
      const v = Reflect.get(t, key, t);
      if (typeof v !== "function") return v;
      if (key === "exec" || key === "query") {
        return (...args: unknown[]) => withTxLock(outer, async (tx) => (tx[key as "exec"] as (...a: unknown[]) => Promise<unknown>)(...args));
      }
      return (v as (...a: unknown[]) => unknown).bind(t);
    },
  }) as unknown as SqlDb;
  return outer;
}

/**
 * The worker appends PostgreSQL's error position to the message (pglite.worker.ts); strip it here and set `err.position`, so every
 * caller of the handle sees PostgreSQL's own message and gets the position. Other members pass through, bound to the real object.
 */
function withErrorPositions(db: SqlDb): SqlDb {
  const target = db as unknown as Record<string | symbol, unknown>;
  return new Proxy(target, {
    get(t, key) {
      const v = Reflect.get(t, key, t);
      if (typeof v !== "function") return v;
      if (key === "exec" || key === "query") {
        return async (...args: unknown[]) => {
          try {
            return await (v as (...a: unknown[]) => Promise<unknown>).apply(t, args);
          } catch (err) {
            throw decodeDbError(err);
          }
        };
      }
      // Every other method (transaction, sql, describeQuery …): same decoding of a rejection, so the marker never reaches a caller.
      return (...args: unknown[]) => {
        let out: unknown;
        try {
          out = (v as (...a: unknown[]) => unknown).apply(t, args);
        } catch (err) {
          throw decodeDbError(err);
        }
        return out instanceof Promise ? out.catch((err: unknown) => { throw decodeDbError(err); }) : out;
      };
    },
  }) as unknown as SqlDb;
}

/** Throw away a dataset's instance; the next query reloads it from its source (a fresh copy). */
export function resetDb(dataset = NORTHWIND.id) {
  const h = handles.get(dataset);
  handles.delete(dataset);
  loaded.delete(dataset);
  void h?.then((x) => x.terminate()).catch(() => undefined);
}

/** A runaway query can't be cancelled inside wasm, so kill the worker and start fresh. */
async function withTimeout<T>(work: (db: SqlDb) => Promise<T>, onTimeout: () => T, dataset = NORTHWIND.id, budgetMs = QUERY_TIMEOUT_MS): Promise<T> {
  const done = busy(dataset);
  try {
    return await withTimeoutNow(work, onTimeout, dataset, budgetMs);
  } finally {
    done();
  }
}

function busy(dataset: string): () => void {
  inFlight.set(dataset, (inFlight.get(dataset) ?? 0) + 1);
  return () => inFlight.set(dataset, Math.max(0, (inFlight.get(dataset) ?? 1) - 1));
}

/**
 * The dataset's handle if it has finished loading and nothing (Run, Submit, a visualizer batch) is in progress on it; otherwise null.
 * Never starts or waits for a database: for background work (the editor's pre-run check, lib/prepareCheck.ts).
 */
export function idleDb(dataset = NORTHWIND.id): SqlDb | null {
  if ((inFlight.get(dataset) ?? 0) > 0) return null;
  return loaded.get(dataset)?.db ?? null;
}

async function withTimeoutNow<T>(work: (db: SqlDb) => Promise<T>, onTimeout: () => T, dataset: string, budgetMs: number): Promise<T> {
  const hp = getDb(dataset);
  const h = await hp;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      // Only kill the instance this call used: a newer one (started after another caller's timeout) is not this call's to kill.
      if (handles.get(dataset) === hp) resetDb(dataset);
      resolve(onTimeout());
    }, budgetMs);
  });
  try {
    return await Promise.race([work(h.db), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const TIMEOUT_MSG = `Query took longer than ${QUERY_TIMEOUT_MS / 1000}s and was stopped.`;

/** `opts.policy` (additive): the capability policy of the exercise. Without it the query runs as before (Playground, lessons). */
export function runQuery(sql: string, dataset = NORTHWIND.id, opts: Pick<RunOptions, "policy"> = {}): Promise<ExecuteResult> {
  return withTimeout<ExecuteResult>(
    (db) => execute(db, sql, opts),
    () => ({ success: false, columns: [], rows: [], error_type: "TIMEOUT", message: TIMEOUT_MSG }),
    dataset,
  );
}

/** Table/column list for editor autocomplete, read from the live database. */
export async function getSchemas(dataset = NORTHWIND.id): Promise<TableSchema[]> {
  const { db } = await getDb(dataset);
  const [res] = await db.exec(
    `SELECT table_name, column_name, data_type, is_nullable
       FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position`,
    { rowMode: "array" },
  );
  const byTable = new Map<string, TableSchema>();
  for (const [table, column, type, nullable] of res.rows as string[][]) {
    if (!byTable.has(table)) byTable.set(table, { table_name: table, columns: [] });
    byTable.get(table)!.columns.push({ name: column, data_type: type, is_nullable: nullable === "YES" });
  }
  return [...byTable.values()];
}

export interface DbKeys {
  pk: Record<string, string[]>;
  fk: { table: string; column: string; refTable: string; refColumn: string }[];
}

/** Primary and foreign keys of the dataset, read from the live catalog (for the relationship diagram). */
export async function getKeys(dataset = NORTHWIND.id): Promise<DbKeys> {
  const { db } = await getDb(dataset);
  const [pk] = await db.exec(
    `SELECT tc.table_name, kcu.column_name FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public' ORDER BY kcu.ordinal_position`,
    { rowMode: "array" },
  );
  const [fk] = await db.exec(
    `SELECT kcu.table_name, kcu.column_name, ccu.table_name, ccu.column_name FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
       JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'`,
    { rowMode: "array" },
  );
  const out: DbKeys = { pk: {}, fk: [] };
  for (const [t, c] of pk.rows as string[][]) (out.pk[t] ??= []).push(c);
  for (const [table, column, refTable, refColumn] of fk.rows as string[][]) out.fk.push({ table, column, refTable, refColumn });
  return out;
}

export function submitQuery(
  sql: string,
  reference: string,
  sortRequired: boolean,
  orderBy: OrderKey[] | null,
  dataset = NORTHWIND.id,
  opts: Pick<RunOptions, "policy"> = {},
): Promise<SubmitResult> {
  return withTimeout<SubmitResult>(
    (db) => submit(db, sql, reference, sortRequired, orderBy, dataset === NORTHWIND.id ? HIDDEN_ROWS : null, opts),
    () => ({ correct: false, message: TIMEOUT_MSG, feedback: [], level_changed: false }),
    dataset,
  );
}

/**
 * Run one visualization's stage queries as a single batch (lib/visual/exec/batch.ts: one READ ONLY transaction, a savepoint per
 * stage, rows capped in the database) under ONE wall-clock budget for the whole batch, not 8 s per query.
 *
 * - `signal` aborts a stale batch: it stops before its next stage, rolls back and releases the database lock. Nothing is killed.
 * - When the budget runs out the batch is aborted the same way; if a statement is still running a moment later (a runaway query
 *   cannot be interrupted inside wasm) the worker is terminated and the next query reloads the dataset.
 * Items that never ran come back as `{ ok: false, cancelled: true }` (aborted) or with a budget message (timed out).
 */
export async function runStageBatch(
  items: BatchItem[],
  opts: { dataset?: string; signal?: AbortSignal; budgetMs?: number; onItem?: (index: number, outcome: BatchOutcome) => void; followUp?: (first: BatchOutcome[]) => BatchItem[] } = {},
): Promise<BatchOutcome[]> {
  const dataset = opts.dataset ?? NORTHWIND.id;
  const done = busy(dataset);
  try {
    return await runStageBatchNow(items, opts, dataset);
  } finally {
    done();
  }
}

async function runStageBatchNow(
  items: BatchItem[],
  opts: { signal?: AbortSignal; budgetMs?: number; onItem?: (index: number, outcome: BatchOutcome) => void; followUp?: (first: BatchOutcome[]) => BatchItem[] },
  dataset: string,
): Promise<BatchOutcome[]> {
  const budgetMs = opts.budgetMs ?? QUERY_TIMEOUT_MS;
  const { runBatch } = await import("./visual/exec/batch");
  const hp = getDb(dataset);
  const h = await hp;
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  opts.signal?.addEventListener("abort", onAbort);
  const partial: BatchOutcome[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let grace: ReturnType<typeof setTimeout> | undefined;
  const work = runBatch(h.db, items, { signal: ctl.signal, followUp: opts.followUp, onItem: (i, o) => { partial[i] = o; opts.onItem?.(i, o); } });
  const timedOut = new Promise<"timeout">((resolve) => { timer = setTimeout(() => resolve("timeout"), budgetMs); });
  try {
    const first = await Promise.race([work, timedOut]);
    if (first !== "timeout") return first;
    ctl.abort();
    // Give the batch a moment to stop between stages; a statement still running after that is a runaway.
    const settled = await Promise.race([work.then(() => true, () => true), new Promise<false>((r) => { grace = setTimeout(() => r(false), 300); })]);
    if (!settled && handles.get(dataset) === hp) resetDb(dataset);
    const msg = `Stopped: the visualization's time budget (${Math.round(budgetMs / 100) / 10} s) ran out before this step ran.`;
    const head = items.map((it, i) => {
      const o = partial[i];
      if (o && !(o.ok === false && o.cancelled)) return o;
      return { ok: false as const, key: it.key, error: { message: msg }, elapsedMs: 0 };
    });
    // Follow-up results that finished before the budget ran out are kept too.
    return [...head, ...partial.slice(items.length).filter((o) => o && !(o.ok === false && o.cancelled))];
  } finally {
    clearTimeout(timer);
    clearTimeout(grace);
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

/** Run `work` on a dataset's handle with one budget; on timeout the worker is killed (only if it is still the one used). */
export function runWithBudget<T>(work: (db: SqlDb) => Promise<T>, onTimeout: () => T, dataset = NORTHWIND.id, budgetMs = QUERY_TIMEOUT_MS): Promise<T> {
  return withTimeout(work, onTimeout, dataset, budgetMs);
}
