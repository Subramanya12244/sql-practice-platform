/**
 * Phase 6 validators (contract: lib/lab/contract.ts). Pure functions over a stage output that return a structured report.
 * Each validator exports fixtures with at least one failing case; assertFixtures() is the shared negative-test helper.
 */
import type { Cell, ValidationCheck, ValidationReport, Validator, ValidatorFixtures } from "./contract";

/** Rows plus column names, the shape most stages pass along. */
export interface RowSet {
  columns: string[];
  rows: Cell[][];
}

const SAMPLE = 5;
const report = (validator: string, checks: ValidationCheck[]): ValidationReport => ({ validator, ok: checks.every((c) => c.ok), checks });

export interface KeyRulesSpec {
  key: string;
  notNull: string[];
  positive: string[];
  minRows: number;
}

/** Unique non-null key, required columns not null, positive numeric columns, minimum row count. */
export function keyRules(id: string, spec: KeyRulesSpec): Validator<RowSet> {
  return {
    id,
    describe: `Unique ${spec.key}; ${spec.notNull.join(", ") || "no"} not null; ${spec.positive.join(", ") || "no"} > 0; at least ${spec.minRows} rows.`,
    check({ columns, rows }) {
      const col = (name: string) => {
        const i = columns.indexOf(name);
        if (i < 0) throw new Error(`Column "${name}" is missing`);
        return i;
      };
      const checks: ValidationCheck[] = [];
      checks.push({ id: "min-rows", ok: rows.length >= spec.minRows, label: "Row count", expected: `>= ${spec.minRows}`, actual: String(rows.length) });

      const k = col(spec.key);
      const seen = new Set<string>();
      const dupes: Cell[][] = [];
      for (const r of rows) {
        const v = r[k];
        const s = v === null ? "\u0000null" : String(v);
        if (v === null || seen.has(s)) dupes.push(r);
        seen.add(s);
      }
      checks.push({ id: "unique-key", ok: dupes.length === 0, label: `${spec.key} unique and not null`, expected: "0 duplicates", actual: `${dupes.length} duplicates`, samples: dupes.slice(0, SAMPLE) });

      for (const name of spec.notNull) {
        const i = col(name);
        const bad = rows.filter((r) => r[i] === null || r[i] === "");
        checks.push({ id: `not-null:${name}`, ok: bad.length === 0, label: `${name} not null`, expected: "0 nulls", actual: `${bad.length} nulls`, samples: bad.slice(0, SAMPLE) });
      }
      for (const name of spec.positive) {
        const i = col(name);
        const bad = rows.filter((r) => !(Number(r[i]) > 0));
        checks.push({ id: `positive:${name}`, ok: bad.length === 0, label: `${name} > 0`, expected: "0 violations", actual: `${bad.length} violations`, samples: bad.slice(0, SAMPLE) });
      }
      return report(id, checks);
    },
  };
}

/** Reconciliation: a loaded or analysed result must match an expected total exactly (text compare after fixed rounding). */
export function reconcile(id: string, label: string, expected: () => string, digits = 2): Validator<{ value: number | string }> {
  return {
    id,
    describe: `${label} equals the source total.`,
    check({ value }) {
      const want = expected();
      const got = Number(value).toFixed(digits);
      return report(id, [{ id: "total", ok: got === Number(want).toFixed(digits), label, expected: want, actual: got }]);
    },
  };
}

/** The validator used by the stage 0 spike for order lines. */
export const orderItemRules = keyRules("order-items.key-rules", { key: "item_id", notNull: ["order_id", "product_id"], positive: ["quantity"], minRows: 1 });

export const orderItemFixtures: ValidatorFixtures<RowSet> = {
  pass: [{ columns: ["item_id", "order_id", "product_id", "quantity"], rows: [[1, 1, 3, 2], [2, 1, 4, 1]] }],
  fail: [
    { value: { columns: ["item_id", "order_id", "product_id", "quantity"], rows: [[1, 1, 3, 2], [1, 2, 4, 1]] }, failing: "unique-key" },
    { value: { columns: ["item_id", "order_id", "product_id", "quantity"], rows: [[1, null, 3, 2]] }, failing: "not-null:order_id" },
    { value: { columns: ["item_id", "order_id", "product_id", "quantity"], rows: [[1, 1, 3, 0]] }, failing: "positive:quantity" },
    { value: { columns: ["item_id", "order_id", "product_id", "quantity"], rows: [] }, failing: "min-rows" },
  ],
};

/** Shared negative-test helper: every pass fixture passes, every fail fixture fails on the named check. Returns problems. */
export function assertFixtures<T>(v: Validator<T>, fx: ValidatorFixtures<T>): string[] {
  const problems: string[] = [];
  if (fx.fail.length === 0) problems.push(`${v.id}: no failing fixture (negative test required)`);
  fx.pass.forEach((p, i) => {
    const r = v.check(p);
    if (!r.ok) problems.push(`${v.id}: pass fixture ${i} failed (${r.checks.filter((c) => !c.ok).map((c) => c.id).join(", ")})`);
  });
  fx.fail.forEach((f, i) => {
    const r = v.check(f.value);
    if (r.ok) problems.push(`${v.id}: fail fixture ${i} passed`);
    else if (!r.checks.some((c) => c.id === f.failing && !c.ok)) problems.push(`${v.id}: fail fixture ${i} did not fail on ${f.failing}`);
  });
  return problems;
}
