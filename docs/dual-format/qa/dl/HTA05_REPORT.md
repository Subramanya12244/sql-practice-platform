# QA report: daily-analyst-05 (round DL, Daily Lessons)

Reviewer label: HTA05. Date: 2026-12-23. Converter: TA05 (`qa/dl/TA05_CONVERTER.md`).

The review set had 8 analytics Daily notes (Power BI modelling and DAX) in `frontend/src/site/content/handwritten/day/`: a126 to a133.

**Result:**
- 5 notes are published: a126, a127, a130, a132, a133.
- 3 notes have changes requested. Each has [minor] defects only, and their status stays `review`:
  - a128 (content: 2 lines on what Mark as date table checks);
  - a129 (visual: one misleading `bad` verdict mark);
  - a131 (content: 2 lines that copy a printed error about `TOTALYTD`).
- There are 5 [minor] defects and 0 [major] defects.
- Both DAX corrections TA05 made against the printed lessons (a130 and a131) are **right**. They follow documented DAX semantics. They were not executed, and the notes do not present them as executed.
- There is one limitation: the lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Verdicts and notes are in each note's `review` field (reviewer `HTA05`). Each note has these lines, in order:
- a "Content:" line;
- a "Visual (text evidence only):" line;
- one line per defect;
- the limitation line.

Each defect line has the form "section / block | wrong | right".

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a126 facts, dimensions, star schema | passed | passed | published | none |
| a127 relationships, cardinality, direction | passed | passed | published | none |
| a128 date tables, marking, fiscal | changes-requested | passed | review | 2 [minor] |
| a129 DAX 1: measures vs columns | passed | changes-requested | review | 1 [minor] |
| a130 DAX 2: CALCULATE, filter context | passed | passed | published | none |
| a131 DAX 3: time intelligence | changes-requested | passed | review | 2 [minor] |
| a132 DAX 4: VAR, SUMX, RANKX, TOPN | passed | passed | published | none |
| a133 visuals and interactivity | passed | passed | published | none |

## Defects (exact replacements for the lead)

1. **a128** [minor] content, `summary`.
   - Wrong: `validated the way Mark as date table does (unique, no blanks, no gaps, covers the facts)`
   - Right: `validated with the checks Mark as date table makes (date type, unique, no blanks, contiguous) plus coverage of the fact dates`
   - Why: Power BI does not check coverage. The note's own "Mark as date table: the checks" diagram lists the four real checks.
2. **a128** [minor] content, `example-1` / python code, annotation on line 43.
   - Wrong: `The four checks Power BI makes when marking a date table.`
   - Right: `Unique, no blanks, contiguous (checked by Mark as date table) plus coverage of the sales dates.`
3. **a129** [minor] visual, `example-4` / comparison "Weighted against unweighted", row Software.
   - Wrong: `verdict: "bad"`
   - Right: `verdict: "neutral"`, or no verdict.
   - Why: both Software figures are correct; only their order is reversed. The `bad` mark tells a learner the row is wrong.
4. **a131** [minor] content, `takeaways[2]`.
   - Wrong: `` `TOTALYTD`, `PREVIOUSMONTH`, `SAMEPERIODLASTYEAR` and `DATESINPERIOD` each return a set of dates. ``
   - Right: `` `DATESYTD`, `PREVIOUSMONTH`, `SAMEPERIODLASTYEAR` and `DATESINPERIOD` each return a set of dates; `TOTALYTD` evaluates a measure over `DATESYTD`. ``
   - Why: the note copies the printed error at `daily/days/a131.md:427` without correcting it (REVIEW_ROUND_R point 7). `TOTALYTD` returns a value, as the note's own Syntax table (a131.ts:181) says.
5. **a131** [minor] content, `summary`.
   - Wrong: `TOTALYTD, PREVIOUSMONTH, SAMEPERIODLASTYEAR and DATESINPERIOD each return a set of dates`
   - Right: `DATESYTD, PREVIOUSMONTH, SAMEPERIODLASTYEAR and DATESINPERIOD each return a set of dates (TOTALYTD wraps DATESYTD)`

## The two DAX corrections

Power BI cannot run here. Both corrections were judged against the documentation, fetched as text on 2026-12-23.

- **a130, ALL(Sales): RIGHT.**
  - The printed lesson (`a130.md:426`) says `ALL(Sales)` leaves the denominator filtered when the filters sit on `Products`.
  - In DAX, `ALL(Sales)` used as a `CALCULATE` filter removes filters from the expanded `Sales` table. SQLBI, "Expanded tables in DAX": "the expanded version of Sales includes all columns of Product, Date and Customer".
  - So filters on `Products` and `Customers` are removed too, and the share becomes a share of the grand total.
  - The note says exactly that: a130.ts:116 (the ALL table) and a130.ts:338 (Common mistakes).
  - It is worded as semantics and shows no computed value for `ALL(Sales)`. Nothing untested is presented as executed.
- **a131, PREVIOUSMONTH with no date filter: RIGHT.**
  - Microsoft Learn (PREVIOUSMONTH) says it "returns a table that contains a column of all dates from the previous month, based on the first date in the <Dates> column, in the current context".
  - On a card with no date filter, the first visible date is the calendar start. The month before it is not in the calendar, so `CALCULATE` gets an empty date set and returns blank.
  - The printed lesson (`a131.md:50`) says the card compares the final month with the month before it. That contradicts the lesson's own function table (`a131.md:72`).
  - The note (a131.ts:153) states the documented behaviour: "starts from the first date (blank if nothing comes before) and YTD runs to the last", and it keeps the advice. No output is invented.
- **a132:** the `run: "none"` rewrite of the nested YoY measure with variables is new code. It is labelled as not executed. It is equivalent by DAX semantics: `CALCULATE([m])` with no row context is `[m]`.

## Checks run

- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a12[6-9]|day:a13[0-3]"`.
  - Before the review fields were written: 69 passed, 0 failed.
  - After they were written: 69 passed, 0 failed.
  - The gate includes the sourceHash check.
- **Static and PDF checks:** `TN_LABEL=daily-analyst-05 TN_IDS=day/a126,...,day/a133 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static (`qa/tn/daily-analyst-05-static.json`): 3 to 6 drawn diagrams per day, with no `broken`, `longLines` or `crowded` entries.
  - PDF (`qa/tn/daily-analyst-05-pdf.json`): 12 to 17 pages per day, with no missing headings, missing code lines, out-of-page text or blank pages.
  - The PDF check found one overlap, on a129 p4 ("can be precomputed" × "property to"). These are the edge labels of the "Three questions pick the tool" fan-out. This is the known engine defect PARKED.md #2 (SVG edge labels), so it does not fail the note. An optional shorter label would avoid it.
- **Re-runs:**
  - All 39 printed `python run` blocks were re-run with `./.venv-daily/bin/python -I`. All outputs match the printed outputs exactly. (The converter report says 40. The sources hold 39.)
  - All 8 new cpython examples were re-run: identical.
  - The 2 new PGlite examples were re-run with `node_modules/@electric-sql/pglite`. a126 gives 230 / 380 / 5 and a127 gives (Blank) 25, Spain 40, UK 100: identical.
- **Verbatim code (script):**
  - Every non-output block of each printed source appears in its note exactly.
  - Every excerpt (repeated-generator examples) is an exact suffix of its source block.
  - The hidden prefix of each excerpt equals the fully shown generator block. In one a127 excerpt the hidden prefix ends with a blank line where Example 1 has a code line; this is harmless.
- **Line references (script):** every annotation and walkthrough line ref was dumped next to its target line. All refs land on the line they describe.
- **Reading:** each printed source was read in full beside its note (prose and outputs). All `covers` headings are taught.
- **Diagram specs:**
  - Edge directions follow the real filter or data flow: dimension to fact, slicer to relationship to fact, calendar to fact, `CALCULATE` replacing a filter.
  - Numbers on provenance-real figures match the lesson outputs: a127 5/57/20141.37 and 42/24; a128 quarters; a130 4005, 56 rows / 22155 and 397.5; a131 12945; a132 14422.5; a133 bookmarks.

## Source issues to add (SOURCE_ISSUES.md "## Round DL")

- I confirm TA05's items 1 to 7.
- New, a131 `Key takeaways` (`a131.md:427`): "`TOTALYTD`, ... each return a set of dates". `TOTALYTD` returns a value. The note must correct this line (defect 4).
- New, a133 Example 1 (`a133.md:69`): the text says "five questions", but the code has six. The note correctly says six.
- Optional, a129:419 and a131:436: "`/` ... an error". In DAX, dividing by zero or blank gives infinity, not an error. a129 says "an infinity or error card", which is acceptable. a131 says "an error". Low impact, not failed.

## Systemic converter patterns

- Summaries and takeaways can carry a printed error that the body has already corrected (a128, a131). Check those two places against the body.
- Comparison `verdict` tones should mean right or wrong, not "notable" (a129).

## Limitations

- **DOM scan JSON missing.** `daily-analyst-05-visual-{desktop,mobile}.json` was not in `qa/tn/` or `qa/dl/` when this review ended. So overflow, clipped text, contrast, heading order and console errors were not checked from the DOM.
- The visual verdicts rest on the static JSON, the PDF JSON and a reading of the diagram specs. No screenshots were taken and no browser was opened.
- The `timeline` (a128, a131) and `lanes` (a129) specs could not be confirmed as rendered. The static check accepts them, and the PDF check found every heading and no out-of-page text.
- DAX was not executed (no Power BI). The two corrections were judged against Microsoft Learn and SQLBI text.
