# TP2 converter report: sql-lesson-pattern-02 (round PR, 2026-12-20)

Converter TP2. Output: `frontend/src/site/content/handwritten/pattern/<ref>.ts` for 10 patterns. Every file has `author: "TP2"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`, and the `sourceHash` from `inventory.json` (re-hashed with `shasum -a 1`; all 10 match). No other file was touched. The 4 published lessons in this batch were not opened. No commit, push, deploy, screenshots, browser or preview build.

## Method
- **Gate examples.** Every runnable example is `run: "pglite"` with a self-contained setup. Each setup starts with `DROP TABLE IF EXISTS … CASCADE`.
  - Setups hold small subsets of **real** Northwind rows, taken from the whole `public/data/northwind.sql` (after its UPDATEs).
  - One row is invented: order 10999 in `latest-record-per-group`. It creates a same-day tie and is labelled "invented" in the setup comment and in the outputNote.
- **Printed code.** All printed code blocks are reproduced verbatim (36/36). Most of them are also run as gate examples on the sample, and their outputNotes state the sample.
- **Site-data claims.** Any claim about site data, such as "FISSA and PARIS", "products 9 and 17", "76 inactive" or tie notes, was re-run in PGlite 0.5.10 (PostgreSQL 18.6) on the WHOLE `northwind.sql`. The harness is at `/private/tmp/claude-501/s/368201077008/scratchpad/TP2/nw.mjs`. These values appear as prose or `table` blocks captioned "re-run … not gate-run".
- **Row order.** Where `ORDER BY` does not fix the row order (no `ORDER BY`, or ties), the outputNote or a walkthrough says so.

## Per pattern
| ref | sections | drawn diagrams | visual blocks | printed code kept | new examples (all pglite) | omitted |
|---|---|---|---|---|---|---|
| anti-join | 7 | transform, flow (real EXPLAIN plan) | 3 (+comparison) | 4/4 | NULL-trap counts (NOT IN 0 vs NOT EXISTS 1) | none |
| conditional-aggregation | 6 | flow (one row, three filters) | 2 (+comparison) | 3/3 | COUNT-counts-zeros vs WHERE | none |
| consecutive-dates | 6 | flow (pipeline), transform | 2 | 3/3 | streak key step by step; generate_series calendar; UNION ALL false streak | none |
| customers-without-orders | 6 | transform, flow (real plan) | 3 (+comparison) | 4/4 | COUNT(*) vs COUNT(col); filter in WHERE vs ON | none |
| earliest-latest-transactions | 6 | flow (frame) | 2 (+comparison) | 3/3 | default frame + MIN(order_id) mislead | none |
| find-duplicates | 6 | transform, flow (WHERE vs HAVING order) | 3 (+comparison) | 3/3 | normalise keys / NULL keys | none |
| gaps-and-islands | 6 | flow (flag, sum, group) | 1 (+comparison) | 3/3 | flag + island id per row; `<>` misses NULL break | none |
| hierarchical-queries | 6 | flow (org chart, real), flow (iterations, real) | 2 | 4/4 | CYCLE on looped data (2 reports to 9) | none |
| inactive-customers | 6 | flow (classify last order) | 1 (+comparison) | 3/3 | IS NULL / CURRENT_DATE counts; 6 months vs 180 days | none |
| latest-record-per-group | 6 | transform, flow (tie-breaker) | 2 (+comparison) | 3/3 | LEFT JOIN LATERAL … LIMIT 1 | none |

All 8 headings of each source (Problem … Performance) are covered by sections. Nothing is omitted.

## Source issues found in the printed patterns (not edited; reported)
1. **anti-join, Execution walkthrough.** The printed walkthrough says PostgreSQL "builds a hash table of `order_details.product_id`" and probes it for each product. On the site data, `EXPLAIN` in PGlite shows `Hash Right Anti Join`: it hashes `products` and scans `order_details`. The result is the same. The note states the real plan and keeps the printed step with a qualifier. [minor]
2. **consecutive-dates, Common mistakes.** The printed text says duplicate dates make "streaks split". They can also **merge non-consecutive dates** into false streaks. On the site data, `UNION ALL` reports a 4-row "streak" from 1996-01-12 to 1996-01-17 that does not exist. The note shows this with a gate example. [minor]
3. **gaps-and-islands, Problem.** The printed text says the example finds "the gaps in the order id sequence". The site's order ids 10248–10347 have no gaps (100 rows), and the printed gaps query uses `order_details.product_id`. The note says so. [minor]
4. **conditional-aggregation, boolean-cast query.** The printed `ORDER BY heavy_orders DESC LIMIT 5` cuts through a tie on the site data: Mexico, Spain and UK all have 5, so the 5th row is not fixed. The note says so and suggests `, ship_country`. [minor]
5. **earliest-latest-transactions, Solution.** The printed `ORDER BY days_active DESC` has ties on the site data: BERGS and AROUT both have 586, and 79 customers have 0. Their order is not fixed. The note says so. [minor]
6. **find-duplicates and inactive-customers, Alternatives.** The country/city query and the `HAVING` query sort only by the count or the date, and both have ties on the site data. The notes say so. The printed emails keep the space from the contact name (for example "maria anders@example.com"). The output is correct, but the key is a toy one; the note says so. [info]
7. **hierarchical-queries, CYCLE example.** The printed query has no `ORDER BY`, so its row order is not fixed. The note says so. [info]
8. The other printed site-data claims were all confirmed on the whole data:
   - products 9 and 17 never ordered;
   - one NULL `orders.employee_id`, so the `NOT IN` query returns 0 rows;
   - FISSA and PARIS have no orders;
   - `orders.customer_id` has no NULLs;
   - order dates are never consecutive;
   - Fuller is the only NULL `reports_to`, and Nancy reports to 2;
   - 3 levels in the org chart;
   - both error messages (no RECURSIVE; `varchar(50)` path type mismatch);
   - the `DISTINCT ON` and `GROUP BY` errors;
   - the 1998-12-28 reference date.

## Points for the reviewer (HTP2)
- **Plan diagrams.** anti-join and customers-without-orders draw plan diagrams with `provenance: "real"`, taken from `EXPLAIN (COSTS OFF)` on the whole data. In anti-join, the hashed side differs from the printed walkthrough; see issue 1.
- **Real-data diagrams.** hierarchical-queries draws the org chart and the iteration counts (1/5/3/0) as `provenance: "real"`. The edges run from manager to report, the convention HX4 accepted for self-join.
- **Nested windows.** In gaps-and-islands, the added "flag and island id" example uses a CTE because PostgreSQL forbids nested window calls. The outputNote says this. In the `<>` example, the outer `WHERE` makes the island numbers restart at 10344; walkthrough line 8–9 says so.
- **Clock-dependent output.** In inactive-customers, the `CURRENT_DATE` column depends on the clock. It is stable at 8 for any run after mid-1999.
- **Shortened values.** consecutive-dates has one `transform` with the year dropped from the dates (01-08 …); the caption says so. find-duplicates shortens the emails with "…" in its transform.
- **Static check.** One label over 24 characters was found (an anti-join node `sub`) and has been shortened. The re-run is clean.
- **Limitation.** No screenshots, so the layout of the 9-node org chart at 390 px is judged from the spec only.

## Gate results (real runs, 2026-12-20)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "pattern:(anti-join|…|latest-record-per-group) "` → **156 passed**, 0 failed (per note: 16/14/18/18/14/14/16/16/16/14 tests).
- `TN_LABEL=sql-lesson-pattern-02 TN_IDS=pattern/<10 ids> npx vitest run src/test/dualQaStaticTn.test.ts` → **11 passed**. `qa/tn/sql-lesson-pattern-02-static.json`: 0 broken, 0 long lines, 0 crowded for all 10.
- `npx tsc -b` → exit 0, no output.
- Not run (as instructed): PDF check, full suite, klib:index, dual:status, Playwright.
