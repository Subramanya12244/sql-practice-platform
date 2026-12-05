# Visual Notes — Agent C (problem notes) notes

Branch `feature/visual-notes`, worktree `sql-practice-platform-visual-notes`. Nothing committed, pushed or deployed.

## Files

| File | What |
|---|---|
| `frontend/src/site/lib/vnotes/problems/md.ts` | Markdown → note blocks (fences → code, lists → bullets/steps, pipe tables → table), `plain`, `clip`, `step` |
| `frontend/src/site/lib/vnotes/problems/sqlConcepts.ts` | SQL glossary (67 authored PostgreSQL definitions) + rules mapping the 246 free-text concept labels to them |
| `frontend/src/site/lib/vnotes/problems/sqlSyntax.ts` | Relevant-syntax library (43 generic PostgreSQL patterns), `detectSyntax`, `stripSql`, `parsableSql` |
| `frontend/src/site/lib/vnotes/problems/sqlNote.ts` | `buildSqlNote(q, deps)` (pure), `flowFromGraph`, `annotateSql`, `pitfallCompare`, `realTables`, `columnsUsed` |
| `frontend/src/site/lib/vnotes/problems/pyNote.ts` | `buildPythonNote(exercise, task \| null, extras?)` (pure), `pySubjectOf`, `pydataBlocks`, `exampleBlocks`, `annotatePython`, `pythonFlow` |
| `frontend/src/site/lib/vnotes/providers/sql.ts` | `sqlProvider`, `loadSqlNote`, `sqlResultOf`; re-exports `buildSqlNote` |
| `frontend/src/site/lib/vnotes/providers/python.ts` | `pythonProvider`, `loadPythonNote`, `loadPythonNoteWithSolution` (browser only), `loadRedactedExercise`, `loadPythonTrace`; re-exports `buildPythonNote`, `pySubjectOf` |
| `frontend/src/site/content/vnotes/problems/sql-overrides.ts` | Authored story flow (Q6) and logical-order flows (9 questions the parser cannot read) |
| `frontend/src/site/content/vnotes/problems/sql-results.json` | Generated: first 5 rows + total of every reference query (PGlite) |
| `frontend/src/site/content/vnotes/problems/sql-meta.json`, `py-meta.json` | Generated: `NoteMeta[]` for cheap `list()` (test keeps them equal to `metaOf(build)`) |
| `frontend/src/site/content/vnotes/problems/pydata-visuals.ts` | Pandas/NumPy visual specs: inputs (from each exercise's visible tests) + call + caption |
| `frontend/src/site/content/vnotes/problems/pydata-verified.json` | Generated: outputs of the reference solutions in CPython + versions |
| `frontend/src/site/content/vnotes/problems/py-traces.json` | Generated: CPython execution traces (98 exercises) |
| `frontend/scripts/vnotes_pydata_verify.py`, `frontend/scripts/vnotes_py_traces.py` | The two CPython generators (kept out of `src/` so content holds data only) |
| `frontend/src/test/vnotesProblemsSql.test.ts`, `…SqlResults.test.ts`, `…Python.test.ts`, `…Pydata.test.ts` | Tests (29) |

## Approach

### SQL (150)
Built from the question JSON, `schema.json`, `buildGraphs` and the precomputed result. Sections (kicker numbers in order):
problem · objective · concepts (glossary; labels with no rule listed as "also practised") · relevant tables (ER of exactly the
real tables in `tables`, key columns + the columns the query names, FKs between them; glossary of used columns) · approach
(lead text + "plan at a glance" flow from the approach list, or the authored story flow) · step-by-step (steps block) ·
relevant syntax (≤ 6 patterns detected from the query) · reference SQL (`spoiler: true`, section spoiler, structure-derived
line annotations) · why it works (spoiler) · query execution logic (spoiler; `buildGraphs` flow labelled "logical order, not
the planner", or authored) · expected output (column table + real rows with `totalRows`; row-order margin when
`sortRequired`) · common mistakes (watchOutFor callout, `compare` block only for "`X` instead of `Y`" pitfalls, rest as
bullets) · alternative approaches (follow-ups asking "how would you / rewrite / without / instead…") · interview follow-ups
(the rest, max 3) · key takeaways.

- The `tables` field carries non-table words for self-join questions ("aliased", "twice", "e", "m"); only names present in
  `schema.json` are used. Q190's `customer_revenue_summary` (created by the query) is shown as a margin note, not in the ER.
- Execution flow and the explanation are spoilers because the parser labels quote the solution's clauses.
- Comments are stripped before parsing (`parsableSql`): this made Q57/Q58 (trailing `/* … */;`) parse.
- Syntax detection: structure from the `buildGraphs` flow (CTE, join types, GROUP BY, HAVING, window, derived table, WHERE
  subquery kind, set ops, self join = a join whose two sides are the same table), keyword scan of the comment/string-stripped
  SQL for the rest (and as the fallback when the parser fails). Every pattern is executed in PGlite on scratch tables.
- Colours: definition = terms/filters/joins/grouping, advanced = CTE/subquery/window/set ops, result = output/takeaways,
  warning = mistakes.

### Python (170)
`buildPythonNote(exercise, null)` uses only the public Markdown sections (it never reads `exercise.task`, so even an
unredacted exercise cannot leak). Sections: scenario + problem · objective · concepts (mind map: concepts, skill, complexity) ·
data structures (input/output glossary) · [pandas/numpy: before → after transforms] · approach (steps from Hints) · examples
(`call -> result` lines → Call/Returns table, 131 of 170; others stay a text block) · common mistakes and edge cases (hints
that name a wrong way + the Constraints list) · key takeaways (Why it matters).
With the full task (browser): reference solution (spoiler, annotated) · why it works (spoiler, `explanation`) · for
python/data-engineering: how the solution runs (spoiler): control-flow diagram from the solution's def/loop/branch/return
lines (154) + CPython trace (98).

### Subject mapping (decision)
`pandas-*` → pandas (12), `numpy-*` → numpy (4), else category `etl` → data-engineering (24; 4 etl exercises are pandas-* and
the prefix wins), everything else → python (130). Agent B's `providers/subjects.ts` was still a stub when this was decided;
B should use `pySubjectOf` (exported from `providers/python.ts`) to stay consistent.

## Overrides (`sql-overrides.ts`)

| Question | Kind | Reason |
|---|---|---|
| q06-customers-above-average-revenue | story | Owner's example. Flow Customer orders → Calculate customer revenue → Calculate average revenue → Compare → Return customers, with six callouts: what customer revenue is, how it is computed, why GROUP BY customer, how the average is computed (over customers with orders: inner joins; 89 of 91 customers), why a subquery is needed, how the outer query compares (strict `>`). |
| q150, q199 | execution | Parser cannot read `… OVER (… ROWS …)` followed by a cast / ORDER BY frame |
| q151, q153, q156 | execution | Parser cannot read named `WINDOW` clauses |
| q190, q191 | execution | Multi-statement scripts (statement order) |
| q197 | execution | Parser cannot read this `WITH RECURSIVE` (anchor/recursive loop drawn) |
| q204 | execution | `INTERSECT` / `EXCEPT` inside `IN (…)` |

Checked by the test: every snake_case identifier in labels/subs/notes is a Northwind table/column or appears in that
question's reference query. Q6 facts used in the text were checked in PGlite (89 customers with orders of 91; 30 result rows).

## Verification

```
cd frontend
npx tsc -b                     # no errors in C's files (3 errors remain in other agents' files: pdf/doc.ts, vnotesPdf.test.ts, vnotesDatasets.test.ts)
npx eslint src/site/lib/vnotes/problems src/site/lib/vnotes/providers/sql.ts src/site/lib/vnotes/providers/python.ts \
  src/site/content/vnotes/problems/*.ts src/test/vnotesProblems*.test.ts          # clean
VNOTES_PYTHON=<venv>/bin/python npx vitest run src/test/vnotesProblems             # 4 files, 29 tests passed
```

Regenerate generated data (each test writes its file with `VNOTES_WRITE=1`):
- `sql-results.json`: `VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsSqlResults.test.ts` (PGlite 0.5.10, `public/data/northwind.sql`, `runRaw` = one rolled-back transaction, so DML/DDL questions return their RETURNING/final SELECT rows and change nothing).
- `sql-meta.json`: `VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsSql.test.ts`.
- `py-meta.json`, `py-traces.json`: `VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsPython.test.ts` (runs `python3 scripts/vnotes_py_traces.py src/site/content/python` with `PYTHONHASHSEED=0`).
- `pydata-verified.json`: venv in the scratchpad — `python3 -m venv venv-c && venv-c/bin/pip install pandas==2.3.3 numpy` (Python 3.14.6, pandas 2.3.3, numpy 2.5.5; pandas 2.3.x chosen to match the 2.x line the site's Pyodide 0.29 ships, the default pip pandas was 3.1.2), then `VNOTES_WRITE=1 VNOTES_PYTHON=<venv>/bin/python npx vitest run src/test/vnotesProblemsPydata.test.ts`. Without such a Python the live re-run is skipped with the reason in the test name; the stored JSON is still checked against the spec and against values asserted by the exercises' own visible tests.

What the tests prove: 150 SQL notes build, all required sections, ER tables/columns/types/FKs equal `schema.json`, reference
SQL spoiler equals `referenceQuery`, no non-spoiler section quotes the whole query, output rows equal the stored real result,
stored result equals a fresh PGlite run, 141 parser flows + 9 authored, override identifiers real, Q6 story exact, syntax
patterns valid PostgreSQL, no two notes share statement+steps, `list()` == `metaOf(load())`, `load()` via `lib/data` equals the
built note. 170 Python notes build; prerender notes contain no solution / hidden tests / explanation / trace / spoiler
section (also with an unredacted exercise); with-task notes have the spoiler sections; traces reference real solution lines,
come from visible-test calls and equal a fresh CPython run (same Python minor version, else skipped with a message).

## Status counts

| Kind | complete | partial | needs-review |
|---|---|---|---|
| SQL | 150 | 0 | 0 |
| Python (python) | 130 | 0 | 0 |
| Python (data-engineering) | 24 | 0 | 0 |
| Pandas | 12 | 0 | 0 |
| NumPy | 4 | 0 | 0 |

`complete` means every required section is built and its checks passed; status rules are in the builders
(SQL: needs-review without real rows or real tables, partial if a required section is missing; Python: needs-review without
a statement or derivable mistakes, partial if a section or the pandas/numpy verified visual is missing).

## Open issues / honest limits

- Concept glossary: 6 labels have no definition and are listed as "also practised" (Column selection, Schema Awareness,
  Current Price Lookup, Half-open ranges, Market basket analysis, Query optimization).
- Line annotations and the Python control-flow diagram are structural (keyword based), not semantic.
- "Plan at a glance" flows reuse the authored approach list, so they repeat the step titles in compact form.
- Python "common mistakes" come from constraints + cautionary hints only; for exercises whose constraints are positive rules
  the section is a checklist rather than a list of real learner mistakes.
- Traces: 98 of 154 plain-Python exercises. 56 skipped: 18 first visible test is not a plain call of a solution function
  (decorators, generators driven by `next`, classes), 38 values not reproducible (temp paths, object addresses, clocks).
  Traces were recorded with CPython 3.14; Pyodide runs 3.13 (line events can differ slightly; values are the same code's).
- Trace data is in one lazy JSON (`py-traces.json`, 184 KB) loaded only by `loadPythonTrace` / `loadPythonNoteWithSolution`;
  it holds intermediate values of solutions, so it must stay out of prerendered HTML (it is never in `load()` output).
- `sql-meta.json` / `py-meta.json` are static: after editing a question or exercise, regenerate (tests fail until then).

## For D / E / F

- Routes/prerender: `sqlProvider.list()` / `pythonProvider.list()` are static JSON (no fetch); `load()` uses `lib/data`
  (`setJsonFetcher` in the prerender) and the exercise file glob.
- Python solution sections: call `loadPythonNoteWithSolution(slug)` from `providers/python` in the browser only (after reveal /
  solve), never in a route loader. Same builder, same section ids plus `solution`, `explanation`, `logic`.
- SQL spoiler sections: `solution`, `explanation`, `execution` (section `spoiler: true`). Approach/story is not a spoiler.
- Section ids — SQL: problem, objective, concepts, tables, approach, steps, syntax, solution, explanation, execution, output,
  mistakes, alternatives?, follow-ups?, takeaways. Python: problem, objective, concepts, data, visual (pandas/numpy), approach,
  examples, mistakes, takeaways, solution*, explanation*, logic* (*with task).
- Block notes for A/E: TableBlock cells are strings (PG values via `cellText`; pandas floats as their repr, e.g. "10.0");
  NumPy bool outputs are drawn as 0/1 with dtype "bool" and a caption saying so; DataFrame index names are in the caption.
- Related links: dataset note `dataset:northwind`, `/questions/<slug>`, `/topics/<topic>`, related questions as `sql:<slug>`
  notes; Python: `/practice/python/<slug>`.
