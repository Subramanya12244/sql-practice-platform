# QA report: HRE, review round R (Daily engineer days e109 to e117)

Reviewer label: HRE. Date: 2026-12-18.

The review set had 8 Daily engineer notes in `frontend/src/site/content/handwritten/day/`: e109, e110, e111, e112, e114, e115, e116 and e117 (author F10r). There is no e113 in the set.

**Result:**
- 6 notes are published: e109, e110, e112, e114, e115, e116.
- 2 notes have changes requested: e111 (content, 1 [minor]) and e117 (content, 1 [minor]; visual, 1 [minor]). There are no [major] defects.
- Every note passed its gate before and after the verdicts were written.

Verdicts and notes are in each note's `review` field. Each note has a "Content:" line, one line per defect in the form "section / block | wrong | right [minor]", and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e1(09|1[0-2]|1[4-7])"` ran before review and again after the verdicts were written. Both runs: 66 passed. The gate covers sourceHash, structure, coverage of every source heading, verbatim source code and the 9 converter examples (CPython and PGlite), all matching.

### Content
- I read each printed source (`frontend/src/site/content/daily/days/<id>.md`) and its note side by side, in full. For the note, I used a dump that resolves every annotation and walkthrough line reference to the code line it names (scratch helper `dump.mjs`). Every reference points at the right line.
- I re-ran every runnable source block with a scratch runner (`runsrc.mjs`) and compared it with the printed `output` block:
  - `python run` blocks: 28, run with `./.venv-daily/bin/python -I`.
  - `python local` blocks: 2. e110 uses SQLAlchemy 2.1.10; e111 uses `requests` and its stand-in server.
  - `sql run` blocks: 9, run on PGlite (e110 ×1, e111 ×1, e112 ×5, e117 ×2).
  - That makes 39 blocks in all.
  - All match. The only differences are in how the driver formats values: PGlite returns `date` as an ISO timestamp and NULL as an empty value.
- Added facts I checked by running them:
  - **Sampling odds (e111).** `C(119,10)/C(120,10)` = 0.917, `C(108,10)/C(120,10)` = 0.334 and `C(80,10)/C(120,10)` = 0.014. A sample of 54 is the smallest that misses 5 bad rows less than 5 % of the time.
  - **e111 Example 2 damage.** The sum goes from 619620 to 619720, and failed/paid from 30/60 to 29/61.
  - **NULL insert (e110).** Inserting `(1, NULL)` on SQLite raises `NOT NULL constraint failed: orders.status`, which is what the e110 Example 5 annotation says.
  - **Result types (e112).** `pg_typeof` shows that sum of integer returns bigint and sum of bigint returns numeric. The note's example states the lesson's garbled sentence on this correctly.
  - **e117 tie-breaker.** On PGlite, a tie-breaker on `order_id` inside `PARTITION BY order_id` leaves `RANK` at 1 and 1, so `order_id` does not break the tie (see e117 below).
- e116 and e117 have only 2 diagrams each (the PARKED flag). That is enough for their sources, because transforms, dataframes, compares and verified examples carry the other visuals. The gate's "genuinely visual" check passes.

### Visual
- I used the lead's shared preview at `http://localhost:4500` (`dist-site-rv`) and did not build my own.
- I ran `e2e/dual-qa-hre.spec.ts` (a copy of the p2c spec) with `--output=test-results-hre` on the desktop project (1280 px) and the mobile project (390 px), in light and dark.
  - Mobile passed: 32 page loads, `bad: []`.
  - Desktop failed only on e117: 7 px horizontal overflow, in light and dark. Every other check was clean on all 32 page loads: HTTP 200, 0 console errors, the switcher mounted once, no empty or clipped SVG, no overlaps, no low contrast and no heading skips.
- 130 screenshots are in `qa/screens/HRE/`. I read a sample: e110 load_log table and the load_run sequence (1280 light), e111 mindmap (1280 light), e109 dedupe transform (1280 light), e117 ROW_NUMBER transform (1280 light), e110 staging architecture (390 dark) and e115 two-plans architecture (390 dark). All are readable and correct.
- I ran `src/test/dualQaPdfHre.test.ts`: 8 of 8 passed. Every section heading is present, with no text outside the page, no overlaps and no blank pages. The findings are in `qa/hre-pdf.json`.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| e109 | passed | passed | published | 20 | none |
| e110 | passed | passed | published | 21 | none |
| e111 | changes-requested | passed | review | 20 | 1 minor |
| e112 | passed | passed | published | 15 | none |
| e114 | passed | passed | published | 16 | none |
| e115 | passed | passed | published | 16 | none |
| e116 | passed | passed | published | 19 | none |
| e117 | changes-requested | changes-requested | review | 14 | 2 minor |

### Defects, with the exact fix

- **e111, example-3, array caption (e111.ts line 295).**
  - Wrong: "The sum and per-status checks of Example 2 catch it every time."
  - Right: "The per-status check of Example 2 catches it every time; the sum does not, because only order 17's status changed."
  - Tag: [minor]. Re-run: on the Example 3 data, the sum is equal and the per-status counts differ.
  - The lesson has the same slip ("Aggregate checks (the sum and the per-status counts of Example 2) catch it every time"). Add it to SOURCE_ISSUES.
- **e117, frames-ties, comparison note (e117.ts line 99).**
  - Wrong: "Fix for ties in `ROW_NUMBER`: a complete ordering, e.g. `ORDER BY updated_at DESC, order_id`."
  - Right: "Fix for ties in `ROW_NUMBER`: a complete ordering, e.g. `ORDER BY updated_at DESC, version_id DESC` (a column that differs inside the partition; `order_id` is the partition key, so it cannot break a tie)."
  - Tag: [minor]. The lesson has the same slip on line 20, while its own Example 1 uses `version_id DESC`. Add it to SOURCE_ISSUES.
- **e117, frames-ties, comparison row 2 label (e117.ts line 97). This is the visual defect.**
  - Wrong: "`ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`". Comparison labels are `nowrap`, so this label makes the page overflow by 7 px at 1280 px.
  - Right: "Stated `ROWS` frame".
  - Tag: [minor]. A DOM test at 1280 px confirms the fix: scrollWidth goes from 1287 to 1280.
  - Do not move the long clause into a cell. Inline code in a cell does not wrap either: that made scrollWidth 1451.

## Systemic converter patterns
- Both content defects copy a slip from the lesson's own prose without checking it against the lesson's code. Converters should test such claims against the example data: a status-only change does not move the sum, and a partition key cannot break a tie.
- Long code spans used as comparison row labels overflow at desktop width. Keep labels short and put the code in examples or cells, but only short code in cells.

## Engine defects seen (known, not counted against notes)
- Raw markdown backticks in table cells, comparison labels and verdict chips (for example the e110 load_log table and the e117 "Good fit: `ROWS ...`" label).
- Mid-token wraps in the mindmap ("amount_cents >= / 0", e111).
- Edges routed past nodes: in the e110 staging diagram at 390 px, the "counts" edge runs beside `orders`.
- Dataframe "after" panels show a fresh 0-based index instead of the pandas index (e109 dedupe transform). This is cosmetic, because the source prints with `index=False`.

## Re-check (2026-12-18, after the lead's fixes)
- e111: the example-3 caption now credits only the per-status check and says why the sum misses the change. Content passed. The note is published.
- e117: the note now reads `ORDER BY updated_at DESC, version_id DESC`, and the row label is "Stated `ROWS` frame". Content and visual passed. The note is published.
- Evidence for both notes:
  - Rebuilt preview on :4500 at 1280 and 390 px, light and dark: HTTP 200, 0 page overflow (e117 had 7 px), 0 console errors.
  - Gate `-t "day:e11[17]"`: 16 passed.
  - `dualQaPdfHre.test.ts` for e111 and e117: 2 passed.
- Final result: all 8 notes are published.
