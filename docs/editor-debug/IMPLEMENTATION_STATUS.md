# Editor + Debug Studio: implementation status

Labels: **verified** (implemented and tested), **limited** (implemented with stated limits), **experimental**, **unsupported**, **blocked**, **in progress**.

## Log

- 2026-12-24 22:40: worktree `ed-integrate` fast-forwarded 49d9a1b → e8654c9 (origin/main). `npm ci` (node_modules had react-router-dom 6.30.6 against the lockfile's 7.18.8; `tsc -b` failed on `StaticRouter` before the reinstall, clean after).
- 2026-12-24: recon done by 3 read-only agents (SQL visualizer, Python runtime, workspace/tests); baseline written (`REPOSITORY_BASELINE.md`).
- 2026-12-24: contract written: `lib/debug/types.ts`, `lib/debug/session.ts`, `EditorApi` debug extension + diagnostic extras in `lib/editor/api.ts`; `ARCHITECTURE.md`; briefs in `briefs/`.
- 2026-12-24: agents launched (see table).

## Agents

| Agent | Brief | Task | Status |
|---|---|---|---|
| A editor | `briefs/A_EDITOR.md` | API in both engines, versioned publisher, sql-lint quick fixes | done: 13 test files 140/140 (new: sqlLint 9, editorVersioned 4, editorDebugApi 10); lint ok. Debug CSS injected at runtime (keeps entry CSS flat). Also touched `lib/sqlEditor/languageService.ts` (sql-lint publish next to df-parse). No keyboard-focusable gutter (F9 via `caretLine`). |
| B SQL | `briefs/B_SQL.md` | SQL adapter, stage mapping, join warnings, mismatch hints | done: debugSqlStages 15/15, debugSqlAdapter 13/13, debugSqlMismatch 7/7 on real PGlite (counts checked against independent queries); lint ok. Limits: line-span checkpoints; FROM input counts null; LIMIT-without-ORDER warning structural. |
| C Python | `briefs/C_PYTHON.md` | recorder breakpoints + multi-file, replay adapter | done: debugPyTracer 16 + debugPyAdapter 14 = 30/30 on CPython 3.13.9 and 3.14.6 (pandas); existing trace/stepper/story tests 367/367; tsc + lint ok. To re-run: siteVisualEquivalencePython (after `tb` addition). |
| D shell | `briefs/D_SHELL.md` | Debug Studio UI, hook, mounting, e2e | done: debugSession 12/12 (+1 lead test for `startTimeoutMs` = 13/13), debugStudio 17/17, e2e debug-studio 4/4 on a production build (desktop + mobile). Found: SQL parser broken under `dev:site` (pre-existing, lead fixing vite config); cold first Python run exceeded the 30 s session timeout (lead added `DebugAdapter.startTimeoutMs`); Python page sticky-column cut-off (assigned to E4). |

## Milestones

| # | Scope | Status |
|---|---|---|
| 1 | baseline, contract, diagnostics, state machine, lazy shell | done |
| 2 | SQL stages, JOIN, WHERE/GROUP/HAVING, result comparison | done |
| 3 | Python breakpoints, stepping, variables, stack, exceptions | done (replay; no live pause) |
| 4 | CTE/subquery, window, checkpoints, EXPLAIN | done (limits in SQL_DEBUGGER.md) |
| 5 | DataFrame/NumPy inspector, schema explorer, test explorer, history, palette | done |
| 6 | parity, mobile, performance, a11y, full regression | done except the after-typing benchmark (see PERFORMANCE_REPORT.md) |

## Phase 2 (owner request 2026-12-24: next phases, good UI, 9 agents)

Pre-wired by the lead before launch: `lib/editorTools/types.ts` (tool context + command registry), stub panels in `components/editorTools/`, extension hooks `sqlExtras` / `pythonExtras` / `navigationExtras` (wired in `CmEditor.tsx`), `attachSqlNavigation` (wired in `attach.ts`), `components/debug/sql/index.tsx` and `components/debug/python/index.tsx` (DebugStudio imports re-pointed). Agent D frozen out of shell files.

| Agent | Brief | Status |
|---|---|---|
| E1 SQL intelligence | `briefs/E1_SQL_INTEL.md` | done: sqlIntel 27/27 (completion p95 6.9–12.4 ms on a 200-line query, target 150 ms); existing sqlEditor* + editorCodeMirror 103/103. Ambiguous bare column is EntryKind `ambiguous`. Limits: single-column FK snippets; one signature per function. |
| E2 navigation + quick fixes | `briefs/E2_NAV_FIXES.md` | done: editorNavSql 26/26, editorNavPython 12/12, sqlQuickFix 17/17, editorNavCm 12/12 (+ existing sqlLint, editorPrepareWatch, editorDebugApi = 91/91). Lead wired its 3 hand-offs (PREPARE fix version in CmEditor, catalog into both lint paths, Python Monaco navigation lazily in CodeEditor): 9 files 133/133. Limits: no GROUP BY alias resolution, single-file Python, no attribute resolution. |
| E3 Python intelligence | `briefs/E3_PY_INTEL.md` | done: pyIntel 35/35, pyIntelEditor 6/6, pyIntelMonaco 1/1; existing editorCodeMirror 26, sitePyMarkersWorkspace 4, siteMonacoTheme 18, siteRuntimeResiliencePython 9 pass; 3,000-line analysis ≈ 21 ms. Runtime columns key convention `py:<slug>:<file>` sent to E4/E6. Limits: assignment following, not type inference. |
| E4 workbench (palette, shortcuts, drawer, mounting) | `briefs/E4_WORKBENCH.md` | done: editorWorkbench 13/13, editorWorkbenchShortcuts 16/16, 13 related suites pass; e2e editor-workbench 8/8 desktop + mobile (palette, lazy drawer, axe clean, no 390 px overflow, Python sticky fix). Keys `sqlp.editor.shortcuts`, `sqlp.editor.accessory`, `sqlp.editor.inlineResults` (preference). Lead follow-ups: sitePyMarkersWorkspace docKey assertions updated (4/4); `/workspace` passes `ws:<exercise.id>` as docKey (workspace UI 93/93). Trade-off: inside the editor Ctrl/⌘+K opens the palette, so Monaco's Ctrl+K chords are replaced (single-key equivalents exist; rebindable), and F1 opens this palette instead of Monaco's. |
| E5 SQL debug visuals | `briefs/E5_SQL_VISUAL.md` | done (resumed after the 5-hour limit): debugSqlVisual 21, debugSqlVisualPanels 11, debugSqlStages 15, debugSqlAdapter 13, debugStudio 19 = 79/79; e2e debug-sql-visual 4/4 (port 5205, desktop Monaco + mobile); window frames checked row by row against PGlite `array_agg … OVER`. Limits: frames over preview rows only (≤100); RANGE offset only for one numeric key; NULL-extension only for ON joins; EXISTS counts over a sample |
| E6 Python debug visuals + shell polish | `briefs/E6_PY_VISUAL.md` | done (resumed): debugPyVisual 13, debugDataInspect 16, debugPyAdapter 14, debugStudio 19 (+2 focus tests), debugSession 13 = 75/75. `startTimeoutMs` 35 s warm / 100 s cold; Escape + focus restore; runtime columns fed to Python intel. e2e debug-py-visual: desktop 3/3 in an earlier run; final run hit Pyodide CDN slowness (lead reruns). Not done: full column list (`colNames`) needs a recorder change |
| E7 schema tool + history | `briefs/E7_SCHEMA_HISTORY.md` | done: editorSnapshots 17/17, editorSnapshotsUi 8/8, editorSchemaTool 9/9; key `sqlp.snapshots.` (learner). Wiring via `useSnapshots` handed to E4. No e2e of its own. |
| E8 test explorer + inline results | `briefs/E8_TESTS.md` | done: editorTests 27/27 (5 run the harness in CPython), editorInlineResults 12/12. Host publishing handed to E4. Granularity: Python graded check gives counts + failures; SQL grading stops at the first failing check. |
| E9 accessory bar + parity/mobile/a11y e2e | `briefs/E9_MOBILE_QA.md` | done (resumed): editorAccessory 25/25; desktop parity + debug-a11y 30 passed, 1 flaky, 1 failed (focus on close, fixed afterwards by E6; lead reruns); mobile 7/7. Open: no `undo?()`/`redo?()` on EditorApi (bar uses CM history / platform key) |
- 2026-12-24 23:50: lead renamed Monaco command id `df.applyConfirmedFix` → `dataforge-apply-confirmed-fix` (siteLocalData scan treated it as a storage key; 4/4 pass).
- 2026-12-24 ~00:05: lead fixed a pre-existing dev-only bug: under `npm run dev:site` Vite pre-bundles libpg-query with esbuild, so the config's wasm-strip transform never ran, the eager `instantiate()` fetched `/questions/libpg-query.wasm` (HTML fallback) and the SQL parser failed (visualizer + Debug Studio). `vite.site.config.ts` now strips the same line in `optimizeDeps.esbuildOptions`. Verified in a dev page: `SqlDebugAdapter.start` → paused, 5 executed checkpoints (77 → 37 rows). Production builds were never affected.
- 2026-12-25 ~00:20: lead fixed a second dev-only bug found by E9: pre-bundled UMD deps (moo inside pgsql-ast-parser) saw Monaco's global AMD `define` and exported nothing (`moo_1.keywords is not a function` on Monaco pages). `vite.site.config.ts` sets `optimizeDeps.esbuildOptions.define = { define: "undefined" }`. Production unaffected (no built chunk contains `define.amd`). Verified in a dev page with `window.define.amd` set: SqlDebugAdapter → paused, 4 checkpoints.
