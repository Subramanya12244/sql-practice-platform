/**
 * SQL checks for the Tests panel, read from the last submit's `SubmitResult` (lib/sqlRunner.ts `submit`). What the grader really
 * checks, in order: the column list (names + order), the row set (as a multiset, NULL/number normalised by resultCompare), the
 * ordering (only when the exercise requires it), then the same comparison on hidden rows (only after the visible check passes).
 * There is no finer granularity than that; this module names those four steps and says which one stopped the grading.
 *
 * Hidden data: status only. The grader's hidden feedback (diagnosis on rows the learner has not seen, the error text of a query
 * that failed on them) is never copied into a case.
 */
import type { SubmitResult } from "../../../types";
import type { TestCase, TestRun } from "./types";

export interface SqlCheckOptions {
  /** The exercise requires an order (ORDER BY is graded). */
  sortRequired?: boolean;
  /** The exercise has a hidden-data check. */
  hasHidden?: boolean;
}

const NOT_RUN_ROWS = "Checked after the columns match.";
const NOT_RUN_ORDER = "Checked after the rows match.";
const NOT_RUN_HIDDEN = "Runs after every visible check passes.";

/** Submit messages that mean the query never produced a result to compare (no check ran). */
function runError(r: SubmitResult): string | null {
  if (r.correct) return null;
  if (r.message === "Your query has an error.") return `Your query has an error: ${r.feedback[0] ?? "no details"}`;
  if (r.message === "This statement is not allowed in this exercise.") return `This statement is not allowed in this exercise.${r.feedback.length ? ` ${r.feedback.join(" ")}` : ""}`;
  if (r.message === "Write a query first.") return "Write a query first.";
  return null;
}

/** The four checks of one submit as test cases. */
export function sqlChecksFromSubmit(r: SubmitResult, opts: SqlCheckOptions = {}): TestRun {
  const sort = Boolean(opts.sortRequired);
  const hidden = Boolean(opts.hasHidden || r.hidden_failed);
  const base = { language: "sql" as const, granularity: "per-test" as const, at: Date.now(), durationMs: r.execution_time_ms ?? undefined, scope: "graded" as const };
  const cols = (status: TestCase["status"], extra: Partial<TestCase> = {}): TestCase => ({ id: "sql:columns", name: "Result shape (columns)", status, ...extra });
  const rows = (status: TestCase["status"], extra: Partial<TestCase> = {}): TestCase => ({ id: "sql:rows", name: "Row set", status, ...extra });
  const order = (status: TestCase["status"], extra: Partial<TestCase> = {}): TestCase => ({ id: "sql:order", name: "Row order", status, ...extra });
  const hid = (status: TestCase["status"], message?: string): TestCase => ({ id: "sql:hidden", name: "Hidden data check", status, hidden: true, ...(message ? { message } : {}) });
  const list = (c: TestCase, rw: TestCase, o: TestCase, h: TestCase) => [c, rw, ...(sort ? [o] : []), ...(hidden ? [h] : [])];

  const err = runError(r);
  if (err) return { ...base, status: "error", error: err, cases: list(cols("notRun"), rows("notRun"), order("notRun"), hid("notRun")) };

  const counts = r.your_row_count != null && r.expected_row_count != null ? `Your query returned ${r.your_row_count}${r.rows_truncated ? "+" : ""} rows; ${r.expected_row_count} expected.` : undefined;
  if (r.correct) {
    return { ...base, status: "passed", cases: list(cols("passed"), rows("passed", counts ? { message: counts } : {}), order("passed"), hid("passed")) };
  }
  if (r.hidden_failed) {
    // Errors on hidden rows are reported as a failure without the database's text (it can quote hidden values).
    const why = /errors on the hidden/i.test(r.message) ? "Your query raised an error on data you have not seen." : "Your query gives a different result on data you have not seen.";
    return { ...base, status: "failed", cases: list(cols("passed"), rows("passed"), order("passed"), hid("failed", `${why} Hidden values are not shown. Check hard-coded values, ties and rows without a join match.`)) };
  }

  const colFail = (r.diagnosis ?? []).some((d) => d.kind === "columns") || r.feedback.some((f) => /^Check your column names/.test(f));
  if (colFail) {
    const notes = r.feedback.filter((f) => /^(Your|Expected) columns:/.test(f));
    return { ...base, status: "failed", cases: list(cols("failed", { message: "The column names or their order differ from the expected result.", notes }), rows("notRun", { message: NOT_RUN_ROWS }), order("notRun", { message: NOT_RUN_ORDER }), hid("notRun", NOT_RUN_HIDDEN)) };
  }

  const d = r.diff ?? undefined;
  const sameRows = !r.rows_truncated && d !== undefined && d.missingCount === 0 && d.extraCount === 0 && r.your_row_count === r.expected_row_count;
  const orderFeedback = r.feedback.some((f) => /order is not|ordering may be required/i.test(f));
  if (sameRows && sort && orderFeedback) {
    const notes = r.feedback.filter((f) => /^Expected order:/.test(f));
    return { ...base, status: "failed", cases: list(cols("passed"), rows("passed", counts ? { message: counts } : {}), order("failed", { message: "The rows are right, but they come back in the wrong order.", notes }), hid("notRun", NOT_RUN_HIDDEN)) };
  }
  const diffText = d ? `${d.missingCount} missing, ${d.extraCount} extra.` : "";
  const notes = (r.diagnosis ?? []).map((x) => x.message).slice(0, 4);
  return {
    ...base,
    status: "failed",
    cases: list(
      cols("passed"),
      rows("failed", { message: [counts, diffText].filter(Boolean).join(" ") || "The rows differ from the expected result.", notes, ...(d ? { diff: d } : {}) }),
      order("notRun", { message: NOT_RUN_ORDER }),
      hid("notRun", NOT_RUN_HIDDEN),
    ),
  };
}
