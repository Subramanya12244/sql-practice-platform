# C stage 2 notes: execution engine, safety, stage runner

Owner: agent C. This is the resume file; keep it current.

## Status (2026-12-07)

- [x] **Engine** (additive, existing callers unchanged).
  - PostgreSQL error `position` is kept.
  - Rows are capped in the database with a cursor; the count stays exact.
  - Runs can be cancelled with an AbortSignal.
  - Stage batch: one READ ONLY transaction, a SAVEPOINT per stage, `now()` stable.
  - One wall-clock budget per visualization.
  - ANALYZE runs once after the dataset loads (S5).
  - The per-db `runRaw` lock is unchanged and shared with the batch.
- [x] **Safety** (S3, S4; C-02, C-03).
  - The Learning visualizer refuses DML, DDL, data-changing CTEs and multi-statement text before anything runs.
  - EXPLAIN ANALYZE runs only after the parser-based read-only check, under the `read-only` policy, in a READ ONLY transaction, rolled back.
  - Plain EXPLAIN is allowed for DML (Plan Mode). It runs in a READ ONLY transaction and executes nothing.
- [x] **`lib/visual/exec/*`:** `batch`, `cache`, `safety`, `plan`, `derive`, `exactness`, `stageRunner`.
- [x] **CP3:** `src/test/sqlvizExecStages.test.ts`, 55 tests (54 at CP3, plus the MATERIALIZED test). Every F_CASES query, construct checks against independent queries, audit regressions C-01, B-14 and F-10, safety, cache and cancel.
- [x] Engine, safety and EXPLAIN tests: `src/test/sqlvizExecEngine.test.ts`, 22 tests.
- [x] `lib/visualize.ts`: C-01, B-14 and F-10 fixed in the legacy path. The exported shapes (`Visualization`, `Stage`, `Run`, `SAMPLE`) and `visualize(sql, run)` are unchanged. Tests: `src/test/sqlvizExecLegacy.test.ts`, 7 tests.
  - The root block's grouping, GROUP BY keys and window calls now come from `analyzeSql` (lib/sqlviz), read through the private helper `rootShape()`.
    - Grouping comes from a GROUP BY, an implicit aggregate of the root block, or a HAVING. Aggregates inside subqueries do not count (F-10).
    - Keys use `resolvedExpr`, so `GROUP BY 1` becomes the select expression (C-01).
    - Windows are AST calls (B-14). Two or more PARTITION BY keys are counted as `ROW(a, b)`.
  - ROLLUP, CUBE and GROUPING SETS keys are not rewritten. Their GROUP BY and HAVING stages make no count claim (`source: "parsed"`).
  - When the analyzer cannot give a complete tree (status `limited` or `error`, or a root that is not a SELECT), the legacy clause-text reading is used. In that case a purely ordinal GROUP BY gets no count claim.
  - Not done: D's Learning view still renders the legacy stages. Replacing them with `runStages` captures (`StageCapture`) is D's migration. The API is below. `visualize.ts` stays until D no longer imports it.

Commands run (from `frontend/`):

- `TZ=UTC npx vitest run src/test/sqlvizExecEngine.test.ts`: 22 passed.
- `TZ=UTC npx vitest run src/test/sqlvizExecStages.test.ts`: 54 passed.
- Regression of every runner user:
  - command: `TZ=UTC npx vitest run src/test/siteSql.test.ts src/test/siteSqlRunnerSerial.test.ts src/test/siteWorkspaceSqlAdapter.test.ts src/test/siteWorkspaceSqlSafetyDb.test.ts src/test/siteClassicTeach.test.ts src/test/siteClassicVisualizerData.test.ts src/test/siteSqlPracticeVizData.test.ts src/test/siteVisualRowFlow.test.ts src/test/siteSqlQuestionIntegrity.test.ts src/test/siteSqlReviewDb.test.ts src/test/siteSqlFixTies.test.ts`;
  - all passed (the last 3 files re-run on their own: 224 passed).
- After the `visualize.ts` change, every `visualize` consumer was re-run:
  - command: `TZ=UTC npx vitest run src/test/siteVisualize.test.ts src/test/siteClassicVisualizerData.test.ts src/test/siteSqlPracticeVizData.test.ts src/test/siteClassicTeach.test.ts src/test/siteVisualRowFlow.test.ts src/test/siteVisualSetOps.test.ts src/test/siteSqlFixComments.test.ts src/test/siteVisualEquivalenceSql.test.ts src/test/sqlvizExplainCopy.test.ts src/test/siteClassicSum.test.tsx src/test/siteClassicInteraction.test.tsx src/test/siteSqlPracticeVizUi.test.tsx src/test/siteWorkspaceSqlAdapter.test.ts`;
  - result: 14 files, 398 tests passed. The vitest count includes `siteVisualRowFlow.test.tsx`, which matched the `siteVisualRowFlow.test.ts` filter.
- Second run:
  - command: `TZ=UTC npx vitest run src/test/siteClassicArchitecture.test.ts src/test/siteClassicLayout.test.tsx src/test/siteClassicPlayerInit.test.tsx src/test/siteVisualEngines.test.ts src/test/siteClassicViewModel.test.ts src/test/sqlvizExecStages.test.ts src/test/sqlvizExecEngine.test.ts src/test/sqlvizExecLegacy.test.ts`;
  - result: 8 files, 187 tests passed.

## API for D / E / F

### Visualize one query (Learning Mode)

```ts
import { runStages, browserExecutor, type StageRun, type StageCapture } from "lib/visual/exec/stageRunner";
const ctl = new AbortController();          // abort() when the query changes or the view unmounts
const run: StageRun = await runStages(sql, { executor: browserExecutor(dataset), dataset, signal: ctl.signal });
```

`StageRun` has these fields:

- `safety`: `{ ok: true }` or `{ ok: false, code, message }`. When it is not ok, nothing ran; show `message`, which is honest and plain.
- `parseError?`: `{ message, position }`. PostgreSQL's own parser (libpg-query) could not read the text, and nothing ran. The position is 1-based.
- `analysis`: B's `QueryAnalysis`, used for blocks, ranges and the graph.
- `stages`: `ExecutionStage[]`, B's type, in pedagogical order (`order.logical`). Ids follow B's scheme: `main#where`, `cte:x#block-result`, `main/where:0#subquery-eval`, `cte:chain#recursive-iteration`, `main#final`.
- `results[stageId]`: a `StageCapture`, which extends B's `StageResult` with the fields below.
- `cancelled`, `queries` (stage queries sent; cache hits excluded), `elapsedMs`.

`StageCapture` fields:

- **What ran and how much to trust it:**
  - `label`: `executed`, `derived` or `illustrative`. Show it on every stage.
  - `sql`: the query that ran, to show to the learner.
  - `rule`: `{ ruleId, note }`, the equivalence rule. The note is plain text and can be shown.
  - `reason`: why nothing ran (illustrative stages).
  - `notes`: caveats. Examples: "No ORDER BY: which rows LIMIT keep is up to the plan", and "first 5 outer rows only".
- **The rows:**
  - `columns`: `{ name, type }`; `type` is the PostgreSQL type name.
  - `rows`: a sample, at most 20 by default.
  - `rowCount`: `{ value, exact: true }`.
  - `truncated`.
  - `status`: `ok`, `capped`, `error`, `skipped` or `cancelled`.
  - `error`: `{ message, position? }`. The position is set only on the final stage, and is in the learner's text.
- **Stage-specific extras:**
  - WHERE and HAVING: `removed` (a sample of the rows or groups removed, with an exact count) and `verdicts` (`{ true, false, null }`).
  - JOIN steps with ON: `join` (`{ leftRows, rightRows, matchedPairs, unmatchedLeft, unmatchedRight }`).
  - Window: `partitions` (partition keys with `rows_in_partition`).
  - Recursive CTE, UNION ALL only: `iterations` (`[{ iteration, rowsAdded }]`) and `iterationRows` (the rows with `__df_iter`).
  - Correlated or LATERAL subqueries: `perOuterRow` (`[{ outer: { "o.customer_id": … }, verdict?, value?: Relation, error?, sql, params }]`). The stage's own rows are the sampled outer rows (the reference columns, plus `verdict` when the hosting predicate could be computed).
  - `cached`.

The final stage (`main#final`) is the learner's exact statement, run once in the batch. Its label is always `executed`, even when it errors (the error is the result).

### Plan Mode

```ts
import { explainQuery, toExplanationPlan, type PlanResult } from "lib/visual/exec/plan";
await explainQuery(sql, { dataset });                                   // plain EXPLAIN: estimates only, never executes (DML allowed)
await explainQuery(sql, { dataset, analyze: true });                    // only for verified read-only; refused otherwise ({ ok:false, refused:true, message })
await explainQuery(sql, { dataset, analyze: true, timing: true });      // S6 toggle: per-node ms + executionMs/planningMs ("one run in this browser")
```

`PlanResult` (when `ok` is true) has these fields:

- `analyzed` and `timing`.
- `statistics`: true when ANALYZE statistics exist (S5); say so in the plan view.
- `root`: a `PlanNodeView`:
  - `type`, `relation`, `alias`, `joinType`, `subplanName` ("CTE rev", "SubPlan 1"), `cteName`, `parentRelationship`, `condition`, `filter`, `sortKey`, `groupKey`;
  - `estimated`: `{ startupCost, totalCost, rows, width }`;
  - `actual?`: `{ rowsPerLoop, loops, rowsRemovedByFilter?, startupMs?, totalMs? }`;
  - `children`;
  - `raw`.
- `rowsPerLoop` is PostgreSQL 18's per-loop average. No totals are computed. Label it "per loop".
- `toExplanationPlan(result)` gives E's `ExplanationInput["plan"]`.

### Safety gate on its own

`checkVizSql(sql, analysis.statement?.readOnly)` in `lib/visual/exec/safety.ts`.

### Engine (shared, additive)

- `sqlRunner.ts`:
  - `RunOptions.maxRows`, `countAll`, `signal`, `readOnly`;
  - `RunCancelled`, `decodeDbError`, `withTxLock`, `cursorable`;
  - `SqlDb.query?` (bound parameters).
  - `execute()` now caps at 1,000 rows in the database; `row_count` stays exact.
- `browserDb.ts`:
  - `runStageBatch(items, { dataset, signal, budgetMs, onItem, followUp })`;
  - `runWithBudget(work, onTimeout, dataset, budgetMs)`;
  - error positions are decoded on the handle;
  - a timeout kills only the worker that call used.
- `pglite.worker.ts`: ANALYZE after load; the error position is forwarded as a message marker.
- `lib/visual/exec/cache.ts`: `clearStageCache(dataset?)`. Call it if a dataset is reset or replaced.

### For F (`sqlvizCasesStages`)

Use `runStages(c.sql, { executor: (items, o) => runBatch(pg, items, o), dataset: c.dataset, cache: false })`. See the `executor` helper in `src/test/sqlvizExecStages.test.ts`.

## Guest edits

(guest edits 2026-12-07, live-build fixes, one block each:
- `lib/visual/classic/rowTrace.ts`: the subquery loop skips outer-dependent subqueries.
- `workspace/adapters/sql/extras.ts` `subquerySets`: same change.
- `lib/visual/classic/viewModel.ts` (D): the correlated `selection` note loses its trailing period, because `ClassicCorrelatedView` appends one.
Otherwise none: `sqlRunner.ts`, `browserDb.ts` and `pglite.worker.ts` are C-owned additive changes per §5. `lib/visualize.ts` was changed under C's stage-2 task 4. It is one block: the `rootShape()` helper plus the grouping, HAVING and window branches of `visualize()`. Set operations are untouched.)

## Notes for B

1. Two `join` clauses for the same item, with logicalIndex 1 and 2 (C02, C03 …): one has `bodyRange` null, the other has the ON body. derive dedupes by stage id, so stages are fine.
2. `GROUP BY <output alias>` has no `resolvedExpr`, and the key is missing from `columnRefs`. The stage then runs the key as written and becomes illustrative if PostgreSQL rejects it, so it is honest but not exact.
   Caution: PostgreSQL resolves a GROUP BY name to an **input column first** (`SELECT country AS city … GROUP BY city` groups by `customers.city`). `build.ts:1617` marks any name matching an output alias as `output-alias` in group-by. Please resolve to the alias only when the name is not an input column.

## Design notes

- Stage SQL is built from slices of the learner's text, located by B's ranges. Every derived query cites a rule in `derive.ts` `EQUIVALENCE` (proofs: C_AUDIT §4).
- Labels are only lowered:
  - by `exactness.ts`: volatile functions, registry `stageLabel`, clause or block support;
  - by the runner: a failed derived stage becomes illustrative.
- The recursive step, run on its own, would join the whole result, so it is illustrative. Iterations come from the UNION ALL counter rewrite.
- The ORDER BY stage and the LIMIT stage reuse the block's own text (without and with its tail).

## Lead decisions (2026-12-07)

1. `visualize()` stays as it is. D moves the Learning view to `runStages`. After that, `visualize.ts` can be retired. C answers D's questions.
2. MATERIALIZED CTEs are not lifted to `executed`, because the capture is still a separate query. Done in `exactness.ts`:
   - `PLAN_HINTS` caps `cte-materialized` steps at `derived` instead of `illustrative`.
   - Each of those steps gets a note: the hint changes the plan, not the rows.
   - Test: `src/test/sqlvizExecStages.test.ts`, "MATERIALIZED CTE".
   - B's registry entry is unchanged.
3. Statistics flag: D shows one muted line in the plan ledger.

Stage 2 for C is complete unless D or F ask.

- Last run: `TZ=UTC npx vitest run src/test/sqlvizExecStages.test.ts src/test/sqlvizExecEngine.test.ts src/test/sqlvizExecLegacy.test.ts`: 3 files, 84 tests passed.
- `npx tsc --noEmit -p .`: no errors.

## Follow-ups from B and E (2026-12-07)

1. **GROUP BY alias needs the schema.**
   - `visualize(sql, run, { schema? })` takes an optional third argument; the third argument is new.
   - When it is not given and a root GROUP BY key has only `aliasCandidate`, `rootShape()` builds the live catalog and analyses again. The catalog comes from one read-only `information_schema.columns` query, built by the exported `liveCatalog(run)`. A truncated catalog is not used.
   - Queries without alias-like keys send no catalog query.
   - `runStages(sql, { schema })`: the new `RunStagesOptions.schema` is passed to `analyzeSql`.
   - **For D:** pass the editor's live `EditorCatalog` here, so `GROUP BY <alias>` stages are exact.
   - PostgreSQL's rule holds: `GROUP BY city` with `country AS city` groups by the input column.
2. **DISTINCT ON wording** (`visualize.ts` DISTINCT stage):
   - When `p.distinctOn` is set, the title and explanation follow E's `teach.ts` distinctCard: one row per distinct ON key, and rows with an already-seen key are dropped while the other columns can differ.
   - Which row is kept: the first per ORDER BY, or "not defined" when there is no ORDER BY.
   - Plain DISTINCT is unchanged.
- Tests:
  - `src/test/sqlvizExecLegacy.test.ts`: alias exact, input column first, a given schema sends no catalog query, no catalog query when not needed, DISTINCT ON with and without ORDER BY.
  - `src/test/sqlvizExecStages.test.ts`: alias exact with `schema`.
- Commands:
  - `TZ=UTC npx vitest run src/test/sqlvizExecLegacy.test.ts src/test/sqlvizExecStages.test.ts`: 2 files, 66 passed. This run was before the wording alignment.
  - `TZ=UTC npx vitest run src/test/sqlvizExecLegacy.test.ts src/test/sqlvizExplainCopy.test.ts src/test/siteClassicTeach.test.ts`: 3 files, 83 passed. This run was after the wording alignment.
  - Visualize-consumer regression, 16 files listed in the command (vitest counted 17, because the `siteVisualRowFlow` filter also matched the `.tsx` file): 455 passed.
  - `npx tsc --noEmit -p .`: clean.

## Live-build fixes (2026-12-07, lead report: q01 page, C08)

1. **Internal references in learner text.** The `EQUIVALENCE` rule texts no longer carry "(C_AUDIT Pn)". The proof map is now in a code comment above the table.
   - Test: no rule, reason or note text in any F_CASES run matches `C_AUDIT`, `P<n>` or `§`.
2. **Correlated sample.**
   - Outer rows are now distinct (outer reference values, verdict) pairs.
   - For a WHERE host, kept and removed rows are taken in turn. This uses `row_number() OVER (PARTITION BY _verdict)`, then verdict, then the keys.
   - Outside WHERE (for example the SELECT list), only rows that WHERE keeps are sampled.
   - New note: "Evaluated for up to N outer rows, one per distinct value of <refs>[, taking rows the condition keeps and rows it removes in turn]. Each value is exact for its row."
   - The double period came from `ClassicCorrelatedView` appending "." to a note that already ended with one. Fixed by the D guest edit in `viewModel.ts`.
3. **`missing FROM-clause entry for table "p"`.**
   - Cause: neither `runStages` nor `visualize()`. Classic `rowTrace.ts` ran every subquery alone and treated the failure as "correlated". The workspace `extras.ts` did the same.
   - Both now ask the new `lib/visual/exec/standalone.ts` (`outerDependence(sql)`) first. It uses B's analyzer and derive's `isClosed`, and sends no query.
   - Test: C07, C08 and C19 send zero failing queries through `runStages`, legacy `visualize()` and `traceRows`.
4. **`@@df-pg-position=` marker.**
   - The `browserDb` proxy now decodes rejections of every method, not only `exec` and `query`.
   - `decodeDbError` also cleans `err.stack`.
   - New export: `stripPositionMarker(text)`.
   - In the worker, `console.error` is wrapped so PGlite's own RPC error log prints PostgreSQL's message without the marker.
   - PGlite still logs every failed query in the worker; that logging is library behaviour.
- Commands:
  - `TZ=UTC npx vitest run src/test/sqlvizExecStages.test.ts src/test/sqlvizExecEngine.test.ts src/test/sqlvizExecLegacy.test.ts`: 3 files, 91 passed.
  - Regression run, 14 files: siteVisualize, siteClassicVisualizerData, siteSqlPracticeVizData, siteClassicTeach, siteVisualRowFlow (the filter also matched the `.tsx`, so vitest counted 15 files), siteVisualSetOps, siteSqlFixComments, sqlvizExplainCopy, siteClassicInteraction, siteWorkspaceSqlAdapter, siteClassicViewModel, siteClassicArchitecture, siteSql, siteSqlRunnerSerial.
  - Result: 385 passed, 1 failed. The failure is `siteClassicArchitecture`: "lib/visual/explain imports ./classic/explain/groupKeyText". That import is in E's `lib/visual/explain.ts`, not a C file.
  - `npx tsc --noEmit -p .`: clean on re-run. An earlier run showed a transient error in `sqlvizExplainCases.test.ts`, which is not a C file.

## S18 multi-tab fix (2026-12-09, F stage 3)

Cause: tabs on one dataset share one PGlite connection, through PGlite's leader election (`PGliteWorker.create(w, { id: "sqlp-<dataset>" })`). The transaction lock was per tab, so BEGIN, SAVEPOINT, cursor and ROLLBACK statements from two tabs interleaved. The fixed names `__df_cap` and `__df_stage` collided.

- **`sqlRunner.ts`:**
  - `withTxLock(db, fn(tx), { signal, fresh })` takes an exclusive Web Lock when `db` was registered with `shareConnection(outer, { name, inner, closed })` and `navigator.locks` exists. Otherwise it uses the in-tab queue, as before (node).
  - The holder works on `inner`, the handle without the lock. Inside the lock, never call the locked outer handle: it would deadlock.
  - `fresh` (used by `runRaw` and the stage batch) first sends `ROLLBACK`, which ends a transaction left open by a tab that closed mid-run. When there is none, PostgreSQL only gives a WARNING. Single statements do not send it, so a caller's own BEGIN … COMMIT stays intact.
  - An abort while waiting for the lock gives up the request (`RunCancelled`) and sends nothing.
  - When the holder's connection is thrown away (`closed` rejects), the holder gives the lock back.
  - `runRaw` (Run, Submit, EXPLAIN/EXPLAIN ANALYZE through plan.ts, liveCatalog through execute) goes through it.
  - Cursor and savepoint names are unique per run: `uniqueName()` gives `__df_cap_<tab>_<n>` and `__df_stage_<tab>_<n>`.
  - Tests use `setTxLockManager(m)` to substitute the lock manager.
- **`visual/exec/batch.ts`:** the whole batch runs under `withTxLock(…, { fresh: true })` on the holder's handle. An abort while waiting returns "cancelled" outcomes.
- **`browserDb.ts`:**
  - The handle is now an outer proxy whose `exec` and `query` also wait for the lock, so a schema read never lands inside another tab's transaction. Inside it is the error-position proxy.
  - The lock name is `sqlp-tx-<dataset>`. `terminate()` rejects `closed`, so a holder stuck on a killed worker gives the lock back.
- Not covered: the lab pipeline (`lib/lab/pipeline/stages.ts`) sends its own BEGIN … COMMIT as separate direct statements on its own database id. Those statements are each locked, but the sequence is not. That is unchanged and not in C's scope.
- Tests: `src/test/sqlvizExecMultiTab.test.ts`, 5 tests. Two simulated tabs share one PGlite and a shared Web Locks mock:
  - Concurrent Run, capped cursor, stage batches, EXPLAIN ANALYZE and a DELETE never interleave, and all of them return exact counts.
  - Names are unique.
  - An abort while waiting sends nothing and gives the lock back.
  - A killed holder gives the lock back.
  - With no lock manager, the in-tab queue is used.
  - Sensitivity check: with the cross-tab lock removed, the interleave test fails.
- Commands:
  - `TZ=UTC npx vitest run src/test/sqlvizExecMultiTab.test.ts src/test/sqlvizExecStages.test.ts src/test/sqlvizExecEngine.test.ts src/test/sqlvizExecLegacy.test.ts src/test/siteSql.test.ts src/test/siteSqlRunnerSerial.test.ts src/test/siteWorkspaceSqlAdapter.test.ts src/test/siteWorkspaceSqlSafetyDb.test.ts src/test/siteClassicTeach.test.ts src/test/siteClassicVisualizerData.test.ts src/test/siteSqlPracticeVizData.test.ts src/test/siteVisualRowFlow.test.ts src/test/siteSqlQuestionIntegrity.test.ts src/test/siteSqlReviewDb.test.ts src/test/siteSqlFixTies.test.ts src/test/siteVisualize.test.ts`: 17 files, 538 passed.
  - A second run with the multi-tab test plus 4 visualizer suites: 5 files, 109 passed.
  - `npx tsc --noEmit -p .`: clean.
- Not done: a real two-tab browser run of the fix. F's multitab probe should be re-run on a build.
