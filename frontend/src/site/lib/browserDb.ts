import type { ExecuteResult, SubmitResult, TableSchema } from "../../types";
import { HIDDEN_ROWS, decodeDbError, execute, shareConnection, submit, withTxLock, type RunOptions, type SqlDb } from "./sqlRunner";
import type { BatchItem, BatchOutcome } from "./visual/exec/batch";
import type { OrderKey } from "./resultCompare";
import { STARTUP_TIMEOUT_MS, registerStopper, setDbStatus, type DbStatus, type RuntimeFailure } from "./dbStatus";

export { STARTUP_TIMEOUT_MS };

export const QUERY_TIMEOUT_MS = 8000;

interface Handle {
  db: SqlDb;
  terminate: () => void;
  /** Rejects if the worker crashes after start-up (its `error` event): queries in flight end at once instead of waiting 8 s. */
  crashed?: Promise<never>;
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

/** The database did not start: the engine or the dataset failed to load, or start-up made no progress for STARTUP_TIMEOUT_MS. */
export class DbStartError extends Error {
  constructor(message: string, readonly code: "STARTUP_TIMEOUT" | "STARTUP_FAILED" = "STARTUP_FAILED") {
    super(message);
    this.name = "DbStartError";
  }
}

/**
 * Each tab runs its own instance (R07 / two-tab issue). PGlite's multi-tab mode would route this tab's queries to another tab's worker,
 * and a timeout here could then only kill this tab's idle worker while the runaway query kept the shared one busy. A per-tab id (and a
 * new generation after every restart) means the worker a timeout or Stop terminates is always the one running the query.
 */
const TAB_ID = Math.random().toString(36).slice(2, 10);
let generation = 0;
/** The generation now starting or running per dataset; an older start-up (reset meanwhile) no longer reports its status. */
const currentGen = new Map<string, number>();

/** Start (once per dataset) a PGlite worker seeded with that dataset. Browser only. Resolves only once the dataset is loaded. */
export function getDb(dataset = NORTHWIND.id): Promise<Handle> {
  let h = handles.get(dataset);
  if (!h) {
    const src = sources.get(dataset);
    if (!src) return Promise.reject(new Error(`Unknown dataset "${dataset}"`));
    h = startDb(dataset, src).then((handle) => {
      if (handles.get(dataset) === h) loaded.set(dataset, handle);
      return handle;
    }).catch((err) => {
      if (handles.get(dataset) === h) handles.delete(dataset);
      throw err;
    });
    handles.set(dataset, h);
  }
  return h;
}

/**
 * One start-up attempt with its own limit: STARTUP_TIMEOUT_MS without progress. Every progress message (bytes arrived, next stage)
 * restarts it, so a slow download that still moves is never thrown away; a stalled one is. `PGliteWorker.create` resolves as soon as the worker has its
 * options, before the dataset is downloaded and loaded; `waitReady` resolves once the worker's `init` (pglite.worker.ts) finished.
 * The 8 s query budget therefore never covers the first download. Progress and failures are published to dbStatus.
 */
async function startDb(dataset: string, src: DatasetSource): Promise<Handle> {
  const gen = ++generation;
  currentGen.set(dataset, gen);
  const publish = (s: DbStatus) => { if (currentGen.get(dataset) === gen) setDbStatus(dataset, s); };
  setDbStatus(dataset, { phase: "loading", stage: "engine" });
  let w: Worker | undefined;
  let abandoned = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fail!: (e: Error) => void;
  const failed = new Promise<never>((_, reject) => { fail = reject; });
  failed.catch(() => undefined);
  const armLimit = () => {
    clearTimeout(timer);
    timer = setTimeout(() => fail(new DbStartError(`The practice database took longer than ${STARTUP_TIMEOUT_MS / 1000} s to start.`, "STARTUP_TIMEOUT")), STARTUP_TIMEOUT_MS);
  };
  const onMessage = (e: MessageEvent) => {
    const d = e.data as { type?: string; stage?: "engine" | "download" | "load"; loaded?: number; total?: number; message?: string } | null;
    if (d?.type === "df-progress") {
      if (!abandoned) armLimit();
      publish({ phase: "loading", stage: d.stage, loaded: d.loaded, total: d.total });
    }
    else if (d?.type === "df-init-error") fail(new DbStartError(d.message || "The practice dataset could not be loaded."));
  };
  const onError = (e: ErrorEvent) => fail(new DbStartError(e.message || "The database worker could not load."));
  try {
    armLimit();
    const start = (async () => {
      const { PGliteWorker } = await import("@electric-sql/pglite/worker");
      if (abandoned) throw new DbStartError("Start-up was abandoned.");
      w = new Worker(new URL("./pglite.worker.ts", import.meta.url), { type: "module" });
      w.addEventListener("message", onMessage);
      w.addEventListener("error", onError);
      const meta = "sql" in src ? { sql: src.sql } : { url: src.url };
      const db = await PGliteWorker.create(w, { id: `sqlp-${dataset}-${TAB_ID}-${gen}`, meta });
      if (abandoned) throw new DbStartError("Start-up was abandoned.");
      await db.waitReady; // the dataset is loaded (see above)
      return db;
    })();
    start.catch(() => undefined);
    const db = await Promise.race([start, failed]);
    const worker = w!;
    worker.removeEventListener("message", onMessage);
    const inner = withErrorPositions(db as unknown as SqlDb);
    let kill!: (e: Error) => void;
    const closed = new Promise<never>((_, reject) => { kill = reject; });
    closed.catch(() => undefined);
    const outer = withSharedLock(inner);
    // One instance per tab and generation: the transaction lock is per instance too, so a runaway in an old one never blocks a new one.
    shareConnection(outer, { name: `sqlp-tx-${dataset}-${TAB_ID}-${gen}`, inner, closed });
    // A crash after start-up: end pending queries now with a runtime error (not a timeout) and drop the instance, so the next Run restarts.
    let crash!: (e: Error) => void;
    const crashed = new Promise<never>((_, reject) => { crash = reject; });
    crashed.catch(() => undefined);
    worker.addEventListener("error", (ev: ErrorEvent) => {
      const e = new Error(ev?.message || "The database worker stopped unexpectedly.");
      crash(e);
      kill(e);
      if (currentGen.get(dataset) === gen) resetDb(dataset);
    });
    publish({ phase: "ready" });
    return {
      crashed,
      db: outer,
      terminate: () => {
        kill(new Error("The database was restarted."));
        worker.terminate();
      },
    };
  } catch (err) {
    abandoned = true;
    const e = err instanceof DbStartError ? err : new DbStartError(err instanceof Error ? err.message : String(err));
    // Terminate only: closing the PGliteWorker first closes its BroadcastChannel while leader-election messages are in flight,
    // which throws "Channel is closed" as an uncaught page error.
    w?.terminate();
    publish({ phase: "error", message: e.message });
    throw e;
  } finally {
    clearTimeout(timer);
    w?.removeEventListener("error", onError);
  }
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
  currentGen.delete(dataset);
  setDbStatus(dataset, { phase: "idle" });
  void h?.then((x) => x.terminate()).catch(() => undefined);
}

/** What a call returns when it never reached a result: start-up failed, or the learner pressed Stop. */
interface RuntimeEnds<T> {
  onStartFail?: (message: string) => T;
  onStop?: () => T;
  /** The worker crashed while this call ran. Without it the call rejects with the crash error. */
  onCrash?: () => T;
}

/**
 * A runaway query can't be cancelled inside wasm, so kill the worker and start fresh. The budget starts only once the database is
 * ready (start-up has its own limit in startDb). Stop (dbStatus.stopQueries) ends the call the same way as a timeout.
 */
async function withTimeout<T>(work: (db: SqlDb) => Promise<T>, onTimeout: () => T, dataset = NORTHWIND.id, budgetMs = QUERY_TIMEOUT_MS, ends: RuntimeEnds<T> = {}): Promise<T> {
  const done = busy(dataset);
  try {
    return await withTimeoutNow(work, onTimeout, dataset, budgetMs, ends);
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

async function withTimeoutNow<T>(work: (db: SqlDb) => Promise<T>, onTimeout: () => T, dataset: string, budgetMs: number, ends: RuntimeEnds<T>): Promise<T> {
  const hp = getDb(dataset);
  let started = false;
  let stop!: (v: T) => void;
  const stopped = new Promise<T>((resolve) => { stop = resolve; });
  const unregister = ends.onStop
    ? registerStopper(dataset, () => {
        // Waiting for start-up: give up the wait only (the start-up carries on for the next query). Running: kill the worker it runs on.
        if (started && handles.get(dataset) === hp) resetDb(dataset);
        stop(ends.onStop!());
      })
    : () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    let h: Handle;
    try {
      h = await Promise.race([hp, stopped.then(() => null)]) as Handle;
    } catch (err) {
      if (!ends.onStartFail) throw err;
      return ends.onStartFail(startFailMessage(err));
    }
    if (!h) return await stopped;
    started = true;
    const timeout = new Promise<T>((resolve) => {
      timer = setTimeout(() => {
        // Only kill the instance this call used: a newer one (started after another caller's timeout) is not this call's to kill.
        if (handles.get(dataset) === hp) resetDb(dataset);
        resolve(onTimeout());
      }, budgetMs);
    });
    const crashed = h.crashed ? h.crashed.catch((err: unknown) => { if (!ends.onCrash) throw err; return ends.onCrash(); }) : new Promise<T>(() => undefined);
    return await Promise.race([work(h.db), timeout, stopped, crashed]);
  } finally {
    clearTimeout(timer);
    unregister();
  }
}

function startFailMessage(err: unknown): string {
  const timedOut = (err as { code?: string })?.code === "STARTUP_TIMEOUT";
  return timedOut
    ? `The practice database took longer than ${STARTUP_TIMEOUT_MS / 1000} s to load (slow connection?), so your query was not run. Try again.`
    : "The practice database could not start, so your query was not run. Try again.";
}

const TIMEOUT_MSG = `Query took longer than ${QUERY_TIMEOUT_MS / 1000}s and was stopped.`;
const STOPPED_MSG = "Query stopped. The next run starts a fresh copy of the database.";
const CRASHED_MSG = "The practice database stopped unexpectedly, so this query did not finish. Run it again to restart the database.";

/** A run or submit result that carries a runtime failure (`error_type`), see dbStatus.runtimeFailureOf. */
export type WithRuntime<T> = T & { error_type?: RuntimeFailure | string | null };

/** `opts.policy` (additive): the capability policy of the exercise. Without it the query runs as before (Playground, lessons). */
export function runQuery(sql: string, dataset = NORTHWIND.id, opts: Pick<RunOptions, "policy"> = {}): Promise<ExecuteResult> {
  const fail = (error_type: RuntimeFailure, message: string): ExecuteResult => ({ success: false, columns: [], rows: [], error_type, message });
  return withTimeout<ExecuteResult>(
    (db) => execute(db, sql, opts),
    () => fail("TIMEOUT", TIMEOUT_MSG),
    dataset,
    QUERY_TIMEOUT_MS,
    { onStartFail: (m) => fail("STARTUP", m), onStop: () => fail("STOPPED", STOPPED_MSG), onCrash: () => fail("CRASHED", CRASHED_MSG) },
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
): Promise<WithRuntime<SubmitResult>> {
  // `error_type` marks a submit that never reached a verdict: callers must not count it as a (wrong) attempt (dbStatus.runtimeFailureOf).
  const fail = (error_type: RuntimeFailure, message: string): WithRuntime<SubmitResult> => ({ correct: false, message, feedback: [], level_changed: false, error_type });
  return withTimeout<WithRuntime<SubmitResult>>(
    (db) => submit(db, sql, reference, sortRequired, orderBy, dataset === NORTHWIND.id ? HIDDEN_ROWS : null, opts),
    () => fail("TIMEOUT", TIMEOUT_MSG),
    dataset,
    QUERY_TIMEOUT_MS,
    { onStartFail: (m) => fail("STARTUP", m), onStop: () => fail("STOPPED", STOPPED_MSG), onCrash: () => fail("CRASHED", CRASHED_MSG) },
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
