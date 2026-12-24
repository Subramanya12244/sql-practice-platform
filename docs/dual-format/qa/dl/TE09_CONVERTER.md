# TE09 converter report: daily-engineer-09 (round DL)

Converter: TE09. Batch: daily-engineer-09, 8 days (Spark and DE, SQL, Python). Files: `frontend/src/site/content/handwritten/day/<ref>.ts`. Every day ends `status: "review"`, `review: { content: "pending", visual: "pending" }`, author `TE09`. No screenshots, no browser, no commit.

## Per day

| Day | sourceHash | Sections | Visual blocks | Drawn (static) | Source code kept | New examples | omitted / omittedCode |
|---|---|---|---|---|---|---|---|
| day:e163 Spark fundamentals | db417ddefaa2 | 16 | 15 | 8 | 14/14 | 1 cpython (where rows land after the shuffle) | none |
| day:e164 DataFrame transformations | 5a53d131a8b0 | 17 | 16 | 9 | 21/21 | 1 cpython (partial aggregation per partition) | none |
| day:e165 Spark SQL | 649196cd7013 | 17 | 15 | 7 | 19/19 | 1 pglite (ROW_NUMBER for every row) | none |
| day:e166 Joins, partitions and shuffles | 1b4325aa76b0 | 16 | 13 | 6 | 12/12 | none | none |
| day:e167 Reading and writing data with PySpark | eae367c7cdf1 | 18 | 17 | 6 | 13/13 | none | none |
| day:e169 SQL interview practice | d41ee80f1870 | 16 | 9 | 3 | 11/11 | 3 pglite (rank ties, fan-out, NOT IN with NULL) | none |
| day:e170 Python interview practice | 51445a28306a | 18 | 13 | 6 | 11/11 | 1 cpython (five pitfalls) | none |
| day:e171 Pipeline design and modelling interviews | 65db24fa5147 | 17 | 14 | 6 | 12/12 | 1 pglite (upsert batch loaded twice) | none |

Every `##`/`###` heading is covered. "Key takeaways" is the takeaways card and is also covered by the Daily review section, as in the reference days. Every source code block is reproduced verbatim. Outputs are captioned "Output shown in the lesson".

## Verification
- Every source `python run` block was re-run with `./.venv-daily/bin/python -I`: all 30 match their printed `output` blocks.
- Every source `sql run` block was re-run in PGlite: all 20 match. Self-contained blocks ran on an empty database. e167 Example 6 and the five e169 blocks ran with `public/data/northwind.sql` loaded.
- Also checked on Northwind for e169: the customers who never ordered are FISSA and PARIS (the revision-task answer). The quarters 1996-01 to 1998-10 have no gaps (the Example 3 claim). 8 orders are late and 15 are unshipped.
- New examples are executed by the gate (cpython, pglite) and match.
- Final gates:
  - `handwrittenNotes.test.ts -t "day:e1(6[345679]|7[01])"`: 64 passed.
  - `TN_LABEL=daily-engineer-09` static check on all 8: 0 broken, 0 long lines, 0 crowded. Results are in `qa/tn/daily-engineer-09-static.json`.
  - `npx tsc -b`: clean, no errors.

## Source issues (none blocking, nothing copied wrong)
1. e164 Common mistakes says unparenthesised `F.col("a") > 1 & F.col("b") == 2` gives "an error about ambiguous truth values". That wording is pandas' message. PySpark raises its own error (it refuses to convert a Column to bool). PySpark is not installed, so this was not verified. The sheet just says "an error".
2. e165 Built-in functions says integer division with `/` "returns a decimal in Spark". For integer operands Spark's `/` returns a DOUBLE (3.5). This is from documentation and was not run. The sheet says "a fractional result".
3. e166 Example 1 introduces the join types as `inner`, `left` and `left_anti`, but the query and the prose also count `full` (6 rows). The sheet shows all four.
4. e169 runs on the site's reduced Northwind (100 orders), not the classic 830-order set. All printed numbers match the site data.

## Points for QA
- PySpark code is shown as text only and is never presented as executed. Spark facts (Murmur3 vs CRC32, the AQE behaviour, the 10 MB and 200 defaults, ANSI on from Spark 4.0) are taken from the sources.
- Diagrams with `provenance: "real"` use only printed or executed values:
  - e163 shuffle placement: from the new cpython run.
  - e164 partial sums: from the new cpython run.
  - e166 joins, broadcast, coalesce: printed values.
  - e167 layout: printed values.
  - e170 CSV, retry: printed values.
  - e171 checkpoint lanes, reconciliation: printed values.
- Dataframes that place nulls or "kept" flags on input rows (e167 Example 1, e164 Example 2, e170 Example 4) are derived from the code's input. Their captions say they match the printed counts.
- e171 "Syntax and key functions" is taught in the section "Syntax and key terms: the architecture sketch". The printed text sketch is redrawn as an `architecture` diagram.
- e171 new upsert example: the walkthrough says a plain `INSERT` rerun would fail on the primary key instead of duplicating. This is stated, not executed.
- e169 has the lowest drawn count (3). The sheet still clears its visual target of 4: 9 visual blocks including comparison grids.
- Walkthrough ranges were checked against the coordinator's list: none overlap, none start on or end on a blank line, and each covers the last statement. Compare-side titles hold no long code tokens; the e165 ANSI titles were changed to "ANSI mode on/off".

## Not converted
None. All 8 days are done.
