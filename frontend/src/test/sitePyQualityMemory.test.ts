// @vitest-environment node
// PY-017: WebAssembly memory is never handed back to the browser while the interpreter lives, so after a run that grew the heap
// past a budget the runner must drop the worker (the next run starts a fresh interpreter). The worker reports its heap size with
// each result; the runner decides. The module under test is the app's real pyRunner with only the Worker object replaced.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getQueueStatus, resetPython, runPython, setWorkerFactoryForTest, type PyResult } from "../site/lib/pyRunner";
import { PY_HEAP_RECYCLE_BYTES, heapBytesOf, shouldRecycle } from "../site/lib/pyHeap";

const MB = 1024 * 1024;

class MockWorker {
  onmessage: ((e: MessageEvent<{ id: number } & Omit<PyResult, "ms">>) => void) | null = null;
  onerror: ((e: ErrorEvent | Error) => void) | null = null;
  terminated = false;
  posted: { id: number; code: string }[] = [];
  postMessage(d: { id: number; code: string }) { this.posted.push(d); }
  terminate() { this.terminated = true; }
  reply(id: number, extra: Record<string, unknown> = {}) { this.onmessage?.({ data: { id, ok: true, stdout: "", ...extra } } as MessageEvent<never>); }
}

describe("PY-017 interpreter memory is recycled after a large allocation", () => {
  let workers: MockWorker[] = [];
  beforeEach(() => {
    workers = [];
    resetPython();
    setWorkerFactoryForTest(() => { const w = new MockWorker(); workers.push(w); return w as unknown as Worker; });
  });
  afterEach(() => { resetPython(); setWorkerFactoryForTest(null); });

  it("the budget is about 800 MB", () => {
    expect(PY_HEAP_RECYCLE_BYTES).toBe(800 * MB);
    expect(shouldRecycle(PY_HEAP_RECYCLE_BYTES)).toBe(false);
    expect(shouldRecycle(PY_HEAP_RECYCLE_BYTES + 1)).toBe(true);
    expect(shouldRecycle(undefined)).toBe(false);
    expect(shouldRecycle(Number.NaN)).toBe(false);
  });

  it("reads the heap size from the Pyodide module, and tolerates a build that does not expose it", () => {
    expect(heapBytesOf({ _module: { HEAPU8: { length: 123 } } })).toBe(123);
    expect(heapBytesOf({})).toBeUndefined();
    expect(heapBytesOf({ _module: {} })).toBeUndefined();
    expect(heapBytesOf(null)).toBeUndefined();
  });

  it("terminates the worker after a run above the budget; the next run gets a fresh one", async () => {
    const first = runPython("x = bytearray(1024**3)");
    workers[0].reply(workers[0].posted[0].id, { heapBytes: 1200 * MB });
    expect((await first).ok).toBe(true);
    expect(workers[0].terminated).toBe(true);
    expect(getQueueStatus().warmed).toBe(false);

    const second = runPython("print(1)");
    expect(workers).toHaveLength(2);
    workers[1].reply(workers[1].posted[0].id, { heapBytes: 300 * MB });
    expect((await second).ok).toBe(true);
    expect(workers[1].terminated).toBe(false);
  });

  it("keeps the worker (and its warm interpreter) for runs under the budget or with no report", async () => {
    const a = runPython("print(1)");
    workers[0].reply(workers[0].posted[0].id, { heapBytes: 600 * MB });
    await a;
    const b = runPython("print(2)");
    workers[0].reply(workers[0].posted[1].id);
    await b;
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
    expect(getQueueStatus().warmed).toBe(true);
  });

  it("still delivers a failing result from an oversized run, and runs queued behind it on a new worker", async () => {
    const first = runPython("big()");
    const second = runPython("print('after')");
    workers[0].reply(workers[0].posted[0].id, { ok: false, phase: "code", error: "MemoryError", heapBytes: 3000 * MB });
    const r = await first;
    expect(r.ok).toBe(false);
    expect(r.phase).toBe("code");
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(workers[1].posted[0].code).toBe("print('after')");
    workers[1].reply(workers[1].posted[0].id);
    expect((await second).ok).toBe(true);
  });

  it("does not leak the heap report into the result the page sees", async () => {
    const p = runPython("print(1)");
    workers[0].reply(workers[0].posted[0].id, { heapBytes: 10 * MB });
    const r = await p;
    expect("heapBytes" in r).toBe(false);
  });
});
