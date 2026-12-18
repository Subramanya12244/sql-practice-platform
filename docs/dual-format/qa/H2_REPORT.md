# QA report: H2

Review set: 23 notes (11 SQL concept guides, 12 mind maps). Result: **14 published, 9 changes-requested** (8 content only, 1 content and visual). Verdicts and notes are in each note's `review` field.

## Checks run
- **Content.** I read every source and its note side by side, completely.
  - Guides: I reviewed all 11 myself.
  - Maps: helper agent H2-a reviewed them. I independently verified the [M] findings (postgresql-fundamentals JSONB output in PGlite, the dbt build wording against dbt-fundamentals.md:35, and the aggregation leaf count with a tree walk).
- **Re-runs.** Every printed query whose table the note shows was re-run against `frontend/public/data/northwind.sql` in PGlite (scripts in the session scratchpad). All printed guide tables match the data exactly. The one data claim that does not match is in exists-vs-in (below).
- **New examples.** Note `example` outputs (pglite and cpython) are verified by `src/test/handwrittenNotes.test.ts`.
- **Visual.**
  - Preview build: `DF_DIST=dist-site-h2 VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs`, 1853 pages.
  - Playwright scan: `e2e/dual-qa-h2.spec.ts` at 390 and 1280 px, light and dark, reduced motion. Output in `qa/h2-visual-desktop.json` and `qa/h2-visual-mobile.json`. Screenshots in `qa/screens/H2/` (381 PNGs).
  - PDF check: `src/test/dualQaPdfH2.test.ts`, 23/23 passed, output in `qa/h2-pdf.json`.
  - Per-note visual verdicts: `qa/H2/h2-visual-verdicts.json`.
  - I looked at screenshot samples myself, including cloud-track's Processing figure.

## Verdicts

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| guide:aggregate-functions | passed | passed | published | none (illustrative table matches the real top 3) |
| guide:conditional-aggregation-pivot | passed | passed | published | none. The "not re-run" tables do match a re-run, so the labels could say so. |
| guide:correlated-subquery | passed | passed | published | none |
| guide:count-star-vs-count-column | passed | passed | published | none |
| guide:cross-join | passed | passed | published | none (9 × 8 = 72 verified) |
| guide:date-functions-postgresql | passed | passed | published | Optional: DATE_TRUNC on a DATE is `timestamp with time zone`. The walkthrough says only "a timestamp". Printed tables match a re-run. |
| guide:exists-vs-in | **changes-requested** | passed | review | Claims Nancy's `reports_to` is NULL in this site's data (prose, diagram node and desc, EMPLOYEES_SETUP). Wrong: northwind.sql line 720 sets Nancy to 2, and only Andrew is NULL. |
| guide:find-duplicates | passed | passed | published | "same rows when re-run" verified |
| guide:full-outer-join | passed | passed | published | none |
| guide:gaps-and-islands | passed | passed | published | "same rows when re-run" verified (3 tables) |
| guide:group-by-having | passed | passed | published | "same rows when re-run" verified |
| map:aggregation | **changes-requested** | passed | review | Caption says "26 leaves". The tree has 20 leaves; 26 is the count of non-root nodes. |
| map:airflow-track | passed | passed | published | none (engine E2 label overlap only) |
| map:cloud-track | **changes-requested** | **changes-requested** | review | Content: the warehouse glossary says they "separate storage from compute", which over-generalises Redshift (only RA3/Serverless). Visual: in the Processing figure, "Orchestrati/on" breaks mid-word and the edge labels "submits" and "read / write" are hidden. |
| map:dbt-track | **changes-requested** | passed | review | `dbt build` is described as "runs and tests"; the source says models, tests, seeds and snapshots. "Lookback for late data" has no parent edge. The slim-CI command is not verbatim. |
| map:etl-track | **changes-requested** | passed | review | Log-based CDC is described as "no extra load"; the source says "low overhead". |
| map:execution-order | passed | passed | published | Optional: the RANK walkthrough points at line 11; RANK is on line 4. |
| map:indexing-optimization | **changes-requested** | passed | review | CREATE STATISTICS edge points to pg_statistic; extended statistics live in pg_statistic_ext. The EXPLAIN tree is correctly labelled illustrative. |
| map:interview-patterns | passed | passed | published | The technique row is captioned as not a map branch. |
| map:joins | **changes-requested** | passed | review | The conceptmap re-parents 3 Outer-joins children under LEFT JOIN. |
| map:postgresql-fundamentals | **changes-requested** | passed | review | JSONB output shows PGlite's JS serialisation; PostgreSQL prints `{"name": "Ann"}` and `"Ann"`. "Extensions need no server change" is wrong for pg_stat_statements. The empty Extensions branch is handled correctly. |
| map:python-track | **changes-requested** | passed | review | Lists `None` as a type; the type is `NoneType`. |
| map:set-operators | passed | passed | published | none |

## Systemic converter patterns
1. **Partial reads of the dataset.** exists-vs-in's converter used the first `UPDATE` in northwind.sql and missed the later fix at line 720. Re-run against the whole file before claiming data facts.
2. **Conceptmap edges re-parent siblings** (joins, dbt). Every source child needs an edge from its real parent.
3. **PGlite JS serialisation pasted as output** (jsonb). Cast to `::text` so the output is what PostgreSQL prints.
4. **Qualifiers dropped when compressing theory notes** (dbt build, Redshift storage, CDC load).
5. **Paraphrased commands shown as code** (dbt slim CI). Copy them verbatim or label them as a sketch.
6. **Counts in captions not checked** (aggregation leaves).
7. **"not re-run" labels on tables that match a re-run** (pivot, date, exists). This is honest but could be upgraded. Not a defect.

## Engine defects (do not fail notes)
- **E1:** in the light theme, the `.vn-ic` icon glyph in margin notes and annotations is #b4500e on #f0eee7, 4.41:1, below 4.5:1. Hits aggregate-functions, cross-join, exists-vs-in and joins at both widths. This is the only reason the scan's `bad` list is non-empty. H1 saw the same token.
- **E2:** edge labels are hidden under nodes in tight rows: airflow-track architecture (web and PDF p4), cloud-track Processing, date-functions "calendar difference".
- **E3:** edges are routed through nodes: set-operators Precedence at 1280 px (A to "A UNION (...)" passes through C), interview-patterns Time series, python-track Integration.
- **E4:** edge labels stack on each other or sit on edge lines: full-outer-join (two "ON key ="), correlated-subquery ("yes" and "next outer row"), etl-track ("load fails").
- **PDF overlap false positives:** "BY" × "." in aggregation, execution-order and set-operators.

## Gates
See the final hand-off for the gate results (klib:index, vitest, tsc).
