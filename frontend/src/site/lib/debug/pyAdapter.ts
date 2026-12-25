/**
 * Python debug adapter: replay of a recorded run (docs/editor-debug/PYTHON_DEBUGGER.md).
 *
 * Pyodide runs in a worker that cannot be paused (no cross-origin isolation, so no SharedArrayBuffer to block on). So `start`
 * runs the learner's program once under the real `sys.settrace` recorder (lib/visual/pyTrace.ts), with the breakpoints handed
 * to the recorder so their lines are always kept, and every later command moves through that finished recording:
 *  - resume = the next breakpoint-tagged step (logpoint-only steps do not stop), else the end;
 *  - into / over / out / back = lib/visual/pyStepper.ts on the recorded call depths; a move across a sampled gap is refused;
 *  - variables, frames, output and logs are the values recorded at that step. Nothing is re-run or simulated.
 * Stepping back is replay of the recording, not reverse execution.
 *
 * Loaded only from the Debug Studio (lazy chunk); never part of the entry bundle.
 */
import { FIRST_RUN_TIMEOUT_MS, isPythonWarmed, stopPython } from "../pyRunner";
import { TRACE_TIMEOUT_MS, changedVars, cleanBreakpoints, traceRun, type PyVal, type Trace, type TraceBreakpoint, type TraceStep } from "../visual/pyTrace";
import { move, type StepMode } from "../visual/pyStepper";
import { diagnose } from "../visual/pyDiagnose";
import {
  TIMELINE_CAP, emptyState,
  type DebugAdapter, type DebugBreakpoint, type DebugCapabilities, type DebugDataPreview, type DebugError, type DebugFrame,
  type DebugStartRequest, type DebugState, type DebugStatus, type DebugTimelineEvent, type DebugVariable,
} from "./types";
import type { InspectVariable, PyInspector, PySnapshot } from "./dataInspect";

export const PY_CAPABILITIES: Readonly<DebugCapabilities> = {
  breakpoints: true, conditionalBreakpoints: true, hitCountBreakpoints: true, logpoints: true,
  stepInto: true, stepOver: true, stepOut: true, stepBack: true, livePause: false,
  variableInspection: true, stackInspection: true, intermediateResults: false, executionPlan: false, traceReplay: true,
};

/** Recorded steps for a debug run (the Time Machine default is 1,500). Breakpoint steps come on top, up to 2,000. */
export const DEBUG_MAX_STEPS = 5000;
/** How deep the variables view unfolds a recorded value (the recorder itself keeps at most 3 levels). */
const MAX_VAR_DEPTH = 4;

export interface PyDebugAdapterOptions {
  /** The recorder (tests inject a CPython-backed or canned one). */
  trace?: typeof traceRun;
  /** Stops the Python worker (cancel / abort). */
  stop?: () => void;
}

const KIND_TYPE: Partial<Record<PyVal["k"], string>> = {
  none: "NoneType", df: "DataFrame", series: "Series", nd: "ndarray", gen: "generator", func: "function", class: "type",
};
const num = (n: number) => n.toLocaleString("en-US");
const fnLabel = (fn: string) => (fn === "<module>" ? "main program" : `${fn}()`);

class AbortedError extends Error {
  constructor() { super("Debugging was cancelled."); this.name = "AbortError"; }
}

/** How far back `snapshotBefore` looks (steps), so a lookup stays cheap on the largest recording. */
const SNAPSHOT_LOOKBACK = 6000;
/** Lines listed in `PySnapshot.ranLines`. */
const RAN_LINES_CAP = 20;

export class PyDebugAdapter implements DebugAdapter, PyInspector {
  readonly language = "python" as const;
  readonly mode = "python-replay" as const;
  readonly capabilities = PY_CAPABILITIES;

  private readonly traceFn: typeof traceRun;
  private readonly stopFn: () => void;
  private trace: Trace | null = null;
  private request: DebugStartRequest | null = null;
  /** The breakpoints the run was recorded with, in recorder order (index = `TraceStep.bp`). */
  private recorded: DebugBreakpoint[] = [];
  /** Ids of the breakpoints currently enabled (a removed breakpoint no longer stops `resume`). */
  private active = new Set<string>();
  private pos = 0;
  /** Selected frame, as an index into `TraceStep.frames` (outermost = 0); null = the innermost. */
  private frameSel: number | null = null;
  private status: DebugStatus = "idle";
  private stopReason: string | undefined;
  private baseNotes: string[] = [];
  /** A one-off note for the next state (a refused step, a breakpoint change). */
  private transient: string[] = [];
  private timelineCache: DebugTimelineEvent[] | null = null;
  /** `valueKey` memo for the current recording. */
  private keyCache = new Map<number, string>();
  private error: DebugError | null = null;
  private running = false;
  private disposed = false;

  constructor(opts: PyDebugAdapterOptions = {}) {
    this.traceFn = opts.trace ?? traceRun;
    this.stopFn = opts.stop ?? stopPython;
  }

  async start(request: DebugStartRequest, signal: AbortSignal): Promise<DebugState> {
    if (this.disposed) throw new Error("The debugger was closed.");
    if (signal.aborted) throw new AbortedError();
    this.reset();
    this.request = request;
    const files = request.files ? Object.fromEntries(Object.entries(request.files).filter(([name]) => name !== request.activeFile)) : undefined;
    const { list, dropped } = this.recorderBreakpoints(request.breakpoints ?? [], request.activeFile);

    let onAbort: (() => void) | null = null;
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => { if (this.running) this.stopFn(); reject(new AbortedError()); };
      signal.addEventListener("abort", onAbort, { once: true });
    });
    aborted.catch(() => undefined);
    this.running = true;
    let run: Awaited<ReturnType<typeof traceRun>>;
    try {
      run = await Promise.race([
        this.traceFn(request.source, request.stdin ?? "", undefined, { maxSteps: DEBUG_MAX_STEPS, breakpoints: list }, files && Object.keys(files).length ? files : undefined),
        aborted,
      ]);
    } finally {
      this.running = false;
      if (onAbort) signal.removeEventListener("abort", onAbort);
    }
    if (signal.aborted) throw new AbortedError();

    const t = run.trace;
    if (!t) {
      const r = run.result;
      this.status = "failed";
      this.error = { type: r.phase === "timeout" ? "Timeout" : r.phase === "stopped" ? "Stopped" : "RunError", message: r.error || "The recorded run did not finish, so there is nothing to replay.", raw: r.error };
      this.baseNotes = ["No recording was produced: the run stopped before the recorder could write its trace."];
      return this.state();
    }
    this.trace = t;
    this.error = t.ok ? null : this.errorOf(t);
    this.baseNotes = this.notesOf(t, dropped);
    if (t.steps.length === 0) {
      this.status = "failed";
      this.stopReason = "exception";
      return this.state();
    }
    const firstBp = this.nextBreakpoint(-1);
    if (firstBp >= 0) return this.stopAt(firstBp, "breakpoint");
    if (!t.ok) return this.stopAt(this.exceptionIndex(t), "exception");
    return this.stopAt(0, "start");
  }

  /**
   * How long `start` may take (contract: DebugAdapter.startTimeoutMs). The recording has its own limit (TRACE_TIMEOUT_MS warm,
   * FIRST_RUN_TIMEOUT_MS when the first run downloads Python inside it); the session waits that long plus 10 s of margin, so a
   * cold download is never reported as an endless loop.
   */
  startTimeoutMs(): number {
    return (isPythonWarmed() ? TRACE_TIMEOUT_MS : FIRST_RUN_TIMEOUT_MS) + 10_000;
  }

  async resume(): Promise<DebugState> {
    const t = this.trace;
    if (!t || !t.steps.length) return this.state();
    const next = this.nextBreakpoint(this.pos);
    if (next >= 0) return this.stopAt(next, "breakpoint");
    if (!t.ok) {
      const ex = this.exceptionIndex(t);
      return this.stopAt(ex > this.pos ? ex : t.steps.length - 1, "exception");
    }
    return this.stopAt(t.steps.length - 1, "end");
  }

  stepInto() { return this.step("into"); }
  stepOver() { return this.step("over"); }
  stepOut() { return this.step("out"); }
  stepBack() { return this.step("back"); }

  async goTo(index: number): Promise<DebugState> {
    const t = this.trace;
    if (!t || !t.steps.length) return this.state();
    const i = Math.max(0, Math.min(t.steps.length - 1, Math.trunc(Number.isFinite(index) ? index : 0)));
    return this.stopAt(i, "step");
  }

  async selectFrame(frameId: string): Promise<DebugState> {
    const k = this.frameIndex(frameId);
    if (k !== null) this.frameSel = k;
    return this.state();
  }

  async setBreakpoints(breakpoints: DebugBreakpoint[]): Promise<void> {
    const before = this.active;
    this.active = new Set(breakpoints.filter((b) => b.enabled).map((b) => b.id));
    if (!this.trace) return;
    // The recording already happened: a removed breakpoint stops stopping, but a new one (or a changed condition) needs a new run.
    const known = new Map(this.recorded.map((b) => [b.id, b]));
    const changed = breakpoints.some((b) => b.enabled && (!known.has(b.id) || !sameBreakpoint(known.get(b.id)!, b)));
    if (changed) this.transient.push("New or changed breakpoints take effect on the next Debug run: this run was recorded with the earlier set.");
    else if (before.size !== this.active.size) this.transient.push("Removed breakpoints no longer stop Continue in this recording.");
  }

  async getVariables(frameId?: string): Promise<DebugVariable[]> {
    const k = frameId === undefined ? this.selectedFrame() : this.frameIndex(frameId);
    return k === null ? [] : this.variablesOf(k);
  }

  async getFrames(): Promise<DebugFrame[]> { return this.framesOf(); }

  /**
   * Data inspector / "previous value" support (lib/debug/dataInspect.ts `PyInspector`). Walks back through the same activation of
   * the frame (stops where the frame was entered or a different call occupies that depth) and returns the closest recorded value
   * of `name`; with `changedOnly`, the closest one that differs from the value at `step`. Reads the recording only.
   */
  snapshotBefore(name: string, step: number, frameId?: string, opts: { changedOnly?: boolean } = {}): PySnapshot | null {
    const t = this.trace;
    const at = t?.steps[step];
    if (!t || !at || !at.frames.length) return null;
    const m = frameId ? /^f(\d+)$/.exec(frameId) : null;
    const k = m ? Number(m[1]) : at.frames.length - 1;
    const frame = at.frames[k];
    if (!frame) return null;
    const curIdx = frame.vars[name];
    const curKey = curIdx === undefined ? null : this.valueKey(curIdx);
    let next = step;
    const stopAt = Math.max(0, step - SNAPSHOT_LOOKBACK);
    for (let j = step - 1; j >= stopAt; j--) {
      const s = t.steps[j];
      const f = s.frames[k];
      if (!f || f.fn !== frame.fn || (f.file ?? "") !== (frame.file ?? "")) break;
      const idx = f.vars[name];
      if (idx !== undefined) {
        const differs = curKey === null || (idx !== curIdx && this.valueKey(idx) !== curKey);
        if (!opts.changedOnly || differs) {
          const ranLines: PySnapshot["ranLines"] = [];
          // The frame's own line at each step (while it waits on a call, that is the call site), consecutive repeats merged.
          for (let i = j; i < next && ranLines.length < RAN_LINES_CAP; i++) {
            const r = t.steps[i].frames[k];
            if (!r) continue;
            const prev = ranLines[ranLines.length - 1];
            if (!prev || prev.line !== r.line || prev.file !== r.file) ranLines.push(r.file ? { line: r.line, file: r.file } : { line: r.line });
          }
          const gap = (t.gaps ?? []).some((g) => g.after >= j && g.before <= next);
          const variable = this.toVar(name, idx, 0, new Set());
          return { step: j, line: f.line, ...(f.file ? { file: f.file } : {}), variable, nextStep: next, ranLines, gap };
        }
        next = j;
      }
      if (s.frames.length === k + 1 && s.ev === "call") break;
    }
    return null;
  }

  async cancel(): Promise<void> {
    // Only a run in progress is stopped: terminating the worker otherwise would cut off an unrelated Python run.
    if (this.running) this.stopFn();
    if (this.status === "initializing" || this.status === "running") this.status = "cancelled";
  }

  async dispose(): Promise<void> {
    await this.cancel();
    this.disposed = true;
    this.reset();
    this.status = "disposed";
  }

  // ── internals ───────────────────────────────────────────────────────────

  /** A comparable key for a recorded value (the value table may hold equal snapshots under different indexes). */
  private valueKey(idx: number): string {
    let k = this.keyCache.get(idx);
    if (k === undefined) { k = JSON.stringify(this.toVar("", idx, 0, new Set())); this.keyCache.set(idx, k); }
    return k;
  }

  private reset() {
    this.trace = null; this.request = null; this.recorded = []; this.active = new Set(); this.pos = 0; this.frameSel = null;
    this.status = "initializing"; this.stopReason = undefined; this.baseNotes = []; this.transient = []; this.timelineCache = null; this.error = null;
    this.keyCache = new Map();
  }

  /** Enabled breakpoints in the recorder's form. A breakpoint on the active file (or with no file) belongs to the main program. */
  private recorderBreakpoints(all: DebugBreakpoint[], activeFile?: string): { list: TraceBreakpoint[]; dropped: number } {
    const enabled = all.filter((b) => b.enabled);
    const list: TraceBreakpoint[] = [];
    let dropped = 0;
    for (const b of enabled) {
      const file = b.file && b.file !== activeFile ? b.file : undefined;
      const clean = cleanBreakpoints([{ line: b.line, file, condition: b.condition, hitCount: b.hitCount, logMessage: b.logMessage }]);
      if (!clean.length) { dropped++; continue; }
      list.push(clean[0]);
      this.recorded.push(b);
      this.active.add(b.id);
    }
    return { list, dropped };
  }

  /** Next step after `from` tagged with a breakpoint that is still enabled (logpoint-only steps carry no `bp`). */
  private nextBreakpoint(from: number): number {
    const steps = this.trace?.steps ?? [];
    for (let i = from + 1; i < steps.length; i++) {
      const b = steps[i].bp;
      if (b !== undefined && this.recorded[b] && this.active.has(this.recorded[b].id)) return i;
    }
    return -1;
  }

  private exceptionIndex(t: Trace): number {
    if (t.exceptionStep !== undefined) return t.exceptionStep;
    for (let i = t.steps.length - 1; i >= 0; i--) if (t.steps[i].ev === "exception") return i;
    return t.steps.length - 1;
  }

  private async step(mode: StepMode): Promise<DebugState> {
    const t = this.trace;
    if (!t || !t.steps.length) return this.state();
    const m = move(t, this.pos, mode);
    if (m.to === null) {
      this.transient.push(m.explanation);
      return this.stopAt(this.pos, m.blocked?.reason === "gap" || m.blocked?.reason === "not-recorded" ? "gap" : this.stopReason ?? "step", true);
    }
    return this.stopAt(m.to, "step");
  }

  /** Move to step `i`. `why` is "breakpoint" (the id is filled in), "exception", "start", "end", "step" or "gap". */
  private stopAt(i: number, why: string, keepFrame = false): DebugState {
    const t = this.trace!;
    this.pos = i;
    if (!keepFrame) this.frameSel = null;
    const s = t.steps[i];
    const last = i === t.steps.length - 1;
    if (why === "breakpoint" && s.bp !== undefined) this.stopReason = this.recorded[s.bp]?.id ?? "breakpoint";
    else if (why === "step" && !t.ok && i === this.exceptionIndex(t)) this.stopReason = "exception";
    else if (why === "step" && last && t.ok) this.stopReason = "end";
    else this.stopReason = why;
    this.status = t.ok && last && this.stopReason === "end" ? "completed" : "paused";
    return this.state();
  }

  private state(): DebugState {
    const req = this.request;
    const base = emptyState("python", "python-replay", this.status, req?.docVersion ?? 0);
    const notes = [...this.baseNotes, ...this.transient];
    this.transient = [];
    const t = this.trace;
    if (!t || !t.steps.length) return { ...base, notes, error: this.error, stopReason: this.stopReason, output: t?.stdout ?? "" };
    const s = t.steps[this.pos];
    const sel = this.selectedFrame() ?? s.frames.length - 1;
    return {
      ...base,
      position: this.pos,
      total: t.steps.length,
      location: { line: s.line, ...(s.f ? { file: s.f } : {}) },
      frames: this.framesOf(),
      variables: sel >= 0 ? this.variablesOf(sel) : [],
      timeline: this.timeline(),
      output: t.stdout.slice(0, s.out),
      error: this.error,
      stopReason: this.stopReason,
      notes,
      logs: (t.logs ?? []).filter((l) => l.step <= this.pos).map((l) => `${l.file ? `${l.file}:` : "Line "}${l.line}: ${l.text}`),
    };
  }

  private selectedFrame(): number | null {
    const s = this.trace?.steps[this.pos];
    if (!s || !s.frames.length) return null;
    return this.frameSel !== null && this.frameSel < s.frames.length ? this.frameSel : s.frames.length - 1;
  }

  private frameIndex(id: string): number | null {
    const s = this.trace?.steps[this.pos];
    const m = /^f(\d+)$/.exec(id);
    if (!s || !m) return null;
    const k = Number(m[1]);
    return k < s.frames.length ? k : null;
  }

  /** Frames of the current step, innermost first. `current` marks the selected one (the innermost unless another was chosen). */
  private framesOf(): DebugFrame[] {
    const t = this.trace;
    const s = t?.steps[this.pos];
    if (!t || !s) return [];
    const sel = this.selectedFrame();
    const out: DebugFrame[] = [];
    for (let k = s.frames.length - 1; k >= 0; k--) {
      const f = s.frames[k];
      const fr: DebugFrame = { id: `f${k}`, name: f.fn, line: f.line, current: k === sel };
      if (f.file) fr.file = f.file;
      const args = this.argNames(k);
      if (args) fr.args = args.filter((n) => n in f.vars).map((n) => ({ name: n, value: t.vals[f.vars[n]]?.r ?? "" }));
      if (k === s.frames.length - 1 && (s.ev === "return" || s.ev === "yield") && s.ret !== undefined) fr.returnValue = t.vals[s.ret]?.r ?? "";
      out.push(fr);
    }
    return out;
  }

  /**
   * Argument names of frame `k` at the current step: the variables its `call` step recorded, found by walking back through the
   * same activation. Null when the call was not recorded (sampled away, or the module frame).
   */
  private argNames(k: number): string[] | null {
    const t = this.trace!;
    const depth = k + 1;
    const fn = t.steps[this.pos].frames[k]?.fn;
    if (k === 0 || !fn) return null;
    for (let j = this.pos; j >= 0; j--) {
      const s = t.steps[j];
      if (s.frames.length < depth || s.frames[k]?.fn !== fn) return null;
      if (s.frames.length === depth && s.ev === "call") return Object.keys(s.frames[k].vars);
    }
    return null;
  }

  private variablesOf(k: number): DebugVariable[] {
    const t = this.trace!;
    const s = t.steps[this.pos];
    const f = s?.frames[k];
    if (!f) return [];
    const args = new Set(this.argNames(k) ?? []);
    const innermost = k === s.frames.length - 1;
    const changes = innermost ? new Map(changedVars(t, this.pos).filter((c) => c.kind !== "removed").map((c) => [c.name, c.kind as "new" | "changed"])) : new Map<string, "new" | "changed">();
    const scope: DebugVariable["scope"] = k === 0 && f.fn === "<module>" ? "global" : undefined;
    const out: DebugVariable[] = [];
    for (const [name, idx] of Object.entries(f.vars)) {
      const v = this.toVar(name, idx, 0, new Set());
      v.scope = scope ?? (args.has(name) ? "argument" : "local");
      const c = changes.get(name);
      if (c) v.change = c;
      out.push(v);
    }
    return out;
  }

  /** A recorded value as a variable. Values are indexes into `vals`; `seen` guards against a cycle, depth against size. */
  private toVar(name: string, idx: number, depth: number, seen: Set<number>): DebugVariable {
    const t = this.trace!;
    const v = t.vals[idx];
    if (!v) return { name, type: "unknown", value: "<not recorded>" };
    const out: InspectVariable = { name, type: v.t ?? KIND_TYPE[v.k] ?? v.k, value: v.r };
    if (v.more) {
      out.truncated = true;
      // The real length, so the shell can say "12 of 40 items shown" (DataFrames and arrays report their shape instead).
      if (v.n !== undefined && v.k !== "nd" && v.k !== "series") out.size = v.n;
    }
    const data = preview(v);
    if (data) { out.data = data; return out; }
    if (depth >= MAX_VAR_DEPTH || seen.has(idx)) {
      if (v.items?.length || (v.attrs && Object.keys(v.attrs).length)) out.truncated = true;
      return out;
    }
    const next = new Set(seen).add(idx);
    const kids: DebugVariable[] = [];
    if (v.items) {
      if (v.k === "dict") {
        for (let i = 0; i + 1 < v.items.length; i += 2) kids.push(this.toVar(t.vals[v.items[i]]?.r ?? "?", v.items[i + 1], depth + 1, next));
      } else {
        v.items.forEach((c, i) => kids.push(this.toVar(`[${i}]`, c, depth + 1, next)));
      }
    }
    if (v.attrs) for (const [a, c] of Object.entries(v.attrs)) kids.push(this.toVar(a, c, depth + 1, next));
    if (kids.length) out.children = kids;
    return out;
  }

  /** The recorded steps as timeline events (plus gap markers), at most `TIMELINE_CAP`. Computed once per recording. */
  private timeline(): DebugTimelineEvent[] {
    if (this.timelineCache) return this.timelineCache;
    const t = this.trace!;
    const gapsAfter = new Map<number, NonNullable<Trace["gaps"]>[number]>();
    for (const g of t.gaps ?? []) gapsAfter.set(g.after, g);
    const out: DebugTimelineEvent[] = [];
    for (let i = 0; i < t.steps.length && out.length < TIMELINE_CAP; i++) {
      out.push(eventOf(t, t.steps[i], i));
      const g = gapsAfter.get(i);
      if (g && out.length < TIMELINE_CAP) {
        const loop = g.loops[0];
        const label = g.kind === "detached" ? "Tracing stopped here; the program ran on untraced"
          : g.kind === "loop" && loop ? `${num(g.skipped)} events not recorded (loop at line ${loop.line}, iterations ${num(loop.from)} to ${num(g.loops[g.loops.length - 1].to)} summarised)`
            : `${num(g.skipped)} events not recorded`;
        out.push({ index: g.before, kind: "gap", label });
      }
    }
    this.timelineCache = out;
    return out;
  }

  private errorOf(t: Trace): DebugError | null {
    const e = t.error;
    if (!e) return null;
    const ex = t.exceptionStep !== undefined ? t.steps[t.exceptionStep] : undefined;
    const line = ex?.line ?? e.line;
    const file = ex?.f;
    let explanation: string | undefined;
    try {
      // The diagnosis reads the main program's source: only ask it about an error raised there.
      if (!file) explanation = diagnose({ source: this.request?.source ?? "", errorType: e.type, message: e.msg, line, trace: t })?.rootCause;
    } catch { explanation = undefined; }
    const main = this.request?.activeFile ?? "main.py";
    const tb = t.tb?.length ? `Traceback (most recent call last):\n${t.tb.map(([f, l, fn]) => `  File "${f ?? main}", line ${l}, in ${fn}`).join("\n")}\n` : "";
    const err: DebugError = { type: e.type, message: e.msg, raw: `${tb}${e.type}: ${e.msg}` };
    if (line) err.location = { line, ...(file ? { file } : {}) };
    if (explanation) err.explanation = explanation;
    return err;
  }

  /** Honest notes for the whole recording. */
  private notesOf(t: Trace, dropped: number): string[] {
    const notes = ["Replay of a recorded run: the program already ran to the end, and breakpoints and steps move through that recording. Stepping back replays it; nothing runs backwards."];
    const loopGaps = (t.gaps ?? []).filter((g) => g.kind === "loop");
    const limitGaps = (t.gaps ?? []).filter((g) => g.kind === "limit");
    const skipped = (t.gaps ?? []).reduce((a, g) => a + g.skipped, 0);
    if (loopGaps.length) notes.push(`Loops were sampled: ${num(loopGaps.length)} stretch${loopGaps.length === 1 ? " was" : "es were"} summarised. Breakpoint lines inside them are still recorded, but stepping cannot cross a gap.`);
    if (limitGaps.length) notes.push(`The step budget (${num(DEBUG_MAX_STEPS)} recorded steps) was reached: ${num(limitGaps.length)} part${limitGaps.length === 1 ? "" : "s"} of the run were not recorded step by step.`);
    if (skipped > 0) notes.push(`${num(skipped)} traced events were not recorded as steps.`);
    if (t.detached) notes.push(`Recording stopped after ${num(t.detached.atEvent)} events (${t.detached.reason === "time" ? "time budget" : t.detached.reason === "events" ? "event budget" : "recorder error"}); the program ran on untraced, so breakpoints after that point could not be recorded.`);
    if (t.stdoutTruncated) notes.push("The program printed more than the recorder keeps; the output shown is cut short.");
    notes.push("Values are short snapshots taken at each step (at most 12 items, 80 characters, 3 levels deep; DataFrames 10 rows by 8 columns).");
    if (dropped) notes.push(`${dropped} breakpoint${dropped === 1 ? " was" : "s were"} ignored: a line must be 1 or more and a condition or message at most 500 characters.`);
    for (const n of t.notes ?? []) notes.push(n);
    const hit = new Set(t.steps.flatMap((s) => (s.bp === undefined ? [] : [s.bp])));
    this.recorded.forEach((b, i) => {
      if (!b.logMessage && !hit.has(i)) notes.push(`The breakpoint on ${b.file && b.file !== this.request?.activeFile ? `${b.file} ` : ""}line ${b.line} was never reached${b.condition ? " with its condition true" : ""}${b.hitCount ? ` ${num(b.hitCount)} times` : ""}.`);
    });
    return notes;
  }
}

function sameBreakpoint(a: DebugBreakpoint, b: DebugBreakpoint): boolean {
  return a.line === b.line && (a.file ?? "") === (b.file ?? "") && (a.condition ?? "") === (b.condition ?? "") && (a.hitCount ?? 0) === (b.hitCount ?? 0) && (a.logMessage ?? "") === (b.logMessage ?? "");
}

function eventOf(t: Trace, s: TraceStep, i: number): DebugTimelineEvent {
  const fn = s.frames[s.frames.length - 1]?.fn ?? "<module>";
  const ev: DebugTimelineEvent = { index: i, kind: "line", line: s.line, label: "" };
  if (s.f) ev.file = s.f;
  switch (s.ev) {
    case "call": ev.kind = "call"; ev.label = `Call ${fnLabel(fn)}`; break;
    case "return": ev.kind = "return"; ev.label = fn === "<module>" ? "Program finished" : `${fnLabel(fn)} returns ${s.ret !== undefined ? t.vals[s.ret]?.r ?? "" : ""}`.trim(); break;
    case "yield": ev.kind = "return"; ev.label = `${fnLabel(fn)} yields ${s.ret !== undefined ? t.vals[s.ret]?.r ?? "" : ""}`.trim(); break;
    case "exception": ev.kind = "exception"; ev.label = `${s.exc?.type ?? "Exception"}: ${s.exc?.msg ?? ""}`; break;
    case "end": ev.kind = "gap"; ev.label = "Final values after tracing stopped (not a traced step)"; break;
    default:
      ev.kind = s.log && s.bp === undefined ? "log" : "line";
      ev.label = `Line ${s.line}${s.bp !== undefined ? " (breakpoint)" : s.log ? " (logpoint)" : ""}`;
  }
  return ev;
}

const cellText = (c: string | null) => (c === null ? "<NA>" : c);

/** DataFrame / Series / ndarray snapshot, exactly as recorded (10 by 8 for frames, 12 for series, 8 by 8 for arrays). */
function preview(v: PyVal): DebugDataPreview | undefined {
  if (v.k === "df") {
    return { kind: "dataframe", shape: v.shape ?? [], columns: v.cols, dtypes: v.dtypes, index: v.index, rows: v.rows?.map((r) => r.map(cellText)), missing: v.na, truncated: !!v.more };
  }
  if (v.k === "series") {
    return { kind: "series", shape: [v.n ?? 0], dtype: v.dtype, columns: v.name ? [v.name] : undefined, index: v.index, rows: v.rows?.map((r) => r.map(cellText)), truncated: !!v.more };
  }
  if (v.k === "nd") {
    const d = v.data;
    const rows = Array.isArray(d) ? (Array.isArray(d[0]) ? (d as (string | null)[][]).map((r) => r.map(cellText)) : [(d as (string | null)[]).map(cellText)]) : d === undefined ? undefined : [[cellText(d as string | null)]];
    return { kind: "ndarray", shape: v.shape ?? [], dtype: v.dtype, rows, truncated: !!v.more };
  }
  return undefined;
}
