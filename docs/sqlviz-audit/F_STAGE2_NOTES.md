# F stage 2 notes (QA and performance)

Status log, newest last. If the coordinator resumes me, read this file first.

## Plan
1. Fix the `check:bundle` argument in `frontend/package.json` (guest edit).
2. Make the workspace enrichment chunks lazy (`workspace/sources/enrichment.ts`), and confirm the entry size.
3. Write `src/test/sqlvizCases*.test.ts`, the F_CASES ground truth, wired to B `analyzeSql`, C `stageRunner` and E `explainQuery` as each lands.
4. Write `e2e/sqlviz-*.spec.ts`.
5. Measure: where the libpg-query chunk lands, its size, and typing p99.

## Log
- 2026-12-07: stage 2 started. No B, C or E stage-2 notes exist yet, and `lib/sqlviz/` does not exist yet (CP1 is pending).
- Guest edit `frontend/package.json:17`. I re-read it first. Before: `"check:bundle": "node scripts/check-bundle-size.mjs dist-site",`. After: `"check:bundle": "node scripts/check-bundle-size.mjs",`. The default `dist-site` is still applied in `scripts/check-bundle-size.mjs:16`. `npm run check:bundle -- dist-site-none` now reads `dist-site-none`; before, it ignored the argument. CI calls it with no argument, so CI is unchanged.
- `workspace/sources/enrichment.ts`: `loadEnrichment(domain?)` now loads only the files whose prefix (`sql-`, `py-`/`python-`, `daily-`) matches the exercise id's domain. A file with no known prefix loads for every domain. `enrichExercise` passes `exerciseDomain(ex.id)`. With no argument, `loadEnrichment()` still loads everything, so the content tests are unchanged.
  - New test `src/test/siteWorkspaceEnrichmentLazy.test.ts` (3 tests). Run with `siteWorkspaceCoreSources`, `siteWorkspaceEnrichment` and `siteHintFixFB`: 4 files passed, 126 passed and 25 skipped. The 25 skips are pre-existing `skipIf` cases in `siteWorkspaceEnrichment`; that file is unchanged.
- Case suites written (my own new files):
  - `src/test/sqlvizCases.data.ts`: CASES (SQL, checks), EXPECTED (the real PGlite results) and STRUCTURE (the expected block model in B's types).
  - `sqlvizCasesGroundTruth.test.ts`: runs **now**: 34 passed.
  - `sqlvizCasesAnalyze.test.ts`: B. Skips with a reason until `analyzeSql` is exported from `lib/sqlviz/*.ts`; the module is found by glob, so no edit is needed when it lands.
  - `sqlvizCasesStages.test.ts`: C. Skips; the `wire()` adapter must be filled in from C_STAGE2_NOTES.
  - `sqlvizCasesExplain.test.ts`: E. Skips until `explainQuery` is exported from `lib/visual/classic/explain/*.ts`.
  - Command: `TZ=UTC npx vitest run src/test/sqlvizCases`. Result: 1 file passed and 3 skipped; 34 tests passed and 100 skipped.
  - `tsc` reports no errors in my files. The other 18 errors are in A's `lib/sqlEditor/scopeLite.ts` and E's `explain/*`, both work in progress.
- e2e specs written (my own new files):
  - `e2e/sqlviz-helpers.ts`: shared page helpers, a Node PGlite `reference()`, and the `READY` set plus `needs()` gate.
  - `e2e/sqlviz-editor.spec.ts` (5 tests): completion after an alias, CTE completion, the Cmd/Ctrl+Enter focus rule, Format plus lazy formatter, phone tabs.
  - `e2e/sqlviz-visualizer.spec.ts` (8 tests): Learning/Plan switch, timeline with CTE steps plus sync, structure tree to editor highlight, correlated view (C08), LEFT JOIN matched/unmatched (C03), the UNION ALL label (C18), DML refusal, EXPLAIN ANALYZE refusal for DML.
  - `--list`: 26 tests (13 × desktop/mobile).
  - Every test calls `needs(<feature>)`, which marks it `fixme` with the missing feature in the report until that feature is in `READY`. READY is empty now; I flip one feature at a time once its owner reports done and I have verified the selectors.
  - The selectors the new UI must offer:
    - `role=radiogroup` named /mode/ with radios /learning/ and /plan/ (S8, D's `ModeSwitch`);
    - `role=tree` with `treeitem`s named by CTE (D's `ClassicStructureTree`);
    - `classic-step-rail` buttons whose labels include CTE names and "UNION ALL";
    - the Monaco suggest widget;
    - phone `role=tab`s named editor/query, results and visualize.
  - D and A should tell me if they choose differently.
- Existing specs: none changed yet. S7 step-count changes will be made only when D's timeline lands, each with a comment.
- libpg-query, preliminary measurement (package files, not yet a built chunk): `node_modules/libpg-query/wasm/libpg-query.wasm` is 1,700,781 B raw, 324,028 B gzip. `lib/sqlviz/backend.ts:23,28` loads it through a dynamic `import("libpg-query")` plus `?url` for the wasm. The real chunk sizes and the entry check come from a private build: `measure-route.mjs` in my scratchpad, copied to `frontend/.tmp-sF-measure.mjs` at run time.
- Private build `DF_DIST=dist-site-sF node scripts/build-site.mjs`: exit 0, bundles compiled in 70.9 s, 1563 pages. It includes the other agents' work in progress up to this point.
  - `npm run check:bundle -- dist-site-sF` (the fixed argument, verified): entry JS **261,336 B** gzip (baseline 260,005, so +1,331; not from my change, since enrichment is route code), CSS 42,495 B (baseline 42,505). Both are within budget.
  - Route `/questions/q01-product-revenue`, measured with `measure-route.mjs`:
    - first load: **419,428 B** gzip of same-origin JS (baseline 603,715);
    - + Run All: 272,398 B;
    - + Visualize: 71,114 B (VizViewClassic chunk 53,084, now lazy, D's guest edit). `classic-viz` appears 271 ms after the click.
  - Enrichment, verified: first load fetches only `sql-hints-g1`, `sql-bank-1`, `sql-bank-2` and `sql-q01-product-revenue`, and **0** Python, pandas, NumPy or daily chunks. The baseline loaded all 12 chunks; the 8 non-SQL ones were 60,385 B gzip.
  - `formatSql` on first load: 17,626 B (baseline 73,922). A's postgresql-only dialect is in, but the chunk still loads eagerly.
  - libpg-query is **not in the entry chunk** (`site-*.js` checked). It does not load at all on this route yet, because `analyzeSql` is not wired into the visualizer. Its chunk size is measured again once D wires it.
  - Typing (519 characters, 25 ms delay, fresh page): p50 13.0, p95 20.8, **p99 22.6**, max 24.0 ms; 0 long tasks. Baseline p99 was 22.0.
  - The build, the server and `.tmp-sF-measure.mjs` were removed.
- C reached CP3 and E reached CP4.
  - **`sqlvizCasesStages.test.ts` is wired to C's runner.** It calls `runStages(sql, { executor: (items, o) => runBatch(pg, items, o), dataset, cache: false })`, as C_STAGE2_NOTES "For F" says. The skip gate is gone. New assertions:
    - C03 join metrics (unmatchedLeft and matchedPairs equal independent queries; leftRows 91);
    - M01–M04: a parse error runs nothing and carries PostgreSQL's 1-based position; M03 and M04 end in the final stage's real error;
    - X01 `iterations` rowsAdded [1, 5, 3], the CTE output is 9 rows, and the recursive step is not labelled executed.
    - Two of my first assertions were wrong, and I fixed them. First, M03's `main#from` is legitimately executed: FROM products runs, only the SELECT list fails. Second, recursion is one stage with an `iterations` array, not one stage per iteration.
  - **`sqlvizCasesExplain.test.ts` was rewritten to E's real signature** `explainQuery(analysis, exec?, …)`, with sections `A`–`G` and item `label`. B reported 32/32 failures with `TypeError … 'filter'` (explain/index.ts:70). That came from my earlier version, which called `explainQuery({ sql, blocks })` against the shape proposed in E_AUDIT; it is fixed. Two blocks now:
    - parse only: no executed or derived labels allowed; E's `checkDoc` guard must find nothing; banned phrases; determinism;
    - with C's capture as `exec` (`{ stages, results }`): at least one item labelled executed, the final row count among the executed counts, and row-count `nums` on executed items must be executed counts.
  - `sqlvizCasesAnalyze.test.ts` now runs against B's real `analyzeSql`, with no skip.
  - Run: `TZ=UTC npx vitest run src/test/sqlvizCasesExplain.test.ts src/test/sqlvizCasesStages.test.ts src/test/sqlvizCasesAnalyze.test.ts src/test/sqlvizCasesGroundTruth.test.ts` gave **4 files passed; 167 tests passed** (explain 64, stages 35, analyze 34, ground truth 34), none skipped.
  - `tsc`: no errors in my files. One error remains elsewhere in the project.
  - e2e READY is still empty: waiting for D and A.
- 2026-12-08/09. Lead decision S10: the phone layout is A's sticky "Page sections" switcher (Problem / Editor / Results). `sqlviz-editor.spec.ts`'s phone test was rewritten to match: the nav is visible, its 3 links work, Results gets `aria-current` and scrolls `#pp-results` into view with the 4 rows, Problem and Editor are still on the page, and nothing scrolls sideways. The `mobile-tabs` feature id is kept.
- Verification run of `sqlviz-editor.spec.ts` on the 12-08 build, with A's 4 features flipped. The machine was under heavy load (the run took 1.4 h). Result: 2 passed, 3 failed:
  - CTE completion and the Cmd+Enter test failed in `openQuestion`/`reload` under load;
  - mobile timed out waiting for the Results rows.
  - A debug probe then showed the results table inside `#pp-results` with 4 rows.
  - The rerun was stopped in favour of the stage-3 build. Its partial result: both completion tests passed, and Cmd+Enter failed again after 1.5 min. That one is investigated in stage 3.
- Spec changes for S7 (each carries a comment in the file):
  1. `sql-practice-visualizer-qa.spec.ts` "LEFT JOIN: the unmatched customers are named as NULL-padded": the test now seeks the JOIN step (rail label /JOIN/) and syncs before reading the text.
  2. `sql-practice-release-matrix.spec.ts` "Three-table JOIN": there are two JOIN expectations, matched in order. The first is customers ⋈ orders (in = customers, out = the 2-way join); the second, the last JOIN, is the 3-way result.
  3. `sql-practice-release-matrix.spec.ts` `runAll`: the row chip is read only from the Results panel (`#pp-results`), which affects the "grading is unaffected" test at ~line 708.
  4. `sqlviz-helpers.ts` `runAll`: it waits for a row chip OR an error box ("SQL Error" / "Not permitted" / "Timeout") in `#pp-results`, so a refused or failing run no longer burns 90 s (D item 3).
- READY now holds every feature, after checking the selectors against D's contract (radiogroup "Visualizer mode", radios Learning / Database plan, `role=tree` treeitems "CTE <name>" in the Learning tab, Structure as `role=tab`, `classic-refusal`, `plan-actual`).
- New specs (my files): `e2e/sqlviz-a11y.spec.ts` (axe in Learning and Plan mode) and `e2e/sqlviz-runtime.spec.ts` (clean console, no parser wasm on page view, wasm once after the first edit, two-tab visualization for S18).

## Stage 3 progress (2026-12-09)
- On the fresh build `dist-site-sF`, all of these passed:
  - `npx tsc --noEmit`: 0 errors;
  - `npm run lint`: exit 0;
  - `check:content-registry`: current;
  - full vitest: 349 files, 12,089 passed, 38 skipped;
  - build: 1,563 pages;
  - `check-prerender`: exit 0;
  - `check:bundle`: JS 261,866 / CSS 43,291 B.
- Lazy chunks:

  | Chunk | gzip |
  |---|---|
  | VizViewClassic | 85,911 B |
  | formatSql | 17,648 B |
  | analyze | 22,089 B |
  | libpg-query loader | 16,756 B |
  | libpg-query wasm | 324,037 B |
- Old full e2e run (log `scratchpad/sF/s3-e2e-old-run.log`): stopped at index 905, with 805 passed and 39 failure lines (19 distinct tests).
  - Cause: my runAll helpers read the chip from `#pp-results`, but it lives in the toolbar's `[aria-label="Last run"]`.
  - Both helpers are now fixed: the release-matrix one, and sqlviz-helpers, which now waits for a visible "Running…" to clear, then for "Last run" or an error box.
- Rerun r1 on LIVE (sqlviz-* plus prod-smoke, desktop and mobile): 89 passed, 2 flaky, 2 failed, 7 skipped.
  - Flaky: `/mock-interview` (`ERR_QUIC_PROTOCOL_ERROR`, network); mobile a11y passed on retry.
  - Failed: editor:57 (spec bug, see below) and runtime:51, the two-tab check, which is a **product bug**.
- editor:57 was a spec bug. The question page has no text input outside Monaco, so the old locator picked a covered field and its click timed out. The test now uses the site search box (empty), visible-filtered. A probe on live confirms that Cmd+Enter in the focused editor runs the query.
- **PRODUCT BUG (S18, owner C):** two tabs on the same question break each other's transactions.
  - Mechanism: `browserDb.ts:35-39` creates `PGliteWorker.create(w, { id: "sqlp-${dataset}" })`, so the tab-leader election puts every tab of a dataset on one PGlite connection. `withTxLock` is per tab (in-memory), so BEGIN, SAVEPOINT, cursor and ROLLBACK from two tabs interleave.
  - Probe on live (log `docs/sqlviz-audit/qa/stage3/multitab-probe.log`), with C12 and C19 run and visualized at once, gave these console errors: 34× "current transaction is aborted", 22× `cursor "__df_stage" already exists`, 12× `cursor "__df_cap" already exists`, 2× `cursor "__df_cap" does not exist`, 1× "SAVEPOINT can only be used in transaction blocks".
  - What the learner sees: tab 1's Run All ends without a row summary, and tab 2's visualizer falls back to the original 4 steps (`data-source-pipeline="original"`) instead of the stage pipeline.
  - Suggested fix: serialise across tabs with the Web Locks API (`navigator.locks.request("sqlp-tx-" + dataset, …)`) around `withTxLock`, or use PGliteWorker's own exclusive `transaction()`.
- 2026-12-09: stage 3 is complete. Full results are in `F_STAGE3_QA.md`.
  - S18 was fixed by C and verified (0 console errors).
  - Release matrix on live: 84 of 84 passed; sqlviz-* all pass.
  - Open minor issues outside the critical path: F3-02 (Visual Notes on live), F3-03 (raw JS error in the Structure tab for DML), F3-04 (phone switcher underline).
  - Cleanup done.
