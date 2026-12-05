# Phase 6 (Practical data engineering lab): contract

Worktree `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`, base: local Phase 5 snapshot `d9a9444` (Phase 5 is not yet deployed; see open decisions in `PHASE6_STAGE0_NOTES.md`). Frontend in `frontend/`. Source of truth for scope: `docs/DATAFORGE_PHASE_6_IMPLEMENTATION_PLAN.md`. Frozen types: `frontend/src/site/lib/lab/contract.ts`. Learner model Phase 6 feeds (and must not fork): `frontend/src/site/lib/learning/contract.ts`, `docs/roadmap/PHASE5_CONTRACT.md`.

## Goal

Real-world technical work on realistic data: a dataset library, SQL case studies, a pipeline playground that really executes, debugging challenges and capstones. Every activity records evidence through the Phase 5 event log so mastery, revision and recommendations see it. Deterministic rules only. No paid AI, no new dependencies, no new paid infrastructure, no fake numbers.

## Hard rules

1. Git: agents do not push, merge, deploy, or touch another worktree. Only the coordinator commits, locally, in this worktree. No `.env`, no secrets, no Supabase calls.
2. Additive data only. `Progress.version` stays 1. No existing key or field changes meaning. A new persisted field needs a write path, `mergeProgress`/`RemoteState` support, an optional validation check and a back-compat test (Phase 5 rule 2).
3. One source of truth per concern (table below). Never write a second loader, runner, validator framework, attempt tracker, scorer, scheduler or recommender. Call the owner's function; if it is not there yet, code against the signature in `lib/lab/contract.ts` with a local test double.
4. Evidence: every Phase 6 attempt is written with `appendEvent` from `lib/learning/events.ts`, through `lib/lab/record.ts`. Existing `AttemptEventType` values only (`attempt`, `hint`, `reveal`, `review`, `check`, `assess`, `skip`); a new type needs the contract owner and the Phase 5 events owner. A runtime that failed to start (`StageError.phase === "runtime"`) is never an attempt.
5. Real results only. A stage, task or capstone shows success only when its validator returned `ok`. The UI renders `StageResult` values; it never animates success on a clock. Manual self-check items are labelled and never count toward verified completion.
6. Validators: every validator ships `ValidatorFixtures` with at least one failing fixture that fails on a named check (`assertFixtures` in `lib/lab/validators.ts` returns no problems). Validators compare results (row sets, counts, constraints, reconciliation totals), never strings of code.
7. Data: original generated data, or licensed data with the licence in `dataset.json`. Generators are committed and seeded; the snapshot must equal the generator output (test). No real companies, people or records.
8. Content claims (hints, explanations, root causes) are verified by executing the reference and the broken versions (Phase 5 rule 6). Hint stages 1 to 3 never contain the answer.
9. Preserve routes, the SQL visualizer, PGlite and Pyodide execution, Daily, Projects, auth, sync, Phase 1 to 5 behaviour and tests. Update an existing test only for an intended change and say so.
10. Rendering: Phase 6 pages are lazy routes. SSR/prerender stays stable: metadata may prerender, data loads after mount. Ledger identity (`docs/roadmap/PHASE4B_DESIGN_SYSTEM.md`).
11. A minimal edit to a file you do not own is allowed only for an import or one-line hook, re-reading the file first, and listed in your notes.

## Ownership

| Stage | Agent | Owns (create or edit) | Delivers |
| --- | --- | --- | --- |
| 0 | Architecture (done) | `lib/lab/contract.ts`, `lib/lab/runner.ts`, `lib/lab/validators.ts` (framework + `keyRules`, `reconcile`), `lib/lab/record.ts`, `lib/lab/datasets/loader.ts`, `lib/lab/datasets/generate/sales.ts`, `content/datasets/sales/`, tests `siteLabDataset.test.ts`, `siteLabRunner.test.ts`, this file, `PHASE6_STAGE0_NOTES.md` | Frozen interfaces and a working spike |
| 1 | Data agents (2 to 3 datasets each) | `lib/lab/datasets/generate/<slug>.ts` (exports `generate(): DatasetDoc`), `content/datasets/<slug>/`. `siteLabDataset.test.ts` is already parameterised over the generators (coordinator, 2026-12-05); data agents edit neither it nor the loader | HR, customer, e-commerce, inventory, finance, logistics datasets with parity, budget and outcome tests |
| 1 | Datasets UI agent | `pages/DatasetsPage.tsx`, `pages/DatasetDetailPage.tsx`, `components/lab6/datasets/**` | `/datasets` index and detail: prerendered metadata, preview table after mount, ER diagram, client CSV download via `toCsv` |
| 2 | SQL content agent | `content/cases/<id>.json` (`CaseStudyDoc`), `siteLabCases.test.ts` | 14+ case studies over the seven datasets (2 per dataset), tasks with reference SQL run on PGlite, `ResultCompareSpec`, three authored hint stages, explanations, findings |
| 2 | Python content agent | `content/debug/<id>.json` with `lang: "python"`, `lib/lab/checks/python.ts`, `siteLabDebugPy.test.ts` | 15 Python/Pandas debugging challenges; broken fails and fixed passes `tests` + `hidden` (executed in tests) |
| 2 | Validator agent | `lib/lab/checks/sql.ts`, `content/debug/<id>.json` with `lang: "sql"`, `siteLabChecks*.test.ts`, `siteLabDebugSql.test.ts` | `sqlResultCheck` (compareResults wrapped as a `Validator`, plus the regression run) with pass and fail fixtures; 15 SQL debugging challenges; categories from `classifySqlMistake` |
| 3 | Runtime agent | `lib/lab/pipeline/*.ts` (stage implementations over `runPipeline`), Pyodide stage adapter, `siteLabPipeline*.test.ts` | Extract, Validate, Transform (SQL and Python), Load (per-run schema), Analyse; cancel, timeout, upload size cap |
| 3 | UI agent | `pages/LabPipelinePage.tsx` (`/lab/pipeline`), `components/lab6/pipeline/**`, `e2e/phase6-pipeline.spec.ts` | Renders only `StageResult`; failure shows error plus `errorHelp`/`pyErrors` help |
| 4 | Projects agent | capstone content under `content/projects/` and the minimal hooks in `lib/projects.ts`/`lib/tasks.ts` listed in notes | Six capstones in the existing Projects Lab (one project system), executable validators, idempotent re-run test |
| 5 | Integration owner | `lib/learning/topics.ts` additions (from `LAB_TOPIC_PROPOSALS`, only with items), `routes.tsx`, `navigation.ts`, dashboard rows, assessment items, revision keys, `lib/lab/store.ts` record helpers if moved | Evidence reaches signals; dashboard shows Phase 6 activity honestly |
| 6 | Reviewer, QA | `docs/roadmap/PHASE6_REVIEW.md`, `PHASE6_QA_NOTES.md`, `e2e/phase6-*.spec.ts` | Independent review, full regression, rendered review |

New folder for Phase 6 UI components is `components/lab6/` so it does not collide with the existing lab pages (`lib/lab/dag.ts`, `etl.ts`, ... are older and outside this contract).

## Frozen interfaces (summary; exact types in `lib/lab/contract.ts`)

### Datasets (one canonical source, one loader)

- Canonical: `frontend/src/site/content/datasets/<slug>/dataset.json` (`DatasetDoc`: id, title, description, context, objectives, licence, provenance, related refs, `ddl`, `sample`, `tables[]` with dictionary columns and rows, `outcomes[]` with reference SQL and answer). Generator: `lib/lab/datasets/generate/<slug>.ts`, seeded. Regenerate with `DATASET_WRITE=1 TZ=UTC npx vitest run src/test/siteLabDataset.test.ts`.
- Column types: `int | text | date | money` (`numeric(12,2)`). Canonical cell text (`CANONICAL_RULES`): identical from JS, PostgreSQL `col::text`, and Python `csv` parsing; empty text values are forbidden (an empty CSV cell means NULL).
- Loader `lib/lab/datasets/loader.ts`:
  - `loadDataset(slug)` lazy (`import.meta.glob`, separate chunk), `datasetSlugs()`.
  - `toSql(doc)` DDL + INSERTs; `registerWithPglite(doc)` registers it with the existing `browserDb.registerDataset({ id: "ds-<slug>", sql })`, so the existing `pglite.worker.ts` (its `meta.sql` path) runs it. No second worker.
  - `toCsv(doc, table)` RFC 4180 CSV for the Python virtual FS (name `datasetCsvName(slug, table)` from `pyDatasets.ts`).
  - `fingerprint(doc)` row counts + FNV-1a checksums; `canonSelect(table)` reads the same canonical text back from PGlite.
- Required tests per dataset: snapshot equals generator; gzip <= budget; dictionary equals schema columns; DDL and sample derived; PGlite fingerprint equals canonical; Python fingerprint equals canonical; every outcome SQL reproduces its answer on PGlite; every `related` ref exists.

### Stage runner

`runPipeline(stages: StageDef[], input, { runId, signal, onStage })` in `lib/lab/runner.ts` returns `StageResult[]`:
`{ stage, status: "idle"|"running"|"passed"|"failed", output, error: { phase: "runtime"|"code"|"check", message, kind? } | null, durationMs, rows, report, blockedBy? }`.
- Passed only when `run()` resolved within `timeoutMs` (default 8000) and `validator.check(output).ok`.
- The first failed stage stops the run; later stages stay `idle` with `blockedBy` and their `run()` is never called.
- `RuntimeUnavailableError` maps to `phase: "runtime"`. Timeout gives `kind: "timeout"` and aborts `ctx.signal`.
- `ctx.schema` (`run_<id>`) is the only schema a stage may create tables in.

### Validators

`Validator<T> { id, describe, check(value): ValidationReport }`; `ValidationReport { validator, ok, checks: { id, ok, label, expected, actual, samples? }[] }`; `ValidatorFixtures<T> { pass[], fail: { value, failing }[] }` with `fail` non-empty. Shared helpers: `keyRules`, `reconcile`, `assertFixtures`. Case-study result comparison reuses `lib/resultCompare.ts` (`compareResults`), wrapped as a `Validator`.

### Stage 2 content (added 2026-12-05)

Types `CaseStudyDoc`, `CaseTask`, `DebugChallengeDoc`, `LabHint`, `ResultCompareSpec`, `SqlCheckSpec`, `PyCheckSpec` in `lib/lab/contract.ts`; the one loader is `lib/lab/content.ts` (`caseIds`, `loadCase`, `debugIds`, `loadDebug`, `fillFinding`). Validators for content live in `lib/lab/checks/` (not `lib/lab/validators/`, which would sit next to `validators.ts`). Signatures:

```ts
// lib/lab/checks/sql.ts (validator agent)
export interface SqlResult { columns: string[]; rows: unknown[][] }
export function sqlResultCheck(id: string, spec: ResultCompareSpec, expected: SqlResult): Validator<SqlResult>;
export type SqlExec = (sql: string, setup?: string) => Promise<SqlResult>; // setup + sql run in one rolled-back transaction (sqlRunner.runRaw); sqlExecFor(db)
export async function runSqlDebugCheck(doc: DebugChallengeDoc, learnerSql: string, exec: SqlExec): Promise<ValidationReport>; // checks `primary`, `regression`
// lib/lab/checks/python.ts (Python content agent)
export function pyTestCheck(id: string): Validator<{ ok: boolean; message: string; phase?: string }>; // wraps a runPythonTask-style result
```

`CaseTask.probeSql?: string` (optional, additive; added 2026-12-06 for review I3). Trusted DML (`INSERT` statements only) that adds boundary rows the dataset does not have, such as a termination on 2025-01-01, a 3-row duplicate group, an empty warehouse or a pending order. When a task has it, grading compares the learner's result with the reference's twice, each run in its own rolled-back transaction: on the dataset (`primary`), and again after `probeSql` (`probe`, the SqlExec `setup` argument, the same path as a debugging challenge's `regressionSql`). A pass needs both; the report has one check per phase and the detail of each failing phase. The probe never changes the reference's verdict (the reference is the expected result in both phases). It is content, never prerendered or shown. Entry point:

```ts
// lib/lab/checks/sql.ts (additive helper, same SqlExec and sqlResultCheck; no second comparer or runner)
export async function runSqlCaseCheck(ref: string, task: Pick<CaseTask, "reference" | "compare" | "probeSql">, learnerSql: string, exec: SqlExec, expected?: Partial<Record<"primary" | "probe", SqlResult>>): Promise<SqlCaseReport>; // checks `primary` (and `probe`); probe skipped when the learner's SQL errors on the dataset
```

Case study and debugging UI pages (`/lab/cases`, `/lab/cases/:id`, `/lab/debug`, `/lab/debug/:id`) are owned by the stage 3 UI agent.

### Item refs and topics

`LabItemRef`: `case:<id>#<task>`, `debug:<id>`, `pipe:<id>#<stage>`, `cap:<slug>#<task>`; `LAB_REF` regex. Additive to Phase 5 `ItemRef.ref`; Phase 5 types unchanged. Topics: `LAB_TOPIC_PROPOSALS` under existing domains (`sql:etl`, `sql:validation`, `sql:modelling`, `sql:window-business`, `python:pipeline-design`), added to `topics.ts` in stage 5 only for topics with items.

### Persistence

- Events: `lib/lab/record.ts` `stageEvent(ref, result)` (pure; null for idle or runtime failure) and `recordStages(pipelineId, results)`, which call `appendEvent` only. Event: `t: "attempt"`, `ok`, `n` = rows, `sec`, `kind` when known, `sid` = run or session id.
- Records: **dropped in stage 5 (integration owner, 2026-12-05).** The per-activity records `LAB_KEYS` (`sqlp.case.<id>`, `sqlp.debug.<id>`, `sqlp.pipe.<id>`, `LabActivityRecord`) are not written and must not be. Reason: everything they would hold (attempts, first pass, pass time, last status) is already in the Phase 5 event log, which the lab pages, the signals and the dashboard read; a second per-item attempt counter is the "second attempt tracker" rule 3 forbids, and it would need its own merge, validation and sync path for no new fact. Capstone tasks keep the existing project progress (`sqlp.project.<slug>`, synced as before) and also write `cap:` events. The constants stay in `lib/lab/contract.ts` (frozen types, unused), marked `@deprecated` with this reason, not deleted, so nothing that imports them breaks.
- Known limit of the event log as the lab's completion record: it keeps `EVENT_CAP` (1000) events for `EVENT_MAX_AGE_DAYS` (120) days, so a lab pass older than that, or pushed out by 1000 newer events, is no longer shown as passed (lab pages, signals S13, dashboard). If the owner wants durable lab completion, the additive fix is one first-pass map on `Progress` (ref to ISO time, merged by earliest, validated, back-compat tested per rule 2), not the per-activity attempt records above.
- Revision: lab refs have no revision schedule (stage 5 decision; see `PHASE6_INTEGRATION_NOTES.md`). "Mark understood" on a lab mistake flags the mistake only.

## Stage 1 working defaults (coordinator, 2026-12-05; owner may overturn)

- Decision 2: original generated data for all seven datasets.
- Decision 3: lab records stay local only; no sync path yet.
- Decision 4: topics under existing domains (`LAB_TOPIC_PROPOSALS`), no new `Domain`.
- Decision 5: blocked stages stay `idle` + `blockedBy`.
- Decision 6: FNV-1a 32-bit for drift detection.
- Phase 6 stays on the local Phase 5 base; it is rebased if Phase 5 QA changes code.

## Budgets

- Entry chunk growth for the whole phase: <= 10 KB gzip (`ENTRY_GROWTH_BUDGET_BYTES`). Stage 0 adds 0 (nothing is imported by a route).
- Per dataset: `dataset.json` <= 150 KB gzip (`DATASET_GZIP_BUDGET_BYTES`); sales spike is 22.7 KB. Rows: keep a dataset under ~5k rows per table unless the loader cost is re-measured.
- Loader: `toSql` + PGlite `exec` for one dataset under 250 ms on desktop node (sales: ~60 to 90 ms after boot); measure on a mid-range phone profile in stage 1.

## Tooling

`cd frontend`; `npx tsc --noEmit -p tsconfig.json`; `npx eslint <your files>`; `TZ=UTC npx vitest run <files> --poolOptions.threads.maxThreads=2`; Python parity: prefix `DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python` (falls back to `python3`, skipped if none). Do not run the full suite; QA does. Private builds only: `DF_DIST=dist-site-p6<letter> node scripts/build-site.mjs`, delete when done. Playwright with `channel: "chrome"`, `serviceWorkers: "block"`, private `--output`. Never `pkill -f` a pattern in your own command line.

## Ports

Stage agents 5701 to 5708 in ownership-table order (data agents 5701 to 5703, datasets UI 5704, runtime 5705, pipeline UI 5706, projects 5707, integration 5708); QA 5709.

## Definition of done per agent

tsc and eslint clean for owned files, tests for every rule and validator (pass and fail fixtures), back-compat where data is touched, `docs/roadmap/PHASE6_<AGENT>_NOTES.md` written (done, files, decisions, how to test, open issues, evidence), honest list of what was not verified.
