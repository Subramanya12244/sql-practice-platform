/**
 * Test explorer data shapes (docs/editor-debug/briefs/E8_TESTS.md). One `TestRun` is what the Tests panel shows for a document:
 * Python per-test results from the explorer's own run, a summary converted from the host's graded run, or the SQL checks of the
 * last submit. Pure types, no imports beyond the SQL diff shape, so the host can publish without pulling any UI code.
 */
import type { SubmitResult } from "../../../types";

export type TestStatus = "passed" | "failed" | "error" | "notRun";

/** One test (Python) or one check (SQL). */
export interface TestCase {
  /** Stable within one test source: `visible:3`, `hidden:1`, `sql:rows`. */
  id: string;
  /** The assert line, the test function's name, the check's name, or "Hidden test N". */
  name: string;
  status: TestStatus;
  /** A hidden test or check: only its name and status are ever shown. */
  hidden?: boolean;
  /** 1-based line in the visible test source where the test starts (Python). */
  line?: number;
  /** Failure message (visible tests only), already bounded. */
  message?: string;
  /** repr of the right / left side of a failed visible `assert A == B`. */
  expected?: string;
  actual?: string;
  durationMs?: number;
  /** A summary row stands for this many tests (host counts without per-test detail). Default 1. */
  count?: number;
  /** Extra visible-data lines (SQL feedback on the sample data). */
  notes?: string[];
  /** SQL row-set check: the existing bounded diff of the visible data. */
  diff?: NonNullable<SubmitResult["diff"]>;
}

export interface TestRun {
  language: "sql" | "python";
  /** "error": the tests could not run at all (load failure, the learner's code raised first, timeout, stop). */
  status: "passed" | "failed" | "error";
  cases: TestCase[];
  /** "per-test": every case ran on its own. "summary": only counts were known (the host's graded run). */
  granularity: "per-test" | "summary";
  durationMs?: number;
  /** Date.now() when the run finished. */
  at: number;
  /** Why the tests could not run (status "error"), in plain words. */
  error?: string;
  /** What the program printed while the tests ran (Python), bounded. */
  output?: string;
  /** Problems while running setup lines between tests (visible source only). */
  setupErrors?: string[];
  /** Fingerprint of the test source the ids belong to (Python); "rerun failed" is offered only while it still matches. */
  planKey?: string;
  /** What this run was: "all", "failed" (rerun of the failed tests), "graded" (from the host's check / submit). */
  scope?: "all" | "failed" | "graded";
}

/**
 * What the host shares so the explorer can run Python tests itself. `tests`/`hidden` come from the task (lib/tasks.ts PythonTask);
 * hidden source is used only to run, never shown.
 */
export interface PythonTestSpec {
  tests: string;
  hidden?: string;
  /** The graded file in a multi-file workspace (default "solution.py"). */
  mainFile?: string;
  stdin?: string;
  /** The program to test now (code + other files). When absent the explorer uses the context's source / files. */
  program?: () => { code: string; files?: Record<string, string> };
}

/** Pass + fail totals for the summary bar (summary rows count as `count` tests). */
export function tally(cases: TestCase[]): { passed: number; failed: number; notRun: number; total: number } {
  let passed = 0, failed = 0, notRun = 0;
  for (const c of cases) {
    const n = c.count ?? 1;
    if (c.status === "passed") passed += n;
    else if (c.status === "notRun") notRun += n;
    else failed += n;
  }
  return { passed, failed, notRun, total: passed + failed + notRun };
}
