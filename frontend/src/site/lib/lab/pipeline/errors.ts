/**
 * Errors of the pipeline stages and where their help lives. Help text is NOT written here: SQL errors go to the existing
 * lib/errorHelp.ts explainError, Python errors to lib/pyErrors.ts friendlyPyError. `kind` uses the Mistake Notebook
 * vocabulary (lib/mistakes.ts classifySqlMistake / classifyPyMistake), plus "timeout" and "cancelled".
 */
import type { StageId, StageResult } from "../contract";
import { explainError } from "../../errorHelp";
import { classifyPyMistake, classifySqlMistake } from "../../mistakes";
import type { ErrorHelpTarget } from "./types";

/** A learner-code failure with a category; lib/lab/runner.ts copies `kind` into StageError.kind. */
export class StageCodeError extends Error {
  constructor(
    message: string,
    public kind: string,
    public engine: "sql" | "python",
  ) {
    super(message);
    this.name = "StageCodeError";
  }
}

export const sqlKind = (message: string) => classifySqlMistake(explainError(message)?.title ?? message, "etl");
export const pyKind = (message: string) => classifyPyMistake(message);

/** Which engine a stage's code errors come from. */
const ENGINE: Partial<Record<StageId, "sql">> = { load: "sql", analyse: "sql" };

/**
 * For a failed stage whose error is the learner's code (phase "code"): which existing help to call with which message.
 * Transform errors are SQL or Python depending on the language the learner ran (pass it). null otherwise: a check failure is
 * explained by result.report, a runtime failure by its message.
 */
export function errorHelpTarget(result: StageResult, transformLang: "sql" | "python" = "sql"): ErrorHelpTarget | null {
  if (result.status !== "failed" || !result.error || result.error.phase !== "code") return null;
  const engine = result.stage === "transform" ? transformLang : (ENGINE[result.stage] ?? "sql");
  return { engine, message: result.error.message, ...(result.error.kind ? { kind: result.error.kind } : {}) };
}

/**
 * The stages whose code the learner writes: the only graded pipeline items (`pipe:<id>#transform`, `pipe:<id>#analyse` in
 * content/lab/items.json). Extract, Validate and Load run trusted code only, so they carry no learner signal and are never
 * recorded (each run would otherwise spend up to 3 more of the EVENT_CAP slots).
 */
export const LEARNER_STAGES: readonly StageId[] = ["transform", "analyse"];

/** The results that may be recorded as attempts: learner-written stages only, and not a stage the learner cancelled. */
export const recordableResults = (results: StageResult[]): StageResult[] =>
  results.filter((r) => LEARNER_STAGES.includes(r.stage) && r.error?.kind !== "cancelled");
