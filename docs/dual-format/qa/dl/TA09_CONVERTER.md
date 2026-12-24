# TA09 converter report: daily-analyst-09 (round DL, 2026-12-23/24)

Batch: `day:a161 a162 a163 a164 a165 a167 a168 a169` (DE loading and reconciliation, APIs, JSON, reporting automation, SQL / Excel-Power BI / statistics interviews). All eight files were new; none existed from an interrupted run. Every file ends `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TA09"`.

Files: `frontend/src/site/content/handwritten/day/<ref>.ts`. The scripts live in `/private/tmp/claude-501/s/368201077008/scratchpad/TA09/`:
- `extract.mjs` builds the verbatim `SRC` array from each source's fences, so source code is never retyped.
- `verify.mjs` re-runs the printed Python blocks.
- `pg.mjs` runs SQL in PGlite.
- `assemble.sh` joins the `SRC` array and the hand-written body into the note.

## Gates (run at the end)
- `handwrittenNotes.test.ts -t "day:a16[1-9]"`: 64 passed, 0 failed.
- Static check `TN_LABEL=daily-analyst-09` on all 8 ids: 9 passed. Every day has `broken: []`, `longLines: []` and `crowded: []`. One label over 24 characters in a161 was shortened earlier.
- `npx tsc -b`: exit 0, no errors.
- **Printed code re-run.** Every `python run` / `python local` block of the 8 sources was run with `./.venv-daily/bin/python -I`, and each stdout matches its `output` block. That includes a163 Example 6 (a local HTTP server on 127.0.0.1) and a165 Example 5 (openpyxl).
- **Printed SQL re-run.** Every `sql run` block was run in PGlite and matches its `output` block. a167 used the site's `public/data/northwind.sql` as setup.
- **Walkthroughs.** A one-off script checked every added example's walkthrough: no overlap, no blank-line edges, last statement covered. All 8 examples passed. Note: the script ran from a temporary file `src/test/zz-ta09-wt.test.ts`, deleted at once; nothing else outside my files was written.

## Per day
| Day | Sections | Drawn (static) / visual blocks | Source code verbatim (+ excerpts) | New examples | Omitted headings |
|---|---|---|---|---|---|
| a161 Loading safely (to_sql, constraints, transactions, upsert) | 20 | 9 / 16 | 15/15 | 1 cpython: index=False vs default index column | none |
| a162 Source-to-target reconciliation | 18 | 7 / 11 | 15/15 | 1 pglite: EXCEPT in both directions | none |
| a163 REST APIs (HTTP, keys, pagination, retries) | 19 | 6 / 13 | 10/14 (+4 excerpts) | 1 cpython: Retry-After as seconds or HTTP date | none |
| a164 API JSON to DataFrame and report | 18 | 11 / 15 | 14/14 | 1 cpython: fan-out when order totals are merged onto lines | none |
| a165 Reporting automation (params, CSV, cron, Excel) | 16 | 6 / 11 | 14/15 (+1 excerpt) | 1 cpython: CSV by string joining breaks on a comma | none |
| a167 SQL interview practice | 17 | 6 / 11 | 13/13 | 2 pglite: integer division + COUNT(col); calendar-month gaps before LAG | none |
| a168 Excel and Power BI interview practice | 18 | 10 / 15 | 10/14 (+4 excerpts) | 0 (Excel/DAX shown as printed text, not executed) | none |
| a169 Statistics and case interviews | 16 | 4 / 9 | 11/11 | 1 cpython: decomposition in two orders | none |

- **Code kept.** Each `omittedCode` entry repeats a preamble of an earlier block unchanged:
  - a163: the `FakeResponse`/`FakeAPI` lines 1 to 51;
  - a165: `make_db` lines 1 to 17;
  - a168: `make_model`/`revenue_table` lines 1 to 48.

  Each such block's own lines appear as a contiguous verbatim excerpt, sliced from `SRC` in code, with a caption naming the lines.
- **Run "none" content.** Non-executable printed code is shown as printed with a caption saying it was not run: psycopg/requests (needs servers or keys), cron text, Excel formulas and DAX.
- **Headings.** Every `##`/`###` heading is covered. "Key takeaways" sits in Daily review and in the takeaways card (the a108 convention). Two added sections have `covers: []`: a161 §17 and a163 §16 (added checks), plus a167's Northwind ER section.

## Source issues (for SOURCE_ISSUES.md "## Round DL")
1. **a169 Example 5 prose** says the three effects "sum to the total change only in this sequential order". Any sequential substitution order telescopes to the same total; only the split between factors changes.
   - Verified: visitors-first gives conversion -12152; aov-first gives -12600. Both sum to -12738.
   - The sheet teaches the verified behaviour, with an added example.
2. **a167 Example 4** is called month-over-month, but the site's Northwind has 1997 orders only in months 02, 05, 08 and 11. `LAG` therefore compares with the previous month *present*, three months earlier.
   - The output is correct for the query. The sheet says this, and adds a verified generate_series example that fills the gaps.
3. **a162 Example 5 intro** says "EXCEPT in both directions finds the keys", but the block runs only the FULL OUTER JOIN.
   - An added PGlite example shows EXCEPT both ways. It also shows that a row-level EXCEPT mixes extra rows with changed ones (1009 appears twice).
4. **a165 Example 4 prose** says `*/15` "matches 06:00 and 06:15". The printed output shows it matches all four test times (minutes 0, 15, 30, 0). The sheet states the four.
5. **a163 Revision task** says "canned pages of 10 items ... total_pages 3 ... end with 25 items". That works only if the last page has 5 items. The sheet says "pages of up to 10 items, 25 in all".
6. **Minor wording (not changed):**
   - a161 revision notes say "PostgreSQL writes `EXCLUDED`". Unquoted names are case-insensitive, so `excluded` works too; the sheet says "usually written".
   - a164's mistake example `120.50000000000001` is not what 12050/100 gives (120.5). The sheet keeps it as a generic float-tail example.

## Points for QA
- **Sequence diagrams.** Check edge order against the code:
  - a161 transaction rollback (Example 2 batch);
  - a163 the offset repeat, and the 7-call retry run (429s on calls 3 and 6, matching the output `calls: 7 waits: [2.0, 2.0]`).
- **a163 Example 5 jitter table.** Jitter is derived as printed delay minus `2 ** n`, from rounded output; the caption says so.
- **a168.**
  - The ER types come from `make_model` dtypes (run). The `merge_asof` transform output order is by sales (Ana, Ben, Cho, Eli, Dev), as `merge_asof` returns before `sort_values("rep")`.
  - Example 6: "named countries" = inner merge. In Power BI the orphans show under a blank member, as the source says.
- **a167.** Example 3's transform includes an elided "(next product)" row marked as an excerpt.
- **a164.** The records-to-DataFrame and nested transforms are conceptual excerpts of the lesson data. Their column headers match what `json_normalize` returns (the lines table includes `unit_price_cents`).
- **Visual review.** Not possible without screenshots (owner rule). The DOM and PDF JSON from the lead are the evidence.

## Not converted
None: all 8 days converted.
