# Phase 6 stage 4: capstones (projects agent)

Date 2026-12-05. Branch `phase6/data-engineering-lab`, worktree `sql-practice-platform-phase6`. Port 5707. I ran no git write commands.

## Done

- I added six capstones to the **existing** Projects Lab, as Markdown projects in `content/projects/`. There is one project system: the same parser, page, status model, completion rule, pipeline drawing, plates and portfolio. The capstones appear in `/projects-lab` because the index globs `content/projects/*.md`. No route was added.
- Each capstone has these sections: problem statement, business requirements, dataset (with a link to `/datasets/<slug>`), technical requirements, an architecture diagram (mermaid, read by `pipelineModel`), 7 tasks, expected outputs and "Your project summary".
- Each capstone's 7 tasks cover extract, validate, transform, load, analyse and report. 6 tasks are SQL and 1 is Python (pandas). **Every task is graded by execution**:
  - SQL tasks use `runSqlTask`. The learner's SQL and the check run in one rolled-back transaction on the full lab dataset.
  - Python tasks use `runPythonTask`, with visible and then hidden tests.
- There are no checklist and no decision tasks, so nothing is self-checked. The "report" step is an executed SQL task too.
- The checks reconcile results, never code text:
  - Schema checks: exact column names and types in order, and the primary key, from `information_schema` and `pg_index`.
  - Row-level reconciliation: `EXCEPT ALL` in both directions against a reference query over the source tables.
  - Aggregate reconciliation: totals.
  - Per-rule row sets for the data-quality tables.
  - A recomputed figure for each report metric.
- Every load task has an **idempotent re-run test** inside its check. The learner writes the load as a SQL procedure and calls it. The check then does the following:
  1. Snapshots the target table.
  2. Calls the procedure again. The table must be unchanged.
  3. Applies a realistic source correction: a changed order line, a cancelled subscription, a new refund, a corrected salary, a restock adjustment or a newly matched bank line.
  4. Calls the procedure a third time. The table must reconcile with the corrected source.

  This catches a plain `INSERT` (it fails on the second run), `ON CONFLICT DO NOTHING` (it misses the correction), an additive upsert, an upsert that leaves stale rows, and a delete that wipes other dates.
- The "Expected outputs" figures were produced by running the reference report on the real data. A test asserts that the table equals the reference output.

## Capstones and tasks

Check types used below:

- **schema+rows+total**: exact schema, primary key, row count, row-level `EXCEPT ALL` both ways, and one aggregate.
- **rule sets**: each data-quality rule's rows must equal the violations in the source, and no other rules are allowed.
- **rows+total**: row-level reconciliation and totals.
- **idempotent**: the load check described above.
- **metrics**: every report metric is recomputed from the source.
- **py hidden**: visible tests, then hidden tests (`runPythonTask`).

| Capstone (slug, dataset) | Tasks (id: check) |
| --- | --- |
| Retail analytics pipeline (`capstone-retail-analytics`, `ds-sales`) | `extract-order-lines`: schema+rows+total · `validate-quality-rules`: rule sets (order before signup, duplicate product line) · `validate-file-drop`: py hidden (pandas file validation) · `transform-fact-sales`: rows+total (per-line discount, integer-division trap) · `load-daily-sales`: idempotent (upsert; correction: quantity change) · `analyse-region-growth`: rows (LAG per region) · `report-summary`: metrics (6) |
| HR workforce analytics (`capstone-hr-workforce`, `ds-hr`) | `extract-employees`: schema+rows+total (latest salary) · `validate-review-coverage`: rule sets (review without rating, missing 2025 review) · `validate-hr-export`: py hidden · `transform-salary-scd2`: rows (type 2 validity ranges) · `load-department-snapshot`: idempotent per date (delete-then-insert for `p_date`; 2024 rows must survive a 2025 reload; correction: salary change) · `analyse-attrition-2025`: rows · `report-summary`: metrics (6) |
| Customer segmentation (`capstone-customer-segmentation`, `ds-customer`) | `extract-customers`: schema+rows+total (MRR from active subscriptions) · `validate-ticket-quality`: rule sets (open ticket, missing satisfaction) · `transform-customer-features`: rows+total (90-day window) · `transform-segments-pandas`: py hidden (segment rules at the boundaries) · `load-customer-segments`: idempotent (upsert; correction: a cancellation) · `analyse-segment-summary`: rows · `report-summary`: metrics (6) |
| E-commerce reporting pipeline (`capstone-ecommerce-reporting`, `ds-ecommerce`) | `extract-orders`: schema+rows+total (payments and returns without fan-out) · `validate-payments`: rule sets (double charge, capture mismatch) · `validate-double-charges`: py hidden · `transform-order-revenue`: rows+total · `load-daily-revenue`: idempotent (upsert; correction: a pending return refunded) · `analyse-device-funnel`: rows (cumulative funnel) · `report-summary`: metrics (7) |
| Inventory monitoring (`capstone-inventory-monitoring`, `ds-inventory`) | `extract-stock-ledger`: schema+rows+total (running balance; RANGE-frame trap) · `validate-purchase-orders`: rule sets (late, short, overdue open) · `transform-stock-position`: rows+total (ledger as of 2025-03-31, open orders) · `load-reorder-alerts`: idempotent per date (a restocked item must disappear; other dates untouched) · `analyse-supplier-otd`: rows · `analyse-reorder-plan`: py hidden · `report-summary`: metrics (6) |
| Financial transaction analysis (`capstone-finance-transactions`, `ds-finance`) | `extract-journal`: schema+rows+total (debits = credits) · `validate-ledger-and-bank`: rule sets (unbalanced entry, duplicate bank line, unmatched bank line) · `validate-bank-matching`: py hidden (greedy amount/date matching) · `transform-monthly-pnl`: rows+total (signs by account type) · `load-bank-reconciliation`: idempotent (upsert; correction: a new match) · `analyse-budget-variance`: rows (fan-out trap) · `report-summary`: metrics (6) |

Totals: 6 capstones, 42 tasks (36 SQL, 6 Python), 42 automated, 0 manual. There are 81 plausible wrong solutions in `src/test/fixtures/labCapstoneMutants.json`, at least 1 per task. Each is either a single replacement in the reference or a complete alternative.

## Files

New:
- `frontend/src/site/content/projects/capstone-retail-analytics.md`, `capstone-hr-workforce.md`, `capstone-customer-segmentation.md`, `capstone-ecommerce-reporting.md`, `capstone-inventory-monitoring.md`, `capstone-finance-transactions.md`
- `frontend/src/test/siteLabCapstones.test.ts`
- `frontend/src/test/fixtures/labCapstoneMutants.json`
- `docs/roadmap/PHASE6_CAPSTONES_NOTES.md` (this file)

## Hooks edited (minimal, outside the content)

1. `frontend/src/site/lib/projects.ts`: added `labDatasetSlug(dataset)` and `ensureProjectDataset(dataset)`.
   - A project names a lab dataset as `dataset: ds-<slug>` (the `pgDatasetId` form).
   - `ensureProjectDataset` registers the lab dataset once, via a lazy `import("./lab/datasets/loader")` that calls `loadDataset` and then `registerWithPglite`. So no second loader or worker exists, and the loader stays out of this module's chunk.
   - A failed load is forgotten so it can be retried. Other datasets resolve immediately.
2. `frontend/src/site/pages/ProjectsPages.tsx`, four one-line changes:
   - The page prefetches a lab dataset on mount. The old `registerDataset({ url })` path still serves every other dataset.
   - `TaskPanel` awaits `ensureProjectDataset` before `runQuery`, in both Run and Check (`sqlOn`), so a quick click cannot hit an unregistered dataset.
   - The header dataset link goes to `/datasets/<slug>` for lab datasets. It used to go to `/playground?db=`, which does not know `ds-*` ids.
   - The task label shows `SQL · <slug>`.
3. `frontend/src/site/components/projects/ProjectUi.tsx`: 6 `PROJECT_ICON` entries and their lucide imports. A test requires an icon for every project.
4. `frontend/src/site/content/tracks.json`: 6 entries in `projects` (the registry that `siteTasks` and `sitePyContentNotes` compare with the files).

`lib/tasks.ts` was not changed. I touched no `lib/lab/**` file, no check, dataset, case or debug content, and none of the stage 3 UI agent's files.

## Existing tests updated (intended changes, each commented in the file)

- `siteProjectsLab.test.ts`, `siteProjectStatus.test.ts`, `siteProjectsMotionModel.test.ts`, `siteProjectsMotionView.test.tsx`: the project count goes from 12 to 18. Still 7 projects have a checklist.
- `siteTasks.test.ts`:
  - The SQL content test loads `ds-<slug>` datasets with `toSql(dataset.json)`, the way the page does. So it now also executes the capstones' solutions and starters.
  - The rule "every project has at least two decision tasks" now exempts `capstone-*`, which must have none (they carry only executed checks).

## Decisions

- **Completion rule:** `projectStatus` counts checklist tasks. Completed needs every box ticked, and `isSelfChecked` then labels the project "self-checked". A checklist report step would therefore have made capstone completion depend on self-attestation. I made the report an executed SQL task and used no checklist, so **the completion rule needed no hook**. A test asserts the following for every capstone: all checks passing gives Completed, `isSelfChecked` is false, and one missing check gives In progress.
- **No decision tasks:** the brief asks for executable checks through `runSqlTask` and `runPythonTask`. Decision tasks are graded in the browser against a fixed answer, but they execute nothing, so the capstones have none.
- **Each SQL task stands alone.** Every Check runs in its own rolled-back transaction, like the existing projects. A task that needs earlier logic therefore says so: the load and analyse steps rebuild the transform inside the task. Load starters include the reference transform `SELECT` and leave conflict handling as the TODO, which matches how the existing projects reuse the fact build.
- **Python tasks are self-contained.** Each one carries an inline CSV excerpt in the code: real dataset rows, plus labelled "what-if" or problem rows where a test needs them. Hidden tests build their own frames. The project page's Python workspace has no hook that puts lab dataset CSVs into the virtual file system, and adding one would have meant changing `PythonWorkspace`, so I did not.
- **Performance:** the 8 s query timeout applies per Check. My first customer checks used correlated scalar subqueries and took about 1.9 s per task in node. I rewrote them as pre-aggregated joins, and they now take under 0.1 s. Slowest reference Check per capstone in node (PGlite, warm): retail 190 ms, HR 520 ms, customer 74 ms, ecommerce 125 ms, inventory 47 ms, finance 29 ms.
- **Diagrams** keep the plate height of 260 or less (`siteProjectsMotionModel`). Some edges are drawn from staging or the SCD dimension (for example `stg --> fact`, `dim --> snap`), where that table holds everything the next step needs.
- **Generation:** I wrote the Markdown and the mutant fixture with a scratch generator that ran every reference, starter and mutant before writing. The committed Markdown is the source of truth: edit it directly and keep the fixture's `from` strings in step (a test checks that each one still occurs in the reference).

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/projects.ts src/site/pages/ProjectsPages.tsx src/site/components/projects/ProjectUi.tsx src/test/siteLabCapstones.test.ts src/test/siteTasks.test.ts src/test/siteProjectsLab.test.ts src/test/siteProjectStatus.test.ts src/test/siteProjectsMotionModel.test.ts src/test/siteProjectsMotionView.test.tsx
DAILY_PYTHON=<venv313 python> TZ=UTC npx vitest run src/test/siteLabCapstones.test.ts src/test/siteTasks.test.ts src/test/siteProjectsLab.test.ts src/test/siteProjectStatus.test.ts src/test/siteProjectsMotionModel.test.ts src/test/siteProjectsMotionView.test.tsx src/test/sitePyContentNotes.test.ts src/test/siteWorkspaceLinks.test.ts src/test/siteIconAndMotionUi.test.tsx --poolOptions.threads.maxThreads=2
```

Without `DAILY_PYTHON` (or `.venv-daily`, or a `python3` with pandas), the Python test is skipped, and its title states the reason.

## Evidence (this session)

These are the commands I ran and the lines I saw, after re-reading the commits that landed during the stage (9a7ada0, cc401b8, c8d2325, 5a3e223). None of them changed a file the capstones depend on. The per-source import scan in `pyodide.worker.ts` (5a3e223) is compatible with the capstones: their CSV sits inside a Python string in a `.py` source, and the rendered Pyodide check below passed with it.

- **Generator** (`npx vite-node <scratch>/build.ts`): ran every reference, starter and mutant on PGlite before writing. It printed `ALL OK`.
- **vitest** (the 9 files in "How to test", `DAILY_PYTHON` set, `TZ=UTC`):
  - `✓ src/test/siteLabCapstones.test.ts (26 tests) 49705ms`
  - `Test Files  9 passed (9)`
  - `Tests  144 passed (144)`
  - The CPython test for the 6 Python tasks ran; it was not skipped.
- **tsc** (`npx tsc --noEmit -p tsconfig.json`): exit 0.
- **eslint** (the 9 touched source and test files): exit 0.
- **Private build** (`DF_DIST=dist-site-p6p node scripts/build-site.mjs`): exit 0, `Prerendered 1223 pages (1196 in sitemap) → dist-site-p6p/`. The only warnings were the existing PGlite `eval` and `nodefs` warnings.
- **Rendered check:** I served the build with `node scripts/serve-dist.mjs dist-site-p6p --port 5707` and drove it with Playwright (channel chrome, service workers blocked, 1280×900). Results:
  - `/projects-lab` lists all six capstone titles.
  - Retail `transform-fact-sales` starter, with no seed: Check shows `column "month" does not exist`. This is a real PGlite error from the lab `sales` tables, so the dataset hook registered and queried them.
  - The task label renders `SQL · SALES` (uppercased by CSS). The header has 1 link to `/datasets/sales`.
  - With the reference seeded into the editor through localStorage, `Check passed.` for:
    - retail `extract-order-lines`
    - retail `load-daily-sales`
    - finance `load-bank-reconciliation`
    - customer `load-customer-segments`
  - After the retail load passed, the progress bar read `1/7 automated checks passed · 0 manual review requirements`.
  - HR `report-summary` **Run** showed `Result of the last statement (6 rows; rolled back)` with `active_headcount 242`. This is the learner's own report, computed from their SQL.
  - Retail `validate-file-drop` in the real Pyodide workspace (reference seeded): `All visible and hidden tests passed.`
  - Console errors: only the intentional starter error (`column "month" does not exist`), which the PGlite worker logs. There were no page errors.
  - First run, a harness issue rather than a product one: two retail reference Checks failed because my seed script skipped existing localStorage keys, so the editor kept the starter. With an unconditional seed, both passed.
- **Cleanup:** I stopped the server by its task id and deleted `frontend/dist-site-p6p`. Afterwards, nothing was listening on port 5707.

## Open issues and not verified

- **Final summary panel:** the project UI does not build a summary from the learner's results. `ProjectProgress` stores only `passed`, `code`, `at` and `message` per task. The closest real feature is **Run** on the report task, which shows the learner's own `report_summary` (rolled back). A persisted summary panel would need a UI change (a `ProjectsPages` or `projects-motion` component) and possibly a stored result. I did not fake one.
- **Python in Pyodide:** in the test suite the Python tasks ran in CPython 3.13.9 with pandas 2.3.3 and numpy 2.2.5, not in Pyodide (0.29.5: Python 3.13.2, pandas 2.3.3). See the evidence section for the one rendered Pyodide check.
- **No browser timing on a phone profile:** the timings above are desktop node only.
- **Evidence and learner model:** capstone attempts go through the existing project path (`withTaskResult`, `saveProjectProgress`, `dataSink().project`). They write no `cap:<slug>#<task>` events through `lib/lab/record.ts`. Wiring `LabItemRef` `cap:` refs into the Phase 5 event log is stage 5 (integration owner) work.
- **Entry chunk:** `projects.ts` gains one dynamic `import()` stub and two small functions. I did not measure the gzip delta.
- **Pipeline flow strip:** the page's "Pipeline architecture and validation flow" line still prints `Dataset: ds-<slug>`. That is cosmetic, and I left it unchanged to keep the hooks minimal.
- **Data note discrepancy (not mine):** `PHASE6_DATA_FINANCE_LOGISTICS_NOTES.md` gives the unmatched bank lines total as -12168.66. The dataset outcome answer and PGlite both give +12168.66, so the capstone uses +12168.66.
- I did not run the full suite or the e2e suites (QA owns those).

## Review fixes (2026-12-06, PHASE6_REVIEW.md I1, I2, I3 capstone part)

### I1: "Show a solution"

- `pages/ProjectsPages.tsx`: the `<details>` with the reference is now `SolutionReveal`.
  - The reference is not in the server HTML and not in the DOM until the learner asks for it.
  - While the task is not passed, the learner confirms first (`confirm`). A passed task opens directly.
  - On a capstone (lab dataset), opening it writes one `reveal` event for `cap:<slug>#<task>` through `lib/lab/record.ts recordProjectReveal` (new helper, `appendEvent`). A reveal at or before the first pass makes the pass assisted (S5/S13).
- Non-capstone projects: the same component, so the same gate and confirmation (same few lines). They write no event: their passes never fed the learner model.
- Test: `src/test/siteProjectSolutionGate.test.tsx`.
  - `renderToString` of two capstone pages and one older project contains no reference line.
  - Cancel shows nothing and records nothing; accept shows the reference and records one reveal.
  - Reveal then pass gives `assistedSolves` 1; pass then reveal gives `independentSolves` 1.
- **Not fixed (outside the allowed files):** the page JSON embedded in the prerendered HTML (`__PAGE__`, from `routes.tsx` `data.project`) still carries every task's `solution` and `check`. Removing it needs `entry-server.tsx` / `redactPageData` to strip them, plus a lazy load of the full project on reveal and on Check, as PY-015 does for Python exercises.

### I2: checks against an immutable source

- `runSqlTask` runs the learner's SQL first and the check after, in one transaction, so a check cannot copy the source before the learner runs. Every SQL check now starts by proving that the source is the original data:
  - `CREATE TEMP TABLE _df_src AS SELECT (<md5 of every row of every dataset table>) = '<hash>' AS pristine`.
  - The final verdict is false when `pristine` is false, with "your SQL changed the source tables (...)". This covers DELETE, UPDATE, INSERT, ALTER, TRUNCATE, and a temp table that shadows a source table.
  - The check's own reference queries therefore read the original data. The check's own corrections and boundary rows come after the fingerprint.
  - In node the fingerprint costs about 10 ms.
  - **If a dataset is regenerated, the hash changes.** `siteLabCapstones` "fingerprints the source first" fails and prints the new hash. Replace it in every check of that capstone; the expression sits in the check's first line.
- **Report-summary** is a **view** in all six capstones. The check compares every figure with a recomputation, then changes the source inside its transaction (cancellations, new rows, boundary rows) and compares again. Typed-in figures fail, both as a view of `VALUES` and as a table: a new generic test covers all six capstones.
- **Loads:**
  - Every load check ends with corrections that change every non-key column of an existing row, then calls the procedure again and reconciles. This catches upserts that skip columns.
  - Where groups can disappear, the check also cancels or removes their source rows: retail day/region, ecommerce day, finance bank line. The retail, ecommerce and finance reference loads now delete rows whose group disappeared; the retail load used to keep 591 rows for 590 groups.
  - Per-date loads (HR snapshot, inventory alerts) reload the **earlier** date after a correction that affects it, and check that the other date is untouched. This catches `DELETE ... >= p_date`.
  - The customer load check also overwrites one mart row with wrong values, so an upsert that skips `as_of` fails.
- **Every output column is compared** where only some were: retail `fact_sales`, ecommerce `fact_order_revenue`, inventory `stock_position`, customer `customer_features`.
- **Reference fixes:**
  - finance `report-summary` `dq_issues` now counts a matched duplicate bank line;
  - inventory `report-summary` `reorder_alerts` uses the load step's rule (not discontinued by 2025-03-31).
  - Both figures are unchanged on the real data, and the Expected outputs tables are unchanged.

### I3: boundary rows the data never had

The check inserts the boundary rows itself, inside its transaction, so the learner's logic must be re-runnable. Tasks that needed it changed form:

- **Extract into a PK staging table** becomes a full-refresh procedure that the learner calls once. Changed: HR `refresh_stg_employees()`, customer `refresh_stg_customers()`, ecommerce `refresh_stg_orders()`.
- **Transform, analyse and validate** become views. Changed:
  - retail `fact_sales`;
  - HR `dq_issues` and `mart_attrition_2025`;
  - customer `customer_features` and `mart_segment_summary`;
  - ecommerce `dq_issues` and `fact_order_revenue`;
  - inventory `stock_position`;
  - finance `dq_issues`, `fact_monthly_pnl` and `mart_budget_variance`.
- Instructions, starters and solutions say so. Tasks whose concept the real data already exercises stay tables.

Boundary rows, by capstone:

- **Retail:** three completed lines whose discount ends in half a cent (per-line rounding versus total rounding, and no rounding at all).
- **HR:**
  - a salary decrease (latest versus MAX);
  - hires and terminations on 2025-01-01, 2025-12-31 and 2024-12-31;
  - a review without a rating;
  - an employee on staff on 2024-12-31 who left in 2025.
- **Customer:**
  - an active plus a cancelled subscription for one customer;
  - tickets and an event on 2025-10-02 and 2025-10-03 (the 90-day edge);
  - an MRR of exactly 400.
- **Ecommerce:**
  - a pending and a rejected return that carry an amount;
  - a late refund;
  - a capture on a cancelled order;
  - a second duplicated amount on a double-charged order;
  - a voided copy of a capture.
- **Inventory:**
  - a movement and a receipt after 2025-03-31, and an order placed after it;
  - a product discontinued after the as-of date.
- **Finance:**
  - unbalanced entries on both sides;
  - a matched duplicate bank line;
  - a line with another line's amount and date;
  - a month with only an expense and a month with only revenue;
  - a cost centre with a budget and no spend;
  - spend on accounts that no centre or another centre budgets.

Python hidden tests added:

- retail: a missing `discount_pct`, and values read as text;
- HR: a non-ISO hire date;
- ecommerce: a voided duplicate, and an overcharge that needs rounding;
- finance: date order beats `entry_id` order.

Wording clarified where a mutant exposed an ambiguity:

- finance "duplicate = same reference", the budget-variance account rule, and `net_income` never NULL;
- ecommerce "a voided payment is not a charge";
- retail "missing discount is bad".

### Mutants

`labCapstoneMutants.json` went from 81 to 195 entries. The 80 labelled `review …` are the reviewer's counterexamples (caps/c2–c7, p1) or their I3 class.

Reviewer cases left out as correct alternatives:

- retail `mom_pct` as `(n / lag − 1) × 100`: the same value.
- HR scd2 `- INTERVAL '1 day'`: the same dates, as a timestamp; types are not specified.
- HR "reason check uses the parsed termination date": another reading, not a listed bug.
- customer `mrr > 399.99`: equal to `>= 400` for cent amounts.
- inventory analyse-reorder-plan "ignores on_order" (the replacement leaves the logic unchanged) and the `!= True` "control".

When the reviewer's own scripts are re-run, four cases print `!! from-string not found`, because the reference text moved: the HR extract is now inside a procedure, the ecommerce report and the inventory report were rewritten, and the finance `dq_issues` is now a view. In those four cases the unchanged reference runs. Each one has an equivalent mutant in the fixture, rewritten for the new text, and that mutant fails.

### Evidence (this session)

- `npx tsc --noEmit -p tsconfig.json`: exit 0.
- `npx eslint` on `ProjectsPages.tsx`, `record.ts`, `siteLabCapstones.test.ts` and `siteProjectSolutionGate.test.tsx`: exit 0.
- vitest (`DAILY_PYTHON` set, `TZ=UTC`) on `siteLabCapstones`, `siteTasks`, `siteProject*`, `siteLabIntegration`, `sitePyContentNotes` and `siteWorkspaceLinks`: `Test Files 10 passed (10)`, `Tests 172 passed (172)`. `siteLabCapstones`: 44 tests, CPython ran.
- Slowest reference checks in node are under 0.5 s (customer analyse about 0.4 s, ecommerce extract about 0.36 s).
- Not run: the build, the full suite, Playwright, Pyodide in a browser.
