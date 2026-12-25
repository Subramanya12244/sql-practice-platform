// @vitest-environment node
/**
 * SQL Debug Studio, stage mapping (lib/debug/sqlStages.ts) on a real PGlite with Northwind.
 *
 * Every count the units show is compared with an INDEPENDENT query written here (not the checkpoint SQL the stage runner built):
 * WHERE input/output and TRUE/FALSE/NULL verdicts, INNER and LEFT join unmatched rows (anti-join), GROUP BY and HAVING group
 * counts, window partitions, recursive iterations. Warnings need evidence: the fan-out warning appears for a many-to-many join
 * before an aggregate and not for a one-to-one join or a join without an aggregate.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { handleExecutor, runStages, type Executor } from "../site/lib/visual/exec/stageRunner";
import { FAN_OUT_WARNING, buildSqlModel, locate, orderStages, type SqlDebugModel } from "../site/lib/debug/sqlStages";
import { PREVIEW_ROWS } from "../site/lib/debug/types";

let db: PGlite;
let executor: Executor;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(northwind);
  executor = await handleExecutor(db as unknown as SqlDb);
}, 120_000);
afterAll(async () => { await db.close(); });

const model = async (sql: string): Promise<SqlDebugModel> => {
  const run = await runStages(sql, { executor, cache: false, sampleRows: PREVIEW_ROWS });
  expect(run.safety.ok, run.safety.ok ? "" : run.safety.message).toBe(true);
  return buildSqlModel(run);
};
const n1 = async (sql: string) => Number(((await db.query(sql, [], { rowMode: "array" })).rows as unknown[][])[0][0]);
const at = (m: SqlDebugModel, id: string) => {
  const i = m.units.findIndex((u) => u.id === id);
  if (i < 0) throw new Error(`no unit ${id}: ${m.units.map((u) => u.id).join(", ")}`);
  return { unit: m.units[i], detail: m.details[i], index: i };
};

describe("locations", () => {
  it("maps ranges to offsets and 1-based lines", () => {
    const sql = "SELECT *\nFROM t\nWHERE x > 1";
    expect(locate(sql, { start: 16, end: sql.length })).toEqual({ line: 3, endLine: 3, from: 16, to: sql.length });
    expect(locate(sql, { start: 0, end: sql.length })).toEqual({ line: 1, endLine: 3, from: 0, to: sql.length });
  });
});

describe("simple SELECT / WHERE", () => {
  it("counts match independent count(*) and units follow the logical order", async () => {
    const sql = "SELECT company_name\nFROM customers\nWHERE country = 'Germany'";
    const m = await model(sql);
    expect(m.units.map((u) => u.kind)).toEqual(["from", "where", "select", "final"]);
    const total = await n1("SELECT count(*) FROM customers");
    const kept = await n1("SELECT count(*) FROM customers WHERE country = 'Germany'");
    const from = at(m, "main#from");
    expect(from.unit.outputRows).toBe(total);
    expect(from.unit.location?.line).toBe(2);
    const where = at(m, "main#where");
    expect(where.unit.inputRows).toBe(total);
    expect(where.unit.outputRows).toBe(kept);
    expect(where.unit.location?.line).toBe(3);
    expect(where.unit.label).toBe("executed");
    expect(where.detail.verdicts!.true).toBe(kept);
    expect(where.detail.verdicts!.true + where.detail.verdicts!.false + where.detail.verdicts!.null).toBe(total);
    expect(where.detail.explanation).toMatch(/keeps only the rows whose condition is TRUE/);
    expect(where.detail.removed?.rows.length).toBeGreaterThan(0);
    expect(where.detail.warnings).toEqual([]);
    const fin = at(m, "main#final");
    expect(fin.unit.outputRows).toBe(kept);
    expect(fin.unit.location).toMatchObject({ line: 1, endLine: 3 });
    expect(fin.detail.output?.rows.length).toBe(kept);
  });

  it("previews are bounded while counts stay exact", async () => {
    const m = await model("SELECT c.customer_id, o.order_id FROM customers c CROSS JOIN orders o");
    const cross = at(m, "main#join:1");
    const want = (await n1("SELECT count(*) FROM customers")) * (await n1("SELECT count(*) FROM orders"));
    expect(cross.unit.outputRows).toBe(want);
    expect(cross.detail.output!.rows.length).toBe(PREVIEW_ROWS);
    expect(cross.detail.output!.truncated).toBe(true);
    expect(cross.detail.output!.exact).toBe(true);
    expect(cross.detail.explanation).toMatch(/CROSS JOIN/);
    expect(cross.detail.warnings).toEqual([]);
  });
});

describe("joins", () => {
  it("INNER JOIN: unmatched left rows equal an independent anti-join; one-to-one join with GROUP BY has no fan-out warning", async () => {
    const m = await model("SELECT c.country, count(*) FROM orders o JOIN customers c ON c.customer_id = o.customer_id GROUP BY c.country");
    const j = at(m, "main#join:1");
    const unmatched = await n1("SELECT count(*) FROM orders o WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = o.customer_id)");
    const pairs = await n1("SELECT count(*) FROM orders o JOIN customers c ON c.customer_id = o.customer_id");
    expect(j.detail.join).toMatchObject({ unmatchedLeft: unmatched, matchedPairs: pairs, kind: "inner" });
    expect(j.unit.outputRows).toBe(pairs);
    expect(j.detail.join!.matchedPairs).toBeLessThanOrEqual(j.detail.join!.leftRows);
    expect(j.detail.warnings).toEqual([]);
    expect(j.detail.explanation).toMatch(/INNER JOIN/);
  });

  it("LEFT JOIN: unmatched left rows equal an independent anti-join and are kept with NULLs", async () => {
    const m = await model("SELECT c.customer_id, o.order_id FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id");
    const j = at(m, "main#join:1");
    const unmatched = await n1("SELECT count(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)");
    const viaNull = await n1("SELECT count(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.order_id IS NULL");
    expect(unmatched).toBeGreaterThan(0);
    expect(j.detail.join!.unmatchedLeft).toBe(unmatched);
    expect(viaNull).toBe(unmatched);
    expect(j.unit.outputRows).toBe(j.detail.join!.matchedPairs + unmatched);
    expect(j.detail.join!.kind).toBe("left");
    expect(j.detail.explanation).toMatch(/kept with NULLs/);
    // Fan-out without an aggregate later: no warning.
    expect(j.detail.join!.matchedPairs).toBeGreaterThan(j.detail.join!.leftRows);
    expect(j.detail.warnings).toEqual([]);
  });

  it("many-to-many self-join before an aggregate: fan-out warning with the evidence", async () => {
    const m = await model("SELECT a.country, count(*) FROM customers a JOIN customers b ON a.country = b.country GROUP BY a.country");
    const j = at(m, "main#join:1");
    expect(j.detail.join!.matchedPairs).toBe(await n1("SELECT count(*) FROM customers a JOIN customers b ON a.country = b.country"));
    expect(j.detail.join!.matchedPairs).toBeGreaterThan(j.detail.join!.leftRows);
    expect(j.detail.warnings).toContain(FAN_OUT_WARNING);
    expect(j.detail.join!.kind).toBe("inner (self-join)");
    expect(j.detail.explanation).toMatch(/self-join/);
  });

  it("NOT IN over a subquery that returns NULL warns with that evidence; EXISTS is explained as a semi-join", async () => {
    const m = await model("SELECT customer_id FROM customers WHERE country NOT IN (SELECT region FROM customers)");
    const sub = m.units.findIndex((u) => u.kind === "subquery" && u.id.endsWith("#block-result"));
    expect(sub).toBeGreaterThanOrEqual(0);
    expect(await n1("SELECT count(*) FROM customers WHERE region IS NULL")).toBeGreaterThan(0);
    expect(m.details[sub].warnings.join(" ")).toMatch(/returned a NULL, so NOT IN is never TRUE/);
    expect(m.details[sub].explanation).toMatch(/anti-join/);
    const e = await model("SELECT customer_id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)");
    const ex = e.units.findIndex((u) => u.kind === "subquery");
    expect(e.details[ex].explanation).toMatch(/semi-join/);
  });
});

describe("GROUP BY / HAVING / window", () => {
  it("group and HAVING counts equal independent queries", async () => {
    const m = await model("SELECT country, count(*) FROM customers GROUP BY country HAVING count(*) >= 5");
    const groups = await n1("SELECT count(*) FROM (SELECT country FROM customers GROUP BY country) t");
    const kept = await n1("SELECT count(*) FROM (SELECT country FROM customers GROUP BY country HAVING count(*) >= 5) t");
    const g = at(m, "main#group-by");
    expect(g.unit.inputRows).toBe(await n1("SELECT count(*) FROM customers"));
    expect(g.unit.outputRows).toBe(groups);
    expect(g.detail.explanation).toMatch(/GROUP BY country/);
    const h = at(m, "main#having");
    expect(h.unit.inputRows).toBe(groups);
    expect(h.unit.outputRows).toBe(kept);
    expect(h.detail.verdicts).toEqual({ true: kept, false: groups - kept, null: 0 });
    expect(at(m, "main#select").detail.explanation).toMatch(/COUNT\(\*\)/);
  });

  it("window partitions equal an independent count; default frames are explained", async () => {
    const m = await model("SELECT order_id, sum(freight) OVER (PARTITION BY customer_id ORDER BY order_date) AS running, count(*) OVER (PARTITION BY customer_id) AS n FROM orders");
    const w = at(m, "main#window");
    expect(w.detail.partitions?.rowCount).toBe(await n1("SELECT count(*) FROM (SELECT customer_id FROM orders GROUP BY customer_id) t"));
    expect(w.unit.outputRows).toBe(await n1("SELECT count(*) FROM orders"));
    expect(w.unit.location).toBeDefined();
    expect(w.detail.explanation).toMatch(/RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW/);
    expect(w.detail.explanation).toMatch(/whole partition/);
  });

  it("ORDER BY explains the NULLS default; LIMIT without ORDER BY warns, with ORDER BY does not", async () => {
    const m = await model("SELECT company_name FROM customers ORDER BY region LIMIT 3");
    expect(at(m, "main#order-by").detail.explanation).toMatch(/NULLS LAST by default for ASC/);
    expect(at(m, "main#limit").detail.warnings).toEqual([]);
    expect(at(m, "main#limit").unit.outputRows).toBe(3);
    const u = await model("SELECT company_name FROM customers LIMIT 3");
    expect(at(u, "main#limit").detail.warnings.join(" ")).toMatch(/without ORDER BY/);
  });
});

describe("CTEs", () => {
  it("chained CTEs come before the main query in dependency order", async () => {
    const sql = "WITH a AS (SELECT * FROM orders WHERE freight > 50),\nb AS (SELECT customer_id, count(*) AS n FROM a GROUP BY customer_id)\nSELECT * FROM b WHERE n > 1";
    const m = await model(sql);
    const firstOf = (block: string) => m.units.findIndex((u) => u.block === block);
    const lastOf = (block: string) => m.units.map((u) => u.block).lastIndexOf(block);
    expect(lastOf("a")).toBeLessThan(firstOf("b"));
    expect(lastOf("b")).toBeLessThan(firstOf("main"));
    expect(m.units[m.units.length - 1].kind).toBe("final");
    expect(at(m, "cte:a#block-result").unit.outputRows).toBe(await n1("SELECT count(*) FROM orders WHERE freight > 50"));
    expect(at(m, "cte:b#from").unit.outputRows).toBe(at(m, "cte:a#block-result").unit.outputRows);
    expect(at(m, "cte:b#from").unit.location?.line).toBe(2);
    expect(at(m, "main#where").unit.outputRows).toBe(await n1("SELECT count(*) FROM (SELECT customer_id FROM orders WHERE freight > 50 GROUP BY customer_id HAVING count(*) > 1) t"));
  });

  it("orderStages keeps the stage runner's set of stages", async () => {
    const run = await runStages("WITH x AS (SELECT 1 AS v) SELECT * FROM x", { executor, cache: false });
    expect(orderStages(run).map((s) => s.id).sort()).toEqual(run.stages.map((s) => s.id).sort());
  });

  it("a WITH nested inside a subquery is illustrative with a reason, never given rows", async () => {
    const m = await model("SELECT * FROM (WITH t AS (SELECT customer_id FROM customers) SELECT customer_id FROM t) AS d");
    const ill = m.units.filter((u) => u.label === "illustrative");
    expect(ill.length).toBeGreaterThan(0);
    for (const u of ill) {
      expect(u.reason).toBeTruthy();
      expect(u.outputRows).toBeNull();
      expect(m.details[m.units.indexOf(u)].output).toBeNull();
    }
    expect(at(m, "main#final").unit.outputRows).toBe(await n1("SELECT count(*) FROM customers"));
  });

  it("recursive CTE: iterations equal an independent depth count", async () => {
    const sql = "WITH RECURSIVE chain AS (SELECT employee_id, 0 AS depth FROM employees WHERE reports_to IS NULL UNION ALL SELECT e.employee_id, c.depth + 1 FROM employees e JOIN chain c ON e.reports_to = c.employee_id) SELECT * FROM chain";
    const m = await model(sql);
    const it = at(m, "cte:chain#recursive-iteration");
    const want = ((await db.query(`${sql.replace("SELECT * FROM chain", "SELECT depth, count(*) FROM chain GROUP BY depth ORDER BY depth")}`, [], { rowMode: "array" })).rows as unknown[][])
      .map((r) => ({ iteration: Number(r[0]), rowsAdded: Number(r[1]) }));
    expect(it.detail.iterations).toEqual(want);
    expect(it.detail.explanation).toMatch(/Iteration 0 is the anchor/);
    const step = m.units.find((u) => u.id === "cte:chain/step:0#block-result");
    expect(step?.label).toBe("illustrative");
    expect(step?.reason).toMatch(/once per iteration/);
    expect(at(m, "cte:chain#block-result").unit.outputRows).toBe(want.reduce((s, x) => s + x.rowsAdded, 0));
  });
});

describe("NULL verdicts", () => {
  it("rows removed by a NULL condition are counted and noted", async () => {
    const m = await model("SELECT * FROM customers WHERE region = 'WA'");
    const w = at(m, "main#where");
    const nulls = await n1("SELECT count(*) FROM customers WHERE region IS NULL");
    expect(nulls).toBeGreaterThan(0);
    expect(w.detail.verdicts!.null).toBe(nulls);
    expect(w.detail.warnings.join(" ")).toContain(`${nulls} rows were removed because the condition was NULL (unknown), not FALSE.`);
  });
});
