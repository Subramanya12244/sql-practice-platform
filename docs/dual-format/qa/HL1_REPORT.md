# QA report: HL1, review round R (SQL lessons by C)

Reviewer label: HL1. Date: 2026-12-18.

The review set had 7 SQL lesson notes by author C in `frontend/src/site/content/handwritten/lesson/`: group-by-having, joins, subqueries, ctes, set-operations, case and string-functions. Printed sources are `frontend/src/site/content/lessons/06-group-by-having.md` to `12-string-functions.md`.

**Result:**
- 5 notes are published: group-by-having, ctes, set-operations, case, string-functions.
- 2 notes have changes requested: joins and subqueries. Each has one content defect, and both defects are [minor]. Their visual review passed.

Verdicts and notes are in each note's `review` field. Each note has a "Content:" line, one line per defect in the form "section / block | wrong | right [minor]", and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "lesson:(group-by-having|joins|subqueries|ctes|set-operations|case|string-functions)"` ran before review and again after the verdicts were written. Both runs: 78 passed, 0 failed. This gate also re-runs every `example` block on PGlite and checks that copied code is verbatim.
- All 7 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source and its note side by side, in full.
- I checked every code annotation and walkthrough line reference against the code line it names.
- Every "Re-run" count, value, row list and quoted PGlite error in the notes was re-run on the site's Northwind (`frontend/public/data/northwind.sql`) in PGlite. All match. The checks included:
  - **group-by-having:** 21 countries and 91 customers; the 8 category averages; 19 suppliers with 3 products plus 10 with 2 (77 products); 12 orders over 100; both error texts.
  - **joins:** the FULL JOIN sample rows; 77 rows; FISSA and PARIS; the 9 self-join managers; 13 rows vs 91 customers; 616 = 77 × 8; exercises 77, 2, 9 and 24.
  - **subqueries:** average 28.8664 with 25 of 77 above it; EXISTS 89 of 91; correlated 27; 11 Beverages suppliers; 8 category maxima with no ties.
  - **ctes:** `discount` is `real`, so revenue is `double precision` and `ROUND(double, int)` errors, which confirms the annotation; average 1554.16 with 30 of 89 above it; orders per employee (employee 6 has 22, seven others have 11, one order has a NULL employee); the WITH-twice error.
  - **set-operations:** 91 + 29 = 120 contact rows; INTERSECT 12 and EXCEPT 9 country lists; 93 vs 120 cities; 3 error texts.
  - **case:** price bands 11/59/7; employee 6 has 19 shipped and 3 pending, plus the NULL group; USA-first sort; stock 29 Medium and 48 High (minimum 21); late and on-time per shipper; 3 error texts.
  - **string-functions:** 9 names over 25 characters (maximum 32); the category 1 `string_agg` list; `char(n)` vs `varchar` lengths; `substring` from 0.
- Known source issues (`SOURCE_ISSUES.md`):
  - **lesson:joins.** `JOIN` without `ON` is a syntax error. The note states the verified behaviour.
  - **lesson:string-functions.** `title_of_courtesy` is NULL for all employees, so the printed `||` returns NULL. The note keeps the code verbatim, labels the NULLs, and shows the `concat_ws` fix.
  - Both are handled correctly.
- All 50 internal links resolve to pages in the preview build (`dist-site-rv`).

### Visual
- I used the lead's shared preview at `http://localhost:4500` (`dist-site-rv`) and did not build my own.
- I ran `e2e/dual-qa-hl1.spec.ts` (copied from the P2c spec) on the desktop project (1440 px) and the mobile project (390 px), in light and dark, with `--output=test-results-hl1`. Both projects passed, with `bad: []`.
- Across the 28 page loads (7 notes × 2 widths × 2 themes): HTTP 200, 0 console errors, 0 horizontal overflow, the switcher mounted once, every figure drawn, 0 clipped SVG text, 0 SVG overlaps flagged, 0 contrast failures, one h1 and no heading skips.
- 63 screenshots are in `qa/screens/HL1/`. I looked at these:
  - the joins ON flow (1280 light), which shows the defect below;
  - the ctes recursion flow (1280 light and 390 dark);
  - the case WHEN flow (1280 light);
  - the group-by-having logical order (390 dark);
  - the set-operations transform (390 dark);
  - the subqueries flow (1280 light);
  - the string-functions `string_agg` transform (390 dark).
- I ran `src/test/dualQaPdfHl1.test.ts`: 7 of 7 passed. Every section heading is present, with no text outside the page, no overlaps and no blank pages.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| group-by-having | passed | passed | published | 8 | none |
| joins | changes-requested | passed | review | 8 | 1 minor |
| subqueries | changes-requested | passed | review | 7 | 1 minor |
| ctes | passed | passed | published | 9 | none |
| set-operations | passed | passed | published | 7 | none |
| case | passed | passed | published | 7 | none |
| string-functions | passed | passed | published | 6 | none |

### Defects, with the exact fix

- **joins, syntax, diagram "How an ON condition pairs rows", node `on` (joins.ts line 92).**
  - Wrong: label "ON c.id = p.id?". Read literally, this is `categories.id = products.id`, which matches the two primary keys. That is the wrong join key, and neither table has an `id` column. The lesson's join is `c.category_id = p.category_id`. The rendered diamond shows "ON c.id = p.id?".
  - Fix: label "ON category_id match?", sub "c.category_id = p.category_id".
- **subqueries, syntax, code annotation `line: 8` (subqueries.ts line 62).**
  - Wrong: "`t1.grp` comes from the outer row, so the average is recomputed per group." The lesson (08-subqueries.md line 10) and the note's own takeaway say that a correlated subquery is evaluated per outer row, not once per group.
  - Replacement: "`t1.grp` comes from the outer row, so the subquery is re-evaluated for each outer row: each row is compared with its own group's average."

### Re-check of the lead's fixes (2026-12-18)

Both fixes pass, so joins and subqueries are now published. All 7 HL1 notes are published.

- **joins.** The `on` node reads "ON category_id match?" with sub "c.category_id = p.category_id".
  - Visual: 390 px dark screenshot checked, and the 1440 px and 390 px rescan returned `bad: []`.
  - PDF: page 4 renders the label cleanly; 8 pages, no findings.
- **subqueries.** The line 8 annotation now says the subquery is re-evaluated for each outer row, which matches the lesson. The PDF text carries the new wording.
- The gate for `lesson:(joins|subqueries)` passed 22 of 22.

## Printed-source errors

The notes handle all of these:
- 07-joins.md line 61: Cartesian product from a missing `ON`.
- 12-string-functions.md line 29: NULL full names.

I found no new printed errors in the 7 lessons.

## Systemic converter patterns

- **Shorthand in diagram labels that changes the meaning** (joins). Write the real key columns in labels, even when they are long; put them in `sub` if needed.
- **Loose restatements of a definition** (subqueries "per group" vs "per outer row"). An annotation must keep the lesson's precise wording.
- Everything else was clean. Every re-run number was right, and the walkthrough line references were right. Row order for queries without `ORDER BY` is disclosed each time.

## Engine defects (do not fail notes)

- **Edges routed through or past other nodes.** This is the known PARKED item. In the ctes "How WITH RECURSIVE runs" flow, the dashed "yes: next round" back edge runs along the edge of the "UNION ALL of rounds" node at 1280 px. At 390 px it runs back up through "recursive SELECT", on top of the forward edges.
- **Edge labels crowd each other** on fan-out flows, for example the 4 edge labels in the subqueries "What a subquery hands back" flow at 1280 px.
- **Transform row order.** The joins FULL JOIN transform lists the `13/WOLZA` row before `FISSA`, while PGlite returns FISSA first. The query has no `ORDER BY`, so either order is valid. Noted only.

## Files written

- The `review` and `status` lines of the 7 notes in `frontend/src/site/content/handwritten/lesson/`. No other line was changed.
- `frontend/e2e/dual-qa-hl1.spec.ts`: the visual scan, on port 4500.
- `frontend/src/test/dualQaPdfHl1.test.ts`: the PDF check.
- `docs/dual-format/qa/hl1-visual-desktop.json`, `hl1-visual-mobile.json` and `hl1-pdf.json`.
- `docs/dual-format/qa/screens/HL1/`: the screenshots.
- This report.

I did not run `klib:index`, `dual:status` or the full suite. Publishing 5 notes changes the published set, so `dual.json` will drift until the lead runs `klib:index`. `frontend/test-results-hl1/` is a Playwright output folder; delete it when it is no longer needed.
