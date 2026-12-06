// @vitest-environment node
// Phase 6 stage 3: the pipeline playground stages on real execution (PGlite in node, the lab datasets, the one stage runner).
// Proves: gate fixtures; seeded faults found by Validate exactly; Transform passes only with the repaired rows (review B1); reference transform + analyse pass end to end for every
// scenario; a failed Validate blocks the rest (Analyse can never pass); load batching, idempotency and schema isolation;
// learner SQL safety; runtime failures are phase "runtime" and never an attempt; timeout and cancel; upload caps.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { StageResult } from "../site/lib/lab/contract";
import { runPipeline } from "../site/lib/lab/runner";
import { assertFixtures } from "../site/lib/lab/validators";
import { explainError } from "../site/lib/errorHelp";
import type { SqlDb } from "../site/lib/sqlRunner";
import {
  UPLOAD_LIMITS,
  UploadError,
  buildStages,
  errorHelpTarget,
  loadScenario,
  parseUpload,
  recordableResults,
  scenarios,
  type LoadOutput,
  type LoadedScenario,
  type PipelineRuntimes,
  type ValidateOutput,
} from "../site/lib/lab/pipeline";
import { PIPELINE_FIXTURES } from "../site/lib/lab/pipeline/fixtures";
import { FAULT_PLAN, messySample } from "../site/lib/lab/pipeline/generate";
import { repairRow, validateSource } from "../site/lib/lab/pipeline/validate";
import { transformCell } from "../site/lib/lab/pipeline/gates";
import { rowsToCsv } from "../site/lib/lab/pipeline/csv";
import { loadDataset } from "../site/lib/lab/datasets/loader";

const appended: unknown[] = [];
vi.mock("../site/lib/learning/events", () => ({ appendEvent: (e: unknown) => (appended.push(e), e) }));
const { recordStages, stageEvent } = await import("../site/lib/lab/record");

let pg: PGlite;
const loaded: Record<string, LoadedScenario> = {};
const IDS = scenarios().map((s) => s.id);

beforeAll(async () => {
  pg = new PGlite();
  // Things the pipeline must never touch: a public table and another run's schema.
  await pg.exec(`CREATE TABLE public.keep (id int PRIMARY KEY, note text); INSERT INTO public.keep VALUES (1, 'untouched');
                 CREATE SCHEMA run_other; CREATE TABLE run_other.secret (id int); INSERT INTO run_other.secret VALUES (42);`);
  for (const id of IDS) loaded[id] = await loadScenario(id);
}, 60_000);
afterAll(async () => pg?.close(), 60_000);

const sqlRt = (db: SqlDb = pg as unknown as SqlDb, reset?: () => void): PipelineRuntimes => ({ sql: { db: async () => db, ...(reset ? { reset } : {}) } });
const ref = (l: LoadedScenario) => ({ transform: { lang: "sql" as const, code: l.scenario.reference.sql }, analyse: l.scenario.analyse.reference });
const statuses = (r: StageResult[]) => r.map((x) => x.status);
const failing = (r: StageResult) => r.report?.checks.filter((c) => !c.ok).map((c) => c.id) ?? [];
const RULE_OF = { null: "required", duplicate: "unique", type: "type", "bad-date": "date", ref: "ref", "decimal-comma": "decimal-comma", whitespace: "whitespace" } as const;

describe("gate fixtures (negative tests required)", () => {
  it("every pipeline gate: pass fixtures pass, each fail fixture fails on its named check", () => {
    expect(PIPELINE_FIXTURES.length).toBe(5);
    for (const { validator, fixtures } of PIPELINE_FIXTURES) {
      expect(fixtures.fail.length).toBeGreaterThan(0);
      expect(assertFixtures(validator, fixtures)).toEqual([]);
    }
  });
});

describe("scenarios and seeded messy samples", () => {
  it("lists at least three scenarios with valid pipe refs", () => {
    expect(IDS).toEqual(["orders", "shipments", "transactions"]);
    for (const id of IDS) expect(`pipe:${id}#extract`).toMatch(/^pipe:[a-z0-9-]+#extract$/);
  });

  it.each(["orders", "shipments", "transactions"])("%s: deterministic, and Validate finds exactly the injected faults", async (id) => {
    const l = loaded[id];
    const doc = await loadDataset(l.scenario.dataset);
    const again = messySample(l.scenario, doc);
    expect(again.source.rows).toEqual(l.sample.rows);
    expect(again.source.faults).toEqual(l.sample.faults);
    const faults = l.sample.faults!;
    // The plan is honoured for every kind the scenario has an eligible column for.
    const byKind = (k: keyof typeof FAULT_PLAN) => faults.filter((f) => f.kind === k).length;
    expect(byKind("null")).toBe(FAULT_PLAN.null);
    expect(byKind("duplicate")).toBe(FAULT_PLAN.duplicate);
    expect(byKind("ref")).toBe(FAULT_PLAN.ref);
    expect(byKind("bad-date")).toBe(FAULT_PLAN["bad-date"]);

    const out = validateSource(l, l.sample);
    const expected = new Map<string, number>();
    for (const f of faults) expected.set(`${RULE_OF[f.kind]}:${f.column}`, (expected.get(`${RULE_OF[f.kind]}:${f.column}`) ?? 0) + 1);
    for (const r of out.rules) expect([r.id, r.count]).toEqual([r.id, expected.get(r.id) ?? 0]);
    for (const k of expected.keys()) expect(out.rules.some((r) => r.id === k)).toBe(true);
    // Rejected rows are exactly the rows with a rejecting fault; every failing rule carries row samples.
    expect(out.rejected.map((r) => r.row)).toEqual(faults.filter((f) => f.rejects).map((f) => f.row).sort((a, b) => a - b));
    for (const r of out.rules.filter((x) => x.count > 0)) expect(r.samples.length).toBe(Math.min(5, r.count));
    // Repaired accepted rows equal the generator's clean rows minus the rejected ones (the documented clean data).
    const rejectedRows = new Set(out.rejected.map((r) => r.row));
    const { clean } = again;
    const wantClean = clean.filter((_r, i) => !rejectedRows.has(i));
    expect(out.accepted.rows.map((r) => repairRow(l, r as (string | null)[]))).toEqual(wantClean);
    expect(out.accepted.rows.length + out.rejected.length).toBe(l.sample.rows.length);
  });
});

describe("end to end on PGlite with the reference transform and analysis", () => {
  it.each(["orders", "shipments", "transactions"])("%s: every stage passes from its gate", async (id) => {
    const l = loaded[id];
    const res = await runPipeline(buildStages(l, ref(l), sqlRt()), l.sample, { runId: `ref${id}` });
    expect(res.map((r) => [r.stage, r.status, failing(r)])).toEqual([
      ["extract", "passed", []],
      ["validate", "passed", []],
      ["transform", "passed", []],
      ["load", "passed", []],
      ["analyse", "passed", []],
    ]);
    const v = res[1].output as ValidateOutput;
    const ld = res[3].output as LoadOutput;
    expect(ld.loaded).toBe(v.accepted.rows.length);
    expect(ld.batches).toBe(Math.ceil(v.accepted.rows.length / 500));
    // Findings are failing rule checks (faults were found) while the gate passed.
    expect(v.findings.ok).toBe(false);
    const [c] = await pg.exec(`SELECT count(*)::int FROM run_ref${id}.${l.scenario.target.table}`, { rowMode: "array" });
    expect((c.rows[0] as number[])[0]).toBe(v.accepted.rows.length);
    // Review I6: only the learner-written stages are graded items, so only they are recorded.
    expect(recordableResults(res).map((r) => r.stage)).toEqual(["transform", "analyse"]);
    appended.length = 0;
    expect(recordStages(id, recordableResults(res))).toBe(2);
    expect(appended.map((e) => [(e as { ref: string }).ref, (e as { ok: boolean }).ok])).toEqual([[`pipe:${id}#transform`, true], [`pipe:${id}#analyse`, true]]);
    console.info(`[pipeline] ${id}: source ${l.sample.rows.length} rows (${l.sample.bytes} B), rejected ${v.rejected.length}, loaded ${ld.loaded} in ${ld.batches} batch(es), load ${ld.ms} ms, durations ${res.map((r) => `${r.stage} ${Math.round(r.durationMs)}ms`).join(", ")}`);
  }, 30_000);

  // Review B1: Transform passes only when its output equals the documented clean rows (accepted rows through repairRow).
  /** Trims every column and turns blanks into NULL, but leaves decimal commas and the text type alone. */
  const trimOnly = (l: LoadedScenario) => `SELECT\n${l.scenario.source.columns.map((c) => `  NULLIF(trim(${c.name}), '') AS ${c.name}`).join(",\n")}\nFROM ${l.scenario.source.name}`;
  const transformRun = (l: LoadedScenario, code: string, runId: string) =>
    runPipeline(buildStages(l, { transform: { lang: "sql", code }, analyse: l.scenario.analyse.reference }, sqlRt()), l.sample, { runId });

  it.each(["orders", "shipments", "transactions"])("%s: the starter, LIMIT 1 and a trim-only half repair all fail Transform on its result checks", async (id) => {
    const l = loaded[id];
    const accepted = validateSource(l, l.sample).accepted.rows.length;
    for (const [label, code, fails] of [
      ["starter", l.scenario.starter.sql, ["rows"]],
      ["limit1", `${l.scenario.reference.sql}\nLIMIT 1`, ["row-count", "rows"]],
      ["trimonly", trimOnly(l), ["rows"]],
    ] as const) {
      const res = await transformRun(l, code, `b1${label}`);
      expect([label, statuses(res)]).toEqual([label, ["passed", "passed", "failed", "idle", "idle"]]);
      expect([label, failing(res[2])]).toEqual([label, fails]);
      expect(res[2].error?.phase).toBe("check");
      expect(res[3].blockedBy).toBe("transform");
      const checks = res[2].report!.checks;
      expect(checks.map((c) => c.id)).toEqual(["columns", "row-count", "rows"]);
      expect(checks.find((c) => c.id === "row-count")!.expected).toBe(String(accepted));
      // Real samples: the learner's rows that are not clean, and the reference rows they miss.
      const rows = checks.find((c) => c.id === "rows")!;
      expect(rows.samples!.length).toBeGreaterThan(0);
      expect(rows.expected).toMatch(/reference rows? missing, e\.g\. \(/);
      if (label !== "limit1") expect(rows.actual).toMatch(/unexpected rows?, e\.g\. \(/);
      // The graded item records a failed attempt, never a pass.
      expect(stageEvent(`pipe:${id}#transform`, res[2])).toMatchObject({ ok: false });
    }
  }, 60_000);

  it("orders: a transform that leaves spaces around text values, or strips decimal commas, fails Transform with the bad values shown", async () => {
    const l = loaded.orders;
    const textCols = l.scenario.source.columns.filter((c) => c.type === "text").map((c) => c.name);
    const spacedText = l.sample.faults!.filter((f) => f.kind === "whitespace" && !f.rejects && textCols.includes(f.column));
    expect(spacedText.length).toBeGreaterThan(0);
    let untrimmed = l.scenario.reference.sql;
    for (const c of textCols) untrimmed = untrimmed.replace(`NULLIF(trim(${c}), '')`, `NULLIF(${c}, '')`);
    expect(untrimmed).not.toBe(l.scenario.reference.sql);
    const a = await transformRun(l, untrimmed, "b1untrim");
    expect(statuses(a)).toEqual(["passed", "passed", "failed", "idle", "idle"]);
    expect(failing(a[2])).toEqual(["rows"]);
    const rowsA = a[2].report!.checks.find((c) => c.id === "rows")!;
    expect(rowsA.actual).toMatch(new RegExp(`^${spacedText.length} unexpected rows?`));
    // The marker keeps the spaces visible (compareResults alone trims strings).
    expect(rowsA.samples!.flat().some((v) => typeof v === "string" && /^" | "$/.test(v))).toBe(true);

    const commas = l.scenario.reference.sql.replace("replace(NULLIF(trim(order_total), ''), ',', '.')", "replace(NULLIF(trim(order_total), ''), ',', '')");
    expect(commas).not.toBe(l.scenario.reference.sql);
    const b = await transformRun(l, commas, "b1commas");
    expect(statuses(b)).toEqual(["passed", "passed", "failed", "idle", "idle"]);
    expect(failing(b[2])).toEqual(["rows"]);
    const commaFaults = l.sample.faults!.filter((f) => f.kind === "decimal-comma" && !f.rejects).length;
    expect(b[2].report!.checks.find((c) => c.id === "rows")!.actual).toMatch(new RegExp(`^${commaFaults} unexpected rows?`));
  }, 30_000);

  it("transformCell: what Load would store; untypable values and spaced text never equal a repaired value", () => {
    expect(transformCell(" 42", "int")).toBe('" 42" (not int)');
    expect(transformCell("12,50", "money")).toBe('"12,50" (not money)');
    expect(transformCell("2025-02-30", "date")).toBe('"2025-02-30" (not date)');
    expect(transformCell(" shipped", "text")).toBe('" shipped"');
    expect([transformCell(12.5, "money"), transformCell("7", "int"), transformCell("", "text"), transformCell(null, "date")]).toEqual(["12.50", "7", null, null]);
  });

  it("a wrong analysis fails on the result comparison; an SQL error maps to existing help", async () => {
    const l = loaded.shipments;
    const wrong = await runPipeline(buildStages(l, { ...ref(l), analyse: "SELECT c.name AS carrier, count(*) AS shipments, sum(s.freight_cost) AS freight FROM shipments s JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.name ORDER BY freight" }, sqlRt()), l.sample, { runId: "wrongan" });
    expect(wrong[4].status).toBe("failed");
    expect(failing(wrong[4])).toEqual(["order"]);
    const typo = await runPipeline(buildStages(l, { ...ref(l), analyse: "SELECT carrier_idd FROM shipments" }, sqlRt()), l.sample, { runId: "typo" });
    expect([typo[4].status, typo[4].error?.phase, typo[4].error?.kind]).toEqual(["failed", "code", "schema"]);
    const help = errorHelpTarget(typo[4]);
    expect(help).toMatchObject({ engine: "sql", kind: "schema" });
    expect(explainError(help!.message)?.title).toBe("Unknown column");
  }, 30_000);
});

describe("a failed Validate blocks every later stage (real stages)", () => {
  it("Analyse cannot pass when Validate failed; Transform, Load and Analyse never run", async () => {
    const l = loaded.orders;
    let dbCalls = 0;
    const rt: PipelineRuntimes = { sql: { db: async () => (dbCalls++, pg as unknown as SqlDb) } };
    // Upload with the order_total column missing: Validate reports it and rejects every row.
    const cols = l.sample.columns.filter((c) => c !== "order_total");
    const csv = rowsToCsv(cols, l.sample.rows.slice(0, 50).map((r) => r.filter((_v, i) => l.sample.columns[i] !== "order_total")));
    const upload = parseUpload(l, csv, "orders.csv");
    const res = await runPipeline(buildStages(l, ref(l), rt), upload, { runId: "blocked" });
    expect(statuses(res)).toEqual(["passed", "failed", "idle", "idle", "idle"]);
    expect(failing(res[1])).toEqual(expect.arrayContaining(["columns", "reject-rate"]));
    expect(res.slice(2).every((r) => r.blockedBy === "validate" && r.output === null)).toBe(true);
    expect(res[4].status).not.toBe("passed");
    expect(dbCalls).toBe(0);

    // Too many faults (over the reject-rate limit) also fails Validate, with row samples.
    const heavy = { ...l.sample, rows: l.sample.rows.map((r, i) => (i % 5 === 0 ? [r[0], "n/a", ...r.slice(2)] : r)) };
    const res2 = await runPipeline(buildStages(l, ref(l), rt), heavy, { runId: "heavy" });
    expect(statuses(res2)).toEqual(["passed", "failed", "idle", "idle", "idle"]);
    expect(failing(res2[1])).toEqual(["reject-rate"]);
    expect(res2[1].report!.checks.find((c) => c.id === "reject-rate")!.samples!.length).toBe(5);
    expect(dbCalls).toBe(0);
  });
});

describe("Load: batched, idempotent, isolated in the run schema", () => {
  const snapshot = async (schema: string, table: string) => {
    const [r] = await pg.exec(`SELECT * FROM ${schema}.${table} ORDER BY 1`, { rowMode: "array" });
    return r.rows;
  };
  const tables = async (schema: string) => {
    const [r] = await pg.exec(`SELECT table_name FROM information_schema.tables WHERE table_schema = '${schema}' ORDER BY 1`, { rowMode: "array" });
    return r.rows.map((x) => (x as string[])[0]);
  };

  it("running the same pipeline twice gives the same result and touches no other schema", async () => {
    const l = loaded.transactions;
    const a = await runPipeline(buildStages(l, ref(l), sqlRt()), l.sample, { runId: "idem" });
    const first = await snapshot("run_idem", "bank_transactions");
    const b = await runPipeline(buildStages(l, ref(l), sqlRt()), l.sample, { runId: "idem" });
    expect(statuses(a)).toEqual(Array(5).fill("passed"));
    expect(statuses(b)).toEqual(Array(5).fill("passed"));
    expect(await snapshot("run_idem", "bank_transactions")).toEqual(first);
    expect(await tables("run_idem")).toEqual(["bank_transactions", "journal_entries"]);
    expect((b[4].output as { learner: unknown }).learner).toEqual((a[4].output as { learner: unknown }).learner);
    expect(b[3].rows).toBe(a[3].rows);
    // Other schemas: the public table and a schema the pipeline did not create are unchanged. The earlier runs' schemas
    // (run_ref*, run_b1*, ...) were dropped by the next Load on this engine: only the latest run's schema is kept.
    expect(await snapshot("public", "keep")).toEqual([[1, "untouched"]]);
    expect(await snapshot("run_other", "secret")).toEqual([[42]]);
    const [sch] = await pg.exec("SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'run\\_%' ORDER BY 1", { rowMode: "array" });
    expect(sch.rows.map((x) => (x as string[])[0])).toEqual(["run_idem", "run_other"]);
    // No staging table survives the rolled-back Transform.
    expect(await tables("run_idem")).not.toContain("bank_transactions_raw");
  }, 30_000);

  it("refuses a schema that is not run_<id>", async () => {
    const l = loaded.orders;
    const stages = buildStages(l, ref(l), sqlRt());
    const ctx = { runId: "x", schema: "public", signal: new AbortController().signal };
    await expect(stages[3].run({ rows: [], columns: [], inputRows: 0, lang: "sql", validated: validateSource(l, l.sample) }, ctx)).rejects.toThrow(/only run_<id> schemas/);
  });
});

describe("learner SQL safety", () => {
  const analyse = async (sql: string, runId: string) => {
    const l = loaded.orders;
    return (await runPipeline(buildStages(l, { ...ref(l), analyse: sql }, sqlRt()), l.sample, { runId }))[4];
  };
  it.each([
    ["DROP TABLE orders", /not allowed/],
    ["DELETE FROM orders", /not allowed/],
    ["SELECT 1; SELECT 2", /exactly one SELECT/],
    ["SELECT * FROM run_other.secret", /names the schema run_other/],
    ['SELECT * FROM "run_other".secret', /names the schema run_other/],
    ["SELECT * FROM public.keep", /names the schema public/],
    ["SELECT * FROM information_schema.tables", /names the schema information_schema/],
    ["CREATE TABLE x AS SELECT * FROM orders", /not allowed/],
    ["SELECT pg_sleep(5)", /not allowed/],
  ])("refuses %s", async (sql, msg) => {
    const r = await analyse(sql, "safe");
    expect([r.status, r.error?.phase]).toEqual(["failed", "code"]);
    expect(r.error!.message).toMatch(msg);
    expect(await pg.exec("SELECT count(*)::int FROM run_safe.orders", { rowMode: "array" }).then(([x]) => (x.rows[0] as number[])[0])).toBeGreaterThan(0);
    expect(await pg.exec("SELECT * FROM run_other.secret", { rowMode: "array" }).then(([x]) => x.rows)).toEqual([[42]]);
  }, 30_000);

  it("refuses DDL in the SQL transform before anything runs", async () => {
    const l = loaded.orders;
    const res = await runPipeline(buildStages(l, { transform: { lang: "sql", code: "CREATE TABLE public.evil AS SELECT * FROM orders_raw" }, analyse: "SELECT 1" }, sqlRt()), l.sample, { runId: "ddl" });
    expect([res[2].status, res[2].error?.phase]).toEqual(["failed", "code"]);
    const [t] = await pg.exec("SELECT count(*)::int FROM information_schema.tables WHERE table_name = 'evil'", { rowMode: "array" });
    expect((t.rows[0] as number[])[0]).toBe(0);
  });
});

describe("runtime failures, timeout and cancel", () => {
  it("an SQL engine that cannot start is phase runtime and records nothing", async () => {
    const l = loaded.orders;
    const rt: PipelineRuntimes = { sql: { db: () => Promise.reject(new Error("worker failed to load")) } };
    const res = await runPipeline(buildStages(l, ref(l), rt), l.sample, { runId: "nort" });
    expect(statuses(res)).toEqual(["passed", "passed", "failed", "idle", "idle"]);
    expect(res[2].error).toMatchObject({ phase: "runtime" });
    expect(stageEvent("pipe:orders#transform", res[2])).toBeNull();
    expect(errorHelpTarget(res[2])).toBeNull();
    // Extract and Validate passed but are trusted stages, not graded items; the Transform runtime failure is not an attempt.
    appended.length = 0;
    expect(recordStages("orders", recordableResults(res))).toBe(0);
    expect(appended).toEqual([]);
  });

  it("no Python runtime, or Python failing to load, is phase runtime", async () => {
    const l = loaded.orders;
    const py = { transform: { lang: "python" as const, code: l.scenario.reference.python }, analyse: l.scenario.analyse.reference };
    const none = await runPipeline(buildStages(l, py, sqlRt()), l.sample, { runId: "nopy" });
    expect([none[2].status, none[2].error?.phase]).toEqual(["failed", "runtime"]);
    const loadFail: PipelineRuntimes = { ...sqlRt(), python: { run: async () => ({ ok: false, phase: "load", stdout: "", error: "Python could not start" }) } };
    const res = await runPipeline(buildStages(l, py, loadFail), l.sample, { runId: "pyload" });
    expect([res[2].status, res[2].error?.phase]).toEqual(["failed", "runtime"]);
    expect(stageEvent("pipe:orders#transform", res[2])).toBeNull();
  });

  it("a stage over its time limit times out (kind timeout) and the engine is stopped", async () => {
    const l = loaded.orders;
    let stopped = 0;
    const rt: PipelineRuntimes = { ...sqlRt(), python: { limitMs: 200, run: () => new Promise(() => undefined), stop: () => void stopped++ } };
    const res = await runPipeline(buildStages(l, { transform: { lang: "python", code: "x" }, analyse: "" }, rt), l.sample, { runId: "slow" });
    expect([res[2].status, res[2].error?.phase, res[2].error?.kind]).toEqual(["failed", "code", "timeout"]);
    expect(res[3]).toMatchObject({ status: "idle", blockedBy: "transform" });
    expect(stopped).toBe(1);
  });

  it("cancel stops a running SQL stage (engine reset, kind cancelled) and is not recorded", async () => {
    const l = loaded.orders;
    let resets = 0;
    const hanging: SqlDb = { exec: () => new Promise(() => undefined) };
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 100);
    const res = await runPipeline(buildStages(l, ref(l), sqlRt(hanging, () => void resets++)), l.sample, { runId: "cancel", signal: ctrl.signal });
    expect([res[2].status, res[2].error?.kind]).toEqual(["failed", "cancelled"]);
    expect(resets).toBe(1);
    expect(statuses(res).slice(3)).toEqual(["idle", "idle"]);
    expect(recordableResults(res).map((r) => r.stage)).toEqual(["analyse"]);
    appended.length = 0;
    recordStages("orders", recordableResults(res));
    expect(appended).toEqual([]);
  });
});

describe("learner upload", () => {
  it("the sample written as CSV and uploaded gives the same rows and the same Validate counts", () => {
    const l = loaded.shipments;
    const csv = rowsToCsv(l.sample.columns, l.sample.rows);
    const up = parseUpload(l, csv, "shipments.csv");
    expect(up.kind).toBe("upload");
    // Whitespace-only differences cannot survive CSV quoting changes: compare cell by cell.
    expect(up.rows).toEqual(l.sample.rows.map((r) => r.map((v) => (v === "" ? null : v))));
    const a = validateSource(l, l.sample).rules.map((r) => [r.id, r.count]);
    const b = validateSource(l, up).rules.map((r) => [r.id, r.count]);
    expect(b).toEqual(a);
  });

  it("refuses files over the byte cap before parsing, over the row cap, with repeated headers or no rows", () => {
    const l = loaded.orders;
    expect(UPLOAD_LIMITS).toEqual({ maxBytes: 256 * 1024, maxRows: 5000 });
    const big = "a,b\n" + "x".repeat(UPLOAD_LIMITS.maxBytes);
    expect(() => parseUpload(l, big)).toThrow(UploadError);
    expect(() => parseUpload(l, big)).toThrow(/limit is 256 KB/);
    const many = "a\n" + Array.from({ length: UPLOAD_LIMITS.maxRows + 1 }, (_x, i) => String(i)).join("\n");
    expect(new TextEncoder().encode(many).length).toBeLessThan(UPLOAD_LIMITS.maxBytes);
    expect(() => parseUpload(l, many)).toThrow(/limit is 5,000/);
    expect(() => parseUpload(l, "a,a\n1,2\n")).toThrow(/same name/);
    expect(() => parseUpload(l, "a,b\n")).toThrow(/No data rows/);
    const ok = "a\n" + Array.from({ length: UPLOAD_LIMITS.maxRows }, (_x, i) => String(i)).join("\n");
    expect(parseUpload(l, ok).rows.length).toBe(UPLOAD_LIMITS.maxRows);
  });
});
