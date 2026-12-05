/**
 * Phase 6 Python content check (contract: lib/lab/contract.ts "Stage 2 content", docs/roadmap/PHASE6_CONTRACT.md).
 * Wraps the result of the one Python task runner (lib/tasks.ts runPythonTask: visible tests, then hidden tests) as a Validator.
 * It runs nothing itself: the caller runs the learner's code through runPythonTask and hands the TaskResult-shaped value here.
 */
import type { ValidationReport, Validator, ValidatorFixtures } from "../contract";
import { notAnAttemptPhase } from "../../pyStart";

export interface PyTestOutcome {
  ok: boolean;
  message: string;
  /** "load" (Python could not start) or "stopped" (the learner pressed Stop): the code never ran, so it is not an attempt. */
  phase?: string;
}

/**
 * Checks: `started` (Python ran the learner's code: no load failure, not stopped) and `tests-pass` (visible and hidden tests passed).
 * A result whose `started` check failed is a runtime failure (StageError phase "runtime"), never an attempt.
 */
export function pyTestCheck(id: string): Validator<PyTestOutcome> {
  return {
    id,
    describe: "Python runs the code, and the visible and hidden tests pass.",
    check({ ok, message, phase }): ValidationReport {
      const started = !notAnAttemptPhase(phase);
      const checks = [
        { id: "started", ok: started, label: "Python ran the code", expected: "the code ran", actual: started ? "the code ran" : `not run (${phase}): ${message}` },
        { id: "tests-pass", ok: started && ok, label: "Visible and hidden tests", expected: "all tests pass", actual: message },
      ];
      return { validator: id, ok: checks.every((c) => c.ok), checks };
    },
  };
}

export const pyTestFixtures: ValidatorFixtures<PyTestOutcome> = {
  pass: [
    { ok: true, message: "All visible and hidden tests passed." },
    { ok: true, message: "All tests passed." },
  ],
  fail: [
    { value: { ok: false, message: "Python could not start: offline", phase: "load" }, failing: "started" },
    { value: { ok: false, message: "Stopped.", phase: "stopped" }, failing: "started" },
    // A runner that reports ok together with a load phase is still not a run.
    { value: { ok: true, message: "All tests passed.", phase: "load" }, failing: "started" },
    { value: { ok: false, message: "A test failed: assert f() == 3 (got 2)" }, failing: "tests-pass" },
    { value: { ok: false, message: "Passes the visible tests but fails a hidden test." }, failing: "tests-pass" },
    { value: { ok: false, message: "Your code raised an error: TypeError: boom" }, failing: "tests-pass" },
  ],
};
