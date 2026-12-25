/**
 * DebugSession state machine (src/site/lib/debug/session.ts) with a fake adapter and an injected timer: transitions, joined
 * duplicate starts, dropped stale answers, timeout, cancel, dispose and stale marking on edits.
 */
import { describe, expect, it, vi } from "vitest";
import { DebugSession, canTransition } from "../site/lib/debug/session";
import { NO_CAPABILITIES, emptyState, type DebugAdapter, type DebugStartRequest, type DebugState } from "../site/lib/debug/types";

type Deferred<T> = { promise: Promise<T>; resolve(v: T): void; reject(e: unknown): void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((r, j) => { resolve = r; reject = j; });
  return { promise, resolve, reject };
}

function paused(docVersion: number, position = 0, total = 3): DebugState {
  return { ...emptyState("python", "python-replay", "paused", docVersion), position, total, location: { line: position + 1 } };
}

/** A fake adapter whose starts resolve only when the test says so. */
function fakeAdapter() {
  const starts: { req: DebugStartRequest; signal: AbortSignal; d: Deferred<DebugState> }[] = [];
  let pos = 0;
  const a = {
    language: "python" as const,
    mode: "python-replay" as const,
    capabilities: { ...NO_CAPABILITIES, stepOver: true },
    start: vi.fn((req: DebugStartRequest, signal: AbortSignal) => { const d = deferred<DebugState>(); starts.push({ req, signal, d }); pos = 0; return d.promise; }),
    resume: vi.fn(async () => ({ ...paused(0, 2), status: "completed" as const })),
    stepOver: vi.fn(async () => paused(0, ++pos)),
    stepInto: vi.fn(async () => paused(0, ++pos)),
    stepOut: vi.fn(async () => paused(0, ++pos)),
    stepBack: vi.fn(async () => paused(0, Math.max(0, --pos))),
    goTo: vi.fn(async (i: number) => paused(0, (pos = i))),
    selectFrame: vi.fn(async () => paused(0, pos)),
    setBreakpoints: vi.fn(async () => undefined),
    getVariables: vi.fn(async () => []),
    getFrames: vi.fn(async () => []),
    cancel: vi.fn(async () => undefined),
    dispose: vi.fn(async () => undefined),
  } satisfies DebugAdapter;
  return { a, starts };
}

/** A manual timer: `fire()` runs every pending callback. */
function manualTimer() {
  const pending = new Map<number, () => void>();
  let id = 0;
  return {
    setTimer: (fn: () => void) => { pending.set(++id, fn); return id; },
    clearTimer: (h: unknown) => { pending.delete(h as number); },
    fire: () => { for (const [k, fn] of [...pending]) { pending.delete(k); fn(); } },
    get size() { return pending.size; },
  };
}

const req = (docVersion: number): DebugStartRequest => ({ source: "x = 1\n", docVersion });

describe("DebugSession", () => {
  it("refuses transitions outside the table", () => {
    expect(canTransition("idle", "initializing")).toBe(true);
    expect(canTransition("idle", "paused")).toBe(false);
    expect(canTransition("disposed", "initializing")).toBe(false);
    expect(canTransition("cancelled", "paused")).toBe(false);
  });

  it("idle → initializing → paused, then commands move the position", async () => {
    const { a, starts } = fakeAdapter();
    const t = manualTimer();
    const s = new DebugSession(a, t);
    const seen: string[] = [];
    s.subscribe((st) => seen.push(st.status));
    expect(s.state.status).toBe("idle");
    const p = s.start(req(1));
    expect(s.state.status).toBe("initializing");
    starts[0].d.resolve(paused(1));
    await p;
    expect(s.state.status).toBe("paused");
    expect(t.size).toBe(0); // the timeout was cleared
    await s.command("stepOver");
    expect(s.state.position).toBe(1);
    expect(s.state.docVersion).toBe(1); // commands keep the started version
    await s.command("resume");
    expect(s.state.status).toBe("completed");
    expect(seen).toEqual(["initializing", "paused", "paused", "completed"]);
  });

  it("refuses commands while initializing", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    void s.start(req(1));
    await s.command("stepOver");
    expect(a.stepOver).not.toHaveBeenCalled();
    starts[0].d.resolve(paused(1));
  });

  it("a duplicate start for the same version joins the first", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const p1 = s.start(req(4));
    const p2 = s.start(req(4));
    expect(p2).toBe(p1);
    expect(a.start).toHaveBeenCalledTimes(1);
    starts[0].d.resolve(paused(4));
    expect((await p2).status).toBe("paused");
  });

  it("a newer start drops the older answer", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const p1 = s.start(req(1));
    s.noteDocVersion(2);
    const p2 = s.start(req(2));
    expect(a.start).toHaveBeenCalledTimes(2);
    expect(starts[0].signal.aborted).toBe(true);
    starts[1].d.resolve(paused(2, 1));
    await p2;
    starts[0].d.resolve(paused(1, 0)); // late answer for the old version
    await p1;
    expect(s.state.docVersion).toBe(2);
    expect(s.state.position).toBe(1);
    expect(s.state.stale).toBe(false);
  });

  it("times out → failed with a Timeout error, and tells the adapter", async () => {
    const { a } = fakeAdapter();
    const t = manualTimer();
    const s = new DebugSession(a, { ...t, timeoutMs: 5000 });
    const p = s.start(req(1));
    t.fire();
    const st = await p;
    expect(st.status).toBe("failed");
    expect(st.error?.type).toBe("Timeout");
    expect(st.error?.message).toContain("5 s");
    expect(a.cancel).toHaveBeenCalled();
  });

  it("waits for the adapter's longer start limit (a cold runtime load is not an endless loop)", async () => {
    const { a } = fakeAdapter();
    const delays: number[] = [];
    const t = manualTimer();
    const s = new DebugSession({ ...a, startTimeoutMs: () => 95_000 }, { setTimer: (fn, ms) => { delays.push(ms); return t.setTimer(fn); }, clearTimer: t.clearTimer, timeoutMs: 30_000 });
    const p = s.start(req(1));
    expect(delays).toEqual([95_000]);
    t.fire();
    expect((await p).error?.message).toContain("95 s");
    // A shorter adapter limit never shortens the session's own.
    const s2 = new DebugSession({ ...a, startTimeoutMs: () => 1_000 }, { setTimer: (fn, ms) => { delays.push(ms); return t.setTimer(fn); }, clearTimer: t.clearTimer, timeoutMs: 30_000 });
    void s2.start(req(1));
    expect(delays[1]).toBe(30_000);
  });

  it("an adapter error → failed with the message", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const p = s.start(req(1));
    starts[0].d.reject(new Error("boom"));
    const st = await p;
    expect(st.status).toBe("failed");
    expect(st.error?.message).toBe("boom");
  });

  it("cancel → cancelled, aborts the signal and calls adapter.cancel; the late answer is dropped", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const p = s.start(req(1));
    await s.cancel();
    expect(s.state.status).toBe("cancelled");
    expect(starts[0].signal.aborted).toBe(true);
    expect(a.cancel).toHaveBeenCalledTimes(1);
    starts[0].d.resolve(paused(1));
    await p;
    expect(s.state.status).toBe("cancelled");
  });

  it("cancel is a no-op when nothing is running", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    await s.cancel();
    expect(a.cancel).not.toHaveBeenCalled();
    const p = s.start(req(1));
    starts[0].d.resolve(paused(1));
    await p;
    await s.cancel();
    expect(s.state.status).toBe("paused");
  });

  it("dispose is idempotent, disposes the adapter once and silences listeners", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const fn = vi.fn();
    s.subscribe(fn);
    const p = s.start(req(1));
    await s.dispose();
    await s.dispose();
    expect(s.state.status).toBe("disposed");
    expect(a.dispose).toHaveBeenCalledTimes(1);
    const calls = fn.mock.calls.length;
    starts[0].d.resolve(paused(1));
    await p;
    expect(s.state.status).toBe("disposed");
    expect(fn.mock.calls.length).toBe(calls);
    expect((await s.start(req(2))).status).toBe("disposed");
    expect(a.start).toHaveBeenCalledTimes(1);
  });

  it("noteDocVersion marks the shown session stale and never re-runs", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    s.noteDocVersion(1);
    const p = s.start(req(1));
    starts[0].d.resolve(paused(1));
    await p;
    expect(s.state.stale).toBe(false);
    s.noteDocVersion(2);
    expect(s.state.stale).toBe(true);
    expect(a.start).toHaveBeenCalledTimes(1);
    s.noteDocVersion(1); // undo back to the started text
    expect(s.state.stale).toBe(false);
  });

  it("an answer that arrives after an edit is shown as stale", async () => {
    const { a, starts } = fakeAdapter();
    const s = new DebugSession(a, manualTimer());
    const p = s.start(req(1));
    s.noteDocVersion(3);
    starts[0].d.resolve(paused(1));
    await p;
    expect(s.state.status).toBe("paused");
    expect(s.state.stale).toBe(true);
  });
});
