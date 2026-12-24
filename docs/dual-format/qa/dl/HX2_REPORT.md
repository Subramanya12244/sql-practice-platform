# QA report: HX2 re-check of the lead's [minor] fixes (round DL, Daily Lessons)

Reviewer label: HX2. Date: 2026-12-24. Scope: 18 days, fix labels dl-fix-2, dl-fix-3, dl-fix-4.

**Result: all 18 fixes are right. All 18 days are set to published (reset field "passed", reviewer "HX2").** No defect found, no regression found.

## Verdicts

| Day | Original reviewer | Reset field | Fix label | Verdict |
|---|---|---|---|---|
| d084 | HTC11 | visual | dl-fix-2 | passed, published |
| d090 | HTC11 | visual | dl-fix-2 | passed, published |
| a170 | HTC11 | content | dl-fix-2 | passed, published |
| d080 | HTC10 | content | dl-fix-2 | passed, published |
| a125 | HTA04 | visual | dl-fix-2 | passed, published |
| a148 | HTA07 | visual | dl-fix-2 | passed, published |
| a150 | HTA07 | content | dl-fix-2 | passed, published |
| e124 | HTE04 | content | dl-fix-3 | passed, published |
| e125 | HTE04 | content | dl-fix-3 | passed, published |
| d071 | HTC09 | content | dl-fix-3 | passed, published |
| d072 | HTC09 | content | dl-fix-3 | passed, published |
| a136 | HTA06 | content | dl-fix-3 | passed, published |
| a141 | HTA06 | content | dl-fix-3 | passed, published |
| a143 | HTA06 | content | dl-fix-3 | passed, published |
| a152 | HTA08 | content | dl-fix-4 | passed, published |
| a154 | HTA08 | content | dl-fix-4 | passed, published |
| a158 | HTA08 | content | dl-fix-4 | passed, published |
| a160 | HTA08 | content | dl-fix-4 | passed, published |

## Checks run

### 1. Diff against the pre-fix copies
- A script split each file into the review block and the rest, and compared old and new (scratch: `scratchpad/HX2/chk2.mjs`).
- Outside the review block, only the expected fix lines differ (before my edit): one or two lines per day. a125 has 2 lines replaced by 3. a152 has 1 line added. After my edit, `status` is the only extra changed line.
- Inside the review block: removing the one `lead:` note leaves a body identical to the pre-fix block, apart from the reset field. The reviewer's original notes are intact.

### 2. New text against the reviewer's "right" text, and facts
Exact match with the reviewer's text unless noted.
- **d084**: S2 compare right title is "With deep=True". The code moved into the body md. Equal to HTC11's text. The lead's note says the DOM probe located the overflowing span.
- **d090**: `common-core` compare left tone is `result`.
- **a170**: row 4 label and cell equal HTC11's text. I re-ran pandas. `rank(method="min", ascending=False)` gives 1, 2, 2, 4, and `method="dense"` gives 1, 2, 2, 3, on 300, 120, 120, 90. The pairing is correct.
- **d080**: output header is `amount`. Re-run: `groupby("rep")["amount"].agg("sum")` returns a Series named `amount`, values 180, 120, 70.
- **a125**: walkthrough is `[3,4]`, `[5,5]`, `[6,6]`, `[7,8]`. I counted the rendered code string from 1: 1 import, 2 blank, 3 `sales`, 4 `customers`, 5 left merge, 6 inner merge, 7 `print(left...)`, 8 `print("left rows:"...)`. Each range covers the intended statement. No range overlaps and none includes the blank line 2.
- **a148**: edge `lo -> est` label is `+1.96 se`. The note's numbers agree: 0.16 plus about 1.96 se reaches 0.74. The sign now matches the `est -> hi` edge.
- **a150**: Safety stock glossary text equals HTA07's text. `z * sigma_daily * sqrt(L)` is the form for variable daily demand with constant lead time, which the text now states.
- **e124**: line 8 annotation is "5 rows, 133440: the same table as after refresh 1." Line 8 of SRC[8] is the final `SELECT`. I ran SRC[8] on PGlite (`frontend/node_modules/@electric-sql/pglite`): `rows 5, total_cents 133440`.
- **e125**: the caption and the node sub "late row's stamp" equal HTE04's text. I ran SRC[10] on PGlite: `loaded 3, watermark 2025-03-02 09:00:00`. The second round adds nothing.
- **d071**: name and caption start equal HTC09's text. The block has `highlight: { rows: [1, 2, 3] }` (b, c, d) on empty cells, so the highlight is the `df.loc["b":"d"]` slice.
- **d072**: between caption now says `>= 4` and `<= 8`. The where-clause caption has the added `price` sentence.
- **a136** (DAX, cannot run here): the compare verdict and the code caption equal HTA06's text. I checked them against `daily/days/a130.md` and documented CALCULATE semantics.
  - A Boolean column filter replaces the existing filter on that column.
  - `FILTER(table, ...)` iterates only the rows visible in the current context.
  - So in a matrix row for Software, the column condition shows Hardware revenue and `FILTER(Products, ...)` returns blank.
  - This is consistent with a130 line 25 ("Hardware Revenue still shows the revenue of Hardware") and line 45 (FILTER iterates the visible rows).
  - A card or a total, with no other filter on `Products[category]`, gives the same result for both forms.
  - Not executed in a DAX engine.
- **a141**: the margin and code caption equal HTA06's text. In the Example 5 code, 83 is typed into the f-string, and Example 3's `caveats` computes it. The Example 2 generator defines `s24`, `both`, `monthly`, `t24`, `c24` and `c25`, the names now listed.
- **a143**: title is "Check the tree with four-decimal leaves". The code uses `3.0050` and `55.8507` and prints `67132.54`.
- **a152**: annotation `{ line: 10 }` is added, and the other annotations are kept. Line 10 of the first example-4 code is the comment "measured on the second and third training year". `range(24, 36)` covers months 25 to 36 only.
- **a154**: caption parenthesis equals HTA08's text. The frame has only 3 columns (active repeat, lapsed repeat, lapsed single), so there is no "recent single" column.
- **a158**: column titles are "SQL side" and "pandas side". The row cells fit the new titles.
- **a160**: categories cell is "nothing fails: values stay text".

### 3. Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:(<18 refs>)\b"`: 154 passed, 0 failed, before and after my edits. I used one combined `-t` regex for all 18 days, not one run per day.
- `dualQaStaticTn.test.ts` and `dualQaPdfTn.test.ts`, run per label with the full id list: dl-fix-2 (7 days) 16 passed, dl-fix-3 (7 days) 16 passed, dl-fix-4 (4 days) 10 passed.
- Output JSON for all 18 days: 0 broken ids, 0 long label lines, 0 crowded diagrams. PDF: 0 missing headings or code lines, 0 out of page, 0 overlaps, 0 blank pages.
- This run rewrote the lead's `dl-fix-{2,3,4}-{static,pdf}.json` files with the same label, with clean results.

### 4. DOM scan (lead's JSON)
- **dl-fix-2** (d084, d090, a170, d080, a125, a148, a150): desktop and mobile, light and dark, 14 entries each. `bad: []` in both files. Every entry has overflow 0, no clipped, empty or overlapping SVGs, no contrast findings and no console errors.
  - d084 overflow is 0 on the mobile scan, so the 7 px overflow is fixed.
  - The mobile file is a real narrow run. The earlier `daily-common-11-visual-mobile.json` differs from its desktop file and showed the 7 px overflow for d084.
  - Both dl-fix-2 files are timestamped after the fixes.
- **dl-fix-3 and dl-fix-4: no visual DOM JSON existed when I finished** (checked three times). This is a limitation. It does not block these days because they are content-only fixes, with one exception: e125 changed the label sub on one diagram node. That is a short text change, and `visual` stays "passed" from HTE04's review. Static and PDF checks are clean for it.
  - The lead can run the scan for dl-fix-3 and dl-fix-4 for completeness.

## Edits made (hard rules)
- I edited only the `review` and `status` fields of the 18 files.
  - Reset field set to "passed".
  - Reviewer set to "HX2".
  - Status set to "published".
  - One "HX2 re-check: ..." note added after the `lead:` note. All earlier notes are kept.
- Each file's mtime was more than 5 minutes old (Dec 23) before I wrote it.
- After the edits, the diff outside the review block shows only the fix lines and the status line.

## Limitations
- a136 DAX was checked by reasoning against a130 and documented semantics, not run.
- No screenshots, no browser (rules). The d084 and a125 visual verdicts rest on the DOM JSON and the line counts.
- dl-fix-3 and dl-fix-4 DOM JSON: missing, as stated above.
- `SOURCE_ISSUES.md`: HTC11 asked the lead to add the a170 `RANK` to `dense` source issue under "## Round DL". I did not check or edit it (outside my scope).
