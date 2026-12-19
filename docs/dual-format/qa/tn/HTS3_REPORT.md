# QA report: sql-note-03 (theory-notes round TN)

Reviewer label: HTS3. Date: 2026-12-19. Converter: TS3.

The review set had 13 theory notes in `frontend/src/site/content/handwritten/note/`: comparison-operators, distinct, intro-to-sql, limit-offset, logical-operators, null-handling, order-by, select, where, cross-join, full-outer-join, inner-join and join-cardinality.

**Result:**
- 7 notes are published: intro-to-sql, limit-offset, logical-operators, select, where, cross-join, full-outer-join.
- 6 notes have changes requested: comparison-operators, distinct, null-handling, order-by, inner-join, join-cardinality. Each has exactly one content defect, tagged [minor]. Their visual review passed. They stay `status: "review"`.
- No [major] defect was found.

Verdicts and notes are in each note's `review` field. Each note has a "Content:" line and a "Visual:" line. Every defect uses the form "section / block | wrong | right".

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(comparison-operators|...|join-cardinality) "` ran before review and again after the verdicts were written. Both runs: 164 passed, 0 failed.
- `TN_LABEL=sql-note-03 TN_IDS=<13 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 28 passed. `qa/tn/sql-note-03-static.json` shows 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams for all 13 notes. `qa/tn/sql-note-03-pdf.json` shows, for all 13 notes, no missing headings, no missing code lines, no out-of-page text, no overlaps and no blank pages (7 to 11 pages each).
- All 13 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source (`frontend/src/site/content/notes/{fundamentals,joins}/<ref>.md`) and its note side by side, in full.
- I checked every annotation and walkthrough line reference against its code line. This included the converter's flagged ones: limit-offset 5 and 7, select 4 and 5, inner-join 7. All are correct. One walkthrough step in distinct points at the wrong line.
- I re-ran every Northwind table in PGlite 0.5.10 (PostgreSQL 18.6). Each run loaded the whole of `frontend/public/data/northwind.sql`, so the later UPDATEs were applied. That is about 45 tables across 12 notes. Every value and row order matches the note.
- I verified the added claims and error texts in PGlite:
  - `invalid reference to FROM-clause entry for table "a"`;
  - `FULL JOIN is only supported with merge-joinable or hash-joinable join conditions`;
  - `function round(double precision, integer) does not exist`;
  - `column "gross" does not exist` and `column "doubled" does not exist`;
  - `for SELECT DISTINCT, ORDER BY expressions must appear in select list`;
  - `CROSS JOIN ... ON` and `JOIN` without `ON` are syntax errors;
  - `SELECT version()` returns PostgreSQL 18.6.
- Self-contained `example` blocks are checked by the gate.

### Visual (text evidence only, no screenshots)
- I read every diagram spec: edge direction, node labels against the code results, and tones. I found no wrong arrows.
- The lead's DOM scan (`sql-note-03-visual-desktop.json` and `-visual-mobile.json`, 390 and 1280 px, light and dark) reports `bad: []`: overflow 0, no clipped or overlapping SVG text, no contrast failures, no console errors and no heading skips.

## Converter's points for QA
1. **Source corrections:** all five are verified and correct:
   - logical-operators: without parentheses the query returns 13 rows, including all 12 category-1 products. With parentheses it returns 11.
   - intro-to-sql: PostgreSQL 18.6.
   - select: a bare alias works in `GROUP BY`; an alias inside an expression fails.
   - cross-join: the real error text.
   - full-outer-join: the first query returns only the unmatched rows (PARIS and FISSA).
2. **Small-sample `outputNote` labels:** each one says that the query is the printed one and that the rows are a small sample, not the Northwind table. They read clearly.
3. **NW tables:** all of them were re-run, not a sample. All are correct.
4. **WITH TIES in limit-offset:** the walkthrough says that the order among B, C and D is not guaranteed. The note does not present it as deterministic. It passes.
5. **cross-join, share of total:** three categories tie at 12, not two: Condiments, Seafood and Beverages. All rows are shown in PGlite's order, so this is recorded as an observation, not a defect. join-cardinality's uniqueness table is a different case: the `LIMIT 5` there picks 5 of 25 tied orders. That is defect 6 below.
6. **Long transform labels and the 8-table ER block:** the static JSON and the DOM JSON are clean. Legibility is a recorded limitation (see the last section).

## Defects (all [minor], content)
| Note | Section / block | Wrong | Right |
|---|---|---|---|
| comparison-operators | operators / syntax code, annotation line 7 (`comparison-operators.ts:84`) | "The only correct NULL test." | "The standard NULL test: `= NULL` never matches." (`IS NOT DISTINCT FROM NULL` is also correct; the note's own interview answer says so) |
| distinct | simple / country-city example, walkthrough step 2 (`distinct.ts:120`) | lines [3, 3] (the ORDER BY line) | lines [1, 1] (the `SELECT DISTINCT` line, where NULLs collapse) |
| null-handling | syntax / NULL toolkit code, annotation line 1 (`null-handling.ts:105`) | "The only correct NULL test." | "The standard NULL test: `= NULL` never matches." |
| order-by | advanced / tie-breaker transform caption (`order-by.ts:202`) | "...Prices are Northwind's (product 1 Chai, 35 and 39 also cost 18.00)." | "The printed picture, extended to a tie and re-run in PGlite on six Northwind products. Northwind has four products at 18.00 (1, 35, 39 and 76); this extract shows three." |
| inner-join | mistakes / cross bullets item 1 (`inner-join.ts:316`) | "Forgetting a join condition: a Cartesian product." | "Forgetting the join condition in a comma join (`FROM a, b` with no `WHERE` link): a Cartesian product. With `JOIN`, a missing `ON` is a syntax error." (known issue, SOURCE_ISSUES.md:42) |
| join-cardinality | fan-out / table under the uniqueness check, caption (`join-cardinality.ts:187`) | "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql)." | the same, plus: "25 orders have 4 lines; with no tie-breaker after `lines DESC`, which five come back is arbitrary (this is PGlite's pick)." |

## Systemic converter patterns
- **"The only correct NULL test"** on `IS NULL` appears in two notes. Avoid "only" claims that the note's own content contradicts.
- **Printed `LIMIT` queries over tied sort keys.** When a static table shows a `LIMIT` subset of tied rows, the caption must say that the choice is arbitrary.
- **Known source issues.** Check `SOURCE_ISSUES.md` against every printed claim. The "missing join condition makes a Cartesian product" issue was already listed for `lesson:joins`.

## Engine defects
None found from the text evidence.

## Limitations
No screenshots were taken. The following can only be confirmed by a screenshot, so they are recorded as limitations:
- wrapping inside SVG labels;
- wrapping of the long transform op labels at 390 px (null-handling, inner-join, distinct, select);
- the 8-node horizontal flow and the 8-table ER block in intro-to-sql.

The DOM JSON reports no overflow, clipping or overlap for any of them.
