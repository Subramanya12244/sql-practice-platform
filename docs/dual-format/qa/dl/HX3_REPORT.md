# HX3 re-check, round DL, fix label dl-fix-5

Scope: the lead's [minor] fixes on e145, e146, e151, e153 (reviewer HTE07) and d053 (reviewer HTC07). Result: all 5 fixes are right. Each day is set to content `passed`, visual `passed`, reviewer `HX3`, status `published`. Only the `review` and `status` fields of the 5 files were edited. All 5 files were older than 5 minutes when I wrote them (last mtime 09:00:06, first write after 09:15).

## Per day

| day | fix | verified | verdict |
|---|---|---|---|
| e145 | SRC1 annotation line 7 to 8; example-2 dataframe name `P003 sales per surrogate key` | diff vs pre-fix copy: only these 2 lines plus the review block. Rendered SRC1 counted from 1: line 7 `JOIN dim_product`, line 8 `JOIN dim_category` (second join). Text equals HTE07 "right". | passed |
| e146 | the-types Cost row, Type 1 cell: `history is lost: a past report cannot be reproduced` | diff: only that cell plus the review block. Equals HTE07 "right". | passed |
| e151 | four-layers diagram: edge `w -> chk` label `then verify`, node `chk` sub `else rows lost/doubled`; example-2 caption `sums to about 100 (rounding)` | diff: only these 3 lines plus the review block. Edge into the check node no longer carries a failure label. Sub is 22 chars (longest sub in the diagram is 24). PGlite re-run of Example 2 from e151.md: month 1 shares sum 100.0, month 2 sum 100.1 (39.5+34.6+19.8+6.2). | passed (content and visual) |
| e153 | Example 3 output caption; Example 2 transform op `per region: uniq -c (rows), awk sum (sum)` | diff: only these 2 lines plus the review block. Both equal HTE07 "right". Example 3 (SRC[6]) run in my scratch dir with /bin/bash 3.2.57: as a script file the last line prints 1, from stdin 1, with `bash -c` 127, zsh 1, dash (subshell line only, dash has no pipefail) 2. This matches the caption. | passed |
| d053 | comparison cell `33.2` to `33.25` | diff: only that cell plus the review block. PGlite on public/data/northwind.sql, products.unit_price: `percentile_cont(0.75)` = 33.25 and `percentile_disc(0.75)` = 33.25. | passed |

Note: the printed source d053.md line 38 still says 33.2. The lesson now differs from the print on purpose (HTC07 flagged it as a source slip for SOURCE_ISSUES, round DL).

## Gates

- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:<ref>"`, run before and after my review-field edit: e145 8 passed, e146 10, e151 12, e153 10, d053 11. No failures.
- `TN_LABEL=dl-fix-5 TN_IDS=day/e145,day/e146,day/e151,day/e153,day/d053`, both test files together: 12 passed. Static JSON: broken [], longLines [], crowded [] for all 5 (e151 drew 4 diagrams). PDF JSON: no missing, codeMissing, outOfPage, overlaps or blank for all 5 (pages: e145 18, e146 19, e151 17, e153 18, d053 12).
- DOM JSON `docs/dual-format/qa/tn/dl-fix-5-visual-desktop.json` and `-mobile.json` appeared about 15 min into the run (checked 03:49Z and 03:51Z). Both have `bad: []`. Light and dark entries for all 5 days: overflow 0, no empty, clipped or overlapping svg text, no contrast issues, no console errors. e151 has 5 svgs, so the changed diagram node renders without clipping at 1280 and 390 px. No limitation remains.

## Not done, by rule

No screenshots, no browser, no commit, no build, no klib:index, no dual:status, no full suite. Scratch files are in /private/tmp/claude-501/s/368201077008/scratchpad/HX3/.
