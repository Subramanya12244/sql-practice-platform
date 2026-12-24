# QA report: HTC05, batch daily-common-05 (round DL)

Reviewer label: HTC05. Converter: TC05. Date: 2026-12-23.

The review set was 8 SQL Daily days in `frontend/src/site/content/handwritten/day/`: d034 to d041. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 5 days are published: d034, d035, d038, d040, d041.
- 3 days have changes requested: d036, d037 and d039, with 1 defect each. All 3 defects are content defects and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTC05`). Each day has a "Content:" line, one line per defect and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| d034 | ORDER BY, LIMIT/OFFSET, DISTINCT, NULL sort order | passed | passed | published | none |
| d035 | NULL, three-valued logic, COALESCE, NULLIF | passed | passed | published | none |
| d036 | aggregate functions | changes-requested | passed | review | 1 [minor] |
| d037 | GROUP BY and HAVING | changes-requested | passed | review | 1 [minor] |
| d038 | CASE, string and numeric functions | passed | passed | published | none |
| d039 | dates, times and intervals | changes-requested | passed | review | 1 [minor] |
| d040 | INNER JOIN | passed | passed | published | none |
| d041 | LEFT, RIGHT and FULL joins | passed | passed | published | none |

## Defects (for the lead to fix)

1. **d036** many-to-one / transform (4 freight rows to one summary row) | input `order_id` values 10248, 10249, 10250, 10251 (freight 32.38, 11.61, 65.83, NULL), caption ending "Values from a PGlite run on this small table." | `order_id` values 1, 2, 3, 4 (same freight values), caption ending "A made-up four-row table, not the course's orders; values from a PGlite run on it." [minor].
   - The course Northwind has freight 129.69, 9.88, 58.63 and 48.53 for orders 10248 to 10251. It has no NULL freight.
   - d040 says that order 10251's freight is 48.53. So the same order id has two different values on two days.
   - The sums in the transform are correct: 109.82, max 65.83, counts 4 and 3.
2. **d037** revision-task / example "One possible solution", output text line 3 | "with WHERE instead of HAVING: ERROR aggregate functions are not allowed in WHERE" | "condition moved into a WHERE before GROUP BY: ERROR aggregate functions are not allowed in WHERE (a WHERE left after GROUP BY: syntax error at or near 'WHERE')" [minor].
   - PGlite on Northwind: changing `HAVING` to `WHERE` in place gives `syntax error at or near "WHERE"`.
   - Only a condition moved before `GROUP BY` gives the aggregate error. The summary does not show what a reader gets when they follow the task.
3. **d039** real-world / comparison "Dates at work", row "Time-series reporting", first cell | "`date_trunc` (Examples 2, 3, 6)" | "`EXTRACT` (Examples 2, 6), `date_trunc` (Example 3)" [minor]. Examples 2 and 6 group by `EXTRACT`. Only Example 3 uses `date_trunc`.

## Source issues for SOURCE_ISSUES.md (Round DL)
Each converter source issue was checked by running it again:
- **d036, Common mistakes:** the printed error for `ROUND(AVG(discount), 2)` is `round(real, integer)`. PGlite gives `function round(double precision, integer) does not exist`, because `AVG(real)` returns double precision. `ROUND(discount, 2)` alone does give `round(real, integer)`. The note labels this in a margin. File it.
- **d037, Common mistakes:** `HAVING orders >= 5` fails with `operator does not exist: orders >= integer`, because `orders` is also the table name. With the alias `n`, it fails with `column "n" does not exist`. The note labels this in a margin. File it.
- **d039, Next-day preparation:** `SELECT order_id, customer_id FROM orders LIMIT 3;` has no `ORDER BY`. It is an exploratory query and it claims no row order. I did not count it as a defect. File it as trivial if wanted.
- **New, d037 Common mistakes (not filed as a defect):** the lesson says that grouping by `company_name` next to `customer_id` gives "a different (usually larger) number of rows". Because `customer_id` is the key, the extra column does not change the row count. The note keeps only the short example ("Grouping by too many columns, e.g. `company_name` next to `customer_id`") and does not repeat the claim.

## Converter "points for QA", checked
- **Transforms:**
  - The d037 transform matches its quoted query on the six rows.
  - The d040 values for order 10251 were verified on Northwind: 4 lines, freight 48.53.
  - The d036 values do not match the course data. This is defect 1.
- **d035, COALESCE/NULLIF diagram:** the edge labels "no" and "yes" on "a is NULL?" and "b is NULL?" are correct. The two unconnected parts are explained in the desc. Accepted.
- **d036, order-of-work diagram:** the `notes` entry on `where` is used instead of an edge. Accepted.
- **d040, inner-join diagram:** two inputs point into the `ON` diamond. Accepted.
- **d041, ON-versus-WHERE diagram:** it branches from one question node. Accepted.
- **d038, ABS row:** the "Lesson's example" cell is empty because the lesson gives no example. Accepted as an observation, not a defect.

## Checks run
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d03[4-9]|day:d04[01]"`. It passed with 106 tests before review and again after the review fields were written.
- **Static and PDF checks:** `TN_LABEL=daily-common-05 TN_IDS=day/d034,…,day/d041 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. 18 passed.
  - Static JSON: 0 broken references, 0 long label lines, 0 crowded diagrams. Drawn diagrams per day: 4, 2, 2, 4, 2, 2, 3, 3.
  - PDF JSON: no missing heading, no missing code line, nothing out of page, no overlaps and no blank page. Pages per day: 15, 14, 12, 13, 14, 13, 12, 13.
- **Content:**
  - I read every source and its note side by side, in full.
  - A script (esbuild bundle of each note) confirmed that all source fences appear verbatim in the notes: 14, 14, 15, 14, 14, 14, 15 and 14 fences, outputs included. There is no `omittedCode`.
  - All 48 printed `sql run` blocks (6 per day) were re-run on `public/data/northwind.sql` in a fresh PGlite. All 48 match their printed output.
  - All 8 `run: "none"` revision solutions were re-run on Northwind. Every summary matches its `outputNote`.
  - The 25 added `pglite` examples are re-run by the gate, and their outputs match.
  - Extra claims were checked in PGlite:
    - the error texts for GROUP BY, aggregates in WHERE, mixed CASE types, a JOIN without ON, and the table name used after an alias;
    - the result types of `date_trunc` on a date and of date + interval;
    - FISSA and PARIS without orders, 91 customers with 89 ordering, and order 10347 with no employee.
  - The d040 ER tables, column types and foreign keys match the Northwind DDL.
- **Line references:** a script dumped all 172 annotation and walkthrough references next to their code lines. All are in range and none points at a blank or comment line. I checked what they say while reading.
- **Highlight indices:** they are 0-based. The highlights in d034, d037 (2 blocks), d039 and d041 point at the intended rows or column.
- **Diagram specs:**
  - Edge directions follow the control or data flow in all 11 flow diagrams.
  - No diagram has more than 8 nodes.
  - Tones are consistent: warning for dropped or error paths, result for outputs.

## Limitations
- **DOM JSON missing:** `qa/tn/daily-common-05-visual-desktop.json` and `-visual-mobile.json` (and the `qa/dl/` variants) still did not exist at the end of the review. Overflow, clipped text, contrast, heading order and console errors at 390 and 1280 px were therefore not checked by me.
  - The visual verdicts rest on the static JSON, the PDF JSON and reading the diagram specs.
  - The lead should check the DOM scan before deploying. If the scan shows a defect caused by a note's own content, that day's visual verdict should be reopened.
- **No screenshots,** as the round requires. Pixel-level rendering is not checked: label placement inside SVGs, and edges routed through nodes.

## Systemic notes for converters
- An illustrative table that reuses the course's real ids (order 10248 and so on) must use the course's values, or use made-up ids. Otherwise two days state different facts for the same record.
- A revision summary that reports an error must reproduce exactly what the task asks the reader to do.
- In real-world tables, cite only the examples that actually use the tool named in the cell.
