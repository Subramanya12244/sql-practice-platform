// @vitest-environment node
// The syntax check while typing, through pyRunner with a mocked worker: it never starts Python, never runs beside a program, never
// disturbs a run's result, and the error location of a failed run reaches the caller. Plus the editor-agnostic debounce watcher.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPythonSyntax, getQueueStatus, isPythonWarmed, resetPython, runPython, setWorkerFactoryForTest, stopPython, SYNTAX_CHECK_LIMIT_MS, type PySyntaxCheck } from "../site/lib/pyRunner";
import { createPySyntaxWatcher, syntaxMarks, type PySyntaxMark } from "../site/lib/pySyntaxWatch";

type Msg = { id: number; kind?: string; code: string; tests?: string };
class MockWorker {
  onmessage: ((e: MessageEvent<unknown>) => void) | null = null;
  onerror: ((e: ErrorEvent | Error) => void) | null = null;
  posted: Msg[] = [];
  terminated = false;
  postMessage(m: Msg) { this.posted.push(m); }
  terminate() { this.terminated = true; }
  reply(data: unknown) { this.onmessage?.({ data } as MessageEvent<unknown>); }
  runs() { return this.posted.filter((m) => m.kind !== "syntax"); }
  checks() { return this.posted.filter((m) => m.kind === "syntax"); }
}

let workers: MockWorker[] = [];
const w = () => workers[workers.length - 1];
/** A first run that loads Python. */
async function warm() {
  const p = runPython("print(1)");
  w().reply({ id: w().runs()[0].id, ok: true, stdout: "1\n" });
  await p;
  expect(isPythonWarmed()).toBe(true);
}

beforeEach(() => {
  workers = [];
  resetPython();
  setWorkerFactoryForTest(() => { const m = new MockWorker(); workers.push(m); return m as unknown as Worker; });
});
afterEach(() => {
  vi.useRealTimers();
  resetPython();
  setWorkerFactoryForTest(null);
});

describe("checkPythonSyntax", () => {
  it("before Python was loaded by a run it is skipped and creates no worker (no ~10 MB download for typing)", async () => {
    await expect(checkPythonSyntax("x = (")).resolves.toEqual({ status: "skipped", reason: "not-loaded" });
    expect(workers).toHaveLength(0);
  });

  it("after a run it compiles in the loaded worker: ok, or the error's location (code points, 0-based) with the friendly message", async () => {
    await warm();
    const ok = checkPythonSyntax("print('hi')");
    const c1 = w().checks()[0];
    expect(c1).toMatchObject({ kind: "syntax", code: "print('hi')" });
    w().reply({ kind: "syntax", id: c1.id, status: "ok" });
    await expect(ok).resolves.toEqual({ status: "ok" });

    const bad = checkPythonSyntax("if x\n    pass\n");
    const c2 = w().checks()[1];
    w().reply({ kind: "syntax", id: c2.id, status: "error", error: { type: "SyntaxError", msg: "expected ':'", line: 1, offset: 5, endLine: 1, endOffset: 6 } });
    const r = await bad;
    expect(r).toMatchObject({ status: "error", location: { file: null, line: 1, col: 4, endCol: 5, unit: "codepoint", kind: "syntax" } });
    expect(r.status === "error" && r.message).toBe("SyntaxError: expected ':'\nHint: check for a missing colon, an unclosed bracket or quote, or a typo near the marked line.");
    // A check is never a run: the run state and the warm flag are untouched.
    expect(getQueueStatus()).toMatchObject({ isRunning: false, queuedCount: 0, warmed: true });
  });

  it("while a program runs the check waits, a newer check replaces it, and it is sent only after the run settles", async () => {
    await warm();
    const run = runPython("while True: pass");
    const first = checkPythonSyntax("a = (");
    const second = checkPythonSyntax("a = 1");
    await expect(first).resolves.toEqual({ status: "skipped", reason: "superseded" });
    expect(w().checks()).toHaveLength(0); // nothing reaches the worker while it runs the learner's program
    const runMsg = w().runs()[1];
    w().reply({ id: runMsg.id, ok: false, phase: "code", stdout: "", error: "NameError: name 'x' is not defined", errorLine: 1, errorLocation: { file: null, line: 1, endLine: 1, col: 0, endCol: 1, unit: "utf8", kind: "runtime" } });
    const r = await run;
    // The run's result is its own, with the exact error location passed through.
    expect(r).toMatchObject({ ok: false, phase: "code", errorLine: 1, errorLocation: { line: 1, col: 0, endCol: 1, kind: "runtime" } });
    expect(w().checks()).toHaveLength(1);
    expect(w().checks()[0].code).toBe("a = 1");
    w().reply({ kind: "syntax", id: w().checks()[0].id, status: "ok" });
    await expect(second).resolves.toEqual({ status: "ok" });
  });

  it("a syntax reply never settles a run, even with the same id number", async () => {
    await warm();
    const run = runPython("print(2)");
    const id = w().runs()[1].id;
    w().reply({ kind: "syntax", id, status: "ok" });
    expect(getQueueStatus().isRunning).toBe(true);
    w().reply({ id, ok: true, stdout: "2\n" });
    await expect(run).resolves.toMatchObject({ ok: true, stdout: "2\n" });
  });

  it("Stop while a check waits, or while one is in flight, resolves it as skipped; the worker's own 'skipped' is passed on", async () => {
    await warm();
    const inFlight = checkPythonSyntax("x");
    stopPython();
    await expect(inFlight).resolves.toEqual({ status: "skipped", reason: "not-loaded" });

    await warm();
    const run = runPython("x");
    const waiting = checkPythonSyntax("y");
    stopPython();
    await run;
    await expect(waiting).resolves.toEqual({ status: "skipped", reason: "not-loaded" });

    await warm();
    const busy = checkPythonSyntax("z");
    w().reply({ kind: "syntax", id: w().checks()[0].id, status: "skipped" });
    await expect(busy).resolves.toEqual({ status: "skipped", reason: "busy" });
  });

  it("no answer within the limit: skipped (timeout)", async () => {
    await warm();
    vi.useFakeTimers();
    const p = checkPythonSyntax("x");
    vi.advanceTimersByTime(SYNTAX_CHECK_LIMIT_MS + 1);
    await expect(p).resolves.toEqual({ status: "skipped", reason: "timeout" });
  });
});

describe("createPySyntaxWatcher (editor-agnostic)", () => {
  const ERR: PySyntaxCheck = { status: "error", location: { file: null, line: 1, endLine: 1, col: 4, endCol: null, unit: "codepoint", kind: "syntax" }, message: "SyntaxError: '(' was never closed" };

  it("debounces typing (700 ms), checks only the latest text, and reports marks as offsets and a range", async () => {
    vi.useFakeTimers();
    const check = vi.fn(async (_c: string) => ERR);
    const got: PySyntaxMark[][] = [];
    const watcher = createPySyntaxWatcher({ check, onMarks: (m) => got.push(m) });
    watcher.update("x = ");
    vi.advanceTimersByTime(300);
    watcher.update("x = (1,");
    vi.advanceTimersByTime(699);
    expect(check).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith("x = (1,");
    await vi.runAllTimersAsync();
    expect(got).toHaveLength(1);
    expect(got[0][0].range).toEqual({ line: 1, col: 5, endLine: 1, endCol: 6 });
    expect(got[0][0].diagnostic).toEqual({ from: 4, to: 5, severity: "error", message: "SyntaxError: '(' was never closed", source: "python-syntax" });
    watcher.dispose();
  });

  it("an answer for text that has changed since is dropped; a fixed error clears; busy keeps what is shown; Python gone clears", async () => {
    vi.useFakeTimers();
    let answer: (r: PySyntaxCheck) => void = () => {};
    const check = vi.fn((_c: string) => new Promise<PySyntaxCheck>((res) => { answer = res; }));
    const got: PySyntaxMark[][] = [];
    const watcher = createPySyntaxWatcher({ check, onMarks: (m) => got.push(m), delay: 10 });
    watcher.update("x = (");
    vi.advanceTimersByTime(10);
    watcher.update("x = (1)");
    answer(ERR); // stale: the text changed
    await Promise.resolve();
    expect(got).toHaveLength(0);
    vi.advanceTimersByTime(10);
    answer({ status: "ok" });
    await vi.runAllTimersAsync();
    expect(got).toEqual([[]]);
    watcher.update("y = (");
    vi.advanceTimersByTime(10);
    answer({ status: "skipped", reason: "busy" });
    await vi.runAllTimersAsync();
    expect(got).toHaveLength(1);
    watcher.flush();
    answer({ status: "skipped", reason: "not-loaded" });
    await vi.runAllTimersAsync();
    expect(got).toEqual([[], []]);
    watcher.dispose();
    watcher.update("z");
    vi.advanceTimersByTime(100);
    expect(check).toHaveBeenCalledTimes(4); // none after dispose
  });

  it("syntaxMarks: null for skipped (keep), [] for ok", () => {
    expect(syntaxMarks("x", { status: "skipped", reason: "busy" })).toBeNull();
    expect(syntaxMarks("x", { status: "ok" })).toEqual([]);
    expect(syntaxMarks("x", { status: "error", location: null, message: "ValueError: source code string cannot contain null bytes" })).toEqual([]);
  });
});
