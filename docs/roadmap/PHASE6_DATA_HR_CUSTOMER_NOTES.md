# Phase 6 stage 1: data agent notes (hr, customer)

Date 2026-12-05. Branch `phase6/data-engineering-lab`. Scope: two canonical datasets, `hr` and `customer`. No edits to the test, loader, contract, routes or other agents' files. No git write commands run.

## Done

- `hr`: HR analytics for a fictional software company founded January 2017, simulated month by month to 2025-12-31.
- `customer`: customer analytics for a fictional per-seat subscription product, sign-ups 2024-01-01 to 2025-12-31.
- Each dataset has a seeded generator (mulberry32, same as `sales.ts`) that exports `generate(): DatasetDoc`, and a snapshot written by the test's `DATASET_WRITE=1` path.
- Each `DatasetDoc` has: business context, objectives, licence `original` (with text), provenance, a description on every table and column, PK/FK references (parents first), DDL and sample from `ddlOf`/rows, and 4 outcomes. Outcome answers are computed in JS and re-checked on PGlite by the test.
- `related: []` for both. The `sql:` index is the Northwind question set, and no `py:` exercise uses these tables. I did not add any refs I could not verify.

## Files

- `frontend/src/site/lib/lab/datasets/generate/hr.ts` (seed `HR_SEED = 20261205`)
- `frontend/src/site/lib/lab/datasets/generate/customer.ts` (seed `CUSTOMER_SEED = 20261206`)
- `frontend/src/site/content/datasets/hr/dataset.json`
- `frontend/src/site/content/datasets/customer/dataset.json`
- `docs/roadmap/PHASE6_DATA_HR_CUSTOMER_NOTES.md` (this file)

## Schema summary

### hr (as of 2025-12-31)

| Table | Rows | Key columns and meaning |
| --- | --- | --- |
| departments | 7 | department_id PK, name, cost_center, location |
| employees | 433 | employee_id PK, first_name, last_name, department_id FK, manager_id FK to employees (NULL only for the CEO), job_title, job_level 1..5, employment_type, hire_date, termination_date (NULL = employed), termination_reason (NULL = employed) |
| salary_history | 1,422 | salary_id PK, employee_id FK, effective_date, annual_salary money, job_level, change_reason (Hire, Merit increase, Promotion, Market adjustment) |
| performance_reviews | 1,197 | review_id PK, employee_id FK, review_year, review_date (NULL if deferred), rating 1..5 (NULL if deferred), status (Completed, Deferred) |

Realistic features:
- NULL termination fields for 242 current employees.
- 44 deferred reviews, which have no date and no rating.
- A self-referencing manager hierarchy (CEO, then 7 department heads, then staff).
- A 2023-06-30 Marketing layoff (5 people).
- A 2022-07-01 market adjustment for Engineering and Customer Support.
- Contract staff with a "Contract ended" reason.
- Attrition driven by department hazard, last rating, contract type and first-year tenure.
- Promotions and merit raises driven by the last rating.

Leavers by reason: Voluntary 132, Involuntary 39, Contract ended 15, Layoff 5.

### customer (as of 2025-12-31)

| Table | Rows | Key columns and meaning |
| --- | --- | --- |
| segments | 3 | segment_id PK, name, description |
| plans | 4 | plan_id PK, name, price_per_seat money, max_seats (NULL = unlimited) |
| customers | 556 | customer_id PK, name, segment_id FK, region, acquisition_channel, referred_by_customer_id FK to customers (NULL unless Referral), signup_date |
| subscriptions | 632 | subscription_id PK, customer_id FK, plan_id FK, seats, monthly_amount money, start_date, end_date (NULL while active), status (active, changed, cancelled), cancel_reason (NULL unless cancelled) |
| activity_events | 3,484 | event_id PK, customer_id FK, event_date, event_type (login, report_export, invite_sent, integration_added) |
| support_tickets | 588 | ticket_id PK, customer_id FK, opened_date, closed_date (NULL while open), category, priority, satisfaction_score 1..5 (NULL when unanswered or open) |

Realistic features:
- Plan changes, which close one subscription row (`changed`) and open the next on the same date. The data has 76 changed rows, 193 cancelled and 363 active.
- Dormant paying customers, who stop all activity while still subscribed.
- Activity fades in the 60 days before a cancellation.
- Tickets rise and satisfaction drops in the 90 days before a cancellation.
- 235 tickets have a NULL satisfaction score, and 12 tickets are still open.
- Referral links to earlier customers.
- A churned customer is one with no `active` row. Their churn date is the `end_date` of their cancelled row.

## Sizes (from the test's `[dataset]` lines)

| Dataset | dataset.json raw | gzip | toSql raw / gzip | DDL+INSERT exec on PGlite (node) |
| --- | --- | --- | --- | --- |
| hr | 172,284 B | 33,529 B | 165,837 / 29,921 B | 57.4 ms (383 ms on the first cold run) |
| customer | 244,464 B | 45,743 B | 239,654 / 41,987 B | 144.8 ms (297 to 302 ms in single-dataset runs) |

Both are well under the 150 KB gzip budget and under the 60 KB target. Every table is under 5k rows; the largest is `activity_events` with 3,484.

## Outcomes (answers as committed)

hr:
1. `headcount-by-department`: Active headcount on 2025-12-31.
   - Engineering 75
   - Customer Support 51
   - Sales 45
   - Operations 27
   - Marketing 18
   - Finance 14
   - People Operations 12
2. `attrition-2025-by-department`: Leavers in 2025 divided by everyone employed at any point in 2025, as a percentage.
   - Sales 11/56 = 19.6
   - Customer Support 11/62 = 17.7
   - Engineering 10/85 = 11.8
   - People Operations 1/13 = 7.7
   - Operations 2/29 = 6.9
   - Marketing 0/18 = 0.0
   - Finance 0/14 = 0.0
3. `current-salary-by-department`: Average latest salary of active employees, via `DISTINCT ON`.
   - Engineering 106552.00
   - Finance 88050.00
   - Customer Support 50180.39 (lowest)
4. `voluntary-attrition-by-rating`: Employees reviewed for 2024 and still employed on 2025-01-01, by 2024 rating band. Columns are employees, voluntary leavers in 2025 and percentage.
   - Deferred 10, 0, 0.0
   - High (4-5) 68, 8, 11.8
   - Low (1-2) 33, 4, 12.1
   - Mid (3) 89, 10, 11.2

customer:
1. `mrr-by-plan`: Active subscriptions and MRR.
   - Personal 94 subscriptions, 846.00
   - Starter 104 subscriptions, 4320.00
   - Team 129 subscriptions, 64800.00
   - Business 36 subscriptions, 132275.00
2. `churn-by-signup-quarter`: Customers, churned, and churn percentage per sign-up quarter.
   - 2024-Q1: 51, 26, 51.0
   - The other quarters fall in between.
   - 2025-Q4: 87, 5, 5.7
3. `inactive-paying-customers-by-plan`: Active subscribers with no event after 2025-10-02.
   - Personal 23
   - Starter 20
   - Team 25
   - Business 5
4. `churn-by-ticket-volume`: Churn percentage by lifetime ticket count.
   - 0 tickets: 29.8
   - 1-2 tickets: 39.6
   - 3+ tickets: 36.5

## Decisions

- Percentages use `ROUND(100.0 * x / n, 1)`. JS computes the same value with the integer half-up formula `floor((2000x + n) / 2n)` tenths. Averages use `AVG(money)::numeric(12,2)` and JS uses `floor((2S + n) / 2n)` cents. Both match PostgreSQL half-away-from-zero rounding for positive values.
- Reference SQL uses fixed dates (`DATE '2025-12-31'`), never `CURRENT_DATE`, so answers never drift.
- HR department heads and the CEO never leave. Every staff `manager_id` therefore stays valid without history.
- Rule 7 forbids real companies, so customers carry synthetic contact names, not company names. Invented company-style word combinations could collide with real businesses.
- Text ordering in outcomes only depends on the first character (`Deferred`/`High`/`Low`/`Mid`, `0`/`1`/`3`, `2024-Q1`...), so it is collation independent.
- The generators use only the seeded PRNG, integer arithmetic, `Math.round`/`Math.floor` and `Date.UTC`. They use no `Math.log` or `Math.random`.
- Generated rows are ordered by PK. Customer events and tickets are sorted chronologically before ids are assigned. HR ids follow hire order.

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/datasets/generate/hr.ts src/site/lib/lab/datasets/generate/customer.ts
DAILY_PYTHON=<venv313 python> TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2
# regenerate one snapshot (run once more without DATASET_WRITE afterwards: the loader glob is resolved before the file is written)
DATASET_WRITE=1 DATASET_ONLY=hr TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
```

## Open issues and not verified

- Python parity ran in CPython 3.13 (venv) with the stdlib `csv` module, not in Pyodide.
- `registerWithPglite` (the browser worker path) and phone-profile load time were not measured. In node, customer DDL+INSERT took 145 to 302 ms across runs, which is close to the 250 ms loader budget on a cold single run. hr took 57 to 383 ms; the 383 ms was the first cold run. Re-measure on a mid-range phone in the UI stage.
- When a dataset is first written with `DATASET_WRITE=1`, "is listed and lazily loadable through the loader" fails on that run. The `import.meta.glob` list is fixed before the file exists. A second run passes. This is a property of the test harness, not a data problem.
- `inactive-paying-customers-by-plan` counts customers who signed up in the last 90 days and have no events yet. A later case study may want to exclude new sign-ups, which needs its own reference answer.
- HR attrition in Marketing and Finance is 0.0 for 2025 (small teams). This is real generator output, not a bug.
- No `related` refs: case-study ids (`case:...`) from stage 2 can be added once they exist.

## Verification evidence (commands run, what I saw)

1. `DATASET_WRITE=1 DATASET_ONLY=hr TZ=UTC npx vitest run src/test/siteLabDataset.test.ts -t "hr dataset"`: snapshot written. Result: 7 passed, 1 failed ("is listed and lazily loadable": `expected [ 'ecommerce', 'sales' ] to include 'hr'`, the first-write glob effect above). The re-run without `DATASET_WRITE` gave 8 passed.
2. The same for `customer`: the write run gave 7 passed and 1 failed for the same reason. The re-run gave 8 passed.
3. `npx tsc --noEmit -p tsconfig.json`: exit 0, no output, with the other agents' generators present at the time.
4. `npx eslint src/site/lib/lab/datasets/generate/hr.ts src/site/lib/lab/datasets/generate/customer.ts`: exit 0, no output.
5. `DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2 --reporter=verbose`:
   - Result: `Test Files 1 passed (1)`, `Tests 57 passed (57)`.
   - Datasets present: customer, ecommerce, finance, hr, inventory, logistics, sales.
   - "every generator has a snapshot and every snapshot has a generator" passed.
   - For hr and customer, "Python reads the same rows from toCsv (row counts and checksums identical)" passed and was not skipped.
6. An ad hoc Python check (`python3 -I`, read-only, over both snapshots) found 0 violations of:
   - HR salary and review dates within employment
   - no duplicate (employee, effective_date)
   - termination after hire and on or before 2025-12-31
   - manager_id lower than employee_id
   - every customer has a subscription, at most one active, and the first starts on signup_date
   - no events or tickets on or after the churn date, and no events before signup
   - referral ids earlier than the referred customer, and only on Referral
   - seats within plan max_seats

   FK validity is also enforced on PGlite, because the DDL declares `REFERENCES` and the load succeeded.
