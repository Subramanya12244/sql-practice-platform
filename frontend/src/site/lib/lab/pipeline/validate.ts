/**
 * The Validate stage's row rules (pure). Every raw row is checked against the scenario's source columns:
 *   required:<col>       NULL or blank in a required column ............. rejected
 *   type:<col>           not readable as int / money ("n/a", "12kg") ...... rejected
 *   date:<col>           not a real YYYY-MM-DD date ("2025-02-30") ........ rejected
 *   ref:<col>            key not present in the referenced dataset table .. rejected
 *   positive:<col>       not > 0 where the scenario requires it ............ rejected
 *   unique:<key>         key already seen in an earlier row (first kept) .. rejected
 *   whitespace:<col>     spaces around a value ............................. repairable (row goes on to the Transform)
 *   decimal-comma:<col>  "12,50" in a money column ......................... repairable
 * A row is rejected once even when it breaks several rules; each rule counts every row that breaks it.
 */
import type { Cell, ValidationCheck } from "../contract";
import type { LoadedScenario, PipelineSource, RuleFinding, ValidateOutput } from "./types";
import { readRaw } from "./values";

const SAMPLE = 5;

const LABEL: Record<RuleFinding["rule"], (c: string) => string> = {
  required: (c) => `${c} present (required)`,
  unique: (c) => `${c} unique`,
  type: (c) => `${c} readable as its type`,
  date: (c) => `${c} is a real date (YYYY-MM-DD)`,
  ref: (c) => `${c} points to an existing row`,
  positive: (c) => `${c} > 0`,
  whitespace: (c) => `${c} without surrounding spaces (repairable)`,
  "decimal-comma": (c) => `${c} uses a decimal point (repairable)`,
};

/** Repaired canonical text of a raw row (null when a value cannot be repaired); used for the documented clean rows. */
export function repairRow(loaded: LoadedScenario, raw: (string | null)[]): (string | null)[] {
  return loaded.scenario.source.columns.map((c, i) => {
    const v = readRaw(raw[i], c.type);
    return v.kind === "ok" ? v.value : null;
  });
}

export function validateSource(loaded: LoadedScenario, source: PipelineSource): ValidateOutput {
  const sc = loaded.scenario;
  const cols = sc.source.columns;
  const names = cols.map((c) => c.name);
  const idx = names.map((n) => source.columns.indexOf(n));
  const rules = new Map<string, RuleFinding>();
  const add = (rule: RuleFinding["rule"], column: string, rejects: boolean) => {
    const id = `${rule}:${column}`;
    if (!rules.has(id)) rules.set(id, { id, rule, column, label: LABEL[rule](column), count: 0, rejects, samples: [] });
    return rules.get(id)!;
  };
  // Declare every rule up front so the report lists the rules that found nothing too.
  for (const c of cols) {
    if (c.required) add("required", c.name, true);
    if (c.type === "int" || c.type === "money") add("type", c.name, true);
    if (c.type === "date") add("date", c.name, true);
    if (c.ref) add("ref", c.name, true);
    if (sc.source.positive.includes(c.name)) add("positive", c.name, true);
  }
  add("unique", sc.source.key, true);
  for (const c of cols) add("whitespace", c.name, false);
  for (const c of cols) if (c.type === "money") add("decimal-comma", c.name, false);

  const keyAt = names.indexOf(sc.source.key);
  const seen = new Set<string>();
  const accepted: Cell[][] = [];
  const rejected: ValidateOutput["rejected"] = [];
  source.rows.forEach((row, r) => {
    const values: (string | null)[] = idx.map((i) => (i < 0 ? null : (row[i] ?? null)));
    const hits: RuleFinding[] = [];
    let keyText: string | null = null;
    cols.forEach((c, i) => {
      const v = readRaw(values[i], c.type);
      if (v.kind === "null") {
        if (c.required) hits.push(rules.get(`required:${c.name}`)!);
        return;
      }
      if (v.whitespace) hits.push(rules.get(`whitespace:${c.name}`)!);
      if (v.kind !== "ok") return void hits.push(rules.get(v.kind === "type" ? `type:${c.name}` : `date:${c.name}`)!);
      if (v.decimalComma) hits.push(rules.get(`decimal-comma:${c.name}`)!);
      if (c.ref && !loaded.refKeys[`${c.ref.table}.${c.ref.column}`]?.has(v.value)) hits.push(rules.get(`ref:${c.name}`)!);
      if (sc.source.positive.includes(c.name) && !(Number(v.value) > 0)) hits.push(rules.get(`positive:${c.name}`)!);
      if (i === keyAt) keyText = v.value;
    });
    if (keyText !== null) {
      if (seen.has(keyText)) hits.push(rules.get(`unique:${sc.source.key}`)!);
      seen.add(keyText);
    }
    for (const h of hits) {
      h.count++;
      if (h.samples.length < SAMPLE) h.samples.push(values);
    }
    const reject = hits.find((h) => h.rejects);
    if (reject) rejected.push({ row: r, reason: reject.label, values });
    else accepted.push(values);
  });

  const list = [...rules.values()];
  const checks: ValidationCheck[] = list.map((f) => ({
    id: f.id,
    ok: f.count === 0,
    label: f.label,
    expected: "0 rows",
    actual: `${f.count} row${f.count === 1 ? "" : "s"}${f.count ? (f.rejects ? " rejected" : " to repair") : ""}`,
    ...(f.samples.length ? { samples: f.samples } : {}),
  }));
  return {
    source,
    columns: names,
    accepted: { columns: names, rows: accepted },
    rejected,
    findings: { validator: `pipe:${sc.id}.findings`, ok: checks.every((c) => c.ok), checks },
    rules: list,
  };
}
