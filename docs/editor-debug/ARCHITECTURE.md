# Editor + Debug Studio architecture

Status: Milestone 1 contract, 2026-12-24. Paths are relative to `frontend/src/site`.

## Principles

1. **Reuse the engines that exist.** SQL stages come from `lib/visual/exec/runStages` (real queries built from slices of the learner's text, one rolled-back READ ONLY transaction). Python steps come from `lib/visual/pyTrace.ts` (real `sys.settrace` recording). The Debug Studio is a new contract and shell on top of them, not a third engine.
2. **Say what it is.** SQL = *logical inspection checkpoints* over real intermediate relations, never "PostgreSQL breakpoints". The physical plan is a separate tab (EXPLAIN). Python = *replay of a recorded run*: breakpoints and stepping navigate a finished recording. Live pausing needs cross-origin isolation, which the site does not have (COOP `same-origin-allow-popups` is kept for sign-in popups). Stepping back is replay, not reverse execution.
3. **Nothing new in the entry bundle.** The shell, adapters and recorder changes load on the first Debug click. The editor glue (gutter, highlights) is a few hundred bytes inside the existing lazy editor chunks.
4. **Unsupported beats misleading.** A stage that was not run says why (`DebugUnit.label = "illustrative"`, `reason`). A step that was sampled away is shown as a gap.

## Layers

```
components/debug/DebugStudio.tsx  (lazy)   shell: controls, status, units/frames, variables/stage detail, timeline, errors, output, plan
        │ useDebugSession(lang)
lib/debug/session.ts                        state machine, generations, stale rejection, timeout, dispose
        │ DebugAdapter (lib/debug/types.ts)
lib/debug/sqlAdapter.ts ── lib/visual/exec/runStages, exec/plan.explainQuery, resultCompare
lib/debug/pyAdapter.ts  ── lib/visual/pyTrace.traceRun (+ breakpoint options), pyStepper
        │
EditorApi (lib/editor/api.ts) ── monacoApi.ts / cm/CmEditor.tsx : gutter marks, execution line, inspect range, version, applyEdits
```

## Contract (`lib/debug/types.ts`)

- `DebugAdapter`: `start(request, signal)`, `resume`, `stepInto/Over/Out/Back`, `goTo(index)`, `selectFrame`, `setBreakpoints`, `getVariables`, `getFrames`, `cancel`, `dispose`. `capabilities` gates every control.
- `DebugState`: status, mode, `docVersion`, `stale`, position/total, location, frames, variables, units (SQL), stage detail (SQL), bounded timeline, output, error, stopReason, notes, logs.
- SQL capabilities: breakpoints (checkpoints) yes, stepOver/stepBack yes (next/previous stage), stepInto (into a CTE/subquery block) yes, stepOut (back to the parent block) yes, intermediateResults, executionPlan; no variables/stack/livePause/conditional.
- Python capabilities: breakpoints, conditional, hit count, logpoints, into/over/out/back, variables, stack, traceReplay; `livePause: false`.

## Session (`lib/debug/session.ts`)

Statuses `idle → initializing → paused | completed | failed | cancelled`, `paused ⇄ running`, any → `disposed`. Refused transitions are no-ops. Each `start` bumps a generation; answers from older generations are dropped. A second `start` for the same document version while initializing joins the first. `noteDocVersion(v)` marks the state `stale` (never re-runs). Timeout (30 s default) aborts and reports `failed: Timeout`. `cancel()` aborts and tells the adapter (Python: terminates the worker through `stopPython`). `dispose()` on unmount / navigation.

## Editor API extension (`lib/editor/api.ts`)

Optional methods, implemented by both adapters: `getVersion`, `setGutterMarks`, `onGutterToggle`, `caretLine`, `setExecutionLine`, `setInspectRange`, `revealRange`, `applyEdits(edits, version)`. Monaco: glyph margin turned on only when marks are first set; decorations collection. CodeMirror: a gutter extension in a Compartment (installed when first used), decoration StateFields. Touch: the gutter tap target is at least 24 px wide on a coarse pointer; keyboard: F9 toggles a breakpoint at the caret (the shell binds it while the editor or the shell has focus).

## Diagnostics

`EditorDiagnostic` gains `code`, `explanation`, `related`, `fixes`, `version`. Owners stay independent (`df-engine`, `df-parse`, `sql-prepare`, `sql-lint`, `run`, `py-syntax`, `sql-debug`, `python-debug`). `lib/editor/versioned.ts` publishes a list only if the editor's version still equals the version it was computed for. Clear-by-owner = `setDiagnostics(owner, [])`; clear-all = iterate `getDiagnostics()` owners.

## Quick fixes

Deterministic only, from the token stream (`lib/sqlEditor/lexer.ts`), never regex over raw text: `= NULL → IS NULL`, `<> NULL` / `!= NULL → IS NOT NULL` (owner `sql-lint`, severity warning, code `sql-null-compare`). Applied by the learner (Monaco code action / CodeMirror tooltip button) as one undoable edit through `applyEdits` with the diagnostic's version; refused when stale. Ambiguous-column qualification and typo correction are offered only when the PREPARE check names exactly one candidate (later milestone; `confirm: true`).

## Bounds

Timeline 5,000 events; relation previews 100 rows (stage runner samples 20 by default, the adapter asks for up to 100); Python values as recorded (depth ≤ 3, 12 items, 80 chars); session timeout 30 s; Python trace `maxSteps` raised to 5,000 for debug runs, breakpoint lines always recorded.

## Python recorder changes (`lib/visual/pyTrace.ts`)

`TraceOptions` gains `breakpoints: {line, file?, condition?, hitCount?, logMessage?}[]` (optional). The tracer: (1) always records a step when it reaches a breakpoint line whose condition is truthy and hit count is reached, even inside a sampled loop, and tags it `bp: <index>`; (2) evaluates conditions and logpoint f-strings in the frame with `eval` under try/except (an error is recorded as a note, never raised into the learner's program); (3) records logpoint output separately from stdout. `traceRun` passes workspace `files` so multi-file programs trace, with each step's file recorded (`f`), learner files only.

## Workstreams (file ownership)

| Agent | Scope | Owns (may create/edit) | Must not edit |
|---|---|---|---|
| A editor | API implementation, quick fixes, versioned publisher | `lib/editor/monacoApi.ts`, `lib/editor/cm/*`, new `lib/editor/versioned.ts`, new `lib/sqlEditor/sqlLint.ts`, `components/CodeEditor.tsx`, `src/components/SqlEditor.tsx` (wiring only), tests `src/test/editorDebugApi*.test.ts*`, `src/test/sqlLint*.test.ts` | `lib/editor/api.ts` (contract; ask), debug UI |
| B SQL | SQL adapter, stage mapping, join warnings, mismatch hints | new `lib/debug/sqlAdapter.ts`, `lib/debug/sqlStages.ts`, `lib/debug/resultMismatch.ts`, tests `src/test/debugSql*.test.ts` | `lib/visual/exec/*` (read only unless a bug blocks; report it) |
| C Python | recorder breakpoints + files, Python adapter | `lib/visual/pyTrace.ts` (additive), new `lib/debug/pyAdapter.ts`, tests `src/test/debugPy*.test.ts` | `lib/pyodide.worker.ts` protocol (additive only if unavoidable) |
| D shell | Debug Studio UI, hook, lazy loader, mounting, e2e | new `components/debug/*`, new `lib/debug/load.ts`, `components/PracticePanel.tsx` and `components/PythonWorkspace.tsx` (mount a Debug button + lazy panel only), `e2e/debug-studio.spec.ts`, tests `src/test/debugStudio*.test.tsx` | adapters, editor adapters |
| Lead | contract, session, docs, integration, perf, full gates | `lib/debug/types.ts`, `lib/debug/session.ts`, `lib/editor/api.ts`, `docs/editor-debug/*` | |

## Workbench (phase 2)

`lib/editorTools/types.ts`: `ToolContext` (host, language, editor API, source, docKey, dataset, catalog, files, host actions), `ToolPanelProps`, and a command registry (`registerCommands`, `commandsFor`). `components/editorTools/EditorWorkbench.tsx` (E4) is the single host mounted in PracticePanel, PythonWorkspace and the /workspace editor: a tool strip, a lazy drawer for tool panels at fixed paths (`SchemaTool`, `HistoryTool`, `TestsTool`), the command palette, settings, `InlineResults` and the touch `AccessoryBar`. Pre-wired extension hooks so language agents never edit the editors: `sqlExtras()` (cm/sql.ts), `pythonExtras()` (cm/python.ts), `navigationExtras()` (cm/navigation.ts), `attachSqlNavigation()` (sqlEditor/navMonaco.ts, called from attach.ts). Debug Studio panels are imported through `components/debug/sql/index.tsx` (E5) and `components/debug/python/index.tsx` (E6).

| Agent | Brief | Owns (summary) |
|---|---|---|
| E1 SQL intelligence | `briefs/E1_SQL_INTEL.md` | sqlEditor completion/keywords/hover/signature/joinSuggest, cm/sql.ts `sqlExtras`, languageService providers |
| E2 navigation + fixes | `briefs/E2_NAV_FIXES.md` | navMonaco.ts, cm/navigation.ts, sqlEditor/navigation.ts, pyNavigation.ts, sqlLint.ts, quickFixes.ts, prepareWatch.ts, `watchPrepareChecks`, editorTools/navCommands.ts |
| E3 Python intelligence | `briefs/E3_PY_INTEL.md` | cm/python.ts, CodeEditor.tsx Python providers, lib/pyIntel/* |
| E4 workbench | `briefs/E4_WORKBENCH.md` | editorTools host/palette/drawer/settings/shortcuts, mounting in PracticePanel/PythonWorkspace/EditorPanel |
| E5 SQL visuals | `briefs/E5_SQL_VISUAL.md` | components/debug/sql/*, sqlStages.ts, sqlVisual.ts |
| E6 Python visuals + shell | `briefs/E6_PY_VISUAL.md` | DebugStudio.tsx, panels.tsx, components/debug/python/*, pyAdapter.ts, dataInspect.ts |
| E7 schema + history | `briefs/E7_SCHEMA_HISTORY.md` | SchemaTool, HistoryTool, lib/snapshots/* |
| E8 tests + inline results | `briefs/E8_TESTS.md` | TestsTool, InlineResults, lib/testExplorer/* |
| E9 mobile + QA | `briefs/E9_MOBILE_QA.md` | AccessoryBar, parity/mobile/a11y e2e specs |
