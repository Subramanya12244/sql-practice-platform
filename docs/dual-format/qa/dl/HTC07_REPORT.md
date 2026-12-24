# QA report: daily-common-07 (round DL, Daily Lessons)

Reviewer label: HTC07. Date: 2026-12-24. Converter: TC07 (`qa/dl/TC07_CONVERTER.md`).

The review set had 8 SQL Daily notes in `frontend/src/site/content/handwritten/day/`: d050 to d057.

**Result:**
- 7 notes are published: d050, d051, d052, d054, d055, d056 and d057.
- 1 note has changes requested: d053. It has one [minor] content defect (one table cell), and its status stays `review`.
- There are 0 [major] defects.
- There is one limitation. The lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Verdicts and notes are in each note's `review` field (reviewer `HTC07`). Each note has a "Content:" line and a "Visual (text evidence only):" line. d053 also has a defect line in the form "section / block | wrong | right". Every note has a limitation line.

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| d050 ranking, top N per group | passed | passed | published | none |
| d051 LAG and LEAD | passed | passed | published | none |
| d052 running totals, frames | passed | passed | published | none |
| d053 NTILE, FIRST_VALUE, percentiles | changes-requested | passed | review | [minor] one comparison cell |
| d054 recursive CTEs | passed | passed | published | none |
| d055 deduplication, gaps and islands | passed | passed | published | none |
| d056 cohorts, retention, funnels | passed | passed | published | none |
| d057 indexes | passed | passed | published | none |

## Defects ([minor], for the lead to fix; a different reviewer re-checks)

1. **d053** `combining-misconception-why`, comparison "Two ways to read a distribution", row "says", cell 2:
   - wrong: `"\"the 75th percentile value is 33.2\""`.
   - right: `"\"the 75th percentile value is 33.25\""`.
   - Why: I ran `percentile_cont(0.75) WITHIN GROUP (ORDER BY unit_price)` and `percentile_disc(0.75)` in PGlite on the course Northwind. Both return `33.25`, which is also the top price of Example 1's quartile 3. The lesson prints "33.2" (`daily/days/d053.md:38`), and the sheet copied it without a correction or a label.

## Source issues (for `SOURCE_ISSUES.md`, "## Round DL")
- **New:** `d053.md:38` says "the 75th percentile value is 33.2". The real value on the course Northwind is 33.25.
- **TC07's six issues all re-checked and confirmed:**
  1. d050 alias: a `FROM` subquery without an alias runs on PG 18.6.
  2. d050 revision: every supplier has 2 or 3 products. Query 1 returns 77 rows (29 suppliers), and the `RANK` check returns 0 rows.
  3. d051: the lesson says "five" monthly numbers, but Example 5 prints six.
  4. d054: the real error says `column 4`, not "column 3".
  5. d057: on PG 18 there is an `Index Scan` on `(customer_id, order_date)` for `order_date` alone.
  6. d053: the real message is `function percentile_cont(numeric) does not exist`.

  The sheets handle all six correctly.

## Checks run
- **Static and PDF checks:** `TN_LABEL=daily-common-07 TN_IDS=day/d050,...,day/d057 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. Result: 18 passed.
  - `qa/tn/daily-common-07-static.json`: 0 broken references, 0 long label lines and 0 crowded diagrams on all 8 notes.
  - `qa/tn/daily-common-07-pdf.json`: the PDFs have 11 to 15 pages. On all 8 notes there are 0 missing headings, 0 missing code lines, 0 out-of-page text, 0 overlaps and 0 blank pages.
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d05[0-7]"`. Result: 94 passed, before and after the review fields were written. The gate re-runs every `pglite` example of the 8 notes.
- **Content review:**
  - Each printed source was read side by side with its note, in full.
  - A script, `scratchpad/HTC07/dump.mjs`, loads each note through jiti. It found every printed fence verbatim in the note. The two exceptions are output blocks that the notes render as dataframes with identical values: d054 Example 5 and d055 Example 2.
  - Every `##`/`###` heading is in a section's `covers`.
- **Re-runs:** `scratchpad/HTC07/q.mjs` runs SQL in a fresh PGlite 0.5.10 (PostgreSQL 18.6) loaded with `public/data/northwind.sql`.
  - All 8 revision solutions (`run: "none"`): the pasted or summarised outputs match.
  - Every quoted error message matches the real PGlite text exactly:
    - `window functions are not allowed in WHERE`;
    - `frame starting from current row cannot have preceding rows`;
    - both percentile errors;
    - the recursive type error (`column 4`);
    - `relation "org" does not exist`;
    - `operator does not exist: date - bigint`;
    - `division by zero`.
  - Data claims checked:
    - 12 order months, 100 orders and ids 10248 to 10347;
    - the raw category 2 median, 21.200000000000003;
    - `percentile_disc` returns `numeric`;
    - `COUNT(*)` gives 1 for an empty month;
    - `ship_via = 2` returns 33 rows, and `orders` has 3 pages;
    - FISSA and PARIS are the only customers without orders;
    - the d057 Example 6 query with only the single-column index plans `Sort` + `Index Scan`.
- **Visual review from text evidence:**
  - A script checked walkthrough ranges and annotation lines on all 8 notes, and I checked them again by hand. No range overlaps another, none starts or ends on a blank line, and every range set covers the last statement.
  - Diagram edge directions and labels are correct:
    - d051: `LAG` edges point from the current row to the row it reads;
    - d054: rounds loop, org tree from manager to report, cycle edge refused;
    - d057: selectivity order runs from more to less selective.
  - Tones, and the headers of tables, dataframes and transforms, were checked against the queries and outputs. Values computed by hand: the d050 ranks, the d052 frames and averages, the d055 island labels and the d056 grids and funnels.
  - No compare side title is a long code token.
- **Not run (as instructed):** `klib:index`, `dual:status`, builds, Playwright and the full suite. No screenshots or image files were made.

## TC07 points for QA, checked
- **Walkthrough ranges:** correct on all 8 notes, including d050 to d053 after the reset.
- **d050 and d052 table headers:** they match the query aliases. The d050 transform uses `row_num`, `rnk` and `dense_rnk`. The d052 sales table and readings transform match their examples.
- **Revision solutions:** each is `run: "none"`, and its outputNote says the output comes from a PGlite run on Northwind. I re-ran all 8, and the outputs are true.
- **d051 diagram:** the dashed edges run from the current row to the row that `LAG` reads.
- **d053 `LAST_VALUE` diagram:** the group frames are well-formed in the spec. Whether they render is unverified (see Limitations).
- **d054 org tree:** 9 nodes, direction down, edges from manager to report. Its readability at 390 px is unverified (see Limitations).
- **d056 long-to-grid transform:** the caption says it takes printed values from Examples 3 and 4.
- **d057 diagrams:** the B-tree diagram is conceptual. The "One INSERT, every index" diagram shows 3 of 10 indexes.

## Limitations
- The DOM scan JSON (`qa/tn/daily-common-07-visual-desktop.json` and `-mobile.json`) was missing at the start of the review and again at the end. It was also not in `qa/dl/`. So these are unverified for all 8 notes:
  - overflow, clipping, contrast and console errors at 390 and 1280 px;
  - whether the d053 group frames render;
  - whether the d054 9-node tree (5 siblings on one row) is readable at 390 px.

  Following the round rules, this is recorded as a limitation and does not fail any note. No screenshot QA was triggered.

## Systemic notes for converters
- **Copied numbers:** check every number you copy from the prose, not only the printed outputs. d053's "33.2" came from the lesson text, not from an output block.
