/**
 * de-etl-stages: raw CSV-like order rows move through EXTRACT → VALIDATE → TRANSFORM → LOAD into an `orders` target table.
 * Bad rows are quarantined with the reason (or, in fail-fast mode, stop the run); duplicates are reduced to the newest row per
 * key; the load is an upsert, so re-running the same batch changes nothing (idempotency).
 * Pure TS, fixed fixture, no I/O. A conceptual simulation: no real file, queue or database is involved.
 */
import type { Cell, Scenario, SimRow, SimTable, WidgetStep } from "./core";

/** A row exactly as it arrives from the source file: every field is text. */
export interface RawRow { line: number; order_id: string; email: string; amount: string; order_date: string }
/** A row after transform: typed and cleaned. */
export interface CleanRow { order_id: number; email: string; amount_cents: number; order_date: string }

export const RAW_ROWS: RawRow[] = [
  { line: 1, order_id: "101", email: " Ana@Example.com ", amount: "120.50", order_date: "2026-03-01" },
  { line: 2, order_id: "102", email: "ben@example.com", amount: "75", order_date: "2026-03-01" },
  { line: 3, order_id: "103", email: "", amount: "60.00", order_date: "2026-03-02" },
  { line: 4, order_id: "104", email: "chen@example.com", amount: "abc", order_date: "2026-03-02" },
  { line: 5, order_id: "105", email: "dia@example.com", amount: "-20", order_date: "2026-03-03" },
  { line: 6, order_id: "102", email: "BEN@example.com", amount: "80", order_date: "2026-03-04" },
  { line: 7, order_id: "106", email: "eli@example.com", amount: "45.5", order_date: "2026-03-04" },
];

/** What the target table holds before this run (loaded yesterday). */
export const TARGET_BEFORE: CleanRow[] = [{ order_id: 101, email: "ana@example.com", amount_cents: 11000, order_date: "2026-03-01" }];

export const STAGES = ["Extract", "Validate", "Transform", "Load"] as const;

/** The validation rules, in the order they are tested. Returns the first broken rule, or null. */
export function validateRaw(r: RawRow): string | null {
  if (!/^\d+$/.test(r.order_id.trim())) return "order_id is not an integer";
  const email = r.email.trim();
  if (email === "") return "email is missing";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "email is not an address";
  if (!/^-?\d+(\.\d+)?$/.test(r.amount.trim())) return "amount is not a number";
  if (Number(r.amount) < 0) return "amount is negative";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.order_date)) return "order_date is not YYYY-MM-DD";
  return null;
}

/** Cast and clean one valid raw row: integer id, trimmed lower-case email, amount in integer cents. */
export const transformRaw = (r: RawRow): CleanRow => ({ order_id: Number(r.order_id.trim()), email: r.email.trim().toLowerCase(), amount_cents: Math.round(Number(r.amount.trim()) * 100), order_date: r.order_date });

/** Keep the newest row per order_id (latest order_date; a later line wins a tie). Returns kept rows and the superseded ones. */
export function dedupeLatest(rows: { raw: RawRow; clean: CleanRow }[]) {
  const latest = new Map<number, { raw: RawRow; clean: CleanRow }>();
  for (const r of rows) { const p = latest.get(r.clean.order_id); if (!p || r.clean.order_date >= p.clean.order_date) latest.set(r.clean.order_id, r); }
  const kept = rows.filter((r) => latest.get(r.clean.order_id) === r);
  const superseded = rows.filter((r) => latest.get(r.clean.order_id) !== r);
  return { kept, superseded };
}

/** Upsert by order_id: existing key → update, new key → insert. Returns the new target and what happened per row. */
export function upsert(target: CleanRow[], rows: CleanRow[]) {
  const out = target.map((t) => ({ ...t }));
  const actions: { row: CleanRow; action: "inserted" | "updated" | "unchanged"; before?: CleanRow }[] = [];
  for (const r of rows) {
    const at = out.findIndex((t) => t.order_id === r.order_id);
    if (at < 0) { out.push({ ...r }); actions.push({ row: r, action: "inserted" }); continue; }
    const before = out[at];
    const same = before.email === r.email && before.amount_cents === r.amount_cents && before.order_date === r.order_date;
    out[at] = { ...r };
    actions.push({ row: r, action: same ? "unchanged" : "updated", before });
  }
  out.sort((a, b) => a.order_id - b.order_id);
  return { target: out, actions };
}

export interface EtlCounts { read: number; valid: number; quarantined: number; superseded: number; loaded: number }
export interface EtlStep extends WidgetStep {
  /** Index into STAGES. */
  stage: number;
  tables: SimTable[];
  counts: EtlCounts;
  /** The run stopped at this step (fail-fast). */
  failed?: boolean;
}
export type EtlScenario = Scenario<EtlStep>;

const RAW_COLS = ["line", "order_id", "email", "amount", "order_date"];
const CLEAN_COLS = ["order_id", "email", "amount_cents", "order_date"];
const rawCells = (r: RawRow): Cell[] => [r.line, JSON.stringify(r.order_id), JSON.stringify(r.email), JSON.stringify(r.amount), JSON.stringify(r.order_date)];
const cleanCells = (r: CleanRow): Cell[] => [r.order_id, r.email, r.amount_cents, r.order_date];
const targetTable = (rows: CleanRow[], caption: string, mark?: (r: CleanRow) => Partial<SimRow>): SimTable => ({ caption, columns: CLEAN_COLS, rows: rows.map((r) => ({ cells: cleanCells(r), ...(mark?.(r) ?? {}) })) });

function extractStep(): EtlStep {
  return {
    stage: 0, title: `Extract reads ${RAW_ROWS.length} raw rows`,
    text: "Extract copies the rows out of the source file as they are. Every field is still text (shown in quotes): nothing is checked or converted yet, so bad values travel along at this point.",
    tables: [{ caption: `Raw rows from orders.csv (${RAW_ROWS.length})`, columns: RAW_COLS, rows: RAW_ROWS.map((r) => ({ cells: rawCells(r) })) }],
    counts: { read: RAW_ROWS.length, valid: 0, quarantined: 0, superseded: 0, loaded: 0 },
  };
}

function quarantineScenario(): EtlScenario {
  const steps: EtlStep[] = [extractStep()];
  const verdict = RAW_ROWS.map((r) => ({ r, why: validateRaw(r) }));
  RAW_ROWS.forEach((row, i) => {
    const done = verdict.slice(0, i + 1);
    const why = verdict[i].why;
    steps.push({
      stage: 1, title: `Validate line ${row.line}: ${why ? `rejected (${why})` : "passes"}`,
      text: why
        ? `Line ${row.line} breaks a rule: ${why}. It is moved to the quarantine table with that reason, and the run continues with the other rows.`
        : `Line ${row.line} passes every rule: integer order_id, an email address, a non-negative numeric amount and a YYYY-MM-DD date.${row.line === 6 ? " It has the same order_id as line 2; that is not a validation error, the transform step resolves it." : ""}`,
      tables: [
        { caption: "Validation", columns: RAW_COLS, rows: verdict.map((v, j) => ({ cells: rawCells(v.r), active: j === i, dim: j > i, tone: j > i ? undefined : v.why ? "bad" : "ok", status: j > i ? "not checked yet" : v.why ? `quarantined: ${v.why}` : "valid" })) },
        { caption: "Quarantine table", columns: ["line", "reason"], rows: done.filter((v) => v.why).map((v) => ({ cells: [v.r.line, v.why], tone: "bad" as const })) },
      ],
      counts: { read: RAW_ROWS.length, valid: done.filter((v) => !v.why).length, quarantined: done.filter((v) => v.why).length, superseded: 0, loaded: 0 },
    });
  });
  const valid = verdict.filter((v) => !v.why).map((v) => ({ raw: v.r, clean: transformRaw(v.r) }));
  const q = verdict.filter((v) => v.why).length;
  steps.push({
    stage: 2, title: `Transform casts and cleans ${valid.length} rows`,
    text: `Each valid row gets real types: order_id becomes an integer, the email is trimmed and lower-cased (" Ana@Example.com " becomes "ana@example.com"), and amount becomes integer cents (120.50 becomes 12050) so money is never stored as a float.`,
    tables: [{ caption: "Transformed rows", columns: ["line", ...CLEAN_COLS], rows: valid.map((v) => ({ cells: [v.raw.line, ...cleanCells(v.clean)], hot: [2, 3] })) }],
    counts: { read: RAW_ROWS.length, valid: valid.length, quarantined: q, superseded: 0, loaded: 0 },
  });
  const { kept, superseded } = dedupeLatest(valid);
  steps.push({
    stage: 2, title: `Deduplicate: ${superseded.length} older row superseded`,
    text: `order_id ${superseded.map((s) => s.clean.order_id).join(", ")} appears twice. The newer row (line ${kept.find((k) => k.clean.order_id === superseded[0].clean.order_id)!.raw.line}, ${kept.find((k) => k.clean.order_id === superseded[0].clean.order_id)!.clean.order_date}) wins and line ${superseded.map((s) => s.raw.line).join(", ")} is dropped. Loading both in one upsert would be ambiguous: PostgreSQL rejects an INSERT ... ON CONFLICT that touches the same key twice.`,
    tables: [{ caption: "One row per order_id", columns: ["line", ...CLEAN_COLS], rows: valid.map((v) => ({ cells: [v.raw.line, ...cleanCells(v.clean)], tone: superseded.includes(v) ? ("bad" as const) : ("ok" as const), status: superseded.includes(v) ? "superseded by a newer row" : "kept" })) }],
    counts: { read: RAW_ROWS.length, valid: valid.length, quarantined: q, superseded: superseded.length, loaded: 0 },
  });
  const { target, actions } = upsert(TARGET_BEFORE, kept.map((k) => k.clean));
  const ins = actions.filter((a) => a.action === "inserted").length, upd = actions.filter((a) => a.action === "updated").length;
  steps.push({
    stage: 3, title: `Load upserts: ${ins} inserted, ${upd} updated`,
    text: `The target already held order 101 from yesterday with amount_cents ${TARGET_BEFORE[0].amount_cents}. Upsert by key updates it to ${kept.find((k) => k.clean.order_id === 101)!.clean.amount_cents} and inserts the new orders. In SQL this is INSERT ... ON CONFLICT (order_id) DO UPDATE.`,
    tables: [
      targetTable(TARGET_BEFORE, "Target before the load"),
      targetTable(target, "Target after the load", (r) => { const a = actions.find((x) => x.row.order_id === r.order_id); return a ? { tone: a.action === "inserted" ? "ok" : "info", status: a.action === "updated" ? `updated (amount_cents was ${a.before!.amount_cents})` : a.action } : { status: "untouched" }; }),
    ],
    counts: { read: RAW_ROWS.length, valid: valid.length, quarantined: q, superseded: superseded.length, loaded: ins + upd },
  });
  steps.push({
    stage: 3, title: "Run finished with rejects",
    text: `${RAW_ROWS.length} rows read: ${q} quarantined with a reason, ${superseded.length} superseded by a newer version, ${ins + upd} loaded. The quarantined rows wait to be fixed at the source and replayed; the good rows did not have to wait for them.`,
    tables: [
      targetTable(target, `orders (${target.length} rows)`),
      { caption: "Quarantine table", columns: ["line", "reason"], rows: verdict.filter((v) => v.why).map((v) => ({ cells: [v.r.line, v.why], tone: "bad" as const })) },
    ],
    counts: { read: RAW_ROWS.length, valid: valid.length, quarantined: q, superseded: superseded.length, loaded: ins + upd },
  });
  return { id: "quarantine", label: "Quarantine bad rows", blurb: "Bad rows are set aside with a reason; good rows continue to the target.", steps };
}

function failFastScenario(): EtlScenario {
  const steps: EtlStep[] = [extractStep()];
  const firstBad = RAW_ROWS.findIndex((r) => validateRaw(r));
  for (let i = 0; i <= firstBad; i++) {
    const r = RAW_ROWS[i], why = validateRaw(r);
    steps.push({
      stage: 1, title: why ? `Line ${r.line} fails: the run stops` : `Validate line ${r.line}: passes`,
      text: why
        ? `Line ${r.line} breaks a rule (${why}). Without a quarantine, one bad row fails the whole run: nothing is transformed or loaded, the target keeps yesterday's data and someone must fix the source before the next attempt.`
        : `Line ${r.line} passes every rule.`,
      tables: [{ caption: "Validation", columns: RAW_COLS, rows: RAW_ROWS.map((x, j) => ({ cells: rawCells(x), active: j === i, dim: j > i, tone: j > i ? undefined : validateRaw(x) ? "bad" : "ok", status: j > i ? "never checked" : validateRaw(x) ? `failed the run: ${validateRaw(x)}` : "valid" })) }],
      counts: { read: RAW_ROWS.length, valid: RAW_ROWS.slice(0, i + 1).filter((x) => !validateRaw(x)).length, quarantined: 0, superseded: 0, loaded: 0 },
      failed: !!why,
    });
  }
  steps.push({
    stage: 1, title: "Target unchanged",
    text: `The run failed at line ${RAW_ROWS[firstBad].line}, so ${RAW_ROWS.length - firstBad - 1} later rows were never checked and the 4 good rows were not loaded either. Fail-fast suits data where any bad row means the whole file is suspect; quarantine suits data where rows are independent.`,
    tables: [targetTable(TARGET_BEFORE, "Target (still yesterday's data)")],
    counts: { read: RAW_ROWS.length, valid: RAW_ROWS.slice(0, firstBad).length, quarantined: 0, superseded: 0, loaded: 0 },
    failed: true,
  });
  return { id: "fail-fast", label: "Fail fast", blurb: "No quarantine: the first bad row stops the run and nothing is loaded.", steps };
}

function rerunScenario(): EtlScenario {
  const valid = RAW_ROWS.filter((r) => !validateRaw(r)).map((raw) => ({ raw, clean: transformRaw(raw) }));
  const { kept } = dedupeLatest(valid);
  const after1 = upsert(TARGET_BEFORE, kept.map((k) => k.clean)).target;
  const second = upsert(after1, kept.map((k) => k.clean));
  const q = RAW_ROWS.length - valid.length;
  const counts = (loaded: number): EtlCounts => ({ read: RAW_ROWS.length, valid: valid.length, quarantined: q, superseded: valid.length - kept.length, loaded });
  const steps: EtlStep[] = [
    { ...extractStep(), title: "The same file is processed a second time", text: "A scheduler retry or a manual re-run reads the identical file again. A safe pipeline must give the same target either way." },
    { stage: 1, title: `Validate: the same ${q} rows are quarantined`, text: "Validation is deterministic, so the same rows pass and fail as in the first run.", tables: [{ caption: "Validation", columns: RAW_COLS, rows: RAW_ROWS.map((r) => ({ cells: rawCells(r), tone: validateRaw(r) ? ("bad" as const) : ("ok" as const), status: validateRaw(r) ? `quarantined: ${validateRaw(r)}` : "valid" })) }], counts: counts(0) },
    { stage: 2, title: `Transform and deduplicate: ${kept.length} rows`, text: "The same casts and the same newest-row-per-key rule give the same rows.", tables: [targetTable(kept.map((k) => k.clean), "Rows ready to load")], counts: counts(0) },
    {
      stage: 3, title: "Upsert again: no row changes",
      text: `Every key already exists with the same values, so all ${second.actions.length} upserts leave the data as it was (PostgreSQL still reports them as updated rows). An append-only INSERT would have added ${kept.length} duplicate rows instead. Re-running without changing the result is called idempotency.`,
      tables: [targetTable(second.target, "Target after the second run", (r) => ({ tone: "info", status: second.actions.find((a) => a.row.order_id === r.order_id)?.action === "unchanged" ? "matched, values unchanged" : "changed" }))],
      counts: counts(second.actions.length),
    },
  ];
  return { id: "rerun", label: "Re-run the batch", blurb: "Running the same file twice with an upsert load leaves the target unchanged.", steps };
}

export const ETL_SCENARIOS: EtlScenario[] = [quarantineScenario(), failFastScenario(), rerunScenario()];
