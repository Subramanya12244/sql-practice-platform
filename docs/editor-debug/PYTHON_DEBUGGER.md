# Python debugger: replay of a recorded run

Status: workstream C, 2026-12-24. Paths are relative to `frontend/src/site` unless they start with `frontend/` or `src/`.

## Approach

**What we do.** The Debug button runs the learner's program once, in the normal Pyodide worker, under the real `sys.settrace` recorder (`lib/visual/pyTrace.ts`). The breakpoints go to the recorder with the program. When the run ends, `lib/debug/pyAdapter.ts` replays the recording: Continue, the four step commands, frames, variables, output and logs all come from what was recorded. Nothing is re-run or simulated.

**Why not pause the program.** A live pause inside `sys.settrace` would have to block the worker until the learner clicks. That needs `SharedArrayBuffer` and `Atomics.wait`, and those need cross-origin isolation (COOP `same-origin` plus COEP). The site sends COOP `same-origin-allow-popups` and no COEP (`frontend/public/_headers`), which sign-in popups need, so blocking is not possible. The worker also posts one final message per run (no streaming). So the capability `livePause` is false. The headers are unchanged.

**Proof of concept (checked).** Under CPython 3.13.9 (the version Pyodide 0.29 runs) and 3.14.6, the tracer with breakpoints is exercised by `src/test/debugPyTracer.test.ts`. A breakpoint whose condition becomes true at iteration 7,778 of a 10,000-iteration loop is recorded with the real values (`i = 7777`, `total = 30236976`), even though the loop around it was sampled. The adapter tests (`src/test/debugPyAdapter.test.ts`) drive the adapter over real CPython recordings.

### Measured overhead

Program: `total = 0; for i in range(300000): if i % 3 == 0: total += i; print(total)`, 700,004 traced events, no event or time budget. Each figure is one wall-clock run that includes interpreter start, measured on the development Mac while other jobs were running. It is a guide, not a benchmark.

| Run | CPython 3.13.9 | CPython 3.14.6 |
|---|---|---|
| Untraced | 39 ms | 49 ms |
| Traced, no breakpoints | 1,466 ms | 1,382 ms |
| Traced, conditional breakpoint on the hot line (100,000 condition evaluations, 1 hit) | 1,547 ms | 1,503 ms |
| Traced, unconditional breakpoint on the hot line (100,000 hits, 2,000 kept) | 1,585 ms | 1,513 ms |

The tracer costs about 2 microseconds per event, so a traced run is much slower than an untraced one: about 35x here. The breakpoint machinery adds about 5 to 8 percent, even with a breakpoint on the hottest line. On the same machine, the HEAD tracer and the new tracer with no breakpoints took 1,412 ms and 1,456 ms (median of 5 runs). The difference is within noise. Pyodide is slower than desktop CPython. The default budgets therefore still apply: tracing stops after 400,000 events or 5 s, and the program then runs on untraced.

## Recorder changes (`lib/visual/pyTrace.ts`, additive)

- `TraceOptions.breakpoints?: TraceBreakpoint[]` (`line`, `file?`, `condition?`, `hitCount?`, `logMessage?`). These are validated by `cleanBreakpoints`, not by the numeric clamping. A line must be an integer of at least 1. Strings can be at most 500 characters. Over-long or invalid entries are dropped whole, and at most 200 are kept. With no breakpoints, the options and the program text are unchanged, so plain traces stay the same (a test checks this).
- **A breakpoint line is always recorded.** When a line event hits a breakpoint whose condition is truthy and whose hit count has been reached, the step is tagged `bp: <index>` and pinned. A pinned step survives loop sampling and the `maxSteps` limit. A separate cap applies (`BREAKPOINT_STEP_CAP` = 2,000 pinned steps). After the cap, a note says that later hits were not all kept.
- **Conditions** are compiled once. Each one is evaluated with `eval(code, frame.f_globals, frame.f_locals)` inside the trace function. CPython does not trace code run inside a trace function, and an `_ineval` guard also makes the tracer ignore it. While it runs, any output the evaluation prints is dropped. An exception is recorded once as a note, for example "Condition on line 3 raised NameError: …", and counts as false. A syntax error is noted, and that breakpoint never stops.
- **Hit count**: hits are counted only when the condition is true. The breakpoint tags from the N-th hit on.
- **Logpoints**: the message is evaluated as an f-string body (`compile("f" + repr(msg))`) with the same guards. The text goes to `Trace.logs` as `{step, line, text, file?}`, capped at 1,000 and never written to stdout. The step is recorded and tagged `log: true`, but it does not stop.
- **Multi-file**: `traceRun(code, stdin, run, options, files?)` passes `files` to `runPython`. The worker writes them to the run directory, which is also the working directory and is on `sys.path`. The tracer receives the names of the `.py` files (`workspaceFiles`) and also traces frames whose `co_filename` resolves to one of them. Stdlib, site-packages and the tracer are not traced. Each frame records its file (`TraceFrame.file`), and the step records the current frame's file (`TraceStep.f`). A breakpoint with a `file` matches that name. A breakpoint without one matches the main program (`<learner>`). Line counts and loop sampling still follow the main program's lines. A workspace file's lines are recorded as they come, bounded by the head, ring and iteration buffers.
- `Trace.tb`: the learner frames (main or workspace file) of the traceback that ended a failed run. This lets the debugger show a real traceback, because the tracer catches the exception itself.
- A gap that is split by a pinned breakpoint step inside a summarised loop is labelled `loop`, not `limit`. This applies only when breakpoints are set.

## Adapter (`lib/debug/pyAdapter.ts`)

`PyDebugAdapter` (`language "python"`, `mode "python-replay"`). Its constructor takes `{ trace?, stop? }`, which can be injected for tests.

- **Capabilities.** True: breakpoints, conditional, hit count, logpoints, into, over, out, back, variables, stack, trace replay. False: `livePause`, `intermediateResults`, `executionPlan`.
- **`start`.** Calls `traceRun` with `maxSteps: 5000`, the enabled breakpoints, and the workspace files (minus the active file, whose text is `source`). If the signal aborts, it calls `stop` (`stopPython`, which terminates the worker) and rejects. It then pauses at one of these, in order:
  1. The first breakpoint-tagged step (`stopReason` = the breakpoint id).
  2. The exception step, for a failed run. `stopReason` is "exception". `error` holds the type, message and location (file and line), a `pyDiagnose` root cause, and the traceback text.
  3. Step 0 (`stopReason` "start").
- **`resume`.** Goes to the next step tagged by a breakpoint that is still enabled. Logpoint-only steps carry no `bp` and never stop. With no more breakpoints:
  - for a failed run, it goes to the exception step (or the last step), and the status stays `paused` with "exception";
  - otherwise, it goes to the last step, with status `completed` and `stopReason` "end".
- **Into, over, out, back.** These use `pyStepper.move`. A refused move keeps the position, adds the stepper's plain-language reason as a one-off note, and sets `stopReason` "gap" when a sampled gap blocked it. Examples: crossing a sampled gap, already at the first step, already in the main program.
- **`goTo(i)`** jumps to step `i`, and **`selectFrame("f<k>")`** selects a frame. Frames are listed innermost first, and `current` marks the selected frame. Each frame shows its arguments, taken from its own recorded `call` step in the same activation, and its `returnValue` on return or yield steps.
- **Variables.** Each one has a type, the recorded short value, and children from `items`/`attrs` (dict entries are named by their key). `truncated` comes from `more`. `change` comes from `changedVars` (innermost frame only). `scope` is global for the module frame, and argument or local otherwise. DataFrames, Series and ndarrays become a `DebugDataPreview` with shape, dtypes, columns, index, rows (missing cells shown as `<NA>`), missing counts and truncated. Values are indexes into `vals`: a visited set and depth ≤ 4 guard against cycles.
- **Timeline.** Each step becomes a line, call, return, exception or log event, with a gap marker after each gap, capped at `TIMELINE_CAP`. `output` is stdout up to the current step. `logs` lists logpoint lines up to the current step.
- **Notes.** The run is a recording. The notes also cover loops that were sampled, the step budget, the number of skipped events, an early stop (the event or time budget), cut-short output, value bounds, ignored breakpoints, recorder notes (conditions that raised, caps) and breakpoints that were never reached.
- **`setBreakpoints`** after a run behaves like this:
  - a removed or disabled breakpoint stops stopping `resume`;
  - a new or changed breakpoint adds a note that it applies on the next Debug run, because the conditions and hit counts were evaluated during the recording.
- **`cancel`** stops the worker only while a recording is in progress, so it never cuts off an unrelated run.

## Coverage (tests)

- `src/test/debugPyTracer.test.ts`, 16 tests, all run in CPython:
  - validation, unchanged options and program text without breakpoints, and `traceRun` passing files;
  - a breakpoint at iteration 7,778 of a sampled 10,000-iteration loop;
  - conditions that are false, raising or invalid;
  - a condition that prints, and one that divides by zero;
  - hit count, with and without a condition;
  - logpoint text, a logpoint that raises, and the 2,000-hit cap;
  - breakpoints in recursion past a 60-step budget;
  - no debugger fields when no breakpoints are set, and traceback frames;
  - multi-file frames across `helper.py` and `pkg/tools.py`, file-scoped breakpoints, and an exception in a workspace file;
  - the overhead measurement above.
- `src/test/debugPyAdapter.test.ts`, 14 tests:
  - capabilities;
  - abort, cancel and stop;
  - a run with no recording;
  - canned DataFrame, Series and ndarray previews and nested children;
  - start at a breakpoint with frames, arguments, scopes and another frame's variables;
  - resume to the next hit and then to the end;
  - into, over and out, and a refused out;
  - stepping out of recursion with return values;
  - an exception post-mortem with traceback and diagnosis;
  - a gap refusal in a sampled loop;
  - logpoints and changing breakpoints after the run;
  - changed values and an unreached-breakpoint note;
  - multi-file breakpoints with an active file;
  - a real pandas DataFrame preview (skipped when the test Python has no pandas).
- Existing tracer and stepper tests are unchanged and pass: `siteVisualPyTrace`, `siteVisualTraceScale`, `siteWorkspacePython*`, `siteStoryPython*`, `siteWorkspaceVisualTraceViewer`, `siteVisualUi` and `siteVisualEquivalencePython`.

## Limits

- **No live pause.** The program has already finished when the first stop is shown. A program that never ends hits the trace time limit and fails instead of pausing.
- **Replay, not reverse debugging.** Stepping back moves to the previous recorded step. Nothing is undone or re-executed.
- **Sampled loops.** Outside breakpoint lines, long loops keep head and tail iterations and checkpoints, and summarise the rest. Stepping cannot cross a gap; use Continue or a jump instead. After the event or time budget is reached, tracing stops, and later breakpoints cannot be recorded (a note says so).
- **Bounded values.** Values are snapshots at depth ≤ 3, with 12 items and 80 characters, DataFrames at 10 by 8 and ndarrays at 8 by 8. The recorder never calls the learner's own `__repr__`.
- **Conditions and log messages are the learner's own expressions.** They run in the frame and could change the program's state, for example through a method call that mutates. Their output is suppressed, and their exceptions are contained.
- **Breakpoint changes after a run** take effect on the next run, except removals.
- **A single worker.** Debugging uses the same Pyodide worker as a normal run, and Stop or cancel terminates it.
- **Multi-file.** Only `.py` files that the workspace passes are traced. Loop sampling is per main-program line, so a long loop inside a workspace file is bounded by the head and tail buffers rather than summarised. A breakpoint on the active file maps to the main program.
