# TE05 converter report: daily-engineer-05 (round DL)

Converter: TE05. Batch: `daily-engineer-05`, 8 data-engineering days. Reviewer: HTE05.
Files written: `frontend/src/site/content/handwritten/day/{e127,e128,e129,e130,e132,e133,e134,e135}.ts`. None of them existed at the start, so nothing was resumed.
Every day has `author: "TE05"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`, `sourceId: "day:<ref>"`, and sourceHash = sha1(source)[0:12].
The `SRC` arrays at the top of each file were generated from the printed Markdown by a scratch script (`/private/tmp/claude-501/s/368201077008/scratchpad/TE05/tool.mjs`), so the source code is byte-for-byte verbatim.

## Gates (real output)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e1(27|28|29|30|32|33|34|35)"`: 66 passed.
- `TN_LABEL=daily-engineer-05 TN_IDS=day/e127,...,day/e135 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed. In `qa/tn/daily-engineer-05-static.json` all 8 days have 0 broken, 0 long lines and 0 crowded. Earlier runs flagged 3 long labels (1 in e128, 2 in e129), and they were shortened.
- `npx tsc -b`: no errors printed (empty output).
- Not run (per brief): PDF check, klib:index, dual:status, builds, Playwright, full suite.

## Per day

| Day | Title | Sections | Drawn (static) | Visual blocks | Source code kept | New examples | Omitted |
|---|---|---|---|---|---|---|---|
| e127 | Change data capture | 16 | 8 | 12 | 12/12 | 1 cpython (replay out of order resurrects a deleted row; a delete of a missing key is harmless) | none |
| e128 | Late data and backfills | 17 | 8 | 16 | 12/12 | 1 pglite (a correction removes a row: upsert keeps it, delete + insert removes it) | none |
| e129 | Error handling, retries and logging | 16 | 9 | 13 | 11/11 | 1 cpython (logger with no handler: INFO dropped, WARNING goes to stderr) | none |
| e130 | Pipeline monitoring | 16 | 7 | 13 | 12/12 | 1 pglite (throughput plus ratios to the `percentile_cont` median of runs 1 to 4) | none |
| e132 | Data quality dimensions | 16 | 6 | 14 | 13/13 | 1 cpython (placeholders `N/A`, `" "`, `-1` inflate completeness 0.83 vs 0.33) | none |
| e133 | Validation rules in pandas | 15 | 5 | 12 | 11/11 | 1 cpython (a rule test that catches the NaN trap in a range rule) | none |
| e134 | Schema checks and data contracts | 17 | 6 | 12 | 14/14 | 1 cpython (drift report: added, removed, retyped columns and new status values) | none |
| e135 | SQL quality checks and constraints | 17 | 5 | 13 | 13/13 | 2 pglite (`NOT IN` with a NULL in the subquery finds 0 orphans while `NOT EXISTS` finds 1; dedupe-then-filter vs filter-then-dedupe) | none |

Section counts include the opening objectives section. Every `##`/`###` heading is covered by a section, so no `omitted` and no `omittedCode` entries. "Key takeaways", "Common mistakes" and "Revision notes" are covered by the Daily review section (wrong/right compare plus a glossary), and the takeaways card restates the key takeaways, as in the reference days e098 and e114.

## Verification of source code
- I ran every `python run` block with `./.venv-daily/bin/python -I` and compared it with its printed `output` block. All match: e127 4, e128 4, e129 5, e130 4, e132 6, e133 5, e134 5, e135 1.
- I ran every `sql run` block on PGlite and compared it in the printed `col | col` form. All match: e127 1, e128 1, e130 1, e135 5.
- e134 Example 6 is `python local` (pydantic). pydantic is installed in `.venv-daily`, so I re-ran it there, and it matches the printed output.
- Captions on source outputs say "Output shown in the lesson (re-run here: same output)".
- Values shown in diagrams and tables come only from printed output, or follow directly from the code. Captions say which, e.g. the e127 Example 4 checkpoint 3 and the e133 Example 4 critical rows.
- I checked every code annotation and every example walkthrough against the line it names with a script (`lines.ts` in scratch). There are no overlaps, no ranges that start or end on blank lines, and the last statement is covered.

## Source issues (for SOURCE_ISSUES.md "## Round DL")
1. **e132 "Why quality needs words"** [minor, factual]: the sample finding says "one status is outside the allowed list (90 percent valid)". The running example has 2 invalid statuses (`shipped`, `PAID`), so validity is 80% (Example 2 prints `status allowed: 80% valid`). The sheet uses the verified numbers.
2. **e135 Example 3** [minor, wording plus a lost row]: the prose says the cleanup "quarantines nothing here but fixes the data to be valid". In fact lines 8 to 10 **delete** 5 order rows, and only orders 10 and 11 remain. The dedupe runs before the validity filter: it keeps the first order 15 (amount NULL) and the filter then deletes it, so the valid `(15, 1, 8.00)` row is lost too. Verified on PGlite, and the new pglite example shows that filter-then-dedupe keeps `15: 8.00`. The sheet states this in a warning callout.
3. **e128 Example 3 intro** [minor, imprecise]: "Orders for 2 March are loaded by the 4 March run" holds only for the windowed run. With no window, 2 March is never loaded at all, as the printed `no window` line shows. The sheet's compare says so.
4. **e132 Example 6 vs Example 3** [note]: the uniqueness rate is 0.9 in Example 3 (distinct keys / rows) but 0.80 in the Example 6 scorecard (rows sharing a key). The lesson names both measures. The sheet notes which one the scorecard uses. Example 6's status-validity row counts `~isin` over all rows, which would count a missing status as invalid. This has no effect here, because no status is missing.
5. **e133** [note]: the takeaway "let missing values pass range **and set** rules" is not applied to the status rule (`isin` fails NaN). It has no effect on the data (no missing statuses). Not changed.

## Points for QA (HTE05)
- e129 "Structured logging": the free-text vs JSON comparison is two single-line `code` blocks (not inside a compare), so the long JSON line does not overflow a half-width column at 390 px.
- e127 diagram "Two blind spots of a watermark poll": the `del → p2` edge (dashed, "invisible") marks a delete that poll 2 cannot see. It is not a data flow.
- e128 misconception grid and Daily review add "(with a primary key, the rerun fails instead)" to the source's "append doubles the data". Every example table here has a primary key.
- e130 Example 1 dataframe and Example 5 transform columns follow the printed headers. The `latest_run` column is left out of the Example 5 transform and the caption says so.
- e132 running-example dataframe shortens `updated_at` to `MM-DD hh:mm`, and the caption says so. The highlighted cells are the planted defects.
- e135: the "CHECK accepts NULL" diagram has two separate paths from the NULL row (CHECK alone → accepted; with NOT NULL → rejected). The tones are warning for accepted and result for rejected, because rejecting is the desired outcome.
- Sequence diagram in e129 Example 5 (`kind: "sequence"`, lanes run / extract() / log): node order follows the printed log order.

## Not converted
None. All 8 days are written and gated.
