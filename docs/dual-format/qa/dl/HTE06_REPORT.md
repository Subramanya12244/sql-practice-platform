# QA report: HTE06, batch daily-engineer-06 (round DL)

Reviewer label: HTE06. Converter: TE06. Date: 2026-12-24.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e136, e137, e138, e139, e140, e142, e143 and e144. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 6 days are published: e136, e138, e139, e142, e143, e144.
- 2 days have changes requested: e137 (2 defects) and e140 (2 defects). All 4 defects are content defects, and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE06`). Each day has a "Content:" line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e136 | source-to-target validation | passed | passed | published | none |
| e137 | reconciliation and tolerance rules | changes-requested | passed | review | 2 [minor] |
| e138 | testing pipelines with pytest | passed | passed | published | none |
| e139 | quality reports and alerts | passed | passed | published | none |
| e140 | GitHub workflows for pipelines | changes-requested | passed | review | 2 [minor] |
| e142 | OLTP, OLAP, warehouses, marts | passed | passed | published | none |
| e143 | normalisation and data modelling | passed | passed | published | none |
| e144 | dimensional modelling | passed | passed | published | none |

## Defects (for the lead to fix)

1. **e137** by-group / transform (`highlightRows`) | `highlightRows: [0, 2]` | `highlightRows: [0, 1, 2]` [minor]. The caption says per-group tolerances flag **all three** days, and 2026-01-06 (+50) is off too. Only two rows are highlighted.
2. **e137** by-group / transform caption | "Example 4's per-day totals and printed result. The grand difference is only 80; per-group tolerances flag **all three** days, including a day missing on one side." | "Example 4's per-day totals and printed result. Here `diff` is source minus target (Example 4's SQL), the opposite sign of the revision-note convention. The grand difference is only 80; per-group tolerances flag **all three** days, including a day missing on one side." [minor]. Example 4's SQL computes `COALESCE(s.total, 0) - COALESCE(t.total, 0)` (150 vs 180 prints -30). Examples 1, 3 and 5 use target minus source, and so does the glossary line "Difference: target minus source", copied from the revision notes. The source has this inconsistency and does not label it. Add it to SOURCE_ISSUES "## Round DL".
3. **e140** example-1 / margin (tone warning) | "Order of the two older subjects: `git log` sorts by commit time, newest first. In a script all commits share one second, so the tie can print `Strip dollar sign...` above `Add clean_amount` (one of our three runs did). With commits made seconds apart, the branch commit is newer and comes first." | "Order of the two older subjects: `git log` sorts by commit time, newest first. When all commits share one second, the usual case in a script, the tie keeps the printed order: `Add clean_amount` above `Strip dollar sign...`. If the branch commit lands in a later second (one of our three runs), or the commits are made seconds apart, it is newer and comes first." [minor]. Re-run with git 2.49.0: with every commit date fixed to the same second, 3 of 3 runs print `Add clean_amount` first, as the lesson does. With 1.2 s between the first commit and the branch commit, `Strip dollar sign in clean_amount` prints first. A tie never prints Strip first.
4. **e140** example-1 / callout "How today's examples run" | "Examples 1 and 2 are `bash` in a throwaway folder and print no commit hashes. The workflow cannot run here, so Examples 3 to 5 simulate its rules in Python." | "Examples 1 and 2 are `bash` in a throwaway folder and print no commit hashes. The workflow cannot run here, so Examples 4 and 5 simulate it in Python; Example 3 writes the branch-protection merge rules as a function." [minor]. The source says "Examples 4 and 5 simulate its rules in Python". Example 3 models branch protection, which is a repository setting and not part of the workflow file.

## Converter points checked (TE06_CONVERTER.md)

- **e137 Example 4 says 100, data gives 80:** confirmed. Grand totals are 290.00 and 210.00. The note's new PGlite example re-runs to `290.00 | 210.00 | 80.00`, and its walkthrough labels the printed 100 as a source error. Correctly handled.
- **e140 Example 1 `git log` order is unstable:** the source issue is real (see defect 3), but the note's margin gets the cause backwards. The printed output is right for same-second commits.
- **e143 2NF loses `customer_city`:** confirmed in the source text. The callout "Where the city sits after 2NF" labels it and gives the right reading. Correctly handled.
- **e137 compensated `sum`:** confirmed on the venv's Python: `sum([0.1] * 10) == 1.0` prints `1.0 True`.
- **ASCII diagrams (e142 fence 0, e143 fence 0, e144 fence 1):** each is listed in `omittedCode` with a reason. The redraws match the source:
  - e142 architecture: the same sources, pipelines, warehouse, marts and consumers. The consumers are merged into one node.
  - e143 `er`: keys and relations match the ASCII crow's feet and the Example 4 DDL (`cust` PK `customer_name`; `sale_order` FK to `cust`; `sale_line` composite PK `(order_id, product)` with FKs to `sale_order` and `prod`).
  - e144 `er`: matches the DDL, including the `dim_customer` SCD columns given as a note, and the three N:1 relations.
- **e139 walkthrough fix:** the `FILTER` example's ranges are [2,2], [3,3], [4,5]. They reach `FROM orders;` and do not overlap.
- **pytest and git re-runs:** done again in `/private/tmp/claude-501/s/368201077008/scratchpad/HTE06/`. All 3 e138 pytest blocks match (pytest from `.venv-daily`). Both e140 git blocks match (git 2.49.0, identity from environment variables).
- **e138 claim "plain `INSERT` fails the rerun test with a primary-key error":** verified. With `INSERT OR REPLACE` changed to `INSERT`, the output is `FAILED test_pipeline.py::test_rerun_is_idempotent - sqlite3.IntegrityError: UNIQUE constraint failed: orders_clean.order_id` and `1 failed, 1 passed`.
- **e144 Example 3 summed table:** confirmed. The rows sum to 32 and 28 lines, 125000 and 121500 cents. These equal Example 2's monthly `amount_cents`.

## Checks run

- **Verbatim:** all 92 `SRC` entries equal the source fences, byte for byte, in order (script over the esbuild-loaded notes).
- **Source outputs re-run:**
  - 19 of 19 `python run` blocks match (`./.venv-daily/bin/python -I`, temporary cwd).
  - 17 of 17 `sql run` blocks match (PGlite, fresh database per block).
  - 3 of 3 pytest blocks and 2 of 2 git blocks match.
- **New examples re-run:** 10 of 10 reproduce the note's output exactly. These are 8 PGlite (each with its own `setup`) and 2 CPython, among them e138's pytest subprocess example (`exit 5 | no tests ran`, `exit 1 | 1 failed`).
- **Mechanical line checks, every annotated block and walkthrough:**
  - no annotation is out of range or on a blank line;
  - no walkthrough range overlaps another, starts or ends on a blank line, or misses the last non-blank line.
  - Annotation meanings were also read against the code, line by line.
- **Diagram specs read:**
  - Edge direction and labels: e137 waterfall, e140 history (parent 1 and parent 2), e139 state edges, e143 dependency edges and tones.
  - Node labels against printed values: e136 gap 7680 = 7500 + 180; e136 Example 5's 40 = −45 + 5.
  - Highlight indices are 0-based (`vnotes/pdf/doc.ts`). Every highlight was checked against its rows.
- **Compare side titles:** no token over 16 characters (no overflow risk at 390 px).
- **Static check** (`dualQaStaticTn`, `TN_LABEL=daily-engineer-06`): 0 broken, 0 long label lines, 0 crowded diagrams on all 8 days.
- **PDF check** (`dualQaPdfTn`): 15 to 18 pages per day; 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank pages. Result: 18 tests passed.
- **Gate:** `handwrittenNotes.test.ts -t "day:e1(3[6-9]|4[0234])"`: 68 passed before the review.
- **DOM JSON:** missing. `qa/tn/daily-engineer-06-visual-{desktop,mobile}.json` and `qa/dl/daily-engineer-06-visual-*` did not exist at the start, and still did not exist after an 8-minute wait at the end. This is a **limitation**: overflow, clipping, contrast, heading order and console errors at 390 px and 1280 px were not checked. The visual verdicts rest on the static check, the PDF check and a reading of every diagram spec. Each day's review notes record the limitation. When the JSON arrives, the lead or a re-check agent should read it for these 8 days.
- **Gate re-run after the review fields were written:** 68 passed.

## Observations (no defect)

- e138 "Pure core" architecture diagram: the group `edges: integration tests` holds both `read CSV / API` (first node) and `write table` (last node). The desc says integration tests run the whole chain. Whether the group box renders cleanly around non-adjacent nodes at 390 px can be confirmed only with a screenshot. Recorded as a limitation, not a defect.
- e143 source, Example 6 intro: "The first query reads through the junction table. The second builds the denormalised... shape". The block has only one query. The note does not repeat the claim. For SOURCE_ISSUES only.
- e142 architecture diagram has 9 nodes in 3 groups (under the 12-node limit). The static check records no crowding.

## Systemic converter patterns

None new. TE06's conversions are precise. Both content defects come from summarising a source sentence: a sign convention that changes between examples, and a reproducibility margin whose stated cause was not tested.
