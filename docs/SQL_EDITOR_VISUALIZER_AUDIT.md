# SQL editor and visualizer audit

- **Date:** 2026-12-07.
- **Tree:** `sqlviz/next-gen` at `262eab0`, which is production `main`, live at https://dataforge.dataforge-learn.workers.dev.
- **Method:** six agents ran a read-only audit under [SQLVIZ_NEXT_CONTRACT.md](roadmap/SQLVIZ_NEXT_CONTRACT.md). Every claim was checked against real PGlite (PostgreSQL 18.6) on Northwind, or on the live site in Chrome.
- **Full findings, with file:line evidence:** in [sqlviz-audit/](sqlviz-audit/):
  - A: the editor;
  - B: parsing and structure, plus [B_INTERFACES.md](sqlviz-audit/B_INTERFACES.md);
  - C: execution;
  - D: the visualizer UI;
  - E: explanations;
  - F: the QA baseline, plus [F_CASES.md](sqlviz-audit/F_CASES.md), the ground truth for the 20 required cases and more.

| Area | Critical | High | Medium | Low/Info |
| --- | --- | --- | --- | --- |
| A Editor | 0 | 6 | 13 | 10 |
| B Parsing | 1 | 9 | 8 | 7 |
| C Execution | 0 | 3 | 9 | 6 |
| D Visualizer UI | 1 | 7 | 8 | 6 |
| E Explanations | 0 | 7 | 8 | 7 |
| F QA baseline | 0 | 4 | 5 | 8 |

## 1. What exists today

| Piece | Today | Verdict |
| --- | --- | --- |
| Editor | Monaco 0.55.1 from a pinned CDN, with timeout and retry; `SqlEditor` on question pages and the playground, `CodeEditor` elsewhere | Keep. Extend it into a language service. |
| Completion | One regex `aliasMap` over the whole document (`SqlEditor.tsx:106-116`) | Replace with a scope-aware provider built on the parser. |
| Parser | `pgsql-ast-parser` 12.0.2. It parses 82 of 108 probes and 164 of 174 real question queries. It rejects `WITH RECURSIVE` (no column list), every window frame, named windows, INTERSECT and EXCEPT, GROUPING SETS, and apostrophes in comments. It attaches a UNION's trailing ORDER BY to the wrong branch. | Not enough for the brief. |
| Visualizer steps | A **fixed 9-step template**, driven by a **regex clause splitter** over the main SELECT only (`sqlClauses.ts`, `visualize.ts`). The rows are real. CTE bodies, subqueries, correlation and set-op branches get no steps. | Needs a new architecture underneath, keeping the classic UI shell. |
| Execution | PGlite in a worker, one transaction at a time per database (rolled back). No hard-coded data. | Keep the engine. Add a stage runner and a safety policy. |
| EXPLAIN | Both `EXPLAIN (FORMAT JSON)` and `EXPLAIN (ANALYZE, FORMAT JSON)` work in PGlite with real fields. | Keep, with fixes (C-03, labels). |
| Explanations | Keyword-picked copy (`teach.ts`, `stepCopy.ts`, `explain.ts`). | Replace with a deterministic generator built on the structure. |

The answer to the brief's question ("derived from syntax or hard-coded templates?") is **both**. The step list is a fixed template. The step contents are real rows, computed by pasting clause text together. That pasting is what produces the wrong numbers below.

## 2. Defects in production now

All of these were reproduced on real data. None of them is fixed until this upgrade ships.

- **Wrong numbers labelled "executed".**
  - With `GROUP BY 1`, the visualizer shows 91 rows going into 1 group and then 1 row after HAVING. The truth is 21 groups, then 8 (C-01).
  - A window function with nested parentheses in `OVER (...)` is treated as an aggregate: the visualizer claims 100 rows become 1 (B-14, critical).
  - A phantom GROUP BY step appears when an aggregate sits inside a scalar subquery (F-10).
  - `DISTINCT ON` produces `DISTINCT DISTINCT ON` (B-15).
- **No safety policy.**
  - A `WITH x AS (DELETE …) SELECT` query reran its DELETE in all 15 stage queries (C-02).
  - "Run EXPLAIN ANALYZE" executes any statement, including DML (C-03).
  - Everything is rolled back inside the learner's own browser, so no data is lost and no server is involved. It still breaks the read-only rule.
- **False statements about execution.** The copy says:
  - "PostgreSQL evaluates it again for each outer row" (`teach.ts:89`). For q207 the real plan is a Hash Right Anti Join.
  - a subquery "runs first" (`stepCopy.ts:21`);
  - "WITH builds … first" (`explain.ts:64`).
- **A broken panel.** The question page's ExplainPanel gets no run data (`QuestionPage.tsx:333`). "Why did this output happen?" always says "Run your code first."
- **Execution limits do not work.**
  - The statement timeout has no effect in PGlite. The only real limit is killing the worker after 8 s, which reloads the dataset.
  - Stale visualizations keep sending queries and hold the database lock.
  - The 1,000-row cap is applied only after all rows have been transferred.
- **Editor.**
  - Completion offers wrong tables for unknown aliases, nothing for CTE or derived-table aliases, and inserts `products.x` under `FROM products p`, which PostgreSQL rejects.
  - It suggests "SELF JOIN".
  - Errors lose PostgreSQL's `position`.
  - Cmd+Enter runs the query from anywhere on the page.
- **Performance.**
  - The whole classic visualizer (about 215 KB minified) loads on every question page, even when Visualize is never opened (F-03).
  - `sql-formatter` (73,922 B gzip) loads for a single button. With only the postgresql dialect it would be about 20 KB.
- **UI.**
  - A 3-CTE query gets 3 steps.
  - Correlated subqueries show no inner values.
  - Nested IN shows only the outermost result.
  - UNION ALL is labelled UNION, with an invisible highlight.
  - At the real pane width (about 510 px), the board starts about 470 px down.
  - Group colours, the mermaid chart and the React Flow controls ignore Theme Studio.
  - Animation speed ignores Motion Studio. Reduced motion does work.

## 3. Reusable as-is

- Monaco loader, CSP and themes.
- The PGlite engine and dataset loading.
- The serialised `runRaw`.
- The EXPLAIN JSON path.
- The classic visualizer shell, the playback controls and reduced-motion handling.
- `teach.ts` numbers, `errorHelp`, `resultCompare.diagnose`, `planExplain` and the hint ladder.
- The question JSON objective, "why", pitfalls and column table: all 150 questions have them. Sections A and F can quote them verbatim.

**Proven exact stage capture (C).** All 13 constructs can be captured by executing derived SQL, each with an equivalence argument, on Northwind:

- CTE outputs;
- FROM subqueries;
- scalar values;
- IN lists;
- EXISTS per outer row;
- correlated subqueries per outer row, with parameters (25/25 verdicts matched);
- join matched and unmatched rows;
- the filtered set;
- groups;
- HAVING;
- set-op branches;
- window partitions and frames (exact only in the learner's own SELECT);
- recursive iterations (exact only for UNION ALL).

Running every stage in one read-only transaction, with a savepoint per stage, works and keeps `now()` stable.

**Baseline QA (F).**
- 46 relevant vitest files: 1,063 tests passed.
- 106 visualizer and editor e2e tests, desktop: all passed.
- Entry bundle: 260,005 B JS (budget 285,000) and 42,505 B CSS (budget 47,000).
- Editor typing: p99 22 ms.
- No parsing happens on keystrokes.

## 4. Decisions: defaults applied in stage 2

The owner can override any of these.

| # | Decision | Default |
| --- | --- | --- |
| S1 | Structure parser | **Add `libpg-query` 18.3.0.** It is PostgreSQL 18's own grammar, the same version as PGlite. MIT licence. It parsed 108/108 probes and 173/174 real queries; the one it rejected is invalid in PostgreSQL too. It costs about 326 KB gzip wasm plus 22 KB JS and is **lazy-loaded**, never in the entry bundle. `pgsql-ast-parser` stays for the safety policy and as the fallback. The brief allows this choice after evaluation. F measures the real cost. |
| S2 | Where the parser runs | Main thread, lazy, debounced, cached, about 0.5 ms per query. |
| S3 | Data-changing SQL | The Learning visualizer refuses DML and data-changing CTEs with an honest message. DML questions (Q184–Q191) stay "not visualizable" in Learning Mode. Plan Mode may show plain `EXPLAIN` (estimates only, no execution). |
| S4 | `EXPLAIN ANALYZE` | Only for statements the parser verifies as read-only. Runs in a read-only transaction that is rolled back. |
| S5 | Planner statistics | Run `ANALYZE` once after the dataset loads, so estimates are realistic. The plan view says so. Results and grading are unaffected. |
| S6 | Timings | Rows and loops are shown by default. Timing sits behind "show timing (one run in this browser)". PG18 "actual rows" is a per-loop average; it is labelled as such and totals are not invented. |
| S7 | Step counts | Complex queries get more steps, which is intended. F updates spec expectations, each with a comment. Existing test ids are kept. |
| S8 | Modes | A **Learning \| Database plan** switch at the top of the visualizer. The existing "Execution plan" tab becomes Plan Mode and keeps its test ids. |
| S9 | Group colours | Theme heat tints plus printed keys, instead of six fixed hues. |
| S10 | Layout | A's IDE layout: resizable and collapsible panels, and the visualizer pane may grow beyond 40rem. Phones get tabs. |
| S11 | The B-14 window bug | Fixed in this release. No separate hotfix, because nothing deploys without approval. |
| S12 | "New here?" strip | It must not cover the editor or visualizer. A adjusts its position. |
| S13 | Completion scope | Completion applies only to DataForge SQL editors, but to both `SqlEditor` and `CodeEditor` in SQL mode. It never offers anything not in the active schema or the query's own CTEs and aliases. |
| S14 | Mobile editor | Monaco stays, with panels as tabs. No second editor. |
| S15 | Cmd+Enter | Runs only when the editor has focus. Never from text inputs. The Run button is unchanged. |
| S16 | Formatter | Load the postgresql dialect only, lazily. Intentional output changes (CTE bodies) are accepted, with tests. |
| S17 | Explanation ownership | E owns the copy (`teach.ts`, `teachData.ts`, `stepCopy.ts`, `explain.ts`) and the new generator. D owns the components. Per-row lineage covers correlated rows (per outer row) and join matched/unmatched only; full lineage is out of scope. Plain EXPLAIN runs on demand in Plan Mode. Authored pitfalls appear in section G, labelled "authored". |
| S18 | Several tabs sharing one PGlite | F checks this in a browser in stage 3. |

## 5. Stage 2: ownership and interfaces

**Shared interfaces.** B turns [B_INTERFACES.md](sqlviz-audit/B_INTERFACES.md) into `frontend/src/site/lib/sqlviz/types.ts` **first** (checkpoint CP1). Everyone codes against it and re-reads `B_STAGE2_NOTES.md` for API status.

- C may downgrade a stage label but never upgrade one.
- Every stage and explanation item carries a source label: executed, derived, illustrative, plan, parsed or authored.

The primary owner edits freely. A **guest edit** is one contiguous block, re-read right before editing, and listed in your notes. `package.json`: B adds the dependency and F fixes the `check:bundle` argument; both are guest edits of distinct lines.

| Agent | Owns |
| --- | --- |
| A Editor | new `lib/sqlEditor/*` (language service, completion provider, markers, format, shortcuts); `components/SqlEditor.tsx`; `components/CodeEditor.tsx` (SQL mode); new `components/sql-ide/{IdeLayout,SchemaExplorer}.tsx`; the question page layout in `pages/QuestionPage.tsx` (D owns the `Panel id="visualize"` block); `lib/monacoTheme.ts`; the onboarding strip position (guest edit) |
| B Parsing | new `lib/sqlviz/**`: `types.ts`, the lazy libpg-query adapter, the analyzer, the block model, the dependency graph, `scopeAt`, the syntax registry and range cleanup. Also fixes in `lib/sqlClauses.ts` and `lib/sqlAst.ts` where legacy callers remain. The libpg-query dependency. `src/test/sqlvizParse*` |
| C Execution | new `lib/visual/exec/**` (derive, exactness, batch, stageRunner, cache, plan); additive changes to `lib/sqlRunner.ts`, `lib/browserDb.ts` and `lib/pglite.worker.ts` (error position, cancellation, one time budget, row caps applied in the worker, ANALYZE on load); the viz and EXPLAIN ANALYZE safety policy; the data side of `lib/visual/planExplain.ts`; `lib/visualize.ts` (moves to the new pipeline); `src/test/sqlvizExec*` |
| D Visualizer UI | `components/VizViewClassic.tsx`; `components/visual/classic/*`; `RowFlowClassic.tsx`; the classic CSS; new `lib/visual/classic/viewModel.ts`; the timeline, structure tree, CTE graph, join, group, window and correlated views, grids, the plan ledger (PlanTree and ExplainPanel UI) and the explanation renderer; the question page `Panel id="visualize"` block, including **lazy-loading** VizViewClassic (one import line in QuestionPage, a guest edit) |
| E Explanations | new `lib/visual/classic/explain/**`; `lib/questionFacts.ts`; `lib/visual/classic/{teach,teachData}.ts`; `components/visual/classic/stepCopy.ts`; `lib/visual/explain.ts`; the copy strings in `planExplain.ts` (guest edit); tests |
| F QA | `src/test/sqlvizCases*.test.ts` (the F_CASES ground truth against B, C and E as they land); new `e2e/sqlviz-*.spec.ts`; the lazy workspace enrichment chunks (`workspace/sources/enrichment.ts`); the `check:bundle` argument fix; then **stage 3** final QA |

Checkpoints:

1. **CP1:** `types.ts` exists, from B.
2. **CP2:** `analyzeSql` handles all of F_CASES in node, from B.
3. **CP3:** `stageRunner` captures F_CASES stages exactly in node, from C.
4. **CP4:** `explainQuery` produces sections A–G with source labels, from E.
5. **CP5:** the classic visualizer renders everything, from D. The editor is integrated and synchronised, from A.
6. **CP6:** F's case suite and e2e pass. Then stage 3.
