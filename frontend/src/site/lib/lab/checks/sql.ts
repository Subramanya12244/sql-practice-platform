/**
 * Phase 6 SQL result checks (contract: lib/lab/contract.ts "Stage 2 content", docs/roadmap/PHASE6_CONTRACT.md).
 *
 * sqlResultCheck wraps the one result comparer (lib/resultCompare.ts compareResults) as a Validator with named checks:
 *   columns    output column names and order (case-insensitive, as compareResults)
 *   row-count  number of rows
 *   rows       the same rows as a multiset (NUMERIC text compared as numbers, NULL equals only NULL)
 *   order      only when spec.ordered: rows in the reference order; rows tied on spec.orderBy may swap
 * runSqlDebugCheck runs a debugging challenge: the learner's SQL against the reference fix on the primary data and again on
 * the regression variant (regressionSql applied first). Each run goes through an SqlExec, which must run its setup and query
 * in one transaction that is always rolled back (sqlExecFor wraps the existing sqlRunner.runRaw, which does exactly that).
 * runSqlCaseCheck (added 2026-12-06) grades a case-study task the same way: on the dataset and, when the task has probeSql, again
 * after the probe's boundary rows are inserted.
 * Comparisons are of results only, never of SQL text.
 */
import type { CaseTask, Cell, DebugChallengeDoc, ResultCompareSpec, SqlCheckSpec, ValidationCheck, ValidationReport, Validator, ValidatorFixtures } from "../contract";
import { compareResults, rowDiff } from "../../resultCompare";
import { runRaw, type SqlDb } from "../../sqlRunner";

export interface SqlResult {
  columns: string[];
  rows: unknown[][];
}

const SAMPLE = 5;
const SHOWN = 3;

/** A cell as the report shows it: numbers and NULL as they are, dates as YYYY-MM-DD (UTC), everything else as text. */
export function toCell(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString().slice(0, 10);
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "true" : "false";
  return JSON.stringify(v);
}

const cellText = (c: Cell) => (c === null ? "NULL" : typeof c === "number" ? String(c) : `'${c}'`);
export const rowText = (r: unknown[]) => `(${r.map((v) => cellText(toCell(v))).join(", ")})`;
const rowsText = (rows: unknown[][]) => rows.slice(0, SHOWN).map(rowText).join("; ") + (rows.length > SHOWN ? ` (+${rows.length - SHOWN} more)` : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const report = (validator: string, checks: ValidationCheck[]): ValidationReport => ({ validator, ok: checks.every((c) => c.ok), checks });

/** compareResults wrapped as a Validator: the learner's result (the checked value) against a fixed expected result. */
export function sqlResultCheck(id: string, spec: ResultCompareSpec, expected: SqlResult): Validator<SqlResult> {
  const keys = spec.orderBy?.length ? spec.orderBy : null;
  const orderText = keys ? keys.map((k) => `${k.column}${k.desc ? " DESC" : ""}`).join(", ") : "the reference order";
  return {
    id,
    describe:
      `Columns ${expected.columns.join(", ")}; ${plural(expected.rows.length, "row")} equal to the reference` +
      (spec.ordered ? `, ordered by ${orderText}${keys ? " (tied rows may swap)" : ""}.` : " (any order)."),
    check(actual) {
      const checks: ValidationCheck[] = [];
      // Column names only: with no rows, compareResults compares just the column lists.
      const cols = compareResults(actual.columns, [], expected.columns, []);
      checks.push({ id: "columns", ok: cols.match, label: "Column names and order", expected: expected.columns.join(", ") || "(none)", actual: actual.columns.join(", ") || "(none)" });

      checks.push({ id: "row-count", ok: actual.rows.length === expected.rows.length, label: "Row count", expected: String(expected.rows.length), actual: String(actual.rows.length) });

      // Rows as a multiset. Positional, so it is meaningful when the column count matches even if a name differs.
      const sameWidth = actual.columns.length === expected.columns.length;
      const multiset = sameWidth && compareResults(expected.columns, actual.rows, expected.columns, expected.rows, false).match;
      if (!sameWidth) {
        checks.push({ id: "rows", ok: false, label: "Row values", expected: `${plural(expected.columns.length, "column")} per row`, actual: `${plural(actual.columns.length, "column")} per row; rows not compared` });
      } else if (multiset) {
        checks.push({ id: "rows", ok: true, label: "Row values", expected: `${plural(expected.rows.length, "row")} equal to the reference`, actual: "every row matches" });
      } else {
        const d = rowDiff(actual.rows, expected.rows, SAMPLE);
        const missing = d.missingCount ? `${plural(d.missingCount, "reference row")} missing, e.g. ${rowsText(d.missing)}` : "no reference row missing";
        const extra = d.extraCount ? `${plural(d.extraCount, "unexpected row")}, e.g. ${rowsText(d.extra)}` : "no unexpected row";
        checks.push({ id: "rows", ok: false, label: "Row values", expected: missing, actual: extra, samples: (d.extra.length ? d.extra : d.missing).map((r) => r.map(toCell)) });
      }

      if (spec.ordered) {
        if (!multiset || !cols.match) {
          checks.push({ id: "order", ok: false, label: "Row order", expected: `ordered by ${orderText}`, actual: "not compared until the columns and rows match" });
        } else {
          const ord = compareResults(actual.columns, actual.rows, expected.columns, expected.rows, true, keys);
          if (ord.match) {
            checks.push({ id: "order", ok: true, label: "Row order", expected: `ordered by ${orderText}`, actual: "same order" });
          } else {
            // First position whose row differs; with orderBy, the first whose sort-key values differ is at or after it.
            const at = actual.rows.findIndex((r, i) => rowText(r) !== rowText(expected.rows[i]));
            checks.push({
              id: "order",
              ok: false,
              label: "Row order",
              expected: `ordered by ${orderText}; row ${at + 1} is ${rowText(expected.rows[at])}`,
              actual: `row ${at + 1} is ${rowText(actual.rows[at])}`,
              samples: actual.rows.slice(at, at + SAMPLE).map((r) => r.map(toCell)),
            });
          }
        }
      }
      return report(id, checks);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Debugging challenges: primary data, then the regression variant.
// ---------------------------------------------------------------------------------------------

/**
 * Runs `sql` after the optional trusted `setup` (regression DML) inside ONE transaction that is always rolled back, and returns
 * the result of the last statement that returns rows. Throws on an SQL error.
 */
export type SqlExec = (sql: string, setup?: string) => Promise<SqlResult>;

/** The SqlExec for a PGlite instance or worker handle, through the existing runner (BEGIN .. ROLLBACK, sequences restored). */
export const sqlExecFor =
  (db: SqlDb): SqlExec =>
  (sql, setup) =>
    runRaw(db, sql, setup ? { setup } : {});

export type DebugPhase = "primary" | "regression";

export interface SqlDebugReport extends ValidationReport {
  /** The detailed sqlResultCheck report per phase; null when the learner's SQL raised an error in that phase. */
  details: Record<DebugPhase, ValidationReport | null>;
  /** The learner's error message per phase, when the SQL raised one. */
  errors: Partial<Record<DebugPhase, string>>;
}

const isSqlCheck = (c: DebugChallengeDoc["check"]): c is SqlCheckSpec => typeof (c as SqlCheckSpec).regressionSql === "string";

const PHASE_LABEL: Record<DebugPhase | CasePhase, string> = {
  primary: "Result on the dataset",
  regression: "Result on the regression data",
  probe: "Result with the boundary rows added",
};

/** Result of one phase as a single check, carrying the first failing detail (expected, actual, samples). */
function phaseCheck(phase: DebugPhase | CasePhase, detail: ValidationReport | null, error: string | undefined, expectedRows: number): ValidationCheck {
  const label = PHASE_LABEL[phase];
  if (error !== undefined) return { id: phase, ok: false, label, expected: `${plural(expectedRows, "row")} equal to the reference`, actual: `SQL error: ${error}` };
  const bad = detail!.checks.find((c) => !c.ok);
  if (!bad) return { id: phase, ok: true, label, expected: `${plural(expectedRows, "row")} equal to the reference`, actual: "matches" };
  return { id: phase, ok: false, label: `${label}: ${bad.label}`, expected: bad.expected, actual: bad.actual, ...(bad.samples ? { samples: bad.samples } : {}) };
}

/**
 * Check a learner's fix of an SQL debugging challenge. The reference is `doc.fixed`, run through the same exec. Both phases
 * always run (the learner sees both outcomes); the report passes only when both pass. The reference failing is a content bug
 * and throws.
 */
export async function runSqlDebugCheck(doc: DebugChallengeDoc, learnerSql: string, exec: SqlExec): Promise<SqlDebugReport> {
  if (doc.lang !== "sql" || !isSqlCheck(doc.check)) throw new Error(`Debugging challenge "${doc.id}" is not an SQL challenge`);
  const { compare, regressionSql } = doc.check;
  const details: SqlDebugReport["details"] = { primary: null, regression: null };
  const errors: SqlDebugReport["errors"] = {};
  const checks: ValidationCheck[] = [];
  for (const phase of ["primary", "regression"] as const) {
    const setup = phase === "regression" ? regressionSql : undefined;
    const expected = await exec(doc.fixed, setup);
    try {
      const actual = await exec(learnerSql, setup);
      details[phase] = sqlResultCheck(`debug:${doc.id}#${phase}`, compare, expected).check(actual);
    } catch (err) {
      errors[phase] = err instanceof Error ? err.message : String(err);
    }
    checks.push(phaseCheck(phase, details[phase], errors[phase], expected.rows.length));
  }
  return { ...report(`debug:${doc.id}`, checks), details, errors };
}

// ---------------------------------------------------------------------------------------------
// Case-study tasks: the dataset, then the optional boundary rows (CaseTask.probeSql).
// ---------------------------------------------------------------------------------------------

export type CasePhase = "primary" | "probe";

export interface SqlCaseReport extends ValidationReport {
  /** The detailed sqlResultCheck report per phase; null when the phase did not run or the learner's SQL raised an error. */
  details: Record<CasePhase, ValidationReport | null>;
  /** The learner's error message per phase, when the SQL raised one. */
  errors: Partial<Record<CasePhase, string>>;
  /** The learner's result per phase that ran without an error (the primary rows fill the case finding). */
  results: Partial<Record<CasePhase, SqlResult>>;
}

/**
 * Check a learner's query for a case-study task: compared with `task.reference` on the dataset and, when the task has a
 * `probeSql`, again after the probe inserted its boundary rows. Each run goes through the same SqlExec as runSqlDebugCheck (the
 * probe is the setup, so both run in one rolled-back transaction) and is compared by sqlResultCheck. The report has one check
 * per phase and passes only when every phase passes. When the learner's SQL raises an error on the dataset the probe phase is
 * not run (it would only repeat the error, and a timeout has reset the engine). `expected` caches the reference results per
 * phase across checks. The reference failing is a content bug and throws.
 */
export async function runSqlCaseCheck(
  ref: string,
  task: Pick<CaseTask, "reference" | "compare" | "probeSql">,
  learnerSql: string,
  exec: SqlExec,
  expected: Partial<Record<CasePhase, SqlResult>> = {},
): Promise<SqlCaseReport> {
  const details: SqlCaseReport["details"] = { primary: null, probe: null };
  const errors: SqlCaseReport["errors"] = {};
  const results: SqlCaseReport["results"] = {};
  const checks: ValidationCheck[] = [];
  const phases: CasePhase[] = task.probeSql ? ["primary", "probe"] : ["primary"];
  for (const phase of phases) {
    if (phase === "probe" && errors.primary !== undefined) {
      checks.push({ id: phase, ok: false, label: PHASE_LABEL[phase], expected: "rows equal to the reference", actual: "not run: the query failed on the dataset" });
      continue;
    }
    const setup = phase === "probe" ? task.probeSql : undefined;
    const exp = (expected[phase] ??= await exec(task.reference, setup));
    try {
      const actual = await exec(learnerSql, setup);
      results[phase] = actual;
      details[phase] = sqlResultCheck(`${ref}#${phase}`, task.compare, exp).check(actual);
    } catch (err) {
      errors[phase] = err instanceof Error ? err.message : String(err);
    }
    checks.push(phaseCheck(phase, details[phase], errors[phase], exp.rows.length));
  }
  return { ...report(ref, checks), details, errors, results };
}

// ---------------------------------------------------------------------------------------------
// Fixtures (contract rule 6): every named check has a failing fixture. Values as PGlite returns them (NUMERIC as text).
// ---------------------------------------------------------------------------------------------

const FX_EXPECTED: SqlResult = {
  columns: ["region", "orders", "revenue"],
  rows: [
    ["North", 12, "1520.50"],
    ["East", 9, "990.00"],
    ["West", 9, "990.00"],
    ["South", 4, null],
  ],
};

/** Ordered by revenue DESC (East and West tie, so either order passes). */
export const exampleSqlCheck = sqlResultCheck("sql.example", { ordered: true, orderBy: [{ column: "revenue", desc: true }] }, FX_EXPECTED);

export const exampleSqlFixtures: ValidatorFixtures<SqlResult> = {
  pass: [
    FX_EXPECTED,
    // tied rows swapped, NUMERIC as numbers, column names in another case
    { columns: ["Region", "ORDERS", "revenue"], rows: [["North", 12, 1520.5], ["West", 9, 990], ["East", 9, "990.00"], ["South", 4, null]] },
  ],
  fail: [
    { value: { columns: ["region", "order_count", "revenue"], rows: FX_EXPECTED.rows }, failing: "columns" },
    { value: { columns: FX_EXPECTED.columns, rows: FX_EXPECTED.rows.slice(0, 3) }, failing: "row-count" },
    { value: { columns: FX_EXPECTED.columns, rows: [...FX_EXPECTED.rows.slice(0, 3), ["South", 4, "0.00"]] }, failing: "rows" },
    { value: { columns: FX_EXPECTED.columns, rows: [FX_EXPECTED.rows[1], FX_EXPECTED.rows[0], FX_EXPECTED.rows[2], FX_EXPECTED.rows[3]] }, failing: "order" },
  ],
};
