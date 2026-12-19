# Theory-notes round TN (2026-12-19)

**Owner instruction (2026-12-19):** "Resume Theory Notes Conversion (127 Sources)". It authorises converting, reviewing and fixing the 127 not-started theory notes, plus local tests. It forbids:
- touching the 40 published notes;
- Daily Lessons and SQL Patterns;
- unrelated renderer changes;
- commit, push or deploy;
- **any screenshot or image capture**.

## Scope: exactly these 127 sources (status `pending` in `inventory.json`)
Each batch is an existing `batches.json` batch, limited to its not-started ids. Converter labels start with `T`; reviewer labels start with `H`, because the gate needs `/^H/`.

| Batch | Converter | Reviewer | n | refs (`note:<ref>`) |
|---|---|---|---|---|
| sql-note-01 | TS1 | HTS1 | 13 | constraints database-design date-time-functions indexes jsonb normalization primary-foreign-keys query-optimization string-functions temporary-tables transactions views avg |
| sql-note-02 | TS2 | HTS2 | 13 | conditional-aggregation count-case-when count filter-clause group-by having min-max sum cte-vs-subquery cte multiple-ctes recursive-cte case |
| sql-note-03 | TS3 | HTS3 | 13 | comparison-operators distinct intro-to-sql limit-offset logical-operators null-handling order-by select where cross-join full-outer-join inner-join join-cardinality |
| sql-note-04 | TS4 | HTS4 | 13 | join-vs-subquery left-join multiple-joins right-join self-join except intersect union-all union correlated-subqueries exists-not-exists in-not-in scalar-subqueries |
| sql-note-05 | TS5 | HTS5 | 13 | dense-rank first-value lag last-value lead moving-averages over partition-by rank ranking-within-groups row-number running-totals window-order-by |
| de-note-02 | TD2 | HTD2 | 9 | cloud-data-warehouses cloud-gcp-overview cloud-iam cloud-monitoring cloud-networking cloud-object-storage cloud-orchestration cloud-security dbt-deployment |
| de-note-03 | TD3 | HTD3 | 14 | dbt-documentation dbt-fundamentals dbt-incremental-models dbt-jinja dbt-macros dbt-models dbt-seeds dbt-snapshots dbt-sources dbt-tests elt-architecture etl-architecture etl-batch-processing etl-change-data-capture |
| de-note-04 | TD4 | HTD4 | 14 | etl-data-validation etl-error-handling etl-extraction etl-full-load etl-idempotency etl-incremental-load etl-loading etl-pipeline-monitoring etl-retries etl-streaming-fundamentals etl-transformation spark-actions spark-aggregations spark-architecture |
| de-note-05 | TD5 | HTD5 | 14 | spark-caching spark-dataframes spark-distributed-computing spark-driver-executors spark-joins spark-lazy-evaluation spark-partitioning spark-performance spark-rdd spark-shuffling spark-sql spark-transformations dwh-architecture dwh-data-marts |
| de-note-06 | TD6 | HTD6 | 11 | dwh-data-modelling dwh-dimension-tables dwh-fact-tables dwh-historical-data dwh-natural-keys dwh-oltp-vs-olap dwh-partitioning dwh-slowly-changing-dimensions dwh-snowflake-schema dwh-star-schema dwh-surrogate-keys |

**Totals:** SQL 65, Data Engineering 62, all 127. Printed sources are the `file` field of each record in `docs/dual-format/inventory.json`.

## File ownership
- **Converter:** only `frontend/src/site/content/handwritten/note/<ref>.ts` for the refs of its own batch, plus files in its scratch folder.
- **Reviewer:** only the `review` and `status` fields of its own batch's notes, plus `docs/dual-format/qa/tn/<label>_REPORT.md`.
- **Lead only:**
  - minor fixes;
  - `npm run klib:index` and `npm run dual:status`;
  - preview builds and the DOM visual run;
  - `SOURCE_ISSUES.md`, `PARKED.md` and the reports.
- **Nobody edits:**
  - the 40 published notes;
  - other note types;
  - renderer or engine code;
  - printed Markdown sources.

## No screenshots (applies to every agent)
- **Never:**
  - call `page.screenshot`, take a figure screenshot, or produce any PNG or other image file;
  - compare images;
  - open pages in a browser to look at them;
  - read or describe image files.
- **Allowed visual evidence, all of it text:**
  1. `src/test/dualQaStaticTn.test.ts` checks diagram id references (and fails on bad ones). It records label lines over 24 characters and diagrams over 12 nodes. Output: `qa/tn/<batch>-static.json`.
  2. `src/test/dualQaPdfTn.test.ts` renders the PDF and reads it back. It checks every heading, and the first and last line of every code string. It records out-of-page text, overlaps and blank pages. Output: `qa/tn/<batch>-pdf.json`.
  3. `e2e/dual-qa-tn.spec.ts` is a DOM-only Playwright scan. **The lead runs it once per batch** on the shared preview, at 390 and 1280 px, light and dark. Output: `qa/tn/<batch>-visual-{desktop,mobile}.json`. Reviewers read the JSON; they do not run a browser.
  4. Reading the diagram specs in the note's `.ts` source against the self-check rules below.
- **Limits:** a rendering defect that only a screenshot could confirm is recorded as a limitation in the note's review notes and in your report. It does not fail the note, and it never triggers screenshot QA.
- **How to run the two vitest checks:** `cd frontend && TN_LABEL=<batch> TN_IDS=note/a,note/b npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`.

## Converters (TS*, TD*)
Follow `docs/dual-format/CONVERTER_BRIEF.md`, with these overrides:
- **Scratch folder:** `/private/tmp/claude-501/s/307459877796/scratchpad/<label>/`.
- **Reference files:** match their depth and conventions. Do not copy their content.
  - Every batch: `frontend/src/site/content/handwritten/note/cloud-compute.ts`, which shows the note family structure.
  - SQL batches also use the published SQL lesson nearest to the topic, for PGlite examples and SQL diagrams: `lesson/joins.ts` for joins and set operators, `lesson/window-functions.ts` for window functions, and `lesson/group-by-having.ts` for aggregations and CTEs.
  - The lesson and the theory note are different sources with different ids. Convert the theory note's own text; never reuse the lesson's identity, title or route.
  - DE batches also use `note/airflow-scheduling.ts`.
- **Running examples:**
  - SQL: run with `run: "pglite"`, self-contained setup, real output.
  - Python (pandas, sqlalchemy): `run: "cpython"` with `./.venv-daily/bin/python -I`.
  - PySpark, dbt, Jinja, cloud CLIs, YAML and similar: `.venv-daily` has no pyspark, dbt, duckdb or boto3. Use `run: "none"` with an `outputNote`, and never present output as executed.
- **Identity:** keep `sourceId: "note:<ref>"` and the printed route. Never create a second id for a topic.
- **Diagrams:** draw only diagrams that teach. Use no decorative figures, and no notebook-background copy of the Markdown.
- **Status:** each note ends `status: "review"`, `review: { content: "pending", visual: "pending" }`. Never `published`.
- **Gates per note:**
  - `npx vitest run src/test/handwrittenNotes.test.ts -t "note:<ref>"`;
  - then the static check on your ids. Fix every `broken` entry, and shorten label lines over 24 characters unless the line is a code token that cannot be split.
- **Do not run:** `klib:index`, `dual:status`, preview builds, Playwright, or the full suite.
- **At the end:**
  - run `handwrittenNotes.test.ts` filtered to your ids, the static check and `npx tsc -b`;
  - write `docs/dual-format/qa/tn/<label>_CONVERTER.md` (one row per note, source issues, points for QA);
  - reply in 15 lines or fewer.
- **Context:** if context runs low, finish the current file cleanly and list the refs that remain.

## Reviewers (HTS*, HTD*)
Follow `docs/dual-format/QA_BRIEF.md` for the content review, and `REVIEW_ROUND_R.md` points 4 to 8 (minor/major tags, concurrency, token discipline, known source and engine issues). These overrides apply:
- **Visual review without screenshots** uses the four evidence sources above. Check:
  - every diagram spec for edge direction against the real control or data flow, node labels against what the code returns, and tones;
  - label length, and node count at 390 px;
  - walkthrough line numbers;
  - the DOM JSON for overflow, clipped text, contrast, headings and console errors;
  - the PDF JSON for missing headings, missing code lines, out-of-page text and blank pages.
- **Your runs:** the two vitest checks above. Do not run Playwright; the lead gives you the DOM JSON paths. Do not run `klib:index` or `dual:status`.
- **Verdicts:**
  - Pass both: `published`.
  - [minor] defects: set `changes-requested` and write exact "section / block | wrong | right" replacements. The lead fixes them, and a different reviewer re-checks.
  - [major] defects: `changes-requested`; the note stays `review`. It is not published in this round unless it is reworked and re-reviewed.
  - Never publish incomplete work.
- **At the end:** write `docs/dual-format/qa/tn/<label>_REPORT.md` and reply in 15 lines or fewer.

## Fix loop
1. Reviewers tag each defect [minor] or [major].
2. The lead applies [minor] fixes. Each fixed note gets its review fields reset to `pending` and a "lead: fixed …" note.
3. A fresh Sonnet re-check agent (`HX*`), not the lead, verifies the fixes and sets the verdict.
4. [major] notes stay in review with changes requested.
