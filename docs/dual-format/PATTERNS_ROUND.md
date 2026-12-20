# Round PR: SQL Patterns (22) and the recursive-cte rework (2026-12-19)

Owner brief: "DataForge — Priority Execution: SQL Patterns + Outstanding Note Rework", 2026-12-19.

**Everything in `THEORY_NOTES_ROUND.md` applies**, except where this file says otherwise. That covers:
- the no-screenshot rules;
- the QA tools;
- the fix loop;
- the lead-only scripts;
- the concurrency rules;
- token discipline.

Read it first, then `CONVERTER_BRIEF.md` (converters) or `QA_BRIEF.md` and points 4–8 of `REVIEW_ROUND_R.md` (reviewers).

**Not authorized:** Daily Lessons; any other category; commit, push, merge or deploy; screenshots.

## Scope (reconciled from `docs/dual-format/inventory.json` and `batches.json`)

| Batch | Converter | Reviewer | Patterns (`frontend/src/site/content/patterns/<ref>.md`) |
|---|---|---|---|
| sql-lesson-pattern-02 | TP2 | HTP2 | anti-join, conditional-aggregation, consecutive-dates, customers-without-orders, earliest-latest-transactions, find-duplicates, gaps-and-islands, hierarchical-queries, inactive-customers, latest-record-per-group (10) |
| sql-lesson-pattern-03 | TP3 | HTP3 | missing-records, month-over-month-growth, moving-average, nth-highest, pivot-report, remove-duplicates, running-total, second-highest, self-referencing, top-n-per-group, unmatched-records, year-over-year-growth (12) |
| rework | TR1 | HRC | `note:recursive-cte` (author TS2, [major] from HTS2) |

The 4 lessons in sql-lesson-pattern-02 are already published and must not be touched.

## Pattern files
- **Output:** `frontend/src/site/content/handwritten/pattern/<ref>.ts`. The folder is new; the converter creates it.
  - `sourceId: "pattern:<ref>"`, with `sourcePath` and `sourceHash` from the inventory record.
  - Use the same `defineHandwrittenNote` shape as the notes. The registry glob (`handwritten/*/*.ts`), the `/handwritten/pattern/<ref>` route, the printed source (`lib/dual/printedSource.ts`, case `pattern`) and the pattern page's `FormatSwitcher` already exist. No engine or page code changes.
  - Model the structure on a published SQL note, for example `handwritten/note/self-join.ts`.
- **What each pattern must teach:** the printed content, plus what the owner brief requires:
  - the problem and use case;
  - correct PostgreSQL;
  - sample tables and data;
  - expected output;
  - how the SQL works;
  - a query or execution-flow diagram;
  - performance notes where relevant;
  - common mistakes and edge cases;
  - when to use the pattern and when another approach is better.
  Keep the printed code verbatim. Mark additions as additions.
- **SQL focus:**
  - NULLs in anti-joins (`NOT IN` with a NULL).
  - Duplicates and ties.
  - `PARTITION BY` / `ORDER BY` in windows.
  - Deterministic latest-record selection: tie-breakers, `DISTINCT ON` order.
  - Date gaps and missing dates (`generate_series`).
  - Aggregation level.
  - Recursive termination: depth guard, `CYCLE`.
- **Testing:** every runnable example is `run: "pglite"` and is checked by the gate (`src/test/handwrittenNotes.test.ts`). Printed SQL that cannot run as-is stays a `code` block with an honest caption.
  - No untested SQL output.
  - Claims about site data must be checked against the WHOLE `frontend/public/data/northwind.sql`. Its later UPDATEs count: lines 719–722 set Nancy (1) to report to 2, and only Fuller (2) has a NULL `reports_to`.
- **Runner hygiene:** the PGlite runner shares one database across all notes.
  - Use pattern-unique table names, or start every setup with `DROP TABLE IF EXISTS … CASCADE`.
  - Never modify the Northwind base tables outside `BEGIN … ROLLBACK`.
  - Use `DISCARD TEMP` where you use temp tables.
- **Status:** `author: "<label>"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`.

## Rework (TR1)
- **File:** TR1 owns only `frontend/src/site/content/handwritten/note/recursive-cte.ts`.
- **Inputs:** read HTS2's `review.notes` in that file (items 1–7, with exact replacements) and `qa/tn/HTS2_REPORT.md` ("recursive-cte defect"). Also read the printed source at the note's `sourcePath`.
- **Fix:**
  - the setup (Nancy reports to 2);
  - the callout;
  - the levels diagram, which has `provenance: "real"`, so redraw it from re-run values;
  - the three outputs.
  Check every statement and output in the note against PGlite with the whole northwind.sql. Keep all valid material.
- **When done:**
  - set `status: "review"`, `review: { content: "pending", visual: "pending", reviewer: "", notes: [...] }`;
  - keep HTS2's notes and add a first note "TR1 rework: …" that lists every change;
  - keep `author: "TS2"`.
- **Review:** HRC reviews the whole note, not only the changes.

## Lead steps
- **QA:**
  1. After each converter finishes, the lead runs `tn-visual.sh` with `pattern/<ref>` ids (the DOM-only scan), and for TR1 runs it with `note/recursive-cte`.
  2. The lead then spawns the reviewer.
  3. [minor] fixes follow the round TN fix loop: the lead applies the fix, then a fresh HX* agent re-checks it.
- **At the end:**
  1. `npm run klib:index` and `npm run dual:status`.
  2. The full gate.
  3. Token measurement with `token_usage.py`.
  4. Update the reports and `PARKED.md`.
  No commit.
