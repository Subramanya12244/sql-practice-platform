// @vitest-environment node
/**
 * F_CASES ground truth, executable: every case runs on real PostgreSQL (PGlite) through the app's own execute(), and must return
 * exactly the result recorded in sqlvizCases.data.ts (columns, row count, first rows, last row), with a total order where the
 * case says so, and every construct check must hold (the LEFT JOIN really has unmatched rows, EXISTS really gives true and
 * false, ...). If this suite fails, the data or the runner changed, and every visualizer assertion built on these cases is suspect.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import hr from "../../public/data/datasets/hr.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { CASES, EXPECTED } from "./sqlvizCases.data";

const SOURCES: Record<string, string> = { northwind, hr };
const dbs: Record<string, PGlite> = {};
beforeAll(async () => {
  for (const d of new Set(CASES.map((c) => c.dataset))) {
    dbs[d] = new PGlite();
    await dbs[d].exec(SOURCES[d]);
  }
}, 120_000);
afterAll(async () => { for (const p of Object.values(dbs)) await p.close(); });

/** The same cell form the recorded results use: DATE as YYYY-MM-DD, bigint as text, everything else as PGlite returns it. */
const cell = (v: unknown): unknown => (v instanceof Date ? v.toISOString().replace("T00:00:00.000Z", "") : typeof v === "bigint" ? v.toString() : v);

describe("sqlviz ground truth: every F_CASES query on real PGlite", () => {
  it("covers the owner's 20 required cases plus the extras", () => {
    const ids = CASES.map((c) => c.id);
    for (let i = 1; i <= 20; i++) expect(ids).toContain(`C${String(i).padStart(2, "0")}`);
    expect(ids.filter((id) => id.startsWith("M"))).toHaveLength(4);
    expect(ids.filter((id) => id.startsWith("U")).length).toBeGreaterThanOrEqual(3);
    expect(ids.filter((id) => id.startsWith("X")).length).toBeGreaterThanOrEqual(3);
    for (const id of ids) expect(EXPECTED[id], `${id} has a recorded result`).toBeTruthy();
  });

  for (const c of CASES) {
    it(`${c.id} ${c.title}`, async () => {
      const pg = dbs[c.dataset];
      const r = await execute(pg as unknown as SqlDb, c.sql);
      const want = EXPECTED[c.id];
      if (want.error) {
        expect(r.success, "the query must fail").toBe(false);
        expect(r.message).toBe(want.error.message);
        if (want.error.position) expect(r.error_position).toBe(want.error.position);
        return;
      }
      expect(r.success, r.message ?? undefined).toBe(true);
      const rows = r.rows.map((row) => (row as unknown[]).map(cell));
      expect(r.columns).toEqual(want.columns);
      expect(r.row_count).toBe(want.rowCount);
      expect(rows.length, "the cases are small enough never to be truncated").toBe(want.rowCount);
      if (c.order === "volatile") {
        // Volatile: the row count is stable, the rows are not. Nothing else can be asserted honestly.
        return;
      }
      expect(rows.slice(0, 3)).toEqual(want.first3);
      if (want.last) expect(rows[rows.length - 1]).toEqual(want.last);
      if (typeof c.order === "object") {
        const idx = c.order.keys.map((k) => r.columns.indexOf(k));
        expect(idx.every((i) => i >= 0), `order keys ${c.order.keys} are output columns`).toBe(true);
        const keys = new Set(rows.map((row) => JSON.stringify(idx.map((i) => row[i]))));
        expect(keys.size, `ORDER BY (${c.order.keys}) is a total order`).toBe(rows.length);
      }
      for (const k of c.checks ?? []) {
        const q = await pg.query<unknown[]>(k.sql, [], { rowMode: "array" });
        expect((q.rows[0] as unknown[])[0], k.what).toBe(true);
      }
      for (const v of c.verify ?? []) expect(v.fn(r.columns, rows), v.what).toBe(true);
    });
  }

  it("U03 (random()) really is volatile: two runs differ", async () => {
    const c = CASES.find((x) => x.id === "U03")!;
    const runs = new Set<string>();
    for (let i = 0; i < 4; i++) runs.add(JSON.stringify((await execute(dbs.northwind as unknown as SqlDb, c.sql)).rows));
    expect(runs.size).toBeGreaterThan(1);
  });
});
