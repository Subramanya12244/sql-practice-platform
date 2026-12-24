# QA report: daily-analyst-08 (round DL, Daily Lessons)

Reviewer label: HTA08. Date: 2026-12-23. Converter: TA08 (`qa/dl/TA08_CONVERTER.md`).

The review set had 8 Daily notes in `frontend/src/site/content/handwritten/day/`: a152, a153, a154, a155, a157, a158, a159, a160. They cover forecasting, three analytics scenarios, SQL from Python, SQL or pandas, a combined workflow, and Excel to PostgreSQL.

**Result:**
- 4 notes are published: a153, a155, a157, a159.
- 4 notes have changes requested on the content side: a152, a154, a158, a160. Each has one [minor] defect. Their visual side passed. Their status stays `review`.
- There are 4 [minor] defects and 0 [major] defects.
- TA08's six source issues are right. I checked each one, by running code where code was involved.
- The lead's DOM scan (`qa/tn/daily-analyst-08-visual-{desktop,mobile}.json`, 390 and 1280 px, light and dark) is clean for all 8 days.

Verdicts and notes are in each note's `review` field (reviewer `HTA08`). Each note has these lines, in order:
- a "Content:" line;
- one line per defect (a152, a154, a158, a160 only);
- a "Visual (text evidence only):" line;
- a "DOM:" line with the lead's scan result.

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a152 Forecasting basics | changes-requested | passed | review | 1 [minor] |
| a153 Scenario 1: diagnose a revenue drop | passed | passed | published | none |
| a154 Scenario 2: customer segmentation | changes-requested | passed | review | 1 [minor] |
| a155 Scenario 3: campaign ROI | passed | passed | published | none |
| a157 SQL from Python | passed | passed | published | none |
| a158 SQL or pandas | changes-requested | passed | review | 1 [minor] |
| a159 Combined SQL and pandas workflow | passed | passed | published | none |
| a160 Excel to DataFrame to PostgreSQL 1 | changes-requested | passed | review | 1 [minor] |

## Defects (exact replacements for the lead)

1. **a152** [minor] content. Location: section `example-4`, first code block, `annotations` (`a152.ts:394-399`).
   - Wrong: code line 10 keeps the printed comment "measured on the second and third training year" with no label. The line-12 annotation ("third training year") only implies the correction.
   - Right: add the annotation `{ line: 10, note: "Source slip: this comment is wrong. range(24, 36) measures only the third training year (months 25 to 36), because each drift needs the two years before it." }`. Keep the existing annotations.
   - Why: REVIEW_ROUND_R point 7. A printed error that stays in the note must be labelled. The code itself is verbatim and must stay unchanged.
2. **a154** [minor] content. Location: section `example-3`, dataframe "early (rows) to late (columns)", `caption` (`a154.ts:348`).
   - Wrong: `(that column is empty)`
   - Right: `(the late table has no "recent single" column at all)`
   - Why: the lesson's crosstab and the dataframe have only three columns, so there is no empty column to find.
3. **a158** [minor] content. Location: section `trade-offs`, comparison "Speed is one factor; an unmeasured speed claim is a poor reason", `columns` (`a158.ts:140`).
   - Wrong: `columns: [{ title: "Leans to SQL" }, { title: "Leans to pandas" }]`
   - Right: `columns: [{ title: "SQL side" }, { title: "pandas side" }]`
   - Why: the cells list the pros and cons of each tool. Three SQL cons sit under "Leans to SQL": "a long CTE chain can be hard for some readers", "SQL differs between databases" and "easy to **multiply rows** in a join". The headers contradict the cells.
4. **a160** [minor] content. Location: section `cleaning-types`, comparison "One explicit conversion per column", row `categories`, column "Failure becomes" (`a160.ts:116`).
   - Wrong: `"n/a"`
   - Right: `"nothing fails: values stay text"`
   - Why: in this lesson, `n/a` is the sheet's own missing-value text, which becomes `NaN` in Example 3. The cell reads as if a bad category turned into the text `n/a`.

## Converter points for QA (each checked, not trusted)

- **Source issues (all 6 right):**
  1. a160 date readings. `05/02/2025` reads as 5 February or 2 May; the Common mistakes line of the source ("5 May") is wrong. The note gives the right pair.
  2. a160 header chain. I re-ran it in `.venv-daily`: `Amount (EUR)` becomes `amount_eur_`. The note's "Verified here" callout is right.
  3. a152 Example 4 comment. `range(24, 36)` with a drift that needs `i - 24` measures only the third training year. The correction is right, but it is not labelled at the comment (defect 1).
  4. a155 stop rule. The section's three-case rule and the Revision notes' "stop otherwise" disagree. The note teaches only the section's rule, which is acceptable.
  5. a155 "6.5 vs 6.6". The difference is taken before rounding. The caption says so correctly.
  6. a158 "Day 158 does not teach these tools". The note says "later days", which is right.
- **Diagrams with provenance `real`:**
  - a152: 7.19, 122.3, 113.1 to 131.5 and 11 of 12 match the output, and 122.3 ± 1.28 x 7.19 checks.
  - a155: 6.5, 17.9, 6.0 and 4.7 match the output. The "true effect 4 points" equals `0.04 * d["sent"]`.
  - a158: 997121.91 matches the output.
- **a153 hypothesis tree:** the verdicts match Examples 1 and 2. The two leaves under "fewer orders" rightly have no verdict.
- **Values computed here:**
  - a153: 556.3 = 17802 / 32 and 415.4 = 3323 / 8.
  - a159: the trace values [110, 220, 330] and [121, 242, 363] are labelled "computed here". The totals 660.0 and 726.0 match the output.
  - a159 fan-out: the join rows are correct, and the caption labels the row order as not guaranteed.
- **a155 three-cases dataframe:** the rows are reordered (pessimistic, central, optimistic). The values equal the printed lines, and the block is labelled lesson output. Acceptable.
- **a158 nested flows at 390 px:** the two flow blocks inside the `where-work-runs` compare show no overflow, clipping or overlap in the DOM scan (8 SVGs, light and dark).
- **Walkthroughs:** I checked every walkthrough range and every annotation line in all 8 notes. No range overlaps another, none starts on a blank line, and each last range covers the final statement.

## Checks run

- `TN_LABEL=daily-analyst-08 TN_IDS=day/a152,...,day/a160 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 tests passed.
  - Static: drawn diagrams per day 7, 5, 6, 4, 7, 7, 5, 6. `broken`, `longLines` and `crowded` are empty for every day.
  - PDF: 12 to 17 pages per day. No heading and no code line is missing. No out-of-page text, no overlaps and no blank pages.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a15[2-57-9]|day:a160"`: 64 passed before my edits and 64 passed after them. This includes the 8 new examples, which run in CPython or PGlite.
- Every printed `sql run` and `python run` block of the 8 sources was re-run, 36 blocks in all. I used a copy of TA08's verifier (`scratchpad/HTA08/verify.mjs`), with Northwind loaded in PGlite and `./.venv-daily/bin/python -I`. All 36 outputs are identical to the printed outputs.
- The 2 `python local` blocks were also re-run in `.venv-daily`: a157 Example 5 (SQLAlchemy) and a160 Example 4 (openpyxl). Both outputs are identical.
- DOM: I read the lead's scan JSON for all 8 routes at 390 and 1280 px, light and dark, 32 page loads in all.
  - Every page: status 200, overflow 0, switcher present, one h1, no heading skips.
  - No empty, clipped or overlapping SVG, no contrast findings and no console errors. The `bad` list is empty.

## Systemic converter patterns

- **Corrected source slips must also be labelled where the slip is shown.** a152 kept a wrong printed code comment and corrected it only by implication.
- **Summary tables need headers that match their cells.** In a158, "Leans to X" headers sit over cells that list both pros and cons.
- **Avoid "n/a" as a table filler in lessons where `n/a` is a data value.**

## Engine defects

None found in this batch.

## Limitations

- No screenshots, no browser and no Playwright, as the round rules require.
- The visual verdicts rest on the four text evidence sources only.
- The DOM JSON arrived during the review, at 19:04, and was used.
