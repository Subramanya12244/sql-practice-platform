// H1 grading audit (Dec 25): Submit's own engine outcomes, through browserDb.submitQuery with a fake PGlite worker (the harness of
// siteBrowserDbStartup.test.ts, which covers runQuery). A dataset that fails to load, a start-up that runs past its limit and a
// query past the 8 s budget each come back as a runtime failure (error_type), never as a verdict: PracticePanel then records no
// attempt and no mistake (siteSqlRuntimeReliability covers that side).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface Fake { ready: () => void; hang: boolean }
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
    create: async () => {
      let ready!: () => void;
      const waitReady = new Promise<void>((r) => { ready = r; });
      const fake: Fake = { ready, hang: true };
      fakes.push(fake);
      const never = () => new Promise(() => undefined);
      return {
        waitReady,
        close: async () => undefined,
        exec: () => (fake.hang ? never() : Promise.resolve([{ rows: [], fields: [] }])),
        query: () => (fake.hang ? never() : Promise.resolve({ rows: [], fields: [] })),
        transaction: () => never(),
      };
    },
  },
}));

import { QUERY_TIMEOUT_MS, STARTUP_TIMEOUT_MS, resetDb, submitQuery } from "../site/lib/browserDb";
import { runtimeFailureOf } from "../site/lib/dbStatus";

const flush = () => vi.advanceTimersByTimeAsync(0);
const REF = "SELECT product_id FROM products";

beforeEach(() => { vi.useFakeTimers(); fakes.length = 0; workers.length = 0; });
afterEach(() => { resetDb("northwind"); vi.useRealTimers(); });

describe("submitQuery: engine failures are runtime failures, not verdicts", () => {
  it("the dataset fails to load: STARTUP, with a message that says the query was not run", async () => {
    const out = submitQuery("SELECT product_id FROM products", REF, false, null);
    await flush();
    workers[0].emit("message", { data: { type: "df-init-error", message: "Could not load dataset (404)" } });
    const r = await out;
    expect(r).toMatchObject({ correct: false, error_type: "STARTUP" });
    expect(r.message).toMatch(/could not start, so your query was not run/);
    expect(runtimeFailureOf(r)).toBe("STARTUP");
    expect(r.diagnosis).toBeUndefined();
  });

  it("start-up past its own limit: STARTUP (not TIMEOUT), and the worker is terminated", async () => {
    const out = submitQuery("SELECT product_id FROM products", REF, false, null);
    await vi.advanceTimersByTimeAsync(STARTUP_TIMEOUT_MS + 10);
    const r = await out;
    expect(runtimeFailureOf(r)).toBe("STARTUP");
    expect(workers[0].terminated).toBe(true);
  });

  it("a submit past the query budget: TIMEOUT, the worker running it is terminated, the next submit starts a fresh one", async () => {
    const out = submitQuery("SELECT a.product_id FROM products a, products b, products c", REF, false, null);
    await flush();
    fakes[0].ready();
    await flush();
    await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS + 10);
    const r = await out;
    expect(r).toMatchObject({ correct: false, error_type: "TIMEOUT" });
    expect(runtimeFailureOf(r)).toBe("TIMEOUT");
    expect(workers[0].terminated).toBe(true);
    void submitQuery("SELECT 1", REF, false, null);
    await flush();
    expect(workers).toHaveLength(2);
  });
});
