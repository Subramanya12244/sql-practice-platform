# DataForge SQL editor and execution visualizer: upgrade report

| | |
|---|---|
| **Brief** | "Next-generation SQL code editor & execution visualizer" (owner, 2026-12-07) |
| **Branch** | `sqlviz/next-gen`, worktree `sql-practice-platform-sqlnext`, based on `262eab0` |
| **Release 1** | `fd12b6e`, live 2026-12-09, deploy run 48250444100, verified on the live site |
| **Release 2** | the fix for two tabs sharing a dataset (S18), the test fixes and this report, deployed after the owner's "once done deploy". See §9. |
| **Audit** | [SQL_EDITOR_VISUALIZER_AUDIT.md](SQL_EDITOR_VISUALIZER_AUDIT.md), plus the per-area files in [sqlviz-audit/](sqlviz-audit/) |

The original SQL Practice visualizer was upgraded in place. SQL Cinema was not used, and no standalone app was built. The work used no paid APIs, no AI services and no AI-written explanation text.

## 1. Agents

Six agents ran in three stages:
1. Stage 1 audited each area read-only.
2. Stage 2 implemented each agent's own area under an ownership table.
3. Stage 3 was QA by agent F.

| Agent | Task ID | Area | Notes |
|---|---|---|---|
| A | `ada5036f8da21e1e1` | Editor, language service, IDE layout | [A_AUDIT](sqlviz-audit/A_AUDIT.md), [A_STAGE2_NOTES](sqlviz-audit/A_STAGE2_NOTES.md) |
| B | `ad2e7b83a2c4377bb` | Parser, block model, scope, syntax registry | [B_AUDIT](sqlviz-audit/B_AUDIT.md), [B_INTERFACES](sqlviz-audit/B_INTERFACES.md), [B_STAGE2_NOTES](sqlviz-audit/B_STAGE2_NOTES.md) |
| C | `a10494b279f6def42` | Execution engine, stage capture, safety, plans | [C_AUDIT](sqlviz-audit/C_AUDIT.md), [C_STAGE2_NOTES](sqlviz-audit/C_STAGE2_NOTES.md) |
| D | `a87cdecb00fb03253` | Visualizer UI: classic visualizer upgraded | [D_AUDIT](sqlviz-audit/D_AUDIT.md), [D_STAGE2_NOTES](sqlviz-audit/D_STAGE2_NOTES.md) |
| E | `aa7c3a02c335236f6` | Explanation engine (deterministic) | [E_AUDIT](sqlviz-audit/E_AUDIT.md), [E_STAGE2_NOTES](sqlviz-audit/E_STAGE2_NOTES.md) |
| F | `a069b4fe39c402945` | QA, the 20 required cases, performance, stage 3 | [F_AUDIT](sqlviz-audit/F_AUDIT.md), [F_CASES](sqlviz-audit/F_CASES.md), [F_STAGE2_NOTES](sqlviz-audit/F_STAGE2_NOTES.md), [F_STAGE3_QA](sqlviz-audit/F_STAGE3_QA.md) |

## 2. Before and after

| Area | Before (262eab0) | After |
|---|---|---|
| Visualizer steps | A fixed 9-step template from a regex clause splitter, covering the main SELECT only | Built from PostgreSQL's own parse tree. Each CTE (including recursive iterations), subquery, derived table and set-operation branch gets its own steps. |
| Intermediate rows | Built by gluing clause text together. `GROUP BY 1` showed 1 group instead of 21, window functions were treated as aggregates, a phantom GROUP BY step appeared, and DISTINCT ON was doubled | Real PGlite results from derived SQL that cites an equivalence rule. Labels can only go down. |
| Correlated subqueries | Not shown; the copy wrongly said "PostgreSQL evaluates it again for each outer row" | A per-outer-row view showing the outer value, the subquery result and the verdict. It is labelled as logical evaluation; the physical plan is in Plan Mode. |
| Data-changing SQL | A DML CTE ran 15 times inside visualization; EXPLAIN ANALYZE ran DML (both rolled back) | Learning Mode refuses it and executes nothing. EXPLAIN ANALYZE runs only on statements verified read-only. Plain EXPLAIN is still allowed for DML. |
| Plans | One "Execution plan" tab | A Learning \| Database plan switch and a plan ledger: estimated rows, then actual rows per loop and loops after ANALYZE, with timings behind a toggle and a statistics note. Nothing is invented. |
| Explanations | Text chosen by keyword, some of it false ("runs first") | A deterministic engine producing sections A–G, with a source label on every item. A guard blocks numbers that don't come from data, physical claims outside plan items, and "per outer row" without "Logically". |
| Editor completion | A regex alias map. It suggested wrong tables, inserted `products.x` under an alias, and offered "SELF JOIN" | Aware of scope, aliases, CTEs and derived tables. Only names from the catalog or the query itself are offered. |
| Editor extras | Errors lost their position; Cmd+Enter worked anywhere on the page; the formatter was 74 KB and loaded up front | Errors are marked at PostgreSQL's position. Hover shows the type and table. Shortcuts work only when the editor has focus. The formatter is postgresql-only, 18 KB, and loads on first use. |
| Layout | Fixed panes; the welcome strip covered the editor | Resizable, collapsible IDE panes (the visualizer can take up to 75%). The welcome strip sits in the page flow. Phones get a Problem / Editor / Results switcher. |
| Execution limits | Statement timeout had no effect; stale runs couldn't be cancelled; the row cap was applied after transfer | A time budget per visualization, real cancellation, row caps applied in the worker, and a cross-tab transaction lock. |
| Loading | The visualizer was eager on every question page (about 215 KB) | The visualizer, parser and formatter are all lazy (§6). |

## 3. Features delivered

### Editor (A)
- **Language service** (`lib/sqlEditor/*`):
  - completion, hover and markers;
  - PostgreSQL error positions plus parser diagnostics, debounced to 500 ms;
  - the formatter and shortcuts.
- **Wiring:** SqlEditor, CodeEditor (SQL mode), EditorFallback and the workspace EditorPanel.
- **New components:** `IdeLayout` (keyboard-resizable splitter with `role=separator`; sizes saved per page), `SchemaExplorer` (inserts at the cursor) and `OnboardingSlot`.
- **Scope source:** B's `scopeAt`, falling back to a lexical scope. Each answer is labelled parsed, repaired, last-good or lexical.

### Parser and structure (B)
- **Parser:** `libpg-query` 18.3.0, PostgreSQL 18's own grammar, matching PGlite's PostgreSQL 18.6. The wasm is lazy-loaded. If it fails to load, `pgsql-ast-parser` takes over and every result is labelled "limited".
- **`analyzeSql` output:**
  - blocks;
  - clauses with exact source ranges;
  - joins;
  - group keys, with ordinals and aliases resolved by PostgreSQL's input-column-first rule;
  - window specs, including frames and named windows;
  - DISTINCT ON;
  - the statement kind and a read-only verdict.
- **Real question corpus (174 queries):**
  - 162 parse fully and 3 partly (function in FROM);
  - 8 are refused (DML/DDL questions q184–q191);
  - 1 is invalid in PostgreSQL too (q71's draft).

### Execution (C)
- **Stage capture:** `lib/visual/exec/*` (`derive`, `exactness`, `batch`, `stageRunner`, `cache`, `plan`, `safety`, `standalone`).
- **Transactions:** one read-only transaction per visualization, with a savepoint per stage and a stable `now()`.
- **Correlated subqueries:** evaluated with typed parameters per outer row. The sample takes one row per distinct correlation value, alternating kept and removed rows.
- **Captured stage kinds:**
  - join matched and unmatched rows;
  - groups and HAVING;
  - window partitions and frames;
  - set-operation branches;
  - recursive iterations.
- **Engine additions:**
  - PostgreSQL error `position`;
  - generation and abort signals;
  - a time budget;
  - a worker-side row cap with a `truncated` flag;
  - ANALYZE on dataset load;
  - a cross-tab Web Lock `sqlp-tx-<dataset>` (S18).

### Visualizer (D)
- **Learning view:** runs on C's `runStages` and is rendered by `ClassicPipelineView`. Main-query steps that map onto an original stage keep the original row board, teach card and tables. If the pipeline can't load, the original path renders.
- **New components:**
  - `ClassicModeSwitch`, `ClassicPlanLedger` and `ClassicStructureTree` (an ARIA tree synced with the editor through A's `editorBridge`);
  - `ClassicCteGraph` (its own SVG, replacing mermaid), `ClassicExplainDoc` (sections A–G) and `SourceChip`;
  - the correlated view;
  - the refusal UI.
- **Styling:** group colours use theme heat tints with printed keys, the React Flow controls are themed, and the Motion Studio speed is honoured.

### Explanations (E)
- **Engine:** `lib/visual/classic/explain/**`, called as `explainQuery(analysis, exec?, plan?, question?)`. It is pure and deterministic, and its output is tested as JSON for stability.
- **Quoted text:** `lib/questionFacts.ts` takes the authored objective, why and pitfalls from the question JSON, labelled "authored".
- **Copy fixes:**
  - correlated-subquery wording is now logical, not physical;
  - DISTINCT ON wording is corrected;
  - GROUP BY ordinal and alias wording now names the expression;
  - the AS-name rule now says WHERE and HAVING can't use output names, but GROUP BY and ORDER BY can.

## 4. Supported syntax

The source of truth is `lib/sqlviz/registry.ts`. Every entry is backed by a probe query in `src/test/sqlvizParseRegistry.test.ts`, 77 tests in all.

**Full: structure plus executed or derived stages (60 entries).**
- **Statements:** SELECT, VALUES, TABLE.
- **CTEs:** single, several, chained, recursive.
- **Subqueries:** scalar, IN, NOT IN, EXISTS, NOT EXISTS, ANY/ALL/SOME, correlated, derived table, nested, LATERAL.
- **Joins:** INNER, LEFT, RIGHT, FULL, CROSS, comma, NATURAL, USING, self join, multi-condition.
- **Filtering and grouping:** WHERE; GROUP BY (including by position and by output alias); aggregates without GROUP BY; HAVING.
- **Aggregates:** with DISTINCT; with FILTER; ordered aggregates; WITHIN GROUP.
- **Expressions:** CASE, nested CASE, casts.
- **Window functions:** PARTITION BY, ORDER BY, frames (ROWS / RANGE / GROUPS), EXCLUDE, named windows.
- **DISTINCT:** DISTINCT and DISTINCT ON.
- **Set operations:** UNION, UNION ALL, INTERSECT, EXCEPT, mixed operators, parenthesised inputs, and ORDER BY / LIMIT after a set operation.
- **Ordering and paging:** ORDER BY, LIMIT, OFFSET, FETCH FIRST.

**Structure only: block tree, clauses and highlight; stages illustrative (11 entries).** These are honestly labelled:
- CTEs with [NOT] MATERIALIZED (stages are capped at `derived`; see §8);
- WITH inside a subquery;
- SEARCH / CYCLE;
- parenthesised joins;
- GROUPING SETS / ROLLUP / CUBE;
- FETCH … WITH TIES;
- FOR UPDATE / FOR SHARE;
- functions in FROM;
- volatile functions such as `random()` and `now()`.

**Unsupported: an honest refusal and nothing executed (4 entries).**
- data-changing CTEs;
- INSERT / UPDATE / DELETE / MERGE;
- CREATE / ALTER / DROP;
- utility statements.

Plain EXPLAIN is still available for these in Plan Mode.

This release does not claim full SQL support. The claims above are limited to what the registry tests and the case suites (§5) exercise.

## 5. Evidence: the 20 required cases and more

The ground truth is [F_CASES.md](sqlviz-audit/F_CASES.md) and `src/test/sqlvizCases.data.ts`: 32 queries with their real PGlite results.
- C01–C20 are the brief's 20 required cases.
- X01–X04 cover recursive CTEs (Northwind and HR), INTERSECT and EXCEPT.
- M01–M04 are malformed or semantically wrong queries.
- U01–U04 cover LATERAL, GROUPING SETS, `random()` and DISTINCT ON.

| Suite | Tests | What it proves |
|---|---|---|
| `sqlvizCasesGroundTruth` | 34 | All 32 queries match their real PGlite results through the app's runner |
| `sqlvizCasesAnalyze` (B) | 34 | Block structure matches for every case |
| `sqlvizCasesStages` (C) | 35 | See below |
| `sqlvizCasesExplain` (E) | 64 | See below |
| `sqlvizExecStages` / `Engine` / `Legacy` / `MultiTab` | 55 + 22 + 7 + 5 at first report, more after follow-ups | Construct checks against independent queries, the audit regressions (C-01, B-14, F-10), safety, cache and cancel, error positions, plan labels, and two tabs never interleaving |
| `sqlvizParse*` (B) | 253 with neighbours | Parser, registry, scope, fallback, legacy fixes |
| `sqlvizExplain*` (E) | 205 with neighbours | Determinism, labels, banned phrases, copy rules |
| `sqlEditor*` (A) | 47 | Completion (29/29 with both scope sources), formatter, shortcut focus rule, catalog, markers |

**`sqlvizCasesStages` (C) proves:**
- the final stage of every case equals the real result;
- C12's three CTE outputs match independent counts;
- C07 and C08 are evaluated per outer row;
- C03 has 2 unmatched customers;
- X01's recursion adds 1, 5 and 3 rows;
- U03 has no derived stage labelled executed;
- data-changing SQL is refused, and the table is unchanged afterwards.

**`sqlvizCasesExplain` (E) proves:**
- sections A–G are present and every item is labelled;
- nothing is fabricated and no banned phrases appear;
- the output is deterministic;
- with C's capture attached, the counts it states are counts that actually ran.

Screenshots:
- [qa/live-2026-12-07/](sqlviz-audit/qa/live-2026-12-07/) has the owner-review set, including `GROUP BY 1` before (live 262eab0, 1 group) and after (21 groups);
- [qa/stage3/](sqlviz-audit/qa/stage3/) has the stage 3 set.

## 6. Performance and bundle

| Item | Baseline (262eab0) | After |
|---|---|---|
| Entry JS (gzip; CI budget 285,000) | 260,005 B | 261,866 B in release 1; 262,269 B with the S18 fix |
| Entry CSS (gzip; budget 47,000) | 42,505 B | 43,291 B |
| Same-origin JS on q01's first load | 603,715 B | 427,974 B (workspace enrichment now loads per domain). After Run All: +275,445 B (baseline +272,198 B). After opening Visualize: +165,707 B plus the wasm (baseline +0 B, because the old visualizer was eager). |
| Visualizer (VizViewClassic) | eager, about 215 KB minified | lazy, 85,911 B gzip, loaded on Visualize |
| Formatter | 73,922 B, loaded up front | 17,648 B, loaded on first Format |
| Parser: `analyze` + libpg-query loader + wasm | none | 22,089 + 16,756 + 324,037 B gzip, loaded after the first editor focus or edit, or on Visualize. A plain page view requests no wasm (checked on the live site). |
| Typing p99 | 22.0 ms | 20.6 and 20.7 ms on a quiet machine (load average about 2.1 to 2.4); p50 about 12 ms; 0 long tasks; nothing is parsed per keystroke |
| Parse cost | none | About 0.5 ms per query in the analyzer. `scopeAt` p95 is 9.4 ms per completion request; the lexical fallback is 0.5 ms. |

## 7. QA (stage 3)

All results are in [F_STAGE3_QA.md](sqlviz-audit/F_STAGE3_QA.md).

On a fresh build:
- `tsc`: 0 errors;
- lint: clean;
- content registry: current;
- full vitest: 349 files, 12,089 passed, 38 skipped;
- build: 1,563 pages;
- prerender check: ok;
- bundle check: ok.

The deploy pipeline repeated all of these and passed (run 48250444100).

**End-to-end runs:**
- **First full run** (desktop and mobile; stopped at 905 of 1,012 tests): 805 passed, 19 distinct failing tests.
  - 17 came from F's own run helpers, which looked for the row chip in the wrong element.
  - 2 were the sign-in smoke test on a private build without Supabase settings. These are expected; the live site shows Sign in.
- **Rerun on the live site with the fixed helpers:**
  - 89 passed;
  - 2 flaky (a QUIC network error, and mobile axe passing on retry);
  - 2 failed: the Cmd+Enter test needed a real text field (spec fixed), and the two-tab test found the S18 bug.
- **Later live reruns:**
  - the full release matrix, desktop and mobile: 84 of 84 passed, including the 5 stale-data tests that had timed out;
  - the mobile specs the first run never reached: 105 passed, 11 skipped, and 3 failed (all Visual Notes, F3-02, outside this upgrade);
  - the rewritten editor spec: 5 passed.
- **S18:** two tabs on one dataset interleaved transactions through PGliteWorker's shared leader connection.
  - Live before the fix: 71 console errors. One tab lost its row count, and the other fell back to 4 steps.
  - After the fix (cross-tab Web Lock and per-run cursor names, §9), on the build: 0 console errors, both tabs showed correct counts and the pipeline view, and `sqlviz-runtime`, `sqlviz-visualizer` and the stale-data tests passed 32 of 32 on desktop and mobile.
- **axe**, desktop and mobile: the question page and the visualizer in Learning and Plan mode have no serious or critical issues.

**Live checks on fd12b6e:**
- main routes return 200 and unknown pages 404;
- Sign in is present;
- a q01 page view logs 0 console errors and requests no wasm, which loads once after Visualize;
- the pipeline is active (`data-source-pipeline="stages"`);
- `GROUP BY 1` shows 21 groups;
- no internal references leak;
- a DML CTE is refused;
- at 390 px there is 0 sideways overflow and 0 console errors.

## 8. Limitations and open items

- **Not full lineage.** Per-row lineage covers correlated subqueries (per sampled outer row) and joins (matched and unmatched). Other stages show their row sets and counts, not which input rows each output row came from.
- **Correlated sampling.** Up to N outer rows are evaluated, one per distinct correlation value and verdict, and the UI says so. The values are exact; they are not exhaustive.
- **Some steps are not exact.**
  - Structure-only features (§4) have illustrative stages.
  - Recursive steps are labelled derived, never executed.
  - Volatile functions are never labelled executed.
- **MATERIALIZED CTEs are labelled `derived`.** The capture runs the CTE body as its own query.
- **Plain EXPLAIN still runs on every visualization.** History and Supabase sync store `planCost`. This is a documented deviation from S17 (on demand); it is estimate-only and read-only.
- **The LEFT JOIN view borrows the original join view.** C's capture does not yet include a sample of unmatched rows.
- **Lab pipeline transactions.** The lab pipeline (`lib/lab/pipeline/stages.ts`) sends its own BEGIN … COMMIT as separate statements. Each statement waits for the cross-tab lock, but the sequence as a whole does not. This is unchanged from before.
- **Not verified in Firefox or WebKit.** The lazy parser was checked loading in Chrome, Firefox and WebKit; the full end-to-end suite ran in Chrome only.
- **Supabase sync is not verified** against a real staging project. This standing caveat applies from earlier releases too.
- **F3-02 (outside this upgrade):** on live, text typed into the Visual Notes hub search in the first few seconds after load is ignored. After that it works. Three `visual-notes` e2e tests fail on live and pass on a local build.
- **F3-04 (cosmetic):** on a phone, about a second after tapping "Results" in the section switcher, the underline returns to "Editor", because the results sit inside the editor section. The tap itself scrolls to the results correctly.
- **Build plugin.** `vite.site.config.ts` has a small plugin, `libpg-query-no-eager-wasm`, that drops the package's import-time wasm fetch. Without it, page views requested a relative `.wasm` path and got a 404.

## 9. Release 2 (fix-forward)

Changes since `fd12b6e`:
- **S18 multi-tab fix (C):**
  - `sqlRunner.ts`, `batch.ts` and `browserDb.ts` use the cross-tab Web Lock;
  - cursor and savepoint names are unique per run;
  - an aborted wait sends nothing, and a dead lock holder frees the lock;
  - new test `sqlvizExecMultiTab.test.ts` (5 tests, including a check that it fails without the lock).
- **E2E fixes (F):**
  - the `runAll` helpers in `sqlviz-helpers.ts` and `sql-practice-release-matrix.spec.ts` now read the row chip from the "Last run" summary;
  - the Cmd+Enter spec now types in the site search field;
  - spec changes for the intended step-count changes (S7), each with a comment: the LEFT JOIN step, one JOIN step per join in the three-table case, and the phone switcher;
  - new specs `sqlviz-a11y` and `sqlviz-runtime`.
- **F3-03 fix (lead):**
  - for a DELETE or UPDATE, the legacy `sqlAst` reader iterated the statement's single `from` node, so the Structure tab under the refusal showed "object is not iterable". It now iterates only a real FROM list;
  - internal JavaScript errors are never shown as parser messages;
  - there is a regression test in `sqlvizParseLegacy.test.ts`.
- **Documentation:** the stage 3 QA record, 33 stage 3 screenshots, and this report.
