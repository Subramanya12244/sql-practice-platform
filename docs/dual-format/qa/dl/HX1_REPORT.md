# HX1 re-check: round DL minor fixes (12 days)

Verdict: all 12 days passed. Each day now has `status: "published"`, reviewer `HX1`, the reset field set to `passed`, and an "HX1 re-check" note.

## Method
- Diffed each `handwritten/day/<ref>.ts` against the pre-fix copy in the lead scratchpad (`lead/bak`). Only the fix lines, the `review` block and `status` differ.
- Compared each new text with the reviewer's "right" text from HTE08, HTC06, HTC05 and HTA05 reports.
- PGlite on the course Northwind (`public/data/northwind.sql`) and plain Python for the runnable claims. Scratch: `/private/tmp/claude-501/s/368201077008/scratchpad/HX1/pg.mjs`.
- Walkthrough and annotation lines counted from 1 on the rendered code string.
- Gate: `handwrittenNotes.test.ts -t "day:<ref>"` for each day: passed (re-run after the review edits).
- Static and PDF: `TN_LABEL=dl-fix-1 TN_IDS=<12 days>` on `dualQaStaticTn` and `dualQaPdfTn`: 26 tests passed. No broken, longLines, crowded, missing, outOfPage, overlap or blank entries. This overwrote the lead's earlier `tn/dl-fix-1-static.json` and `-pdf.json` (now cover all 12 days).

## Per day
| day | fix | evidence | verdict |
|---|---|---|---|
| e154 | example-2 margin; example-6 annotation 37 to 39 | text equals HTE08; octal 666-077 = 567, 666-027 = 637 (Python); section-5 run prints 637; SRC[11] line 39 is `if sign == "+":` | passed |
| e155 | port-mapping row (verdict neutral); readiness cell | text equals HTE08; `docker run` has `--health-cmd`; Compose short syntax accepts a lone container port | passed |
| e156 | edge `d to e` label "overridden by" | matches diagram desc and Example 2 merge direction | passed |
| d044 | walkthrough step 3 `[12, 16]` | code is 16 lines; 12 is `-- (3)`, 16 is the COUNT query; blank line 15 is interior; separator line 11 excluded | passed |
| d045 | real/double cell | PGlite: `ROUND(double precision, 2)` and `ROUND(real, 2)` error; `::numeric` gives 1.23 | passed |
| d047 | walkthrough `[9, 15]`, `[17, 22]` | code is 22 lines; ranges cover statements (2) and (3) exactly, no separator lines | passed |
| d036 | transform ids 1-4, caption | PGlite on the 4-row table: 4, 3, 109.82, 65.83 as shown; no other 1024x id left | passed |
| d037 | revision output line 3 | PGlite: WHERE before GROUP BY gives "aggregate functions are not allowed in WHERE"; WHERE after GROUP BY gives `syntax error at or near "WHERE"`; queries 1 and 2 re-run match the summary | passed |
| d039 | Time-series cell | daily d039.md: Examples 2 and 6 use EXTRACT, Example 3 uses date_trunc | passed |
| a128 | summary; line-43 annotation | text equals HTA05; code line 43 `validate_date_table` checks unique, no blanks, contiguous, covers sales; Mark as date table checks date type, unique, no blanks, contiguous (note's own diagram) | passed |
| a129 | Software verdict neutral | the row only shows a reversed order, not an error | passed |
| a131 | summary; takeaway 3 | DATESYTD/PREVIOUSMONTH/SAMEPERIODLASTYEAR/DATESINPERIOD return date sets; TOTALYTD evaluates an expression over DATESYTD (note's own syntax table and Short/Long form). DAX not executed | passed |

## Limitations
- `docs/dual-format/qa/tn/dl-fix-1-visual-desktop.json` and `-visual-mobile.json` did not exist when I finished (checked twice, last at the end of the run). Not blocking for content-only fixes. The three days whose reset field was `visual` (d044, d047, a129) rest on the static/PDF checks and the line counts above; the lead's DOM scan should still be read when it arrives.
- a128 and a131 DAX claims were checked against documented DAX behaviour and the notes' own tables, not executed.
- Not run (per brief): klib:index, dual:status, builds, full suite. No screenshots, no commit.
