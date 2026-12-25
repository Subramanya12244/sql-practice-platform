// Audit fix Dec 23 (AR-A / R07, two-tab issue): start-up has its own 60 s limit, the 8 s query budget starts only once the dataset is
// loaded, a failed start is reported (not a hang), Stop/timeout terminate the worker running the query, and the next query works.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** One fake PGliteWorker per started worker. `ready` resolves when the dataset "finished loading". */
interface Fake { ready: () => void; closed: boolean; id: string; hang: boolean }
const fakes: Fake[] = [];
const workers: FakeWorker[] = [];

class FakeWorker {
  terminated = false;
  listeners: Record<string, ((e: unknown) => void)[]> = {};
  constructor() { workers.push(this); }
  addEventListener(type: string, fn: (e: unknown) => void) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener(type: string, fn: (e: unknown) => void) { this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn); }
  emit(type: string, e: unknown) { for (const f of this.listeners[type] ?? []) f(e); }
  terminate() { this.terminated = true; }
  postMessage() {}
}
(globalThis as { Worker?: unknown }).Worker = FakeWorker;

vi.mock("@electric-sql/pglite/worker", () => ({
  PGliteWorker: {
    create: async (_w: unknown, opts: { id: string }) => {
      let ready!: () => void;
      const waitReady = new Promise<void>((r) => { ready = r; });
      const fake: Fake = { ready, closed: false, id: opts.id, hang: true };
      fakes.push(fake);
      // A database whose statements never finish while `hang` (a runaway query); `then` must stay undefined (not a thenable).
      const never = () => new Promise(() => undefined);
      return {
        waitReady,
        close: async () => { fake.closed = true; },
        exec: () => (fake.hang ? never() : Promise.resolve([{ rows: [], fields: [] }])),
        query: () => (fake.hang ? never() : Promise.resolve({ rows: [], fields: [] })),
        transaction: () => never(),
      };
    },
  },
}));

import { QUERY_TIMEOUT_MS, STARTUP_TIMEOUT_MS, getDb, resetDb, runQuery, runWithBudget } from "../site/lib/browserDb";
import { getDbStatus, runtimeFailureOf, stopQueries } from "../site/lib/dbStatus";

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => { vi.useFakeTimers(); fakes.length = 0; workers.length = 0; });
afterEach(() => { resetDb("northwind"); vi.useRealTimers(); });

describe("browserDb start-up", () => {
  it("the 8 s budget starts only after the dataset is loaded (a 20 s first download is not a timeout)", async () => {
    const out = runWithBudget(async () => "ran", () => "timeout");
    await flush();
    expect(getDbStatus("northwind").phase).toBe("loading");
    await vi.advanceTimersByTimeAsync(20_000); // slow first download, longer than QUERY_TIMEOUT_MS
    expect(QUERY_TIMEOUT_MS).toBeLessThan(20_000);
    fakes[0].ready();
    await expect(out).resolves.toBe("ran");
    expect(getDbStatus("northwind").phase).toBe("ready");
  });

  it("progress messages from the worker reach the status", async () => {
    void getDb().catch(() => undefined);
    await flush();
    workers[0].emit("message", { data: { type: "df-progress", stage: "download", loaded: 1000, total: 4000 } });
    expect(getDbStatus("northwind")).toMatchObject({ phase: "loading", stage: "download", loaded: 1000, total: 4000 });
  });

  it("start-up has its own 60 s limit: then runQuery returns a STARTUP error (not a timeout) and the worker is terminated", async () => {
    const out = runQuery("SELECT 1");
    await vi.advanceTimersByTimeAsync(STARTUP_TIMEOUT_MS + 10);
    const r = await out;
    expect(r).toMatchObject({ success: false, error_type: "STARTUP" });
    expect(r.message).toMatch(/longer than 60 s/);
    expect(workers[0].terminated).toBe(true);
    expect(getDbStatus("northwind").phase).toBe("error");
  });

  it("a slow download that keeps moving is not cut off at 60 s; one that stalls for 60 s is", async () => {
    const out = runQuery("SELECT 1");
    await flush();
    for (let i = 1; i <= 5; i++) {
      await vi.advanceTimersByTimeAsync(STARTUP_TIMEOUT_MS - 10_000);
      workers[0].emit("message", { data: { type: "df-progress", stage: "download", loaded: i * 1000, total: 10_000 } });
    }
    expect(workers[0].terminated).toBe(false);
    expect(getDbStatus("northwind")).toMatchObject({ phase: "loading", loaded: 5000 });
    await vi.advanceTimersByTimeAsync(STARTUP_TIMEOUT_MS + 10); // nothing more arrives
    await expect(out).resolves.toMatchObject({ success: false, error_type: "STARTUP" });
    expect(workers[0].terminated).toBe(true);
  });

  it("a dataset that fails to load in the worker is reported at once (no endless wait), and a retry starts a new worker", async () => {
    const out = runQuery("SELECT 1");
    await flush();
    workers[0].emit("message", { data: { type: "df-init-error", message: "Could not load dataset (404)" } });
    await expect(out).resolves.toMatchObject({ error_type: "STARTUP" });
    const again = runWithBudget(async () => "ok", () => "timeout");
    await flush();
    expect(workers).toHaveLength(2);
    fakes[1].ready();
    await expect(again).resolves.toBe("ok");
  });

  it("each tab and restart gets its own instance id (no cross-tab leader that a timeout cannot kill)", async () => {
    void getDb();
    await flush();
    resetDb("northwind");
    void getDb();
    await flush();
    expect(fakes[0].id).toMatch(/^sqlp-northwind-\w+-\d+$/);
    expect(fakes[1].id).not.toBe(fakes[0].id);
  });
});

describe("timeout and Stop terminate the worker running the query; the next query works", () => {
  it("timeout", async () => {
    const first = runWithBudget(() => new Promise<string>(() => undefined), () => "timeout");
    await flush();
    fakes[0].ready();
    await flush();
    await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS + 10);
    await expect(first).resolves.toBe("timeout");
    expect(workers[0].terminated).toBe(true);
    const next = runWithBudget(async () => "fresh", () => "timeout");
    await flush();
    fakes[1].ready();
    await expect(next).resolves.toBe("fresh");
  });

  it("Stop ends a running query as STOPPED and kills its worker", async () => {
    const out = runQuery("SELECT pg_sleep(100)");
    await flush();
    fakes[0].ready();
    await flush();
    expect(stopQueries("northwind")).toBe(true);
    await expect(out).resolves.toMatchObject({ success: false, error_type: "STOPPED" });
    expect(workers[0].terminated).toBe(true);
    expect(stopQueries("northwind")).toBe(false);
  });

  it("a worker crash after start-up ends the query at once as CRASHED (not a timeout, not an attempt) and the next run restarts", async () => {
    const out = runQuery("SELECT 1");
    await flush();
    fakes[0].ready();
    await flush();
    workers[0].emit("error", { message: "RuntimeError: unreachable" });
    await flush();
    const r = await out;
    expect(r).toMatchObject({ success: false, error_type: "CRASHED" });
    expect(runtimeFailureOf(r)).toBe("CRASHED");
    expect(workers[0].terminated).toBe(true);
    const next = runWithBudget(async () => "fresh", () => "timeout");
    await flush();
    expect(workers).toHaveLength(2);
    fakes[1].ready();
    await expect(next).resolves.toBe("fresh");
  });

  it("Stop while the database is still loading gives up the wait but keeps the start-up going", async () => {
    const out = runQuery("SELECT 1");
    await flush();
    stopQueries("northwind");
    await expect(out).resolves.toMatchObject({ error_type: "STOPPED" });
    expect(workers[0].terminated).toBe(false);
  });
});
