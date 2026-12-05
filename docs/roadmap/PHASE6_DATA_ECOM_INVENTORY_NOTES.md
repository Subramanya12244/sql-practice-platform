# Phase 6 stage 1: data agent notes (ecommerce, inventory)

Date 2026-12-05. Branch `phase6/data-engineering-lab`. Nothing committed: the coordinator commits.

## Done

- Two original synthetic datasets, `ecommerce` and `inventory`. Each has a seeded generator (mulberry32, the same PRNG as `sales.ts`) that exports `generate(): DatasetDoc`, and a committed snapshot written by the dataset test.
- Each dataset is a full `DatasetDoc`: context, objectives, licence `original` with provenance, a description on every column, PK/FK references with parents first, 6 tables, and 4 to 5 outcomes. Each outcome has reference SQL. Its answer is computed in JS in integer cents, and the test re-checks it on PGlite.
- `related` uses only Python slugs that I confirmed exist in `frontend/src/site/content/python/*.md`. I added no `sql:` refs. The Northwind question set has no question on these schemas, and a keyword search (reorder, stock, duplicate, supplier) found no close match.

## Files (all new)

- `frontend/src/site/lib/lab/datasets/generate/ecommerce.ts` (seed `ECOMMERCE_SEED = 20261205`)
- `frontend/src/site/lib/lab/datasets/generate/inventory.ts` (seed `INVENTORY_SEED = 20261206`)
- `frontend/src/site/content/datasets/ecommerce/dataset.json`
- `frontend/src/site/content/datasets/inventory/dataset.json`
- `docs/roadmap/PHASE6_DATA_ECOM_INVENTORY_NOTES.md` (this file)

I edited no other file. The test, loader, contract and routes are unchanged.

## Sizes

| Dataset | raw | gzip (test, Node default) | `toSql` raw / gzip |
| --- | --- | --- | --- |
| ecommerce | 290,484 B | 58,418 B | 285,125 B / 54,116 B |
| inventory | 244,771 B | 43,367 B | 239,858 B / 39,262 B |

Both are under the 150 KB gzip budget and under the 60 KB target. Ecommerce is close to 60 KB. `sessions` (3,000 rows) is most of that size.

## Schema summary

### ecommerce: consumer web shop, 2025-01-01 to 2025-06-30

This dataset is different from `sales`, which holds B2B orders by region with product lines. Ecommerce covers the visitor funnel, checkout payments and returns.

| Table | Rows | Key columns |
| --- | --- | --- |
| users | 520 | user_id PK, signup_date, acquisition_channel, region, marketing_opt_in |
| sessions | 3,000 | session_id PK, user_id FK users (NULL = anonymous, 555 rows), session_date, device, traffic_source, pages_viewed, furthest_step (landing, product, cart, checkout, purchase) |
| carts | 898 | cart_id PK, session_id FK, user_id FK (NULL for 165 anonymous carts), created_date, item_count, cart_value, checkout_started |
| orders | 356 | order_id PK, user_id FK, cart_id FK, order_date, item_count, subtotal, discount, shipping, total, coupon_code (NULL when no coupon; 73 set), status (325 delivered, 9 shipped, 22 cancelled) |
| payments | 412 | payment_id PK, order_id FK, paid_date, method, amount, status (352 captured, 38 failed, 22 voided), provider_ref (unique) |
| returns | 36 | return_id PK, order_id FK, requested_date, reason, status, refund_amount (NULL while pending or rejected) |

There are 255 distinct buyers for 356 orders, so the data includes repeat purchases.

### inventory: three distribution centres, 2025-01-01 to 2025-03-31

| Table | Rows | Key columns |
| --- | --- | --- |
| warehouses | 3 | warehouse_id PK, name, region, capacity_units |
| suppliers | 6 | supplier_id PK, name, region, lead_time_days |
| products | 36 | product_id PK, sku, name, category, supplier_id FK, unit_cost, reorder_point, reorder_qty, discontinued_date (NULL = active; 2 discontinued) |
| purchase_orders | 413 | po_id PK, supplier_id FK, warehouse_id FK, product_id FK, order_date, expected_date, received_date (NULL if open or cancelled), quantity_ordered, quantity_received (NULL if nothing received), unit_cost, status (314 received, 32 partial, 36 open, 31 cancelled) |
| stock_movements | 3,623 | movement_id PK, movement_date, warehouse_id FK, product_id FK, movement_type (108 opening, 346 receipt, 3,093 shipment, 76 adjustment), quantity (signed), po_id FK (set only on receipts) |
| stock_snapshots | 1,404 | snapshot_id PK, snapshot_date (13 Sundays), warehouse_id FK, product_id FK, on_hand, on_order |

## Outcomes (answers as in the snapshot; reproduced on PGlite by the test)

ecommerce:
- `funnel-reach`: sessions reaching each step: landing 3000, product 2181, cart 898, checkout 480, purchase 356.
- `conversion-by-device`: desktop 1027 / 167 / 16.26%, mobile 1667 / 157 / 9.42%, tablet 306 / 32 / 10.46%. The JS side uses integer half-up rounding, which matches PostgreSQL `ROUND(numeric, 2)` for non-negative values.
- `double-charges`: 6 orders captured more than once for the same amount, 1006.22 overcharged.
- `returns-by-reason`: damaged 10 / 644.07, wrong_size 10 / 1001.51, late_delivery 6 / 490.05, not_as_described 6 / 567.88, changed_mind 4 / 330.25. `COALESCE(SUM(refund_amount), 0)` ignores the NULL refunds.

inventory:
- `on-hand-by-warehouse` (end of 2025-03-31, from the movement ledger): Harbourside DC 1089, Midvale DC 1394, Southmoor DC 1054.
- `stockouts`: 37 warehouse-product pairs had zero stock on at least one snapshot; 68 snapshot rows show zero.
- `below-reorder-point` (latest snapshot, active products only): 10, 8, 18.
- `supplier-late-deliveries` (received, late): Varnell 66/24, Quillmere 66/23, Brackenfold 55/18, Tessaline 40/13, Orrinwood 57/12, Halvecrest 62/23.
- `stock-value` (latest snapshot, at unit cost): 214650.45.

## Decisions

- **Six tables each.** The ecommerce brief listed six entities (users, sessions, carts, orders, payments, returns), so I dropped products and order lines. Purchase behaviour can be analysed by device, channel, traffic source, coupon use, basket size and repeat buying. Product-level analysis is already covered by `sales`.
- **Funnel at session grain.** `furthest_step` stays at session level instead of a page-event table. A page-event table would need about 9k rows, over the ~5k-per-table limit. The generator keeps these rules:
  - A session is `purchase` exactly when its cart has an order.
  - A session is `cart` or `checkout` when it has a cart with no order. `checkout_started` is 1 for `checkout`.
  - `landing` and `product` sessions have no cart.
  - Anonymous sessions never go past `cart`, because checkout requires sign-in. Every order has a user.
- **Payments that look like duplicates, by design.**
  - Retries: a `failed` attempt, then a `captured` one with the same amount (38 orders).
  - Split payments: a gift-card part and a card part, always with different amounts (12 orders).
  - Cancelled orders: one `voided` authorisation each.
  - Real double charges: a second `captured` row with the same order, date, method and amount, but a distinct `payment_id` and `provider_ref` (6 orders). Split orders never get a double charge, so `GROUP BY order_id, amount` finds every real duplicate.
  - Captured payments equal `orders.total` for every non-cancelled order, except those 6.
- **Money arithmetic.** total = subtotal - discount + shipping. Discount is 10% rounded down to the cent. Shipping is 4.99 below a 50.00 subtotal. Refunds cover goods only (subtotal - discount), and 25% of refunds are half of that.
- **Inventory replenishment.** Each warehouse runs a daily (s, Q) policy per product. The reorder settings are per product and apply to each warehouse separately.
  - Every seventh SKU, starting from the third, has a reorder point that is too low for demand during the lead time. These SKUs produce real stock-outs.
  - Unmet demand is lost and not recorded. Stock never goes below 0.
  - 6% of purchase orders are cancelled the same day, and the policy reorders the next day.
  - 12% are partial deliveries of 75% of the quantity, and the rest never arrives.
  - Late arrivals happen 30% of the time, 1 to 5 days late. Orders not received by 2025-03-31 stay open.
  - Discontinued products (ids 11 and 29) are never reordered after their discontinued date.
- **One product per purchase order.** This keeps `received_date` and `quantity_received` NULL semantics simple and documented.
- **Single surrogate PKs** (`snapshot_id`, `movement_id`). `ddlOf` writes `PRIMARY KEY` per column, so a composite key would generate invalid DDL.
- **Names are invented.** Suppliers ("Varnell Goods" and others) and warehouses ("Harbourside DC" and others) are made-up names. Products are generic descriptions with no brands. Coupon codes are generic.
- **`related` refs are thematic links.** They point to skill practice, not to items that load this dataset:
  - ecommerce: `py:cart-line-total`, `py:validate-transactions`, `py:sessionize-events`
  - inventory: `py:inventory-reorder`, `py:lowest-stock-items`, `py:fifo-stock-allocation`

  If the owner wants `related` limited to items that load the dataset, change these to `[]`.

## Invariant checks (run ad hoc in Python against the snapshots, not committed as tests)

- inventory:
  - 0 snapshot rows differ from the running sum of movements, or from the open-PO `on_order` definition.
  - 0 negative running balances.
  - Each of the 346 receipts matches its PO (date, warehouse, `quantity_received`). No non-receipt movement has a `po_id`.
  - 0 POs raised on or after a discontinued date. 0 PO/product supplier mismatches.
- ecommerce:
  - 0 funnel inconsistencies.
  - 0 orders where total differs from subtotal - discount + shipping.
  - Exactly 6 non-cancelled orders where captured payments differ from the total (the double charges). 0 cancelled orders with a capture.
  - `provider_ref` is unique. Every return is requested after its order date.
- FK validity in both datasets: PGlite enforces `REFERENCES` when the test loads the data.

## How to test

From `frontend/`:

```
DATASET_WRITE=1 DATASET_ONLY=ecommerce TZ=UTC npx vitest run src/test/siteLabDataset.test.ts   # regenerate one snapshot
DAILY_PYTHON=<venv313 python> TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2
npx eslint src/site/lib/lab/datasets/generate/ecommerce.ts src/site/lib/lab/datasets/generate/inventory.ts
npx tsc --noEmit -p tsconfig.json
```

## Verification evidence (this session)

- `npx tsc --noEmit -p tsconfig.json`: 0 errors on the final run.
  - An earlier run showed 2 errors in the UI agent's in-progress `src/site/components/lab6/datasets/DatasetDetailRoute.tsx`, a missing `pages/DatasetDetailPage`. They were gone on the later run. My files never had errors.
- `npx eslint` on both generators: exit 0, no output.
- `DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python TZ=UTC npx vitest run src/test/siteLabDataset.test.ts --poolOptions.threads.maxThreads=2`:
  - Result: `Test Files 1 passed (1)`, `Tests 57 passed (57)`, 0 skipped.
  - This covers all 7 datasets (customer, ecommerce, finance, hr, inventory, logistics, sales), each with 8 tests, plus the generator/snapshot test.
  - The Python parity test RAN for every dataset (0 skipped). The venv python exists (symlink to python3.13).
- PGlite load time (node, same run): ecommerce DDL+INSERT 81.1 ms, inventory 98.7 ms. Earlier cold runs: 483 ms and 247 ms, with PGlite boot at 2 to 8 s while other agents' tests were running at the same time.

## Open issues and not verified

- **Python parity** runs in CPython (stdlib `csv`), not in Pyodide.
- **No browser or phone load-time measurement.** Ecommerce `toSql` is 285 KB, about 3x sales. The contract asks for a mid-range phone measurement in stage 1. The datasets UI or QA agent should take it.
- **Ecommerce gzip is 58.4 KB**, close to the 60 KB target. Reducing it means fewer sessions, which would also cut order and return counts. There are 36 returns and 6 double charges: enough for case studies, but small.
- **No `sql:` related refs.** Stage 2 case studies (`case:<id>#<task>`) can be added to `related` once they exist.
- **Fixed-day timing.** Return requests can fall after 2025-06-30 (up to 24 days after a late-June order). Payments are always on the order date.
