# QA report: daily-common-08 (round DL, Daily Lessons)

Reviewer label: HTC08. Date: 2026-12-24. Converter: TC08 (`qa/dl/TC08_CONVERTER.md`).

The review set had 8 Daily notes in `frontend/src/site/content/handwritten/day/`: d058 to d060 (SQL: EXPLAIN, optimisation, transactions and views), d061 and d062 (pytest), d063 to d065 (NumPy).

**Result:**
- 7 notes are published: d058, d060, d061, d062, d063, d064 and d065.
- 1 note has changes requested: d059. It has one [minor] content defect (one comparison cell). Its status stays `review`.
- There are 0 [major] defects.
- There is one limitation. The lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Each note's `review` field holds the verdict and notes (reviewer `HTC08`). Each note has a "Content:" line, a "Visual (text evidence only):" line and a limitation line. d059 also has a defect line in the form "section / block | wrong | right".

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| d058 EXPLAIN, EXPLAIN ANALYZE, plan nodes | passed | passed | published | none |
| d059 sargable predicates, SELECT *, NOT EXISTS | changes-requested | passed | review | [minor] one comparison cell |
| d060 transactions, ACID, views, materialised views | passed | passed | published | none |
| d061 assert, pytest discovery, pytest.raises | passed | passed | published | none |
| d062 fixtures, parametrize, tmp_path, mocking | passed | passed | published | none |
| d063 ndarray creation, shape, dtype, reshape | passed | passed | published | none |
| d064 indexing, slicing, masks, views and copies | passed | passed | published | none |
| d065 vectorisation, ufuncs, broadcasting | passed | passed | published | none |

## Defects ([minor], for the lead to fix; a different reviewer re-checks)

1. **d059** `subqueries`, comparison "Subquery forms and their plans", row `` `NOT IN (SELECT ...)` ``, cell 1 ("Planned as"):
   - wrong: ``"`Seq Scan` with a hashed subplan in the filter; cannot become a join"``
   - right: ``"usually a hashed subplan in the filter of a `Seq Scan`; the planner cannot turn it into a join"``
   - Why: `daily/days/d059.md:27` says NOT IN is "usually planned as a hashed subplan". PostgreSQL uses a plain (non-hashed) SubPlan when it does not expect the subquery result to fit in memory. Without "usually", the cell says more than the source supports. The Northwind plan itself is right: PGlite prints `Seq Scan on customers c` with `Filter: (NOT (ANY (... (hashed SubPlan 1).col1 ...)))`.

## Source issues (for `SOURCE_ISSUES.md`, "## Round DL")
I re-checked TC08's three source issues and confirmed all three. I found no new ones.
1. `d065.md:243`: the lesson quotes `math.sqrt` on an array as "only length-1 arrays can be converted". In NumPy 2.5.5 the message is `TypeError: only 0-dimensional arrays can be converted to Python scalars`, and a one-element array raises it too. The note uses the verified message and names the older wording, so the printed error is corrected and labelled.
2. `d064.md:279`: the check "1 after the copy edit" is true only if `a` is rebuilt first. The note's step text and solution rebuild `a` and say so. I re-ran the solution and got `100` then `1`.
3. d063, the browser Python's `int32` default: this cannot be re-run without a browser. The note labels it as the lesson's statement.

## Converter points, checked
- **Run "none" revision solutions:**
  - SQL (d058, d059, d060): I re-ran each one in PGlite on Northwind. Every summary matches:
    - d058: Hash Join; Nested Loop with Index Scan `orders_pkey` and Bitmap Heap Scan on `order_details_pkey`; 50 rows = count 50.
    - d059: `9 | 9`; Index Scan using `orders_order_date_idx`.
    - d060: 8 categories × 3 rows, max rank 3.
  - pytest (d061, d062): I re-ran both in scratch with pytest 9.2.0. The pass lines and the failure lines after the threshold change are identical. Example: `FAILED test_classify.py::test_classify_bands[15-warm] - AssertionError: asser...`, `1 failed, 10 passed`.
- **d060 aborted-transaction sequence:** I sent the statements one at a time in PGlite. Both quoted error messages and the final balance 100 are identical.
- **d062 "Patch where the name is looked up" (`types.ModuleType` + `exec`):**
  - The output is correct: 10.0, 20.0, 10.0.
  - Readability: the `exec` strings are unusual for a learner. The first walkthrough step explains that the two in-memory modules stand in for two files, and which line imitates `from rates import get_rate`. I judge it acceptable, not a defect.
- **d058 example title (changed on resume), "Many rows match: a Bitmap Heap Scan":** the title matches the content and the output. 500 of 5,000 rows match `s3`. The three side runs in the walkthrough are confirmed: Index Scan `readings_pkey`, Index Only Scan, and Seq Scan + Filter once the index is dropped.
- **d058 Merge Join example:** it uses the planner switches and is labelled "for experiments only". The output is identical.
- **Composite `transform` pictures** (d058, d059, d060, d063): each one uses only printed values, and its caption says which examples they come from.
- **Long code labels at 390 px:**
  - The d065 compare side title `a * b is a matrix product` contains spaces, so it can wrap.
  - d064 has long array names, for example `a = np.array([10, 20, 30, 40, 50])` (34 characters). Only the DOM scan can confirm whether they fit at 390 px (see Limitations).
  - No comparison column title is a long unbreakable token.

## Checks run (all real output)
- **Static and PDF checks:** `TN_LABEL=daily-common-08 TN_IDS=day/d058,...,day/d065 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 2 files, 18 tests passed.
  - Static JSON for all 8 days: 0 broken, 0 long label lines, 0 crowded. Drawn diagrams per day: 6, 4, 4, 5, 4, 13, 19, 21.
  - PDF JSON for all 8 days: 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank pages.
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d05[89]|day:d06[0-5]"`: 112 passed, before and after the review fields were written. After the edits this includes the "published only after independent QA" test.
- **SQL:** a fresh PGlite 0.5.10 on `public/data/northwind.sql`, each Northwind block in BEGIN..ROLLBACK. I ran every printed SQL output of d058 to d060, every pglite example of the sheets, the plan claims in walkthroughs and captions, and the run "none" solutions. Plan claims are compared with what PGlite (PostgreSQL 18 based) prints:
  - d059 Example 1 has the `Disabled: true` line, as in the lesson.
  - The cost and width numbers in d058 Examples 1 and 6 are the lesson's browser numbers. They reproduce on a fresh load, and the note labels them as version-dependent.
- **Python:** `./.venv-daily/bin/python -I` (Python 3.14.6, NumPy 2.5.5).
  - Every printed `python run` source example of d060 to d065 reproduces exactly (19 of 19).
  - Every cpython example of the sheets matches its stated output.
- **pytest:** every bash/pytest source example of d061 (Examples 2 to 6) and d062 (Examples 1 to 4 and 6), plus both revision solutions. Each ran in fresh folders under `scratchpad/HTC08/p61` and `p62`, with the printed `sed`/`grep` filters. All outputs are identical.
- **Walkthroughs and annotations:** I checked every walkthrough range and every annotation line number against its code block. I found no overlaps, no ranges running onto blank lines and no missing last statements.
- **Diagram specs:** I checked edge directions and labels against the control or data flow, tones against content, and node counts (at most 7 per diagram).

## Limitations
- The lead's DOM scan JSON, `qa/tn/daily-common-08-visual-desktop.json` and `-visual-mobile.json`, was missing when I reached the visual review. It was still missing at the end of the review (checked three times). So I could not check overflow, clipping, contrast, heading order or console errors at 390 and 1280 px. This includes the long array names of d064.
- The visual verdicts rest on the static JSON, the PDF JSON and my reading of the specs. When the scan exists, the lead should look at it for this batch.
- No screenshots, image files, browser or Playwright were used.

## Systemic notes for converters
- State a plan shape as general only when the source does. "Usually", "often" and "in some configurations" carry meaning in planner text (the d059 defect).
- The batch is otherwise clean. Every run "none" output is a real, labelled run, and every printed error is either verified or labelled.
