// @vitest-environment node
/**
 * Knowledge Library widgets (D2): every row set a SQL widget computes in TypeScript is checked against PostgreSQL 18 (PGlite).
 * Each simulator step that carries `verify: { sql, rows }` is run in a fresh schema with the widget's own setup SQL; the
 * result must equal the simulated rows exactly (values compared as PostgreSQL text, NULL as null).
 */
import { afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import type { Cell } from "../site/lib/klib/widgets/core";
import { EMPLOYEES_SETUP, LOGICAL_SCENARIOS, CLAUSES } from "../site/lib/klib/widgets/sqlLogicalOrder";
import { JOIN_SCENARIOS, JOIN_SETUP } from "../site/lib/klib/widgets/sqlJoin";
import { GROUP_SCENARIOS, SALES_SETUP } from "../site/lib/klib/widgets/sqlGroupBy";
import { DAY_SALES_SETUP, FRAME_SCENARIOS, frameBounds } from "../site/lib/klib/widgets/sqlWindowFrame";

const TEXT_TYPES = [20, 700, 701, 1082, 1083, 1114, 1184, 1186, 1700];
const asText = Object.fromEntries(TEXT_TYPES.map((oid) => [oid, (v: string) => v]));
const norm = (v: unknown): string | null => (v === null || v === undefined ? null : typeof v === "boolean" ? (v ? "true" : "false") : String(v));

let pg: PGlite | undefined;
async function db() { return (pg ??= await PGlite.create()); }
afterAll(async () => { await pg?.close(); });

async function runRows(setup: string, sql: string): Promise<(string | null)[][]> {
  const p = await db();
  await p.exec("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await p.exec(setup);
  const res = await p.exec(sql, { parsers: asText, rowMode: "array" });
  const last = [...res].reverse().find((r) => r.fields.length > 0);
  if (!last) return [];
  return last.rows.map((r) => (r as unknown as unknown[]).map(norm));
}
const expected = (rows: Cell[][]) => rows.map((r) => r.map(norm));

describe("sql-logical-order", () => {
  for (const sc of LOGICAL_SCENARIOS) {
    it(`${sc.id}: every verified step matches PGlite`, async () => {
      const checked = sc.steps.filter((s) => s.verify);
      expect(checked.length).toBeGreaterThanOrEqual(2);
      for (const s of checked) expect(await runRows(EMPLOYEES_SETUP, s.verify!.sql), `${sc.id} / ${s.title}`).toEqual(expected(s.verify!.rows));
    });
    it(`${sc.id}: the final step verifies the scenario's own SQL`, () => {
      expect(sc.steps.at(-1)!.verify?.sql).toBe(sc.sql);
    });
    it(`${sc.id}: steps follow logical order and highlight real lines`, () => {
      const order = sc.steps.map((s) => s.clause).filter((c) => c >= 0);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      const n = sc.sql.split("\n").length;
      for (const s of sc.steps) for (const l of s.lines) { expect(l).toBeGreaterThanOrEqual(1); expect(l).toBeLessThanOrEqual(n); }
      for (const s of sc.steps) if (s.clause >= 0) expect(sc.uses).toContain(CLAUSES[s.clause]);
    });
  }
});

async function verifyAll(setup: string, scenarios: { id: string; sql: string; steps: { title: string; verify?: { sql: string; rows: Cell[][] } }[] }[]) {
  for (const sc of scenarios) {
    expect(sc.steps.at(-1)!.verify?.sql, `${sc.id}: final step verifies the scenario SQL`).toBe(sc.sql);
    for (const s of sc.steps) if (s.verify) expect(await runRows(setup, s.verify.sql), `${sc.id} / ${s.title}`).toEqual(expected(s.verify.rows));
  }
}

describe("sql-join", () => {
  it("every join type's result matches PGlite", async () => { await verifyAll(JOIN_SETUP, JOIN_SCENARIOS); });
  it("row counts per join type", () => {
    const n = Object.fromEntries(JOIN_SCENARIOS.map((s) => [s.id, s.steps.at(-1)!.verify!.rows.length]));
    expect(n).toEqual({ inner: 3, left: 5, right: 5, full: 7, anti: 2 });
  });
  it("the NULL customer_id order never matches, and unmatched rows are NULL-padded", () => {
    const full = JOIN_SCENARIOS.find((s) => s.id === "full")!.steps.at(-1)!.verify!.rows;
    expect(full).toContainEqual([null, null, 105, 60]);
    expect(full).toContainEqual([2, "Ben", null, null]);
    const inner = JOIN_SCENARIOS.find((s) => s.id === "inner")!.steps.at(-1)!.verify!.rows;
    expect(inner.map((r) => r[2])).toEqual([101, 102, 103]);
  });
});

describe("sql-group-by", () => {
  it("running aggregates after every row and the final groups match PGlite", async () => { await verifyAll(SALES_SETUP, GROUP_SCENARIOS); });
  it("NULL region forms one group; HAVING and WHERE change the groups", () => {
    const fin = (id: string) => GROUP_SCENARIOS.find((s) => s.id === id)!.steps.at(-1)!.verify!.rows;
    expect(fin("plain")).toEqual([["East", 2, 215, 200], ["North", 3, 255, 120], ["South", 2, 140, 80], [null, 1, 30, 30]]);
    expect(fin("having").map((r) => r[0])).toEqual(["East", "North"]);
    expect(fin("where").map((r) => r[0])).toEqual(["East", "North", "South"]);
  });
});

describe("sql-window-frame", () => {
  it("every per-row frame sum and the final result match PGlite", async () => { await verifyAll(DAY_SALES_SETUP, FRAME_SCENARIOS); });
  it("RANGE includes peers, ROWS does not", () => {
    const sums = (id: string) => FRAME_SCENARIOS.find((s) => s.id === id)!.steps.at(-1)!.verify!.rows.map((r) => r[3]);
    expect(sums("rows-running")).toEqual([10, 30, 35, 65, 80, 105, 145]);
    expect(sums("range-running")).toEqual([10, 35, 35, 65, 105, 105, 145]);
    expect(frameBounds({ mode: "RANGE", preceding: 1 }, 3)).toEqual([1, 3]);
  });
});
