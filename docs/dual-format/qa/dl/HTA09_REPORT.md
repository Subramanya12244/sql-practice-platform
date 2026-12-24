# QA report: daily-analyst-09 (round DL, Daily Lessons)

Reviewer label: HTA09. Date: 2026-12-24. Converter: TA09 (`qa/dl/TA09_CONVERTER.md`).

The review set had 8 Daily notes in `frontend/src/site/content/handwritten/day/`: a161, a162, a163, a164, a165, a167, a168, a169. They cover safe loading, source-to-target reconciliation, REST APIs, API JSON to a DataFrame, reporting automation, and the SQL, Excel / Power BI and statistics interview days.

**Result:**
- 5 notes are published: a162, a164, a165, a167, a168.
- 3 notes have changes requested on the content side: a161 (1 [minor]), a163 (2 [minor]), a169 (1 [minor]). Their visual side passed. Their status stays `review`.
- There are 4 [minor] defects and 0 [major] defects.
- TA09's six source issues are right. I checked each one, by running code where code was involved.
- The lead's DOM scan (`qa/tn/daily-analyst-09-visual-{desktop,mobile}.json`, 390 and 1280 px, light and dark) is clean for all 8 days: status 200, no overflow, no empty, clipped or overlapping SVGs, no heading skips, no contrast failures and no console errors.

Verdicts and notes are in each note's `review` field (reviewer `HTA09`). Each note has these lines, in order:
- a "Content:" line;
- one line per defect (a161, a163, a169 only);
- a "Visual (text evidence only, no screenshots):" line;
- a "DOM:" line with the lead's scan result.

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a161 Loading data safely | changes-requested | passed | review | 1 [minor] |
| a162 Source-to-target reconciliation | passed | passed | published | none |
| a163 REST API data for analysts | changes-requested | passed | review | 2 [minor] |
| a164 API JSON to a DataFrame and a report | passed | passed | published | none |
| a165 Reporting automation | passed | passed | published | none |
| a167 SQL interview practice | passed | passed | published | none |
| a168 Excel and Power BI interview practice | passed | passed | published | none |
| a169 Statistics and case interviews | changes-requested | passed | review | 1 [minor] |

## Defects (exact replacements for the lead)

1. **a161** [minor] content. Location: section `syntax`, the psycopg code block, `annotations` (`a161.ts:273`).
   - Wrong: `{ line: 5, note: "PostgreSQL drivers use `%s` placeholders." }`
   - Right: `{ line: 6, note: "PostgreSQL drivers use `%s` placeholders." }`
   - Why: line 5 of the block is the `INSERT INTO sales_orders (...)` column list. The `%s` placeholders are on line 6 (`"VALUES (%s, %s, %s, %s, %s) "`).
2. **a163** [minor] content. Location: section `rate-limits`, callout "Rate limit", `md` (`a163.ts:191`).
   - Wrong: `the examples handle seconds, section 17 handles both).`
   - Right: `the examples handle seconds, section 16 handles both).`
   - Why: section 17 is "Real-world applications". The Retry-After helper is section 16 ("Added check: Retry-After as seconds or a date"). The Daily review bullet of the same note already says section 16.
3. **a163** [minor] content. Location: section `example-5`, sequence diagram "Five pages of 25 in seven calls", node `ok7` (`a163.ts:435`).
   - Wrong: `label: "200: 120 rows"`
   - Right: `label: "200: page 5", sub: "20 rows; 120 in all"`
   - Why: call 7 returns page 5, which holds 20 rows. The node sits in the FakeAPI lane, so "120 rows" reads as one response of 120 rows. The 120 is the total collected.
4. **a169** [minor] content. Location: section `example-5`, the table after the output (`a169.ts:305`).
   - Wrong: `columns: ["step", "factor swapped", "effect"]`, with rows `["start", "last week", 93000]` and `["end", "this week", 80262]`
   - Right: `columns: ["step", "factor swapped", "value"]`, with rows `["start", "revenue last week", 93000]` and `["end", "revenue this week", 80262]`
   - Why: 93000 and 80262 are revenues, not effects. The column header contradicts those two rows. The three middle rows (-1860, -12152, 1274) stay as they are.

## Converter points for QA (each checked, not trusted)

- **Source issues (all 6 right):**
  1. a169 Example 5 says the effects add up "only in this sequential order". Re-running the added example, visitors-first gives conversion -12152 and aov-first gives conversion -12600. Both sum to -12738. The note teaches this correctly.
  2. a167 Example 4 "month-over-month". I queried the site's `northwind.sql` in PGlite: 1997 has orders only in months 02, 05, 08 and 11. The caption says `LAG` takes the previous row, and the added `generate_series` example fills the gaps.
  3. a162 Example 5. The intro mentions `EXCEPT`, but the printed code runs only the FULL OUTER JOIN. The added `EXCEPT` example covers it. It also explains why 1009 appears twice in a row-level `EXCEPT`.
  4. a165 Example 4 `*/15`. The printed output matches all four moments. The note says all four.
  5. a163 revision task (pages of 10, 25 items). The note says "up to 10 items, 25 in all".
  6. a161 `EXCLUDED` ("usually written") and a164 `120.50000000000001` (a generic float tail). Both are acceptable as worded.
- **omittedCode excerpts** (a163 lines 1 to 51, a165 lines 1 to 17, a168 lines 1 to 48). Each excerpt's line range and every annotation line were checked against the full printed block. All are right.
- **"Not run" labels.** psycopg (a161, a162), `requests` (a163 syntax block), cron (a165), Excel formulas and DAX (a168) are all labelled as not run.
  - DAX and Excel cannot be run. I checked them against documented semantics:
    - VLOOKUP with TRUE or the argument omitted is an approximate match on a sorted first column. XLOOKUP is an exact match by default.
    - A CALCULATE boolean filter replaces the existing filter on that column.
    - ALL removes filters. DIVIDE returns a blank when the denominator is zero.
- **Walkthroughs and annotations.** I checked every annotation line and every walkthrough range in all 8 notes with a script (`scratchpad/HTA09/lines.ts`).
  - The added examples have no overlapping ranges, no blank-line edges, and they cover the last statement.
  - Two annotation slips were found: defect 1 (a line off by one) and defect 2 (a wrong section reference). I found defect 2 with the cross-reference script `scratchpad/HTA09/xref.ts`.
- **Sequence diagrams.**
  - The a161 rollback order matches Example 2.
  - In a163, the offset repeat is right. The 7-call retry run is right (429 on calls 3 and 6, `waits: [2.0, 2.0]`) except for node `ok7` (defect 3).
- **a163 Example 5 jitter table.** Each jitter is the printed delay minus `2 ** n` (0.16, 0.08, 0.33, 0.04). This is correct, and the caption says so.
- **a168.** The `merge_asof` transform order (Ana, Ben, Cho, Eli, Dev) is the order before sorting, which is right. The ER dtypes come from `make_model`. "Named countries" in Example 6 means an inner merge, as the note says.
- **Headers and names.**
  - a162 `by_status` shows 3 of its 5 columns. The headers match the code, so this is not a defect.
  - a164 json_normalize transforms: the column names and order match what `json_normalize` returns.
  - a169 Example 5 table: defect 4.

## Checks run

- `TN_LABEL=daily-analyst-09 TN_IDS=... npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static: `broken`, `longLines` and `crowded` are empty on all 8 days.
  - PDF: 15 to 26 pages per day. No missing headings or code lines, no out-of-page text, overlaps or blank pages.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a16[1-57-9]"`: 64 passed. This includes the verbatim check and the runs of every added pglite and cpython example. I re-ran it after writing the review fields: 64 passed.
- Printed Python re-run with `./.venv-daily/bin/python -I`:
  - All `python run` blocks, plus the a165 openpyxl `python local` block, match their output blocks. This includes the a163 FakeAPI blocks, which use no network.
  - **Not re-run** (no network calls allowed): the a163 Example 6 local HTTP server and the `requests` / psycopg syntax blocks. I checked them from code and printed output only.
- Printed SQL re-run in PGlite: a161 Ex5, a162 Ex5, a164 Ex6, a165 Ex6, and all six a167 blocks on `public/data/northwind.sql`. All match.

## Limitations

- No screenshots (owner rule). The visual review used the static, PDF and DOM JSON and read the diagram specs.
- The DOM scan was read from the lead's JSON. A defect that only a screenshot could show would not appear in it.
- a163 Example 6 and its "Re-run here ... matches" caption could not be verified by running, because network calls were not allowed. The code and the printed output agree on the call count.

## Systemic converter patterns

- Section cross-references written before sections were renumbered (a163). A kicker check like `xref.ts` catches them.
- Summary tables that put totals into an "effect" column (a169).
- Diagram nodes that show the run total as if it were one response (a163).

## Engine defects

None new. Long tokens such as `FakeAPI(limit_every=3)` (22 characters, a163 sequence lane) and `DataFrame.to_sql(name, ...)` (a161 callout title) are under the 24-character label rule.
