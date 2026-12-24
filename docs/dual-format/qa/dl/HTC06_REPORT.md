# QA report: daily-common-06 (round DL, Daily Lessons)

Reviewer label: HTC06. Date: 2026-12-23. Converter: TC06 (`qa/dl/TC06_CONVERTER.md`).

The review set had 8 SQL Daily notes in `frontend/src/site/content/handwritten/day/`: d042 to d049.

**Result:**
- 5 notes are published: d042, d043, d046, d048, d049.
- 3 notes have changes requested. Each has one [minor] defect, and their status stays `review`:
  - d044 (visual: a walkthrough line range);
  - d045 (content: one table cell);
  - d047 (visual: walkthrough line ranges).
- There are 0 [major] defects.
- There is one limitation. The lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Verdicts and notes are in each note's `review` field (reviewer `HTC06`). Each note has a "Content:" line, a "Visual (text evidence only):" line, one line per defect, and the limitation line. Defect lines use "section / block | wrong | right".

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| d042 self, cross, multi-table joins | passed | passed | published | none |
| d043 subqueries | passed | passed | published | none |
| d044 INSERT, UPDATE, DELETE | passed | changes-requested | review | [minor] walkthrough range |
| d045 CREATE TABLE, constraints | changes-requested | passed | review | [minor] lost type-table tip |
| d046 CTEs | passed | passed | published | none |
| d047 set operators | passed | changes-requested | review | [minor] walkthrough ranges |
| d048 EXISTS, anti-joins | passed | passed | published | none |
| d049 window functions | passed | passed | published | none |

## Defects ([minor], for the lead to fix; a different reviewer re-checks)

1. **d044** `revision-task`, example "One possible solution", walkthrough step 3:
   - wrong: `lines: [12, 15]`. Line 15 is blank, and the counting `SELECT` on line 16 is not covered.
   - right: `lines: [12, 16]`.
2. **d045** `data-types`, comparison "The PostgreSQL types you will use most", row `` `real`, `double precision` ``, cell 2:
   - wrong: `"rounding noise: not for money"`.
   - right: ``"rounding noise: cast to `numeric` before `ROUND`; not for money"``.
   - Why: the printed type table's watch-out "Rounding noise: cast to `numeric` before `ROUND`" is otherwise lost.
3. **d047** `revision-task`, example "One possible solution", walkthrough steps 2 and 3:
   - wrong: `lines: [9, 14]` and `lines: [16, 20]`. Step 3 starts on blank line 16 and misses `ORDER BY` / `LIMIT` on lines 21 and 22. Step 2 misses `ORDER BY` on line 15.
   - right: `lines: [9, 15]` and `lines: [17, 22]`.

## Checks run

### Gates and text evidence
- `TN_LABEL=daily-common-06 TN_IDS=day/d042,...,day/d049 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts` gave 18 passed.
  - Static (`qa/tn/daily-common-06-static.json`): 0 broken ids, 0 long labels, 0 crowded diagrams.
  - PDF (`qa/tn/daily-common-06-pdf.json`): 13 to 16 pages per day. 0 missing headings, 0 missing code lines, 0 out-of-page text, 0 overlaps, 0 blank pages.
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d04[2-9]"` ran after the verdicts were written: 90 passed, 0 failed.
- All 8 `sourceHash` values match the first 12 characters of `shasum -a 1` of the printed source.

### Content
- I read each printed source (`content/daily/days/<ref>.md`) and its note side by side, in full.
- I bundled each note with esbuild and checked mechanically (scratch `HTC06/verb.mjs`):
  - every printed fence (`sql run`, `output`, `sql-syntax`, `text`) appears verbatim as a note code string: 108 of 108;
  - every `##` / `###` heading is in a section's `covers` (0 uncovered, 0 omitted).
- I re-ran all 16 note `pglite` examples in a fresh PGlite 0.5.10 (PostgreSQL 18), each with its own setup. All 16 match the stored output exactly (scratch `HTC06/ex.mjs`).
- I checked every prose number, every `run: "none"` revision-solution summary, and every error text on `public/data/northwind.sql`. Each query ran in its own `BEGIN` / `ROLLBACK` (scratch `HTC06/nw.mjs`, `c1.sql`, `c2.sql`). All of them reproduce. The main ones:
  - **d042:** 179 / 88 / 44 city pairs; the chain returns 99 of 100 orders (10347 has a NULL employee); LEFT then inner gives 250 rows and 89 customers; the revision gives 9 / 15 / 6 rows.
  - **d043:** average 28.866; 25 of 77; 22; 27; category averages 37.98 and 23.06; average freight 98.52; revision q1 to q3.
  - **d044:** shipper phones; old prices; the 4 lines of 10279; category id 9; the preview orders; 249 lines left.
  - **d045:** `varchar(10)` keys; the cast error; the error for a foreign key to a non-unique column; revision rows and both failure messages.
  - **d046:** the `relation "a" does not exist` error; 75 products, average 67.73, 38 above.
  - **d047:** 12 / 9 / 4 countries; both UNION errors; 95 cities; the 9 countries; Alejandra Camino.
  - **d048:** BONAP's orders 10256 and 10304; 28 matches; 7 employees; products 9 and 17; Buchanan.
  - **d049:** 12 products and 455.75 in category 1; 20.68 in category 8; the window-in-WHERE error; all 11 revision rows.
- TC06's two source issues are handled correctly and labelled:
  - d043: the derived-table alias is optional since PostgreSQL 16;
  - d042: the Example 5 chain drops order 10347.

### TC06 points for QA (checked, not trusted)
- **d043 transform:** the 5 inner rows are real per-customer counts, and `t` has 89 rows.
  - The rows are not the first five of `t`. The block name says "5 of its 89 rows", which is accurate.
  - The caption cites day 45 Example 5. That is a forward reference for a day-43 learner, but the provenance is correct. Not a defect.
- **d048 semi-vs-join:** both dataframes are labelled "Sketch of the shape". Only 33 / 32 and BONAP are real data, and both were verified. Honest.
- **d044 shippers dataframe:** rows 1 to 3 match Northwind, and rows 4 and 5 match Example 3. `highlight.rows [3, 4]` is 0-based, which is consistent with the other days.
- **d045 mindmap:** the branches follow the lesson's checkpoint list. The children are a fair summary.
- **d049 margin:** "LIMIT runs after windows, 12 products, sum 455.75" is verified.

### Visual (text evidence only)
- I read every diagram spec for:
  - edge direction against the real flow;
  - labels against the verified values;
  - tones.
  The largest diagram has 9 nodes (the d042 hierarchy).
- I checked every annotation line and walkthrough range mechanically (scratch `HTC06/wt.mjs`). This found the d044 and d047 ranges above. Every other range and annotation points at the right line.
- d046 Example 6 and d047 Example 2 repeat their printed output as a highlighted dataframe. This is redundant but correct, so it is not a defect.

## Limitations
- **DOM scan JSON missing.** `daily-common-06-visual-{desktop,mobile}.json` was not in `qa/tn/` or `qa/dl/` when this review ended. So overflow, clipped text, contrast, heading order and console errors were not checked from DOM evidence. The 5 published days passed visual review on the static, PDF and spec evidence only. If the lead's scan later shows a content-caused defect, re-open that day.
- No screenshots, no browser and no image files were used (round rule).
- I did not run `klib:index`, `dual:status`, builds or the full suite.

## Systemic converter pattern
- Walkthrough ranges on multi-query solution blocks drift past the blank separator lines (d044, d047). Check each range against the code's line numbers.

## Engine defects
- None observed from text evidence.
