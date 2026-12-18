# QA report: HRD, review round R (Daily d026 to d033)

Reviewer label: HRD. Date: 2026-12-18. Brief: `docs/dual-format/REVIEW_ROUND_R.md`, protocol `docs/dual-format/QA_BRIEF.md`.

The review set had 8 Daily notes in `frontend/src/site/content/handwritten/day/`: d026 to d033 (author F8 for d026 to d028, F8r for d029 to d033).

**Result:**
- 6 notes are published: d027, d028, d029, d030, d031, d033.
- 2 notes have changes requested: d026 and d032. Each has one [minor] content defect. Their visual review passed.
- No [major] defects.

Verdicts are in each note's `review` field: a "Content:" summary line, one line per defect in the form "section / block | wrong | right [minor]", and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d0(2[6-9]|3[0-3])"` before review and again after the verdicts were written. Both runs: 85 passed, 0 failed.
- All 8 `sourceHash` values match `shasum -a 1` of `frontend/src/site/content/daily/days/<id>.md`.

### Content
- I read each printed source and its note side by side, in full, and checked every code annotation and walkthrough line reference against the code line it points at. All are correct.
- I re-ran every runnable block of the 8 sources with a scratch runner (48 blocks), comparing with the printed output. All 48 match:
  - 20 `python run` blocks on `./.venv-daily/bin/python -I` (CPython 3.14.6);
  - 18 `sql run` blocks on PGlite loaded with `frontend/public/data/northwind.sql`;
  - 10 `bash run` blocks (d029, d030) in fresh scratch folders, with Git 2.49.0.
- Note `example` blocks with `cpython` or `pglite` are executed by the gate and match.
- I ran the `run: "none"` examples myself:
  - **d029.** The bash revision solution gives `4 / ana / cy / dee / bo / 3` on macOS, as labelled.
  - **d030.** The git revision solution gives `fast-forward / ?? .gitignore / Change notes to v2 / Add notes v1 / v2`, as labelled.
  - **d031, d032, d033.** The revision summaries match PGlite runs on Northwind:
    - d031: 3 suppliers, the 10 `customers` columns all `character varying`, and the three `products` key rows.
    - d032: the first 8 rows of Query 1.
    - d033: 13 rows for filter 1, the 4 listed rows for filter 2, and 11 rows for filter 3, including `10262 | Brazil | 131.73`.
- I checked other values in PGlite:
  - d031: the NULL callout. `phone`/`home_phone`, `address` and `region` are all NULL in `customers`, `suppliers` and `employees`; `shippers.phone` is 3 of 3 filled. The ER types and keys match the DDL.
  - d032: every value in the syntax table; `pg_typeof` gives `double precision`; the error text is `function round(double precision, integer) does not exist`; `1 / 4.0` prints `0.25000000000000000000`.
  - d033: 77 products, 7 of them above 50; 27 customers in Germany, France or Spain; FISSA has 0 orders; `region = 'WA'` and `region <> 'WA'` both give 0 rows; `LIKE '%market%'` gives 0 rows.
- Both SOURCE_ISSUES entries are handled correctly:
  - d031: the callout limits the NULL claim and points to Example 1.
  - d032: the Query 2 example prints the real 20-decimal value and names the difference.

### Visual
- I used the shared preview `dist-site-rv` on port 4500, not a build of my own.
- I ran `e2e/dual-qa-hrd.spec.ts` (`--output=test-results-hrd`) on the desktop project (1280 px) and the mobile project (390 px), in light and dark. Both passed, with `bad: []` in `hrd-visual-desktop.json` and `hrd-visual-mobile.json`.
- Across the 32 page loads:
  - every page returned HTTP 200, with 0 console errors and 0 overflow;
  - the format switcher mounted once, and every figure was drawn;
  - there was no clipped or overlapping SVG text and no contrast failure;
  - each page has one h1 and no heading skips.
- 124 screenshots are in `qa/screens/HRD/`. I looked at these: the d031 ER (1280 light), the d027 `with` flow (390 dark), the d030 history (1280 light), the d032 ROUND flow (390 dark), the d026 sequence (390 dark) and the d033 precedence flow (1280 light). All are readable.
- I ran `src/test/dualQaPdfHrd.test.ts`: 8 of 8 passed. Every note has all its headings, no text outside the page, no overlaps and no blank pages. Results are in `qa/hrd-pdf.json`.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| d026 | changes-requested | passed | review | 17 | 1 minor |
| d027 | passed | passed | published | 19 | none |
| d028 | passed | passed | published | 19 | none |
| d029 | passed | passed | published | 18 | none |
| d030 | passed | passed | published | 20 | none |
| d031 | passed | passed | published | 13 | none |
| d032 | changes-requested | passed | review | 12 | 1 minor |
| d033 | passed | passed | published | 14 | none |

### Defects, with the exact fix

- **d026, daily-review, compare "Wrong", bullet 2 (d026.ts line 353).** [minor]
  - Wrong: "`len(gen)` or `gen[0]`: `TypeError: object of type 'generator' has no len()`."
  - Why: `gen[0]` raises `TypeError: 'generator' object is not subscriptable` (checked on CPython 3.14.6). The note copies the printed error from d026.md line 279.
  - Replacement: "`len(gen)` or `gen[0]`: `TypeError` (`object of type 'generator' has no len()`; for `gen[0]`, `'generator' object is not subscriptable`)."
- **d032, types-casting, diagram "numeric times real, then ROUND", node `mix` (d032.ts line 129).** [minor]
  - Wrong: the label "unit_price * discount" sits above the value 323.9999994635582.
  - Why: that value is Example 6's whole line amount, 9 × 40.00 × (1 − 0.1). The product `unit_price × discount` is 4.00.
  - Replacement: the label "quantity * unit_price * (1 - discount)". Keep the sub "numeric x real".

## Printed-source errors (for the owner; not in SOURCE_ISSUES.md)

- **d026.md line 279.** Says `gen[0]` raises "object of type 'generator' has no len()". The real message is "'generator' object is not subscriptable". The note copies it (see above).
- **d027.md line 357.** Says `@repeat` without `(3)` "fails with a confusing `TypeError`". The call itself succeeds and silently returns a function; the TypeError comes only when that result is called. The note fixes this with an executed example.
- **d030.md line 349.** Says that forgetting `git add` makes "the commit is empty". In fact Git refuses and makes no commit (`nothing added to commit`). The note words this correctly.
- **d032.md line 116.** Says Example 2 "rename[s] two existing columns". Only `product_name` is renamed; the other aliases name an expression and a literal. The note does not copy this.

## Systemic converter patterns

- **Copying a printed error message without running it** (d026). The converter verified most Common-mistakes claims and fixed two (d027, d030) but missed this one. Run every quoted error message.
- **Diagram node labels that shorten an expression while keeping its value** (d032). A label that shows a value must name the expression that produced it.

## Engine defects (do not fail notes)

- These known engine defects showed up: mid-token wraps in narrow nodes at 390 px (d032 "323.99999946 / 35582"), and ER relation lines that cross other tables at 1280 px (d031).
- The sticky site header appears over the top of some element screenshots taken at 390 px (d027 diagram 4). This comes from the screenshot harness, not the page.

## Files written

- The `review` and `status` lines of `frontend/src/site/content/handwritten/day/d026.ts` … `d033.ts`. No other line was changed.
- `frontend/e2e/dual-qa-hrd.spec.ts`: the visual scan, a copy of the P2c spec pointed at port 4500.
- `frontend/src/test/dualQaPdfHrd.test.ts`: the PDF check.
- `docs/dual-format/qa/hrd-visual-desktop.json`, `hrd-visual-mobile.json` and `hrd-pdf.json`.
- The screenshots in `docs/dual-format/qa/screens/HRD/`.
- `frontend/test-results-hrd/`: Playwright output. Delete it when no longer needed.
- This report.

Publishing 6 notes changes `dual.json`. I did not run `klib:index`, `dual:status`, the full suite or `tsc`, as round R asks.

## Re-check of the lead's fixes (2026-12-18)

- **d026.** The daily-review bullet now gives both `TypeError` messages, which matches CPython. Content passed, so the note is published.
- **d032.** The `mix` node now reads `quantity * unit_price * (1 - discount)`. Content passed, so the note is published.
  - Visual re-check on :4500 (`HRD_ONLY=day/d032`) at 390 and 1280 px, light and dark: `bad: []`. At 390 px the longer label wraps at a space and stays readable.
  - PDF: 12 pages, with every heading present, no text off the page, no overlaps and no blank pages.
- Gate: 21 passed.
- Final count for the set: 8 of 8 published.
