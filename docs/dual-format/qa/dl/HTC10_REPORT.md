# QA report: HTC10, batch daily-common-10 (round DL)

Reviewer label: HTC10. Date: 2026-12-23. Converter: TC10.

The review set had 8 pandas Daily days in `frontend/src/site/content/handwritten/day/`: d075 to d082.

**Result:**
- 7 days are published: d075, d076, d077, d078, d079, d081, d082.
- 1 day has changes requested: d080. It has one [minor] content defect. Its visual review passed, and its status stays `review`.
- No [major] defects.

Each day's verdict and notes are in its `review` field. Each day has a "Content:" line, one line per defect, and a "Visual:" line. I wrote only the `review` and `status` fields.

| Day | Content | Visual | Status | Issues |
|---|---|---|---|---|
| d075 | passed | passed | published | none |
| d076 | passed | passed | published | none |
| d077 | passed | passed | published | none (the source error is corrected and labelled) |
| d078 | passed | passed | published | none |
| d079 | passed | passed | published | none |
| d080 | changes-requested [minor] | passed | review | 1 output header label (see below) |
| d081 | passed | passed | published | none |
| d082 | passed | passed | published | none |

## Defect for the lead (fix loop)
- **d080** `two-shapes` / first `transform` block (op `groupby("rep")["amount"].agg("sum")`), output | `columns: ["sum"]` | `columns: ["amount"]` [minor].
  - `agg("sum")` on a SeriesGroupBy returns a Series named `amount`. The pandas 2.3.3 run printed `Series amount {'Ana': 180, 'Ben': 120, 'Cal': 70}`.
  - The `sum` header comes from Example 1's list form, `agg(["sum", "mean", "max"])`. A label must match what the code it shows returns.

## Checks run
### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d07[5-9]|day:d08[012]"`: 66 passed. I ran it before the verdicts and again after writing the review fields. Both runs passed.
- `TN_LABEL=daily-common-10 TN_IDS=day/d075,...,day/d082 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static (`qa/tn/daily-common-10-static.json`): 0 broken references, 0 label lines over 24 characters and 0 crowded diagrams on all 8 days.
  - PDF (`qa/tn/daily-common-10-pdf.json`): 11 to 19 pages per day. No missing headings, missing code lines, out-of-page text, overlaps or blank pages.
- All 8 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source (`content/daily/days/<ref>.md`) and its note side by side, in full.
- Scratch scripts are in `/private/tmp/claude-501/s/368201077008/scratchpad/HTC10/`.
  - `check.js`: all 80 source fences are verbatim in the notes. I re-ran all 38 source `python run` blocks with `./.venv-daily/bin/python -I` (pandas 2.3.3, numpy 2.5.5). All outputs match the printed output, so the "re-run here: identical" captions are true. I also re-ran all 9 added `cpython` examples, and their outputs match exactly, stderr included.
  - `covers.js`: every `##`/`###` heading is in `covers`, and nothing is omitted.
- I checked every annotation and walkthrough line reference against the code by hand. None is off.
- Converter points for QA I checked:
  - **d077 date diagram.** "One text date, two readings" is `provenance: "real"`. It is backed by the added run: without a format, `03/04/2024` is read as 4 March; with `%d/%m/%Y` it is 3 April. The run had no warning on pandas 2.3.3. The desc names the version.
  - **d077 source error.** "January has no rows" is corrected in a "Source wording corrected" callout, which says February is the empty month. This meets REVIEW_ROUND_R point 7.
  - **d080 ranks.** I re-ran them: `[1, 2, 2, 1, 3, 1]`. They follow from Example 5 and "Ana's 20 has rank 3", and the caption says so.
  - **d080 source error.** The callout corrects "transform with a different length raises". A wrong-length list raises `ValueError`, but a shorter Series is aligned and fills `NaN`. I verified both cases.
  - **d075 survivor labels.** The labels 0, 1, 4 match a run.
  - **d075 cleaning order.** The source's "Why it matters" routine contradicts the source's own order section. The note follows the convert-first order consistently, which is correct.
  - **d081 concept map.** It has 7 nodes, labels of at most 17 characters, and `relates` edges with no direction. The DOM scan at 390 px is clean.
  - **d082 coupon column.** The `NaN`/`None` text in `coupon` is intended. It is what pandas prints.
- Additions I checked by running them:
  - `.str.get(-1)` gives the same result as `.str[-1]`.
  - Subtracting the two Timestamps gives `5 days`.
  - d081's advice "right: rarely; swap the tables and use left" is correct.

### Visual (text evidence only, no screenshots)
- The lead's DOM scan, `qa/tn/daily-common-10-visual-{desktop,mobile}.json`, was checked at 13:08 and 13:09 UTC. Its `bad` list is empty.
- All 32 page and mode combinations are clean: 390 and 1280 px, light and dark, for 8 days. Each has HTTP 200, 0 overflow, the switcher present, 0 empty, clipped or overlapping SVGs, one h1 and no heading skips, 0 contrast failures and 0 console errors.
- I read every diagram spec for edge direction against the real flow, labels against the code's output, and tones. No problems.

## Limitations
- A rendering defect that only a screenshot could confirm is out of scope, by rule.
- I did not run Playwright, `klib:index`, `dual:status`, `tsc` or the full suite.
- After the lead fixes d080, a different reviewer (HX*) must re-check it.

## Converter patterns
- None systemic. One habit to avoid: an output pane should take its column header from the code it shows, not from a related example.
