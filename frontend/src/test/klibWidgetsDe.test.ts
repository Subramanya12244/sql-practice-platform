// @vitest-environment node
/**
 * Knowledge Library widgets (D2): data-engineering simulators. Unit tests of the facts each widget teaches; the data-quality
 * checks are verified against PostgreSQL 18 (PGlite): each check's failing rows must equal what the SQL finds.
 */
import { afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import type { Cell } from "../site/lib/klib/widgets/core";
import * as Etl from "../site/lib/klib/widgets/deEtlStages";
import * as Bvs from "../site/lib/klib/widgets/deBatchVsStream";
import * as Kafka from "../site/lib/klib/widgets/deKafkaFlow";
import * as Dag from "../site/lib/klib/widgets/deAirflowDag";
import * as Dq from "../site/lib/klib/widgets/deDataQuality";

const norm = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === "boolean" ? (v ? "true" : "false") : String(v));
let pg: PGlite | undefined;
afterAll(async () => { await pg?.close(); });
async function runRows(setup: string, sql: string): Promise<(string | null)[][]> {
  const p = (pg ??= await PGlite.create());
  await p.exec("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await p.exec(setup);
  const res = await p.exec(sql, { rowMode: "array" });
  const last = [...res].reverse().find((r) => r.fields.length > 0);
  return last ? last.rows.map((r) => (r as unknown as unknown[]).map(norm)) : [];
}
const expected = (rows: Cell[][]) => rows.map((r) => r.map(norm));

describe("de-etl-stages", () => {
  it("validation rejects exactly the bad lines with the right reason", () => {
    expect(Etl.RAW_ROWS.map((r) => [r.line, Etl.validateRaw(r)])).toEqual([
      [1, null], [2, null], [3, "email is missing"], [4, "amount is not a number"], [5, "amount is negative"], [6, null], [7, null],
    ]);
  });
  it("transform casts, trims, lower-cases and converts to cents", () => {
    expect(Etl.transformRaw(Etl.RAW_ROWS[0])).toEqual({ order_id: 101, email: "ana@example.com", amount_cents: 12050, order_date: "2026-03-01" });
    expect(Etl.transformRaw(Etl.RAW_ROWS[6]).amount_cents).toBe(4550);
  });
  it("dedupe keeps the newest row per key and upsert is idempotent", () => {
    const valid = Etl.RAW_ROWS.filter((r) => !Etl.validateRaw(r)).map((raw) => ({ raw, clean: Etl.transformRaw(raw) }));
    const { kept, superseded } = Etl.dedupeLatest(valid);
    expect(superseded.map((s) => s.raw.line)).toEqual([2]);
    expect(kept.map((k) => k.clean.order_id)).toEqual([101, 102, 106]);
    const first = Etl.upsert(Etl.TARGET_BEFORE, kept.map((k) => k.clean));
    expect(first.actions.map((a) => a.action)).toEqual(["updated", "inserted", "inserted"]);
    expect(first.target.map((t) => [t.order_id, t.email, t.amount_cents])).toEqual([[101, "ana@example.com", 12050], [102, "ben@example.com", 8000], [106, "eli@example.com", 4550]]);
    const second = Etl.upsert(first.target, kept.map((k) => k.clean));
    expect(second.target).toEqual(first.target);
    expect(second.actions.every((a) => a.action === "unchanged")).toBe(true);
  });
  it("scenarios: quarantine loads 3 and quarantines 3; fail-fast stops at line 3 and loads nothing", () => {
    const [q, ff, re] = Etl.ETL_SCENARIOS;
    expect(q.steps.at(-1)!.counts).toEqual({ read: 7, valid: 4, quarantined: 3, superseded: 1, loaded: 3 });
    expect(ff.steps.at(-1)!.counts.loaded).toBe(0);
    expect(ff.steps.filter((s) => s.failed)[0].title).toContain("Line 3");
    expect(re.steps.at(-1)!.title).toMatch(/no row changes/);
    for (const sc of Etl.ETL_SCENARIOS) for (const s of sc.steps) { expect(s.title.length).toBeGreaterThan(5); expect(s.text.length).toBeGreaterThan(20); }
  });
});

describe("de-batch-vs-stream", () => {
  const [onTime, late] = Bvs.BVS_SCENARIOS;
  it("on time: stream shows each click at arrival, batch only at 10:00", () => {
    const e1 = onTime.steps.find((s) => s.event?.id === "e1")!;
    expect(e1.stream.windows).toEqual([{ start: 0, counts: { home: 1, pricing: 0 }, final: false }]);
    expect(e1.batch.published).toEqual([]);
    const run = onTime.steps.find((s) => s.kind === "batch")!;
    expect(run.batch.published).toEqual([{ start: 0, counts: { home: 3, pricing: 2 }, at: 60 }]);
    expect(run.text).toContain("55 minutes later");
    expect(onTime.steps.at(-1)!.stream.windows.map((w) => [w.start, w.counts, w.final])).toEqual([[0, { home: 3, pricing: 2 }, false], [60, { home: 1, pricing: 0 }, false]]);
    expect(onTime.steps.at(-1)!.batch.pending).toEqual(["e6"]);
  });
  it("late: e5 accepted within lateness, e7 closes the window, e8 dropped; batch misses both until the backfill", () => {
    const by = (id: string) => late.steps.find((s) => s.event?.id === id)!;
    expect(by("e5").event!.verdict).toBe("late, within allowed lateness");
    expect(by("e5").stream.watermark).toBe(59);
    expect(by("e5").stream.windows[0].counts).toEqual({ home: 3, pricing: 2 });
    expect(by("e7").stream.windows[0].final).toBe(true);
    expect(by("e8").event!.verdict).toBe("too late, dropped");
    expect(by("e8").stream.windows[0].counts).toEqual({ home: 3, pricing: 2 });
    expect(late.steps.find((s) => s.kind === "batch")!.batch.published[0].counts).toEqual({ home: 3, pricing: 1 });
    const bf = late.steps.at(-1)!;
    expect(bf.kind).toBe("backfill");
    expect(bf.batch.published.at(-1)).toEqual({ start: 0, counts: { home: 4, pricing: 2 }, at: 120, backfill: true });
    expect(bf.stream.dropped).toEqual(["e8"]);
  });
  it("steps are in processing-time order", () => {
    for (const sc of Bvs.BVS_SCENARIOS) { const c = sc.steps.map((s) => s.clock); expect([...c].sort((a, b) => a - b)).toEqual(c); }
  });
});

describe("de-kafka-flow", () => {
  const [steady, join, crash] = Kafka.KAFKA_SCENARIOS;
  it("range assignor", () => {
    expect(Kafka.rangeAssign(["C2", "C1"])).toEqual({ C1: [0, 1], C2: [2] });
    expect(Kafka.rangeAssign(["C1", "C2", "C3"])).toEqual({ C1: [0], C2: [1], C3: [2] });
    expect(Kafka.rangeAssign(["C1"])).toEqual({ C1: [0, 1, 2] });
  });
  it("same key → same partition, offsets increase per partition", () => {
    const end = steady.steps.at(-1)!;
    for (const [p, log] of end.logs.entries()) { expect(log.map((m) => m.offset)).toEqual(log.map((_, i) => i)); for (const m of log) expect(Kafka.KEY_PARTITION[m.key]).toBe(p); }
    expect(end.logs[0].map((m) => m.id)).toEqual(["m1", "m4"]);
    expect(end.committed).toEqual([2, 2, 2]);
    expect(end.processed.every((x) => !x.again)).toBe(true);
  });
  it("poll moves the position but not the committed offset until commit", () => {
    const poll = steady.steps.find((s) => s.title.startsWith("C1 polls"))!;
    expect(poll.position.slice(0, 2)).toEqual([2, 2]);
    expect(poll.committed).toEqual([0, 0, 0]);
  });
  it("join: rebalance to one partition each, C3 resumes at the committed offset, no duplicates", () => {
    const rb = join.steps.find((s) => s.focus.rebalance)!;
    expect(rb.assignment).toEqual({ C1: [0], C2: [1], C3: [2] });
    const c3 = join.steps.find((s) => s.title.startsWith("C3 polls"))!;
    expect(c3.focus.msgs).toEqual(["m9"]);
    expect(join.steps.at(-1)!.processed.some((x) => x.again)).toBe(false);
    expect(join.steps.at(-1)!.committed).toEqual([3, 3, 3]);
  });
  it("crash before commit: P2 records are redelivered to C1 (at-least-once)", () => {
    const after = crash.steps.find((s) => s.title.startsWith("C1 polls") && s.processed.some((x) => x.again))!;
    expect(after.processed.filter((x) => x.again).map((x) => [x.consumer, x.msg])).toEqual([["C1", "m3"], ["C1", "m6"]]);
    const rb = crash.steps.find((s) => s.focus.rebalance)!;
    expect(rb.assignment).toEqual({ C1: [0, 1, 2] });
    expect(rb.position).toEqual([2, 2, 0]);
  });
});

describe("de-airflow-dag", () => {
  const [ok, retry, fail] = Dag.DAG_SCENARIOS;
  const at = (sc: Dag.DagScenario, t: number) => [...sc.steps].reverse().find((s) => s.t <= t && s !== sc.steps[0])!.states;
  it("all succeed: extracts run in parallel, transform waits for both", () => {
    expect(ok.steps[0].states).toMatchObject({ extract_orders: "queued", extract_customers: "queued", transform: "no status" });
    expect(at(ok, 0)).toMatchObject({ extract_orders: "running", extract_customers: "running" });
    expect(at(ok, 3)).toMatchObject({ extract_customers: "success", extract_orders: "running", transform: "no status" });
    expect(at(ok, 4)).toMatchObject({ extract_orders: "success", transform: "running" });
    expect(ok.run.state).toBe("success");
    expect(ok.steps.at(-1)!.t).toBe(18);
    expect(Object.values(ok.steps.at(-1)!.states).every((s) => s === "success")).toBe(true);
  });
  it("flaky task: up_for_retry during retry_delay, then success; downstream shifts", () => {
    expect(at(retry, 3).extract_customers).toBe("up_for_retry");
    expect(at(retry, 8).extract_customers).toBe("running");
    expect(at(retry, 11)).toMatchObject({ extract_customers: "success", transform: "running" });
    expect(retry.run.tasks.extract_customers.attempts.map((a) => a.ok)).toEqual([false, true]);
    expect(retry.run.state).toBe("success");
  });
  it("permanent failure: three attempts, then failed; downstream upstream_failed", () => {
    expect(fail.run.tasks.quality_check.attempts.map((a) => [a.startMin, a.endMin, a.ok])).toEqual([[10, 12, false], [17, 19, false], [24, 26, false]]);
    expect(at(fail, 25).load).toBe("no status");
    expect(fail.steps.at(-1)!.states).toMatchObject({ transform: "success", quality_check: "failed", load: "upstream_failed", notify: "upstream_failed" });
    expect(fail.steps.at(-1)!.text).toMatch(/failed after 26 virtual minutes/);
  });
});

describe("de-data-quality", () => {
  it("every check's failing rows match PGlite", async () => {
    for (const sc of Dq.DQ_SCENARIOS) {
      const checked = sc.steps.filter((s) => s.verify);
      expect(checked.length).toBe(4);
      for (const s of checked) expect(await runRows(s.verify!.setup, s.verify!.sql), `${sc.id} / ${s.title}`).toEqual(expected(s.verify!.rows));
    }
  });
  it("flags the intended rows", () => {
    const failing = Object.fromEntries(Dq.CHECKS.map((k) => [k.id, k.run(Dq.CUSTOMERS).map((f) => f.row)]));
    expect(failing).toEqual({ not_null: [3], unique: [4, 5], range: [4, 6], accepted_values: [6, 7] });
  });
  it("severity decides the outcome", () => {
    const [block, quarantine, warn] = Dq.DQ_SCENARIOS;
    expect(block.steps.at(-1)!.decision).toEqual({ outcome: "blocked", loaded: [], quarantined: [] });
    expect(quarantine.steps.at(-1)!.decision).toEqual({ outcome: "partial", loaded: [1, 2, 7], quarantined: [3, 4, 5, 6] });
    expect(warn.steps.at(-1)!.decision).toEqual({ outcome: "loaded", loaded: [1, 2, 3, 4, 5, 6, 7], quarantined: [] });
    expect(quarantine.steps.at(-1)!.rows[6].status).toMatch(/^loaded with warning/);
  });
});
