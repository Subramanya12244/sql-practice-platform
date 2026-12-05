# Phase 6 stage 2: SQL case studies (content agent notes)

Date 2026-12-05. Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`. No git write commands were run. Nothing is committed: the coordinator commits.

## Done

- 14 case studies, exactly 2 per lab dataset, as `frontend/src/site/content/cases/<id>.json` (`CaseStudyDoc`, version 1). Each case has:
  - a stakeholder problem
  - the dataset tables it uses
  - objectives
  - 4 or 5 tasks that move from Easy to Hard
- 60 tasks: 17 Easy, 27 Medium, 16 Hard. Each task has:
  - a prompt that names every output column (in backticks) and the required order
  - PostgreSQL `reference` SQL, run on PGlite in the test
  - a `ResultCompareSpec`
  - three authored hints (stages 1, 2, 3)
  - an `explanation`
  - a `topic` and a `difficulty`
  - a `finding` template
- `frontend/src/test/siteLabCases.test.ts`: it executes and checks every case (details under "How to test").
- I edited no other file. I did not touch the loader, contract, `checks/sql.ts`, datasets or other agents' content.

## Cases

| id | dataset | tasks | difficulty | topics |
| --- | --- | --- | --- | --- |
| `sales-top-products` | sales | 4 (revenue-by-category, top-five-products, share-of-category, best-product-per-region) | 2E / 1M / 1H | sql:aggregations, sql:category-product-analytics, sql:window-functions |
| `sales-monthly-revenue` | sales | 4 (orders-per-month, monthly-revenue, month-over-month, year-to-date) | 2E / 1M / 1H | sql:date-time, sql:aggregations, sql:window-functions, sql:window-business |
| `hr-employee-attrition` | hr | 5 (leavers-by-reason, leavers-per-year, attrition-2025, first-year-leavers, voluntary-by-rating) | 2E / 2M / 1H | sql:group-by-having, sql:date-time, sql:case-conditional |
| `hr-department-performance` | hr | 4 (active-headcount, ratings-2024, current-salary, promotions-2025) | 1E / 2M / 1H | sql:aggregations, sql:cte, sql:left-join |
| `customer-inactive-accounts` | customer | 4 (mrr-by-plan, inactive-by-plan, risk-by-segment, call-list) | 1E / 2M / 1H | sql:aggregations, sql:correlated-subqueries, sql:left-join |
| `customer-churn-drivers` | customer | 4 (cancel-reasons, churn-by-cohort, churn-by-tickets, satisfaction-gap) | 1E / 2M / 1H | sql:group-by-having, sql:date-time, sql:case-conditional, sql:left-join |
| `ecommerce-duplicate-payments` | ecommerce | 5 (payment-status, multi-capture-orders, true-duplicates, refund-summary, capture-vs-total) | 1E / 3M / 1H | sql:aggregations, sql:group-by-having, sql:validation, sql:cte |
| `ecommerce-purchase-behaviour` | ecommerce | 4 (conversion-by-device, coupon-vs-full-price, repeat-buyers, repeat-rate-by-channel) | 1E / 2M / 1H | sql:case-conditional, sql:cte |
| `inventory-stock-outs` | inventory | 4 (zero-stock-by-warehouse, stockout-pairs, worst-active-skus, below-reorder-now) | 1E / 2M / 1H | sql:aggregations, sql:correlated-subqueries, sql:group-by-having, sql:left-join |
| `inventory-supplier-reliability` | inventory | 4 (po-status-mix, late-deliveries, lead-time-vs-promise, fill-rate) | 1E / 2M / 1H | sql:aggregations, sql:case-conditional, sql:date-time, sql:validation |
| `finance-bank-reconciliation` | finance | 5 (unmatched-lines, duplicate-references, classify-unmatched, outstanding-items, reconciliation-proof) | 1E / 2M / 2H | sql:validation, sql:group-by-having, sql:case-conditional, sql:correlated-subqueries, sql:cte |
| `finance-budget-variance` | finance | 4 (monthly-revenue, loss-months, budget-vs-actual, overspend-lines) | 1E / 2M / 1H | sql:date-time, sql:group-by-having, sql:cte |
| `logistics-on-time-delivery` | logistics | 5 (status-snapshot, on-time-by-carrier, monthly-on-time, late-lanes, winter-long-haul) | 1E / 2M / 2H | sql:aggregations, sql:case-conditional, sql:date-time, sql:group-by-having |
| `logistics-delivery-exceptions` | logistics | 4 (exception-reasons, exception-impact, duplicate-scans, first-attempt-rate) | 1E / 2M / 1H | sql:aggregations, sql:correlated-subqueries, sql:validation |

Coverage of the business problems in plan 6.2:
- top-performing products: sales-top-products
- inactive customers: customer-inactive-accounts
- employee attrition: hr-employee-attrition
- monthly revenue: sales-monthly-revenue, plus the finance P&L tasks
- duplicate transactions: ecommerce-duplicate-payments, plus the duplicate imports in finance-bank-reconciliation
- department performance: hr-department-performance
- purchase-behaviour comparison: ecommerce-purchase-behaviour
- also: on-time delivery, stock-outs, supplier reliability, reconciliation, budget variance, delivery exceptions

Topic use, by number of tasks:

| Topic | Tasks |
| --- | --- |
| sql:aggregations | 10 |
| sql:case-conditional | 9 |
| sql:date-time | 7 |
| sql:cte | 7 |
| sql:group-by-having | 7 |
| sql:correlated-subqueries | 6 |
| sql:validation | 5 |
| sql:left-join | 4 |
| sql:window-functions | 3 |
| sql:window-business | 1 |
| sql:category-product-analytics | 1 |

Two of these are `LAB_TOPIC_PROPOSALS` ids, not yet in `topics.ts`: `sql:validation` (5 tasks) and `sql:window-business` (1 task). All the others are existing TopicIds.

## Decisions

- **Hint stages.** Plan 6.2 says "four stages". The frozen contract (`LabHint`) authors stages 1 to 3, and the UI builds stage 4 from `reference` + `explanation`. I followed the contract:
  - stage 1 = tables and concept
  - stage 2 = approach
  - stage 3 = a skeleton with `…` placeholders, never a runnable query
- **Ordering.** `ordered: true` only where the prompt asks for an order.
  - `orderBy` lists only output columns of the reference's top-level ORDER BY. This lets rows tied on those keys swap.
  - The reference keeps an id tie-breaker (for example `d.department_id`) so its own output is deterministic.
  - Every LIMIT task names its tie-break in the prompt (for example "ties by `customer_id`", "by `lane_id`", "by `sku`").
  - Two tasks order by a column they do not output (`customer-inactive-accounts#mrr-by-plan` and `#inactive-by-plan`, both by `plan_id`). They have no `orderBy`, so their order is compared strictly. Plan ids are unique, so this is deterministic.
- **Rounding is stated in every prompt** ("2 decimals", "1 decimal"), because `compareResults` has no tolerance. For the sales revenue formula, rounding per line or at the end gives the same result: all list prices are multiples of 0.10 and the discounts are 0, 10 or 20%. So the learner's choice of where to round cannot change the answer.
- **Fixed dates** (`DATE '2025-12-31'`, `2025-10-02` and so on). No `CURRENT_DATE`, so answers never drift.
- **No hard-coded numbers in content.** Prompts, hints and explanations hold no result values. Findings are templates filled from the learner's own passing result. Dataset answers are fixed by the generator seed, and a generator change re-runs every check.
- **Data facts found while authoring, which shaped the content:**
  - In `sales`, every customer has orders, so "inactive customers" lives in the `customer` dataset (paying but silent).
  - No logistics shipment has two exception events. I removed a draft hint that claimed one could. The exception-impact explanation now names the real pitfall: an outer-join filter placed in WHERE.
  - The 2 discontinued inventory products top the raw stock-out list, so `worst-active-skus` excludes them.
- **Topic of `late-lanes`.** It is `sql:group-by-having`, not `sql:self-join`: `depots` is joined twice through `lanes`, which is not a table joined to itself.
- **Authoring.** I wrote the JSON with a scratch builder that is not part of the repo. The committed JSON files are the only source of truth.

## How to test (from `frontend/`)

```
TZ=UTC npx vitest run src/test/siteLabCases.test.ts --poolOptions.threads.maxThreads=2
npx eslint src/test/siteLabCases.test.ts
npx tsc --noEmit -p tsconfig.json
```

The test creates one PGlite per dataset and loads it with `toSql(doc)`. Queries run through `sqlExecFor(pg)` from `lib/lab/checks/sql.ts`, the existing `sqlRunner.runRaw` path (BEGIN … ROLLBACK, default PGlite parsing, as in the app).

Catalogue checks:
- 14 cases, 2 per dataset, equal to `caseIds()`; every case is loadable with `loadCase`.
- Every task has exactly one `WRONG` example.
- Every claim and cross-check names an existing case and task.
- The leak detector flags a pasted reference and a full `SELECT … FROM` statement, and passes a skeleton (a self-test).

Shape checks, per case:
- kebab-case ids, file name equals the id
- the dataset exists, and every listed table exists in it
- every table a reference reads is in the case's `tables`
- 3 to 5 tasks with unique ids
- difficulty is non-decreasing, from Easy to Hard
- every topic is a TopicId or a `LAB_TOPIC_PROPOSALS` id
- `case:<id>#<task>` matches `LAB_REF`
- hints have stages exactly [1, 2, 3]
- `columnNames: true`, and no `orderBy` when `ordered` is false

Execution checks, per task:
- **The reference returns rows.** Every output column is named in backticks in the prompt. An ordered task has a top-level ORDER BY, and its `orderBy` keys are output columns.
- **Self-check.** `compareResults` and `sqlResultCheck(...).check` both accept the reference against itself.
- **Discrimination.** One plausible WRONG query per task (60 in total, kept in the test file and not in content) runs without error, and both comparers reject it. Typical wrong queries: INNER instead of LEFT JOIN, a filter in WHERE after an outer join, `= NULL`, missing DISTINCT or grain (fan-out), a missing status filter, the wrong denominator, `COALESCE(x, 0)` inside AVG, LAG ordered the wrong way, a CASE without an IS NULL branch, integer division.
- **No leaks.** No hint contains 10 consecutive tokens of the reference, or an uppercase `SELECT <list without …> FROM <name>`. No hint contains a distinctive answer value: a result cell of 4 or more characters with a digit that is not in the prompt.
- **Findings.** `fillFinding(finding, referenceRows)` leaves no `?` and no unfilled token, and never uses a date cell. The filled sentences are printed as `[case]` lines.

Cross-checks against dataset outcomes (27). The reference result, or a value derived from it, must equal the outcome answer:
- hr: 4 outcomes
- customer: 4
- ecommerce: conversion and double charges
- inventory: stock-outs, below reorder point, late deliveries
- finance: unmatched lines (count and sum), duplicate references, outstanding items (count and sum), budget vs actual, monthly revenue (P&L columns 0 and 1), loss months (P&L rows with net < 0)
- logistics: all 6 outcomes. Monthly on-time is compared on columns 0 to 2, and duplicate scans by sum.
- sales: the sum of monthly revenue, and the December year-to-date figure, each equal `total-revenue`.

Claims (15). Data facts stated in explanations, hints or problems, each checked by a query:
- capture-vs-total differences equal the true double charges (same orders and amounts)
- multi-capture orders outnumber the real duplicates (so split payments exist)
- the finance lines "not in ledger" are all `SERVICE FEE`
- the reconciliation difference = outstanding postings − unrecorded fee total
- bank fees are an unbudgeted expense account
- some months have a loss
- the two discontinued products top the raw stock-out list
- open and cancelled POs have no received date or quantity
- expected_date = order_date + lead time
- the non-exception reasons are exactly address_issue, not_traced, recipient_unavailable
- every delivered shipment has more than one tracking event, and the on-time rate with an exception is between 0 and 50%
- some delivered shipments failed more than once
- one department had no 2025 promotion
- at most one active subscription per customer
- some call-list accounts never had any activity

## Verification evidence (runs in this session, final state)

- `TZ=UTC npx vitest run src/test/siteLabCases.test.ts --poolOptions.threads.maxThreads=2`: `Test Files  1 passed (1)`, `Tests  374 passed (374)`, `Duration  28.88s`. This is the run after switching to `sqlExecFor`.
- `npx eslint src/test/siteLabCases.test.ts`: exit 0, no output.
- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output. This covers the whole project with the other agents' files present at the time. The earlier TS6133 (`CaseTask` unused) in my test is fixed.
- Earlier runs that changed content:
  - The first run had 5 failures, which I fixed:
    - the ecommerce task order (a Hard task before a Medium)
    - a false claim that a shipment can have two exceptions, with its wrong query
    - two short hints
    - one stage-3 hint that matched 10 reference tokens (`share-of-category`)
  - After that I reworded three findings that were awkward or hid a tie, and retagged `late-lanes`.
- I checked by query that the rows the findings name are not tied with a neighbour: the last rows of repeat-rate, first-attempt and fill-rate, and the replaced cancel-reasons and exception-reasons findings.

## Open issues and not verified

- **Not rendered.** I did not check any case in the browser. The case UI pages belong to the stage 3 UI agent.
- **How findings show values.** Findings show cells as PGlite returns them through `runRaw`: NUMERIC as text such as `8030.00`, integers as numbers. No finding uses a date cell, and the test enforces this. If the UI formats cells differently, the sentences change only in formatting.
- **Findings use fixed row positions** (for example `{r11c1}` for December, `{r6c0}` for the 7th department). They are valid because the learner's result must match the reference rows and order. Where `orderBy` lets tied rows swap, a tied neighbour's name could appear instead. I checked that the rows the findings name have no ties today, but no automated test checks this.
- **One wrong query per task** proves that the spec discriminates. It does not prove every wrong answer is rejected.
- **The leak checks are heuristics:** a 10-token window, the uppercase SELECT…FROM pattern, and answer values of 4 or more characters. Short answers (for example `6` or `0.0`) are not checked against hints. I reviewed the hints by hand for these.
- **Topics.** `sql:validation` and `sql:window-business` are proposals. The stage 5 integration owner adds them to `topics.ts` (both now have items).
- **Dataset `related` refs.** Each dataset's `related` list does not include these cases yet. The data agents or the coordinator own `dataset.json` and its generators; the refs to add are `case:<id>#<task>`.
- **Full suite not run**, as instructed.

## Review fixes (2026-12-06)

Fixes for `PHASE6_REVIEW.md` I3 (case studies), I5 (case explanations), M2 (live region, case panels only) and M3 (case hints). No dataset was regenerated. `content/lab/items.json` did not need to change (`siteLabItems.test.ts` passes unchanged). No git write command was run.

### I3: boundary rows through `CaseTask.probeSql`

- **Contract.** One additive optional field, `CaseTask.probeSql?: string` in `lib/lab/contract.ts`, documented in `PHASE6_CONTRACT.md` "Stage 2 content". It holds trusted `INSERT` statements that add the boundary rows a task's concept needs and the dataset lacks.
- **Grading.** `runSqlCaseCheck` is an additive helper in `lib/lab/checks/sql.ts`. It uses the same `SqlExec` (`runRaw`: setup and query in one transaction, always rolled back) and the same `sqlResultCheck` as `runSqlDebugCheck`. There is no second comparer or runner. The only change to existing code there: `phaseCheck` reads its label from a table that now also has `probe`; the debug labels are unchanged.
  - The helper compares the learner's result with the reference's on the dataset (`primary`). If the task has a `probeSql`, it compares again after the probe (`probe`). The report has one check per phase, and a pass needs both.
  - When the learner's SQL raises an error on the dataset, the probe phase is not run. It would only repeat the error, and after a timeout the engine has been reset.
  - Reference results are cached per phase. A reference that fails is a content bug: it throws, and the check is not counted.
- **Panel.** `CaseTaskPanel` grades through `runSqlCaseCheck`.
  - On a probed task, the panel shows a one-line note ("run twice: on the dataset, and again after a few boundary rows were added"), the phase report, and the detail of each failing phase (`case-detail-primary` / `case-detail-probe`).
  - The verdict says which phase failed: "ROWS DIFFER from the reference once the boundary rows are added".
  - An unprobed task renders exactly as before, with the detailed checks.
  - The finding is still filled from the learner's own rows on the dataset.
- **Probes: 33 of 60 tasks, 11 probe texts.** Each text is shared by the tasks of one case that need it.

| Case | Boundary rows | Tasks |
| --- | --- | --- |
| customer-inactive-accounts | sign-up ON 2025-10-02 with no activity; only activity ON 2025-10-02 | inactive-by-plan, risk-by-segment, call-list |
| customer-churn-drivers | won-back customer: two 'Price' cancellations and an active subscription, two tickets (one unanswered) | all 4 |
| ecommerce-duplicate-payments | capture plus voided auth of the same amount; triple capture over two days; both halves of a split captured twice; cancelled order captured twice; partial capture | true-duplicates, refund-summary, capture-vs-total |
| hr-employee-attrition | hire ON 2025-12-31; voluntary termination ON 2025-01-01 with a 2024 review; 2026 contractor with a planned end date; leaver exactly 365 days after hire across a leap day | attrition-2025, first-year-leavers, voluntary-by-rating |
| hr-department-performance | latest salary is a decrease, stored under a lower salary_id; two promotions in 2025; promotions ON 2025-12-31 and ON 2025-01-01 | current-salary, promotions-2025 |
| inventory-stock-outs | warehouse with no stock; warehouse 12 whose ids concatenate like warehouse 1 + product 22; product discontinued 2025-03-16 that was empty for ten weeks before | stockout-pairs, worst-active-skus, below-reorder-now |
| finance-budget-variance | January brought to a net result of exactly 0.00 (computed in the probe, not hard-coded) | loss-months |
| logistics-on-time-delivery | late shipment with a delivered date but status 'returned'; a 700 km lane with a winter delivery | on-time-by-carrier, monthly-on-time, late-lanes, winter-long-haul |
| logistics-delivery-exceptions | two exceptions with the same reason on one shipment; a scan sent three times; one shipment with two duplicated scans; same-day arrivals at two depots | exception-reasons, duplicate-scans |
| sales-top-products / sales-monthly-revenue | a 'pending' order with lines (every revenue task); a re-listed product with the same name (share-of-category); a new product tying region 1's best (best-product-per-region) | all 8 |

- **Discrimination evidence.** In `siteLabCases.test.ts`:
  - `PROBE_WRONG` holds 51 wrong answers over the 33 probed tasks: every passing `W:` from the reviewer's `cases/p2-p5.json`, plus same-class boundary variants. Each one passes on the dataset and fails with the probe, through `runSqlCaseCheck`.
  - `ALT` holds 11 correct alternatives, including the reviewer's `C:` answers. Each one passes both phases.
  - The reference passes both phases for all 60 tasks. The 60 original `WRONG` answers still fail on the dataset.
  - A catalogue test checks four things: the probed tasks equal the `PROBE_WRONG` keys, every probe is `INSERT`-only, every probe adds rows, and the reviewer's named tasks are probed.
- **Reviewer counterexamples re-run.** The reviewer's `cases/probe.ts` logic was re-run through `runSqlCaseCheck` (script `scratchpad/fix/probe2.ts`) on `p2`–`p5`. Before, 39 of 80 answers passed; after, 9 pass.
  - 7 of the 9 are the reviewer's correct (`C:`) answers, and they should pass.
  - The remaining 2 are not probed, on purpose:
    - `finance-budget-variance#overspend-lines` with INNER JOIN to actuals: a budget line with no spend has variance −budget, so it can never be in the variance > 0 output. The INNER JOIN is equivalent for this output.
    - `finance-bank-reconciliation#reconciliation-proof` with DISTINCT ON (reference): it can differ only when two lines share a reference while both are matched, or while none is matched. Both cases contradict the data model the prompt states (one reference = one bank movement, duplicates are unmatched copies), and in the second case the DISTINCT ON reading is arguably the right one. A probe there would make the reference look wrong.

### I5: explanations corrected and checked

- `customer-inactive-accounts#inactive-by-plan`: the mistake query (LEFT JOIN on the customer, date test and `event_id IS NULL` in WHERE) returns no rows, not "only customers with no events". The explanation now says so and why. CLAIM checks that it returns `[]` and that the date test in ON equals the reference.
- `ecommerce-purchase-behaviour#conversion-by-device` and `hr-employee-attrition#attrition-2025`: "truncate to 0" was false; `100 * a / b` gives whole numbers rounded down (16, 9, 10 for the devices). The text now says so, and that dividing first gives 0. CLAIMs check, per row, that the result is an integer equal to floor(the reference rate), that dividing first gives 0, and that at least one rate loses decimals.
- `attrition-2025`: the parentheses sentence now states the actual precedence and its effect. CLAIM checks that the unparenthesised filter adds exactly the probe's 2026 contractor (EXCEPT on the probe data). CLAIM also checks "every termination date in the 2025 population is in 2025".
- `voluntary-by-rating`: "after 2025-01-01" became "during 2025 (on or after 2025-01-01)". This is covered by the same 2025 CLAIM.

### M3: hint leak check tightened, 29 stage-3 hints rewritten

- `hintLeak` adds a skeleton rule. A hint fails when its words contain, as an ordered subsequence, a third or more of the reference's skeleton. The skeleton is the reference's words with literals, alias prefixes, output aliases and one-letter aliases dropped, and snake_case split. The 10-token and SELECT…FROM rules stay.
- The self-test now also requires two flagged examples: the reviewer's old payment-status and below-reorder-now H3.
- Before the rewrite, 29 stage-3 hints scored 0.33 or more (up to 0.57), including all six the reviewer named. They were rewritten to describe the structure without naming the columns in order. Afterwards the highest score is 0.32.

### M2 (case panels): live region

- `CaseTaskPanel` has one `role="status" aria-live="polite" aria-atomic="true"` region (`case-announcer`, `sr-only`). It is cleared when a check starts. It then announces "Check finished: <verdict>." plus the failing checks, the SQL error, or the not-checked reason.
- The debug workbench and the pipeline are not in this agent's scope.

### Tests run (from `frontend/`)

- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output.
- `npx eslint src/test/siteLabCases.test.ts src/site/components/lab6/cases/ src/site/lib/lab/checks/sql.ts src/site/lib/lab/contract.ts`: exit 0, no output.
- `TZ=UTC npx vitest run src/test/siteLabCases.test.ts src/test/siteLab6Ui.test.tsx src/test/siteLabChecks.test.ts src/test/siteLabItems.test.ts --poolOptions.threads.maxThreads=2`: 4 files passed; 585 passed, 27 skipped (`runIf`: tasks without a finding or a probe).

### Not verified, open

- Not rendered in a browser. The live region was tested in jsdom only, with no screen reader.
- A learner can still edit the data in the same script, for example `DELETE FROM employees WHERE employee_id > 433; SELECT …`. The probe rows are inserted in the same transaction before the learner's SQL, so such a script defeats the probe. This is the same self-deception route as review I2 for capstones and as the debugging challenges' `regressionSql`.
- Probes cover the wrong answers listed above. They do not prove that every wrong answer is rejected.
- The full suite was not run.
