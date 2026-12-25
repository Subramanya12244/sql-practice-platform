# Editor + Debug Studio: repository baseline (2026-12-24)

Worktree `sql-practice-platform-ed-integrate`, branch `feature/editor-integrate`, fast-forwarded to origin/main `e8654c9` before any edit. Paths are relative to `frontend/src/site` unless they start with `frontend/` or `src/`.

## Editors

| Area | Files | Notes |
|---|---|---|
| Engine choice | `lib/editor/engine.ts` | `?editor=` param, then localStorage `sqlp.editor.engine`, then `(pointer: coarse)`. Fixed per editor lifetime. |
| Engine-agnostic API | `lib/editor/api.ts` | `EditorApi`: get/set value, selection, focus, comment, completion, `setDiagnostics(owner, list)`, `getDiagnostics`, `hoverText`. `syncDiagnostics` applies a declarative owner map. `window.__dfEditors` test hook. |
| Monaco adapter | `lib/editor/monacoApi.ts` | Markers per owner via `setModelMarkers(model, owner, …)`. |
| CodeMirror 6 adapter | `lib/editor/cm/*` (`CmEditor.tsx`, `diagnostics.ts`, `sql.ts`, `python.ts`, `keymap.ts`, `theme.ts`, `bridge.ts`) | Lazy chunk via `lib/editor/cmLoad.ts`; owner-keyed diagnostics StateField. |
| Loading | `lib/editor/useHybridEditor.ts` | Monaco from CDN with a 10 s limit, then CodeMirror, then a textarea. Monaco is never downloaded when CodeMirror is chosen. |
| SQL editor | `src/components/SqlEditor.tsx` | Used only by `components/PracticePanel.tsx` (questions, playground, mock interview, custom questions, scenarios, lessons, tutor, review, assessments). |
| Code editor (SQL + Python) | `components/CodeEditor.tsx` | Used by `/workspace` (`workspace/panels/EditorPanel.tsx`), `components/PythonWorkspace.tsx`, Daily, labs, guided labs, debug-lab, visual pages. |
| SQL language service | `lib/sqlEditor/*` (`languageService.ts`, `completion.ts`, `scopeLite.ts`, `lexer.ts`, `catalog.ts`, `useCatalog.ts`, `attach.ts`, `sqlCheck.ts`, `markers.ts`) | Schema- and scope-aware completion (aliases, CTEs), hover, parser markers (`df-parse`), engine error (`df-engine`), PREPARE pre-check (`sql-prepare`, `lib/editor/prepareWatch.ts`), SQLSTATE hints (`lib/errorRules.ts`, `lib/errorHelp.ts`). |
| Python markers | `lib/pyMarkers.ts`, `lib/pyMarkerProbe.ts`, `lib/pySyntaxWatch.ts` | Exact token ranges from 3.11+ positions (`run` owner), syntax check while typing (`py-syntax`), only once Pyodide is loaded. |
| Share links | `lib/shareLink.ts`, `components/ShareButton.tsx`, `components/ShareCode.tsx` | Non-executing. |
| Themes | `lib/monacoTheme.ts`, `lib/editor/cm/theme.ts`, `lib/theme/*` | Theme Studio colours and fonts reach both engines. |

## SQL runtime and visualizer (reused, not rewritten)

- `lib/browserDb.ts`: one PGlite worker per dataset; `runQuery`, `runStageBatch`, `runWithBudget`, `submitQuery`. 8 s timeout kills and reloads the worker.
- `lib/sqlRunner.ts`: every run is `BEGIN … ROLLBACK` under a per-DB (Web Lock) mutex; read-only policy adds `SET TRANSACTION READ ONLY`; `submit()` grades with `lib/resultCompare.ts` (`compareResults`, `rowDiff`, `diagnoseResults`), hidden-row check.
- `lib/sqlviz/*`: analyzer on libpg-query (PostgreSQL's grammar, WASM, lazy) with pgsql-ast-parser fallback; `SYNTAX_REGISTRY` (full / structure-only / unsupported); `QueryAnalysis`, `ExecutionStage` (clause, source range, exec mode, label executed/derived/illustrative).
- `lib/visual/exec/*`: `runStages(sql, {executor})` runs **real** stage queries built from slices of the learner's text under cited equivalence rules (`derive.ts`), one READ ONLY transaction always rolled back with a savepoint per stage (`batch.ts`); probes for WHERE removed rows and TRUE/FALSE/NULL verdicts, HAVING, window partitions, join matched/unmatched counts, recursive iterations, correlated per-outer-row values. `plan.ts`: `explainQuery` (EXPLAIN FORMAT JSON, optional ANALYZE under the safety check). `safety.ts`: `checkVizSql`.
- UI: `components/SqlVisualizer.tsx` → lazy `VizViewClassic.tsx`; `components/PlanTree.tsx`, `components/visual/classic/ClassicPlanLedger.tsx`, `lib/visual/planExplain.ts` (plan node help).

## Python runtime and tracing (reused)

- `lib/pyodide.worker.ts` + `lib/pyRunner.ts`: Pyodide 0.29.5 (jsDelivr), module worker, fresh namespace per run, import guard, pandas/numpy loaded from imports, multi-file workspace written to a temp dir. One final message per run (no streaming). Timeout / stop = `worker.terminate()`.
- **No live pause is possible today**: no SharedArrayBuffer, no interrupt buffer; `public/_headers` sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` (chosen for sign-in popups) and no COEP, so the page is not cross-origin isolated and `Atomics.wait` cannot block the worker.
- `lib/visual/pyTrace.ts`: a **real** `sys.settrace` recorder (`TRACER` Python, `traceRun`) returning `Trace {steps, vals, …}` with bounded values (depth 2–3, 12 items, 80 chars, DataFrame 10×8, ndarray 8×8) and sampled loops (head/tail/checkpoints; `maxSteps` 1500, detach at 400k events or 5 s). Single-file (does not pass `files`).
- `lib/visual/pyStepper.ts`: into / over / out / back over a recorded trace, refuses moves across sampled gaps. `pyDiagnose.ts`: rule-based error diagnosis. `traceStore.ts`: delta encoding.
- `lib/visual/dataProbeProgram.ts` + `lib/visual/dataframe.ts`: real AST-based pandas/NumPy stage snapshots (top-level statements and method chains).
- UI: `components/visual/PyTracePanels.tsx`, `PythonTimeMachine.tsx`, `workspace/visualizers/python/*`, `workspace/visualizers/data/*`.

## Tests and budgets

- Vitest (`frontend/vite.config.ts`, jsdom, `src/test/`, ~418 files). Relevant: `editorEngine`, `editorCodeMirror`, `editorPrepareWatch`, `sqlEditor*`, `sqlviz*` (parse, stages, exec, explain, ground truth), `sitePy*` (worker, markers, syntax), `siteVisualPyTrace`, `siteWorkspacePythonStepper`, `siteLocalData` (every new `sqlp.*`/`df.*` storage key must be registered in `lib/localData.ts`).
- Playwright (`frontend/playwright.config.ts`, `e2e/`, desktop 1440×900 + mobile 390×844 on system Chrome; Firefox/WebKit opt-in via `E2E_ENGINES`). Editor specs: `editor-hybrid`, `editor-pymark`, `editor-upkeep`, `sql-editor-ide`, `sql-editor-precheck`, `sqlviz-*`; a11y: `a11y-axe`, `a11y-basics`, `sqlviz-a11y`. Helpers: `e2e/editor-helpers.ts`.
- Bundle: `npm run check:bundle` gzips only the entry JS/CSS (budgets 285,000 / 47,000 B). Lazy chunks are not budgeted. No typing-latency or long-task benchmark exists (`scripts/qa/perf.mjs` measures routes).

## Constraints

- Entry bundle must not grow: everything new is a lazy chunk reached from a button.
- No feature-flag system; the Debug Studio is opt-in per click, so none is needed.
- No command palette or shortcut registry exists; shortcuts act only while the editor has focus.
- Storage keys must be registered in `LOCAL_KEYS`.

## Confirmed gaps (what the brief asks for that does not exist)

1. Breakpoint gutter, execution-line and inspect-range highlighting, document version, one-undo edit application: in neither engine.
2. Diagnostic codes, explanations, related locations, quick fixes, version-stamped stale rejection.
3. A debug session model, adapter contract, and a debugging shell (status, controls, frames, variables, timeline, output).
4. SQL: a step-by-step stage inspector tied to the editor, join cardinality warnings, progressive result-mismatch hints. (Stage execution, EXPLAIN and row diffs exist.)
5. Python: breakpoints (line, conditional, hit count, logpoints) honoured by the recorder so they are never sampled away; multi-file traced runs; a stack and variables view driven by breakpoints.
6. Command palette, schema explorer in PracticePanel, editor snapshots, test explorer, typing-latency benchmark.
