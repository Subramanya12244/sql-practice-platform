/**
 * Phase 6 stage 3: the pipeline playground facade (/lab/pipeline). The UI imports ONLY from this file.
 *
 * Stages are real StageDefs run by the one stage runner (lib/lab/runner.ts runPipeline); there is no second runner here.
 *
 *   scenarios(): ScenarioSummary[]
 *       Sync list of the bundled scenarios (no dataset loaded). Item refs: `pipe:<id>#<stage>`.
 *   loadScenario(id): Promise<LoadedScenario>
 *       Loads the lab dataset (lazy chunk) and builds the seeded messy sample `sample: PipelineSource` with injected faults
 *       (`sample.faults` lists every one). Same id + same dataset = same rows.
 *   parseUpload(loaded, text, name?): PipelineSource             throws UploadError (plain message) on a cap or shape problem
 *       A learner CSV in the scenario's source shape. Caps: UPLOAD_LIMITS (bytes checked before parsing, then rows).
 *   buildStages(loaded, learner: { transform: { lang, code }, analyse }, runtimes): StageDef[]
 *       Extract, Validate, Transform, Load, Analyse, in STAGE_ORDER.
 *   browserRuntimes(): PipelineRuntimes
 *       The existing PGlite worker (browserDb, dataset id "lab-pipeline") and the existing Pyodide runner (pyRunner).
 *   errorHelpTarget(result): ErrorHelpTarget | null
 *       For a failed stage with phase "code": which existing help to call (sql: errorHelp.explainError(message); python:
 *       pyErrors.friendlyPyError(message)). null for check failures (render result.report), runtime failures and passes.
 *   recordableResults(results): StageResult[]
 *       Keeps only the learner-written stages (LEARNER_STAGES: transform, analyse; the graded items in content/lab/items.json)
 *       and drops stages the learner cancelled (kind "cancelled"), so a cancel is not an attempt.
 *
 * Running and recording (UI):
 *   const loaded = await loadScenario("orders");
 *   const ctrl = new AbortController();                          // Cancel button: ctrl.abort()
 *   const results = await runPipeline(buildStages(loaded, learner, browserRuntimes()), loaded.sample,
 *                                     { signal: ctrl.signal, onStage: (r) => render(r) });
 *   recordStages(loaded.scenario.id, recordableResults(results)); // lib/lab/record.ts: appendEvent only; idle and runtime
 *                                                                 // failures record nothing
 * Input to runPipeline is the PipelineSource (loaded.sample or the parseUpload result).
 *
 * Stage outputs (StageResult.output): ExtractOutput, ValidateOutput (findings report + rules with samples, accepted and
 * rejected rows), TransformOutput, LoadOutput (constraints, batches, ms), AnalyseOutput (learner vs expected result plus
 * reconciliation). StageResult.report is the stage's gate. Types: ./types.ts.
 *
 * Safety (docs/roadmap/PHASE6_RUNTIME_NOTES.md): learner SQL is ONE read-only statement checked by the existing parser policy
 * (workspace/adapters/sql/policy.ts, "read-only": no DDL, no writes, nothing outside public/pg_temp) and run by
 * sqlRunner.runRaw in a rolled-back READ ONLY transaction with search_path set to the run schema. Only trusted pipeline code
 * creates tables, and only in ctx.schema (`run_<id>`); Load drops and recreates that schema, never another.
 */
export type {
  AnalyseOutput,
  ConstraintFinding,
  ErrorHelpTarget,
  ExtractOutput,
  FaultKind,
  InjectedFault,
  LearnerCode,
  LoadOutput,
  LoadedScenario,
  PipeLang,
  PipelineRuntimes,
  PipelineScenario,
  PipelineSource,
  PyRunResult,
  PyRuntime,
  RowTable,
  RuleFinding,
  ScenarioSummary,
  SourceColumn,
  SqlRuntime,
  TargetColumn,
  TransformOutput,
  ValidateOutput,
} from "./types";
export { scenarios, scenarioById } from "./scenarios";
export { loadScenario } from "./generate";
export { UPLOAD_LIMITS, UploadError, parseUpload } from "./upload";
export { buildStages, PY_TRANSFORM_TIMEOUT_MS, SQL_STAGE_TIMEOUT_MS, LOAD_TIMEOUT_MS } from "./stages";
export { browserRuntimes } from "./runtimes";
export { LEARNER_STAGES, errorHelpTarget, recordableResults } from "./errors";
