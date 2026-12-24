# QA report: HTE04, batch daily-engineer-04 (round DL)

Reviewer label: HTE04. Converter: TE04. Date: 2026-12-23.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e118, e120, e121, e122, e123, e124, e125, e126. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 6 days are published: e118, e120, e121, e122, e123, e126.
- 2 days have changes requested: e124 (1 defect) and e125 (2 defects). All 3 defects are content defects and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE04`). Each day has a "Content:" line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e118 | charts for pipeline reporting | passed | passed | published | none |
| e120 | ETL versus ELT | passed | passed | published | none |
| e121 | modular extract and transform code | passed | passed | published | none |
| e122 | configuration and secrets | passed | passed | published | none |
| e123 | batch processing | passed | passed | published | none |
| e124 | full loads and idempotency | changes-requested | passed | review | 1 [minor] |
| e125 | incremental loading and watermarks | changes-requested | passed | review | 2 [minor] |
| e126 | upserts with ON CONFLICT | passed | passed | published | none |

## Defects (for the lead to fix)

1. **e124** example-4 / code annotations on `SRC[8]` | `{ line: 8, note: "5 rows, not 10." }` | `{ line: 8, note: "5 rows, 133440: the same table as after refresh 1." }` [minor]. `orders_clean` has `order_id int PRIMARY KEY` (line 2). A second `INSERT` without `TRUNCATE` fails with a duplicate-key error, so the result is never 10 rows. Section 7 of the same note teaches this ("A primary key turns a rerun into a failure").
2. **e125** example-5 / caption of the `SRC[11]` output block | "Output shown in the lesson (re-run on PGlite: matches). 3 rows, not 6." | "Output shown in the lesson (re-run on PGlite: matches). 3 rows: the second round found nothing above the mark." [minor]. `orders_clean` has `order_id int PRIMARY KEY`. Rereading the 3 rows would raise a duplicate-key error, so the result is never 6 rows.
3. **e125** late-data / diagram "A lookback window rereads below the mark", node `late` | `{ id: "late", label: "10:00", sub: "late row arrives", tone: "warning" }` | `{ id: "late", label: "10:00", sub: "late row's stamp", tone: "warning" }` [minor]. The row is stamped 10:00 but arrives after the mark reached 12:00 (the diagram's `desc` and Example 4's caption say so). On this time axis, "arrives" at 10:00 says the opposite.

## Checks run
- **Static and PDF:** `TN_LABEL=daily-engineer-04 TN_IDS=day/e118,…,day/e126 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - `qa/tn/daily-engineer-04-static.json`: 0 broken, 0 long lines and 0 crowded diagrams on all 8 days (44 drawn).
  - `qa/tn/daily-engineer-04-pdf.json`: 13 to 21 pages per day. No missing heading, no missing code line, nothing out of page, no overlaps and no blank page.
- **DOM:** `qa/tn/daily-engineer-04-visual-{desktop,mobile}.json` (the lead's scan) covers 16 pages per width (8 days, light and dark) at 1280 and 390 px.
  - Every page returned 200, with overflow 0, switcher 1 and one h1.
  - No SVG is empty, clipped or overlapping.
  - No heading skips, no contrast flags and 0 console errors.
  - `bad: []` at both widths.
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e1(18|2[0-6])"`: 74 passed, before and after the review fields were written.
  - Verbose run: the gate executes and matches all 13 added examples (8 cpython, 5 pglite).
- **Source code verbatim:** a script compared every `SRC[]` string with the source fences in order. All 94 fences on the 8 days match exactly. Every `##`/`###` heading appears in a `covers` list, and every `SRC` index is used.
- **Source outputs re-run:**
  - All 35 `python run` / `python local` blocks were re-run with `./.venv-daily/bin/python -I`. All 35 match the printed output.
  - All 5 `sql run` blocks were re-run on PGlite (e120 Ex3, e124 Ex4, e125 Ex5, e126 Ex4 and Ex5). All 5 match.
- **Claims the converter computed or labelled, re-checked:**
  - e118 run-history table and patch heights: recomputed from `run_history()`.
  - e120 `CREATE TABLE … AS SELECT DISTINCT ON` template: run on PGlite on Example 3's staging, 5 rows.
  - e120 `''::numeric` error message.
  - e124 swap template: run on PGlite with a 3-row `_new`, which ends up in `orders_clean`.
  - e124 `TRUNCATE` example: `inside` = 0 and `after_rollback` = 3, with the setup run first. In a single exec, `BEGIN` folds the setup into the transaction and `ROLLBACK` drops the table.
  - e126 error messages "cannot affect row a second time" and "no unique or exclusion constraint": both checked on PGlite.
  - e123 cost-model ratios (×7.4, +2%).
  - e120 mart total 132690.
  - e124 total 133440.
- **Line references:** a script mapped every code annotation to its `SRC` line, and all of them point at the right line. Walkthrough ranges of the 13 added examples were checked by hand. None runs onto a blank separator line or cuts a statement short. The e126 COALESCE and MERGE examples leave the final display `SELECT` uncommented, which is acceptable.

## Converter points for QA (checked, not trusted)
- **e118:** the legend-order caption matches the printed `['expected volume', 'loaded', 'rejected']`. The computed patch heights and the run table are right and are captioned as computed.
- **Lanes, sequence and timeline diagrams** (e120, e121, e126, e123, e125): 4 to 6 nodes each, and every label is 24 characters or fewer. The DOM scan reports no clipping, overlap or overflow at 390 px. Mid-token wraps in lanes are the known engine item (PARKED.md item 7) and do not fail a note.
- **e124 TRUNCATE example:** the gate checks only `after_rollback = 3`. The unshown `inside = 0` is right (re-run) and is labelled as not shown.
- **e126 MERGE:** `run: "pglite"` with an `outputNote` for context. It is executed by the gate, and its data is the same as Example 4's.
- **e122:** the cpython example pops `ETL_RETRIES` first, so its output does not depend on the environment. **e125:** the `er` block has no relations, which is correct.

## Source issues (for SOURCE_ISSUES.md "## Round DL")
- TE04's 5 issues were confirmed.
  - e122 Ex4: the intro mentions a mask function that the code does not have.
  - e126 Ex3: the intro says two versions of order 5; the code has three.
  - e122 Ex3: the intro says "any `ETL_` variable", but the code reads only `ETL_BATCH_SIZE`.
  - e123 Ex5: the intro says progress is recorded per batch; the code only returns a counter.
  - e121 Ex1: the code prints `tangled loaded 6` while the table holds 5 rows.
- Each issue is labelled or explained in the note.
- New issue, **e118 Example 3 intro:** "a dashed line marks the rejection limit". The code draws `ax.axhline(110, …, label="expected volume")`, which is a volume reference at 110 rows, not a rejection limit. The note does not copy the error: it says "Reference line at 110 rows" and "a dashed reference line". [minor, source wording]

## Systemic converter pattern
- A "not N" contrast that ignores the table's own primary key (e124 "not 10", e125 "not 6"). When a caption contrasts a result with a naive rerun, check what the schema would actually do.

## Engine defects
- None new. The lanes and sequence wraps at 390 px are already listed (PARKED.md item 7).

## Limitations
- No screenshots, by owner rule. Visual verdicts rest on the static, PDF and DOM JSON and on reading the diagram specs. A rendering defect that only a screenshot could show (for example lane label wraps inside an SVG) was not checked.
- `npx tsc -b`, `klib:index` and `dual:status` were not run, per the round rules. The gate imports all 8 files and passed after the edits.
