# QA report: HL2, review round R

Reviewer label: HL2. Date: 2026-12-18.

The review set had 7 notes in `frontend/src/site/content/handwritten/`:
- 6 SQL lessons by author C, in `lesson/`: date-time, window-functions, modifying-data, ddl-constraints, indexes-explain, transactions.
- The cheat sheet by author A: `cheatsheet/main.ts`.

**Result:**
- All 7 notes are published. Content and visual both passed.
- No defect was found, so there are no [minor] or [major] fixes for the lead.
- One observation on date-time does not block it (see "Observations").
- One engine defect is new: raw backticks in PDF comparison tables (see "Engine defects").

Each note's `review` field has a "Content:" line and a "Visual:" line with the checks run. Before I wrote each verdict, the file's mtime was more than 5 minutes old. The newest file was from 2026-12-17 08:40.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "lesson:(date-time|window-functions|modifying-data|ddl-constraints|indexes-explain|transactions)|cheatsheet:main"`:
  - It ran before the review and again after the verdicts were written.
  - Both runs: 144 passed, 0 failed.
  - It re-runs every pglite example in the set, 51 in total: 4 + 4 + 6 + 6 + 9 + 6 lesson examples and 16 cheat sheet examples. All outputs match.
- `npx tsc --noEmit -p tsconfig.json`: exit 0, 0 errors.
- All 7 `sourceHash` values match `shasum -a 1` of the printed sources (`content/lessons/13-18-*.md`, `content/cheatsheet.md`).

### Content
- I read each printed source and its note side by side, in full.
- **Verbatim code.** A script check (scratch, `tsx`) imported each note. It confirmed that every printed fence is in a note `code` or `example` block, word for word after whitespace normalisation. For exercises, it checked the solution SQL. Result: 0 missing out of 53 fences (8, 8, 8, 7, 7, 7 and 8).
- **Site data.** I re-ran every "Re-run on this site's Northwind" claim on `public/data/northwind.sql` in PGlite 18.
  - The helper is `docs/dual-format/qa/HL2/nw.mjs`. It runs each statement in its own rolled-back transaction.
  - All claims match. The values are listed in each note's `review.notes`.
  - Examples: 12 (year, month) groups; 8 late orders; the running total ends at 138319.80, which equals total revenue; 12 Beverages rows; 20 order lines with quantity < 5; 8 `pg_constraint` rows (1 p, 2 f, 5 n); the ALFKI plan `Index Scan using idx_orders_customer (cost=0.14..8.16 rows=1 width=926)`; order_details has 250 rows. Cheat sheet: 91 / 59; 5; 30; 24 (3 per category); Alice Mutton and Mishi Kobe Niku; 44 pairs; FISSA and PARIS sort last.
- **Error texts.** Every quoted PostgreSQL error text was re-produced exactly:
  - the FK delete, ON CONFLICT without a key, serial duplicate key and window-in-WHERE errors;
  - the `column "a" does not exist` error for `ORDER BY a + 1`;
  - the aborted-transaction sequence.
- **Source issues** (`SOURCE_ISSUES.md:43-46`):
  - date-time `DATE_TRUNC` returns timestamptz: annotated and verified with `pg_typeof`.
  - indexes-explain: the real ALFKI plan is printed. The skip-scan margin is correct: with 500 leading values, the re-run gives a Bitmap Index Scan on `idx_orders_customer_date`; with 20,000 it gives a Seq Scan.
  - ddl-constraints: the PG18 NOT NULL rows in `pg_constraint` are explained.
  - All three are labelled, not copied silently.
- **Cheat sheet coverage of the whole printed sheet.**
  - All 10 `##` sections are in `covers`. The note has 11 sections, counting "at a glance".
  - All 8 fences are verbatim.
  - The 5 printed tables are reproduced cell for cell: execution order, joins, subquery vs CTE, ranking and NULL rules. So are all the bullet rules.
  - I matched 145 printed table cells and bullet sentences against `pdftotext` of the PDF:
    - 140 match word for word.
    - The other 5 are present, but differ by markdown backticks or a line wrap, or are reworded without a change of meaning (the intro sentence; the hierarchy line, which is split into a code line and a caption).
  - The note has 12 visuals: a mindmap, 8 flows and 3 transforms.
  - The `reports_to` diagram matches the site's employees. Nancy and Steven report to Andrew, and Michael reports to Steven. The site seed now gives Nancy `reports_to = 2`.
  - Discount is `REAL` in the seed, so the double-precision claim holds.

### Visual
- I used the lead's shared preview at `http://localhost:4500` (`dist-site-rv`). I did not make my own build.
- I ran `e2e/dual-qa-hl2.spec.ts` (a copy of the p2c spec) with `--output=test-results-hl2` on desktop (1280 px) and mobile (390 px), in light and dark.
  - Both projects passed: 2 passed in 8.0 min.
  - Across the 28 page loads: HTTP 200, 0 console errors, 0 horizontal overflow, the switcher mounted once, every figure drawn, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1 and no heading skips.
  - Results are in `qa/hl2-visual-desktop.json` and `qa/hl2-visual-mobile.json`. There are 77 screenshots in `qa/screens/HL2/`.
- **Screenshots I read:**
  - cheat sheet mindmap (390 dark), logical-order flow (390 dark) and ON-vs-WHERE flow (1280 light);
  - transactions lost-update sequence (390 dark);
  - window-functions transform (390 dark);
  - indexes-explain scan flow (1280 light).
  - All are legible and correct.
- **PDF.** `src/test/dualQaPdfHL2.test.ts` passed 7 of 7. Results are in `qa/hl2-pdf.json`.
  - Every section heading is present, with no text off the page, no overlaps and no blank pages.
  - Page counts: date-time 7, window-functions 9, modifying-data 8, ddl-constraints 8, indexes-explain 10, transactions 10, cheatsheet 26.
  - I rendered cheat sheet pages 1, 2, 3, 23 and 26 with `pdftoppm`. They print cleanly: diagrams are sharp, code is line-numbered, and output tables are intact.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| lesson:date-time | passed | passed | published | 7 | none (1 observation) |
| lesson:window-functions | passed | passed | published | 9 | none |
| lesson:modifying-data | passed | passed | published | 8 | none |
| lesson:ddl-constraints | passed | passed | published | 8 | none |
| lesson:indexes-explain | passed | passed | published | 10 | none |
| lesson:transactions | passed | passed | published | 10 | none |
| cheatsheet:main | passed | passed | published | 26 | none |

## Observations (not defects)
- **date-time, section "examples", transform "5 sample orders"** (`lesson/date-time.ts:96`).
  - The input uses classic Northwind ids and dates (10248 = 1996-07-04) in the example's own setup table. On the site's data, 10248 is 1996-01-01.
  - The caption correctly says that it is the output of the executed example below, and the setup is shown. So it is not wrong.
  - An optional clarification is "5 sample orders (the example's own table)".
- **Cheat sheet PDF page 1.** It holds only the title and the definition callout, because the mindmap moves to page 2. This is pdfmake pagination, not content.

## Engine defects
1. **PDF comparison tables print raw markdown.** Row labels and column titles show literal backticks.
   - Seen in the cheat sheet: 32 occurrences, for example `` `FROM` / `JOIN` ``, `` CTE (`WITH`) `` and `` `COUNT(*)` vs `COUNT(col)` ``.
   - Seen in the lessons: ddl-constraints 7, indexes-explain 8, modifying-data 3, transactions 3.
   - Cells render code correctly; only labels and titles are affected.
   - `PARKED.md` item 10 covers SVG tables and node sub-labels, but not PDF comparison labels.
2. **Already known:** table header wraps at 390 px (for example `category_total` in window-functions), as listed in `REVIEW_ROUND_R.md` point 8.
3. **Harness only.** Element screenshots at 390 px include the sticky site header over the top of tall figures. The pages themselves are fine.

## Systemic converter patterns
- None that cause defects in this set.
- Good practice worth copying: C prints the lesson's exact code and also runs it unchanged on small setup tables. C states site re-run values in captions, and every one checked out. C labels each source issue where it appears.
