/**
 * Stage gates: the Validator of each pipeline stage (contract rule 6: results only, never code text). Built on the shared
 * validators (keyRules, reconcile in lib/lab/validators.ts; sqlResultCheck in lib/lab/checks/sql.ts).
 *   extract    header present, no repeated names, every row as wide as the header, at least one row
 *   validate   source has every scenario column; reject rate <= scenario.maxRejectRate; accepted rows (repaired) pass keyRules
 *   transform  output columns are exactly the target columns in order; 1..input rows
 *   load       0 type / NOT NULL / PK / FK violations; every offered row loaded
 *   analyse    learner result equals the reference result on the documented clean rows; loaded rows and total reconcile
 */
import type { ValidationCheck, ValidationReport, Validator } from "../contract";
import { keyRules, reconcile } from "../validators";
import { sqlResultCheck } from "../checks/sql";
import type { AnalyseOutput, ExtractOutput, LoadOutput, LoadedScenario, PipelineScenario, TransformOutput, ValidateOutput } from "./types";
import { repairRow } from "./validate";

const report = (validator: string, checks: ValidationCheck[]): ValidationReport => ({ validator, ok: checks.every((c) => c.ok), checks });
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function extractGate(sc: Pick<PipelineScenario, "id">): Validator<ExtractOutput> {
  const id = `pipe:${sc.id}.extract`;
  return {
    id,
    describe: "A header with distinct column names, at least one row, every row as wide as the header.",
    check({ columns, rows }) {
      const ragged = rows.filter((r) => r.length !== columns.length);
      const dupes = columns.filter((c, i) => columns.indexOf(c) !== i);
      return report(id, [
        { id: "header", ok: columns.length > 0 && dupes.length === 0, label: "Header", expected: "distinct column names", actual: columns.length ? (dupes.length ? `repeated: ${dupes.join(", ")}` : columns.join(", ")) : "no columns" },
        { id: "min-rows", ok: rows.length > 0, label: "Rows read", expected: ">= 1", actual: String(rows.length) },
        { id: "width", ok: ragged.length === 0, label: "Row width", expected: `${columns.length} cells per row`, actual: `${ragged.length} rows of another width`, ...(ragged.length ? { samples: ragged.slice(0, 5) } : {}) },
      ]);
    },
  };
}

export function validateGate(loaded: LoadedScenario): Validator<ValidateOutput> {
  const sc = loaded.scenario;
  const id = `pipe:${sc.id}.validate`;
  const accepted = keyRules(`${id}.accepted`, { key: sc.source.key, notNull: sc.source.columns.filter((c) => c.required).map((c) => c.name), positive: sc.source.positive, minRows: 1 });
  return {
    id,
    describe: `Every source column present; at most ${pct(sc.maxRejectRate)} of rows rejected; accepted rows have a unique ${sc.source.key} and their required values.`,
    check(out) {
      const missing = sc.source.columns.map((c) => c.name).filter((n) => !out.source.columns.includes(n));
      const total = out.source.rows.length;
      const rate = total ? out.rejected.length / total : 1;
      const checks: ValidationCheck[] = [
        { id: "columns", ok: missing.length === 0, label: "Source columns", expected: sc.source.columns.map((c) => c.name).join(", "), actual: missing.length ? `missing: ${missing.join(", ")}` : "all present" },
        {
          id: "reject-rate",
          ok: total > 0 && rate <= sc.maxRejectRate,
          label: "Rejected rows",
          expected: `<= ${pct(sc.maxRejectRate)} of ${total}`,
          actual: `${out.rejected.length} (${pct(rate)})`,
          ...(out.rejected.length ? { samples: out.rejected.slice(0, 5).map((r) => r.values) } : {}),
        },
      ];
      const repaired = { columns: out.columns, rows: out.accepted.rows.map((r) => repairRow(loaded, r as (string | null)[])) };
      for (const c of accepted.check(repaired).checks) checks.push({ ...c, id: `accepted:${c.id}`, label: `Accepted rows: ${c.label}` });
      return report(id, checks);
    },
  };
}

export function transformGate(sc: PipelineScenario): Validator<TransformOutput> {
  const id = `pipe:${sc.id}.transform`;
  const want = sc.target.columns.map((c) => c.name);
  return {
    id,
    describe: `Columns ${want.join(", ")} in that order; at least one row and no more rows than the transform was given.`,
    check(out) {
      const same = out.columns.length === want.length && out.columns.every((c, i) => c.toLowerCase() === want[i]);
      return report(id, [
        { id: "columns", ok: same, label: "Output columns", expected: want.join(", "), actual: out.columns.join(", ") || "(none)" },
        { id: "min-rows", ok: out.rows.length > 0, label: "Rows returned", expected: ">= 1", actual: String(out.rows.length) },
        { id: "max-rows", ok: out.rows.length <= out.inputRows, label: "No invented rows", expected: `<= ${out.inputRows}`, actual: String(out.rows.length) },
      ]);
    },
  };
}

const CONSTRAINT_LABEL = { types: "Values of the column type", "not-null": "NOT NULL", pk: "PRIMARY KEY (unique, present)", fk: "FOREIGN KEY (referenced row exists)" } as const;

export function loadGate(sc: PipelineScenario): Validator<LoadOutput> {
  const id = `pipe:${sc.id}.load`;
  return {
    id,
    describe: `Rows typed and loaded into ${sc.target.table} with 0 type, NOT NULL, PRIMARY KEY and FOREIGN KEY violations.`,
    check(out) {
      const checks: ValidationCheck[] = out.constraints.map((c) => ({
        id: `constraint:${c.id}`,
        ok: c.count === 0,
        label: CONSTRAINT_LABEL[c.id],
        expected: "0 violations",
        actual: `${c.count} violation${c.count === 1 ? "" : "s"}`,
        ...(c.samples.length ? { samples: c.samples } : {}),
      }));
      const rows = reconcile(`${id}.rows`, "Rows loaded", () => String(out.offered), 0).check({ value: out.loaded }).checks[0];
      checks.push({ ...rows, id: "rows-loaded" });
      return report(id, checks);
    },
  };
}

export function analyseGate(sc: PipelineScenario): Validator<AnalyseOutput> {
  const id = `pipe:${sc.id}.analyse`;
  return {
    id,
    describe: "Result equals the reference result on the documented clean rows; loaded rows and total reconcile with the source after rejects.",
    check(out) {
      const checks = [...sqlResultCheck(id, sc.analyse.compare, out.expected).check(out.learner).checks];
      const r = out.reconciliation;
      const rows = reconcile(`${id}.rows`, "Loaded rows vs source after rejects", () => String(r.expectedRows), 0).check({ value: r.loadedRows }).checks[0];
      const total = reconcile(`${id}.total`, `Loaded ${r.totalColumn} total vs source after rejects`, () => r.expectedTotal).check({ value: r.loadedTotal }).checks[0];
      checks.push({ ...rows, id: "reconcile-rows" }, { ...total, id: "reconcile-total" });
      return report(id, checks);
    },
  };
}
