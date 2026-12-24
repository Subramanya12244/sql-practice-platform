# QA report: HTE07, batch daily-engineer-07 (round DL)

Reviewer label: HTE07. Converter: TE07. Date: 2026-12-24.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e145, e146, e147, e148, e149, e150, e151, e153. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 4 days are published: e147, e148, e149, e150.
- 4 days have changes requested: e145 (2 defects), e146 (1), e151 (2) and e153 (2). All 7 defects are content defects, and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE07`). Each day has a "Content:" line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e145 | star/snowflake, surrogate keys, conformed dimensions | changes-requested | passed | review | 2 [minor] |
| e146 | SCD types 1, 2, 3 | changes-requested | passed | review | 1 [minor] |
| e147 | star DDL in PostgreSQL | passed | passed | published | none |
| e148 | loading facts and dimensions | passed | passed | published | none |
| e149 | partitioning and indexing | passed | passed | published | none |
| e150 | materialised views, aggregate tables | passed | passed | published | none |
| e151 | analytical queries on the star | changes-requested | passed | review | 2 [minor] |
| e153 | shell scripting and cron | changes-requested | passed | review | 2 [minor] |

## Defects (for the lead to fix)

1. **e145** syntax / code SRC1 annotations | `{ line: 7, note: "Second join: product → category." }` | `{ line: 8, note: "Second join: product → category." }` [minor]. Line 7 is `JOIN dim_product p ...`, the first join. Line 8 is `JOIN dim_category c ...`.
2. **e145** example-2 / dataframe name | `dim_product (P003 rows)` | `P003 sales per surrogate key` [minor]. The `lines` and `cents` columns come from the query result. They are not columns of `dim_product`.
3. **e146** the-types / comparison row "Cost", Type 1 cell | `none` | `history is lost: a past report cannot be reproduced` [minor]. The source says: "Its cost is that history is lost".
4. **e151** payoff / diagram "Read a star-join query in four layers" | edge `{ from: "w", to: "chk", label: "else rows lost/doubled" }`, node `{ id: "chk", label: "check: groups = fact", tone: "result" }` | edge `{ from: "w", to: "chk", label: "then verify" }`, node `{ id: "chk", label: "check: groups = fact", sub: "else rows lost/doubled", tone: "result" }` [minor]. The edge leads into the passing check, so a failure label on it contradicts the edge.
5. **e151** example-2 / dataframe "share_pct by month" caption | `each column sums to 100;` | `each column sums to about 100 (rounding);` [minor]. Month 2 gives 39.5 + 34.6 + 19.8 + 6.2 = 100.1.
6. **e153** example-3 / caption of the SRC7 output block | "Output shown in the lesson. Re-run with macOS bash 3.2: the first two lines match; the third printed **127** instead of 1 (`zsh` gives 1, `dash` 2). The exact non-zero code ... depends on the shell and version; that it is non-zero does not." | "Output shown in the lesson (re-run with macOS bash 3.2 as a script: identical; `zsh` also gives 1). Started as `bash -c` the third line prints 127, and `dash` gives 2: the exact non-zero code of an unset-variable stop depends on the shell and how it is started; that it is non-zero does not." [minor]. HTE07 re-ran the block with `/bin/bash` 3.2.57 as a script file, from stdin and with `--posix`. All three print `... with 1`, which is identical to the lesson. Only `bash -c` prints 127. A `dash` subshell gives 2.
7. **e153** example-2 / transform op | `tail -n +2 | cut -d, -f1 | sort | uniq -c` | `per region: uniq -c (rows), awk sum (sum)` [minor]. The output table has a `sum` column that this pipeline does not produce. It comes from the second (awk) pipeline.

## Converter's source issues and points, checked

- **e153 Example 3 (exit code 1 vs 127):** the converter's claim is wrong for the normal case. The lesson's `1` is what bash 3.2 and zsh print when the block runs as a script. 127 appears only under `bash -c`. The caption is fixed by defect 6. Lead: correct the `SOURCE_ISSUES.md` entry, if it was logged from TE07's report: the printed output is not an error.
- **e148 Example 5 (unknown keys sent to key 0):** confirmed. It conflicts with the lesson's own inferred-member rule. The sheet labels it correctly with a warning callout. The source output was re-run with `.venv-daily -I` and is identical.
- **e145 vs e146 (C003 Portugal vs Germany):** confirmed. The seed gives C003 = `DE` (i = 3, `ARRAY[...][4]`). In e145 the move is the lesson's own hypothetical. The diagram follows that lesson and labels surrogate keys 3 and 13 as illustrative. Acceptable.
- **e151 Example 1 (`LIMIT 6` returns 4 rows):** re-run on PGlite: identical output (4 rows). The caption explains it.
- **SQLSTATE DO blocks (e147, e149, e150):** correct and executed by the gate. The e147 `quantity NULL` row is accepted because that example's column has no `NOT NULL`, as stated.
- **e145 illustrative keys 3 and 13:** labelled in the caption.
- **e147 `information_schema.columns` (26 characters):** an unsplittable code token. The DOM scan shows overflow 0 at 390 px. Accepted.
- **Walkthrough ranges:** checked by script against each example's code (no overlap, no range starting or ending on a blank line, last statement covered). Every annotation line was also printed with its code line and read. The only wrong annotation line found is defect 1.

## Checks run

- `TN_LABEL=daily-engineer-07 TN_IDS=... npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. The first combined run timed out loading modules (`Timeout calling "fetch"` for another day's file, caused by machine load). Re-run one file at a time: static 9/9 and PDF 9/9 passed.
  - Static JSON: 0 broken, 0 crowded, 1 long line (e147, above).
  - PDF JSON: 17 to 20 pages per day. No missing heading or code line, nothing out of page, no overlaps, no blank pages.
- DOM JSON from the lead (`qa/tn/daily-engineer-07-visual-{desktop,mobile}.json`): `bad` is empty. All 8 days, at 1280 and 390 px, light and dark, show: status 200, overflow 0, switcher 1, no empty/clipped/overlapping SVGs, one h1, no heading skips, no contrast flags, 0 console errors.
- Gate `handwrittenNotes.test.ts -t "day:e14[5-9]|day:e15[013]"`: 78 passed, before and after the review fields were written.
- Every printed source was read in full beside its sheet (repeated setup collapsed by script; full DDL setups read separately).
- Independent re-runs:
  - e151 Example 1 on PGlite;
  - e148 Example 5 with `.venv-daily/bin/python -I`;
  - e153 Examples 1 and 3 with bash 3.2, zsh and dash, in scratch only.
- Not run: `klib:index`, `dual:status`, builds, `tsc -b`, the full suite (all out of scope for this reviewer).

## Patterns for converters

- Check that each annotation sits on the line it describes, not one line before it (e145).
- A transform or dataframe header must come from the op or code that it names (e145, e153).
- Put a failure condition in the node's sub text, not on an edge that leads into the success node (e151).
- Before writing a "differs on shell X" caption, re-run the code the way the lesson runs it (e153).

## Limitations

- No screenshots (owner rule). Rendering defects that only an image would show are not covered.
- No engine defects found in this batch.
