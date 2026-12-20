# TP3 converter report: sql-lesson-pattern-03 (round PR, SQL Patterns)

Converter: TP3. Date: 2026-12-20. No commit, push, deploy, screenshots, browser, `klib:index` or `dual:status`.

Files written, each `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TP3"`:
`frontend/src/site/content/handwritten/pattern/<ref>.ts` for the 12 refs below. `sourceHash` and title are taken from `inventory.json` (`pattern:<ref>`), and every hash was re-checked with `shasum -a 1 | cut -c1-12`.

## Method
- Every printed fence is kept verbatim in a `code` block: 3/3 per pattern, and 4/4 for self-referencing. No `omittedCode`, no `omitted` headings. All 8 headings of each source are covered.
- Every printed query was re-run in PGlite (`@electric-sql/pglite` from `frontend/node_modules`) on the **whole** `frontend/public/data/northwind.sql`, including the later UPDATEs. Each Northwind output shown is labelled "Re-run in PGlite on this site's whole Northwind data; the printed pattern shows no output". Destructive printed blocks (remove-duplicates) were run inside `BEGIN … ROLLBACK`.
- Added examples are `run: "pglite"` with self-contained setups on pattern-unique tables (`mr_*`, `mom_*`, `ma_*`, `nh_*`, `pv_*`, `rd_*`, `rt_*`, `sh_*`, `sr_*`, `tn_*`, `um_*`, `yy_*`). Each setup starts with `DROP TABLE IF EXISTS … CASCADE`. No setup touches a Northwind table name.
- Additions beyond the printed text are labelled "Added example" in their `outputNote`, or "(added)" in titles and bullets.
- Where the order of an output is not fixed by `ORDER BY`, the caption says so.

## Per pattern
| Pattern | Sections | Drawn (static) | Visual blocks | Printed code | New pglite examples | Key additions / site-data findings |
|---|---|---|---|---|---|---|
| missing-records | 6 | 2 (flow, transform) | 4 | 3/3 | 5 | 24 of 36 months have no orders on this site; COUNT(*) vs COUNT(col); WHERE vs ON; = month vs range join; NOT IN with NULL; MIN/MAX bounds and empty table (0 rows) |
| month-over-month-growth | 6 | 2 | 3 | 3/3 | 4 | Only 12 of 36 months have orders, so every LAG "previous month" is 3–4 months back, and the self-join gives NULL for all 12 rows; integer division; NULLIF on a zero month; EXTRACT(MONTH) merges years |
| moving-average | 6 | 2 | 3 | 3/3 | 3 | On this site each "3-month" ROWS window spans 7–8 calendar months, and the RANGE '2 months' average equals each month's own freight; 3 PRECEDING = 4 rows; ROWS vs RANGE with a gap |
| nth-highest | 6 | 2 (flow, dataframe) | 4 | 3/3 | 2 | ROW_NUMBER vs RANK vs DENSE_RANK on a tie; DESC puts NULL first; OFFSET off by one; N too large; why the filter must be in an outer query |
| pivot-report | 6 | 2 | 3 | 3/3 | 3 | SUM gives NULL and COUNT gives 0 on an empty cell; hard-coded year gives an all-NULL column; jsonb_object_agg with duplicate keys keeps one value |
| remove-duplicates | 6 | 2 | 3 | 3/3 | 5 | ctid ranks re-run (2 deleted); data-modifying CTE; IN…HAVING deletes the originals; deterministic tie-breaker; DISTINCT ON rebuild |
| running-total | 6 | 1 | 2 | 3/3 | 3 | Last running total 138319.80 = total revenue; order ids do not follow dates on this site; no ORDER BY vs RANGE vs ROWS; balances; Pareto share |
| second-highest | 6 | 1 | 2 | 3/3 | 3 | Tie at the top; OFFSET without DISTINCT; NULLs first; MAX form returns 1 NULL row while OFFSET returns 0 rows |
| self-referencing | 6 | 2 (er, org-chart flow, `provenance: "real"`) | 3 | 4/4 | 4 | Org chart from re-run data (Fuller 2 is the only NULL; Nancy 1 reports to 2); Suyama was hired the same day as Buchanan; 13 pairs; reversed join; `<>` pairs; recursive walk with CYCLE (added) |
| top-n-per-group | 6 | 1 | 3 | 3/3 | 4 | No ties or NULLs in Northwind's top 3, so all three methods agree; NULLS LAST; CROSS vs LEFT JOIN LATERAL for an empty group; missing PARTITION BY |
| unmatched-records | 6 | 1 | 2 | 3/3 | 5 | Order 10347 has no employee; Buchanan (5) has no orders; FISSA and PARIS have no orders; nullable-column test; NOT IN with NULL; WHERE filter drops padded rows; EXCEPT vs FULL JOIN with duplicates and NULLs |
| year-over-year-growth | 6 | 1 | 3 | 3/3 | 3 | The same-month-last-year self-join is NULL for all 12 months on this site (order months shift each year); a missing year vs LAG; LAG(…, 12) with a gap; year-to-date comparison |

## Source issues found in the printed patterns (reported, not edited)
1. **Site data makes several printed "previous period" claims misleading.** This is not a SQL error. `northwind.sql` has orders in only 12 of 36 months (1996-01, 1996-04, … 1998-12):
   - month-over-month: `LAG` compares with a month 3–4 months back, and the self-join alternative is NULL for every row;
   - moving-average: the "3-month" ROWS window spans 7–8 months, and the RANGE alternative averages one month each;
   - year-over-year: the same-month-last-year join is NULL for every row.
   Each sheet states this, with the real re-run values.
2. **Unordered outputs.** The printed text does not mention that these outputs have no fixed order:
   - missing-records alternatives 1–2;
   - remove-duplicates `RETURNING` and the final `SELECT * FROM shipper_clean`;
   - second-highest DENSE_RANK;
   - self-referencing "hired before manager";
   - unmatched-records solution and anti-join;
   - pivot-report quarters: `ORDER BY total DESC` ties Germany, USA and France at 13;
   - self-referencing pairs: ties within `employee_a`;
   - top-n-per-group LATERAL: no tie-breaker inside the `LIMIT 3`, and ties in the DENSE_RANK output order.
   The sheets flag each case.
3. **month-over-month-growth.** The solution measures revenue, but both alternatives measure `freight`. The caption notes this. The claim "multiplied by 100 before division to keep numeric precision" is harmless: with numeric revenue, both orders give identical rounded results on Northwind (checked, 0 of 12 differ).
4. **second-highest Performance.** "Both MAX lookups are index-only reads" is reworded to "read the end of the index". An index-only scan also depends on the visibility map.
5. **self-referencing Performance.** It says to index `reports_to` because FKs are not auto-indexed. That is true of PostgreSQL in general, but this site's `northwind.sql` already creates `idx_employees_reports_to`. The sheet says both.
6. **pivot-report.** "`crosstab()` for dynamic columns": crosstab still needs its output column list declared in the query. The comparison grid says "declared output types".
7. **unmatched-records.** "FULL OUTER JOIN needs one equality join key" is imprecise: several ANDed equality conditions also work. The grid says "equality join conditions only".
8. **nth-highest / second-highest.** The printed DENSE_RANK and OFFSET queries have no `NULLS LAST`. They are correct on Northwind, where no price is NULL (checked). second-highest's own Common mistakes section warns about this; the sheets show the failure on sample data.

## Points for the reviewer (HTP3)
- Northwind tables in the sheets are re-run values from my PGlite harness on the whole `northwind.sql`. The gate does not re-check them: the runner starts each example from an empty schema. They need a reviewer re-run.
- self-referencing org-chart diagram: `provenance: "real"`, 9 nodes. Edges run from manager to direct report.
- running-total diagram: the "no ORDER BY" node has only an outgoing dashed edge into "SUM the frame". It is a side case, not a step after "frame end?".
- The `CREATE INDEX ON products (category_id, unit_price DESC);` code in top-n-per-group and the date-range `WHERE` in year-over-year are short, single-line additions in `compare` columns. They are not executed.
- remove-duplicates: the `ctid` example uses a data-modifying CTE, so the deleted rows can be counted in a fixed order.
- Runner quirk: the gate maps result columns by name, so duplicate column names in an example would collapse. None of these examples has duplicate column names.

## Gate results (real runs, 2026-12-20)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "pattern:(missing-records|month-over-month-growth|moving-average|nth-highest|pivot-report|remove-duplicates|running-total|second-highest|self-referencing|top-n-per-group|unmatched-records|year-over-year-growth)"`: **1 file passed, 160 tests passed** (4364 skipped).
- `TN_LABEL=sql-lesson-pattern-03 TN_IDS=pattern/… (12) npx vitest run src/test/dualQaStaticTn.test.ts`: **13/13 passed**. Static JSON `qa/tn/sql-lesson-pattern-03-static.json`: 0 broken, 0 long labels, 0 crowded, in all 12 files.
- `npx tsc -b`: no errors.
- Not run, as instructed: the full suite, the PDF check, Playwright, `klib:index`, `dual:status`.
