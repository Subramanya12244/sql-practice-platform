# TA08 converter report: daily-analyst-08 (round DL)

Batch: `day:a152 a153 a154 a155 a157 a158 a159 a160` (analytics, SQL from Python, Excel to PostgreSQL). All 8 converted from scratch (no files existed). Each ends `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TA08"`.

## Gates (all run, real results)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a15[2-9]|day:a160"`: 64 passed (8 tests per note), 0 failed.
- `TN_LABEL=daily-analyst-08 TN_IDS=day/a152,...,day/a160 npx vitest run src/test/dualQaStaticTn.test.ts`: passed; `qa/tn/daily-analyst-08-static.json` has 0 `broken`, 0 `longLines`, 0 `crowded` for all 8. Three label lines over 24 characters (a153 x2, a158 x1) were shortened.
- `npx tsc -b`: exit 0, no output.
- Every source `python run` block was re-run with `./.venv-daily/bin/python -I` and every `sql run` block on `public/data/northwind.sql` loaded into PGlite. All printed outputs are identical (script: `/private/tmp/claude-501/s/368201077008/scratchpad/TA08/verify.mjs`). The two `python local` blocks were also re-run: a157 Ex. 5 (SQLAlchemy 2.1.10) and a160 Ex. 4 (openpyxl). Both are identical, so their captions say "re-run here".
- Verbatim code: an esbuild-bundled check counted source fenced blocks found unchanged in `code`/`example` blocks. Every day carries **all** its blocks, so no `omittedCode` is needed.

## Per day

| Day | Sections | Visual blocks (drawn) | Code kept/total | New examples | Omitted |
|---|---|---|---|---|---|
| a152 Forecasting basics | 15 | 12 (7) | 9/9 | 1 cpython (MAE vs RMSE) | none |
| a153 Diagnose a revenue drop | 15 | 9 (5) | 10/10 | 1 pglite (COUNT(*) vs COUNT(DISTINCT) after a join) | none |
| a154 Customer segmentation | 15 | 10 (6) | 10/10 | 1 pglite (CASE order and the 365-day boundary) | none |
| a155 Campaign ROI | 16 | 9 (4) | 9/9 | 1 cpython (the 2 x 2 DiD table on the lesson's seeded data) | none |
| a157 SQL from Python | 17 | 11 (6) | 15/15 | 1 cpython (`("ana")` vs `("ana",)` binding error) | none |
| a158 SQL or pandas | 16 | 12 (7) | 11/11 | 1 cpython (median of chunk medians is not the median) | none |
| a159 Combined workflow | 15 | 9 (5) | 12/12 | 1 pglite (half-open range vs `<=` on a timestamp) | none |
| a160 Excel to DataFrame to PostgreSQL 1 | 17 | 10 (6) | 14/14 | 1 pglite (float8 vs numeric money) | none |

Every `##`/`###` heading is in a section's `covers`. "Key takeaways", "Common mistakes" and "Revision notes" are covered by the Daily review section (mistakes as bullets, revision notes as a glossary), following a108. The takeaways card carries the Key takeaways. The SQL `run` blocks need the Northwind dataset, so they are plain `code` blocks with "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)", not pglite examples.

## Source issues (for SOURCE_ISSUES.md, Round DL)
1. **a160, Common mistakes:** "`05/02/2025` is read as 5 May in one place and 2 May in another" is wrong. The two readings are 5 February and 2 May, as the source's own Understand section says. The note states the correct pair.
2. **a160, Syntax table:** `df.columns.str.strip().str.lower().str.replace(r"[^0-9a-z]+", "_", regex=True)` is described as "Cleaned header names", but it leaves edge underscores: `Amount (EUR)` becomes `amount_eur_` (checked in `.venv-daily`). The note keeps the row verbatim and adds a "Verified here" callout: add `.str.strip("_")`, as `clean_header` does.
3. **a152, Example 4 code comment:** "measured on the second and third training year" is wrong. The loop `range(24, 36)` measures errors only in the third training year, because the drift needs two prior years. The code is kept verbatim; the annotation states the actual behaviour.
4. **a155, decision rule:** the ROI section says "stop if even the optimistic case does not [cover the cost]". The Revision notes say "stop otherwise", which also stops when only the optimistic case covers the cost. The two statements of the rule are inconsistent. The note teaches the section's three-case rule and does not repeat "stop otherwise".
5. **a155, Example 1 (not an error):** prints `apparent uplift 6.5` beside rates 20.6 and 27.2. The difference is taken before rounding. The note's caption says so, so it does not read as an arithmetic slip.
6. **a158, Data volume (minor wording):** "Day 158 does not teach these tools" appears inside Day 158 itself. The note says "later days".

## Points for QA
- **Diagrams that carry real values** (provenance `real`): a152 range diagram (7.19, 122.3, 113.1 to 131.5, 11 of 12); a155 "three answers" diagram (6.5, 17.9, 4.7 points); a158 chunk diagram (997121.91). Check each number against the lesson output.
- **a153 hypothesis tree:** the verdicts on the nodes come from Examples 1 and 2. "fewer customers" and "ordering less often" have no verdict, because that branch is rejected one level up.
- **Derived values not printed in the lesson, each computed by running:**
  - a153 transform: revenue per line 556.3 and 415.4.
  - a159 trace: per-month values [110, 220, 330] and [121, 242, 363], with a caption that says they were computed here.
  - a159 fan-out transform: the join rows are shown without a guaranteed order.
- **a155 dataframe** of three cases orders the rows pessimistic, central, optimistic. The printed output orders them central, pessimistic, optimistic.
- **Nested flows:** a158 section 3 has two `flow` blocks nested inside a `compare`. Check their rendering at 390 px in the DOM scan.
- **Walkthroughs:** every new example's walkthrough was re-checked so that ranges never start on a blank line and the last range covers the final statement. This was the lead's mid-run note. Fixes applied: a153 [2, 4], a154 [5, 7], a155 [14, 16], a157 [10, 11].

## Not converted
None. All 8 days are done.
