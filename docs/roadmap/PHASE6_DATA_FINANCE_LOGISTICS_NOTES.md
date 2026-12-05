# Phase 6 stage 1: finance and logistics datasets (data agent notes)

Date 2026-12-05. Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`. No git write commands were run.

## Done

- Two original synthetic datasets, each with a seeded generator (mulberry32, same PRNG as `sales.ts`) exporting `generate(): DatasetDoc`, and a snapshot written by the test's `DATASET_WRITE=1 DATASET_ONLY=<slug>` path.
  - **finance**: a double-entry general ledger for 2025 at a small, fictional software and consulting studio, with the bank feed it reconciles against and monthly budgets.
  - **logistics**: 2025 shipments across a fictional regional distribution network, with promised and actual delivery dates and the tracking events behind each delivery outcome.
- Full `DatasetDoc`: context, objectives, licence `original` with text, provenance, a description on every column, PK/FK references (parents first), derived DDL and sample, six outcomes each with reference SQL. Every answer is computed in JS inside the generator (integer cents for money, integer tenths for percentages) and re-checked on PGlite by the existing test.
- `related` refs, each checked to exist before use (the test checks them again):
  - finance: `sql:150` (Running Total Of Monthly Revenue), `sql:152` (Month Over Month Revenue Change), `py:fuzzy-match-bank-payments`, `py:reconcile-sources`, `py:validate-transactions`
  - logistics: `sql:161` (Late Shipments With Days Late), `sql:162` (Average Days To Ship Per Shipper), `sql:194` (Customers Whose Every Order Shipped On Time), `py:unmatched-shipments`

## Files (all new; nothing else edited)

- `frontend/src/site/lib/lab/datasets/generate/finance.ts` (seed `FINANCE_SEED = 20261205`)
- `frontend/src/site/lib/lab/datasets/generate/logistics.ts` (seed `LOGISTICS_SEED = 20261206`)
- `frontend/src/site/content/datasets/finance/dataset.json`
- `frontend/src/site/content/datasets/logistics/dataset.json`
- `docs/roadmap/PHASE6_DATA_FINANCE_LOGISTICS_NOTES.md` (this file)

## Schema summary

### finance (6 tables)

| Table | Rows | Columns (PK first; FK marked) |
| --- | --- | --- |
| cost_centres | 6 | cost_centre_id, name, division |
| accounts | 13 | account_id, code, name, account_type, normal_balance |
| journal_entries | 1,010 | entry_id, entry_date, source, document_ref (NULL for card and bank fees), counterparty (NULL for payroll, fees, opening), cost_centre_id FK (NULL for receipts, payments, opening) |
| journal_lines | 2,028 | line_id, entry_id FK, account_id FK, debit, credit (one side is 0.00) |
| bank_transactions | 613 | bank_txn_id, posted_date, amount (signed: negative = money out), description, reference, matched_entry_id FK (NULL = no ledger match) |
| budgets | 240 | budget_id, cost_centre_id FK, account_id FK, budget_month, amount |

Built-in features for later case studies:
- Every entry balances (the generator throws if not). Entry sources: opening 1, invoice 247, receipt 221, bill 156, payment 146, card 158, payroll 72, bank_fee 9.
- Receipts carry the `INV-` number they settle and payments the `BILL-` number they pay, so receivables and payables can be aged and settled with joins. Open receivables equal the Accounts receivable balance (asserted in the generator).
- Bank reconciliation closes exactly. Opening 400000.00 plus the de-duplicated feed equals book cash, minus 2 outstanding items (deposits not yet posted by the bank), plus 3 bank service fees never recorded in the books. The generator asserts this identity. The feed also has 6 lines the import duplicated: same reference, `matched_entry_id` NULL.
- Some supplier bills split across two expense accounts (three-line entries).
- Negative money appears in `bank_transactions.amount` and in outcome answers (variance, monthly net). Canonical text, PGlite `::text` and Python `Decimal` agree; the parity tests pass. No amount lies between -1.00 and 0.00, and no amount is a negative zero.

### logistics (5 tables)

| Table | Rows | Columns (PK first; FK marked) |
| --- | --- | --- |
| depots | 8 | depot_id, name, region, kind (hub or depot) |
| carriers | 5 | carrier_id, name, mode (road, rail, air) |
| lanes | 24 | lane_id, origin_depot_id FK, destination_depot_id FK, distance_km, standard_days |
| shipments | 1,200 | shipment_id, lane_id FK, carrier_id FK, service_level, ship_date, promised_date, delivered_date (NULL unless delivered), status, weight_kg, freight_cost |
| tracking_events | 3,934 | event_id, shipment_id FK, event_date, event_type, depot_id FK (NULL at the recipient's address and for declared_lost), reason (NULL except exception, delivery_failed, declared_lost) |

Built-in features:
- Each carrier has its own late propensity. Winter months (Jan, Feb, Dec) and lanes over 700 km raise the chance of a late delivery. Some deliveries arrive one day early. Some exceptions are recovered without delay, so an exception does not always mean late.
- Failed delivery attempts (recipient_unavailable, address_issue). Three failures give status `returned`. 7 shipments are `lost` and 8 are `in_transit` at the 2025-12-31 snapshot; events after the snapshot are not emitted.
- One carrier's feed sometimes sends the `arrived_depot` scan twice (20 duplicated scans), for data-quality work.
- Every delivered shipment has exactly one `delivered` event, dated `delivered_date` (checked with a script: 0 mismatches over 1,173 deliveries).
- Rail only on hub-to-hub lanes; air only on lanes of 450 km or more, and Express only.

## Sizes (measured)

| Dataset | dataset.json raw | gzip (test, node zlib default) | gzip -9 | toSql raw / gzip | PGlite DDL+INSERT exec (node) |
| --- | --- | --- | --- | --- | --- |
| finance | 184,637 B | 42,240 B | 41,696 B | 176,819 B / 37,601 B | 93 to 122 ms |
| logistics | 294,249 B | 49,232 B | 47,966 B | 290,235 B / 45,895 B | 171 to 181 ms |

Both are under the 60 KB gzip target and the 150 KB budget. Every table is under 5k rows (largest: tracking_events, 3,934).

## Outcomes (answers re-checked on PGlite)

finance:
1. `monthly-pnl`: revenue, expenses and net per month (12 rows; some months have a negative net).
2. `trial-balance`: total debits = total credits = 10845636.18; unbalanced entries 0.
3. `budget-vs-actual`: budget, actual and variance per cost centre over budgeted accounts (6 rows; positive and negative variances).
4. `unmatched-bank-lines`: 9 lines, total +12168.66 (3 unrecorded fees + 6 duplicates; 3 deposits sum to +30900.00 and 6 debits to -18731.34). Corrected in stage 5 (integration): this line said -12168.66; the dataset answer and PGlite both give +12168.66.
5. `duplicate-bank-references`: 6 references, each appearing twice.
6. `open-receivables`: 26 invoices, 398700.00.
7. `outstanding-items`: 2 ledger cash postings not yet on the bank feed, net 13043.29.

logistics:
1. `on-time-by-carrier`: deliveries, on-time and `ROUND(100.0 * on / n, 1)` per carrier. The JS side uses integer half-away-from-zero rounding, the same rule as PostgreSQL `ROUND(numeric)`.
2. `monthly-on-time`: delivered and on-time by pick-up month (12 rows).
3. `late-lanes-top5`: five lanes with the most late deliveries, ties broken by lane id.
4. `exception-reasons`: shipments per exception reason.
5. `status-at-snapshot`: delivered 1173, in_transit 8, lost 7, returned 12.
6. `duplicate-scans`: 20.

## Decisions

- Debit and credit are two non-null columns, with 0.00 on the unused side. This is the usual ledger layout and keeps `SUM(debit - credit)` simple. Signed amounts live in the bank feed, which is how bank exports look, and that table also exercises negative money parity.
- The finance dataset has no counterparty table, to stay within 6 tables. Counterparty is a text column on entries, and the bank narrative embeds the name in upper case. This is realistic for matching exercises such as `py:fuzzy-match-bank-payments`.
- `ORDER BY` in outcome SQL never depends on text collation: ties break on integer ids, and the text keys compared start with distinct ASCII letters or have fixed width (`BK-00048`, `2025-01`).
- There is no timestamp type in the contract, so tracking events use `event_date`, and `event_id` order is chronological within a shipment (documented in the table description).
- A finished shipment always has an "as of" snapshot (2025-12-31). NULL `delivered_date` means not delivered, never unknown.
- The first draft ran the studio at a loss with negative year-end cash. I raised consulting volume and the opening balance so the books look like a viable business (book cash at year end: 147496.49). I widened the clearing lags so that year-end outstanding items exist, and the generator throws if there are none.
- All names are invented word combinations. Any match with a real business or place is a coincidence, and the licence text says so.

## How to test (from `frontend/`)

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/datasets/generate/finance.ts src/site/lib/lab/datasets/generate/logistics.ts
DAILY_PYTHON=<venv313 python> TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2
# regenerate one snapshot after changing its generator:
DATASET_WRITE=1 DATASET_ONLY=finance TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
```

## Verification evidence (runs in this session)

- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output (the whole project, including the other agents' generators that were present).
- `npx eslint` on both generators: exit 0, no output.
- `DAILY_PYTHON=/private/tmp/.../venv313/bin/python` (Python 3.13.9) `TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2 --reporter=verbose`: `Test Files 1 passed (1)`, `Tests 57 passed (57)`. The run covers 7 datasets (customer, ecommerce, finance, hr, inventory, logistics, sales) plus the generator and snapshot pairing test. For finance and logistics, all 8 tests each passed, including "Python reads the same rows from toCsv (row counts and checksums identical)". That test ran; it was not skipped.
- PGlite enforces the `REFERENCES` constraints during the load, so every FK value exists (inserts would fail otherwise).
- Extra checks with ad-hoc `python3` scripts over the snapshots: reconciliation identity true; delivered-event dates match `delivered_date` (0 mismatches).

## Open issues and not verified

- Python parity ran in CPython, not in Pyodide (same limitation as stage 0).
- Loading in the browser through `registerWithPglite` and on a phone profile is not measured. The node load time for logistics is 171 to 181 ms, within the 250 ms desktop budget but the largest of these two.
- Outcome answers are fixed by the seed. A later generator change rewrites them; case studies in stage 2 should read answers from `dataset.json` or re-run the SQL, not hard-code numbers.
- The `budget-vs-actual` outcome counts expense accounts that have any budget row. Bank fees are excluded; per (cost centre, account) matching is left to case studies.
