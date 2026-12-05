# Phase 6 review (independent)

Reviewer: Phase 6 stage 6 reviewer. Date: 2026-12-06. Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`.

## Scope and what was run

- Change set: `git diff 08d788e ee22ec7` (the seven Phase 6 commits). The later QA commit `89d701e` was read: `LabUi` now uses the shared `components/VizView`, the project-count tests now expect 18, and the lab UI test waits for the lazy editor. No finding below depends on it.
- Rules: `PHASE6_CONTRACT.md` and the inherited `PHASE5_CONTRACT.md`. The agent notes were treated as claims to check, not as facts.
- Read in full:
  - `lib/lab/{runner,validators,record,activity,items,refs,content}.ts`
  - `lib/lab/checks/{sql,python}.ts`
  - `lib/lab/pipeline/{stages,gates,validate,upload,csv,runtimes,errors,index}.ts`
  - `components/lab6/{LabRoutes.tsx,datasets/DatasetRoutes.tsx,datasets/routeData.ts,datasets/meta.ts,datasets/csvDownload.ts}`
  - `components/lab6/shared/{evidence,labSql,LabHints,meta,routeData,LabUi}.ts(x)`
  - `components/lab6/cases/CaseTaskPanel.tsx`, `components/lab6/debug/DebugWorkbench.tsx`, `components/lab6/pipeline/PipelineWorkbench.tsx`
  - the Phase 5 diffs in `lib/learning/{signals,topics,recommend}.ts`, `lib/mistakes.ts`, `lib/progress.ts`, `lib/projects.ts`, `pages/ProjectsPages.tsx`, `components/dash/LearnerSheets.tsx`, `pages/MistakeNotebookPage.tsx`
  - for context: `lib/sqlRunner.ts runRaw`, `lib/browserDb.ts`, `lib/resultCompare.ts`, `lib/tasks.ts runSqlTask/runPythonTask`
- Executed. All throwaway scripts are under `/private/tmp/claude-501/s/043377805808/scratchpad/p6review/`, run with `TZ=UTC npx vite-node --root frontend <script>` on PGlite in node, plus CPython 3.13 with pandas for the Python items.
  - `pipe.ts`: the real `buildStages` + `runPipeline` + `stageEvent` on all three pipeline scenarios, with the starter Transform and with `reference LIMIT 1`.
  - `cases/`: about 90 alternative wrong and correct queries over all 14 case studies (about 50 tasks), through `sqlResultCheck`. None of them repeats an answer in the test's WRONG map.
  - `debug/`:
    - broken and fixed versions of all 30 challenges;
    - 1 to 2 new wrong fixes for at least 8 SQL challenges (`runSqlDebugCheck`) and at least 8 Python challenges (code + tests, then + hidden, with the CSVs written by `toCsv`/`datasetCsvName`).
  - `caps/`: new wrong answers for all six capstones, at least 2 tasks each, through `runRaw` + `interpretCheck`; Python tasks through CPython.
  - The scratchpad runs in `cases/`, `debug/` and `caps/` were done by three helper agents I briefed. Their scripts and inputs are in those folders. The pipeline proof is my own run.
  - Read-only grep of the QA prerender `frontend/dist-site-p6qa` (built 17:52) for answer text.
  - A scan of every text cell of the seven `dataset.json` files for spreadsheet formula prefixes.
- Not run: the full suite, a build, Playwright, browsers.

## Summary

| Severity | Count |
| --- | --- |
| Blocker | 1 |
| Important | 6 |
| Minor | 8 |

## Blocker

### B1. The pipeline Transform item passes with the untouched starter code, and any row subset passes too

- **Where:**
  - `frontend/src/site/lib/lab/pipeline/gates.ts:65-80` (`transformGate`);
  - `lib/lab/pipeline/scenarios.ts:41,78` (the SQL starter is `SELECT <cols> FROM <source>`, with no cleaning);
  - `components/lab6/pipeline/PipelineWorkbench.tsx:97` (`recordStages`);
  - `content/lab/items.json` (`pipe:<id>#transform`, topic `sql:etl`, a graded catalogue item that counts in signals S13 and mastery).
- **Scenario:** a learner opens `/lab/pipeline` and presses Run without editing anything. Transform shows "passed" and an `attempt ok:true` event is stored for `pipe:orders#transform`. Load then fails. `SELECT ... LIMIT 1` also passes Transform; Load passes and only Analyse fails. In both cases the Transform item counts as solved, independently, in the learner model.
- **Evidence:** output of `pipe.ts`, the same for every scenario:
  ```
  orders starter  extract:passed validate:passed transform:passed load:failed analyse:idle | transform event: {"ref":"pipe:orders#transform","t":"attempt","ok":true,"n":780,"sec":4}
  orders limit1   extract:passed validate:passed transform:passed load:passed analyse:failed | transform event: {"ref":"pipe:orders#transform","t":"attempt","ok":true,"n":1,...}
  (shipments and transactions: same pattern)
  ```
  The gate checks only the column names, `rows >= 1` and `rows <= inputRows`. This breaks contract rule 5 (real results only) and the brief's point 1 (unearned success): the validator returns ok, but it does not discriminate. `siteLabPipeline.test.ts` has no test that a Transform which does not repair the data fails.
- **Fix:** make the Transform gate check results against the documented truth that is already computed:
  - The output row count must equal `inputRows`.
  - Every output row, typed with `typedCell`, must equal `repairRow(loaded, input)` for the same key.
  - Alternatively, or as well: record `pipe:<id>#transform` as passed only when Load (and the reconcile checks) also passed.
  - Add failing fixtures: the starter, `LIMIT 1`, and untrimmed values.

## Important

### I1. Capstone solutions are ungated, in the prerendered HTML, and a pass after viewing one counts as independent

- **Where:** `pages/ProjectsPages.tsx:234` and `:252` (`<details>Show a solution</details>`, rendered on the server for every SQL and Python task); `pages/ProjectsPages.tsx:157` → `lib/lab/record.ts:45` (`recordProjectCheck` writes `cap:` attempt events). No `reveal` or hint event is written when the solution is opened.
- **Scenario:** a learner opens "Show a solution", copies it, and presses Check. A `cap:<slug>#<task>` attempt `ok:true` is recorded with no help event before it, so signals S5/S13 count it as an unassisted solve. Phase 5 rule: "A revealed solution makes a later pass assisted."
- **Evidence:**
  - `grep -c "Show a solution" dist-site-p6qa/projects-lab/capstone-retail-analytics/index.html` gives 7.
  - The full reference `INSERT INTO stg_order_lines\nSELECT oi.item_id, o.order_id, …` is in that prerendered HTML.
  - The `cap:` path is new in Phase 6; before it, project passes did not feed mastery.
- **Fix:** on the first `toggle` of the details element, write `emitHintEvent("cap:<slug>#<task>", 5)` (or a `reveal` event), as `LabHints` does. Render the solution only after it is opened, so it is not in the server HTML.

### I2. Capstone checks can be passed by editing the source tables in the same script, by hard-coded figures, and by partial loads

- **Where:** `lib/tasks.ts:77-83` (`runSqlTask` runs `${learnerSql};\n${task.check}` in one transaction); the checks in `content/projects/capstone-*.md`, which recompute the expected values from the live source tables.
- **Scenarios (each one returned `ok=true`, "Check passed."; run by the capstone helper, cases in `caps/c0-c7.json`):**
  - **Editing the source.** Each of these passes:
    - retail/validate-quality-rules: `DELETE FROM order_items WHERE item_id IN (<extra duplicate lines>)`, then record no duplicates. This is the "silently dropped" behaviour the brief forbids.
    - retail/extract-order-lines: delete the cancelled orders' lines from `order_items`, then stage the rest.
    - retail/report-summary: `UPDATE orders SET status='completed'` first.
    - customer/validate-ticket-quality, inventory/validate-purchase-orders, finance/validate-ledger-and-bank: the same pattern.
  - **Hard-coded figures.** retail/report-summary passes with `INSERT INTO report_summary VALUES ('completed_orders',744),…,('dq_issues',143)`, because every figure is listed under "Expected outputs". This was not run for the other five capstones.
  - **Per-date reloads.** hr/load-department-snapshot passes with `DELETE … WHERE snapshot_date >= p_date`, and inventory/load-reorder-alerts with `as_of >= p_as_of`. The check only reloads the latest date.
  - **Upserts that skip columns.** Each of these passes:
    - retail/load-daily-sales without `orders`;
    - ecommerce/load-daily-revenue;
    - customer/load-customer-segments;
    - finance/load-bank-reconciliation.
  - **The retail reference load is not idempotent to the source.** Cancelling the only completed order in a date/region group and calling the load again leaves 591 mart rows against 590 source groups, with revenue overstated by 190.90. The upsert never deletes groups that disappear.
  - **retail/transform-fact-sales** checks only `item_id, month, region, net_amount` and `gross − discount = net`. Wrong `order_date`, `category` or `quantity` all pass.
- **Fix:**
  - Snapshot the source before the learner's SQL: run the check's reference queries in the trusted setup into `pg_temp._ref_*`, or compare against a copy in a separate schema.
  - Reload an earlier date in the per-date checks.
  - Add correction steps that delete a group and change a status.
  - Compare every output column.
  - Make report-summary depend on the learner's own upstream tables, or perturb the data in the check's setup so that hard-coded numbers fail.

### I3. Many case-study and capstone tasks do not test the concept they teach, because the data has no boundary rows

- **Where:** `content/cases/*.json` and `content/datasets/*` (generators).
- **Wrong answers that pass, case studies** (each returned `ok:true` from `sqlResultCheck`, run by the case helper with `cases/probe.ts`):
  - **hr-employee-attrition#attrition-2025:** the parentheses are dropped (`… AND termination_date IS NULL OR termination_date >= '2025-01-01'`). The explanation and H3 say the parentheses matter, but nobody was hired after 2025-12-31.
  - **logistics-delivery-exceptions#duplicate-scans:** `COUNT(DISTINCT shipment_id)`, `SUM(COUNT(*)-1)`, and grouping without `depot_id` all pass. All 20 duplicate groups have exactly 2 rows.
  - **logistics-delivery-exceptions#exception-reasons:** `COUNT(*)` instead of `COUNT(DISTINCT …)`. No shipment repeats a reason.
  - **inventory-stock-outs#below-reorder-now:** INNER JOIN + `COUNT(*)`. The prompt says every warehouse must appear even with 0, but every warehouse has 8 or more items.
  - **ecommerce-duplicate-payments#capture-vs-total:** no cancelled filter.
  - **ecommerce-duplicate-payments#true-duplicates:** `status <> 'failed'` (keeps voided rows).
  - **hr-department-performance#current-salary:** `MAX(annual_salary)`. There are 0 salary decreases.
  - **customer-churn-drivers#churn-by-cohort** and **#satisfaction-gap:** "churned = has a cancelled row".
  - Further `<` vs `<=` and DISTINCT variants listed in the helper output.
- **Capstones (same cause):**
  - HR "latest salary" equals the maximum salary.
  - HR off-by-one date windows pass.
  - The ecommerce "refunded only" rule is never tested (pending and rejected returns have NULL amounts).
  - The retail per-line rounding rule cannot be tested (0 completed lines have a sub-cent discount).
- **Python capstone tasks that pass with wrong code:**
  - hr/validate-hr-export: `to_datetime(errors="coerce")` without `format=`.
  - ecommerce/validate-double-charges: `status != "failed"`.
  - retail/validate-file-drop: a missing discount is accepted.
- **Why it matters:** the tests have one wrong answer per task. The rule they claim to cover, "the spec discriminates", holds only for that one answer.
- **Fix:** add seeded boundary rows to the generators. Then regenerate the snapshots, because rule 7 requires the snapshot to equal the generator. Rows to add:
  - a hire on 2025-12-31 and a termination on 2025-01-01;
  - a salary decrease;
  - a 3-row duplicate group;
  - a shipment that repeats an exception reason;
  - an empty warehouse;
  - a cancelled order with a capture;
  - a voided payment;
  - a pending return with an amount;
  - a sub-cent discount line;
  - a customer with both an active and a cancelled subscription.

  Alternatively, give each such task a `regressionSql` setup, as the debugging challenges have. Add the passing wrong answers above to the WRONG maps.

### I4. Debugging challenges: wrong fixes pass, a correct fix fails, and one reference breaks its own brief

- All of these were run by the debug helper (scripts `debug/harness.ts`, `debug/runpy.sh`, `debug/w/`).
- **py-mutable-default-problems:** `problems = problems or []` passes the visible and hidden tests. It drops a caller's empty list (`log=[]` stays `[]`), which breaks the brief. The hidden test only passes a non-empty list.
- **sql-current-salary:** joining on `MAX(salary_id)` per employee passes both phases (ok, primary, regression). The regression row is newest by date and by id, so it cannot catch "highest id = latest". `sql-latest-tracking-event` catches the same bug with a backfilled row.
- **py-csv-text-amounts** and **py-vat-float-rounding:** float arithmetic, and a `round(…,10)` epsilon fix, pass, although the briefs and the root cause require exact Decimal arithmetic.
- **py-month-without-year:** a correct reading ("each calendar month since the company started", with gaps filled with 0) fails the visible test `len(trend) == 107`. The data has 108 months, and 2018-05 has no hires. The brief's claim "January towers over every other month" is false: the broken output is Jan 54 against Jun 50.
- **py-swallowed-load-errors:** the reference `fixed` raises `InvalidOperation` for amount `"NaN"`, not the ValueError naming the row that the brief requires, and it loads `"Infinity"` silently.
- **sql-budget-vs-actual:** the required `0` instead of `NULL` for a cost centre with no spend is stated nowhere, in the brief or the hints. A fix without `COALESCE` passes primary and fails regression.
- **Fix:**
  - Add hidden tests or regression rows: an empty caller list; a backfilled salary row with a lower id; amounts that keep float error past rounding; `NaN`/`Infinity`.
  - Reword the month brief, or make the test accept gap-filled output.
  - Fix the `fixed` code of py-swallowed-load-errors.
  - State 0-for-no-spend in sql-budget-vs-actual.

### I5. Explanations state things that are false for the data (Phase 5 rule 6, Phase 6 rule 8)

- **`content/cases/customer-inactive-accounts.json:72`** (`inactive-by-plan`): says the LEFT JOIN + `WHERE event_date > cut-off AND event_id IS NULL` mistake "finds only customers with no events at all". Running exactly that query returns 0 rows, as it must: the date test is never true on the NULL row.
- **`content/cases/ecommerce-purchase-behaviour.json:48`** and **`content/cases/hr-employee-attrition.json:120`**: say integer division "would truncate the rate to 0". The query as written, `100 * COUNT(…) / COUNT(*)`, returns 16, 9 and 10. It is 0 only if the division comes before the `× 100`.
- **Debugging briefs:**
  - sql-referral-leaders, "several customers have brought in many": the maximum is 2.
  - sql-running-mrr: the root cause says a ROWS frame is required, but the default RANGE frame with a unique ORDER BY also passes.
- **Fix:** correct the text. Add each data claim to the `CLAIMS` checks in `siteLabCases.test.ts` and `siteLabDebugSql.test.ts`.

### I6. The pipeline records trusted stages as attempts, which pushes lab completion evidence out of the event log

- **Where:** `lib/lab/record.ts:28` (`recordStages` records every non-idle stage) and `PipelineWorkbench.tsx:97`.
- **Scenario:** each run writes up to 5 `attempt` events: extract, validate, transform, load, analyse. Extract, validate and load run only trusted code and are not catalogue items, so they carry no learner signal. The contract makes the event log the only lab completion record, capped at `EVENT_CAP` 1000. Under the contract's "Known limit", about 130 pipeline runs evict 650 events of older evidence, which can include case, debug and capstone passes.
- **Fix:** record only the learner-written stages (`transform`, `analyse`, the refs in `items.json`), and drop the others in `recordableResults`. Long term, adopt the first-pass map the contract already describes.

## Minor

### M1. Run schemas leak in the `lab-pipeline` PGlite worker

`stages.ts:289` drops only the current run's schema, and `runId` is random per run, so every run leaves `run_<id>` with its reference tables and up to 5k target rows in worker memory. In `pipe.ts`, 3 schemas were left after 9 runs (3 unique ids). Fix: drop the previous run's schema at the start of Load, or drop it after Analyse.

### M2. No live region for check verdicts and stage passes

`LabUi.tsx:50` (`Verdict` is a plain `<p>`), `CaseTaskPanel.tsx:126-133` and `DebugWorkbench.tsx:171-190`. A screen-reader user who presses Check hears nothing for "ROWS MATCH" or "NOT FIXED YET". Only errors use `role="alert"`, in `StageList.tsx:46`. The verdict text and the ✓/✗ glyph are not colour-only, which is good. Fix: one `role="status" aria-live="polite"` region per panel that announces the verdict and each stage that settles.

### M3. Some stage-3 hints come close to the full query

Case studies: payment-status, po-status-mix, status-snapshot, duplicate-references, unmatched-lines, below-reorder-now (H3 gives the whole structure). Debugging: py-mutable H3, sql-unmatched-bank H3, sql-current-salary H3, sql-coupon-exclusion H3. No numeric answer leaks were found (all hints scanned). This is a judgment call; consider moving those lines to stage 4.

### M4. Clicks are lost on a cold prerendered load until the chunk arrives

`LabRoutes.tsx:39-51` and `DatasetRoutes.tsx:41-54`. Until the page chunk arrives, the server HTML is kept inert through `dangerouslySetInnerHTML`. Anchors still navigate, but any `<button>` in that HTML does nothing and gives no feedback. The HTML comes from our own prerender, so this is not an injection risk, and the pattern does avoid React #419/#421. Fix: optionally, add `<link rel="modulepreload">` for the page chunk in the prerendered head.

### M5. Pipeline SQL can read other run schemas

The read-only policy plus `schemaQualifiers` (`stages.ts:99-108`) blocks `run_x.t` and `"run_x".t`. It does not block `query_to_xml('select * from run_other.t', …)` or `set_config('search_path', …)`, because the schema name is inside a string. The only data reachable is the learner's own earlier runs in their own browser, so the impact is nil. Note it in `PHASE6_RUNTIME_NOTES.md` instead of claiming "nothing outside the run schema".

### M6. Python tests run in the learner's namespace

`lib/tasks.ts countingHarness` runs the tests in the learner's namespace, so code that rebinds `exec` (or builtins) can make every assert "pass". It is self-deception only and the harness predates Phase 6, but Phase 6 now turns these passes into mastery events. Fix: optionally, run the tests with a fresh `builtins` reference taken before the learner's code.

### M7. `toCsv` has no guard against formula injection

`lib/lab/datasets/loader.ts` `toCsv` and `components/lab6/datasets/csvDownload.ts`. A text cell that starts with `= + - @` would be written as it is into a CSV that opens in a spreadsheet. The current data is safe: 0 of 83,962 text cells match (scanned). It is a risk for future content only. Fix: add a dataset test that refuses such cells, instead of altering the canonical text, which must stay byte-equal for the parity tests.

### M8. Contract text is inconsistent on lab sync

`PHASE6_CONTRACT.md` "Decision 3: lab records stay local only". In practice, lab evidence (events and Mistake Notebook entries for lab refs) syncs through the existing Phase 5 event and mistake paths. That is correct and additive, but the decision text should say so.

## Checked and found sound

- **Runner** (`runner.ts`):
  - A stage passes only when it resolved within its timeout and its validator returned ok.
  - The first failure stops the run; later stages stay `idle` with `blockedBy` and are never called.
  - `RuntimeUnavailableError` maps to `phase: "runtime"`.
  - A timeout aborts `ctx.signal`.
- **Evidence:**
  - `stageEvent` returns null for idle and runtime results.
  - Engine-start failures in case, debug and pipeline (`EngineUnavailable`, `RuntimeUnavailableError`, Pyodide `load`/`stopped` via `notAnAttemptPhase`) record nothing.
  - A failing reference query is not counted.
  - Pipeline cancels are dropped (`recordableResults`).
  - All writes go through `appendEvent`.
- **Assisted logic** (`evidence.ts itemStatus`, signals S13): a stage-2+ hint or stage 4 at or before the first pass makes the pass assisted. Stage 4 asks for confirmation and renders the reference only once opened. The pipeline reference reveal writes stage-4 hint events for transform and analyse.
- **LAB_KEYS:** never written. The only matches outside `contract.ts` are a comment and the older Debug Lab draft keys. `lib/lab/store.ts` predates Phase 6.
- **Persistence:** `Progress.version` is unchanged. No new persisted field; lab mistakes reuse `progress.mistakes`. "Understood" on a lab ref writes no revision entry (`progress.ts`).
- **Learner model:**
  - `catalogue()` adds lab items only when `lab` is passed, so assessments see no lab refs.
  - In a Phase 5 topic an untouched lab item is skipped (`signals.ts`, the S13 guard), so learners with no lab evidence keep the Phase 5 signals. The updated Phase 5 tests reflect this intended change.
- **SQL isolation:**
  - Case and debug runs use `runRaw` (BEGIN … ROLLBACK, transaction-control statements refused, sequences restored), queued per dataset.
  - The pipeline uses the read-only parser policy, a READ ONLY transaction, `SET LOCAL search_path`, `SCHEMA` / `IDENT` guards, and Load commits only inside `run_<id>`. It runs on its own `lab-pipeline` worker.
- **Upload caps:** bytes are checked before reading (`PipelineWorkbench.tsx:69`) and again before parsing. A line-count pre-check guards the 5,000-row cap. The one CSV parser (`etl.ts parseCsv`) and `headerNames` are reused, so there is no second parser.
- **Prerender:** route data carries metadata only (`shared/meta.ts`, `datasets/meta.ts`). These five answer strings are absent from all of `dist-site-p6qa/lab`, `datasets` and `projects-lab`:
  - a stage-3 hint;
  - an explanation;
  - a root cause;
  - a symptom;
  - a reference SQL fragment.

  The capstone solutions are the exception (I1).
- **Rendering:** no `dangerouslySetInnerHTML` of dataset or learner text. `InlineText` and `cellOf` render React text only.
- **Second sources of truth:** none found for the loader, runner, comparer or recommender. Pipeline Validate (`validate.ts`) is the stage's own row rules, built on `keyRules`; it does not duplicate `dataQuality.ts`, which holds user-defined, persisted SQL rules.
- **Data claims:** the dataset counts quoted in all six capstones were verified on the data.
- **Debugging challenges:** all 30 behave as designed, broken fails and fixed passes. Many alternative correct fixes pass. The list is in the helper output, `debug/`.
- **Case studies:** no correct answer is failed for an unstated reason. Every required column name and every rounding precision is in the prompt, and every LIMIT boundary either has no ties or states the tie-break.

## Could not verify

- The entry-chunk growth against the 10 KB budget: no build was run. By reading, the entry gains the thin route modules, `lib/lab/refs.ts`, `LAB_REF` from `contract.ts` and the `LAB_TOPICS` block in `topics.ts`. QA measures it.
- In-browser behaviour:
  - hydration of `ChunkPage` (React #418/#421 in a real browser);
  - Pyodide paths;
  - worker reset after a graded timeout (whether the dataset re-registers);
  - Firefox/WebKit.
- report-summary hard-coding for the five capstones other than retail.
- Symptom numbers already asserted by the existing tests were not re-derived, except where quoted above.
- A full accessibility audit (focus order, table semantics in `LedgerTable`) beyond reading the code.
