# Phase 6 stage 3: lab UI notes (case studies, debugging challenges, pipeline playground)

Date 2026-12-05. Branch `phase6/data-engineering-lab`. Agent: stage 3 UI (port 5706). No git write commands were run. Nothing was committed.

## Done

- **`/lab/cases`** lists every case study from `caseIds()`. Each row shows the title, a dataset link, the table count, the task count and the difficulty mix. After mount it also shows "N tasks passed", read from the event log.
- **`/lab/cases/:id`** has these parts:
  - A prerendered head: the problem, a dataset link, the tables (each links to `/datasets/<slug>#table-<name>`), the objectives, and the tasks in order (title, prompt, difficulty).
  - After mount, the case JSON and the dataset load. The dataset is registered with the existing PGlite worker through `registerWithPglite`.
  - The first task not yet passed opens. "Work on this task" opens any other task.
  - Per task:
    - A Monaco SQL editor (existing `CodeEditor`, lazy).
    - **Run** shows the result, ungraded and unrecorded (`browserDb.runQuery`).
    - **Check against the reference** runs `task.reference` and the learner SQL through `sqlExecFor` (the timed wrapper in `labSql.ts`), then grades with `sqlResultCheck(ref, task.compare, expected)`. The verdict reads "ROWS MATCH" or "ROWS DIFFER", and the full report follows: checks, expected and actual, sample rows.
    - SQL errors show the `errorHelp.ts` help.
    - The four-stage hints.
    - The explanation, shown after a pass or after stage 4.
    - **Visualize this query**: the original `VizViewClassic`, lazy, on the same PGlite dataset id.
  - The case summary uses `fillFinding` over the learner's own passing rows (canonical cells via `toCell`). A line without a pass stays open.
- **`/lab/debug`** lists all 30 challenges (`debugIds()`, so `scenarios.json` is excluded). An All / SQL / Python filter uses `aria-pressed` buttons. Status ("fixed", "fixed (assisted)" or "N tried, not fixed") appears after mount.
- **`/lab/debug/:id`** has these parts:
  - A prerendered head: language, difficulty, dataset link and the brief.
  - After mount, the broken code is pre-filled in the editor.
  - **Run** shows the output. SQL uses `runQuery` on the challenge dataset. Python uses `runPython` with the dataset tables written to the virtual FS as `toCsv` under `datasetCsvName`.
  - The symptom ("What was reported") appears after the first run.
  - **Check the fix**:
    - SQL: `runSqlDebugCheck(doc, code, timedExec)`. The report shows the per-phase details: the dataset, the regression data, and SQL errors.
    - Python: `runPythonTask` (visible, then hidden tests) wrapped by `pyTestCheck`.
  - A failed check files `recordMistake({ ref: "debug:<id>", kind, topic: doc.topic, category: doc.category, graded: true })`. A pass calls `markMistakeSolved`.
  - The root cause appears after a pass or after stage 4.
  - Hints. SQL challenges also get the visualizer.
- **`/lab/pipeline`** runs on the runtime facade (`lib/lab/pipeline/index.ts`, committed in cc401b8):
  - Scenario picker. Source is the bundled messy sample or a CSV upload. A file over `UPLOAD_LIMITS.maxBytes` is refused before it is read, with "The file is N KB; the limit is 256 KB". Otherwise `parseUpload` is used, and its `UploadError` message is shown.
  - The raw rows are shown, plus a Transform editor (SQL or Python, starter from the scenario) and an Analyse editor.
  - An optional reference reveal (with confirm) writes a stage-4 hint event for `pipe:<id>#transform` and `pipe:<id>#analyse`.
  - **Run the pipeline** (`runPipeline(buildStages(...), source, { signal, onStage })`) and **Cancel** (`AbortController.abort()`).
  - The stage list renders only `StageResult` values:
    - status word, glyph and colour (`PASSED` / `FAILED` / `RUNNING` / `NOT RUN`, "blocked by <stage>", "CANCELLED (not counted)", "FAILED (engine did not start; not counted)", "FAILED (timed out)");
    - duration and rows;
    - the error with the matching help (`errorHelpTarget`: `explainError` for SQL, `friendlyPyError` for Python);
    - the stage's validation report;
    - the stage's real output: raw rows, Validate rules with counts, quarantined rows, transformed rows, Load counts and constraints, and the learner's analysis result with the reconciliation figures.
  - The finished run is recorded with `recordStages(id, recordableResults(results))`. The page has no timer or animation.
- **Evidence.**
  - Every graded case or debug run goes through `record.ts`: `recordItem(ref, itemResult(...))`, which calls `stageEvent` and then `appendEvent`.
  - Refs are `case:<id>#<task>` and `debug:<id>`.
  - An engine that did not start (PGlite worker failure, Python phase `load`/`stopped`, the reference itself failing) records nothing, files no mistake, and is shown as "NOT CHECKED (not counted as an attempt)".
  - Hints use the Phase 5 `emitHintEvent`: one event per item per stage. Stage 4 maps to level 5 (`lvl: 4`), which `signals.ts` counts as help, so a later pass is assisted.
  - The UI reads status from the event log (`itemStatus`) and labels a helped pass "passed with help (assisted)".

## Files

New (owned):
- `frontend/src/site/components/lab6/LabRoutes.tsx`: the only entry-chunk code. It holds thin route elements, the chunk preloads and the loaders, using the `DatasetRoutes.tsx` pattern: the server HTML is kept until the chunk arrives, which avoids React #421.
- `frontend/src/site/components/lab6/shared/`:
  - `meta.ts`: prerenderable metadata. It strips references, fixes, hints, explanations, root causes, symptoms, findings, categories and broken code.
  - `routeData.ts`: own chunk.
  - `labSql.ts`: dataset registration, queued display and graded runs, the timeout wrapper with worker reset, and `EngineUnavailable`.
  - `evidence.ts`: `recordRun`, `recordHintStage`, `itemStatus`.
  - `LabHints.tsx`: the four-stage ladder.
  - `LabUi.tsx`: inline code, result grid, report view, verdict, SQL error with help, lazy editor, lazy visualizer.
  - `LabHead.tsx`, `useMounted.ts`.
- `frontend/src/site/components/lab6/cases/CaseTaskPanel.tsx`, `CaseSummary.tsx`.
- `frontend/src/site/components/lab6/debug/DebugWorkbench.tsx`.
- `frontend/src/site/components/lab6/pipeline/StageList.tsx`, `StageDetail.tsx`, `PipelineWorkbench.tsx`.
- `frontend/src/site/pages/LabCasesPage.tsx`, `LabCasePage.tsx`, `LabDebugIndexPage.tsx`, `LabDebugPage.tsx`, `LabPipelinePage.tsx`.
- `frontend/src/test/siteLab6Ui.test.tsx` (17 tests).
- `frontend/e2e/phase6-lab.spec.ts`.

Minimal hooks in files I do not own (rule 11; each file was re-read right before the edit):
- `frontend/src/site/routes.tsx`:
  - one comment line and one import line from `components/lab6/LabRoutes`, after the datasets import;
  - five route entries after `/datasets/:slug`: `/lab/cases`, `/lab/cases/:id`, `/lab/debug`, `/lab/debug/:id`, `/lab/pipeline`.
- `frontend/src/site/lib/lab/record.ts`: one exported one-liner (plus a comment). It lets case and debug runs record through `record.ts` without the UI calling `appendEvent` itself.
  ```ts
  export const recordItem = (ref: LabItemRef, r: StageResult, sid?: string): boolean => { const e = stageEvent(ref, r, sid); return Boolean(e && appendEvent(e)); };
  ```

Not touched: `navigation.ts`, content JSON, checks, the pipeline lib, the datasets UI, the loader, the contract, `/debug-lab`.

## Routes

| Route | Prerendered | After mount |
| --- | --- | --- |
| `/lab/cases` | 14 cases: title, dataset, tables/tasks counts | passed counts per case |
| `/lab/cases/:id` (14 paths) | problem, tables, objectives, task titles and prompts | references, hints, explanations, findings, editor, dataset |
| `/lab/debug` | 30 challenges: title, language, difficulty, dataset | status per challenge |
| `/lab/debug/:id` (30 paths) | brief, language, difficulty, dataset | broken code, checks, hints, symptom, fix, root cause |
| `/lab/pipeline` | head, 3 scenario briefs | dataset, messy sample, editors, every StageResult |

An unknown id returns null from the loader, so the router's 404 page is used (checked: `/lab/cases/nope` gave 404 on the private build).

## Decisions

1. **Recording through record.ts.** `record.ts` had only `recordStages`, which forces `pipe:` refs. A one-line `recordItem` hook keeps `appendEvent` calls inside `record.ts`. Item runs are passed as a `StageResult` (`itemResult`). `stage` is fixed to `"analyse"` because `stageEvent` does not read it.
2. **No new persisted field.** Task and challenge status, attempts, "assisted" and "revealed" are derived from the Phase 5 event log. I did not write the `LAB_KEYS` records (`sqlp.case.<id>` and so on): that is the integration owner's job and the sync path is undecided.
   - Consequence: the case summary is built only from passing results in the current visit. A task passed in an earlier visit shows "passed" but leaves its finding open until it is checked again. This is stated on the page.
3. **Hints.**
   - The ladder opens one stage per click and never skips.
   - Stage 4 asks again inline (no `window.confirm`) when the item is not passed.
   - Stage 4's content is a render function, so the reference is not in the DOM before it is opened (tested).
   - The ladder starts closed on every visit, like `HintLadder`.
   - The explanation or root cause is shown after a pass (this visit or earlier) or after stage 4 in this visit. A stage-4 reveal from an earlier visit does not open it automatically.
4. **Mistakes.**
   - Debugging challenges file the declared `doc.category` on every failed graded check.
   - Case-study failures do not file mistakes: the brief asked for notebook recording on debugging challenges, and a case task has no declared category. Their attempt events carry `kind` (from `classifySqlMistake` on errors, `timeout` on timeouts).
5. **Timeout.** `browserDb`'s timeout wrapper is private. `labSql.gradedExec` wraps each `sqlExecFor` call with `withTimeout(QUERY_TIMEOUT_MS)`. On timeout it calls `resetDb(pgId)` and throws `QueryTimeout`, so the attempt is recorded with `kind: "timeout"`.
   - All runs on one dataset are queued, because two overlapping BEGIN..ROLLBACK runs poison each other.
   - The visualizer keeps its own queue, so a Check while the visualizer is still querying can overlap with it (see open issues).
6. **Hydration.** Learner state (event log) renders only after mount (`useMounted`), so the server HTML and the first client render are identical. The pipeline workbench mounts only on the client.
7. **Ledger rules.**
   - No cards inside cards and no pills; filters are underlined text buttons.
   - No gradients.
   - Verdicts are green or red plus a word and a glyph (`✓ PASS`, `✗ FAIL`, `ROWS MATCH`, `NOT FIXED YET`).
   - No ember: nothing on these pages is earned state yet.
   - Lists end with `(N rows)`-style counts.

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/components/lab6/LabRoutes.tsx src/site/components/lab6/shared src/site/components/lab6/cases src/site/components/lab6/debug src/site/components/lab6/pipeline src/site/pages/Lab*.tsx src/site/routes.tsx src/site/lib/lab/record.ts src/test/siteLab6Ui.test.tsx
TZ=UTC npx vitest run src/test/siteLab6Ui --poolOptions.threads.maxThreads=2
DF_DIST=dist-site-p6u node scripts/build-site.mjs && node scripts/check-prerender.mjs dist-site-p6u
node scripts/serve-dist.mjs dist-site-p6u --port 5706        # background
E2E_SHOTS=1 E2E_BASE_URL=http://localhost:5706 npx playwright test e2e/phase6-lab.spec.ts --project=desktop --project=mobile --retries=0 --output=<private dir>
```

The unit tests use the real content, the real sales dataset on an in-process PGlite (jsdom setup as in `siteClassicSum.test.tsx`), and the real progress store. The doubles are: `usePage`, the Monaco editor (a textarea), the browser worker plumbing in `labSql.ts`, the Pyodide runner, and a spy on `recordItem` / `recordStages` (they call through). For the page test, `runPipeline` is a double that returns given results.

## Verification evidence (what I ran and saw)

- `npx tsc --noEmit -p tsconfig.json`: no output (clean), after the runtime's facade was committed.
- `npx eslint` on all owned files plus `routes.tsx` and `record.ts`: exit 0.
- `TZ=UTC npx vitest run src/test/siteLab6Ui --poolOptions.threads.maxThreads=2`: **17 passed**. The tests cover:
  - prerender paths from the loader, and that `scenarios` is not a debug id;
  - every one of the 14 case pages and 30 debug pages: SSR stable (two renders equal), no `<!--$!-->`, and none of the reference SQL, fixed or broken code, hints, explanations, root causes, symptoms or findings in the HTML or page data;
  - index SSR, and the debug filter narrowing by language;
  - hints open one stage per click, stage 4 is absent from the DOM until requested and confirmed, and the hint events are `[1, 2, 3, 4]`;
  - case task on real PGlite: a wrong query fails (`recordItem("case:sales-top-products#revenue-by-category", failed)`), the reference passes (`passed`), the attempts log is `[false, true]`, the explanation appears, and the finding is filled from the learner rows (it contains the top category from a direct query);
  - an SQL error records a `code` failure and shows errorHelp; an engine that did not start records nothing;
  - stage-4 reveal before a pass makes the pass "assisted";
  - the visualizer opens with `ds-sales`;
  - SQL debug `sql-region-order-count`: broken fails, the mistake is filed with category `aggregation`, topic and count 1, and `recordItem("debug:…", failed, kind aggregation)`; the fix passes, the mistake is marked solved, and the root cause appears;
  - Python debug: a failing test files category `lists`; a `load` phase records nothing and files nothing;
  - StageList: passed, failed and blocked results, runtime/cancel/timeout labels, SQL help;
  - pipeline page: SSR stable without reference code; the runner's given results render (passed, failed with help, "blocked by Transform"); `recordStages("orders", results)`; events `extract:true, validate:true, transform:false`; an upload over 256 KB is refused before reading.
- Private build `DF_DIST=dist-site-p6u node scripts/build-site.mjs`: `Prerendered 1217 pages (1190 in sitemap)`. `check-prerender`: no failed Suspense boundaries.
- **Entry chunk** (`site-*.js` loaded by `index.html`), gzip -9:

  | Build | Raw | Gzip -9 |
  | --- | --- | --- |
  | Baseline: client build of committed 9a7ada0 (`git archive`, same Vite config) | 3,805,322 B | 1,140,533 B |
  | This build (9a7ada0 + cc401b8 runtime + this UI) | 3,809,376 B | 1,141,733 B |
  | Change | +4,054 B | **+1,200 B** |

  - The baseline matches the datasets UI agent's final figure byte for byte. The runtime lib (cc401b8) is only imported by my lazy pipeline page, so the growth is `LabRoutes.tsx` plus the five route lines.
  - Phase use so far is 0.6 KB (datasets) + 1.2 KB (this UI), about 1.8 KB of the 10 KB budget.
  - Page chunks (gzip -9): `LabCasesPage` 1,138 B, `LabCasePage` 4,483 B, `LabDebugIndexPage` 1,423 B, `LabDebugPage` 4,394 B, `LabPipelinePage` 17,243 B (includes the pipeline facade), plus `routeData` chunks of 349 and 408 B.
  - Strings unique to the pages ("Check against the reference", "Run the pipeline", "Show stage 4") are not in the entry chunk.
- **E2E** against that build (port 5706), desktop 1440 and mobile 390, `E2E_SHOTS=1`, `--retries=0`: **14 passed, 2 skipped (1.9 min)**. The 2 skipped are the Python pipeline test (`test.fixme`, see open issues) in both projects. The tests that passed:
  - prerendered HTML holds no reference, fix or root cause, and the three index routes return 200;
  - the case task is solved with its reference on the real PGlite worker: ROWS MATCH, explanation, finding filled, and the `case:sales-top-products#revenue-by-category` ref is stored;
  - SQL debugging: broken fails, the Mistake Notebook note appears, the fix passes and the root cause appears;
  - the debug index filters by language;
  - the pipeline reference SQL transform and query pass all five stages in the browser (PGlite worker `lab-pipeline`);
  - a broken transform fails at Transform with the SQL help, and Load and Analyse show "blocked by Transform";
  - screenshots.
  
  Every one of these asserts no console errors and no horizontal overflow, with one exemption: the broken-transform test allows the PGlite worker's console log of the learner's own failing statement, the same exemption as `sql-practice-release-matrix.spec.ts`.
- Two problems this e2e found and I fixed in the spec, so it was not green on the first run:
  1. `page.waitForFunction` is blocked by the site CSP (no `unsafe-eval`). The spec now uses `expect.poll` with `page.evaluate`.
  2. The console exemption above.
- Screenshots (scratchpad, may be cleared by the system): `/private/tmp/claude-501/s/043377805808/scratchpad/p6u-e2e/phase6-lab-screenshots-dark-and-paper-{desktop,mobile}/lab-{cases,case,debug-index,debug,pipeline}-{dark,light}-{desktop,mobile}.png`. I looked at:
  - case dark 1440: head, problem and tables side by side, editor, hints, task list, open summary;
  - debug paper 1440 after a failed check: verdict, checks, per-phase details, sample rows, notebook note;
  - pipeline paper 390: stages, reports, a Load failure on the starter code, blocked Analyse, no overflow.
  
  One weakness I saw: the per-phase "Detail" reports on the debug page repeat the top-level failing check, which makes the page long.
- Cleanup: the server on 5706 was stopped (it was my own server from this session), and `dist-site-p6u` and `dist-site-p6u-server` were deleted.

## Open issues / not verified

- **Python pipeline transform fails in the browser: pandas is not loaded** (seen in e2e on the private build). The Transform stage failed with `ModuleNotFoundError: No module named 'pandas'`.
  - Likely cause, not proven inside Pyodide: `pyodide.worker.ts` calls `loadPackagesFromImports` on code, tests and file contents joined together. The CSV text is not Python (CPython's `ast.parse` raises SyntaxError on `2025-04-14`), and Pyodide's import finder returns no imports for unparsable code.
  - Owner: runtime agent or the `pyodide.worker.ts` owner.
  - The e2e test for it is in the spec as `test.fixme` with this note; remove the fixme once it is fixed.
  - The SQL pipeline path passed end to end in the browser.
- **The Mistake Notebook page does not list lab refs.** `buildNotebook` (lib/mistakes.ts) only builds rows for `sql:`, `py:` and `daily:` refs, so the `debug:<id>` entries are stored (tested) but not shown on `/mistakes` yet. This is the integration owner's job, together with `dueItems` revision keys.
- **No `LAB_KEYS` records** are written (decision 2). The case summary needs a re-check after a reload.
- **Visualizer and checks can overlap on one PGlite worker.** `VizViewClassic` queues its own queries and my runs use a separate queue. A Check started while the visualizer is still running its stage queries could see "current transaction is aborted". Not observed.
- **Python debugging challenges were not run in Pyodide.** The unit test uses a stub runner. The pandas loading issue above may also affect the 10 debugging challenges that read dataset CSVs through `files`, because the same worker join applies. Not verified in a browser.
- `navigation.ts` has no entries for the lab pages (coordinator).
- `PageData` cast (`WithLab`), the same as the datasets UI.
- Not run: Firefox and WebKit, a screen reader, a phone CPU profile, the full suite.
