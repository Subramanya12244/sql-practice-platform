# Editor + Debug Studio: final implementation report

Date 2026-12-25. Worktree `sql-practice-platform-ed-integrate`, branch `feature/editor-integrate`, one commit rebased onto origin/main `2e52b5b`. Labels follow the brief: **Verified** (implemented and verified), **Limited** (implemented with limitations), **Experimental**, **Unsupported**, **Blocked**.

Detail lives in the sibling documents: `ARCHITECTURE.md`, `SQL_DEBUGGER.md`, `PYTHON_DEBUGGER.md`, `PERFORMANCE_REPORT.md`, `TEST_REPORT.md`, `IMPLEMENTATION_STATUS.md`, `REPOSITORY_BASELINE.md`.

## 1. Features implemented

| Area | Feature | Label |
|---|---|---|
| Editor core | Owner-keyed, version-stamped diagnostics (`setDiagnostics(owner, list)`) in Monaco and CodeMirror; stale results dropped (`publishIfCurrent`) | Verified |
| Editor core | Diagnostic code, explanation, related ranges, quick fixes (confirmation required for risky fixes) | Verified |
| Editor core | Gutter marks, breakpoint toggling, execution line, inspect range, reveal, apply edits (optional `EditorApi` methods) | Verified |
| SQL intelligence | Context-aware completion (tables, aliases, columns, ambiguous columns, types, keywords), hover, signature help, JOIN ON suggestions | Verified |
| SQL intelligence | Lint with safe quick fixes; PREPARE checks in both engines | Verified |
| Navigation | Go to definition / find references for SQL (CTEs, aliases, tables) and Python (scope-aware) in both engines | Verified |
| Python intelligence | Scope-aware completion, signature help, hover; pandas/NumPy API knowledge; DataFrame columns from the last debug run | Limited (no complete type inference) |
| SQL debugger | Inspection checkpoints over real, rolled-back stage queries (FROM/JOIN, WHERE, GROUP BY, HAVING, window, SELECT, DISTINCT, ORDER BY, LIMIT, CTEs, subqueries, set operations, recursive CTE iterations) | Verified for the `SYNTAX_REGISTRY` subset; graceful "cannot debug" panel otherwise |
| SQL debugger | JOIN view: matched/unmatched rows, NULL extension, cardinality and fan-out warnings | Limited (NULL extension only for ON joins) |
| SQL debugger | Window-frame highlighting per row | Limited (over preview rows, ≤100) |
| SQL debugger | Result mismatch report vs the expected result, with hints by stage | Verified |
| SQL debugger | EXPLAIN plan tree; EXPLAIN ANALYZE only after confirmation | Verified |
| Python debugger | Record-then-replay with breakpoints (conditional, hit count, logpoints), step into/over/out/back, go to step | Verified (replay, not live pause) |
| Python debugger | Frames, variables by scope, watches, previous value, exceptions with traceback, stdout and logpoint output | Verified |
| Python debugger | DataFrame/NumPy inspector: preview, shape/dtype changes, comparisons, broadcasting explainer | Limited (preview 10×8; broadcasting from recorded shapes) |
| Debug shell | Lazy Debug Studio for SQL Practice and Python practice; session state machine with timeouts, cancellation, stale-document detection; Escape and focus restore | Verified |
| Workbench | Command palette (Ctrl/Cmd+K), shortcuts panel, editor settings, tool drawer | Verified |
| Workbench | Schema explorer, query history snapshots with diff, test explorer (per-test results, hidden tests reveal nothing), inline results | Verified |
| Mobile | Accessory key bar with customizer (bottom sheet), CodeMirror-first on touch | Verified on Chrome mobile emulation |
| Dev tooling | Vite dev fixes: libpg-query eager wasm strip; AMD `define` guard for pre-bundled UMD deps | Verified (dev only; production build unaffected) |

## 2. Existing features preserved

Routes, exercise IDs, URLs, share links and query parameters are unchanged. SQL and Python execution paths are untouched (the debugger runs its own rolled-back stage queries and its own recording run). Supabase auth and sync code is not modified. Local drafts keep their keys; new keys are registered in `LOCAL_KEYS` (`sqlp.snapshots.`, `sqlp.editor.accessory.keys` and the 3 workbench preferences). The engine choice (`?editor=`, `sqlp.editor.engine`, pointer type) is unchanged. Theme Studio tokens are used throughout (theme-token audit: 0 findings). Existing exact Python error markers keep working (sitePyMarkersWorkspace 4/4). The SQL Visualizer tests pass (siteSqlPracticeOriginalVisualizer 13/13 when run alone).

## 3. Actual files changed

161 files: 135 added, 26 modified; +24,794 / −232 lines (`git diff --shortstat origin/main HEAD`). 31 new unit test files, 8 new e2e specs, 9 docs plus 14 agent briefs.

Modified existing files: `components/{CodeEditor,PracticePanel,PythonWorkspace}.tsx`, `lib/editor/{api,monacoApi,prepareWatch}.ts`, `lib/editor/cm/{CmEditor.tsx,diagnostics,keymap,python,sql,theme}.ts`, `lib/localData.ts`, `lib/sqlEditor/{attach,completion,hover,keywords,languageService,service,shortcuts}.ts`, `lib/visual/pyTrace.ts`, `pages/PythonPracticePages.tsx`, `help/HelpTooltip.tsx` (Escape fix, see §12), `workspace/ExerciseWorkspace.tsx`, `workspace/panels/EditorPanel.tsx`, `src/test/sitePyMarkersWorkspace.test.tsx`, `vite.site.config.ts`.

New directories: `lib/debug/`, `lib/editorTools/`, `lib/pyIntel/`, `lib/snapshots/`, `lib/testExplorer/`, `components/debug/` (with `sql/`, `python/`), `components/editorTools/` (with `accessory/`, `history/`, `schema/`, `tests/`).

## 4. Architecture decisions and rationale

- **One debug contract, two adapters** (`lib/debug/types.ts`): the UI never knows whether it drives SQL or Python. Capabilities are declared, not assumed, so the UI hides what an adapter cannot do.
- **SQL debugging is logical inspection, not physical execution.** PostgreSQL has no breakpoint API. Each checkpoint runs real SQL built from slices of the learner's query in a READ ONLY transaction that is rolled back. The EXPLAIN tab is a separate view of the physical plan, labelled as such.
- **Python debugging is replay.** Pyodide runs in a worker. Live pause would need SharedArrayBuffer, so COEP, which breaks the sign-in popups that rely on COOP `same-origin-allow-popups`. The `sys.settrace` recorder captures a bounded trace (5,000 events by default), which the adapter replays. "Step back" moves through the recording; it is not reverse execution.
- **Session state machine with generations** (`lib/debug/session.ts`): late answers from a cancelled or superseded run are dropped. Adapters may extend the start timeout (`startTimeoutMs`), because a cold Pyodide start can take far longer than 30 s.
- **Lazy everything**: Debug Studio, workbench tools, the accessory bar and Python navigation load on demand. The entry bundle grew by 914 B gzip over the pre-work baseline (see §14).
- **Additive editor API**: every new `EditorApi` method is optional, so existing callers compile and behave unchanged.

## 5. SQL debugger coverage and limitations

See `SQL_DEBUGGER.md`. Supported: the clauses in §1 for queries the parser and `SYNTAX_REGISTRY` accept. Each stage is labelled executed, derived or illustrative. Limits:
- Window frames are computed over the preview rows only (≤100), and the panel says so.
- RANGE offset frames work only for one numeric ORDER BY key; interval offsets show the partition only.
- Ambiguous ties in ROWS frames show the tied rows and the reason, not a frame.
- NULL-extended rows are highlighted only for ON joins.
- EXISTS kept/dropped counts cover a sample of outer rows, labelled as a sample.
- No native SQL breakpoints; checkpoints are clause-level.

## 6. Python debugger coverage and limitations

See `PYTHON_DEBUGGER.md`. Supported: breakpoints (conditional, hit count, logpoints), stepping in all directions over the recording, frames, variables, watches, exceptions, multi-file projects. Limits:
- No live pause and no input during a debug run: the program runs to completion (or the event cap) first.
- Trace capped at 5,000 events; longer runs are truncated with a notice.
- Previews are bounded: 10 rows × 8 columns for DataFrames. The full column list (`colNames`) needs a recorder change and is not done.
- Python completion is heuristic, with no complete type inference.

## 7. Monaco/CodeMirror parity matrix

| Capability | Monaco (desktop) | CodeMirror (touch, or `?editor=codemirror`) |
|---|---|---|
| Owner-keyed diagnostics with fixes/version | Yes | Yes |
| Quick fixes | Code actions | Lint actions |
| Breakpoint gutter, execution line, inspect range | Yes | Yes |
| SQL completion / hover / signature help | Yes | Yes |
| Python completion / signature / hover | Yes | Yes |
| Go to definition / references | Yes | Yes |
| `hoverText(offset)` API | Yes (SQL wired) | Yes |
| Tab-focus toggle | Ctrl+M; macOS Ctrl+Shift+M | Same keys (macOS binding added) |
| Command palette | Ctrl/Cmd+K (replaces Monaco's F1 palette inside the workbench) | Ctrl/Cmd+K |
| Undo/redo from the accessory bar | Platform undo key | CodeMirror history commands |

Parity is checked by `e2e/editor-parity.spec.ts`, which runs the same contract on both engines.

## 8. Desktop/mobile behaviour

Desktop defaults to Monaco; touch devices default to CodeMirror and never download Monaco. On mobile, Debug Studio panels stack, the accessory bar gives the keys a phone keyboard lacks, and there is no horizontal overflow (checked in e2e). On desktop the tool drawer covers its own strip button while open. This is by design: Close and Escape work, and focus returns to the strip button.

## 9. Accessibility results

axe scans of the Debug Studio (SQL and Python), command palette, tool drawer and accessory bar are in `e2e/debug-a11y.spec.ts` and `e2e/editor-mobile.spec.ts`; the site-wide `e2e/a11y-axe.spec.ts` also runs. Results are in `TEST_REPORT.md`. Covered: keyboard-only operation, Escape and focus restore, reduced motion (transitions ≤1 ms ignored, because the site rule shortens rather than removes them), and visible focus.

## 10. Performance measurements

See `PERFORMANCE_REPORT.md`. Completion p95 6.9–12.4 ms on a 200-line query (target 150 ms; E1's benchmark). Python tracing overhead: 700k events, 39 ms untraced vs 1,466 ms traced (C's benchmark; capped by the event budget in normal use). Typing latency after this work was not measured: the machine was too loaded for a fair benchmark (see the performance report), so the typing p99 target is unverified.

## 11. Test counts and failures

Full vitest on the rebased tree: 19,673 passed, 16 failed, 45 skipped. Every failure fails on main too or passes when re-run alone; see `TEST_REPORT.md` for the per-test classification. tsc, lint, build, prerender, bundle and content guards all exit 0. The browser results are in `TEST_REPORT.md`.

## 12. Remaining defects

Fixed during release: help tooltips opened by hover took focus on any Escape, including the one that closed the Debug Studio (`help/HelpTooltip.tsx`). Two test defects in this work's own tests were also fixed (see `TEST_REPORT.md`).

Still open:


- No `undo?()`/`redo?()` on `EditorApi`; the accessory bar falls back to CodeMirror history or the platform key.
- Python full column list (`colNames`) is not recorded.
- `DebugVariable.size` and `snapshotBefore` are extension types, not contract fields (E6 request).
- No host passes `onRun` to the SQL "cannot debug" panel yet, so it has no Run button.
- Under heavy machine load Monaco can miss its 10 s CDN budget and fall back to CodeMirror. This is existing behaviour (`lib/monacoLoad.ts`).
- Python debug e2e depends on the Pyodide CDN; a slow CDN fails the first start.

## 13. Unsupported cases

Native SQL breakpoints; physical-plan stepping; live Python pause; true reverse debugging; stdin during a debug run; debugging queries outside the `SYNTAX_REGISTRY` subset (these show a "cannot debug this query" panel); Firefox/WebKit browser verification (not run).

## 14. Bundle impact

Entry JS 279,282 → 280,196 B gzip (+914 B; budget 285,000). Entry CSS 44,021 → 44,947 B (+926 B; budget 47,000). The baseline is origin/main `e8654c9` before this work; the after-figure includes the main commits since then. Largest new lazy chunks (gzip): DebugStudio 48.6 KB, EditorWorkbench 12.3 KB, pyAdapter 6.4 KB, HistoryTool 5.2 KB, AccessoryBar 5.0 KB, SchemaTool 4.9 KB, TestsTool 4.3 KB.

## 15. Git status

One commit on `feature/editor-integrate` on top of origin/main, fast-forwarded to `main` and pushed with the owner's approval ("once done deploy", then "deploy", 2026-12-25). The working tree is clean apart from `docs/editor-hybrid/qa/features/` (untracked screenshots from an earlier session, deliberately not committed).

## 16. Agent task IDs and outcomes

All agents were launched through the Agent tool in this session. E5, E6 and E9 stopped at the 5-hour rate limit and were resumed with SendMessage after the reset.

| Agent | Task ID | Outcome |
|---|---|---|
| Recon: SQL visualizer/stage runner | af2fc0c656385e6d6 | finished |
| Recon: Python runtime/tracing | aa845044466984845 | finished |
| Recon: workspace/tests/perf infra | a9cfa4a561eaf7f90 | finished |
| A editor API + quick fixes | a44ae5c092e2abb42 | finished |
| B SQL debug adapter | afbbda9b13f380101 | finished |
| C Python replay debugger | a5d60e51d39993ffe | finished |
| D Debug Studio shell | a872cfff52678e2be | finished |
| E1 SQL intelligence | aa0616dfc9deb27d2 | finished |
| E2 navigation + quick fixes | aed70d1ae48428454 | finished |
| E3 Python intelligence | a6fe31c12a5386613 | finished |
| E4 workbench + palette | abe04547c6a990ef9 | finished |
| E5 SQL debug visuals | a3baf7c7d08f1f90c | finished after resume |
| E6 Python visuals + shell | aba4072be8b3f6853 | finished after resume |
| E7 schema + history | a4fe995eeac69b45f | finished |
| E8 test explorer + inline results | ac767ce52519b56ca | finished |
| E9 mobile bar, a11y, parity | ad614a7607780b249 | finished after resume |

## 17. Token usage

From the task notifications (subagent tokens, tool uses, minutes). For E5, E6 and E9 the figures cover only the resumed run; their first runs ended at the rate limit without a usage record. The lead session's own token usage is not available.

| Agent | Tokens | Tool uses | Minutes |
|---|---|---|---|
| Recon SQL / Python / infra | 89,481 / 83,928 / 77,541 | 21 / 21 / 22 | 1 / 1 / 1 |
| A | 147,980 | 59 | 12 |
| B | 200,164 | 64 | 15 |
| C | 188,284 | 51 | 24 |
| D | 225,448 | 104 | 42 |
| E1 | 153,805 | 62 | 11 |
| E2 | 232,063 | 53 | 23 |
| E3 | 191,282 | 63 | 20 |
| E4 | 306,342 | 130 | 30 |
| E5 (resume) | 313,837 | 9 | 6 |
| E6 (resume) | 344,919 | 24 | 27 |
| E7 | 154,936 | 53 | 11 |
| E8 | 166,054 | 69 | 14 |
| E9 (resume) | 340,901 | 48 | 45 |
