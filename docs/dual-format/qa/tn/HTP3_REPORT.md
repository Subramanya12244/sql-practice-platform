# QA report: HTP3, batch sql-lesson-pattern-03 (round PR, SQL Patterns)

Reviewer label: HTP3. Author: TP3. Date: 2026-12-20. No commit, push, deploy, screenshot, browser, Playwright, preview build, `klib:index`, `dual:status` or full suite.

The review set had 12 pattern sheets in `frontend/src/site/content/handwritten/pattern/`: missing-records, month-over-month-growth, moving-average, nth-highest, pivot-report, remove-duplicates, running-total, second-highest, self-referencing, top-n-per-group, unmatched-records, year-over-year-growth.

**Result:**
- 10 are published: missing-records, month-over-month-growth, moving-average, nth-highest, pivot-report, remove-duplicates, running-total, second-highest, top-n-per-group, unmatched-records.
- 2 have changes requested: self-referencing and year-over-year-growth. Each has one content defect, tagged [minor]. Their visual review passed, and they stay `review`.
- No [major] defects.

Verdicts are in each file's `review` field. Each file has a "Content:" line, a "Visual:" line and a "Checks (HTP3)" line. Defect lines use the form "section / block | wrong | right".

## Verdicts

| Pattern | Content | Visual | Status | Notes |
|---|---|---|---|---|
| missing-records | passed | passed | published | LIMIT 10 zero months (36 generated, 12 with orders); 9/17 and 17/9 flagged as unordered |
| month-over-month-growth | passed | passed | published | gaps between order months 3,3,3,4,3,3,3,4,3,3,3; self-join NULL for all 12 rows |
| moving-average | passed | passed | published | full windows span 7 or 8 months; the RANGE frame holds 1 row for every month |
| nth-highest | passed | passed | published | rank 3 = employee 2, 16311.83, no ties; OFFSET 2 and correlated count = 97.00 |
| pivot-report | passed | passed | published | 3-way tie at 13 flagged; jsonb duplicate-key claim (60) true |
| remove-duplicates | passed | passed | published | ctid rn 1,1,1,2,2; 2 rows deleted, 3 left; deterministic survivor shown 3 ways |
| running-total | passed | passed | published | 138319.80 = total revenue; 10339 is dated 1997-08-08 |
| second-highest | passed | passed | published | 123.79 Thüringer Rostbratwurst in all 3 forms; 0 NULL prices |
| self-referencing | changes-requested [minor] | passed | review | pairs caption lists only 2 of the 4 tied `employee_a` groups |
| top-n-per-group | passed | passed | published | ROW_NUMBER, DENSE_RANK and LATERAL sets identical; no tie in positions 1-4 |
| unmatched-records | passed | passed | published | 10347 has no employee, Buchanan has 0 orders, FISSA and PARIS have no orders; 91 customers, 89 with orders |
| year-over-year-growth | changes-requested [minor] | passed | review | same-month table skips 2 rows without a "…" row |

## Defects ([minor]; the lead applies them, then a fresh HX agent re-checks)
1. **self-referencing.ts:236**, alternatives / pairs table caption.
   - Wrong: "Rows with the same manager and \`employee_a\` (Janet x3, Nancy x4) have no fixed order among themselves."
   - Right: "Rows with the same manager and \`employee_a\` (Janet x3, Margaret x2, Nancy x4, Michael x2) have no fixed order among themselves."
   - Why: the re-run pair counts per `employee_a` are Janet 3, Margaret 2, Nancy 4, Steven 1, Michael 2 and Robert 1. The 4th row shown, (Margaret, Laura), is itself one of a tied pair.
2. **year-over-year-growth.ts:193**, alternatives / same-month-last-year table.
   - Wrong: the rows are 1996-01, 1996-04, 1997-02, "…", 1998-12. The months 1996-07 and 1996-10 are skipped with no "…" row, so the first three rows read as consecutive output.
   - Right: `rows: [["1996-01-01", "1283.18", null], ["1996-04-01", "844.94", null], ["1996-07-01", "817.71", null], ["…", "…", "…"], ["1998-12-01", "838.07", null]]`.
   - Also change the caption at line 196 to start: `${NW} First 3 and last of 12 rows. All 12 ...`.
   - The values were re-run in PGlite.

## Checks run
- **Gate:**
  - Command: `npx vitest run src/test/handwrittenNotes.test.ts -t "pattern:(missing-records|…|year-over-year-growth)"`. The test names have the form `handwritten pattern:<ref>`.
  - Before the verdicts: 160 passed. After the verdicts were written: 160 passed. The "published only after independent QA" check passes for the 10 published sheets.
- **Static and PDF checks:**
  - Command: `TN_LABEL=sql-lesson-pattern-03 TN_IDS=pattern/<12> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. Result: 26/26 passed.
  - Static: 0 broken references, 0 long labels and 0 crowded diagrams in all 12 sheets.
  - PDF (`qa/tn/sql-lesson-pattern-03-pdf.json`): 6 to 11 pages per sheet. There are 0 missing headings, 0 missing code lines, and no out-of-page text, overlaps or blank pages.
- **DOM scan (the lead's JSON, read only):** 24 entries per file, light and dark, at 390 and 1280 px.
  - Every page returned status 200, with 0 overflow and one switcher.
  - No empty, clipped or overlapping SVGs, one h1 per page, no skipped heading levels, no contrast issues and no console errors. `bad: []`.
- **Northwind re-runs (TP3 point 1):**
  - I wrote my own harness (scratch `nw.mjs`, `claims.mjs`). It loads the WHOLE `public/data/northwind.sql`, including the UPDATEs at lines 719-722, into PGlite 0.5.x.
  - It re-ran every printed SQL block and every table captioned "Northwind", each inside BEGIN … ROLLBACK, and compared tables shortened with "…" by their first and last rows.
  - Results: 14 tables exact and 15 shortened tables match.
  - 1 table holds the same rows in another order: the unmatched-records anti-join, which is flagged as unordered.
  - The nth-highest two-query table was checked one query at a time, and the remove-duplicates `ctid` transform was checked separately.
  - The only mismatch is the year-over-year defect above.
  - The SQL fragments in the compare columns (`ON …`, `WHERE …`) are not runnable by design.
- **The 12-of-36-months finding:** confirmed.
  - Orders fall in 12 distinct months, 4 per year: 01,04,07,10 / 02,05,08,11 / 03,06,09,12.
  - LAG reaches 3 or 4 months back.
  - Every full "3-month" ROWS window spans 7 or 8 calendar months.
  - The RANGE '2 months' frame holds 1 row for every month.
  - The month-over-month self-join and the year-over-year same-month join are NULL for all 12 rows.
  - The yearly LAG is valid, because every year has orders.
- **Other site claims re-run:**
  - 100 orders, 1 with a NULL `employee_id` (10347).
  - Employee revenue ranks 6, 4, 2, 9, with no ties.
  - Top prices 263.50, 123.79, 97.00. No NULL prices (0 of 77).
  - Total revenue 138319.80.
  - Fuller has 5 direct reports and Buchanan 3. Only Fuller has a NULL `reports_to`. Suyama and Buchanan were both hired on 1993-10-17.
  - `idx_employees_reports_to` exists. The ER column types match the schema.
  - 13 colleague pairs.
  - The DENSE_RANK and LATERAL top-3 sets equal the ROW_NUMBER set: 0 rows in each EXCEPT direction.
  - 91 customers, 89 of them with orders.
  - The jsonb duplicate key keeps 60.
- **SQL focus:**
  - Ties: ROW_NUMBER, RANK and DENSE_RANK, NULL prices with `DESC` and `NULLS LAST`, and the LATERAL tie-breaker.
  - ROWS vs RANGE frames.
  - NULLIF for a zero or NULL prior period.
  - The deterministic survivor in remove-duplicates (ctid, then `signed_up DESC, id DESC`, then DISTINCT ON).
  - Recursion stopped by CYCLE in self-referencing.
  - Every unordered output is flagged. The only incomplete flag is defect 1.
- **Owner-brief coverage:** all 12 sheets have every required item:
  - the problem and use case, and correct PostgreSQL;
  - sample tables, expected output, and how the SQL works;
  - a diagram, performance notes, and mistakes and edge cases;
  - a when-to-use grid.
- **Converter points:** all checked.
  - Org chart (provenance "real"): its edges match the re-run `reports_to`.
  - Running-total "no ORDER BY" node: fine as a side case.
  - The CREATE INDEX and date-range one-liners are short additions in compare columns.
  - The `ctid` data-modifying CTE is correct.
  - No example has duplicate column names.

## New source issue (for the lead's SOURCE_ISSUES.md)
- **unmatched-records.md, Solution:** "Here the right side is employees" is wrong. In `employees e FULL OUTER JOIN orders o`, orders is the right side. The sheet's caption corrects this ("The right side is orders"). This does not fail the sheet.

## Engine defects
None new.

## Limitations
- No screenshots were taken, so edge routing, label wrapping and density are judged only from the diagram specs, the static, PDF and DOM JSON files, and the node counts (at most 9).
