# SQL Debug Studio: logical inspection checkpoints

Status: Milestone 1 (Agent B), 2026-12-24. Paths are relative to `frontend/src/site`.

## What it is (and is not)

The SQL debugger lets a learner step through the **logical processing order** of one read-only query: FROM, each JOIN, WHERE,
GROUP BY, HAVING, window functions, SELECT, DISTINCT, ORDER BY, LIMIT/OFFSET, with CTEs and subqueries before the clause that
uses them, and finally the query exactly as written. Each step is a **logical inspection checkpoint**: a real query rebuilt from
slices of the learner's text, run against the page dataset. It is **not** a PostgreSQL breakpoint (PostgreSQL has none) and it is
**not** the physical plan. PostgreSQL may join, filter and aggregate in a different order; the physical plan is the separate
EXPLAIN view (`explain()`).

## How it maps to the existing engine

| Piece | Reuses | New code |
|---|---|---|
| Parse, safety, stage SQL, execution | `lib/visual/exec/stageRunner.runStages` (libpg-query analysis, `checkVizSql`, `derivePlan`, `applyExactness`, one READ ONLY batch, rolled back) | none |
| Units, counts, explanations, warnings | `StageRun.stages` / `results` (`StageCapture`: rows, exact counts, `removed`, `verdicts`, `join`, `partitions`, `iterations`) | `lib/debug/sqlStages.ts` (pure) |
| Session commands | `lib/debug/session.ts` (generations, timeout, stale) | `lib/debug/sqlAdapter.ts` (`SqlDebugAdapter`) |
| Physical plan | `lib/visual/exec/plan.explainQuery`, `lib/visual/planExplain.planNodeHelp` | mapping to `DebugPlan` in the adapter |
| Wrong-answer help | `SubmitResult`, `lib/resultCompare.diagnoseResults` | `lib/debug/resultMismatch.ts` (pure) |

- `start` calls `runStages(source, { executor, dataset, signal, schema, sampleRows: PREVIEW_ROWS })` once. The engines load with a
  dynamic `import()`; the default executor is `browserExecutor(dataset)` (the dataset's worker, 8 s budget). Navigation never
  re-runs anything.
- Units follow the logical order: top-level CTEs in dependency order (`analysis.graph.cteOrder`; an unused CTE after the used
  ones), then the main query; inside a group by the stage's `order.logical` (children before the clause that reads them).
- `DebugLocation` comes from the stage's source range: 0-based offsets plus 1-based lines computed from the text. A window step
  without a `WINDOW` clause points at its window calls.
- Labels come straight from the stage runner: `executed` (a real query), `derived`, `illustrative` (not run, with `reason`). The
  adapter never raises a label and never fills rows for an illustrative unit.

## Navigation

| Command | SQL meaning |
|---|---|
| step over | next checkpoint |
| step back | previous checkpoint (the list is already computed; no reverse execution) |
| step into | first checkpoint of a CTE / derived table / subquery the current checkpoint reads; otherwise the next one |
| step out | first checkpoint after the current block (its consumer); from the main query, the end |
| resume | next checkpoint whose line span contains an enabled breakpoint line; otherwise the final checkpoint |
| goTo(i) | that checkpoint |

Breakpoints are line based: a checkpoint "contains" a line when its source range spans it. Block-level checkpoints (a CTE's result,
the final query) span several lines, so resume also stops there. Reaching the last checkpoint sets `completed`. Conditions, hit
counts and logpoints are not offered (capabilities false).

## What each checkpoint shows

- Bounded output preview (at most 100 rows; counts stay exact when the runner counted them), input and output row counts. Input
  is the sum of the stages listed in `inputs`; null when an input is a base table or was not measured. The final checkpoint's
  input is the main query's previous checkpoint.
- WHERE / HAVING: rows (groups) kept, and removed because the condition was FALSE or NULL, with a preview of removed rows.
- JOIN: type (INNER, LEFT, RIGHT, FULL, CROSS, comma, self-join, USING / NATURAL), left rows, right rows, matching pairs, unmatched
  rows on each side (ON joins only; the counts come from a `NOT EXISTS` probe).
- EXISTS / IN / NOT EXISTS / NOT IN subqueries are explained as semi- and anti-joins; correlated subqueries show the sampled outer
  rows they were evaluated for.
- GROUP BY (implicit aggregation included), aggregates (COUNT(*) against COUNT(column), NULLs skipped), window partitions with
  their count, ORDER BY inside OVER, and the frame (default `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` with ORDER BY,
  whole partition without; ranking functions ignore it).
- ORDER BY with each key's direction and NULL placement (NULLS LAST is the default for ASC, NULLS FIRST for DESC).
- Recursive CTE: anchor result, rows added per iteration (UNION ALL only), and the recursive step marked illustrative.
- The equivalence rule that makes the checkpoint SQL return the same rows as the learner's query at that point, in the notes.

### Warnings (evidence only)

- Join fan-out: only when `matchedPairs > leftRows` (some left row matched several right rows) **and** the same block aggregates
  (GROUP BY, or aggregates in SELECT). Text: "Rows were multiplied by this join before aggregation; SUM/COUNT may count a row more
  than once. If that is intended, ignore this." No warning for a one-to-one join or a join without an aggregate.
- NULL verdicts: "N rows were removed because the condition was NULL (unknown), not FALSE" when the NULL count is above zero.
- NOT IN: only when the subquery's returned rows contain a NULL.
- LIMIT/OFFSET without ORDER BY: when the analysis shows no ORDER BY in that block.
- An illustrative checkpoint carries no warnings (nothing was measured).

## Failures (nothing fabricated)

| Case | State |
|---|---|
| Syntax error (libpg-query) | `failed`, `SyntaxError`, location from PostgreSQL's position; nothing sent to the database |
| DML / DDL / data-changing CTE / locking | `failed`, `Refused`, the safety message; nothing sent |
| Several statements | `failed`, `MultipleStatements` |
| No inspectable structure | `failed`, `Unsupported`, the analyzer's fallback message |
| The query itself errors when run | `failed`, `QueryError` with PostgreSQL's message and position; checkpoints stay visible |
| Cancelled / superseded start | `cancelled`; the stage runner stops before its next query |

Every failure note points to ordinary Run for PostgreSQL's own output.

## EXPLAIN

`explain({ analyze: false })` is plain `EXPLAIN (FORMAT JSON)`: estimates only, never executes. `explain({ analyze: true })` is
refused unless the last start passed the read-only safety check; `plan.ts` checks again and runs it in a READ ONLY transaction
that is rolled back, with `TIMING OFF`. The result says that ANALYZE executed the query. Node help comes from `planNodeHelp`;
unknown node types get none.

## Mismatch report (`resultMismatch.ts`)

`buildMismatchReport({ result, diagnosis?, userColumns?, expectedColumns?, orderRequired?, roundingTolerated? })` turns a failed
`SubmitResult` into categories (missing rows, unmatched rows, ties, extra rows, duplicates, wrong values, column names / order /
count, types, NULL vs 0, ordering only when the exercise requires order, rounding unless tolerated, hidden data) and four hint
levels: 1 locate, 2 explain, 3 what to inspect in the debugger, 4 the likely clause to change. No hint contains the reference SQL
or a query. When the hidden test data failed, no hidden row value and no hidden count is shown, even if the caller passes them.

## Unsupported or partial constructs (from `SYNTAX_REGISTRY`)

Structure only (checkpoints illustrative, with a reason): WITH inside a subquery, parenthesised join groups, GROUPING SETS /
ROLLUP / CUBE, FETCH … WITH TIES (not traced row by row), SEARCH / CYCLE, functions in FROM (no per-row trace), volatile
functions (`random()`, `clock_timestamp()`: derived steps are not re-run). `[NOT] MATERIALIZED` is treated as a plain CTE (same
rows). Correlated subqueries that reference a query further out, or sit under a correlated / nested parent, are explained but not
computed per row. Recursive CTEs with UNION (not ALL), several anchors or steps, or `*` in the step show the result but not the
iterations.

Refused (never run): INSERT / UPDATE / DELETE / MERGE, data-changing CTEs, CREATE / ALTER / DROP, utility statements, FOR UPDATE /
FOR SHARE.

## Logical against physical

| Logical (this debugger) | Physical (EXPLAIN) |
|---|---|
| Clause order of the SQL standard's logical processing | The order PostgreSQL's planner chose |
| One rebuilt query per checkpoint, exact rows and counts | Node types, estimated rows and cost; actual rows with ANALYZE |
| Shows *what* each clause does to the rows | Shows *how* PostgreSQL computes the result |

## Tests

`src/test/debugSqlStages.test.ts` (15), `src/test/debugSqlAdapter.test.ts` (13), `src/test/debugSqlMismatch.test.ts` (7). The first
two run on a real PGlite with Northwind and compare counts with independent queries.
