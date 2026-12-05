# Phase 6 stage 3: pipeline runtime notes

Date 2026-12-05. Agent: stage 3 runtime. Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`. No git writes. Nothing here is imported by a route yet (the UI agent imports the facade from a lazy page).

## Done

The five stages of `/lab/pipeline` are real `StageDef`s run by the one runner, `lib/lab/runner.ts runPipeline`. There is no second runner, worker, loader or validator framework.

Files (all new unless marked):

| File | What |
| --- | --- |
| `frontend/src/site/lib/lab/pipeline/index.ts` | Facade. It documents the API at the top. The UI imports only this file. |
| `pipeline/types.ts` | Facade types: scenario, source, runtimes, stage outputs |
| `pipeline/scenarios.ts` | Three scenarios, starter and reference code (SQL + pandas), analysis tasks |
| `pipeline/generate.ts` | Seeded messy samples with injected faults (`messySample`, `loadScenario`) |
| `pipeline/values.ts` | One definition of "readable as int / money / date" for Validate (raw) and Load (strict) |
| `pipeline/validate.ts` | Validate row rules (pure), `repairRow` (the documented clean rows) |
| `pipeline/gates.ts` | Stage gates (validators) built on `keyRules`, `reconcile`, `sqlResultCheck` |
| `pipeline/fixtures.ts` | `ValidatorFixtures` for every gate (`PIPELINE_FIXTURES`) |
| `pipeline/stages.ts` | `buildStages`, learner SQL / Python execution, Load, Analyse |
| `pipeline/runtimes.ts` | `browserRuntimes()`: thin adapters over the existing `browserDb` and `pyRunner` |
| `pipeline/upload.ts` | `parseUpload`, `UPLOAD_LIMITS`, `UploadError` |
| `pipeline/csv.ts` | CSV writing through the existing `pyDatasets.tableToCsv` |
| `pipeline/errors.ts` | `StageCodeError`, `errorHelpTarget`, `recordableResults` |
| `frontend/src/test/siteLabPipeline.test.ts` | Node + PGlite tests (30) |
| `frontend/src/test/siteLabPipelinePy.test.ts` | Python transform through a CPython-backed adapter (8; 7 need `DAILY_PYTHON`) |

One-line hook outside my files (contract rule 11):

- `frontend/src/site/lib/lab/runner.ts`, catch block: a thrown error's string `kind` is now copied into `StageError.kind`. Before, only timeouts got a `kind`. Nothing else changed. `siteLabRunner.test.ts` was not edited and passes (7/7). Without this hook the mistake category (`kind`) of a learner's code error would never reach `stageEvent`. Contract `StageError.kind` asks for that category.

## Facade API (frozen for the UI agent)

```ts
scenarios(): ScenarioSummary[]                                   // sync metadata: id, title, dataset, table, brief
scenarioById(id): PipelineScenario                               // starter/reference code, analyse prompt, notes
loadScenario(id): Promise<LoadedScenario>                        // loads the dataset (lazy chunk) + seeded messy sample
parseUpload(loaded, text, name?): PipelineSource                 // throws UploadError (plain message)
buildStages(loaded, { transform: { lang: "sql" | "python", code }, analyse }, runtimes): StageDef[]
browserRuntimes(): PipelineRuntimes                              // call once per run
errorHelpTarget(result, transformLang?): { engine, message, kind? } | null
recordableResults(results): StageResult[]                        // drops cancelled stages
UPLOAD_LIMITS, SQL_STAGE_TIMEOUT_MS, PY_TRANSFORM_TIMEOUT_MS, LOAD_TIMEOUT_MS
```

How the UI runs and records a pipeline:

```ts
const loaded = await loadScenario("orders");
const ctrl = new AbortController();                       // Cancel = ctrl.abort()
const results = await runPipeline(buildStages(loaded, learner, browserRuntimes()), loaded.sample /* or parseUpload(...) */,
                                  { signal: ctrl.signal, onStage: render });
recordStages(loaded.scenario.id, recordableResults(results));   // lib/lab/record.ts, appendEvent only
```

What each stage puts in `StageResult.output`:

- `ExtractOutput`: `{ columns, rows, source }`.
- `ValidateOutput`: `findings` (a `ValidationReport` with one check per rule and up to 5 sample rows), `rules`, `accepted`, `rejected` (each with the row index and its first reason).
- `TransformOutput`: `{ lang, columns, rows, inputRows, stdout?, validated }`.
- `LoadOutput`: `{ schema, table, offered, loaded, constraints[types|not-null|pk|fk], batches, ms }`.
- `AnalyseOutput`: `{ learner, expected, reconciliation }`.

`StageResult.report` is the stage's gate.

Help for a failed stage:

- `errorHelpTarget` returns `engine: "sql"`: pass the message to `errorHelp.explainError`.
- It returns `engine: "python"`: pass the message to `pyErrors.friendlyPyError`.
- A check failure has no help target: render `report`.
- A runtime failure has no help target: render `error.message`.

No new help text was written.

## Scenarios and injected faults

| id (`pipe:<id>#<stage>`) | Dataset table | Source rows | Seed | Reference tables loaded | Analyse task |
| --- | --- | --- | --- | --- | --- |
| `orders` | sales `orders` + `order_total` = Σ quantity × unit_price (exact cents; orders without lines left out) | 805 (800 + 5 duplicates) | 20261205 | customers | revenue and orders per status, revenue DESC |
| `shipments` | logistics `shipments` (8 columns) | 1205 | 20261206 | carriers, lanes | shipments and freight per carrier name |
| `transactions` | finance `bank_transactions` | 618 | 20261207 | journal_entries | transactions and net per month |

Fault plan per sample (`FAULT_PLAN` in `generate.ts`). Each fault is in a distinct row, so every count is exact:

| Fault | Count | Example | Validate rule | Outcome |
| --- | --- | --- | --- | --- |
| null in a required column | 6 | `""` or missing | `required:<col>` | rejected |
| duplicate key (copy of a clean row, appended) | 5 | same `order_id` | `unique:<key>` (first kept) | rejected |
| type error | 5 | `n/a`, `12kg`, `TBC`, `12.5.0` | `type:<col>` | rejected |
| bad date | 4 | `2025-02-30`, `2025-13-07`, `31/01/2025` | `date:<col>` | rejected |
| referential break | 5 | key max + 1000 + n | `ref:<col>` | rejected |
| decimal comma (money) | 8 | `47,32` | `decimal-comma:<col>` | repairable: the Transform must fix it |
| spaces around a value | 8 | ` 42 ` | `whitespace:<col>` | repairable |

- Every sample has 25 rejected rows, about 2 to 4 percent of its rows.
- Validate also has a `positive:<col>` rule. No fault is injected for it; it is there for uploads.
- The gate passes when all of these hold:
  - every source column is present;
  - the reject rate is at most 10 percent (`maxRejectRate`);
  - the repaired accepted rows pass `keyRules` (unique key, required values not null, positive columns greater than 0).
- The findings report fails on purpose, because it lists the faults found. The gate decides the status.

"Documented clean rows" = the accepted rows after `repairRow` (trim, decimal comma to point, canonical text). The test proves these equal the generator's clean rows minus the rejected ones. Analyse's reference result and the reconciliation totals are computed from them.

## Execution and safety rules

- **Learner SQL** (Transform SQL and Analyse) must be ONE statement. Five layers apply, in order:
  1. `safety.isSingleQuery`: one SELECT, WITH, VALUES or TABLE statement.
  2. `schemaQualifiers` refuses any `run_*`, `pg_*`, `information_schema` or `public` schema qualifier. It uses the policy's own tokenizer, so quoted names are caught too. This layer was added because the parser policy let `SELECT * FROM run_other.secret` through: reads are not writes, and `public.x` is folded to `x`. A test proves that read now fails.
  3. `sqlRunner.runRaw` with `policy: "read-only"`. This is the existing parser policy, so no DDL, no writes and no side-effect functions such as `pg_sleep`.
  4. The trusted setup sets `SET LOCAL search_path TO <run schema>`, then the transaction becomes READ ONLY.
  5. The transaction is always rolled back.

  Transform SQL reads a staging table (`<source>_raw`, all text columns, the accepted rows). The trusted setup creates it in the run schema inside the same rolled-back transaction, so it never persists (tested).
- **Load** runs only trusted SQL:
  - it checks the schema name against `^run_[a-z0-9]{1,24}$` and refuses anything else (tested with `public`);
  - inside one transaction: `DROP SCHEMA IF EXISTS <schema> CASCADE`, `CREATE SCHEMA`, the reference tables (DDL from the loader's `ddlOf`, no FKs), and the target table with PK, NOT NULL and FK constraints;
  - multi-row INSERTs of `LOAD_BATCH_ROWS = 500` rows each.

  Before inserting, every transform row is typed strictly with `typedCell` (no repairs). Violations of types, NOT NULL, PK and FK are counted with samples, and those rows are not inserted. PostgreSQL constraints are the second layer. A re-run drops and recreates only its own schema.
- **Python**: `PyRuntime.run(code + harness, { "<source>.csv": accepted rows })`.
  - The browser path uses the existing `pyRunner.runPython`, so it inherits the existing sandbox: import guard, no network, virtual FS caps.
  - The harness prints `result` as one JSON line. The line starts with the worker's `TRACE_MARK`, because that is the only stdout line the worker never truncates past 20,000 characters. This couples to that constant. The worker was not edited.
  - Missing `result` raises a NameError with a plain message.
- **Timeouts** come from the runner (`timeoutMs` per stage):

  | Stage | Limit | Where it comes from |
  | --- | --- | --- |
  | SQL stages | 10 s | the existing 8 s query limit plus staging time |
  | Load | 15 s | may include the first worker start |
  | Python | `runtime.limitMs` | browser: 95 s cold, 12 s warm; default 12 s |

  When a stage times out or is cancelled, `ctx.signal` aborts. The stage then calls `runtime.sql.reset()` (browser: `resetDb`, which kills a runaway query) or `runtime.python.stop()` (browser: `stopPython`).
- **Cancel**: the stage fails with `kind: "cancelled"`, and `recordableResults` drops it, so a cancel is never an attempt.
- **Runtime start failure** gives `RuntimeUnavailableError`, which is phase `"runtime"`. `stageEvent` returns null for it. This covers three cases: the SQL `db()` rejects, there is no Python runtime, or Python returns `phase: "load"`.
- **Uploads**:
  - byte cap `VFS_LIMITS.MAX_DATA_FILE_BYTES` (256 KB), checked before parsing, so an upload also fits one Python data file;
  - row cap 5,000 (the contract's per-table budget), with a cheap line count first and an exact count after parsing;
  - parsed with the site's one CSV reader (`lab/etl.ts parseCsv` + `csvProfile.headerNames`, which catches repeated headers).

  Missing columns are not refused at upload time: Validate reports them and fails.
- **No network**. The browser SQL instance is its own PGlite worker (`browserDb` dataset id `lab-pipeline`, registered with `SELECT 1;`), so `public` is empty there.

## Decisions

1. **Validate quarantines.** Unrecoverable rows (null, duplicate, type, bad date, referential break, non-positive) are rejected. The run still passes when the reject rate is within the scenario limit. Repairable values go on to the Transform. Without this, a messy sample would always block the run and nothing past Validate could be taught. To fail Validate, a source must exceed the reject rate or miss a column (both tested with real stages).
2. **`"n/a"` is a type error, not a NULL.** Only an empty or blank cell is NULL. `csvProfile.isMissing` treats `n/a` as missing, but the brief lists `n/a` as a type error.
3. **Validate rules are JS over the in-memory rows, not `dataQuality.failingRowsSql` on PGlite.**
   - JS gives exact per-row reasons and samples without a database round trip, and works for uploads before any engine starts.
   - The shared validator pieces are reused: `keyRules` in the Validate gate, `reconcile` in Load and Analyse, `sqlResultCheck` in Analyse.
   - `dataQuality.ts` is not used. Its date pattern accepts `2025-02-30`, and it reads a staging table.
4. **Analyse compares two results.** The learner's result is compared with the reference query's result on the documented clean rows. The reference runs in the same run schema, inside a rolled-back transaction that replaces the target rows with the clean rows. So a transform that loads but mangles values (for example `12,50` read as `1250`) fails both `rows` and `reconcile-total` (tested).
5. **Target columns = source columns, typed.** `required` becomes NOT NULL, the key becomes the PK, `ref` becomes an FK to a reference table copied clean from the dataset.
6. `StageResult.rows` per stage: Extract = rows read, Validate = rows accepted, Transform = output rows, Load = rows inserted, Analyse = result rows.

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/pipeline src/test/siteLabPipeline.test.ts src/test/siteLabPipelinePy.test.ts src/site/lib/lab/runner.ts
DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python TZ=UTC npx vitest run src/test/siteLabPipeline src/test/siteLabRunner.test.ts --poolOptions.threads.maxThreads=2
```

Without `DAILY_PYTHON`, the 7 CPython tests are skipped. The file prints the reason: `[siteLabPipelinePy] skipped: set DAILY_PYTHON ...`.

## Evidence (this machine, node, runs on 2026-12-05)

- tsc: clean. eslint on all files above: clean.
- vitest (command above): 3 files, **45 passed** (siteLabRunner 7, siteLabPipeline 30, siteLabPipelinePy 8). Without `DAILY_PYTHON`: siteLabPipelinePy has 1 passed and 7 skipped.
- Load timings (PGlite in-process, warm instance, batched 500 rows per INSERT, including the reference-table copy), from two runs:

| Scenario | Source rows / bytes | Rejected | Loaded | Batches | Load ms |
| --- | --- | --- | --- | --- | --- |
| orders | 805 / 27,818 B | 25 | 780 | 2 | 72 to 75 |
| shipments | 1205 / 61,035 B | 25 | 1180 | 3 | 71 to 78 |
| transactions | 618 / 36,905 B | 25 | 593 | 2 | 26 to 87 |

- Other stage times on the same runs: Transform SQL 31 to 244 ms (including staging inserts), Analyse 27 to 193 ms. A CPython + pandas transform takes 0.75 to 2.8 s, including the interpreter start.

What the tests prove:

- Every gate's fixtures pass `assertFixtures`.
- Validate's per-rule counts equal the generator's injected faults exactly, and so do the rejected row indices.
- Repaired accepted rows equal the generator's clean rows minus the rejects.
- The reference SQL and pandas transforms pass all five stages for each scenario.
- The starter transform fails at Load on `constraint:types`, with the exact count.
- A wrong transform fails Analyse reconciliation. A wrong analysis fails `order`.
- An SQL typo gives kind `schema`, and `explainError` returns "Unknown column".
- A failed Validate leaves Transform, Load and Analyse idle with `blockedBy: "validate"`, and the SQL engine is never touched.
- Load is idempotent. `public.keep` and `run_other.secret` stay untouched, and no staging table persists.
- Safety refusals: DROP, DELETE, multiple statements, schema-qualified reads, CTAS, `pg_sleep`, DDL in the transform.
- Runtime failures have phase `runtime`, give a null `stageEvent`, and record nothing.
- A Python infinite loop gives kind `timeout`. A runner-level timeout stops the engine.
- Cancelling SQL or Python gives kind `cancelled`, calls reset or stop, and the stage is not recorded.
- Upload caps are enforced (bytes, rows, repeated header, no rows), and an upload round trip matches the sample.

## Not verified / open issues

- **Browser paths are not exercised by any test**: `browserRuntimes()`, the PGlite worker `lab-pipeline`, and Pyodide (`runPython` with the harness and the `TRACE_MARK` line). The Python tests use CPython 3.13 + pandas 2.3.3, not Pyodide. The worker-side guard, the virtual FS caps, and the `TRACE_MARK` bypass of the 20,000-character stdout cap are assumed from reading `pyodide.worker.ts`. This belongs to the UI agent's e2e or QA.
- `browserRuntimes().python.limitMs` reads the warm state from a dynamic import. On the first call it may still report cold (95 s), which is a conservative stage limit. pyRunner's own 10 s / 90 s limit still ends a runaway run first.
- A runaway SQL query cannot be interrupted inside in-process PGlite (node), so the SQL timeout and cancel tests use a hanging fake db. In the browser, `reset()` terminates the worker, as `browserDb.withTimeout` already does.
- Learner SQL can still read catalog metadata through unqualified `pg_catalog` views (for example `pg_tables`). The `pg_catalog.` qualifier is refused, but unqualified catalog views are visible through the implicit search path. It is read-only and shows names, not data; in the browser instance it only shows the run schemas of this tab.
- Load timings are node, desktop. Not measured on a phone profile.
- The full suite and the build were not run (as instructed).

## Review fixes (2026-12-06, PHASE6_REVIEW.md B1, I6, M1, M2)

These supersede the earlier statements above where they differ: the facade line "recordableResults drops cancelled stages", Decision 4's example, and the Evidence lines "The starter transform fails at Load" and "A wrong transform fails Analyse reconciliation".

- **B1, Transform gate.** `transformGate(loaded)` in `pipeline/gates.ts` now compares the Transform output with the documented clean rows (`validated.accepted.rows` through `repairRow`) as a result set, through the existing `sqlResultCheck` (no new comparer). Named checks are `columns`, `row-count` and `rows`. The `rows` check carries the real missing reference rows and unexpected learner rows as samples. Before the comparison, each learner cell goes through `typedCell` (what Load would store), in `transformCell`. A value Load cannot type, such as `"12,50" (not money)`, and text with spaces around it, become a quoted marker. Reason: `compareResults` trims strings and reads numeric text as numbers, so a raw `" shipped"` or `" 42"` would otherwise match. Row order is free; column names are compared case-insensitively.
  - Tests in `siteLabPipeline.test.ts`, all three scenarios: the starter fails `rows`, `reference LIMIT 1` fails `row-count` and `rows`, and a trim-only half repair (decimal commas left) fails `rows`. Each records `ok:false` for `pipe:<id>#transform`, and Load and Analyse stay blocked. The reference SQL passes all five stages.
  - Orders only: leaving text untrimmed fails `rows` with exactly the spaced-text fault count. So does stripping decimal commas, with the decimal-comma count.
  - Python tests in `siteLabPipelinePy.test.ts`, CPython 3.13 + pandas: on all three scenarios the starter, `head(1)` and strip-only fail, and the reference passes.
  - The gate fixtures in `fixtures.ts` now cover: pass (case-insensitive names, any order, float money); fail (wrong column, raw starter values, LIMIT 1, no rows, a changed value, an invented row).
  - Consequence: Analyse's `reconcile-rows` and `reconcile-total` can no longer fail after a passed Transform and Load. They stay as a second layer and are covered by the gate fixtures.
  - The reviewer's `pipe.ts` now gives `transform:failed` for the starter and for `LIMIT 1` on every scenario. Its third case, `SELECT DISTINCT ON (1)` on the reference, still passes, which is correct: the key is unique, so its output equals the clean rows.
- **I6, recording.** `recordableResults` (`pipeline/errors.ts`) keeps only `LEARNER_STAGES` (`transform`, `analyse`, the graded refs in `content/lab/items.json`), and still drops cancelled stages. A run now writes at most 2 attempt events, not 5. Tests: a reference run records exactly `pipe:<id>#transform` and `#analyse` with `ok:true`. A runtime failure after Extract and Validate records nothing. The UI test asserts that `recordStages` receives only Transform and Analyse, and that only the Transform event is stored.
- **M1, run schemas.** Load keeps, per engine instance (`WeakMap<SqlDb, string>`), the schema of its last committed Load. The next Load drops that schema in the same transaction, before it recreates its own. An engine therefore holds at most the latest run's schema, and the UI can still read it after the run. The pipeline drops only schemas it created and that match `^run_[a-z0-9]{1,24}$`, so `run_other` and `public` stay untouched (tested). A rolled-back Load changes nothing. A reset worker is a new instance with no schemas. The reviewer's `pipe.ts` now leaves 1 run schema after 9 runs; before the fix it left 3.
- **M2, live region.** `PipelineWorkbench` has a `role="status" aria-live="polite"` region (`data-testid="pipe-live"`, visually hidden). It appends one line per settled stage (`Transform: FAILED`) and then the verdict (`The run stopped at Transform.` or `Every stage passed its checks.`). Tested in `siteLab6Ui.test.tsx`; e2e assertions were added to `phase6-lab.spec.ts`.
- **Not verified:** the Playwright spec additions were not run (they cover the starter failing Transform in the browser, and the live region). The Pyodide path was not run; the Python gate behaviour was run on CPython only. The browser worker's schema cleanup was verified by reading the code only, because node tests use in-process PGlite.
