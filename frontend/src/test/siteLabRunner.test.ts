// @vitest-environment node
// Phase 6 stage 0: the stage runner and validator contract on real execution (PGlite + the canonical sales dataset).
// Proves: a passing pipeline passes every stage from validator results; a failed Validate blocks every later stage (their
// run() is never called, they stay idle with blockedBy, Analyse can never be "passed"); runtime failures are not attempts;
// every validator fixture set includes a failing case that fails on the named check.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RuntimeUnavailableError, type Cell, type DatasetDoc, type StageDef } from "../site/lib/lab/contract";
import { toSql } from "../site/lib/lab/datasets/loader";
import { runPipeline } from "../site/lib/lab/runner";
import { assertFixtures, keyRules, orderItemFixtures, orderItemRules, reconcile, type RowSet } from "../site/lib/lab/validators";

const appended: unknown[] = [];
vi.mock("../site/lib/learning/events", () => ({ appendEvent: (e: unknown) => (appended.push(e), e) }));
const { recordStages, stageEvent } = await import("../site/lib/lab/record");

const doc = JSON.parse(readFileSync(path.resolve(__dirname, "../site/content/datasets/sales/dataset.json"), "utf8")) as DatasetDoc;
const items = doc.tables.find((t) => t.name === "order_items")!;
const total = doc.outcomes.find((o) => o.id === "total-revenue")!.answer[0][0];

let pg: PGlite;
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(toSql(doc));
}, 60_000);
afterAll(async () => pg?.close(), 60_000);

const calls: string[] = [];
const ok = { id: "always", describe: "", check: () => ({ validator: "always", ok: true, checks: [] }) };

function pipeline(source: () => RowSet): StageDef[] {
  return [
    { id: "extract", validator: ok, run: async () => (calls.push("extract"), source()), rowsOf: (o: RowSet) => o.rows.length },
    { id: "validate", validator: orderItemRules, run: async (rs: RowSet) => (calls.push("validate"), rs), rowsOf: (o: RowSet) => o.rows.length },
    {
      id: "transform",
      validator: keyRules("transform.revenue", { key: "order_id", notNull: ["revenue"], positive: [], minRows: 1 }),
      run: async () => {
        calls.push("transform");
        const [r] = await pg.exec(
          `SELECT i.order_id, SUM(i.quantity * i.unit_price * (100 - i.discount_pct) / 100)::numeric(12,2)::text AS revenue
             FROM order_items i JOIN orders o ON o.order_id = i.order_id WHERE o.status = 'completed' GROUP BY i.order_id ORDER BY 1`,
          { rowMode: "array" },
        );
        return { columns: ["order_id", "revenue"], rows: r.rows as Cell[][] };
      },
      rowsOf: (o: RowSet) => o.rows.length,
    },
    {
      id: "load",
      validator: reconcile("load.rows", "Loaded rows", () => String(new Set(items.rows.map((r) => r[1])).size - cancelledWithItems()), 0),
      run: async (rs: RowSet, ctx) => {
        calls.push("load");
        await pg.exec(`DROP SCHEMA IF EXISTS ${ctx.schema} CASCADE; CREATE SCHEMA ${ctx.schema}; CREATE TABLE ${ctx.schema}.order_revenue (order_id int PRIMARY KEY, revenue numeric(12,2) NOT NULL);`);
        for (const [id, rev] of rs.rows) await pg.query(`INSERT INTO ${ctx.schema}.order_revenue VALUES ($1, $2)`, [id, rev]);
        const [c] = await pg.exec(`SELECT count(*)::int FROM ${ctx.schema}.order_revenue`, { rowMode: "array" });
        return { value: (c.rows[0] as number[])[0] };
      },
    },
    {
      id: "analyse",
      validator: reconcile("analyse.total", "Total revenue", () => total),
      run: async (_x: unknown, ctx) => {
        calls.push("analyse");
        const [r] = await pg.exec(`SELECT SUM(revenue)::text FROM ${ctx.schema}.order_revenue`, { rowMode: "array" });
        return { value: (r.rows[0] as string[])[0] };
      },
    },
  ];
}

function cancelledWithItems(): number {
  const cancelled = new Set(doc.tables.find((t) => t.name === "orders")!.rows.filter((o) => o[3] === "cancelled").map((o) => o[0]));
  return new Set(items.rows.map((r) => r[1]).filter((id) => cancelled.has(id))).size;
}

const cleanSource = (): RowSet => ({ columns: items.columns.map((c) => c.name), rows: items.rows });

describe("validator fixtures (negative tests required)", () => {
  it("order item rules: pass fixtures pass, each fail fixture fails on its named check", () => {
    expect(orderItemFixtures.fail.length).toBeGreaterThan(0);
    expect(assertFixtures(orderItemRules, orderItemFixtures)).toEqual([]);
  });
  it("the helper reports a fixture set without a failing case", () => {
    expect(assertFixtures(orderItemRules, { pass: orderItemFixtures.pass, fail: [] })).toEqual(["order-items.key-rules: no failing fixture (negative test required)"]);
  });
  it("reconcile fails on a wrong total and passes on the right one", () => {
    const v = reconcile("r", "Total", () => "10.00");
    expect(v.check({ value: "10" }).ok).toBe(true);
    expect(v.check({ value: "10.01" }).ok).toBe(false);
  });
});

describe("stage runner on PGlite", () => {
  it("success fixture: every stage passes from its validator; Analyse reconciles with the documented total", async () => {
    calls.length = 0;
    const seen: string[] = [];
    const res = await runPipeline(pipeline(cleanSource), null, { runId: "okrun", onStage: (r) => seen.push(`${r.stage}:${r.status}`) });
    expect(res.map((r) => r.status)).toEqual(["passed", "passed", "passed", "passed", "passed"]);
    expect(calls).toEqual(["extract", "validate", "transform", "load", "analyse"]);
    expect(res[4].output).toEqual({ value: total });
    expect(res[1].rows).toBe(items.rows.length);
    expect(seen.slice(0, 2)).toEqual(["extract:running", "extract:passed"]);
  });

  it("failure fixture: a failed Validate blocks Transform, Load and Analyse (never run, idle, blockedBy validate)", async () => {
    calls.length = 0;
    const dirty = (): RowSet => ({ columns: cleanSource().columns, rows: [...items.rows, items.rows[0], [99999, null, 1, 0, "1.00", 0]] });
    const res = await runPipeline(pipeline(dirty), null, { runId: "badrun" });
    expect(res.map((r) => r.status)).toEqual(["passed", "failed", "idle", "idle", "idle"]);
    expect(calls).toEqual(["extract", "validate"]);
    expect(res[1].error?.phase).toBe("check");
    const failing = res[1].report!.checks.filter((c) => !c.ok).map((c) => c.id);
    expect(failing).toEqual(["unique-key", "not-null:order_id", "positive:quantity"]);
    expect(res[1].report!.checks.find((c) => c.id === "unique-key")!.samples!.length).toBeGreaterThan(0);
    expect(res.slice(2).every((r) => r.blockedBy === "validate" && r.output === null)).toBe(true);
    expect(res[4].status).not.toBe("passed");
  });

  it("a stage that throws is a code failure; a runtime that cannot start is phase runtime; a slow stage times out", async () => {
    const bad = (e: Error): StageDef[] => [{ id: "extract", validator: ok, run: async () => Promise.reject(e) }, { id: "validate", validator: ok, run: async () => 1 }];
    const code = await runPipeline(bad(new Error("syntax error at or near FROM")), null);
    expect([code[0].status, code[0].error?.phase, code[1].status, code[1].blockedBy]).toEqual(["failed", "code", "idle", "extract"]);
    const rt = await runPipeline(bad(new RuntimeUnavailableError("Pyodide failed to load")), null);
    expect(rt[0].error?.phase).toBe("runtime");
    const slow = await runPipeline([{ id: "extract", validator: ok, timeoutMs: 20, run: () => new Promise((r) => setTimeout(r, 500)) }], null);
    expect([slow[0].status, slow[0].error?.kind]).toEqual(["failed", "timeout"]);
  });
});

describe("evidence recording through appendEvent", () => {
  it("records passed/failed stages as attempts; idle and runtime failures record nothing", async () => {
    const res = await runPipeline(pipeline(() => ({ columns: cleanSource().columns, rows: [] })), null, { runId: "rec" });
    appended.length = 0;
    expect(recordStages("sales-spike", res)).toBe(2);
    expect(appended).toMatchObject([
      { ref: "pipe:sales-spike#extract", t: "attempt", ok: true, n: 0 },
      { ref: "pipe:sales-spike#validate", t: "attempt", ok: false, n: 0 },
    ]);
    const runtime = { ...res[0], status: "failed" as const, error: { phase: "runtime" as const, message: "x" } };
    expect(stageEvent("pipe:sales-spike#extract", runtime)).toBeNull();
    expect(() => stageEvent("sql:1", res[0])).toThrow(/lab item ref/);
  });
});
