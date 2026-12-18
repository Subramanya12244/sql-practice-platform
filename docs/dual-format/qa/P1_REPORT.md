# QA report: P1 (re-check of parked fixed notes)

Reviewer label in the notes: `HP1`. Set: the 37 fixed notes listed for R1, R2 and R3 in `PARKED.md` (Policy update, 2026-12-16). Result: **34 published, 3 changes-requested** (all [minor]). The verdicts are written in each note's `review` and `status` fields. Earlier review notes are kept, and the HP1 notes are appended after them.

## Checks run
- **Content.** For each note I read the recorded defects and the fixer's "fixed" line, then the changed blocks next to the printed source (mind-map JSON, linked notes, daily lessons, Airflow notes and SQL guides).
  - spark-track, sql-roadmap, subqueries-ctes, warehousing-track and window-functions: H2r had both reviewed and fixed these, so I reviewed each one fully and independently.
  - Tree walks confirmed the node and leaf counts for aggregation, subqueries-ctes, spark-track, sql-roadmap, warehousing-track and window-functions.
  - A script checked every glossary note link and question link against the JSON. All 117 terms match.
- **SQL.** I re-ran checks in PGlite on `northwind.sql`, one instance per process.
  - exists-vs-in: `reports_to` is 2 for Nancy, and NULL only for Andrew.
  - right-join chain: 91 customers, 89 after step 1 (FISSA and PARIS drop out), 89 after step 2.
- **Python.** Run in `.venv-daily` (CPython 3.14.6). For the d010 `unhashable` message, I also checked the site's Pyodide version (0.29, which is Python 3.13).
- **Examples.** `npx vitest run src/test/handwrittenNotes.test.ts -t "<37 sourceIds>"`: 406 passed, before and after the verdicts. This gate executes the pglite and cpython examples, and it covers the X3 gate. `npx tsc -b` is clean.
- **Visual.**
  - Preview build: one build, `DF_DIST=dist-site-p1 VITE_DF_DUAL_PREVIEW=1`, 1987 pages. Served with `serve-dist.mjs` on port 4417. The server has stopped.
  - Playwright scan: `e2e/dual-qa-p1.spec.ts`, copied from the h5r spec, at 1280 and 390 px, light and dark, with reduced motion. Each pass recorded 74/74 pages and 0 findings (`qa/p1-visual-desktop.json`, `qa/p1-visual-mobile.json`).
    - Desktop: the first attempt was marked failed with no assertion in its JSON. The retry passed.
    - Mobile: the run was interrupted during its retry. The JSON from the first attempt is complete.
  - Screenshots: `qa/screens/P1/`. I inspected the changed figures myself.
- **PDF.** `src/test/dualQaPdfP1.test.ts`: 37/37 render, with every heading present (`qa/p1-pdf.json`). The only finding is the known "BY" × "." false positive in aggregation. I rasterised the changed pages for cloud-track, venv, connections, d017, d022 and right-join and looked at them.

## Verdicts

| Note | Content | Visual | Status | Notes |
|---|---|---|---|---|
| map:aggregation | passed | passed | published | 26 nodes / 20 leaves verified |
| map:cloud-track | passed | passed | published | Edge labels are visible now. "Orchestrato/r" splits at 390 px: engine issue |
| map:dbt-track | passed | passed | published | |
| map:etl-track | passed | passed | published | |
| map:indexing-optimization | passed | passed | published | |
| map:joins | passed | passed | published | |
| map:postgresql-fundamentals | passed | passed | published | |
| map:python-track | passed | passed | published | |
| map:spark-track | passed | passed | published | Full review. Nit: "one job per action" in the glossary vs "at least one" in the flow |
| map:sql-roadmap | passed | passed | published | Full review. Nit: Subqueries conceptmap links Correlated and Recursive only through learn-first edges. Group frames show their family |
| map:subqueries-ctes | passed | passed | published | Full review |
| map:warehousing-track | passed | passed | published | Full review. Nit: learn-first edges replace parent edges in the Dimensional and History conceptmaps. Group frames render |
| map:window-functions | passed | passed | published | Full review. Nit: Gaps hangs only from LAG |
| guide:exists-vs-in | passed | passed | published | |
| day:d010 | passed | passed | published | The `unhashable type: 'list'` nit does not block (see below) |
| day:d014 | passed | passed | published | |
| day:d017 | **changes-requested** | passed | review | [minor], see below |
| day:d018 | passed | passed | published | |
| day:d019 | passed | passed | published | |
| day:d022 | **changes-requested** | passed | review | [minor], see below |
| day:d024 | passed | passed | published | |
| day:d025 | passed | passed | published | No header on the label column: engine B2s 5 |
| note:python-loops | passed | passed | published | |
| note:python-modules-packages | passed | passed | published | |
| note:python-oop | passed | passed | published | |
| note:python-regex | passed | passed | published | |
| note:python-virtual-environments | passed | passed | published | "sys.base_prefi/x" splits at 390 px: engine issue |
| note:airflow-backfilling | passed | passed | published | |
| note:airflow-connections | passed | **changes-requested** | review | [minor], see below |
| note:airflow-dependencies | passed | passed | published | |
| note:airflow-failure-handling | passed | passed | published | |
| note:airflow-scheduling | passed | passed | published | |
| note:airflow-sensors | passed | passed | published | |
| note:airflow-variables | passed | passed | published | |
| note:airflow-xcom | passed | passed | published | |
| guide:rank-vs-dense-rank-vs-row-number | passed | passed | published | The skipped optional items do not block |
| guide:right-join | passed | passed | published | The skipped optional item does not block |

## Defects (all [minor]: a local fix inside one block)
- **day:d017**, worked-trace diagram "key=len hands over the function...":
  - X2's fix sends both key=len and key=len(words) into one `sorted` node. That node's only exit leads to the "'int' object is not callable" error, so key=len looks like it fails too.
  - Fix: add a success edge from `sorted` for key=len, and label the error edge "key is an int".
  - The early node's sub "an int, called too early" is wrong: it is len that runs too early. Suggested sub: "len runs now: an int".
- **day:d022**, import diagram:
  - The title "import: find, run once, cache, bind a name" still gives the old order, which contradicts the fixed edges.
  - Fix: "import: find, cache, run once, bind a name".
- **note:airflow-connections**, visual, how-it-works diamond "2 AIRFLOW_CONN_* env var?":
  - It still breaks mid-token at 390 px and in the PDF ("AIRFLOW_CON / N_* env var?").
  - Fix: keep long tokens out of the diamond, for example label "2 env var set?" with sub "AIRFLOW_CONN_*".
  - The HttpHook message label is now readable.

## Decisions asked for by the lead
- **d010 `TypeError: unhashable type: 'list'`: does not block.** It is the lesson's own wording (d010.md:253), and it is what the site's Pyodide 0.29 (Python 3.13) prints. Only CPython 3.14 rewords it, as "cannot use 'list' as a dict key (unhashable type: 'list')".
- **Optional items X4 skipped: none block.**
  - connections m5 return arrow skips the hook lane: a simplification, not a wrong fact.
  - rank "same rows": true for the 8 printed rows.
  - rank transform op has no tiebreaker: it is a summary label.
  - right-join takeaway "never COUNT(*)": it sits in the guide's outer-join counting context.

## Engine defects seen (do not fail notes)
- Phone-width mid-token splits (B2s 7): "Orchestrato/r" (cloud-track), "sys.base_prefi/x" (venv), and sequence actor headers ("HttpHoo/k", "fetch_or/ders").
- Edge labels drawn over nodes in the spark-track architecture figure at 390 px (E2/E4). d022 import flow: the layout puts parallel back edges side by side.
- Comparison grid with no header on its label column (B2s 5), seen in d025.

## Files written
- Review and status fields of the 37 notes in `frontend/src/site/content/handwritten/`.
- `frontend/e2e/dual-qa-p1.spec.ts` and `frontend/src/test/dualQaPdfP1.test.ts`.
- `docs/dual-format/qa/p1-visual-desktop.json`, `p1-visual-mobile.json`, `p1-pdf.json`, `screens/P1/`, and this report.
- Not run, because agent D owns them: `klib:index`, `dual:status`, the full suite.

## Re-check of the lead's fixes (2026-12-17)
I checked only the changed blocks. dist-site-p1 was rebuilt once (2027 pages) and scanned for these 3 notes with `P1_ONLY` at 390 and 1280 px, light and dark. Each width recorded 6/6 pages with 0 findings.
- The desktop run was marked failed by a Playwright trace-file ENOENT in `test-results/`, a harness artifact, not a page finding.
- The gate passed (30 tests).
- The PDF test re-ran for all 37 notes: every heading present, no blank or out-of-page text.

| Note | Content | Visual | Status | Result |
|---|---|---|---|---|
| day:d017 | passed | passed | published | `sorted` now has a success edge to "sorted list" (fig, pear, banana matches the verified output) and an error edge "key is an int"; the early sub reads "len runs now: an int". Correct at 390 px and on PDF p7. |
| day:d022 | passed | passed | published | Title "import: find, cache, run once, bind a name" matches the edges and the desc. |
| note:airflow-connections | passed | **changes-requested** | review | [minor] The diamond label "2 env var set?" is fine. Its sub "AIRFLOW_CONN_WAREHOUSE" still splits inside the token ("AIRFLOW_CONN_ / WAREHOUSE") at 390 px and on PDF p2. Move the name to the caption, as the lead offered. |

Totals after this re-check: **36 published, 1 changes-requested** (airflow-connections, visual, [minor]). The preview server is stopped.
