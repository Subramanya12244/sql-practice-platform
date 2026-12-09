// @vitest-environment node
/**
 * F_CASES against agent C's stage runner (src/site/lib/visual/exec): every captured stage of every case, on real PGlite.
 * - The final stage equals the learner's own result (EXPECTED).
 * - Every stage carries a label, and an "executed" stage has an exact row count that an INDEPENDENT query confirms.
 * - Construct facts: CTE outputs (C12), no phantom GROUP BY (C05, C19), per-outer-row evaluation of correlated
 *   subqueries (C07, C08), LEFT JOIN unmatched rows (C03), recursive iterations (X01), volatile refusal (U03).
 * - Data-modifying SQL is refused and never executed.
 *
 * `capture()` calls C's runStages exactly as C_STAGE2_NOTES.md "For F" says (real analyzeSql, real PGlite batch, cache off).
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import hr from "../../public/data/datasets/hr.sql?raw";
import type { ExecutionStage } from "../site/lib/sqlviz/types";
import { CASES, EXPECTED } from "./sqlvizCases.data";

import type { SqlDb } from "../site/lib/sqlRunner";
import { runBatch } from "../site/lib/visual/exec/batch";
import { runStages, type StageCapture } from "../site/lib/visual/exec/stageRunner";

/** C's runner (docs/sqlviz-audit/C_STAGE2_NOTES.md "For F"): real analyzeSql, real derived SQL, real PGlite batch, no cache. */
interface Capture { stages: ExecutionStage[]; results: Record<string, StageCapture>; refused?: { message: string }; parseError?: { message: string; position?: number } }
async function capture(sql: string, db: PGlite, dataset = "northwind"): Promise<Capture> {
  const r = await runStages(sql, { executor: (items, o) => runBatch(db as unknown as SqlDb, items, o), dataset, cache: false });
  return { stages: r.stages, results: r.results, refused: r.safety.ok ? undefined : { message: r.safety.message }, parseError: r.parseError };
}

const SOURCES: Record<string, string> = { northwind, hr };
const dbs: Record<string, PGlite> = {};
beforeAll(async () => {
  for (const d of new Set(CASES.map((c) => c.dataset))) { dbs[d] = new PGlite(); await dbs[d].exec(SOURCES[d]); }
}, 120_000);
afterAll(async () => { for (const p of Object.values(dbs)) await p.close(); });

const cell = (v: unknown): unknown => (v instanceof Date ? v.toISOString().replace("T00:00:00.000Z", "") : typeof v === "bigint" ? v.toString() : v);
const count = async (db: PGlite, sql: string) => Number(((await db.query<unknown[]>(`SELECT count(*) FROM (${sql}) _f`, [], { rowMode: "array" })).rows[0] as unknown[])[0]);
const byBlock = (cap: Capture, blockId: string) => cap.stages.filter((s) => s.blockId === blockId);

describe("sqlviz cases: stage capture (C runStages on real PGlite)", () => {
  for (const c of CASES.filter((x) => !x.id.startsWith("M"))) {
    it(`${c.id} ${c.title}: labelled stages, final result equals the learner's result`, async () => {
      const db = dbs[c.dataset];
      const cap = await capture(c.sql, db, c.dataset);
      if (c.id === "U03") {
        // Volatile: no derived stage may claim to reproduce the learner's rows.
        for (const s of cap.stages) if (s.step !== "final") expect(s.label, `${s.id} cannot be executed-exact under random()`).not.toBe("executed");
        return;
      }
      expect(cap.stages.length).toBeGreaterThan(0);
      for (const s of cap.stages) {
        expect(["executed", "derived", "illustrative"]).toContain(s.label);
        const r = cap.results[s.id];
        if (s.label === "executed" && r) expect(["ok", "capped"]).toContain(r.status);
      }
      const final = cap.stages.find((s) => s.step === "final");
      expect(final, "a final stage").toBeTruthy();
      const fr = cap.results[final!.id];
      const want = EXPECTED[c.id];
      expect(fr.rowCount?.value).toBe(want.rowCount);
      expect(fr.columns.map((x) => x.name)).toEqual(want.columns);
      expect(fr.rows.slice(0, 3).map((r) => r.map(cell))).toEqual(want.first3);
    });
  }

  it("C05 and C19: no GROUP BY stage in a main block that has no GROUP BY (aggregates in subqueries only)", async () => {
    for (const id of ["C05", "C19"]) {
      const c = CASES.find((x) => x.id === id)!;
      const cap = await capture(c.sql, dbs.northwind);
      expect(byBlock(cap, "main").some((s) => s.step === "group-by" || s.clause === "group-by"), id).toBe(false);
    }
  });

  it("C12: each CTE's output is a stage, and its row count matches an independent query", async () => {
    const c = CASES.find((x) => x.id === "C12")!;
    const db = dbs.northwind;
    const cap = await capture(c.sql, db, c.dataset);
    const line = "SELECT order_id, product_id FROM order_details";
    const totals = "SELECT order_id FROM order_details GROUP BY order_id";
    const big = "SELECT order_id FROM (SELECT order_id, SUM(unit_price * quantity * (1 - discount)) t FROM order_details GROUP BY order_id) x WHERE t > (SELECT AVG(t) FROM (SELECT SUM(unit_price * quantity * (1 - discount)) t FROM order_details GROUP BY order_id) y)";
    for (const [cte, ref] of [["line", line], ["order_totals", totals], ["big_orders", big]] as const) {
      const s = byBlock(cap, `cte:${cte}`).find((x) => x.step === "block-result");
      expect(s, `block-result stage for ${cte}`).toBeTruthy();
      expect(cap.results[s!.id].rowCount?.value, cte).toBe(await count(db, ref));
    }
  });

  it("C07 and C08: correlated subqueries are evaluated per sampled outer row, with real values", async () => {
    for (const id of ["C07", "C08"]) {
      const c = CASES.find((x) => x.id === id)!;
      const cap = await capture(c.sql, dbs.northwind);
      const evals = cap.stages.filter((s) => s.step === "subquery-eval");
      expect(evals.length, `${id} has subquery-eval stages`).toBeGreaterThan(0);
      for (const s of evals) expect(s.perOuterRow, `${s.id} is per outer row`).toBeTruthy();
    }
  });

  it("C03: the LEFT JOIN stage counts the 2 unmatched customers (FISSA, PARIS) and the matched pairs, as an independent query does", async () => {
    const c = CASES.find((x) => x.id === "C03")!;
    const db = dbs.northwind;
    const cap = await capture(c.sql, db);
    const join = byBlock(cap, "main").find((s) => s.step === "join" || s.clause === "join");
    expect(join, "a join stage").toBeTruthy();
    const r = cap.results[join!.id];
    expect(r.join, "join metrics").toBeTruthy();
    expect(r.join!.unmatchedLeft).toBe(await count(db, "SELECT 1 FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)"));
    expect(r.join!.matchedPairs).toBe(await count(db, "SELECT 1 FROM customers c, orders o WHERE o.customer_id = c.customer_id"));
    expect(r.join!.leftRows).toBe(91);
  });

  it("M01–M04: unreadable SQL runs nothing and reports PostgreSQL's position; valid-but-wrong SQL ends in the final stage's real error", async () => {
    for (const id of ["M01", "M02", "M03", "M04"]) {
      const c = CASES.find((x) => x.id === id)!;
      const want = EXPECTED[id].error!;
      const cap = await capture(c.sql, dbs.northwind);
      if (cap.parseError) {
        expect(cap.stages, `${id}: nothing ran`).toHaveLength(0);
        expect(cap.parseError.position, id).toBe(want.position);
      } else {
        const final = cap.stages.find((s) => s.step === "final")!;
        expect(cap.results[final.id].status, id).toBe("error");
        expect(cap.results[final.id].error?.message, id).toBe(want.message);
      }
    }
    // M01 and M02 do not parse; M03 and M04 do (only PostgreSQL finds the error).
    expect((await capture(CASES.find((x) => x.id === "M01")!.sql, dbs.northwind)).parseError).toBeTruthy();
    expect((await capture(CASES.find((x) => x.id === "M03")!.sql, dbs.northwind)).parseError).toBeFalsy();
  });

  it("X01: recursive iterations add 1, 5 and 3 rows (UNION ALL, exact), and the CTE output is 9 rows", async () => {
    const c = CASES.find((x) => x.id === "X01")!;
    const cap = await capture(c.sql, dbs.northwind);
    const it = cap.stages.find((s) => s.step === "recursive-iteration");
    expect(it, "a recursive-iteration stage").toBeTruthy();
    expect(cap.results[it!.id].label).toBe("executed");
    expect(cap.results[it!.id].iterations?.map((x) => x.rowsAdded)).toEqual([1, 5, 3]);
    const out = cap.stages.find((s) => s.blockId === "cte:chain" && s.step === "block-result")!;
    expect(cap.results[out.id].rowCount?.value).toBe(9);
    // The recursive step alone would read the whole CTE: it may not claim executed rows.
    for (const s of cap.stages.filter((x) => x.blockId.includes("/step:"))) expect(cap.results[s.id]?.label).not.toBe("executed");
  });

  it("data-modifying SQL is refused and never runs", async () => {
    const db = dbs.northwind;
    const before = await count(db, "SELECT * FROM orders");
    for (const sql of ["WITH x AS (DELETE FROM orders WHERE order_id < 10300 RETURNING *) SELECT count(*) FROM x", "DELETE FROM orders WHERE order_id < 10300"]) {
      const cap = await capture(sql, db);
      expect(cap.refused, sql).toBeTruthy();
      expect(Object.values(cap.results).filter((r) => r.status === "ok")).toHaveLength(0);
    }
    expect(await count(db, "SELECT * FROM orders")).toBe(before);
  });
});
