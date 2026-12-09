# SQL editor and execution visualizer upgrade: coordination contract

Owner brief: "DATAFORGE — NEXT-GENERATION SQL CODE EDITOR & EXECUTION VISUALIZER" (2026-12-07).

## Where the work happens

- Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-sqlnext`.
- Branch: `sqlviz/next-gen`.
- Base: production `main` `262eab0`.
- Live site: https://dataforge.dataforge-learn.workers.dev.
- `frontend/node_modules` is installed.

## Product rules from the brief

1. **Upgrade the original SQL Practice Visualizer in place.** This means `VizViewClassic`, `components/visual/classic/*`, `lib/visual/classic/*` and the question page's visualize panel.
   - Do not replace it with SQL Cinema or a separate standalone app.
   - Read the history first: `docs/SQL_PRACTICE_ORIGINAL_VISUALIZER_RESTORATION.md`, `docs/SQL_VISUALIZER_ORIGINAL_ARCHITECTURE.md`, `docs/SQL_VISUALIZER_UPGRADE_CONTRACT.md`.
   - The earlier "do-not-touch" rule on these files is lifted for this upgrade only. It is replaced by "extend, keep what works, and keep the existing visualizer e2e specs passing" (for example `sql-practice-release-matrix`, `sql-practice-visualizer-qa`).
2. Do not change SQL Problems content (`public/data/q/*`, question markdown) unless an independently verified defect requires it.
3. **Real data only.**
   - Intermediate results come from executing SQL in the existing PGlite engine.
   - Anything that cannot be executed as a stage is labelled "derived" or "illustrative".
   - Never hard-code example tables.
   - Never rewrite SQL into a form whose equivalence is not proven.
4. **Three orders, never conflated:**
   - textual order;
   - pedagogical logical order;
   - the physical plan, from PostgreSQL `EXPLAIN`, plus `EXPLAIN ANALYZE` only for verified read-only statements.
   Do not claim a CTE is materialised or a subquery runs first. Never fabricate costs, rows or timings; label estimated vs actual.
5. **Parser, not regex.**
   - Use the existing `pgsql-ast-parser` (12.0.2) unless the audit proves it inadequate for a required construct. Then adding or replacing a parser is an explicit, justified decision recorded in the audit.
   - A supported-syntax registry decides what is visualised.
   - Anything unsupported gets an honest fallback message.
6. **Keep the layers separate:** parser adapter, structure analyser and block model, CTE and subquery resolvers, stage model, intermediate capture, explanation generator, and renderers (timeline, tree, data grids, plan viewer).
7. **Performance.**
   - Lazy-load heavy modules.
   - Debounce analysis, with no parse on every keystroke.
   - Cache parsed results.
   - Cancel stale runs.
   - Cap previews.
   - Keep the editor responsive.
   - The entry bundle must stay within `npm run check:bundle` (285,000 B gzip JS, 47,000 B CSS).
8. No paid APIs, no AI-generated explanations, no new external services. A new npm dependency needs a written justification and a size measurement in the audit.
9. Preserve existing questions, saved progress, preferences, grading and every route.
10. Use the Theme Studio tokens: all presets, user fonts, motion preferences and reduced motion.

## Hard process rules

1. Do not commit, push, merge, rebase or deploy. Never use `git stash`. Never touch another worktree.
2. Do not report anything as passing unless you ran it. Quote the command and the result.
3. Machine load: up to six agents share one laptop.
   - Run targeted tests only: `TZ=UTC npx vitest run <files>`.
   - Only agent F, in the final stage, runs the full vitest and the full Playwright suite.
   - For a private build: `DF_DIST=dist-site-s<letter> node scripts/build-site.mjs`, served with `node scripts/serve-dist.mjs <dir> --port 58<NN>`. Delete it when done.
4. Live checks are anonymous and read-only. Do not create accounts.
5. Keep your notes file current. Usage limits can interrupt you, and the coordinator resumes you from it.

## Stage 1: audit (read-only)

Each agent writes only `docs/sqlviz-audit/<LETTER>_AUDIT.md`.

- **Evidence** is file:line, or a command plus its output.
- **Findings format:** a table with ID | Area | Severity | Finding | Evidence | Reuse / change.
- **End with:**
  - "Reusable as-is";
  - "Needs architectural change";
  - "Stage 2 proposal", with exact files to own and the interfaces you need from others;
  - "Open questions".

Areas:

- **A, editor experience.**
  - The current Monaco setup: loader, CDN, CSP, themes.
  - Language features: keywords, completion, schema awareness, aliases, CTE names, formatting, markers, shortcuts.
  - Layout, resizable panels and mobile.
  - Where the editor lives: QuestionPage, PracticePanel, workspace, playground.
  - What is reusable.
- **B, parsing and query structure.**
  - `pgsql-ast-parser` coverage, tested on real queries: CTEs (incl. recursive), all subquery forms, correlated references, set ops, window frames, FILTER, CASE, LATERAL, DISTINCT ON, GROUPING SETS.
  - Location info for highlighting.
  - Existing `sqlAst.ts`, `sqlClauses.ts`, `queryGraph.ts`, `lib/visual/classic/vizSource.ts` and others.
  - Is the current visualizer syntax-derived or template-based?
  - Propose the **block model and stage model interfaces** (TypeScript) in `docs/sqlviz-audit/B_INTERFACES.md`.
- **C, execution and intermediate results.**
  - `browserDb`, `sqlRunner` (now serialised), the PGlite worker, `visualize.ts`, `rowTrace` and `rowFlow`.
  - How stages are executed today.
  - Safe execution: read-only checks, statement timeouts, row caps, cancellation, transaction rollback.
  - `EXPLAIN` / `EXPLAIN ANALYZE` (`planExplain.ts`, `ExplainPanel`, `PlanTree`).
  - Which stages of CTEs, subqueries (incl. correlated, per outer row), joins (matched and unmatched), groups and windows can be captured exactly by executing derived SQL. Each one needs a proof of equivalence.
- **D, visualizer and interaction design.**
  - `VizViewClassic`, `components/visual/classic/*`, `Playback`, `MotionToggle`, `RowFlowClassic`, `QueryDiagram`, `ExplainPanel`.
  - The current timeline and controls.
  - What it shows for complex queries today. Run real CTE, subquery and window queries on the live question page and screenshot them.
  - Theme and motion token use.
  - The design direction for the timeline, the structure tree, the data grids and the dependency diagram.
- **E, explanation engine.**
  - Existing explanation sources: `teach.ts`, `teachData.ts`, `stepCopy`, `ExplainPanel`, `sqlReview.ts`, `compareSolutions.ts`, `errorHelp.ts`, question explanation fields.
  - What is generic vs structure-aware.
  - How to generate the brief's sections A–G from the block model plus execution metadata, without AI.
- **F, integration and QA baseline.**
  - Inventory the visualizer, editor and SQL tests (vitest and e2e) and run the relevant ones as a baseline.
  - Measure the current bundle and route chunks for question pages, plus editor responsiveness.
  - Write the **20 required real-world test queries** against the real datasets (Northwind and the other practice DBs) in `docs/sqlviz-audit/F_CASES.md`. Run each in PGlite (node) and record the real result: row count and the first rows. These are the ground truth.
  - Add malformed and unsupported cases.
