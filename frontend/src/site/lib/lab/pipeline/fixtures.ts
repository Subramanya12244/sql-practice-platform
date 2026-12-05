/**
 * ValidatorFixtures for every pipeline gate (contract rule 6): pass fixtures pass, each fail fixture fails on its named check.
 * Built on a tiny in-memory scenario so they need no dataset. Checked by assertFixtures in siteLabPipeline.test.ts.
 */
import type { Validator, ValidatorFixtures } from "../contract";
import type { AnalyseOutput, ExtractOutput, LoadOutput, LoadedScenario, PipelineScenario, PipelineSource, TransformOutput, ValidateOutput } from "./types";
import { analyseGate, extractGate, loadGate, transformGate, validateGate } from "./gates";
import { targetOf } from "./scenarios";
import { validateSource } from "./validate";

const COLS: PipelineScenario["source"]["columns"] = [
  { name: "id", type: "int", required: true },
  { name: "parent_id", type: "int", required: true, ref: { table: "parents", column: "id" } },
  { name: "day", type: "date", required: true },
  { name: "amount", type: "money", required: true },
];

export const FIXTURE_SCENARIO: PipelineScenario = {
  id: "fixture",
  title: "Fixture",
  dataset: "none",
  table: "items",
  brief: "",
  source: { name: "items_raw", columns: COLS, key: "id", positive: ["amount"] },
  target: { table: "items", columns: targetOf(COLS, "id"), key: "id", total: "amount" },
  refTables: [],
  maxRejectRate: 0.1,
  starter: { sql: "", python: "" },
  reference: { sql: "", python: "" },
  analyse: { prompt: "", starter: "", reference: "", compare: { ordered: false } },
  notes: [],
};

export const FIXTURE_LOADED: LoadedScenario = {
  scenario: FIXTURE_SCENARIO,
  sample: { kind: "sample", scenario: "fixture", name: "items_raw.csv", columns: [], rows: [], bytes: 0 },
  refKeys: { "parents.id": new Set(["1", "2"]) },
  refRows: {},
};

const source = (columns: string[], rows: (string | null)[][]): PipelineSource => ({ kind: "upload", scenario: "fixture", name: "f.csv", columns, rows, bytes: 0 });
const names = COLS.map((c) => c.name);
const good = (n: number): (string | null)[][] => Array.from({ length: n }, (_x, i) => [String(i + 1), String((i % 2) + 1), "2025-01-0" + ((i % 9) + 1), "12,50"]);
const ex = (columns: string[], rows: (string | null)[][]): ExtractOutput => ({ columns, rows, source: source(columns, rows) });

const extract: ValidatorFixtures<ExtractOutput> = {
  pass: [ex(names, good(3))],
  fail: [
    { value: ex(["id", "id"], [["1", "2"]]), failing: "header" },
    { value: ex(names, []), failing: "min-rows" },
    { value: ex(names, [["1", "1"]]), failing: "width" },
  ],
};

const okValidated = validateSource(FIXTURE_LOADED, source(names, good(20)));
const validate: ValidatorFixtures<ValidateOutput> = {
  pass: [okValidated, validateSource(FIXTURE_LOADED, source(names, [...good(19), ["99", "7", "2025-01-01", "1.00"]]))],
  fail: [
    { value: validateSource(FIXTURE_LOADED, source(["id", "parent_id", "day"], good(5).map((r) => r.slice(0, 3)))), failing: "columns" },
    { value: validateSource(FIXTURE_LOADED, source(names, [...good(4), ["5", null, "2025-02-30", "n/a"]])), failing: "reject-rate" },
    { value: { ...okValidated, accepted: { ...okValidated.accepted, rows: [...okValidated.accepted.rows, okValidated.accepted.rows[0]] } }, failing: "accepted:unique-key" },
  ],
};

const tr = (columns: string[], rows: TransformOutput["rows"], inputRows = 20): TransformOutput => ({ lang: "sql", columns, rows, inputRows, validated: okValidated });
// The 20 accepted rows of okValidated, repaired and typed as SQL returns them ("12,50" becomes 12.50).
const repaired = (): TransformOutput["rows"] => okValidated.accepted.rows.map((r) => [Number(r[0]), Number(r[1]), String(r[2]), "12.50"]);
const transform: ValidatorFixtures<TransformOutput> = {
  pass: [
    tr(names, repaired()),
    // Names compared case-insensitively, rows in any order, money as a pandas float.
    tr(["ID", "Parent_Id", "DAY", "amount"], repaired().reverse().map((r) => [r[0], r[1], r[2], 12.5])),
  ],
  fail: [
    { value: tr(["id", "parent", "day", "amount"], repaired()), failing: "columns" },
    // The untouched starter: every value still raw text, decimal commas included.
    { value: tr(names, okValidated.accepted.rows.map((r) => [...r])), failing: "rows" },
    // LIMIT 1, and no rows at all.
    { value: tr(names, repaired().slice(0, 1)), failing: "row-count" },
    { value: tr(names, []), failing: "row-count" },
    // A changed value, and an invented row.
    { value: tr(names, repaired().map((r, i) => (i === 3 ? [r[0], r[1], r[2], "1250.00"] : r))), failing: "rows" },
    { value: tr(names, [...repaired(), [21, 1, "2025-01-01", "12.50"]]), failing: "row-count" },
  ],
};

const ld = (offered: number, loaded: number, counts: Partial<Record<"types" | "not-null" | "pk" | "fk", number>> = {}): LoadOutput => ({
  schema: "run_fixture",
  table: "items",
  offered,
  loaded,
  constraints: (["types", "not-null", "pk", "fk"] as const).map((id) => ({ id, count: counts[id] ?? 0, samples: [] })),
  batches: 1,
  ms: 1,
  transform: tr(names, [[1, 1, "2025-01-01", "12.50"]]),
});
const load: ValidatorFixtures<LoadOutput> = {
  pass: [ld(3, 3)],
  fail: [
    { value: ld(3, 2, { types: 1 }), failing: "constraint:types" },
    { value: ld(3, 2, { "not-null": 1 }), failing: "constraint:not-null" },
    { value: ld(3, 2, { pk: 1 }), failing: "constraint:pk" },
    { value: ld(3, 2, { fk: 1 }), failing: "constraint:fk" },
    { value: ld(3, 2), failing: "rows-loaded" },
  ],
};

const expected = { columns: ["parent_id", "total"], rows: [[1, "25.00"], [2, "12.50"]] };
const an = (learner: AnalyseOutput["learner"], rec: Partial<AnalyseOutput["reconciliation"]> = {}): AnalyseOutput => ({
  learner,
  expected,
  reconciliation: { loadedRows: 3, expectedRows: 3, loadedTotal: "37.50", expectedTotal: "37.50", totalColumn: "amount", ...rec },
});
const analyse: ValidatorFixtures<AnalyseOutput> = {
  pass: [an(expected), an({ columns: ["parent_id", "total"], rows: [[2, "12.5"], [1, 25]] })],
  fail: [
    { value: an({ columns: ["parent_id", "sum"], rows: expected.rows }), failing: "columns" },
    { value: an({ columns: expected.columns, rows: [[1, "25.00"], [2, "12.51"]] }), failing: "rows" },
    { value: an(expected, { loadedRows: 2 }), failing: "reconcile-rows" },
    { value: an(expected, { loadedTotal: "3750.00" }), failing: "reconcile-total" },
  ],
};

/** Every gate with its fixtures, for assertFixtures. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PIPELINE_FIXTURES: { validator: Validator<any>; fixtures: ValidatorFixtures<any> }[] = [
  { validator: extractGate(FIXTURE_SCENARIO), fixtures: extract },
  { validator: validateGate(FIXTURE_LOADED), fixtures: validate },
  { validator: transformGate(FIXTURE_LOADED), fixtures: transform },
  { validator: loadGate(FIXTURE_SCENARIO), fixtures: load },
  { validator: analyseGate(FIXTURE_SCENARIO), fixtures: analyse },
];
