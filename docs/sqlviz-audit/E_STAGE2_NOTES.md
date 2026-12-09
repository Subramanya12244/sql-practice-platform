# E stage 2 notes: explanation engine

Status: CP4 reached (2026-12-07). Copy fixes, `lib/questionFacts.ts`, `lib/visual/classic/explain/**` (sections A–G), planExplain copy and tests are in the tree. Nothing committed. Section C/D/E row counts are wired but untested against real stages, because C's `lib/visual/exec/**` (stage runner) is not in the tree yet.

## 1. Copy fixes (E-owned files)
- `lib/visual/classic/teach.ts`: the correlated note now says "Logically, it is evaluated once per outer row; PostgreSQL's planner may run it differently (for example as a join or anti-join), and the Database plan shows how it actually runs." The scalar-subquery line no longer says "computed once". It now says the value does not depend on the outer row. `outcomeText` agrees in number ("1 row gives", "2 rows give").
- `components/visual/classic/stepCopy.ts`: the subquery WHY no longer says "runs first". DISTINCT no longer says "keeps the first row". The CTE REMEMBER no longer says "not stored as a table": materialising is the planner's choice.
- `lib/visual/explain.ts` `sqlSteps`: WITH no longer says "first". FROM is listed before its JOINs. `conceptFor`/`commonMistake` are still keyword copy (used by Python/legacy). D replaces the SQL ExplainPanel.

## 2. Guest edits (each is one contiguous block, re-read right before editing)
- `src/test/siteVisualEngines.test.ts` ~line 274: the expected order is now `FROM` before `LEFT JOIN`, with a `// sqlvizE:` comment (E-04 fix).
- `src/site/lib/visual/planExplain.ts`, NODE_HELP tail + `planNodeHelp` block:
  - CTE Scan text is now "reads the rows of a WITH query that this plan computed and kept" (true when a CTE Scan node exists).
  - Result text no longer contains a digit.
  - Added help for Function Scan, Values Scan, WorkTable Scan, Recursive Union, SetOp, Incremental Sort, Memoize, ProjectSet and Group.
  - Added `JOIN_TYPE_HELP` (Left/Right/Full/Semi/Anti/Right Semi/Right Anti). `planNodeHelp` appends "Join type here: …".

## 3. API for D
```ts
import { explainQuery, explainFromInput, checkDoc } from "lib/visual/classic/explain";
import { questionFacts } from "lib/questionFacts";

explainQuery(analysis: BlockModel /* or QueryAnalysis */, exec?: ExecInput, plan?: PlanInput,
             question?: QuestionFacts, options?: { includeSolutionNotes?: boolean }): ExplainDoc
explainFromInput(input: ExplanationInput & { metrics?: Record<stageId, StageMetrics> }, question?, options?): ExplainDoc
questionFacts(q /* question JSON */): QuestionFacts   // read-only; title, problem, objective, why, pitfalls, watchOutFor,
                                                      // takeaway, tables, expectedColumns, sortRequired, orderBy
```
- The function is pure and synchronous: no network, clock or randomness. The same input gives the same JSON (tested).
- `ExplainDoc = { schemaVersion: 1, sql, sections: ExplainSection[7], lines: LineEntry[] }`.
- `ExplainSection = { id: "A"…"G", key, title, items, status: "complete" | "partial" | "unavailable", reason? }`. The order is always A–G:
  - A `goal`: what is asked. Question text is quoted and labelled `authored`.
  - B `structure`: blocks in dependency order (not execution order), CTE `usedBy`, correlation.
  - C `logical`: logical steps per block, with stage counts when exec is given.
  - D `specifics`: joins, groups/aggregates, windows, subqueries. Correlated subqueries are described "Logically … per outer row", with per-outer-row samples from `subquery-eval` stages.
  - E `result`: output columns, row origin, ordering and ties, final row count.
  - F `pitfalls`: rule checks (`PITFALL_RULES`) plus authored watch-outs and pitfalls. The solution "why" appears only with `includeSolutionNotes`.
  - G `plan`: present only when `plan` is given, every item labelled `plan`.
- `ExplainItem = { id, rule, text, label: SourceLabel, refs: { blockId?, clause?, range?, stageId?, planNode? }[], nums?, quote?, tone?: "info" | "warning" | "positive", depth?: 0 | 1 }`.
  - Use `refs[].range` (SQL offsets) for highlighting and `refs[].stageId` to link a stage.
  - Text uses backticks for code. Render `label` as a badge.
- `lines[]`: one entry per SQL line that belongs to a clause: `{ line, endLine, range, blockId, blockLabel, clause, logicalStep, writtenStep, steps }`. Use it for the line-by-line view.
- Error, unsupported or empty analysis: A is kept, B holds one item with the fallback message, C/D/E are `unavailable`, F keeps only authored notes, and G is built if a plan is given.
- `checkDoc(doc)` returns guard violations, with `[]` meaning clean. Guard rules:
  - A number in text must appear in `nums`, a code span or a quote.
  - A physical claim ("runs first", "materialized", "computed once", "stored as a table" …) is allowed only in a `plan` item.
  - "per outer row" must come with "Logically".
- Labels used: `parsed` (text only), `executed`/`derived`/`illustrative` (copied from the stage), `plan`, `authored`.

## 4. Requests to C (stage runner)
- `ExecInput = { stages: ExecutionStage[], results?: Record<stageId, StageResult>, metrics?: Record<stageId, StageMetrics> }`. Stage ids follow B's `${blockId}#${step}`.
- Needed for counts: `rowCount {value, exact}` on clause stages, `block-result` and `final`, plus `subquery-eval` stages with `perOuterRow` and sample rows (columns + values).
- Optional `StageMetrics`, an E extension in `explain/types.ts`: join matched/unmatched/maxMatches, filter true/false/null, groups, partitions/ties, NULLs per column, orderTies. If a metric is absent, E says nothing about it; it never estimates.
- Plan nodes: `{ type, relation, alias, joinType, cteName, subplanOf, estimatedRows, actualRows, loops }`. `joinType` and `cteName` enable the anti/semi and CTE Scan notes.

## 5. Report to B
- `lib/sqlviz/build.ts`: every JOIN … ON is emitted as two identical `join` clauses (same item, same range).
  - Cause: `addFromItem` (~line 836) calls `addClauseForJoinWithoutOn` before the ON condition is set.
  - `addJoinCondition` (~line 745) then adds the ON clause again.
  - Seen on `SELECT … FROM orders o JOIN order_details d ON … LEFT JOIN x ON …`: clauses come out as from, join, join, join, join, select.
  - B fixed it at the source (regression test in sqlvizParse). E's temporary `withoutRepeatedClauses` guard was removed. The F_CASES sweep asserts that no step repeats, and it passes without the guard.

## 6. Tests (E files)
- `src/test/sqlvizExplainEngine.test.ts` (27): shape and labels for every scenario (text only, with stages, with plan), guard, determinism, B/C/D/E/F/G rules, forbidden-phrase regex.
- `src/test/sqlvizExplainCases.test.ts` (33): every F_CASES query through B's real `analyzeSql`. Checks sections A–G, guard clean, determinism, every block listed in B, no repeated step, distinct block labels.
- `src/test/sqlvizExplainCopy.test.ts` (6): PGlite teach cards (q207, C08, q16), stepCopy, sqlSteps, all free of the forbidden phrases.
- `src/test/sqlvizExplainQuestionFacts.test.ts` (2): all 150 question JSON files.
- Fixtures: `src/test/sqlvizExplainFixtures.ts`. The q207 plan uses the real Hash Right Anti Join estimates.
- Last run (2026-12-07): see section 7.

## 7. Last run
- `npx tsc --noEmit -p tsconfig.json | grep -E "explain/|questionFacts|sqlvizExplain"`: no output. A later whole-project `npx tsc --noEmit -p tsconfig.json | grep "error TS"` also printed nothing; an earlier run counted 5 errors, none in E files.
- `TZ=UTC npx vitest run src/test/sqlvizExplainEngine.test.ts src/test/sqlvizExplainCases.test.ts src/test/sqlvizExplainCopy.test.ts src/test/sqlvizExplainQuestionFacts.test.ts src/test/siteClassicTeach.test.ts src/test/siteVisualEngines.test.ts`: "Test Files 6 passed (6) / Tests 185 passed (185)" (after the GROUP BY key follow-up, 2026-12-08). `npx tsc --noEmit -p tsconfig.json | grep "error TS"`: no output.

## 7b. DISTINCT ON copy (follow-up)
- E files now describe DISTINCT ON by its key: "keeps one row per distinct ON key, the first of each key in the ORDER BY order". Without an ORDER BY they say which row is kept is not defined.
  - `teach.ts` `distinctCard`: new DISTINCT ON branch, using `viz.parsed.distinctOn`.
  - `explain.ts` `sqlSteps`.
  - `explain/logical.ts`: the `distinct-on` step.
  - `explain/result.ts`: E-06.
- Tests: `sqlvizExplainCopy` (PGlite DISTINCT ON card plus `sqlSteps`) and the `sqlvizExplainCases` U04 assertion.
- Not E's file: `lib/visualize.ts:342` (C) still says "Rows that are identical across every selected column are collapsed" for the DISTINCT stage, DISTINCT ON included. C should branch on `p.distinctOn`.

## 7c. GROUP BY ordinal/alias wording (follow-up)
- The teach card used to say "rows with the same 1". It now says "GROUP BY 1 (country): rows with the same country fall into one group" and "gather into N groups by country".
  - A new shared helper does this for copy built from the legacy clause split (`teach.ts` `groupCard`, `explain.ts` `sqlSteps`): `lib/visual/groupKeyText.ts` (`groupKeyMeaning`, `selectItems`). It is a neutral module, so non-classic `explain.ts` may import it; it uses the neutral `lib/visual/rowFlow.ts` splitter.
  - An ordinal names a SELECT item.
  - An alias is resolved only when the input columns (the FROM stage's columns) prove that no input column has that name, which is PostgreSQL's rule. Otherwise it is left as written.
  - `sqlSteps` has no input columns, so it resolves ordinals only.
- explain/**: `keyCode` in `context.ts` uses B's `GroupKey.resolvedExpr`/`via` and `SortKey.selectItemIndex`. Output looks like "`1` (`country`)" and "`2` (`n`)". It is used in goal, logical, specifics and result.
  - Without a schema, B gives only `aliasCandidate`, and the alias stays as written.
- `stepCopy.ts` select REMEMBER was false ("WHERE and GROUP BY cannot use" AS names). It now says WHERE and HAVING cannot; GROUP BY and ORDER BY may name an output column, by name or position.
- Tests:
  - `sqlvizExplainCopy`: the resolver unit, `sqlSteps`, and PGlite group cards for an ordinal, an alias, and an input column that wins over an alias.
  - `sqlvizExplainCases`: ordinal plus ORDER BY 2 on B's analyzer, and the alias with and without a schema.

## 8. Open
- Wire to C's stage runner when it lands, then add an exec-backed F_CASES sweep (counts labelled `executed`).
- The SQL ExplainPanel rewrite is D's job. `explain.ts` `conceptFor`/`commonMistake` are unchanged keyword copy.
- With two identical subqueries the labels say "first"/"second" (textual order), and identical warnings are merged into one item with all refs.
