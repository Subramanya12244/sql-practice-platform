# TC07 converter report: daily-common-07 (round DL)

Batch: `day:d050` to `day:d057`, 8 SQL days. Files: `frontend/src/site/content/handwritten/day/d050.ts` to `d057.ts`. Each one is new; none existed from an interrupted run. All are `status: "review"`, `review: { content: "pending", visual: "pending" }`, author `TC07`.

## Gates (run 2026-12-23/24)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d05[0-7]"`: **94 passed**, 0 failed.
- `TN_LABEL=daily-common-07 TN_IDS=day/d050,...,day/d057 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed. `qa/tn/daily-common-07-static.json`: 0 broken, 0 long label lines, 0 crowded diagrams for all 8.
- `npx tsc -b`: exit 0.
- The PDF check and the DOM run were not run (lead and reviewer steps).

## Per day
Every source fenced block (sql-syntax, `sql run` and `output`) is reproduced verbatim, so there is no `omittedCode` and no `omitted` heading. Every `##`/`###` heading is in a section's `covers`. "Quick revision" is the Revision notes, taught in the Daily review glossary; Key takeaways are the takeaways card.

| Day | Topic | Sections | Drawn | Visual blocks | Source code kept | New examples |
|---|---|---|---|---|---|---|
| d050 | Ranking, top N per group | 13 | 5 | 11 | 14/14 | 2 pglite + 1 none (revision) |
| d051 | LAG and LEAD | 13 | 4 | 10 | 13/13 | 3 pglite + 1 none |
| d052 | Running totals, frames | 13 | 4 | 10 | 14/14 | 2 pglite + 1 none |
| d053 | NTILE, FIRST_VALUE, percentiles | 13 | 3 | 9 | 13/13 | 2 pglite + 1 none |
| d054 | Recursive CTEs | 13 | 5 | 12 | 13/13 | 2 pglite + 1 none |
| d055 | Deduplication, gaps and islands | 11 | 3 | 9 | 14/14 | 3 pglite + 1 none |
| d056 | Cohort, retention, funnels | 13 | 4 | 10 | 14/14 | 3 pglite + 1 none |
| d057 | Indexes | 13 | 4 | 10 | 14/14 | 2 pglite + 1 none |

Provenance:
- Every source `sql run` block (48 in total) was re-run on PGlite 18.6 with `public/data/northwind.sql` (script `/private/tmp/claude-501/s/368201077008/scratchpad/TC07/verify.mjs`). All 48 match the printed output exactly. Source outputs are captioned "Output shown in the lesson (re-run ...: identical)".
- New `pglite` examples use self-contained setups and pass the gate.
- Each revision-task solution is `run: "none"`, because the gate has no Northwind database. Its output comes from a real PGlite run against Northwind (pasted or summarised), and the outputNote says so.
- Diagrams drawn from printed data (d054 org tree, d056 funnel, d057 distinct counts) are `provenance: "real"`; the others are conceptual.

## Source issues (for SOURCE_ISSUES.md, round DL)
1. **d050 Common mistakes:** the lesson says PostgreSQL requires an alias on a subquery in FROM (`subquery in FROM must have an alias`). That is true before PostgreSQL 16, but PG 16+ accepts it; checked on PGlite 18.6 (same as `shortcut:subqueries`). The sheet states the verified behaviour in a warning callout and still recommends the alias.
2. **d050 Revision task:** every Northwind supplier has only 2 or 3 products, so the top-3 query returns all 77 products and the RANK variant can never exceed 3 rows. The exercise's check is trivially true. This is noted in the solution's outputNote.
3. **d051 Next-day preparation:** it says "the five monthly revenue numbers from Example 5", but Example 5 prints six months. The sheet's tip notes this.
4. **d054 Common mistakes:** the quoted type-mismatch error says "column 3". Running Example 3 without `::text` gives `column 4` (`path` is the 4th column). The sheet quotes the verified message.
5. **d057 leftmost prefix (nuance, not an error):** with `enable_seqscan = off`, PGlite (PG 18) still plans an `Index Scan` on `(customer_id, order_date)` for a condition on `order_date` alone. The sheet adds an executed example and says this is not a leftmost-prefix lookup: the scan must look under every customer value. The source's "not efficiently" holds.
6. **d053 (wording only):** for `percentile_cont(0.5) OVER (...)`, the lesson only says PostgreSQL reports an error. In PGlite the error is `function percentile_cont(numeric) does not exist`. The sheet quotes it.

## Points for QA
- **d050:** the transform for 30, 20, 20, 10 uses the example's aliases (`row_num`, `rnk`, `dense_rnk`). The dataframe of Example 2 rows 3 to 8 highlights the four 18.00 ties.
- **d051:** in the "previous row is not previous month" diagram, the dashed edges point from the current row to the row `LAG` reads (Apr to Jan, Jul to Apr). The dotted edges are calendar order through the gap node.
- **d052:** the frame-bounds diagram is a left-to-right ordering of the five bounds, not a data flow.
- **d053:** the `LAST_VALUE` diagram uses `groups` (default frame vs full frame) on a `flow` spec. Check that the group frames render.
- **d054:** the org tree diagram has 9 nodes, `direction: "down"`, and edges from manager to report. Check readability at 390 px.
- **d056:** the transform "long to grid" uses values from Examples 3 and 4 (printed and verified), not a single executed query; its caption says so.
- **d057:** the B-tree diagram is conceptual (root, internal pages, leaf, next leaf, row pointer). The "One INSERT, every index" diagram shows 3 of 10 indexes, with "... index 10" as the last node.
- Walkthrough ranges were checked by hand. They cover the final statement, do not overlap, and do not start on blank lines (coordinator slip list applied to d050 to d053 after the reset).

## Not converted
None. All 8 days are converted and gated.
