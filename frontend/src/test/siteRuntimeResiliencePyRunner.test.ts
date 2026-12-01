// @vitest-environment node
// PY-010 / PY-011 / UX-003: the Pyodide start path. A failed start is plain language for the learner, raw in the diagnostics log,
// leaves no poisoned worker behind (a retry gets a fresh one), and a hung start is bounded.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPython, runPython, setWorkerFactoryForTest, type PyResult } from "../site/lib/pyRunner";
import { PY_START_MESSAGE } from "../site/lib/pyStart";
import { withTimeout } from "../site/lib/withTimeout";
import { clearDiagnosticEvents, getDiagnosticEvents } from "../site/lib/diagnostics";

class MockWorker {
  onmessage: ((e: MessageEvent<any>) => void) | null = null;
  onerror: ((e: ErrorEvent | Error) => void) | null = null;
  terminated = false;
  posted: { id: number }[] = [];
  postMessage(d: { id: number }) { this.posted.push(d); }
  terminate() { this.terminated = true; }
  reply(data: { ok: boolean; phase?: PyResult["phase"]; stdout: string; error?: string }) { this.onmessage?.({ data: { id: this.posted[this.posted.length - 1].id, ...data } } as MessageEvent<any>); }
}
(globalThis as { ErrorEvent?: unknown }).ErrorEvent ??= class ErrorEvent extends Event {};
const RAW = "Python could not start: Failed to fetch dynamically imported module: https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.mjs";
let workers: MockWorker[] = [];
beforeEach(() => { workers = []; clearDiagnosticEvents(); resetPython(); setWorkerFactoryForTest(() => { const w = new MockWorker(); workers.push(w); return w as unknown as Worker; }); });
afterEach(() => { resetPython(); setWorkerFactoryForTest(null); });

describe("a failed Python start", () => {
  it("reaches the learner as plain language; the raw loader text stays in the diagnostics log", async () => {
    const p = runPython("print(1)");
    workers[0].reply({ ok: false, phase: "load", stdout: "", error: RAW });
    const r = await p;
    expect(r.phase).toBe("load");
    expect(r.error).toBe(PY_START_MESSAGE);
    expect(r.error).not.toMatch(/dynamically imported|jsdelivr|https?:/i);
    expect(getDiagnosticEvents().some((e) => e.technicalMessage.includes("Failed to fetch dynamically imported module"))).toBe(true);
  });

  it("drops the failed worker so Retry starts a fresh one and recovers", async () => {
    const p1 = runPython("print(1)");
    workers[0].reply({ ok: false, phase: "load", stdout: "", error: RAW });
    await p1;
    expect(workers[0].terminated).toBe(true);
    const p2 = runPython("print(1)");
    expect(workers).toHaveLength(2);
    workers[1].reply({ ok: true, stdout: "1\n" });
    expect((await p2).ok).toBe(true);
  });

  it("a worker crash while starting is also plain language", async () => {
    const p = runPython("print(1)");
    workers[0].onerror?.(new Error("Script error: https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.mjs"));
    const r = await p;
    expect(r).toMatchObject({ ok: false, phase: "load", error: PY_START_MESSAGE });
  });

  it("a code error is untouched: it keeps its own phase and message", async () => {
    const p = runPython("1/0");
    workers[0].reply({ ok: false, phase: "code", stdout: "", error: "ZeroDivisionError: division by zero" });
    const r = await p;
    expect(r).toMatchObject({ phase: "code", error: "ZeroDivisionError: division by zero" });
    expect(workers[0].terminated).toBe(false);
  });
});

describe("withTimeout (the worker's bound on starting Pyodide)", () => {
  it("rejects a start that never answers, and passes a fast one through", async () => {
    vi.useFakeTimers();
    try {
      const hung = withTimeout(new Promise<never>(() => undefined), 60_000, "Starting Python took longer than 60s");
      const caught = expect(hung).rejects.toThrow("Starting Python took longer than 60s");
      await vi.advanceTimersByTimeAsync(60_001);
      await caught;
      await expect(withTimeout(Promise.resolve(7), 60_000, "x")).resolves.toBe(7);
    } finally { vi.useRealTimers(); }
  });
});
