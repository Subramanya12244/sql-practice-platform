// @vitest-environment node
/**
 * Stage 3 S18 (agent C): two tabs on one dataset share ONE PGlite connection (PGlite's leader election), so the transaction lock must
 * hold across tabs. Simulated here: two "tab" handles over one PGlite, each registered with shareConnection under the same lock
 * name, and a shared Web Locks mock (FIFO, exclusive, AbortSignal while waiting) standing in for navigator.locks.
 *
 * - Concurrent Run (execute, capped cursor), stage batches (savepoints, cursors) and EXPLAIN ANALYZE from both tabs never interleave
 *   inside each other's BEGIN … ROLLBACK, and every one completes with the right numbers.
 * - A run aborted while waiting for the lock sends nothing and gives the lock back.
 * - A holder whose connection was thrown away (worker killed) gives the lock back.
 * - Cursor and savepoint names are unique per run.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { RunCancelled, execute, runRaw, setTxLockManager, shareConnection, withTxLock, type SqlDb, type TxLockManager } from "../site/lib/sqlRunner";
import { runBatch, type BatchItem } from "../site/lib/visual/exec/batch";
import { explainOn } from "../site/lib/visual/exec/plan";

/** A Web Locks stand-in shared by every simulated tab: one exclusive FIFO queue per name. */
function sharedLocks(): TxLockManager & { held: () => number } {
  const queues = new Map<string, Promise<void>>();
  let held = 0;
  return {
    held: () => held,
    async request<T>(name: string, options: { mode: "exclusive"; signal?: AbortSignal }, cb: () => Promise<T>): Promise<T> {
      const prev = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const mine = new Promise<void>((r) => { release = r; });
      queues.set(name, prev.then(() => mine));
      try {
        await new Promise<void>((resolve, reject) => {
          const abort = () => reject(Object.assign(new Error("The request was aborted."), { name: "AbortError" }));
          if (options.signal?.aborted) return abort();
          options.signal?.addEventListener("abort", abort, { once: true });
          prev.then(() => { options.signal?.removeEventListener("abort", abort); resolve(); });
        });
      } catch (err) {
        // Like the real API: a request given up while waiting never holds the lock; the queue moves on once it is its turn.
        prev.then(release);
        throw err;
      }
      held++;
      try {
        return await cb();
      } finally {
        held--;
        release();
      }
    },
  };
}

let pg: PGlite;
let log: { tab: string; sql: string }[] = [];
let locks: ReturnType<typeof sharedLocks>;

/** One simulated tab: its own outer handle (what callers get) and inner handle (what the lock holder uses), same connection. */
function tab(name: string, closed?: Promise<never>): SqlDb {
  const raw = pg as unknown as SqlDb;
  const inner: SqlDb = {
    exec: (sql, o) => { log.push({ tab: name, sql }); return raw.exec(sql, o); },
    query: (sql, params, o) => { log.push({ tab: name, sql }); return raw.query!(sql, params, o); },
  };
  const outer: SqlDb = { exec: (sql, o) => withTxLock(outer, (tx) => tx.exec(sql, o)), query: (sql, p, o) => withTxLock(outer, (tx) => tx.query!(sql, p, o)) };
  shareConnection(outer, { name: "sqlp-tx-northwind", inner, closed });
  return outer;
}

/** Every BEGIN … ROLLBACK in the shared log contains statements of one tab only. */
function interleavings(): string[] {
  const bad: string[] = [];
  let owner: string | null = null;
  for (const { tab: t, sql } of log) {
    const s = sql.trim().toUpperCase();
    if (s === "BEGIN") { if (owner && owner !== t) bad.push(`${t} BEGIN inside ${owner}'s transaction`); owner = t; continue; }
    if (owner && t !== owner) bad.push(`${t}: ${sql.slice(0, 60)} inside ${owner}'s transaction`);
    if (s === "ROLLBACK" && t === owner) owner = null;
  }
  return bad;
}

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
}, 120_000);
afterAll(async () => { await pg.close(); });
afterEach(() => { setTxLockManager(undefined); log = []; });

const items = (prefix: string): BatchItem[] => [
  { key: `${prefix}1`, sql: "SELECT * FROM orders", maxRows: 5, count: true },
  { key: `${prefix}2`, sql: "SELECT customer_id, count(*) FROM orders GROUP BY customer_id", maxRows: 5, count: true },
  { key: `${prefix}3`, sql: "SELECT nope FROM orders", maxRows: 5 },
  { key: `${prefix}4`, sql: "SELECT now() AS t", maxRows: 1 },
];

describe("multi-tab: one shared connection", () => {
  it("runs, stage batches and EXPLAIN ANALYZE from two tabs never interleave, and all complete with exact numbers", async () => {
    locks = sharedLocks();
    setTxLockManager(locks);
    const a = tab("A");
    const b = tab("B");
    const orders = Number((await pg.query<{ n: number }>("SELECT count(*)::int AS n FROM orders")).rows[0].n);
    const details = Number((await pg.query<{ n: number }>("SELECT count(*)::int AS n FROM order_details")).rows[0].n);
    log = [];
    const work = await Promise.all([
      execute(a, "SELECT * FROM orders"),
      runBatch(b, items("b")),
      execute(b, "SELECT * FROM order_details"),
      runBatch(a, items("a")),
      explainOn(a, "SELECT count(*) FROM orders", { analyze: true }),
      execute(a, "DELETE FROM order_details WHERE quantity > 30"),
      runBatch(b, items("c")),
      execute(b, "SELECT count(*) FROM order_details"),
    ]);
    expect(interleavings()).toEqual([]);
    const [runA, batchB, runB, batchA, plan, del, batchC, countB] = work as [
      Awaited<ReturnType<typeof execute>>, Awaited<ReturnType<typeof runBatch>>, Awaited<ReturnType<typeof execute>>, Awaited<ReturnType<typeof runBatch>>,
      Awaited<ReturnType<typeof explainOn>>, Awaited<ReturnType<typeof execute>>, Awaited<ReturnType<typeof runBatch>>, Awaited<ReturnType<typeof execute>>,
    ];
    expect(runA.success).toBe(true);
    expect(runA.row_count).toBe(orders);
    expect(runB.success).toBe(true);
    for (const batch of [batchA, batchB, batchC]) {
      expect(batch[0].ok && batch[0].rowCount).toBe(orders);
      expect(batch[1].ok).toBe(true);
      expect(batch[2].ok).toBe(false);
      expect(batch[3].ok).toBe(true);
    }
    expect(plan.ok).toBe(true);
    // The DELETE ran in its own rolled-back transaction: the other tab still counts every order line.
    expect(del.success, del.message ?? undefined).toBe(true);
    expect(Number(countB.rows[0][0])).toBe(details);
    expect(locks.held()).toBe(0);
    // No transaction is left open on the shared connection.
    expect((await pg.query<{ s: string }>("SELECT 1 AS s")).rows.length).toBe(1);
    expect(log.some((l) => /current transaction is aborted/.test(l.sql))).toBe(false);
  });

  it("cursor and savepoint names are unique per run", async () => {
    locks = sharedLocks();
    setTxLockManager(locks);
    const a = tab("A");
    await runBatch(a, items("u"));
    await runBatch(a, items("v"));
    await runRaw(a, "SELECT * FROM orders", { maxRows: 3 });
    await runRaw(a, "SELECT * FROM orders", { maxRows: 3 });
    // One name per batch (reused by its stages, each closed before the next) and one per capped run: four different names.
    const declared = log.filter((l) => /DECLARE \S+/.test(l.sql)).map((l) => /DECLARE (\S+)/.exec(l.sql)![1]);
    expect(new Set(declared).size).toBe(4);
    expect(declared.every((n) => /^__df_(stage|cap)_\w+_\d+$/.test(n))).toBe(true);
  });

  it("a run aborted while waiting for the lock sends nothing and gives the lock back", async () => {
    locks = sharedLocks();
    setTxLockManager(locks);
    const a = tab("A");
    const b = tab("B");
    let letGo!: () => void;
    const holding = withTxLock(a, () => new Promise<void>((r) => { letGo = r; }), { fresh: true });
    while (!letGo) await new Promise((r) => setTimeout(r, 1));
    const ctrl = new AbortController();
    const waitingRun = runRaw(b, "SELECT 1", { signal: ctrl.signal });
    const waitingBatch = runBatch(b, items("w"), { signal: ctrl.signal });
    ctrl.abort();
    await expect(waitingRun).rejects.toBeInstanceOf(RunCancelled);
    const outcomes = await waitingBatch;
    expect(outcomes.every((o) => !o.ok && o.cancelled)).toBe(true);
    expect(log.filter((l) => l.tab === "B")).toEqual([]);
    letGo();
    await holding;
    const after = await execute(b, "SELECT count(*) FROM customers");
    expect(after.success).toBe(true);
    expect(locks.held()).toBe(0);
  });

  it("a holder whose connection was thrown away gives the lock back", async () => {
    locks = sharedLocks();
    setTxLockManager(locks);
    let kill!: (e: Error) => void;
    const closed = new Promise<never>((_, reject) => { kill = reject; });
    closed.catch(() => undefined);
    const dead = tab("A", closed);
    const b = tab("B");
    let entered = false;
    const stuck = withTxLock(dead, () => { entered = true; return new Promise<void>(() => undefined); }, { fresh: true });
    while (!entered) await new Promise((r) => setTimeout(r, 1));
    kill(new Error("The database was restarted."));
    await expect(stuck).rejects.toThrow(/restarted/);
    const r = await execute(b, "SELECT count(*) FROM customers");
    expect(r.success).toBe(true);
  });

  it("without Web Locks (node) the in-tab queue is used, as before", async () => {
    setTxLockManager(null);
    const a = tab("A");
    const [x, y] = await Promise.all([execute(a, "SELECT * FROM orders"), runBatch(a, items("n"))]);
    expect(x.success).toBe(true);
    expect(y[0].ok).toBe(true);
    expect(interleavings()).toEqual([]);
  });
});
