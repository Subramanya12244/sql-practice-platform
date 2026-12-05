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
