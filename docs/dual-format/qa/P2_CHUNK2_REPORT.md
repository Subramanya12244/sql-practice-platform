# QA report: P2b, chunk 2 (first reviews of parked conversions)

Reviewer label: HP2b. Date: 2026-12-17.

The review set had 16 Daily analyst notes in `frontend/src/site/content/handwritten/day/`: a091 to a099 and a101 to a107. There is no a100.

**Result:**
- 9 notes are published: a093, a094, a096, a098, a099, a103, a104, a106, a107.
- 7 notes have changes requested: a091, a092, a095, a097, a101, a102, a105. All their defects are content defects, and all are [minor]. Their visual review passed.
- No note was left parked. Every note passed its gate before review, and none was visibly unfinished.

Verdicts and notes are in each note's `review` field. Each note has a "Content:" summary line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a(09[1-9]|10[1-7])"` ran before review and again after all verdicts were written. Both runs: 110 passed, 0 failed.
- All 16 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source (`content/daily/days/<id>.md`) and its note side by side, in full.
- I dumped every annotation and walkthrough line reference next to the code line it points at, for all 16 notes (scratch helper `lineref.ts`). This found the off-by-one references in a091, a095 and a102.
- I re-ran the doubtful values with `.venv-daily/bin/python -I`. All of them matched:
  - a101: correlations 0.926 / 0.899 and -0.35 / 0.18, p 0.0081, confounder r 0.44.
  - a102: coefficients [194.91, -3.79], R² 0.873, the confidence intervals, and the fits [100.86, -2.67] and [103.44, -3.94, 2.46].
  - a105: the revision test case 300/4,000 vs 360/4,000 gives p 0.0148 and CI 0.0029 to 0.0271. The pooled test and the unpooled interval therefore agree there, as the margin caveat says.
  - a106: with the lesson's `make_orders`, channel `paid` after strip and lower-casing is 184. The 3 total mismatches are the same 3 rows as the `quantity <= 0` rows.
  - a107: the first four order totals are 184.25, 124.42, 695.7 and 47.19. 79 totals lie above 270.34, and the largest total inside the fence is 265.64.
- Converter flags I verified:
  - **a105.** The margin caveat on the CI vs the p-value is present and correct. The peeking grid is labelled "Illustrative, not data", and its counts are right: 1 false positive for the fixed-sample analyst and 3 for the peeking analyst. Provenance is "real" on the CI timeline and on the decision flow.
  - **a106 and a107.** The later examples are verbatim excerpts after the generator, listed in `omittedCode`: a106 blocks 6, 8 and 10; a107 blocks 5, 7, 9, 11 and 13. Each excerpt's caption says it follows the Example 1 or 2 generator.
  - **a107.** Provenance is "real" on the boxplot timeline.
  - **Re-run values.** Every value added by re-running the generator is stated in its caption: a106's 184 and a107's 47.19.

### Visual
- I built one preview for the whole chunk (`dist-site-p2b`, `VITE_DF_DUAL_PREVIEW=1`) and served it on port 4492.
- I ran `e2e/dual-qa-p2b.spec.ts` (Playwright) on the desktop project (1280 px) and the mobile project (390 px), in light and dark.
  - Desktop was flaky. The first attempt failed on a trace-file ENOENT and then a 90 s timeout, which is a harness artifact. The retry passed.
  - Mobile passed on the first attempt.
  - Across the 64 page loads (16 notes × 2 widths × 2 themes): HTTP 200, 0 console errors, 0 horizontal overflow, the format switcher mounted once, every figure drawn, 0 clipped SVG text, 0 contrast failures, one h1 and no heading skips.
- I reviewed the screenshots in `qa/screens/P2b/`: every drawn figure at 1280 px light and 390 px dark, and the first figure at 1280 px dark. I read contact sheets for a092, a093, a094, a095, a098, a102, a105 and a107, which covers the long labels and the dense flows.
- I ran `src/test/dualQaPdfP2b.test.ts`: 16 of 16 passed. Every section heading is present, with no text outside the page and no blank pages.
  - The one overlap flagged (a103, page 12) is a missing-glyph box. I rendered the page to check. See "Engine defects" below.
  - I also sampled a106 page 15 (an excerpt with its caption) and a107 page 7 (the boxplot timeline). Both are clean.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| a091 | changes-requested | passed | review | 17 | 1 minor |
| a092 | changes-requested | passed | review | 16 | 2 minor |
| a093 | passed | passed | published | 15 | none |
| a094 | passed | passed | published | 14 | none |
| a095 | changes-requested | passed | review | 15 | 2 minor |
| a096 | passed | passed | published | 17 | none |
| a097 | changes-requested | passed | review | 13 | 1 minor |
| a098 | passed | passed | published | 18 | none |
| a099 | passed | passed | published | 16 | none |
| a101 | changes-requested | passed | review | 16 | 1 minor |
| a102 | changes-requested | passed | review | 16 | 1 minor |
| a103 | passed | passed | published | 15 | none |
| a104 | passed | passed | published | 17 | none |
| a105 | changes-requested | passed | review | 20 | 1 minor |
| a106 | passed | passed | published | 21 | none |
| a107 | passed | passed | published | 20 | none |

### Defects, with the exact fix

All defects are [minor]: each is a local fix inside one block and needs no new content.

- **a091, example-5, openpyxl code annotation.** `line: 23` ("`data_only=True` reads cached values") points at `print(list(back["Sales"].tables.keys()))`. Change it to `line: 24`, the `load_workbook(path, data_only=True)` line.
- **a092, example-1, Excel formula block (and the OR row of the and-or-nested comparison).** The formulas use C2 for Region and B2 for Qty. In the lesson's table, column B is Region and column C is Qty. Correct formulas:
  - `=IF(AND(D2>=100, B2="North"), "Bonus", "None")`
  - `=IF(OR(B2="East", C2=1), "Review", "OK")`
- **a092, and-or-nested compare "Excel does not read these" and the first daily-review Wrong/Right compare.** These say Excel rejects `100<=B2<=200`. Only `B2>=100 AND C2=...` is rejected. Excel accepts `100<=B2<=200` and evaluates it as `(100<=B2)<=200`. A logical ranks above every number, so the formula silently returns FALSE. Say "rejected" for the first form and "accepted but always FALSE" for the second.
- **a095, example-3, pandas code annotations.** The annotations at lines 7, 8, 10 and 11 should be at lines 8, 9, 11 and 12. Line 7 is the closing `})`.
- **a095, example-1, caption of the dataframe "Sales: Region = North and Product = Pen".** "Qty ≥ 3 picks rows 1, 4, 5" counts rows from 1, but the dataframe shows a 0-based index. Correct text: "Qty ≥ 3 picks rows 0, 3, 4 (Qty 3, 5, 4): 30 + 100 + 40 = 170".
- **a097, example-5, annotation line 3 ("Nothing selected → 0") and the comparison row "nothing selected".** An Excel slicer cannot have zero items selected: clearing it shows every row, so SUBTOTAL gives 570. The 0 case is a filter that leaves no visible rows. Relabel the row "filter leaves no rows" and the annotation "No visible rows → 0 instead of #DIV/0!".
- **a101, example-1, annotation line 8.** The note says "`x` in hundreds instead of thousands". x / 100 is spend in units of 100 thousand. Correct text: "x divided by 100 (spend in units of 100 thousand): covariance 100 times smaller".
- **a102, example-6, annotation "A straight line fitted to a parabola."** It is on line 5 (`y = x ** 2`). Move it to line 6, `model = sm.OLS(y, sm.add_constant(x)).fit()`.
- **a105, peeking, comparison "Stopping rules", row "When to read".** `verdict: "bad"` puts a bad-row mark on the row whose first cell is the recommended practice. Drop the verdict on that row; the Do/Trap columns already carry the contrast.

### Info only (no reader impact, so not failed)

Timeline diagrams neither draw nor describe their edges (`drawTimeline` and `specDescription` in `lib/vnotes/diagrams`). Two edge labels are wrong but invisible. Tidy them if the files are edited again:
- **a094, approximate-match timeline.** The edge b70 → v is labelled "falls back to 70", which points against the arrow.
- **a107, boxplot timeline.** The edge q3 → hf is labelled "whisker", but the upper whisker ends at 265.64 (re-run), not at the fence.

## Printed-source errors

The notes either fix these or copy them (marked).
- **a092, Example 1.** The formulas use the wrong column letters (C2 used as Region, B2 as Qty). Copied by the note.
- **a092, Understand and Common mistakes.** The lesson claims Excel rejects `100<=B2<=200`. Excel accepts it and always returns FALSE. Copied by the note.
- **a094, Example 3.** The table header reads ID | Name, but the prose, the formula and the pandas frame all put Name first. Fixed by the note.
- **a095, Example 5.** `FILTER` over `Sales[[Region]:[Amount]]` includes Product, but the pandas replica prints only Region, Qty and Amount. This is an observation only.
- **a097, Example 5.** "slicer selected nothing" cannot happen. Copied by the note.
- **a101, Example 1.** "rescaled to hundreds" should be units of 100 thousand. Copied by the note.
- **a101.** Stray comma in "A designed experiment, is".
- **a104, Example 6.** The lesson says "one expected count is below 5", but the expected array `[[6, 4], [6, 4]]` has two. Fixed by the note ("some below 5").
- **a105, Revision task.** "the interval excludes 0 exactly when p is below 0.05" is not exact, because the test uses the pooled SE and the interval uses the unpooled one. The note's margin caveat handles this.

## Systemic converter patterns

- **Off-by-one line references.** These appeared in plain code annotations (a091, a095, a102), not in `example` walkthroughs. Every walkthrough in the chunk was correct. In each case the annotation sits one line before the line it describes.
- **Edge labels that split one property across a chain of steps.** None found in this chunk.
- **Labels on timeline edges.** These are dead data (see "Info only" above).
- **Row `verdict` on comparisons.** On rows that contain both a good and a bad cell, the row-level mark reads as judging the whole row (a105).

## Engine defects (do not fail notes)

- **New: raw markdown in SVG text.** `table` blocks drawn as SVG and diagram node `sub` text show literal backticks and `**`. Examples: the a095 criteria table, and the function tables in every syntax section.
- **New: monospace ligatures in SVG tables.** The SVG table font draws `>=` and `<>` as ligatures (≥, ◇). In Excel notes a learner could copy the glyph instead of the operator. Seen in the a095 criteria table.
- **New: missing PDF glyph.** The PDF font has no glyph for "≪". a103 page 12 prints "d = 0.047 (□ 0.2)", which is the overlap the PDF check flagged. The web view is fine. A content workaround is "far below 0.2".
- **B2s 7, mid-token wraps.** Seen in a093 tables at 390 px ("DF-2024-013 / 7", "UPPER/LOWER/PROPE / R(t)"), in the a093 SUBSTITUTE node label ("CHAR(16 / 0)") at 1280 and 390 px, and in the a105 peeking-grid cells at 390 px.
- **B2s 2, edge labels on edges.** The a105 numerator/denominator labels at 390 px.
- **Wide figures at 390 px.** These scroll inside the figure; there is no page overflow. Examples: the a093 12-column position grid and the a105 peeking-grid title.
- **Screenshot artifact, not a renderer defect.** The sticky site header covers the top of figures taller than the viewport (a105 diagram 2, a107 diagram 2, a098 diagram 7).

## Files written

- `review` and `status` lines of the 16 notes: `frontend/src/site/content/handwritten/day/a091.ts` … `a099.ts`, `a101.ts` … `a107.ts`. No other line was changed.
- `frontend/e2e/dual-qa-p2b.spec.ts`: the Playwright visual scan for this chunk, on port 4492 with `dist-site-p2b`.
- `frontend/src/test/dualQaPdfP2b.test.ts`: the handwritten-PDF check for this chunk.
- `docs/dual-format/qa/p2b-visual-desktop.json`, `docs/dual-format/qa/p2b-visual-mobile.json` and `docs/dual-format/qa/p2b-pdf.json`.
- `docs/dual-format/qa/screens/P2b/`: the screenshots.
- `docs/dual-format/qa/P2_CHUNK2_REPORT.md`: this report.
- `frontend/dist-site-p2b/`: the preview build. It is a build output; delete it when no longer needed.

Publishing 9 notes changes the published set. Agent D should expect `dual.json` drift until `npm run klib:index` is run. I did not run the full suite, `klib:index` or `dual:status`.

## Re-check of X5's fixes (2026-12-17)

X5 applied the [minor] fixes to a091, a092, a095, a097, a101, a102 and a105. I checked only the changed blocks. I re-dumped the line references of the changed annotations against their code lines, and re-ran the gate on the 7 notes: 50 passed.

- **Published (content passed, visual passed, reviewer HP2b):** a091, a095, a097, a101, a102, a105. Each fix matches the requested text and points at the right line.
- **Changes requested: a092 [minor].** The X5 fixes themselves are correct: the "Corrected formulas" callout, the margin note, the OR row, the "Rejected, or silently wrong" compare and the daily-review wording. One inconsistency remains:
  - and-or-nested / comparison, AND row | `=IF(AND(B2>=100, C2="North"), "Bonus", "None")` treats B2 as the amount and C2 as the region, but the OR row in the same table now uses the lesson table (B Region, C Qty) | `=IF(AND(D2>=100, B2="North"), "Bonus", "None")`.
  - My first request caused this: I asked for the OR row swap without also asking for the AND row. Before X5's fix, both rows used the same generic mapping (B a number, C a label).
  - The compare and daily-review examples `AND(B2>=100, C2="North")` can stay. Each block is self-contained and follows the lesson's generic wording in Understand and Common mistakes.
- **Visual:** I did not rebuild `dist-site-p2b`. The only layout changes are in a092 (the new callout and the compare retitle), and a092 is not passing yet, so its visual re-check is deferred to the next fix. The other six fixes change text inside existing blocks only.

The chunk now has 15 of 16 notes published. Agent D should expect `dual.json` drift until `npm run klib:index` is run.
