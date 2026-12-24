# TC05 converter report: daily-common-05 (round DL)

Converter: TC05. Batch: daily-common-05, 8 SQL days (`day:d034` to `day:d041`). Files: `frontend/src/site/content/handwritten/day/<ref>.ts`.
Resuming: no file of the batch existed at start; all 8 were converted from scratch.
Every file: `author: "TC05"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`, sourceHash = sha1[0:12] of the printed source as it is now.

## Per day

| Day | Topic | Sections | Drawn diagrams | Code kept / total | New examples (pglite / none) | Omitted |
|---|---|---|---|---|---|---|
| d034 | ORDER BY, LIMIT/OFFSET, DISTINCT, NULL sort order | 15 | 4 (2 flow, dataframe, transform) | 14 / 14 | 4 / 1 | none |
| d035 | NULL, three-valued logic, COALESCE, NULLIF, NOT IN | 17 | 2 (2 flow) | 14 / 14 | 4 / 1 | none |
| d036 | Aggregate functions | 14 | 2 (transform, flow) | 15 / 15 | 3 / 1 | none |
| d037 | GROUP BY and HAVING | 15 | 4 (transform, 2 dataframe, flow) | 14 / 14 | 1 / 1 | none |
| d038 | CASE, string and numeric functions | 14 | 2 (flow, transform) | 14 / 14 | 3 / 1 | none |
| d039 | Dates, times and intervals | 14 | 2 (flow, dataframe) | 14 / 14 | 4 / 1 | none |
| d040 | INNER JOIN | 15 | 3 (er, flow, transform) | 15 / 15 | 2 / 1 | none |
| d041 | LEFT, RIGHT and FULL joins | 15 | 3 (2 flow, dataframe) | 14 / 14 | 4 / 1 | none |

Every `##`/`###` heading is covered by a section (no `omitted`, no `omittedCode`). All source fenced blocks (syntax, `sql run` and `output`) are carried verbatim; outputs are labelled "Output shown in the lesson." Structure follows d031/d033: objectives, Understand subsections, misconception + why, syntax (source tables kept as `table`), examples in pairs (two-col), real-world comparison, daily review (wrong/right compare + glossary), revision task with a solution example, next-day callout, takeaways card from Key takeaways.

## Verification
- Every source `sql run` block was re-run on PGlite with `public/data/northwind.sql` (scratch `nw.mjs`); all printed outputs match.
- New `pglite` examples: self-contained setup, outputs pasted from a fresh-PGlite run (scratch `ex.mjs`) and checked by the gate.
- Revision-task solutions are `run: "none"` with an outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run ... against the course's Northwind copy." The summaries come from real Northwind runs (scratch `d0xx.sql` files).
- Gates: see the final-run line at the end of this report.

## Source issues (for SOURCE_ISSUES.md, round DL)
1. **d036, Common mistakes**: says `ROUND(AVG(discount), 2)` on a `real` column errors with "`round(real, integer)` does not exist". PGlite: `AVG(real)` returns `double precision`, so the error is `function round(double precision, integer) does not exist`. Same fix (cast to numeric). The sheet states the verified wording in a margin note.
2. **d037, Common mistakes**: says `HAVING orders >= 5` fails with "column does not exist". On Northwind the alias `orders` collides with the table `orders`, which PostgreSQL reads as a whole-row reference: the error is `operator does not exist: orders >= integer`. With a non-colliding alias (`n`) the error is `column "n" does not exist`. Margin note added; advice (repeat the expression) unchanged.
3. **d039, Next-day preparation** (trivial): `SELECT order_id, customer_id FROM orders LIMIT 3;` has no `ORDER BY`, against day 34's rule. Kept verbatim in the callout; not changed.

## Points for QA
- d036 `transform` (4 freight rows to one summary row), d037 `transform` (6 slips into 3 stacks) and d040 `transform` (order 10251 x 4 lines): values come from PGlite runs (the d037 caption quotes the query; the d040 freight 48.53 and 4 lines were checked on Northwind; the line numbers 1 to 4 are labels only).
- d035 COALESCE/NULLIF diagram has two unconnected parts (the COALESCE decision chain, and NULLIF feeding a division). Check edge labels "no"/"yes" against "a is NULL?".
- d036 order-of-work diagram uses a `notes` entry (target `where`) instead of an edge for "no aggregate in WHERE".
- d040 inner-join diagram: two inputs (orders row, customers row) both point into the `ON` diamond.
- d041 ON-vs-WHERE diagram branches from one question node to the two placements.
- Comparison grids with an empty cell: d038 "ABS" row (no example in the lesson).
- Visual checks are limited to the static JSON and text evidence (no screenshots in this round).

## Not converted
None.

## Final run (2026-12-23)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d0(3[4-9]|4[01])"`: 106 passed, 0 failed.
- `TN_LABEL=daily-common-05 TN_IDS=day/d034,...,day/d041 npx vitest run src/test/dualQaStaticTn.test.ts`: passed; `qa/tn/daily-common-05-static.json` has 0 broken, 0 long lines, 0 crowded for all 8 days.
- `npx tsc -b`: no errors in TC05 files. Errors in other agents' files (not mine, not fixed): `day/d069.ts:128` and `day/d070.ts:137` (`highlight` not in `TableBlock`), `day/e123.ts:243` and `day/e124.ts:163,165` (shape `"doc"` not allowed in a flow node).
