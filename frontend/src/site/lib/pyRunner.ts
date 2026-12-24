import { classifyError } from "./diagnostics";
import { PY_START_MESSAGE } from "./pyStart";
import { shouldRecycle } from "./pyHeap";
import { friendlyPyError } from "./pyErrors";
import { syntaxToLocation, type PyErrorLocation } from "./pyMarkers";

/** Runs Python in the Pyodide worker with a wall-clock limit. Browser only. */
export interface PyResult {
  ok: boolean;
  stdout: string;
  error?: string;
  /** Where it failed: loading Python, the learner's code, the tests, or the time limit. */
  phase?: "load" | "code" | "tests" | "timeout" | "stopped";
  /** 1-based line in the learner's code that raised, when Python reports it. */
  errorLine?: number;
  /**
   * Where exactly it failed (Python 3.11+ positions): the deepest frame in the learner's code, or a SyntaxError's own range.
   * `file` null means the code that was run; otherwise a workspace file name. Convert with `locationToRange` (lib/pyMarkers.ts).
   */
  errorLocation?: PyErrorLocation;
  ms: number;
}

/** A syntax check while typing. "skipped": Python is not loaded, a run is in progress or queued, or a newer check replaced it. */
export type PySyntaxCheck =
  | { status: "ok" }
  | { status: "error"; location: PyErrorLocation | null; message: string }
  | { status: "skipped"; reason: "not-loaded" | "busy" | "superseded" | "timeout" };

/** A syntax check that gets no answer in this time is dropped (the worker answers in a few milliseconds). */
export const SYNTAX_CHECK_LIMIT_MS = 3_000;

export const PY_TIMEOUT_MS = 10_000;
/** First run downloads Python (~10 MB, cached afterwards). */
export const FIRST_RUN_TIMEOUT_MS = 90_000;

interface QueuedRun {
  id: number;
  code: string;
  tests?: string;
  timeoutMs: number;
  stdin: string;
  files?: Record<string, string>;
  resolve: (r: PyResult) => void;
}

interface ActiveRun {
  req: QueuedRun;
  timer: ReturnType<typeof setTimeout>;
  started: number;
  limit: number;
}

let worker: Worker | null = null;
let warmed = false;
let seq = 0;
let activeRun: ActiveRun | null = null;
const queue: QueuedRun[] = [];

type WorkerFactory = () => Worker;
let workerFactory: WorkerFactory = () =>
  new Worker(new URL("./pyodide.worker.ts", import.meta.url), { type: "module" });

/** For testing: allows injecting a mock Worker factory. */
export function setWorkerFactoryForTest(fn: WorkerFactory | null) {
  if (fn) {
    workerFactory = fn;
  } else {
    workerFactory = () =>
      new Worker(new URL("./pyodide.worker.ts", import.meta.url), { type: "module" });
  }
}

export const isPythonWarmed = (): boolean => warmed;

/** Diagnostic insight into current queue state for tests and Debug Center. */
export function getQueueStatus() {
  return {
    isRunning: activeRun !== null,
    activeId: activeRun?.req.id ?? null,
    queuedCount: queue.length,
    warmed,
  };
}

interface SyntaxReply { kind: "syntax"; id: number; status: "ok" | "error" | "skipped"; error?: { type: string; msg: string; line: number | null; offset: number | null; endLine: number | null; endOffset: number | null } }

function handleWorkerMessage(e: MessageEvent<({ id: number; heapBytes?: number } & Omit<PyResult, "ms">) | SyntaxReply>) {
  if ("kind" in e.data && e.data.kind === "syntax") {
    settleSyntax(e.data);
    return;
  }
  const msg = e.data as { id: number; heapBytes?: number } & Omit<PyResult, "ms">;
  if (!activeRun || activeRun.req.id !== msg.id) {
    // Ignore stale message or mismatch from previous/aborted runs
    return;
  }

  const current = activeRun;
  activeRun = null;
  clearTimeout(current.timer);

  if (msg.phase !== "load") {
    warmed = true;
  }

  const { heapBytes, ...data } = msg;
  const res: PyResult = {
    ...data,
    ms: Math.round(performance.now() - current.started),
  };

  if (!res.ok && res.error) {
    if (res.phase === "load") {
      // The raw loader text ("Failed to fetch dynamically imported module: https://...") goes to the diagnostics log only.
      classifyError(res.error, "PYTHON_RUNTIME_ERROR", "python_workspace");
      res.error = PY_START_MESSAGE;
    } else if (res.phase === "tests") {
      classifyError(res.error, "ASSESSMENT_ERROR", "python_practice");
    } else {
      classifyError(res.error, "PYTHON_EXECUTION_ERROR", "python_workspace");
    }
  }

  // A failed start leaves a worker whose module loader may remember the failed import: the next run gets a fresh worker.
  if (res.phase === "load") terminateWorker();
  // WebAssembly memory never shrinks: after a run that grew the heap past the budget the next run starts a fresh interpreter (PY-017).
  else if (shouldRecycle(heapBytes)) terminateWorker();
  current.req.resolve(res);
  pumpQueue();
}

function handleWorkerError(e: ErrorEvent | Error | unknown) {
  if (!activeRun) return;

  const current = activeRun;
  activeRun = null;
  clearTimeout(current.timer);

  const errMsg = e instanceof ErrorEvent ? e.message : (e as Error)?.message || "Unknown worker error occurred.";
  classifyError(new Error(errMsg), "WORKER_ERROR", "python_workspace", { code: "PY_WORKER_CRASH" });
  terminateWorkerAndSettle("load", `Worker error: ${errMsg}`);

  current.req.resolve({
    ok: false,
    phase: "load",
    stdout: "",
    error: PY_START_MESSAGE,
    ms: Math.round(performance.now() - current.started),
  });
}

function getWorker(): Worker {
  if (!worker) {
    worker = workerFactory();
    worker.onmessage = handleWorkerMessage;
    worker.onerror = handleWorkerError;
  }
  return worker;
}

function terminateWorker() {
  // Checks waiting on this worker get no answer from the next one.
  for (const [id, p] of syntaxPending) {
    clearTimeout(p.timer);
    p.resolve({ status: "skipped", reason: "not-loaded" });
    syntaxPending.delete(id);
  }
  if (worker) {
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
    worker = null;
  }
  warmed = false;
}

function terminateWorkerAndSettle(phase: "stopped" | "timeout" | "load", errorReason: string) {
  terminateWorker();

  // Settle active run if present
  if (activeRun) {
    const current = activeRun;
    activeRun = null;
    clearTimeout(current.timer);
    const ms = phase === "timeout" ? current.limit : Math.round(performance.now() - current.started);
    current.req.resolve({
      ok: false,
      phase,
      stdout: "",
      error: errorReason,
      ms,
    });
  }

  // Settle all queued runs with "stopped" so callers never hang
  while (queue.length > 0) {
    const waiting = queue.shift()!;
    waiting.resolve({
      ok: false,
      phase: "stopped",
      stdout: "",
      error: `Execution cancelled: worker was terminated (${errorReason}).`,
      ms: 0,
    });
  }
  // A check that waited for the run: the interpreter is gone, so it is skipped.
  flushDeferredSyntax();
}

function pumpQueue() {
  if (activeRun === null && queue.length === 0) {
    flushDeferredSyntax();
    return;
  }
  if (activeRun !== null) {
    return;
  }

  const nextReq = queue.shift()!;
  let w: Worker;
  try {
    w = getWorker();
  } catch (err) {
    // If worker creation failed synchronously
    classifyError(err, "WORKER_ERROR", "python_workspace", { code: "PY_WORKER_CREATE" });
    nextReq.resolve({
      ok: false,
      phase: "load",
      stdout: "",
      error: PY_START_MESSAGE,
      ms: 0,
    });
    pumpQueue();
    return;
  }

  const limit =
    nextReq.timeoutMs !== PY_TIMEOUT_MS
      ? nextReq.timeoutMs
      : warmed
      ? PY_TIMEOUT_MS
      : FIRST_RUN_TIMEOUT_MS;
  const started = performance.now();

  const timer = setTimeout(() => {
    if (activeRun && activeRun.req.id === nextReq.id) {
      const timeoutErr = `Stopped after ${Math.round(limit / 1000)}s — check for an infinite loop.`;
      classifyError(timeoutErr, "PYTHON_EXECUTION_ERROR", "python_workspace", { code: "PY_TIMEOUT" });
      terminateWorkerAndSettle("timeout", timeoutErr);
    }
  }, limit);

  activeRun = {
    req: nextReq,
    timer,
    started,
    limit,
  };

  try {
    w.postMessage({
      id: nextReq.id,
      code: nextReq.code,
      tests: nextReq.tests,
      stdin: nextReq.stdin,
      files: nextReq.files,
    });
  } catch (postErr) {
    clearTimeout(timer);
    activeRun = null;
    classifyError(postErr, "WORKER_ERROR", "python_workspace", { code: "PY_WORKER_POST" });
    nextReq.resolve({
      ok: false,
      phase: "load",
      stdout: "",
      error: PY_START_MESSAGE,
      ms: 0,
    });
    pumpQueue();
  }
}

// ---- Syntax check while typing (never starts Python, never waits on or delays a run, never counts as an attempt) ----

let syntaxSeq = 0;
const syntaxPending = new Map<number, { resolve: (r: PySyntaxCheck) => void; timer: ReturnType<typeof setTimeout> }>();
/** The latest check asked for while a run was active or queued: sent when the runner is idle again. */
let deferredSyntax: { code: string; resolve: (r: PySyntaxCheck) => void } | null = null;

function settleSyntax(r: SyntaxReply) {
  const p = syntaxPending.get(r.id);
  if (!p) return;
  syntaxPending.delete(r.id);
  clearTimeout(p.timer);
  if (r.status === "ok") p.resolve({ status: "ok" });
  else if (r.status === "error" && r.error) {
    const e = r.error;
    p.resolve({
      status: "error",
      location: syntaxToLocation({ filename: "<exec>", line: e.line, offset: e.offset, endLine: e.endLine, endOffset: e.endOffset }, null),
      message: friendlyPyError(`${e.type}: ${e.msg}`).replace(/\n\n(?=Hint: )/, "\n"),
    });
  } else p.resolve({ status: "skipped", reason: "busy" });
}

function sendSyntax(code: string, resolve: (r: PySyntaxCheck) => void) {
  // Only a worker that has already run code has Python loaded: never create one (that would download ~10 MB).
  if (!worker || !warmed) {
    resolve({ status: "skipped", reason: "not-loaded" });
    return;
  }
  const id = ++syntaxSeq;
  const timer = setTimeout(() => {
    if (syntaxPending.delete(id)) resolve({ status: "skipped", reason: "timeout" });
  }, SYNTAX_CHECK_LIMIT_MS);
  syntaxPending.set(id, { resolve, timer });
  try {
    worker.postMessage({ kind: "syntax", id, code });
  } catch {
    clearTimeout(timer);
    syntaxPending.delete(id);
    resolve({ status: "skipped", reason: "not-loaded" });
  }
}

function flushDeferredSyntax() {
  const d = deferredSyntax;
  if (!d) return;
  deferredSyntax = null;
  sendSyntax(d.code, d.resolve);
}

/**
 * Compile `code` (never run it) in the already-loaded Python worker and report the first SyntaxError. Resolves "skipped" without
 * doing anything when Python has not been loaded by a run (no download is ever started for this). While a program runs or waits,
 * the check waits until the runner is idle; a newer check replaces a waiting one. Nothing is recorded: not an attempt, no logs.
 */
export function checkPythonSyntax(code: string): Promise<PySyntaxCheck> {
  return new Promise<PySyntaxCheck>((resolve) => {
    if (!worker || !warmed) {
      resolve({ status: "skipped", reason: "not-loaded" });
      return;
    }
    if (activeRun !== null || queue.length > 0) {
      deferredSyntax?.resolve({ status: "skipped", reason: "superseded" });
      deferredSyntax = { code, resolve };
      return;
    }
    sendSyntax(code, resolve);
  });
}

/** Kill the worker (stops runaway code instantly); the next run starts a fresh interpreter. */
export function resetPython(reason = "Interpreter reset.") {
  terminateWorkerAndSettle("stopped", reason);
}

/** Stop whatever is running now; pending runs resolve as "stopped". */
export function stopPython() {
  terminateWorkerAndSettle("stopped", "Stopped.");
}

export function runPython(
  code: string,
  tests?: string,
  timeoutMs = PY_TIMEOUT_MS,
  stdin = "",
  files?: Record<string, string>
): Promise<PyResult> {
  return new Promise<PyResult>((resolve) => {
    const item: QueuedRun = {
      id: ++seq,
      code,
      tests,
      timeoutMs,
      stdin,
      files,
      resolve,
    };
    queue.push(item);
    pumpQueue();
  });
}
