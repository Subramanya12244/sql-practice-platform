/**
 * Seeded messy samples. A scenario's clean base rows come from its lab dataset table (canonical text); the generator then
 * injects a fixed number of faults of each kind into distinct rows, so every fault is detectable on its own and Validate's
 * counts can be asserted exactly against `faults`. Same scenario + same dataset snapshot + same seed = same rows.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../contract";
import { canonCell, loadDataset } from "../datasets/loader";
import type { FaultKind, InjectedFault, LoadedScenario, PipelineScenario, PipelineSource } from "./types";
import { scenarioById } from "./scenarios";
import { sourceBytes } from "./csv";

/** Seed per scenario (documented in PHASE6_RUNTIME_NOTES.md). */
export const SCENARIO_SEEDS: Record<string, number> = { orders: 20261205, shipments: 20261206, transactions: 20261207 };

/** Faults injected per sample, by kind (kinds without an eligible column are skipped). */
export const FAULT_PLAN: Readonly<Record<FaultKind, number>> = { null: 6, duplicate: 5, type: 5, "bad-date": 4, ref: 5, "decimal-comma": 8, whitespace: 8 };

const REJECTS: Record<FaultKind, boolean> = { null: true, duplicate: true, type: true, "bad-date": true, ref: true, "decimal-comma": false, whitespace: false };
const BAD_DATES = ["2025-02-30", "2025-13-07", "31/01/2025", "2025-04-31"];
const BAD_VALUES = { int: ["n/a", "12kg", "TBC"], money: ["n/a", "TBC", "12.5.0"] } as const;

/** mulberry32: small seeded PRNG, stable across engines. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rnd: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const tableOf = (doc: DatasetDoc, name: string): DatasetTable => {
  const t = doc.tables.find((x) => x.name === name);
  if (!t) throw new Error(`Dataset "${doc.id}" has no table "${name}"`);
  return t;
};

/**
 * Derived source columns that are not in the dataset table. orders.order_total = SUM(quantity * unit_price) of the order's
 * lines, in exact cents. Orders without lines are left out of the export (their total would be 0).
 */
function derived(sc: PipelineScenario, doc: DatasetDoc): Record<string, Map<string, string>> {
  if (sc.id !== "orders") return {};
  const items = tableOf(doc, "order_items");
  const ix = (n: string) => items.columns.findIndex((c) => c.name === n);
  const [o, q, p] = [ix("order_id"), ix("quantity"), ix("unit_price")];
  const sum = new Map<string, number>();
  for (const r of items.rows) {
    const key = String(r[o]);
    sum.set(key, (sum.get(key) ?? 0) + Number(r[q]) * Math.round(Number(r[p]) * 100));
  }
  return { order_total: new Map([...sum].map(([k, c]) => [k, (c / 100).toFixed(2)])) };
}

/** Clean base rows of a scenario, as canonical text (null = NULL), in dataset (primary key) order. */
export function cleanRows(sc: PipelineScenario, doc: DatasetDoc): (string | null)[][] {
  const t = tableOf(doc, sc.table);
  const extra = derived(sc, doc);
  const keyIx = t.columns.findIndex((c) => c.name === sc.source.key);
  const out: (string | null)[][] = [];
  for (const r of t.rows) {
    const key = String(r[keyIx]);
    const row = sc.source.columns.map((c) => {
      const j = t.columns.findIndex((x) => x.name === c.name);
      if (j >= 0) return r[j] === null ? null : canonCell(r[j], c.type);
      return extra[c.name]?.get(key) ?? null;
    });
    if (sc.source.columns.some((c, i) => !t.columns.some((x) => x.name === c.name) && row[i] === null)) continue;
    out.push(row);
  }
  return out;
}

export interface MessySample {
  source: PipelineSource;
  /** The clean base rows the faults were injected into (canonical text). */
  clean: (string | null)[][];
}

/** Build the messy sample: faults in distinct rows, duplicates (copies of clean rows) appended at the end. */
export function messySample(sc: PipelineScenario, doc: DatasetDoc, seed = SCENARIO_SEEDS[sc.id] ?? 1): MessySample {
  const clean = cleanRows(sc, doc);
  const rnd = prng(seed);
  const cols = sc.source.columns;
  const keyIx = cols.findIndex((c) => c.name === sc.source.key);
  const refKeys = refKeySets(sc, doc);
  const eligible: Record<Exclude<FaultKind, "duplicate">, number[]> = {
    null: cols.flatMap((c, i) => (c.required && i !== keyIx ? [i] : [])),
    type: cols.flatMap((c, i) => ((c.type === "int" || c.type === "money") && i !== keyIx ? [i] : [])),
    "bad-date": cols.flatMap((c, i) => (c.type === "date" ? [i] : [])),
    ref: cols.flatMap((c, i) => (c.ref ? [i] : [])),
    "decimal-comma": cols.flatMap((c, i) => (c.type === "money" ? [i] : [])),
    whitespace: cols.map((_c, i) => i),
  };
  const order = shuffle(clean.map((_r, i) => i), rnd);
  const rows = clean.map((r) => [...r]);
  const faults: InjectedFault[] = [];
  let next = 0;
  const kinds: Exclude<FaultKind, "duplicate">[] = ["null", "type", "bad-date", "ref", "decimal-comma", "whitespace"];
  for (const kind of kinds) {
    const choices = eligible[kind];
    if (!choices.length) continue;
    for (let n = 0; n < FAULT_PLAN[kind]; n++) {
      const row = order[next++];
      // Whitespace needs a present value; walk the columns from a random start until one has one.
      let ci = choices[Math.floor(rnd() * choices.length)];
      if (kind === "whitespace") {
        const start = choices.indexOf(ci);
        for (let k = 0; k < choices.length && rows[row][choices[(start + k) % choices.length]] === null; k++) ci = choices[(start + k + 1) % choices.length];
      }
      const c = cols[ci];
      const v = rows[row][ci];
      switch (kind) {
        case "null":
          rows[row][ci] = n % 2 ? "" : null;
          break;
        case "type": {
          const bad = BAD_VALUES[c.type as "int" | "money"];
          rows[row][ci] = bad[n % bad.length];
          break;
        }
        case "bad-date":
          rows[row][ci] = BAD_DATES[n % BAD_DATES.length];
          break;
        case "ref": {
          const keys = refKeys[`${c.ref!.table}.${c.ref!.column}`];
          const max = Math.max(...[...keys].map(Number));
          rows[row][ci] = String(max + 1000 + n);
          break;
        }
        case "decimal-comma":
          rows[row][ci] = String(v).replace(".", ",");
          break;
        case "whitespace":
          rows[row][ci] = n % 2 ? `${v}  ` : ` ${v} `;
          break;
      }
      faults.push({ row, kind, column: c.name, rejects: REJECTS[kind] });
    }
  }
  for (let n = 0; n < FAULT_PLAN.duplicate; n++) {
    const original = order[next++];
    faults.push({ row: rows.length, kind: "duplicate", column: sc.source.key, rejects: true });
    rows.push([...clean[original]]);
  }
  faults.sort((a, b) => a.row - b.row);
  const columns = cols.map((c) => c.name);
  const name = `${sc.source.name}.csv`;
  return { source: { kind: "sample", scenario: sc.id, name, columns, rows, bytes: sourceBytes(columns, rows), faults, seed }, clean };
}

function refKeySets(sc: PipelineScenario, doc: DatasetDoc): Record<string, Set<string>> {
  const out: Record<string, Set<string>> = {};
  for (const c of sc.source.columns) {
    if (!c.ref) continue;
    const t = tableOf(doc, c.ref.table);
    const j = t.columns.findIndex((x) => x.name === c.ref!.column);
    out[`${c.ref.table}.${c.ref.column}`] = new Set(t.rows.map((r) => canonCell(r[j], "int")));
  }
  return out;
}

/** Everything a run needs from the dataset, computed once per scenario. */
export function loadedFromDoc(sc: PipelineScenario, doc: DatasetDoc, seed?: number): LoadedScenario {
  const refRows: LoadedScenario["refRows"] = {};
  for (const name of sc.refTables) {
    const t = tableOf(doc, name);
    refRows[name] = { columns: t.columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable, ...(c.pk ? { pk: true } : {}) })), rows: t.rows as Cell[][] };
  }
  return { scenario: sc, sample: messySample(sc, doc, seed).source, refKeys: refKeySets(sc, doc), refRows };
}

/** Load the scenario's dataset (lazy chunk) and build its seeded messy sample. */
export async function loadScenario(id: string): Promise<LoadedScenario> {
  const sc = scenarioById(id);
  return loadedFromDoc(sc, await loadDataset(sc.dataset));
}
