# TC06 converter report: daily-common-06 (round DL)

Batch: `day:d042` to `day:d049` (8 SQL days). Author `TC06`. Every file ends `status: "review"`, `review: { content: "pending", visual: "pending" }`. No file existed at start (no resume needed).

Files: `frontend/src/site/content/handwritten/day/d042.ts` ... `d049.ts`. They were generated from Python specs in the scratch folder (`/private/tmp/claude-501/s/368201077008/scratchpad/TC06/d04N.py`, `lib.py`). The generator copies every source fence verbatim from the `.md` and inserts PGlite outputs from a real run (`ex.mjs` gives `exs_out.json`).

## Per day

| Day | Hash | Sections | Drawn diagrams (static) | Visual blocks | Code kept / total | New PGlite examples | Omitted |
|---|---|---|---|---|---|---|---|
| d042 self, cross, multi-table joins | 664ce7542008 | 14 | 5 (5 flow) | 12 | 14/14 | 2 (pair counts on 6 rows; LEFT then inner vs LEFT then LEFT) | none |
| d043 subqueries | 4e94b3970954 | 15 | 5 (2 flow, 1 transform, 2 df) | 11 | 13/13 | 3 (no-row scalar = NULL; missing correlation; derived table with no alias) | none |
| d044 INSERT, UPDATE, DELETE | 7a9494b5e4e2 | 15 | 6 (4 flow, 1 df, 1 transform) | 13 | 13/13 | 2 (SET swap uses old values; forgotten WHERE) | none |
| d045 CREATE TABLE, constraints | 3a409840c9d7 | 15 | 4 (1 flow, 2 er, 1 mindmap) | 12 | 14/14 | 2 (UNIQUE and CHECK accept NULL; CTAS copies no constraints) | none |
| d046 CTEs | 7dc6ca7dc772 | 15 | 4 (3 flow, 1 df) | 14 | 13/13 | 2 (CTE column list; AS MATERIALIZED used twice) | none |
| d047 set operators | 71f6edf92c71 | 16 | 3 (2 flow, 1 df) | 14 | 13/13 | 2 (ALL vs distinct on duplicates; INTERSECT precedence) | none |
| d048 EXISTS, anti-joins | ae4eacd5d831 | 15 | 5 (3 flow, 2 df in compare) | 13 | 14/14 | 2 (four anti-joins with one NULL; `5 NOT IN (1, 2, NULL)` is NULL) | none |
| d049 window functions OVER / PARTITION BY | 519faae45ea9 | 14 | 6 (2 flow, 3 df, 1 transform) | 12 | 14/14 | 2 (WHERE shrinks the window; integer division) | none |

Every day also has a revision-task solution as `run: "none"`, with an `outputNote` saying it is a summary of a PGlite run on the course's Northwind copy. Every value in those summaries was produced by a run (scratch `c1.sql` to `c4.sql`, `nw.mjs`).

## Verification
- All 48 `sql run` blocks of the 8 sources were re-run in PGlite 0.5.10 (PostgreSQL 18.6) on `public/data/northwind.sql`, each in a fresh copy of the database. All 48 match the printed output exactly (`verify.mjs`). So the "Output shown in the lesson (re-run ...: same)" captions are accurate.
- The prose numbers were checked in PGlite: 179/91/44, 24, 250/89, 28.87, 25 of 77, 22, 27, 77 products, the old prices of Example 4, 10279's lines, 120/25/12/9/4, FISSA/PARIS, 33/32, order 10347 NULL, 12 products/20.68 in category 8, and others.
- The following error texts were reproduced word for word in PGlite: d042 alias error; d043 "more than one row", "too many columns"; d044 not-null, "more target columns", ALFKI FK; d045 Example 2 (all four), no unique constraint matching, invalid input syntax; d046 "relation does not exist"; d047 both UNION errors; d049 window in WHERE, GROUP BY error.
- Gates:
  - `handwrittenNotes.test.ts -t "day:d04[2-9]"`: 90 passed.
  - Static check `TN_LABEL=daily-common-06`: 0 broken, 0 long labels, 0 crowded (`qa/tn/daily-common-06-static.json`).
  - `npx tsc -b`: no errors in d042 to d049. It reports 5 errors in other agents' files, which I did not touch: d069 and d070 (`highlight` on a `TableBlock`), e123 and e124 (shape `"doc"` on a flow node).

## Source issues
1. **d043, derived-table alias.** The lesson says a derived table "must have an alias" and lists the error `subquery in FROM must have an alias`. PostgreSQL 16+ makes the alias optional: PGlite (PG 18) runs `SELECT COUNT(*) FROM (SELECT ...)` with no error. The note states the verified behaviour: the alias is required in PG 15 and older, optional since 16, and you should name it anyway. A PGlite example shows it.
2. **d042, Example 5 prose.** The lesson says "the number of rows stays equal to the number of orders". Order 10347 has a NULL `employee_id`, so the inner chain (without LIMIT) returns 99 of 100 orders. The lesson's next sentence ("orders without an employee would drop out") is what happens. The note adds a warning callout with the verified count.
3. No other factual errors were found. All printed outputs match.

## Points for QA
- d043 `transform`: the 5 input rows of `t` (ALFKI, BERGS, BLAUS, BLONP 2; BONAP 3) are order counts taken from d045 Example 5's printed output, which re-runs identically. The output is d043 Example 6.
- d048 "semi-vs-join" compare: the two small dataframes are labelled "Sketch of the shape". Only the counts 33/32 and BONAP's two 1998 orders are real data.
- d044 `shippers` dataframe: rows 1 to 3 come from d031's verified Example 1 output, and rows 4 and 5 from d044 Example 3.
- d045 mindmap: the branch labels follow the lesson's checkpoint list. The children (WHERE, IS NULL, ...) are my summary.
- d049 margin: I added that LIMIT runs after windows, so Example 1's `products_in_list` is 12 while 5 rows are shown. Checked in PGlite: category 1 has 12 products, sum 455.75.
- Inline source snippets longer than 80 characters (d043 correlated and derived-table one-liners) are in prose, not `code` blocks, as the gate requires.
- No screenshots, no browser, no image files. The DOM and PDF evidence is for the lead and the reviewer.

## Not converted
None. All 8 days are converted and gated.
