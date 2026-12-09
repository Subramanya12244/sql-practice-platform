# D stage 2 notes: visualizer UI

Owner: agent D. Resume file: keep it current. Rules: SQLVIZ_NEXT_CONTRACT.md, SQL_EDITOR_VISUALIZER_AUDIT.md (S7-S10, S17). No commit, no deploy.

## Plan

1. Quick wins (independent of B/C/E):
   - lazy-load VizViewClassic on QuestionPage (guest edit: import lines 4-5 + `Panel id="visualize"` block);
   - ExplainPanel gets real run data (QuestionPage.tsx:333) via `ClassicExplainPanel` + a result bus from the host;
   - layout offset at ~510 px pane (compact head, collapsible SQL);
   - groups: theme heat tints + printed keys (S9); mermaid + React Flow controls themed; Motion Studio speed on the board;
   - ember focus outlines removed (global ring), UNION ALL label, set-op highlight colour.
2. `lib/visual/classic/viewModel.ts`: D-owned view types; adapters `fromLegacy(viz, trace)` now and `fromPipeline(analysis, stages, results, explain)` when B/C/E land.
3. Views: timeline, structure tree, CTE graph, join, group, window, correlated, set-op, plan ledger, explanation renderer, fallback, mobile tabs.
4. Tests: vitest for viewModel and views; existing visualizer e2e on a private build `DF_DIST=dist-site-sd`, port 5844.

## Status log

- Stage 2 started. B `types.ts` present (CP1). No `lib/visual/exec`, no `lib/visual/classic/explain` yet.
- Quick wins done: classic CSS conformance (no ember focus outlines, no gradient/shadow/round track, step bar 2 px), group colours = theme heat tints `--heat-1..4` + printed group number (`cx-gkey`), set-op mark colour (steel) and default mark colour, React Flow chrome themed via `--xy-*` vars scoped to `.vizc`, board durations x Motion Studio `speedScale`. New: `components/visual/classic/vizResult.ts` (run bus) + `ClassicExplainPanel.tsx`.
- Correction to D_AUDIT D-12: mermaid picks its theme at render time; my dark screenshots toggled the class after render, so the light mermaid was partly my method. The real defect is that it does not re-render on a theme switch. The visualizer will use its own SVG CTE graph instead.
- 2026-12-07, views on the legacy path (work toward CP5). Built:
  - `lib/visual/classic/viewModel.ts`: pure view model. `timelineFromLegacy` / `timelineFromPipeline` (groups per block, C's labels downgraded, never upgraded), `treeFromAnalysis` / `treeFromLegacy`, `cteGraphFromAnalysis` / `cteGraphFromLegacy` + `layoutCteGraph`, `windowFns` + `frameText` (default frame spelled out), `joinViewsFromLegacy`, `correlatedFromResult` (reads C's `outer.*` / `inner.*` / `verdict` columns; unknown shape gives null), `planRows` (loops, per-loop rows, SubPlan/InitPlan/CTE tags), `refusalFromAnalysis` (S3, from `statement.readOnly`), `SOURCE_TEXT`.
  - `lib/visual/classic/legacyParse.ts`: bridge until B's `analyzeSql`. pgsql-ast-parser with location tracking gives the statement kind, the read-only verdict (DML, DDL, utility, data-modifying CTE) and CTE ranges. B's `tokenize` closes each body, because the parser's end offset stops before a final ")". No regex. It returns B's `StatementInfo` shape.
  - Components (`components/visual/classic/`): `SourceChip`, `ClassicModeSwitch` (radiogroup "Visualizer mode", Learning | Database plan, arrow keys), `ClassicPlanLedger` (`plan-estimate` / `plan-actual`, est rows, actual rows / loop, loops, timings toggle), `ClassicStructureTree` (ARIA tree, roving focus, arrows/Home/End/Enter; selecting sends the range to `onClause`), `ClassicCteGraph` (HTML buttons over SVG lines, replaces mermaid), `ClassicStepRail` upgraded (block group headers outside the buttons, `data-source`, non-executed steps dashed).
  - Host `VizViewClassic.tsx`:
    - parses first. Data-changing SQL is refused in Learning (`classic-refusal`; no rail; nothing runs except plain EXPLAIN) and opens on Structure, as before;
    - EXPLAIN ANALYZE is enabled only when the parse tree says read-only (S4); otherwise a disabled button with the reason;
    - the mode switch drives the Execution plan tab (all five tabs kept);
    - publishes the run to `vizResult`;
    - rail labels come from the timeline model (UNION ALL fixed);
    - a "Query structure" tree shows beside the steps when the query has CTEs, subqueries or branches;
    - Structure tab: CTE graph instead of mermaid; Plan tab: the ledger.
  - `ClassicPlayer.ownsKey`: keys inside `[role=tree]` / `[role=radiogroup]` are not playback keys.
  - D-07: query box max 4.75rem below a 40rem container.
- 2026-12-07, **Learning view migrated to C's pipeline**, per the lead's decision after C's CP3:
  - The host runs `runStages(body, { executor: browserExecutor(dataset), dataset, signal, schema })` together with the original `visualize()`. When the run is safe, has stages and a B analysis, `ClassicPipelineView` renders the Learning tab. Playback count = `run.stages.length` (S7), and `classic-viz` carries `data-source-pipeline="stages"`.
  - Otherwise (parser unavailable, refused by C, failed) the original steps render, as before (`data-source-pipeline="original"`). The unit suites that mock `browserDb` without `runStageBatch` take this path, so they are unchanged.
  - Pipeline steps:
    - Rail: one button per C stage, with group headers per block. Non-main steps carry a visually hidden block prefix ("CTE order_totals: FROM"), so the button text names the block (F's timeline spec reads the button text).
    - Main-query clause steps that map one-to-one onto an original stage (`legacyStageMap`) keep the original RowFlow board, teach card and tables. That view is unchanged; it gets bug fixes only.
    - Every other step (CTE body, subquery, branch, recursive, block result) renders from `StageCapture`: an output table, the per-outer-row view (`subquery-eval`), iterations, partitions, removed rows, verdict counts, join counts, C's rule note and notes, and the stage SQL.
    - The final result comes from `main#final`.
  - E's `explainQuery(analysis, { stages, results })` feeds a new `ClassicExplainDoc` (sections A to G, a source chip on every item; items with a `stageId` / `range` seek and highlight). It also feeds the per-step explanation of non-mapped steps (items with `refs.stageId`).
  - Structure tree and CTE graph come from B's analysis (`treeFromAnalysis` / `cteGraphFromAnalysis`) in pipeline mode. Tree selection holds its own range over the seeked step's range.
  - Plan: C's `explainQuery(body, { dataset })` (READ ONLY). The S5 line "Estimates use planner statistics gathered when this dataset loaded (ANALYZE)" shows when `statistics` is true. EXPLAIN ANALYZE goes through C (`analyze: true, timing: true`), with the original path as fallback.
  - Catalog (C's follow-up): the new `VizViewClassic` prop `schema?: SchemaCatalog` takes A's EditorCatalog. Without it, the host sends one read-only `liveCatalog(run)` query per visualization and passes the result to both `runStages` and `visualize`. QuestionPage has no catalog today; A or the owner of that page can pass it through the prop.
  - The correlated overlay (pipeline after the trace, on legacy steps) is removed. The per-row view lives on the subquery's own step.
  - Editor caret: `nodeAt` picks the innermost **block** (clauses skipped), per A's contract.
  - Tree a11y fix: a treeitem is named by its own label and count (`aria-label`); its detail goes in `aria-describedby`. Before the fix, `name: /order_totals/` matched the `big_orders` item too, because that item's text "reads order_totals" was part of its name.
- 2026-12-08, lead live-build review, fixes:
  1. Branch names: `blockLabel` now gives `branch N · <first table>` (written order), `UNION ALL of the branches` for the set-operation block, and `… in WHERE of CTE big_orders` for nested subqueries. Rail labels come from the step kind (`stepLabel`): FROM/WHERE/…, `UNION ALL` for the combine step, `RESULT` for a block's result, `FINAL` for the learner's query. C's "UNION ALL → UNION ALL" pair is now `UNION ALL → RESULT`.
  2. One count source: on mapped steps the teach card's "Logical step n of m" is restated with the pipeline index and count, the same numbers the player shows.
  3. Captions: "CTE line · after FROM" and "CTE line · FROM". C's "FROM · CTE line" titles are no longer shown as labels.
  4. Compact rail: block names sit inline before their steps (a 2px rule marks the block boundary), so the headers no longer take one line each.
  5. Structure tab: it is a `role=tab` named "Structure". In pipeline mode the CTE graph renders from B's analysis (unit: `siteClassicStage2` clicks the tab and finds `group "CTE dependency graph"` and the `CTE top … reads big` node).
  6. A's note (RowFlowClassic returned null when a stage had no board): every pipeline step now has a board. Unmapped steps draw C's rows through `boardStage` (an original-shaped Stage built from the capture). RowFlowClassic no longer returns null: it renders its region with "No rows to draw for this step". The capture table is in the tables region on every unmapped step.
- Test fix: `siteSqlPracticeVizUi.test.tsx` ("does not import the Cinema") read `lib/visual/classic/*` non-recursively and broke with EISDIR on E's new `explain/` folder. It now reads recursively (`readdir {recursive, withFileTypes}`), so nested folders are checked too.
- Coordinator 2026-12-07: the owner saw screenshots and wants no design change. The "New here?" strip still overlaps bottom-left at 1440. **A owns it**; recorded here for A.

## Checks run (2026-12-07)

- `npx tsc --noEmit -p tsconfig.json`: no errors in D files. The remaining errors are in other agents' in-progress files: E `lib/visual/classic/explain/*`, A `PracticePanel.tsx` / `WorkspaceSide.tsx`, B `lib/sqlviz/build.ts` / `scope.ts`.
- `npx eslint` on every D file touched: clean.
- `TZ=UTC npx vitest run` siteClassicArchitecture, siteClassicInteraction, siteClassicLayout, siteClassicPlayerInit, siteClassicSum, siteClassicVisualizerUi, siteSqlPracticeOriginalVisualizer, siteSqlPracticeVizUi, siteClassicViewModel: 9 files, 148 tests passed. siteClassicStage2.test.tsx (new): 6 passed. siteClassicViewModel.test.ts: 19 passed after legacyParse cases were added.
- `DF_DIST=dist-site-sd node scripts/build-site.mjs`: exit 0. `node scripts/check-bundle-size.mjs dist-site-sd`: entry JS 261,744 B gzip (budget 285,000), CSS 43,288 B (budget 47,000), ok.

## Guest edits

- `frontend/src/site/pages/QuestionPage.tsx`, lines 4-6 (import block): `VizViewClassic` is now `lazy(() => import(...))`; `ExplainPanel` import replaced by `ClassicExplainPanel`.
- `frontend/src/site/pages/QuestionPage.tsx`, inside `Panel id="visualize"` (D's block): `<VizViewClassic>` wrapped in `<Suspense fallback=... data-testid="classic-loading">`; `<ExplainPanel>` replaced by `<ClassicExplainPanel ctx exec>` (real run data).
- `frontend/src/test/siteSqlPracticeVizUi.test.tsx`, test "the classic visualizer does not import the Cinema…": readdir made recursive (one block).

- 2026-12-09, A's regression report and the coordinator's re-run:
  - `rowflow-identity` / `rowflow: null` (qa line 105, release-matrix "all regions on step N"): fixed in the product. Every pipeline step has a board: mapped steps keep the original RowFlow with its identity line, and unmapped steps draw C's rows (`boardStage`). RowFlowClassic never returns null.
  - Per-step counts (`classic-counts` in / out): unmapped steps now render them too, from C's counts.
  - Mapped steps keep their original rail labels (`COUNT`, `SUM`, `JOIN`, …) through `legacyLabel(viz.stages[L], cards[L].label)`. Release-matrix "COUNT (no rail step matches)" is fixed.

## Spec changes for F (behaviour legitimately changed by S7; please edit with a comment)

1. `sql-practice-release-matrix.spec.ts` matrix "Three-table JOIN" (both themes): the pipeline has one JOIN step per join (`main#join` x2). The spec's `st("JOIN", /JOIN/, …)` takes the first match, a 2-way join (out 100); it expects the 3-way result (99). Match the **last** JOIN step, or add an expectation for each join.
2. `sql-practice-release-matrix.spec.ts:708` "grading is unaffected": after Next, step 1 is now the JOIN step. Its original join view prints exact "2 rows" spans inside `classic-tables`, and `runAll`'s `getByText(/^\d[\d,]* rows?$/).first()` picks those instead of the Results chip (got 2, expected 75). Scope the chip lookup to the Results panel. It passed before only because step 1 used to be GROUP BY.
3. `sqlviz-visualizer.spec.ts` lines 123 and 140 (DML refusal, plan-mode DML), desktop and mobile: the product behaves as the spec asks. A probe on the private build showed the refusal text visible, 0 rail buttons, and the Database plan ledger for UPDATE. The tests time out in the helpers: Run All of a refused DML never shows "N rows", so `runAll` waits 90 s, twice per test, past the test timeout. Do not wait for a row count when the run is expected to be refused (or mark the tests `test.slow()`).
4. Pipeline step counts and order differ from the original steps (S7). A spec that reads step 0 for join facts must click the JOIN step. The qa "LEFT JOIN unmatched" case passed on the last build.

## Last e2e runs (private build `dist-site-sd`, port 5844; deleted afterwards)

- `npx playwright test e2e/sql-practice-original-visualizer.spec.ts e2e/sql-practice-visualizer-qa.spec.ts --project=desktop --retries=0` (build 4): 39 passed, 2 failed (qa ORDER BY NULLs `rowflow: null`, now fixed; qa LEFT JOIN, now passing).
- `npx playwright test e2e/sql-practice-visualizer-qa.spec.ts e2e/sql-practice-release-matrix.spec.ts --project=desktop --retries=0` (build 5): 57 passed, 15 failed. The 12 matrix count failures and the COUNT label are fixed in build 6; the others are listed above.
- Re-run of only the failures on build 6, `-g "[light] (Three-table JOIN|GROUP BY with SUM|GROUP BY with COUNT SUM AVG|HAVING|NULL handling|Q01 Product Revenue):|a second, different query replaces|grading is unaffected|LEFT JOIN: the unmatched customers"`: 7 passed, 2 failed (F items 1 and 2).
- F's `sqlviz-visualizer.spec.ts`, run as a temporary ungated copy (`e2e/zz-d-local-sqlviz.spec.ts`, deleted after the run), desktop + mobile, build 5: 11 passed, 4 failed, 1 skipped (desktop-only skip). The failures are F item 3 (DML x2 per project). Mode switch, timeline (CTE steps, real counts, Home/End sync), structure tree to editor highlight, correlated C08 (real averages), LEFT JOIN C03 (FISSA, PARIS, matched count) and UNION ALL C18 passed.
- `node scripts/check-bundle-size.mjs dist-site-sd` (build 6): JS 261,866 B gzip (budget 285,000), CSS 43,291 B (budget 47,000), ok.
- Unit: `TZ=UTC npx vitest run` siteClassicArchitecture, siteClassicInteraction, siteClassicLayout, siteClassicPlayerInit, siteClassicSum, siteClassicVisualizerUi, siteSqlPracticeOriginalVisualizer, siteSqlPracticeVizUi, siteClassicViewModel, siteClassicStage2, siteVisualRowFlow: 12 files, 197 passed. tsc: no errors in D files. eslint on D files: clean.

## API offered to others

- **To A (editor sync):** the visualizer reports a selected range through the host prop `onClause(range: [start, end] | null)`. Offsets are UTF-16 into the visualized SQL: trimmed, with the trailing `;` stripped. QuestionPage wires it to `highlightInEditor`. Steps, the structure tree and the CTE graph all use it. Proposal: A keeps `highlightInEditor` (or its replacement) as the single sink. The reverse direction (caret in a CTE selects its tree node) needs from A a `caretOffset` (or `onCaret(offset)`) prop on `VizViewClassic`. D will map it to the deepest tree node whose range contains it. Not wired yet; waiting on A.
- **To C:** D consumes `StageRun` as documented. `correlatedFromCapture` reads `StageCapture.perOuterRow`; when it is absent, the view says "not captured".
- **To E:** `SOURCE_TEXT` and `SourceChip` for the A–G renderer; a label is copied, never upgraded.
- **To F:** `data-source-pipeline` on `classic-viz` (`stages` | `original`). Pipeline step counts differ from the original step counts (S7), so the existing visualizer specs need the expectation updates S7 assigns to F (see "Checks run"). Contract selectors: radiogroup `Visualizer mode` with radios `Learning` / `Database plan`; `plan-estimate`, `plan-actual`; `classic-refusal`; `role=tree` with treeitems labelled `CTE <name>`; `data-refused="true"` on `classic-viz`.

## Open questions

- S17 says plain EXPLAIN runs on demand in Plan Mode. The host still runs plain EXPLAIN eagerly, because `planCost` / `planRoot` feed history and Supabase sync (`vizHistory`, `dataSync`). It only plans; nothing is executed. Coordinator: is keeping it eager acceptable, or should the history lose the plan cost?
- **To C:** the join capture has counts only. F's C03 spec wants the unmatched rows (FISSA, PARIS). The LEFT JOIN step maps to the original FROM stage, so the original unmatched sample shows there. A `join.unmatchedLeftSample` / `unmatchedRightSample` (a Relation) in `StageCapture` would let the join lane drop that bridge.
- **To A:** the "New here?" strip overlaps bottom-left at 1440 (owner screenshots). A owns the fix. Also: pass the editor's `EditorCatalog` to `VizViewClassic` (`schema` prop) once QuestionPage has it.
- **From A (2026-12-08, added by A at the coordinator's request):**
  - Fixed the strip: on the question page it now sits in an in-flow slot above the IDE (`OnboardingSlot`). It is covered by `e2e/sql-editor-ide.spec.ts`.
  - The catalog is held in `PracticePanel`, not in QuestionPage. Lifting it out for `VizViewClassic` is a follow-up for A, and it touches D's visualize block, so D should confirm before A wires it.
  - **Release matrix, for D.** `sql-practice-release-matrix.spec.ts:387` "[light] SELECT and WHERE" fails on A's private build (`dist-site-sa`, desktop) with "all regions on step 4". Every region reports `"4"` except `rowflow: null`.
    - `RowFlowClassic.tsx` returns null when a stage has neither `summary` nor `board` (`if (!summary && !board) return null;`), so the `rowflow` sync region vanishes on that step.
    - Either render an empty `data-testid="rowflow"` shell carrying `data-step-index`, or have the spec skip regions that are not shown.
    - The later matrix cases timed out while the shared machine was stalled, so they say nothing either way.
  - **`rowflow-identity`, for D and F.** No component under `src/` renders `data-testid="rowflow-identity"` any more; only unit tests reference it.
    - `sql-practice-visualizer-qa.spec.ts:105` (`openVisualizer`) waits for it after `classic-viz` is visible, so every visualizer-qa case that opens the visualizer times out there. On A's build that was desktop "SELECT-WHERE", "INNER JOIN", "editor and grading are unaffected" and "light: … fits its pane".
    - Either restore the identity line in `RowFlowClassic`, or F updates the gate (S7).
