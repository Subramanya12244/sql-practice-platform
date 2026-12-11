/**
 * de-data-quality: four checks (not_null, unique, range, accepted_values) run over a 7-row customers batch before it is
 * loaded. Each check flags its failing rows with a reason; the check's severity decides what happens: `error` blocks the load
 * (or quarantines the failing rows), `warn` only reports. Check names follow the common dbt / Great Expectations vocabulary.
 * Pure TS; every check step carries `verify` (SQL that finds the same failing rows) which src/test/klibWidgetsDe.test.ts runs
 * in PGlite.
 */
import type { Cell, Scenario, SimRow, WidgetStep } from "./core";

export interface Customer { row: number; id: number; email: string | null; age: number; country: string }

export const CUSTOMERS: Customer[] = [
  { row: 1, id: 1, email: "ana@example.com", age: 34, country: "IN" },
  { row: 2, id: 2, email: "ben@example.com", age: 29, country: "US" },
  { row: 3, id: 3, email: null, age: 41, country: "GB" },
  { row: 4, id: 4, email: "dia@example.com", age: 130, country: "US" },
  { row: 5, id: 4, email: "eli@example.com", age: 22, country: "IN" },
  { row: 6, id: 6, email: "fay@example.com", age: -3, country: "XX" },
  { row: 7, id: 7, email: "gus@example.com", age: 57, country: "de" },
];
export const ACCEPTED_COUNTRIES = ["IN", "US", "GB", "DE"];

const q = (v: string | null) => (v === null ? "NULL" : `'${v}'`);
export const DQ_SETUP = `CREATE TABLE customers_batch (row_no int PRIMARY KEY, id int, email text, age int, country text);
INSERT INTO customers_batch VALUES
${CUSTOMERS.map((c) => `  (${c.row}, ${c.id}, ${q(c.email)}, ${c.age}, ${q(c.country)})`).join(",\n")};`;

export type CheckId = "not_null" | "unique" | "range" | "accepted_values";
export type Severity = "error" | "warn";

export interface Check {
  id: CheckId;
  label: string;
  column: "id" | "email" | "age" | "country";
  rule: string;
  /** Row numbers that fail, with the reason. */
  run: (rows: Customer[]) => { row: number; reason: string }[];
  sql: string;
}

export const CHECKS: Check[] = [
  {
    id: "not_null", label: "not_null(email)", column: "email", rule: "email must be present",
    run: (rows) => rows.filter((r) => r.email === null).map((r) => ({ row: r.row, reason: "email is NULL" })),
    sql: "SELECT row_no FROM customers_batch WHERE email IS NULL ORDER BY row_no",
  },
  {
    id: "unique", label: "unique(id)", column: "id", rule: "id must not repeat",
    run: (rows) => rows.filter((r) => rows.filter((o) => o.id === r.id).length > 1).map((r) => ({ row: r.row, reason: `id ${r.id} appears ${rows.filter((o) => o.id === r.id).length} times` })),
    sql: "SELECT row_no FROM customers_batch WHERE id IN (SELECT id FROM customers_batch GROUP BY id HAVING count(*) > 1) ORDER BY row_no",
  },
  {
    id: "range", label: "range(age, 0, 120)", column: "age", rule: "age must be between 0 and 120",
    run: (rows) => rows.filter((r) => r.age < 0 || r.age > 120).map((r) => ({ row: r.row, reason: `age ${r.age} outside 0–120` })),
    sql: "SELECT row_no FROM customers_batch WHERE age NOT BETWEEN 0 AND 120 ORDER BY row_no",
  },
  {
    id: "accepted_values", label: "accepted_values(country)", column: "country", rule: `country must be one of ${ACCEPTED_COUNTRIES.join(", ")}`,
    run: (rows) => rows.filter((r) => !ACCEPTED_COUNTRIES.includes(r.country)).map((r) => ({ row: r.row, reason: `country '${r.country}' not accepted` })),
    sql: `SELECT row_no FROM customers_batch WHERE country NOT IN (${ACCEPTED_COUNTRIES.map((c) => `'${c}'`).join(", ")}) ORDER BY row_no`,
  },
];

export type Policy = "block" | "warn" | "quarantine";

export interface DqResult { check: CheckId; label: string; severity: Severity; failing: { row: number; reason: string }[] }
export interface DqStep extends WidgetStep {
  /** Index into CHECKS, -1 for the intro, CHECKS.length for the decision. */
  check: number;
  results: DqResult[];
  rows: SimRow[];
  decision?: { outcome: "blocked" | "loaded" | "partial"; loaded: number[]; quarantined: number[] };
  verify?: { setup: string; sql: string; rows: Cell[][] };
}
export interface DqScenario extends Scenario<DqStep> { policy: Policy; severities: Record<CheckId, Severity> }

const COLS = ["#", "id", "email", "age", "country"];
export const DQ_COLUMNS = COLS;
const cells = (c: Customer): Cell[] => [c.row, c.id, c.email, c.age, c.country];

function rowView(results: DqResult[], activeCheck?: CheckId, decision?: DqStep["decision"]): SimRow[] {
  return CUSTOMERS.map((c) => {
    const fails = results.flatMap((r) => r.failing.filter((f) => f.row === c.row).map((f) => ({ ...f, severity: r.severity, check: r.check })));
    const hasError = fails.some((f) => f.severity === "error");
    const active = !!activeCheck && fails.some((f) => f.check === activeCheck);
    const hot = active ? [COLS.indexOf(CHECKS.find((k) => k.id === activeCheck)!.column)] : undefined;
    let status = fails.length ? fails.map((f) => `${f.severity}: ${f.reason}`).join("; ") : "passes so far";
    if (decision) status = decision.quarantined.includes(c.row) ? `quarantined (${status})` : decision.loaded.includes(c.row) ? (fails.length ? `loaded with warning (${status})` : "loaded") : `not loaded${fails.length ? ` (${status})` : ""}`;
    return { cells: cells(c), tone: hasError ? "bad" : fails.length ? "warn" : decision ? "ok" : undefined, status, active, hot };
  });
}

function build(id: string, label: string, blurb: string, policy: Policy, severities: Record<CheckId, Severity>): DqScenario {
  const steps: DqStep[] = [{
    check: -1, results: [], rows: rowView([]),
    title: `A batch of ${CUSTOMERS.length} customers arrives`,
    text: `Before loading, four checks run: ${CHECKS.map((k) => `${k.label} (${severities[k.id]})`).join(", ")}. A check fails when at least one row breaks its rule. Severity error means ${policy === "quarantine" ? "the failing rows are quarantined" : "the load is blocked"}; warn means the failure is only reported.`,
  }];
  const results: DqResult[] = [];
  CHECKS.forEach((k, i) => {
    const failing = k.run(CUSTOMERS);
    results.push({ check: k.id, label: k.label, severity: severities[k.id], failing });
    steps.push({
      check: i, results: results.map((r) => ({ ...r })), rows: rowView(results, k.id),
      title: `${k.label}: ${failing.length ? `fails on ${failing.length} row${failing.length === 1 ? "" : "s"}` : "passes"} (${severities[k.id]})`,
      text: `Rule: ${k.rule}. ${failing.length ? `Failing: ${failing.map((f) => `row ${f.row} (${f.reason})`).join(", ")}.` : "Every row passes."}${k.id === "unique" ? " Both rows with id 4 are flagged: the check cannot know which one is right." : ""}${k.id === "accepted_values" ? " 'de' fails because the comparison is case-sensitive; a transform that upper-cases country codes would fix it before the check." : ""} The SQL equivalent is: ${k.sql}.`,
      verify: { setup: DQ_SETUP, sql: k.sql, rows: failing.map((f) => [f.row]) },
    });
  });
  const errorRows = [...new Set(results.filter((r) => r.severity === "error").flatMap((r) => r.failing.map((f) => f.row)))].sort((a, b) => a - b);
  const errorChecks = results.filter((r) => r.severity === "error" && r.failing.length);
  const warnChecks = results.filter((r) => r.severity === "warn" && r.failing.length);
  let decision: NonNullable<DqStep["decision"]>;
  let title: string, text: string;
  if (policy === "block" && errorChecks.length) {
    decision = { outcome: "blocked", loaded: [], quarantined: [] };
    title = `Load blocked: ${errorChecks.length} error check${errorChecks.length === 1 ? "" : "s"} failed`;
    text = `${errorChecks.map((r) => r.label).join(", ")} failed with severity error, so the whole batch is rejected and the target keeps its previous data. ${warnChecks.map((r) => r.label).join(", ") || "No check"} failed as a warning and is only reported. The pipeline alerts its owner instead of loading bad data.`;
  } else if (policy === "quarantine") {
    const loaded = CUSTOMERS.map((c) => c.row).filter((r) => !errorRows.includes(r));
    decision = { outcome: "partial", loaded, quarantined: errorRows };
    title = `${loaded.length} rows loaded, ${errorRows.length} quarantined`;
    text = `Rows that fail an error check (${errorRows.map((r) => `#${r}`).join(", ")}) go to a quarantine table with their reasons; the other ${loaded.length} rows load. Row 7 loads with its country warning attached. This keeps good data flowing, but downstream totals now miss the quarantined customers until they are fixed.`;
  } else {
    decision = { outcome: "loaded", loaded: CUSTOMERS.map((c) => c.row), quarantined: [] };
    title = `All ${CUSTOMERS.length} rows loaded with ${warnChecks.length} warnings`;
    text = `Every check is a warning, so nothing stops the load: a NULL email, a duplicate id and impossible ages all reach the target and the warnings are only logged. Warn suits new or noisy checks; rules the business depends on (unique keys, required fields) should be errors.`;
  }
  steps.push({ check: CHECKS.length, results: results.map((r) => ({ ...r })), rows: rowView(results, undefined, decision), decision, title, text });
  return { id, label, blurb, policy, severities, steps };
}

const STRICT: Record<CheckId, Severity> = { not_null: "error", unique: "error", range: "error", accepted_values: "warn" };
const LAX: Record<CheckId, Severity> = { not_null: "warn", unique: "warn", range: "warn", accepted_values: "warn" };

export const DQ_SCENARIOS: DqScenario[] = [
  build("block", "Errors block the load", "not_null, unique and range are errors; accepted_values is a warning.", "block", STRICT),
  build("quarantine", "Quarantine failing rows", "Same severities, but rows failing an error check are set aside instead of blocking everything.", "quarantine", STRICT),
  build("warn", "Warn only", "Every check is a warning: problems are reported and the load goes ahead.", "warn", LAX),
];
