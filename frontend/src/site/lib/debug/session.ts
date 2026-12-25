/**
 * Debug session state machine (docs/editor-debug/ARCHITECTURE.md §Session). Wraps one `DebugAdapter` and owns:
 *  - the status transitions (idle → initializing → paused | completed | failed | cancelled; any → disposed),
 *  - duplicate requests (a second start for the same document version joins the first; a newer version replaces it),
 *  - stale results (every adapter answer carries the generation it was asked in; older generations are dropped),
 *  - source edits (`noteDocVersion`: the state turns `stale`, nothing is re-run silently),
 *  - timeouts and cancellation (an AbortSignal per start; `cancel()` and the timeout abort it and tell the adapter),
 *  - cleanup (`dispose()` cancels, disposes the adapter, drops listeners; later calls are no-ops).
 *
 * Pure module: no React, no runtime import.
 */
import { SESSION_TIMEOUT_MS, emptyState, type DebugAdapter, type DebugBreakpoint, type DebugStartRequest, type DebugState, type DebugStatus } from "./types";

export type DebugCommand = "resume" | "stepInto" | "stepOver" | "stepOut" | "stepBack";

/** Allowed transitions. Anything else is refused (the call returns the current state unchanged). */
const NEXT: Record<DebugStatus, DebugStatus[]> = {
  idle: ["initializing", "disposed"],
  initializing: ["running", "paused", "completed", "failed", "cancelled", "initializing", "disposed"],
  running: ["paused", "completed", "failed", "cancelled", "disposed"],
  paused: ["running", "paused", "completed", "failed", "cancelled", "initializing", "disposed"],
  completed: ["paused", "completed", "initializing", "disposed"],
  failed: ["paused", "initializing", "disposed"],
  cancelled: ["initializing", "disposed"],
  disposed: [],
};

export function canTransition(from: DebugStatus, to: DebugStatus): boolean {
  return NEXT[from].includes(to);
}

export interface DebugSessionOptions {
  timeoutMs?: number;
  /** Tests: a clock-free timer. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export class DebugSession {
  private st: DebugState;
  private listeners = new Set<(s: DebugState) => void>();
  private generation = 0;
  private abort: AbortController | null = null;
  private pending: { docVersion: number; promise: Promise<DebugState> } | null = null;
  private latestDoc = 0;
  private busy: Promise<unknown> = Promise.resolve();
  private readonly timeoutMs: number;
  private readonly setTimer: NonNullable<DebugSessionOptions["setTimer"]>;
  private readonly clearTimer: NonNullable<DebugSessionOptions["clearTimer"]>;

  constructor(readonly adapter: DebugAdapter, opts: DebugSessionOptions = {}) {
    this.st = emptyState(adapter.language, adapter.mode);
    this.timeoutMs = opts.timeoutMs ?? SESSION_TIMEOUT_MS;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  get state(): DebugState { return this.st; }
  get capabilities() { return this.adapter.capabilities; }

  subscribe(fn: (s: DebugState) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private set(next: DebugState) {
    if (this.st.status === "disposed") return;
    if (next.status !== this.st.status && !canTransition(this.st.status, next.status)) return;
    this.st = { ...next, stale: next.docVersion !== this.latestDoc && this.latestDoc !== 0 ? true : next.stale };
    for (const fn of [...this.listeners]) fn(this.st);
  }

  /** The editor's document version changed (or was first reported). Marks the shown session stale; never re-runs. */
  noteDocVersion(version: number) {
    this.latestDoc = version;
    if (this.st.status === "idle" || this.st.status === "disposed") return;
    const stale = this.st.docVersion !== version;
    if (stale !== this.st.stale) this.set({ ...this.st, stale });
  }

  /** Start (or restart) for one document version. Same version while starting: joins that start. */
  start(request: DebugStartRequest): Promise<DebugState> {
    if (this.st.status === "disposed") return Promise.resolve(this.st);
    if (this.pending && this.pending.docVersion === request.docVersion && this.st.status === "initializing") return this.pending.promise;
    this.abort?.abort();
    const gen = ++this.generation;
    const ctl = new AbortController();
    this.abort = ctl;
    if (!this.latestDoc) this.latestDoc = request.docVersion;
    this.set({ ...emptyState(this.adapter.language, this.adapter.mode, "initializing", request.docVersion), notes: [] });
    let timer: unknown = null;
    // A cold runtime (Python's first download) may legitimately take longer than the session's own limit: honour the adapter's.
    let limitMs = this.timeoutMs;
    try { limitMs = Math.max(this.timeoutMs, this.adapter.startTimeoutMs?.() ?? 0); } catch { /* adapter without a usable limit */ }
    const timeout = new Promise<DebugState>((resolve) => {
      timer = this.setTimer(() => {
        if (gen !== this.generation) return;
        ctl.abort();
        void this.adapter.cancel().catch(() => undefined);
        resolve({ ...emptyState(this.adapter.language, this.adapter.mode, "failed", request.docVersion), error: { type: "Timeout", message: `Debugging stopped after ${Math.round(limitMs / 1000)} s. An endless loop or a very large input can cause this.` } });
      }, limitMs);
    });
    const run = this.adapter.start(request, ctl.signal).then(
      (s) => s,
      (err: unknown) => ctl.signal.aborted
        ? { ...emptyState(this.adapter.language, this.adapter.mode, "cancelled", request.docVersion) }
        : { ...emptyState(this.adapter.language, this.adapter.mode, "failed", request.docVersion), error: { type: "DebuggerError", message: err instanceof Error ? err.message : String(err) } },
    );
    const promise = Promise.race([run, timeout]).then((s) => {
      this.clearTimer(timer);
      if (gen !== this.generation) return this.st; // a newer start or a cancel replaced this one: drop the stale answer
      this.pending = null;
      this.set(ctl.signal.aborted && s.status !== "failed" ? { ...s, status: "cancelled" } : s);
      return this.st;
    });
    this.pending = { docVersion: request.docVersion, promise };
    return promise;
  }

  /** Run one navigation command; refused unless the session is paused or completed. Commands queue in order. */
  command(cmd: DebugCommand): Promise<DebugState> {
    return this.queue(() => this.adapter[cmd]());
  }

  goTo(index: number): Promise<DebugState> {
    return this.queue(() => this.adapter.goTo(index));
  }

  selectFrame(frameId: string): Promise<DebugState> {
    return this.queue(() => this.adapter.selectFrame(frameId));
  }

  async setBreakpoints(list: DebugBreakpoint[]): Promise<void> {
    if (this.st.status === "disposed") return;
    await this.adapter.setBreakpoints(list);
  }

  private queue(fn: () => Promise<DebugState>): Promise<DebugState> {
    const gen = this.generation;
    const step = this.busy.then(async () => {
      if (gen !== this.generation || (this.st.status !== "paused" && this.st.status !== "completed")) return this.st;
      try {
        const s = await fn();
        if (gen === this.generation) this.set({ ...s, docVersion: this.st.docVersion });
      } catch (err) {
        if (gen === this.generation) this.set({ ...this.st, notes: [...this.st.notes, err instanceof Error ? err.message : String(err)] });
      }
      return this.st;
    });
    this.busy = step.catch(() => undefined);
    return step;
  }

  async cancel(): Promise<void> {
    if (this.st.status !== "initializing" && this.st.status !== "running") return;
    this.generation++;
    this.abort?.abort();
    this.pending = null;
    await this.adapter.cancel().catch(() => undefined);
    this.set({ ...this.st, status: "cancelled" });
  }

  async dispose(): Promise<void> {
    if (this.st.status === "disposed") return;
    this.generation++;
    this.abort?.abort();
    this.pending = null;
    await this.adapter.cancel().catch(() => undefined);
    await this.adapter.dispose().catch(() => undefined);
    this.set({ ...this.st, status: "disposed" });
    this.listeners.clear();
  }
}
