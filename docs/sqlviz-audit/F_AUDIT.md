# F_AUDIT: integration and QA baseline

Agent F, stage 1 (read-only audit), 2026-12-07.
- Worktree: `sql-practice-platform-sqlnext`, branch `sqlviz/next-gen`, base `262eab0`.
- No source file was changed, and nothing was committed.
- This audit wrote only this file and `docs/sqlviz-audit/F_CASES.md`.
- Temporary files: the private build `frontend/dist-site-sF` (+ `-server`), and the scripts `frontend/.tmp-sF-measure.mjs` and `frontend/.tmp-sF-typing.mjs`. All were deleted at the end; see "Cleanup".

Scratch scripts and logs are in `/private/tmp/claude-501/s/043377805808/scratchpad/sF/`. This folder can be cleared; every number that matters is quoted here.

## 1. Test inventory

### 1.1 Vitest (`frontend/src/test`), editor, SQL execution, grading and visualizer

46 files were selected out of 336. The selection was by import (`browserDb`, `sqlRunner`, `visualize`, `lib/visual/classic`, `components/visual/classic`, `VizView*`, `sqlAst`, `sqlClauses`, `queryGraph`, `CodeEditor`/`SqlEditor`/`monaco*`, `planExplain`, `rowFlow`/`rowTrace`, `setOps`, `sqlReview`, `compareSolutions`, `errorHelp`, `resultCompare`, `formatSql`, `PracticePanel`, `QuestionPage`), then checked by hand. The test counts are from the baseline run.

| File | Tests | Covers | DB |
|---|---|---|---|
| **Original visualizer (classic)** | | | |
| `siteClassicArchitecture.test.ts` | 20 | Static guardrails from `SQL_VISUALIZER_ORIGINAL_ARCHITECTURE.md`/`…UPGRADE_CONTRACT.md`: the QuestionPage uses VizViewClassic (not Cinema) and the file boundaries. | none |
| `siteClassicInteraction.test.tsx` | 26 | ClassicPlayer, ClassicSql, the row board and the one `useClassicStep`: interaction, motion, a11y. | PGlite |
| `siteClassicLayout.test.tsx` | 13 | VizViewClassic host states (loading/empty/ready), the compact step bar, horizontal table scroll. | stub |
| `siteClassicPlayerInit.test.tsx` | 6 | The step count equals the stage count in the first render. | stub |
| `siteClassicSum.test.tsx` | 13 | The aggregation step (CALC, SUM per group, ROUND, output rows), including reduced motion. | PGlite |
| `siteClassicTeach.test.ts` | 65 | Teaching cards (`lib/visual/classic/teach.ts`): every number checked against the DB. Also `parseCtes` (incl. `WITH RECURSIVE a(x,y)`) and `findWindowItems` (incl. a `ROWS BETWEEN` frame). | PGlite |
| `siteClassicVisualizerData.test.ts` | 28 | Classic `rowTrace`/`rowFlow`: ctid identities, FROM/WHERE/JOIN lanes, EXCEPT, volatile. | PGlite |
| `siteClassicVisualizerUi.test.tsx` | 10 | Classic UI with a fixed-row PGlite stand-in that records the derived SQL. | stub |
| `siteSqlPracticeOriginalVisualizer.test.tsx` | 13 | The ORIGINAL visualizer in the DOM on the SQL Practice host. | PGlite |
| `siteSqlPracticeVizData.test.ts` | 26 | QA matrix (data layer): visualize + traceRows + teachSteps against INDEPENDENT reference queries. | PGlite |
| `siteSqlPracticeVizUi.test.tsx` | 29 | QA matrix (DOM): stable test ids, `data-step-index` sync. | PGlite |
| `siteSqlPracticeStale.test.ts` | 18 | `vizSource`: which execution is visualized (current, last successful, stale). | none |
| `siteSqlPracticeStaleNotice.test.tsx` | 10 | ClassicStaleNotice text and states. | none |
| **Visualizer data layer (shared)** | | | |
| `siteVisualize.test.ts` | 13 | `visualize()` stage walk with exact counts, LEFT JOIN, windows, DISTINCT, unsupported input, `compareSolutions`. | PGlite |
| `siteVisualEquivalenceSql.test.ts` | 34 | Visualizing never changes what the learner gets (Query Cinema `visualize()` vs a plain run). | PGlite |
| `siteVisualRowFlow.test.ts` | 28 | The same 331-line suite as `siteClassicVisualizerData`, but against the Cinema copies `lib/visual/rowTrace.ts`/`rowFlow.ts`. The diff is only 2 import lines: two parallel implementations. | PGlite |
| `siteVisualRowFlow.test.tsx` | 10 | RowFlow UI with the stub. | stub |
| `siteVisualSetOps.test.ts` | 37 | UNION/INTERSECT/EXCEPT stages on real PostgreSQL semantics. | PGlite |
| `siteVisualEngines.test.ts` | 45 | Playback reducer (play/pause/seek/keys), `planExplain` node help, `stageCompare`, other engines. | none |
| `siteVisualUi.test.tsx` | 16 | ExplainPanel and the trace UI (mostly Python, plus ExplainPanel). | none |
| `siteQueryGraph.test.ts` | 6 | `queryGraph` diagrams from the AST: clause order, alias resolution, CTE deps, set-op branches, the refusal path, clause ranges. | none |
| `siteClauses.test.ts` | 5 | `sqlClauses.parseSelect`: top-level split, CTEs, DISTINCT, windows, refusal, LEFT JOIN chains. | none |
| `siteSqlFixComments.test.ts` | 21 | SQL-007: comments ignored when classifying, clause ranges point into the original text. | none |
| **Workspace SQL adapter (also a visualizer)** | | | |
| `siteWorkspaceSqlVisualize.test.ts` | 45 | Adapter `visualize()` model checked against independent queries (CTE, INTERSECT, frames, volatile). | PGlite |
| `siteWorkspaceSqlVisualizer.test.tsx` | 2 | Adapter visualizer in the DOM. | PGlite |
| `siteWorkspaceSqlAdapter.test.ts` | 62 | SQL ExecutionAdapter run/grade on Northwind. | PGlite |
| `siteWorkspaceSqlSafetyPolicy.test.ts` | 164 | `adapters/sql/policy.ts` (pgsql-ast-parser), what each level allows or blocks. | none |
| `siteWorkspaceSqlSafetyDb.test.ts` | 157 | Blocked SQL never executes. "Grading is the same with a policy": all 150 questions + 387 Daily SQL exercises. | PGlite |
| **Execution and grading** | | | |
| `siteSql.test.ts` | 15 | `compareResults` (order, numeric equality, ties, column names) + `sqlRunner` on Northwind. | PGlite |
| `siteSqlRunnerSerial.test.ts` | 2 | `runRaw` serialises wrapped transactions per DB (visualizer + Submit at once). | PGlite |
| `siteSqlQuestionIntegrity.test.ts` | 23 | Every question's reference query on real PGlite. | PGlite |
| `siteSqlFixExpectedOutput.test.ts` | 5 | "Expected output" samples are real rows. | PGlite |
| `siteSqlFixTies.test.ts` | 11 | LIMIT-inside-a-tie reference queries are graded fairly. | PGlite |
| `siteMasterSqlFailureKind.test.ts` | 12 | A failed submit is filed under the right kind / notebook category. | PGlite |
| `siteStressAndResource.test.ts` | 6 | `MAX_DISPLAY_ROWS`, multi-join load, rollback isolation (+ Python watchdog). | PGlite |
| `sitePractice.test.ts` | 10 | Insights, coach (`errorHelp`), multiset row diff, browser DB features, `parsePlan`. | PGlite |
| `siteSqlReview.test.tsx` / `siteSqlReviewDb.test.ts` | 8 / 2 | SQL review panel: equivalent forms (correlated subquery vs join). | PGlite |
| `siteGuidedQuery.test.ts` | 2 | Guided query on an unregistered dataset fails as the real DB does. | stub |
| **Editor** | | | |
| `siteMonacoTheme.test.ts` | 7 | Monaco theme palette, WCAG AA contrast, no ember in syntax colours, the CodeEditor wiring. | none |
| `siteRuntimeResilience.test.tsx` | 10 | Monaco CDN failure: bounded wait, message, Retry, textarea fallback. | none |
| `formatSql.test.ts` / `siteFormatSql.test.ts` | 2 / 3 | `formatStandardSql` (sql-formatter): layout, tokens preserved, empty input. | none |
| `resultView.test.ts` | 4 | Result grid sort/filter, error-position fallback. | none |
| **Question page** | | | |
| `siteHintFixFB.test.tsx` | 15 | QuestionPage solution tab and hint flags (renders QuestionPage). | stub |
| `siteMasterCoach.test.tsx` | 4 | `PracticePanel` Coach (CodeEditor mocked). | none |

**Baseline run.** Command, run from `frontend/`: `TZ=UTC npx vitest run <the 46 files above>`.

```
 Test Files  46 passed (46)
      Tests  1063 passed (1063)
   Duration  96.86s (transform 19.34s, setup 8.35s, collect 68.85s, tests 567.51s, environment 18.47s, prepare 8.88s)
EXIT 0
```

### 1.2 Playwright (`frontend/e2e`) covering SQL execution and the visualizer

| Spec | Tests | Covers |
|---|---|---|
| `sql-practice-release-matrix.spec.ts` | 42 on desktop (14 matrix queries × light/dark, plus 14 others) | RELEASE MATRIX on `/questions/q01-product-revenue`: every query kind (SELECT-WHERE, INNER/LEFT/3-table JOIN, GROUP BY, HAVING, ORDER BY NULLs, LIMIT/OFFSET, subquery, CTE, window, NULL behaviour, …). Results panel, final result, rows in/out per stage and region sync are checked against an independent Node PGlite. No console errors and no `ctid` probe errors. |
| `sql-practice-visualizer-qa.spec.ts` | 30 on desktop | QA on the real route at 1440×900 (and 390×844 in `mobile`), light/dark: test ids, `data-step-index` sync, step walk, no horizontal scroll, screenshots (`QA_SHOTS=1`). |
| `sql-practice-original-visualizer.spec.ts` | 11 on desktop | The question page shows the ORIGINAL visualizer (stage buttons, 5 tabs, shared playback, row motion) and not Cinema. The other tabs work. An invalid query is not visualized. `/query-visualizer` is unchanged. |
| `sql-practice-stale.spec.ts` | 7 | What the Visualize tab shows after Run, failures, edits, repeated runs and History (vizSource in the browser). |
| `phase5-flows.spec.ts` | 16 on desktop | Acceptance flows with the real PGlite grader and seeded localStorage (SQL submit → progress/notebook). |
| `workspace.spec.ts`, `workspace-discovery.spec.ts`, `daily-workspace.spec.ts`, `phase6-lab.spec.ts`, `projects-lab.spec.ts` | — | SQL runs and grading in other hosts (workspace, Daily, Lab, Projects). Not run here: they are outside the question-page visualizer, and some load Pyodide. |
| `smoke.spec.ts`, `prod-smoke.spec.ts`, `a11y-*.spec.ts`, `visual-engines.spec.ts` | — | Route smoke, hydration, a11y, engines. Agent F runs these in the final full-suite stage. |

**Baseline run** (desktop only, workers 1, `--retries=0` so that flakes are visible), against the private build served by `node scripts/serve-dist.mjs dist-site-sF --port 5861`:

```
E2E_BASE_URL=http://localhost:5861 npx playwright test e2e/sql-practice-release-matrix.spec.ts e2e/sql-practice-visualizer-qa.spec.ts \
  e2e/sql-practice-original-visualizer.spec.ts e2e/sql-practice-stale.spec.ts e2e/phase5-flows.spec.ts --project=desktop --workers=1 --retries=0
```

```
  106 passed (13.8m)
EXIT 0
```

Per file: release-matrix 42, visualizer-qa 30, original-visualizer 11, stale 7, phase5-flows 16. With `--retries=0` there were **0 failed, 0 flaky, 0 skipped**, so this baseline has no known failures.
- The slowest files were release-matrix (7.5 min) and visualizer-qa (3.3 min).
- The `mobile` project was not run (desktop only, as briefed).

## 2. Bundle and route baseline

### 2.1 Entry bundle

`DF_DIST=dist-site-sF node scripts/build-site.mjs` finished with exit 0:
- `Client and SSR bundles compiled in 50.0s`;
- prerendered 1563 pages, then 150 OG images;
- about 3 min wall time in total.

`npm run check:bundle` cannot be pointed at another directory. The script hardcodes the path (`package.json:17`: `node scripts/check-bundle-size.mjs dist-site`), so `npm run check:bundle -- dist-site-sF` runs `… dist-site dist-site-sF`. That still reads `dist-site` and exits 2 ("dist-site/index.html not found"). The script itself takes the directory as `argv[2]` (`scripts/check-bundle-size.mjs:16`):

```
$ node scripts/check-bundle-size.mjs dist-site-sF
[bundle-size] entry js: 260,005 B gzip (budget 285,000) ok  /assets/site-Cwij7ZFL.js
[bundle-size] entry css: 42,505 B gzip (budget 47,000) ok  /assets/style-CeXT97dk.css
EXIT 0
```

Headroom: **JS 24,995 B (8.8 %)**, **CSS 4,495 B (9.6 %)**. Any stage-2 code that lands in `site-*.js` takes from this headroom.

### 2.2 JS on `/questions/q01-product-revenue`

Script: `frontend/.tmp-sF-measure.mjs` (deleted).
- Setup: Chrome via Playwright, 1440×900, cold context.
- Data sources: `performance.getEntriesByType("resource")`, plus the Playwright network log for worker fetches.
- Same-origin sizes are gzip level 6 of the built file, the same measure `check:bundle` uses. The local server does not compress.
- CDN sizes are the real transfer (`encodedBodySize`).

| Phase | Same-origin JS | gzip | raw | CDN (Monaco 0.55.1, jsdelivr) | Other |
|---|---|---|---|---|---|
| **First load** (hydrated 307–381 ms, Monaco visible 1.9–2.6 s, FCP 164–284 ms) | 74 files | **603,715 B** (entry 260,005 + route 343,710) | 1,934,086 B | 11 files, **774,328 B transferred** (3,826,187 decoded) + `editor.worker` 63,017 B | `/data/index.json` 169,304 B raw (40,670 gz), `/data/topics.json` 2,254 B |
| **+ Run All** | 4 files | **+272,198 B** | | 0 | the PGlite runtime: `pglite-*.wasm` 10,498,455 raw / 3,674,341 gz, `pglite-*.data` 6,248,214 / 1,839,325, `initdb-*.wasm` 300,129 / 129,100, `northwind.sql` 38,644 / 13,249 |
| **+ open Visualize** (`classic-viz` visible 152–160 ms after the click; row data 163 ms) | **0 files** | **+0 B** | | 0 | none |

Cumulative same-origin JS after Visualize: **875,913 B gzip**.

Largest first-load chunks (gzip):
- `site` 260,005;
- `formatSql` (sql-formatter) **73,922**;
- `QuestionPage` 61,077 (includes VizViewClassic and the classic visualizer);
- `PracticePanel` 20,705;
- `sql-hints-g1` 16,569, `sql-bank-2` 14,894, `python-library-2` 13,877, `sql-bank-1` 13,679, `python-library-1` 10,569, `daily-mixed-4` 10,039;
- `react-resizable-panels` 9,727;
- `sqlAst` 9,154;
- `daily-pandas-3` 7,467;
- `EditorFallback` 6,560;
- `ExplainPanel` 4,932;
- `sqlClauses` 4,240;
- `queryGraph` 3,277;
- `nearley` 2,709;
- `compareSolutions` 2,240;
- `SetOpView` 2,140;
- `PlanTree` 1,974.

Run All adds:
- `pglite.worker` 211,611 (1,254,147 raw);
- `index-myFfjpq6` (pgsql-ast-parser) **41,281**;
- `index-COsLnV0O` (PGlite client) 10,840;
- `policy` 8,466.

### 2.3 Editor responsiveness

Script: `frontend/.tmp-sF-typing.mjs` (deleted).
- Setup: fresh question page, desktop. The editor is focused through the Monaco API.
- Input: a 759-character CTE + window query, typed with `page.keyboard.type(…, { delay: 25 })`.
- Latency is measured from keydown to the next frame (`requestAnimationFrame` → `setTimeout`).
- Long tasks come from a `PerformanceObserver('longtask')`. The CPU profile comes from CDP `Profiler`, at a 200 µs sampling interval.

| Document | Keystrokes | keydown→next frame p50 / p95 / p99 / max | Long tasks | CPU in parser/formatter chunks (`index-myFfjpq6`, `nearley`, `formatSql`) | New requests while typing |
|---|---|---|---|---|---|
| empty → 759 chars | 759 | 12.6 / 20.2 / 22.0 / 25.1 ms | 0 | **0.0 ms** | 0 |
| 9,635-char document (+759) | 759 | 12.9 / 20.2 / 21.6 / 23.8 ms | 0 | **0.0 ms** | 0 |

Where the CPU went over the run:
- Monaco `editor.api` about 1.9 s, which is about 2.5 ms per key;
- `site-*.js` (React) about 0.34 s;
- layout reads (`getClientRects`/`getBoundingClientRect`) about 0.55 s;
- `PracticePanel` about 30 ms.

**Nothing parses on a keystroke today.** The keystroke path is:
1. `onEditorChange` → `setSql` (`src/site/components/PracticePanel.tsx:152`);
2. a 600 ms debounced `saveDraft` (`:153-154`);
3. `QuestionPage` re-runs `vizSource()` (`src/site/pages/QuestionPage.tsx:106`), which is a string normalise and compare.

The visualizer analyses only the pinned or executed SQL (`VizViewClassic.tsx:98-112`, keyed on `body`), never the draft. Stage 2 must keep it that way: any live structure view on the draft must be debounced and cached (contract rule 7).

## 3. Findings

| ID | Area | Severity | Finding | Evidence | Reuse / change |
|---|---|---|---|---|---|
| F-01 | Bundle | Info | The entry is within budget, with JS headroom 24,995 B and CSS 4,495 B. | §2.1 command output | Stage-2 code must not enter `site-*.js`. Re-measure at every stage. |
| F-02 | Tooling | Low | `npm run check:bundle -- <dir>` silently checks `dist-site`, not `<dir>`. | `package.json:17`, `scripts/check-bundle-size.mjs:16`. The run exits 2 with "dist-site/index.html not found". | Private builds use `node scripts/check-bundle-size.mjs dist-site-s<letter>`. Optional fix: `"check:bundle": "node scripts/check-bundle-size.mjs"`, with the default kept in the script. |
| F-03 | Route weight | High | The whole classic visualizer loads on first load of every question page, even when Visualize is never opened. Opening Visualize loads **0** new JS. | `QuestionPage.tsx:4` imports `VizViewClassic` statically. `VizViewClassic.tsx:11-31` statically imports `visualize`, `sqlAst`, `queryGraph`, `rowTrace`, `teach`, `RowFlowClassic`, `SetOpView`, `PlanTree`. `classic-viz` and `rowflow-identity` are in `QuestionPage-BkTW5bCx.js`. §2.2: +0 B after Visualize. | Put the upgraded visualizer behind a `lazy()` boundary (`lib/lazyPage.tsx` pattern). Esbuild metafile estimate: ≈215 KB minified of visualizer-only source (`teach.ts` 42 K, `rowFlow` 22 K, `rowTrace` 18 K, `visualize` 17 K, `RowFlowClassic` 16 K, `VizViewClassic` 13 K, …). Moving it off first load frees that much before anything new is added. |
| F-04 | Route weight | Medium | sql-formatter (**73,922 B gzip**) is on first load, but is used only when Format is clicked. | `src/components/SqlEditor.tsx:4` (static `formatStandardSql`), used at `:340`. Chunk `formatSql-CT-9W3Dg.js`. | `await import("../utils/formatSql")` on click, as `QueryVisualizerPage.tsx:45` already does. This is agent A's file. |
| F-05 | Route weight | Medium (out of scope) | A SQL question page loads all 12 workspace enrichment chunks, about 107 KB gzip. About 60 KB of that is Python/pandas/NumPy content. | `src/site/workspace/sources/enrichment.ts:10` (`import.meta.glob`) and `:20` (`Promise.all` over every file). §2.2 chunk list. | Record for the owner. Not part of this upgrade. |
| F-06 | Route weight | Info | pgsql-ast-parser (41,281 B gzip) first loads at **Run All**, from the SQL policy, not from the visualizer. It is already in memory when visualization starts. | `src/site/workspace/adapters/sql/policy.ts:499` (`loadParser`); §2.2 "+ Run All". | The stage-2 parser adapter can share one parse cache with the policy. If the parser is replaced (B), the policy's parse path must move too, or both ship. |
| F-07 | Editor | Info | Typing is responsive and nothing parses on a keystroke. | §2.3: p99 ≤ 22 ms, 0 long tasks, 0.0 ms in parser chunks, at both document sizes. | Use it as the regression baseline. Stage 2: debounced analysis only, and re-measure with the same script shape. |
| F-08 | Editor | Info | The question page uses `src/components/SqlEditor.tsx` (via `PracticePanel.tsx:8`), not `src/site/components/CodeEditor.tsx`. Monaco comes from the jsdelivr CDN, 774 KB transferred on first load, and is outside `check:bundle`. | `PracticePanel.tsx:8`, `monacoLoad.ts:16` | Agent A owns this. Noted for integration: the Monaco transfer is not counted by the bundle budget. |
| F-09 | Parser | High | pgsql-ast-parser 12.0.2 rejects `WITH RECURSIVE` (no column list), `INTERSECT`, `EXCEPT`, window frames (`ROWS BETWEEN`) and `GROUPING SETS`. `analyze()` then falls back to the clause splitter and loses every CTE, for example C20's 3 CTEs. | `npx vite-node …/sF/parse-min.ts`: 5 FAIL, 3 OK (LATERAL, DISTINCT ON, FILTER). F_CASES C20, X01–X04, U02. Agrees with `B_AUDIT.md` lines 30–45. | This is B's decision (parser choice). The ground-truth cases cover each failing construct. |
| F-10 | Visualizer | High | A phantom **GROUP BY** stage appears when an aggregate sits in a scalar subquery of the SELECT list. | `visualize.ts:139`: `grouped = … AGG.test(c.select)` with the regex at `:67`. F_CASES C05 (`from>where>group by>select>order by` for a query with no GROUP BY) and C19. | Decide grouping from the AST block (top-level GROUP BY or top-level aggregate), never from a regex over the text. Stage-2 regression test: C05 and C19. |
| F-11 | Visualizer | High | CTE bodies and subqueries are never staged, and correlation is never shown. The 3-CTE chain in C12 shows `from>select>order by>limit`; the depth-4 nesting in C09 shows `from>where>select>order by`. | F_CASES "Baseline today" lines for C05–C14, C19, C20, X01, X02 | This is the core of the upgrade (B block model, C capture). The cases give the expected block and dependency structure. |
| F-12 | Visualizer | Medium | Errors are reported badly. A typo in the first keyword (M01) gets "Only SELECT queries can be visualized." Engine errors (M02–M04) produce partial stage lists that repeat the same message 2–3 times. | F_CASES M01–M04 | One honest error state: show the parser/engine message with its position. Keep `sql-practice-original-visualizer` "an invalid query … nothing is visualized" passing. |
| F-13 | Visualizer | Medium | The GROUPING SETS derived SQL is broken: `syntax error at or near "("`, plus an irrelevant hint about SELECT aliases. | F_CASES U02 | The supported-syntax registry should refuse this with a fallback message instead of deriving SQL. |
| F-14 | Tests | Low | There are two parallel row-trace implementations, each with an identical 331-line suite. The classic one is `lib/visual/classic/rowTrace.ts`/`rowFlow.ts`; the Cinema one is `lib/visual/rowTrace.ts`/`rowFlow.ts`. | `diff siteClassicVisualizerData.test.ts siteVisualRowFlow.test.ts` gives 2 import lines | Stage 2 extends the classic copy only (contract rule 1). Do not "fix" the Cinema copy by accident. |
| F-15 | Tests | Medium | Coverage gaps. None of the 46 vitest files or the sql-practice e2e specs mention `GROUPING SETS`, `LATERAL` or `DISTINCT ON`. `WITH RECURSIVE` appears only in a `parseCtes` unit (`siteClassicTeach.test.ts:528`) and the policy tests. No test asserts staged CTE bodies, staged subqueries or correlation. | `grep -l` over the 46 files + `e2e/sql-practice-*.spec.ts` | F_CASES is the ground truth for these. Stage-2 tests (owned by F) assert against it. |
| F-16 | Data | Info | Facts about reduced Northwind that matter for test design:<br>• row counts: categories 8, suppliers 29, products 77, customers 91, employees 9, shippers 3, orders 100, order_details 250;<br>• 2 customers without orders (FISSA, PARIS); 2 products never sold (9, 17);<br>• 1 order with NULL `employee_id`, so an inner join to employees gives 99 rows;<br>• 15 unshipped orders; dates 1996-01-01..1998-12-28;<br>• 89 distinct customers over 100 orders, so per-customer window partitions have only 1–2 rows: partition by employee instead (C16). | `npx vite-node …/sF/explore.ts` queries | Use these facts in stage-2 test design. |
| F-17 | Grading | Info | Grading invariants are already well guarded:<br>• `siteWorkspaceSqlSafetyDb` regrades all 150 questions and 387 Daily SQL exercises;<br>• `siteSqlRunnerSerial` checks that the visualizer and Submit cannot poison one connection;<br>• `siteVisualEquivalenceSql` checks that visualizing does not change results. | §1.1 | Keep all three green at every stage. New derived-SQL capture must go through the same serialised `run` queue (`VizViewClassic.tsx:92-97`). |

## Reusable as-is

- **Test harnesses.**
  - The PGlite-in-node pattern (`siteSqlPracticeVizData.test.ts:20-25`) with `canon()`/independent `ref()` queries.
  - The e2e helpers in `sql-practice-visualizer-qa.spec.ts`: `openQuestion`, `setSql` through `window.monaco`, `runAll`, `openVisualizer`, `readSync`/`expectSync` on `data-step-index`.
  - Stage-2 specs should import or copy these rather than invent new selectors.
- **The stable test ids and `data-step-index` contract**: `classic-viz`, `classic-sql`, `classic-step-rail`, `classic-explain`, `classic-tables`, `rowflow`, `classic-progress`. The existing specs depend on them, so keep them.
- **The serialised run queue** in VizViewClassic and `runRaw` serialisation (F-17).
- **`sqlAst.volatileFunctions`** and the volatile short-circuit: U03 is flagged correctly.
- **The set-operation stages** (`siteVisualSetOps`): UNION ALL, INTERSECT and EXCEPT stage correctly even though the AST parser fails on INTERSECT/EXCEPT.
- **The private-build workflow**: `DF_DIST` + `serve-dist.mjs` + `node scripts/check-bundle-size.mjs <dir>`. The measurement scripts here are short; their logic is in §2.2–2.3 for re-use.

## Needs architectural change

1. **A lazy boundary for the visualizer host (F-03).** Today it is a static import from QuestionPage. The upgraded visualizer (block model, resolvers, capture, renderers) must load on demand, on opening Visualize or on idle after the first Run. This takes it off the first load.
2. **Stage decisions from the block model, not from regexes over clause text (F-10, F-11, F-13).** The template walk in `visualize.ts` cannot express CTE bodies, subqueries or correlation. It also mis-detects grouping.
3. **One error and fallback path (F-12)**, driven by the supported-syntax registry.
4. **A parser able to read recursive CTEs, INTERSECT/EXCEPT, frames and GROUPING SETS (F-09)**, or an explicit registry fallback for each. This is B's decision. F needs the decision before writing the stage-2 assertions for C20, X01–X04 and U02.

## Stage 2 proposal (agent F)

**Files to own.** All are new test files, so they collide with no one:
- `frontend/src/test/sqlvizCases.ts`: the F_CASES data as a typed module (`id`, `dataset`, `sql`, `expected` with columns/rowCount/first3/order, and `structure` with blocks, CTE deps and correlation), generated from F_CASES. This is the one source for every stage-2 test.
- `frontend/src/test/sqlvizGroundTruth.test.ts`: runs every case in PGlite through `execute()` and asserts the recorded results. It guards against data drift.
- `frontend/src/test/sqlvizBlockModel.test.ts`: asserts B's block model and CTE/subquery resolvers against `structure` for each case (block count, CTE dependency edges, correlated references, nesting depth).
- `frontend/src/test/sqlvizStages.test.ts`: asserts C's captured stages. Each `executed` stage's row count must equal an independent query. Each `derived`/`illustrative` stage must carry its label. C05/C19 must have no phantom GROUP BY.
- `frontend/src/test/sqlvizExplain.test.ts`: E's generated sections must reference only real numbers from the run (same style as `siteClassicTeach`).
- `frontend/e2e/sqlviz-next.spec.ts`: on `/questions/q01-product-revenue`, a desktop and mobile subset (C03, C08, C12, C16, C19, C20, X01, M01, U03). It checks the structure tree, the timeline and the grids against the Node PGlite reference, plus the fallback for unsupported constructs.
- Final stage: the full vitest + full Playwright run, `check:bundle`, the route JS measurement and the typing-latency re-measurement, compared with §2.

**Interfaces I need from others:**
- **B**: the exported block model types (`B_INTERFACES.md`) and a pure function `analyzeBlocks(sql): Promise<BlockModel | Unsupported>`. It must run in node, with no DOM. B also decides the parser for F-09.
- **C**: `captureStages(model, run): Promise<Stage[]>`, where each stage has `provenance: "executed" | "derived" | "illustrative"`, `sql`, `rowCount`, `sample` and a `cap` flag. It must be callable in node with a PGlite-backed `run`.
- **D**: stable `data-testid`s for the new structure tree, timeline, grids and plan viewer, plus the `data-step-index` sync on each, listed in D's stage-2 notes before F writes e2e.
- **E**: `explain(model, stages): Sections` as a pure function in node.
- **A**: the editor test ids and the debounce interval for any live analysis, so the typing-latency test can assert "no parse within N ms of a keystroke".

## Open questions

1. **Parser choice (F-09).** Does B replace or augment pgsql-ast-parser? If a new dependency is added, F will re-measure the Run-All and Visualize JS deltas (§2.2), since today the parser arrives at Run All through the policy.
2. **Load trigger.** Should the visualizer chunk load on "Visualize" click only, or prefetch on idle after the first successful Run? This trades a click delay of about 150 ms today against first-load weight.
3. **F-04 and F-05** are cheap route wins outside the visualizer. Does the owner want them in this upgrade, F-04 by agent A, or left alone?
4. **CTE fan-out.** Should a CTE referenced twice (C12 `order_totals`, C19 `order_value`, C20 `monthly`) show once or per use? This affects the block-model test assertions.
5. **The mobile e2e baseline was not run** in stage 1 (desktop only, as briefed). Should F run the `mobile` project of the 4 sql-practice specs before stage 2 starts, to catch existing failures?

## Cleanup

- The server was stopped (`pkill -f "serve-dist.mjs dist-site-sF --port 5861"`). Afterwards `curl http://localhost:5861/` returned `000`.
- `frontend/dist-site-sF`, `frontend/dist-site-sF-server`, `frontend/.tmp-sF-measure.mjs` and `frontend/.tmp-sF-typing.mjs` were deleted.
- `git status --short` afterwards showed only `?? docs/roadmap/SQLVIZ_NEXT_CONTRACT.md` and `?? docs/sqlviz-audit/`. No tracked file was modified.
