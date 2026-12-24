# Python error markers (feature/editor-pymark)

Audit item A-19: a Python error marked the whole line. Now the editor marks the token that failed, and a syntax check marks
SyntaxErrors while the learner types. All of this is uncommitted work in the `-ed-pymark` worktree.

## Design

Python already reports exact positions, so the site uses them instead of guessing. All values below were checked against
Pyodide 0.29.5 (CPython 3.13.2) in Node:

| Source | Lines | Columns |
|---|---|---|
| Traceback frame (`traceback.extract_tb`) | `lineno`, `end_lineno` (1-based) | `colno`, `end_colno`: 0-based **UTF-8 byte** offsets |
| `SyntaxError` (and `IndentationError`, `TabError`) | `lineno`, `end_lineno` | `offset`, `end_offset`: 1-based **code points**. `end_offset` is often `0`, `-1` or equal to `offset` (unknown) |

Editors count UTF-16 code units: Monaco columns and CodeMirror offsets both do. Every column is converted using the real text of
the line. A tab is one column in all three systems.

1. **Runtime errors (worker).** After a failed run, the worker reads the exception that Pyodide stores in `sys.last_exc` /
   `sys.last_value`. It reads it only when the exception's type name matches the `PythonError.type` that JavaScript received,
   so an old exception is never used. The probe (`_df_error_info`) returns two things:
   - the SyntaxError fields, when the exception is a SyntaxError;
   - the frames from `"<exec>"` (the code that ran) and from the run's temporary directory (the workspace files). It keeps the
     deepest 50.

   `pickErrorLocation` then chooses the location:
   - **Learner SyntaxError first.** A SyntaxError's own position wins when it is in learner code.
   - **Otherwise the deepest learner frame.** Library and Pyodide frames are ignored.
   - **File mapping.** `"<exec>"` becomes `file: null`, which means the code that was run. `<runDir>/pkg/mod.py` becomes
     `"pkg/mod.py"`, but only when that file is in the workspace.
   - **Tests phase.** The tests are also compiled as `"<exec>"`. Before the tests run, `_df_mark_own(ns)` records every `"<exec>"`
     code object that can be reached from the learner's functions and classes, including nested lambdas and comprehensions. This
     inspection never accesses an attribute that could run learner code. In the tests phase:
     - only frames that use those code objects count;
     - a `"<exec>"` SyntaxError belongs to the tests, so it is ignored.

   The result goes to the page as `PyResult.errorLocation`. `errorLine` and the friendly traceback text are unchanged.
2. **The page** turns the location into a range with `errorMarkOf` / `locationToRange`, using the text of the file that ran.
   - **Vague positions.** When Python gives no column, the marker covers the line without its indentation. When the end is
     unknown, it covers the word, the run of indentation, or the one character at the start. When the start is past the end of
     the line, it covers the last character. When the line is one past the last line (EOF), it covers the end of the last
     non-blank line.
   - **Marker message.** It is the exception line plus the existing plain-language hint (`pyMarkerMessage`).
3. **Syntax check while typing.** The CodeEditor watcher waits 700 ms after the last change, then calls `checkPythonSyntax`
   (pyRunner) with the latest text.
   - **Not loaded.** It resolves `skipped/not-loaded` at once when no warm worker exists. It never creates a worker, so it never
     starts the ~10 MB download.
   - **Busy.** While a run is active or queued, the check waits. A newer check replaces it. It is sent when the runner is idle.
   - **No answer.** A check with no answer within 3 s is dropped.
   - **In the worker.** The worker answers at once: `skipped` while a run is in progress, otherwise
     `compile(src, "<exec>", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)`, which compiles the code and never runs it. A full
     compile also catches compiler errors such as `'return' outside function`. Top-level `await` is allowed, as in Pyodide's own
     runner.
   - **Not an attempt.** Nothing is recorded: no `classifyError`, no attempt, no progress.
   - **Answers.** An answer for text that has changed since is dropped. `ok` clears the markers, and also clears a *run* marker
     whose kind is `syntax`. `not-loaded` (Python went away) clears the markers. `busy` and `superseded` keep the current markers.
4. **Monaco glue** (`CodeEditor.tsx`) uses two marker owners: `run` (the last run's error) and `py-syntax` (the check while
   typing). Each one clears only its own markers.
   - **New props.** `errorRange` gives the exact range; when it is missing, `errorLine` still marks the whole line. `docKey`
     names the document shown; when it changes, the `py-syntax` markers are cleared.
   - **When markers apply.** They are applied on mount, so a marker set before the lazy editor loaded is still shown. The syntax
     check runs only while `language === "python"`, so CSV and JSON tabs in the workspace are never checked as Python.

## Files

New:
- `frontend/src/site/lib/pyMarkers.ts`: the pure mapping. It has no imports except `pyErrors`.
- `frontend/src/site/lib/pyMarkerProbe.ts`: the Python source of the probe, shared by the worker and the CPython tests.
- `frontend/src/site/lib/pySyntaxWatch.ts`: the editor-agnostic debounce watcher.
- Tests: `frontend/src/test/sitePyMarkers.test.ts`, `sitePySyntaxCheck.test.ts`, `sitePyMarkersWorkspace.test.tsx`, and
  `frontend/e2e/editor-pymark.spec.ts`.

Changed:
- `lib/pyodide.worker.ts`:
  - loads the probe into a private namespace at boot;
  - keeps `ready` and `running` flags;
  - adds the `{kind:"syntax"}` message;
  - reports the `runDir` and calls `_df_mark_own` before the tests;
  - sends `errorLocation`.
- `lib/pyRunner.ts`:
  - adds `PyResult.errorLocation`;
  - adds `checkPythonSyntax`, `PySyntaxCheck` and `SYNTAX_CHECK_LIMIT_MS`;
  - routes syntax replies away from the run handler;
  - resolves deferred and pending checks when the runner goes idle or the worker is terminated.
- `components/CodeEditor.tsx`: the `errorRange`/`docKey` props, the two marker owners, and the watcher.
- `components/PythonWorkspace.tsx`:
  - `errorMark` (file, line and range) replaces `errorLine`;
  - the marker is shown only while its file is the active tab;
  - both Run and Check Tests use the location.
- `workspace/adapters/python/adapter.ts` (`toRunOutcome(r, code)`), `workspace/types.ts` (`error.range`),
  `workspace/panels/EditorPanel.tsx` and `workspace/ExerciseWorkspace.tsx`: the exercise workspace passes the range through.
- `components/daily/LessonUi.tsx`: daily lessons now mark run errors (they did not mark them before).

## Pure API for the CodeMirror adapter

```ts
import { locationToDiagnostic, errorMarkOf, rangeToOffsets, offsetsToRange, locationToRange, type PyErrorLocation, type PyDiagnostic } from "lib/pyMarkers";
import { createPySyntaxWatcher, type PySyntaxMark } from "lib/pySyntaxWatch";
import { checkPythonSyntax } from "lib/pyRunner";

// Run error -> CodeMirror Diagnostic {from, to, severity, message} (UTF-16 offsets into `source`):
const d: PyDiagnostic | null = r.errorLocation && (r.errorLocation.file ?? activeFile) === shownFile
  ? locationToDiagnostic(shownSource, r.errorLocation, pyMarkerMessage(r.error)) : null;
// or, for a workspace: errorMarkOf(r, { ranFile, sources }) -> { file, line, range{line,col,endLine,endCol,kind}, message },
// then rangeToOffsets(source, mark.range) -> { from, to }.

// Syntax check while typing (one watcher per editor; call update on every doc change, dispose on unmount):
const w = createPySyntaxWatcher({ check: checkPythonSyntax, onMarks: (marks: PySyntaxMark[]) => {
  // marks[i].diagnostic is {from, to, severity, message, source: "python-syntax"}; [] means clear
}});
```

Conventions:
- `PyRange` has 1-based lines and 1-based UTF-16 columns, with an exclusive end (the Monaco `IRange` convention).
- `PyDiagnostic` uses 0-based UTF-16 document offsets with an exclusive end (the CodeMirror convention).
- `pyLines` splits on `\n`, `\r\n` and `\r`, as Python does.

## Tests

| File | Tests | What |
|---|---|---|
| `src/test/sitePyMarkers.test.ts` (node) | 27 | 23 pure: byte, code-point and UTF-16 conversion (é, €, emoji, tab, clamping), frame choice (deepest learner frame, library frames skipped, workspace and nested-folder files, unknown files and `..` rejected, tests-phase `own`, tests-phase SyntaxError ignored, SyntaxError in an imported file, `compile()` of a string), range rules (unknown end, indentation, past EOL, EOF+1, CRLF and CR), offsets and diagnostics, message, `errorMarkOf`. 4 run the **real probe under CPython** (local 3.14): `_df_syntax` cases, `_df_error_info` byte columns, tests-phase ownership (method, nested lambda, function; a tests-side assert gives no marker), type-name mismatch |
| `src/test/sitePySyntaxCheck.test.ts` (node, mocked Worker) | 9 | not loaded: skipped and no worker created; ok and error replies with location and message; waits during a run, superseded, sent after it; a syntax reply never settles a run with the same id; Stop with a check in flight or waiting; worker `skipped` becomes busy; timeout; watcher debounce (700 ms) with stale results dropped, clear, keep and not-loaded-clears; `syntaxMarks` |
| `src/test/sitePyMarkersWorkspace.test.tsx` (jsdom) | 4 | multi-file: Run from main.py marks `xs[0]` in helpers.py only while helpers.py is shown; Check Tests marks a token in solution.py with é before it; a syntax kind is passed; `toRunOutcome` range |
| `e2e/editor-pymark.spec.ts` (desktop, real Pyodide) | 1 | see the result below |

Existing suites run with the changes: `siteWorkspaceVisualPythonWorkspace` (4), `siteRuntimeResiliencePython` (9),
`siteWorkspace` (…), `sitePyQueue` (…), `siteRuntimeResiliencePyRunner` (…). See the summary below.

## Gaps

- The tests phase identifies learner code by reachable code objects. A learner function that is reachable only through a data
  structure (for example a lambda stored in a dict) is not marked during tests, so the old line fallback from the diagnoser applies.
- Pyodide's `linecache` holds no source for `"<exec>"`, so the traceback text still shows no source line. That is unchanged.
- A run marker stays until the next run, except a fixed SyntaxError, which the syntax check clears. Monaco moves markers as the
  learner edits.
- Pages that pass no `errorLine`/`errorRange` still mark nothing for run errors. These are Python assessments, guided labs,
  DebugLab, DataStudio and SessionRunner. Their editors do get the syntax check (it is in CodeEditor).
- The syntax check starts only after the first run on a page, because Python must already be loaded. After the heap budget
  recycles the worker (PY-017) or after Stop, it waits for the next run.
- When the learner types during a long run, the check is sent when the run ends. The worker may then answer a check just before
  the next queued run starts, which delays that run by about 1 ms.
- Firefox and WebKit were not run. The CodeMirror wiring is the parallel agent's work.
