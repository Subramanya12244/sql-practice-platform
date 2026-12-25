/**
 * Why a submission's result differs from the expected one, as categories plus progressive hints (SQL Debug Studio).
 *
 * Input: the grader's `SubmitResult` (counts, the visible diff sample, `diagnosis` from lib/resultCompare.ts diagnoseResults) and,
 * when the caller has them, the column names and the exercise rules (is order required, is rounding tolerated).
 *
 * Hint levels: 1 locates the discrepancy (counts, columns), 2 explains the category, 3 says what to inspect in the debugger, and 4
 * names the clause most likely to change. No level ever shows the reference SQL. When the hidden test data failed, no row value
 * and no count from that data is shown: only the fact that it failed and generic things to check.
 *
 * Pure module.
 */
import type { ResultDiagnosis, SubmitResult } from "../../../types";

export type MismatchCategory =
  | "missing-rows"
  | "extra-rows"
  | "duplicates"
  | "wrong-values"
  | "column-names"
  | "column-order"
  | "column-count"
  | "types"
  | "null-vs-zero"
  | "ordering"
  | "rounding"
  | "unmatched-rows"
  | "ties"
  | "hidden-data";

export interface MismatchInput {
  result: SubmitResult;
  /** diagnoseResults output when the caller computed it; otherwise `result.diagnosis` is used. */
  diagnosis?: ResultDiagnosis[];
  /** Column names of the learner's result and of the expected result (visible data only). */
  userColumns?: string[];
  expectedColumns?: string[];
  /** The exercise requires a specific row order. Without it, an order difference is never reported. */
  orderRequired?: boolean;
  /** The grader accepts small numeric differences: rounding is then not reported as the cause. */
  roundingTolerated?: boolean;
}

export interface MismatchHint {
  level: 1 | 2 | 3 | 4;
  text: string;
}

export interface MismatchReport {
  correct: boolean;
  categories: MismatchCategory[];
  /** The category the hints are about. */
  primary: MismatchCategory | null;
  /** One line for the panel header. */
  summary: string;
  hints: MismatchHint[];
  /** The clause most likely to change (level 4), never a rewrite of the query. */
  clause: string | null;
  /** Visible-data counts only (null when hidden data failed or the grader did not say). */
  counts: { yours: number | null; expected: number | null; missing: number | null; extra: number | null };
  /** Visible diff sample; always null when the hidden data failed. */
  sample: { columns: string[]; missing: unknown[][]; extra: unknown[][] } | null;
  hidden: boolean;
}

const norm = (cs: string[]) => cs.map((c) => c.trim().toLowerCase());

/** Column problems from the names themselves (preferred over parsing diagnosis text). */
function columnCategory(user: string[], expected: string[]): MismatchCategory | null {
  const u = norm(user);
  const e = norm(expected);
  if (u.join("\u0001") === e.join("\u0001")) return null;
  if (u.length !== e.length) return "column-count";
  if ([...u].sort().join("\u0001") === [...e].sort().join("\u0001")) return "column-order";
  return "column-names";
}

function fromDiagnosis(d: ResultDiagnosis, input: MismatchInput): MismatchCategory | null {
  switch (d.kind) {
    case "columns":
      if (/different order/i.test(d.message)) return "column-order";
      if (/^Rename/i.test(d.message)) return "column-names";
      return "column-count";
    case "spaces": return "wrong-values";
    case "type": return "types";
    case "duplicates": return "duplicates";
    case "rounding": return input.roundingTolerated ? "wrong-values" : "rounding";
    case "null_vs_zero": return "null-vs-zero";
    case "unmatched_rows": return "unmatched-rows";
    case "ties": return "ties";
    case "missing_rows": return "missing-rows";
    case "extra_rows": return "extra-rows";
    case "row_limit": return "extra-rows";
    case "order": return input.orderRequired ? "ordering" : null;
    case "mismatch": return "wrong-values";
    default: return null;
  }
}

const EXPLAIN: Record<MismatchCategory, string> = {
  "missing-rows": "Some rows the expected result has are not in yours. A filter that is too strict, or a join that drops rows without a match, removes them.",
  "extra-rows": "Your result has rows the expected one does not. A filter is missing or too loose, or an outer join keeps rows the task does not want.",
  "duplicates": "The right rows appear the wrong number of times. A join can multiply rows (one row matching several), and UNION ALL or a missing DISTINCT / GROUP BY keeps repeats.",
  "wrong-values": "The rows have the right shape but some values differ: an expression, a grouping level or a condition computes something slightly different.",
  "column-names": "The values may be right, but the column names differ. The grader compares names too; AS sets a column's name.",
  "column-order": "The right columns, in a different order. Columns are compared by position, so the SELECT list order matters.",
  "column-count": "Your result has a different number of columns than expected: a column is missing or one too many is selected.",
  "types": "A column has the wrong type: text where a number is expected, or the other way round.",
  "null-vs-zero": "Some rows differ only by NULL against 0. An aggregate over no rows gives NULL (COUNT gives 0); COALESCE changes one into the other.",
  "ordering": "The rows are right but in the wrong order, and this exercise asks for a specific order.",
  "rounding": "The numbers differ only by rounding: where and how values are rounded or cast matters (integer division, ROUND before or after aggregating).",
  "unmatched-rows": "The missing rows look like rows with no match on the other side of a join (NULL or 0 where a joined value would be). An INNER JOIN drops such rows.",
  "ties": "The missing rows tie with rows you returned. ROW_NUMBER() or LIMIT keeps only one of several tied rows.",
  "hidden-data": "Your query is right on the visible data but gives a different result on the hidden test data, which can have NULLs, ties, empty groups or other values.",
};

const INSPECT: Record<MismatchCategory, string> = {
  "missing-rows": "Step through the WHERE checkpoint and look at the rows it removed (and how many were removed because the condition was NULL), then the JOIN checkpoints and their unmatched rows.",
  "extra-rows": "Step to the WHERE checkpoint and check which rows it keeps; for an outer join, look at the rows kept with NULLs at the JOIN checkpoint.",
  "duplicates": "Step to each JOIN checkpoint and compare matched pairs with left rows: more pairs than left rows means some rows were multiplied.",
  "wrong-values": "Step to the SELECT checkpoint and compare a few output values with what you expect; if there is a GROUP BY, check the grouping keys at that checkpoint.",
  "column-names": "Compare the column names at the Result checkpoint with the ones the task asks for.",
  "column-order": "Compare the column order at the Result checkpoint with the order the task lists.",
  "column-count": "Count the columns at the SELECT checkpoint against the columns the task asks for.",
  "types": "Look at the column types shown at the Result checkpoint.",
  "null-vs-zero": "Step to the JOIN and GROUP BY checkpoints: groups with no matching rows are where NULL appears instead of 0.",
  "ordering": "Step to the ORDER BY checkpoint and check every sort key, its direction and the tie-breaks.",
  "rounding": "Step to the SELECT checkpoint and check where values are divided, cast or rounded.",
  "unmatched-rows": "Step to the JOIN checkpoint and compare the unmatched rows: those are the rows an INNER JOIN drops.",
  "ties": "Step to the window or ORDER BY checkpoint and look for rows with equal values on the ranking key.",
  "hidden-data": "Think about data you cannot see: NULL values in compared or joined columns, ties, groups with no rows, and conditions that hard-code a value from the visible data.",
};

const CLAUSE: Record<MismatchCategory, string> = {
  "missing-rows": "the WHERE condition, or the join type",
  "extra-rows": "the WHERE condition, or the join type",
  "duplicates": "a JOIN condition, or DISTINCT / GROUP BY",
  "wrong-values": "the expressions in the SELECT list, or the GROUP BY keys",
  "column-names": "the column aliases (AS) in the SELECT list",
  "column-order": "the order of the SELECT list",
  "column-count": "the SELECT list",
  "types": "a cast in the SELECT list",
  "null-vs-zero": "the aggregate in the SELECT list (COALESCE), or the join type",
  "ordering": "ORDER BY",
  "rounding": "ROUND / a cast in the SELECT list",
  "unmatched-rows": "the join type (an INNER JOIN where LEFT / RIGHT / FULL JOIN keeps unmatched rows)",
  "ties": "the ranking function (ROW_NUMBER against RANK / DENSE_RANK) or LIMIT",
  "hidden-data": "a condition that depends on the visible data, or NULL handling",
};

const fmt = (n: number) => n.toLocaleString("en-US");

/** The report for one graded submission. Correct submissions give an empty report. */
export function buildMismatchReport(input: MismatchInput): MismatchReport {
  const r = input.result;
  const hidden = Boolean(r.hidden_failed);
  const empty: MismatchReport = { correct: true, categories: [], primary: null, summary: "Correct.", hints: [], clause: null, counts: { yours: null, expected: null, missing: null, extra: null }, sample: null, hidden: false };
  if (r.correct) return empty;

  const cats: MismatchCategory[] = [];
  const add = (c: MismatchCategory | null) => { if (c && !cats.includes(c)) cats.push(c); };
  if (hidden) add("hidden-data");
  else {
    if (input.userColumns && input.expectedColumns) add(columnCategory(input.userColumns, input.expectedColumns));
    for (const d of input.diagnosis ?? r.diagnosis ?? []) add(fromDiagnosis(d, input));
    if (!cats.length && r.diff) {
      if (r.diff.missingCount && !r.diff.extraCount) add("missing-rows");
      else if (r.diff.extraCount && !r.diff.missingCount) add("extra-rows");
      else if (r.diff.missingCount || r.diff.extraCount) add("wrong-values");
    }
    if (!cats.length && typeof r.your_row_count === "number" && typeof r.expected_row_count === "number") {
      if (r.your_row_count < r.expected_row_count) add("missing-rows");
      else if (r.your_row_count > r.expected_row_count) add("extra-rows");
    }
    if (!cats.length) add("wrong-values");
  }
  const primary = cats[0];

  const counts = hidden
    ? { yours: null, expected: null, missing: null, extra: null }
    : {
        yours: r.your_row_count ?? null,
        expected: r.expected_row_count ?? null,
        missing: r.diff?.missingCount ?? null,
        extra: r.diff?.extraCount ?? null,
      };

  const hints: MismatchHint[] = [
    { level: 1, text: locateText(primary, counts, input, Boolean(r.rows_truncated)) },
    { level: 2, text: EXPLAIN[primary] },
    { level: 3, text: INSPECT[primary] },
    { level: 4, text: `The likely place to change: ${CLAUSE[primary]}. Change one thing at a time, then Run again to compare.` },
  ];
  return {
    correct: false,
    categories: cats,
    primary,
    summary: hidden ? "Correct on the visible data, different on the hidden test data." : EXPLAIN[primary].split(". ")[0].replace(/\.$/, "") + ".",
    hints,
    clause: CLAUSE[primary],
    counts,
    // Hidden rows are never surfaced, even if a caller passed a diff built from them.
    sample: !hidden && r.diff ? { columns: r.diff.columns, missing: r.diff.missing, extra: r.diff.extra } : null,
    hidden,
  };
}

function locateText(primary: MismatchCategory, c: MismatchReport["counts"], input: MismatchInput, truncated: boolean): string {
  if (primary === "hidden-data") return "Your result matches on the visible data; the hidden test data gives a different result. Its rows are not shown.";
  if (primary.startsWith("column-") && input.userColumns && input.expectedColumns) {
    return `Columns: you return ${input.userColumns.length} (${input.userColumns.join(", ")}), the expected result has ${input.expectedColumns.length} (${input.expectedColumns.join(", ")}).`;
  }
  const parts: string[] = [];
  if (c.yours !== null && c.expected !== null) parts.push(`Your query returned ${truncated ? "more than " : ""}${fmt(c.yours)} row${c.yours === 1 ? "" : "s"}; the expected result has ${fmt(c.expected)}.`);
  if (c.missing) parts.push(`${fmt(c.missing)} expected row${c.missing === 1 ? " is" : "s are"} missing from yours.`);
  if (c.extra) parts.push(`${fmt(c.extra)} of your rows ${c.extra === 1 ? "is" : "are"} not expected.`);
  if (!parts.length) parts.push("The row counts match; the difference is in the values or their order.");
  return parts.join(" ");
}

/** The hints up to and including `level` (the panel reveals them one at a time). */
export function hintsUpTo(report: MismatchReport, level: number): MismatchHint[] {
  return report.hints.filter((h) => h.level <= level);
}
