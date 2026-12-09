// @vitest-environment node
/**
 * Agent C: the legacy `visualize()` (lib/visualize.ts, still used by VizViewClassic until D migrates to runStages) reads grouping,
 * GROUP BY keys and window calls from the structure analyzer, not from regexes over clause text.
 *
 * - C-01: `GROUP BY 1` was spliced after a new SELECT list and grouped by the constant 1 (91 rows into 1 group, labelled executed).
 * - B-14: a window with nested parentheses in OVER (…) was taken for an aggregate ("Aggregation without GROUP BY", 100 to 1).
 * - F-10: an aggregate inside a scalar subquery of the SELECT list added a phantom GROUP BY step.
 * Every expected number comes from an independent query written here.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { liveCatalog, visualize, type Run } from "../site/lib/visualize";
import { CASES } from "./sqlvizCases.data";

let pg: PGlite;
let run: Run;
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  run = (sql) => execute(pg as unknown as SqlDb, sql);
}, 120_000);
afterAll(async () => { await pg.close(); });

const n1 = async (sql: string) => Number((await pg.query(sql, [], { rowMode: "array" })).rows[0]![0 as never]);
const caseSql = (id: string) => CASES.find((c) => c.id === id)!.sql;

describe("legacy visualize(): audit regressions", () => {
  it("C-01: GROUP BY 1 groups by the select item, then HAVING keeps the right groups", async () => {
    const v = await visualize("SELECT country, COUNT(*) AS n FROM customers GROUP BY 1 HAVING COUNT(*) > 3", run);
    const g = v.stages.find((s) => s.clause === "group by")!;
    const h = v.stages.find((s) => s.clause === "having")!;
    expect(g.source).toBe("executed");
    expect(g.rowsOut).toBe(await n1("SELECT count(DISTINCT country) FROM customers"));
    expect(h.rowsIn).toBe(g.rowsOut);
    expect(h.rowsOut).toBe(await n1("SELECT count(*) FROM (SELECT country FROM customers GROUP BY country HAVING count(*) > 3) x"));
    expect(v.final?.rowCount).toBe(h.rowsOut);
  });

  it("C-01: GROUP BY 1, 2 resolves both ordinals", async () => {
    const v = await visualize("SELECT country, city, COUNT(*) FROM customers GROUP BY 1, 2", run);
    const g = v.stages.find((s) => s.clause === "group by")!;
    expect(g.rowsOut).toBe(await n1("SELECT count(*) FROM (SELECT DISTINCT country, city FROM customers) x"));
  });

  it("B-14: a window with nested parentheses keeps every row and gets a window stage", async () => {
    const v = await visualize("SELECT order_id, SUM(freight) OVER (PARTITION BY date_trunc('month', order_date) ORDER BY (order_date)) AS run FROM orders", run);
    expect(v.stages.some((s) => s.clause === "group by")).toBe(false);
    const w = v.stages.find((s) => s.clause === "window")!;
    expect(w).toBeTruthy();
    expect(w.partitions?.rows.length).toBeGreaterThan(0);
    const sel = v.stages.find((s) => s.clause === "select")!;
    expect(sel.rowsOut).toBe(await n1("SELECT count(*) FROM orders"));
  });

  it("windows with two PARTITION BY expressions count partitions over both", async () => {
    const v = await visualize("SELECT order_id, rank() OVER (PARTITION BY customer_id, ship_country ORDER BY freight) FROM orders", run);
    const w = v.stages.find((s) => s.clause === "window")!;
    const top = await n1("SELECT max(c) FROM (SELECT count(*) AS c FROM orders GROUP BY customer_id, ship_country) x");
    expect(Number(w.partitions!.rows[0]![1])).toBe(top);
  });

  it("F-10: an aggregate inside a scalar subquery adds no GROUP BY step (F_CASES C05 and C19)", async () => {
    for (const id of ["C05", "C19"]) {
      // Neither root query has a GROUP BY or an aggregate of its own; their aggregates sit in subqueries and CTEs.
      const v = await visualize(caseSql(id), run);
      expect(v.stages.some((s) => s.clause === "group by"), id).toBe(false);
    }
    const v = await visualize("SELECT product_name, unit_price - (SELECT AVG(unit_price) FROM products) AS diff FROM products", run);
    expect(v.stages.some((s) => s.clause === "group by")).toBe(false);
    expect(v.stages.find((s) => s.clause === "select")!.rowsOut).toBe(await n1("SELECT count(*) FROM products"));
  });

  it("an aggregate of the root query without GROUP BY still shows the single group", async () => {
    const v = await visualize("SELECT COUNT(*) FROM orders WHERE freight > 100", run);
    const g = v.stages.find((s) => s.clause === "group by")!;
    expect(g.title).toBe("Aggregation without GROUP BY");
    expect(g.rowsIn).toBe(await n1("SELECT count(*) FROM orders WHERE freight > 100"));
  });

  it("GROUP BY <output alias> is exact: the catalog is read, so the analyzer resolves the alias as PostgreSQL does", async () => {
    const v = await visualize("SELECT upper(country) AS c, COUNT(*) AS n FROM customers GROUP BY c", run);
    const g = v.stages.find((s) => s.clause === "group by")!;
    expect(g.error).toBeUndefined();
    expect(g.source).toBe("executed");
    expect(g.rowsOut).toBe(await n1("SELECT count(DISTINCT upper(country)) FROM customers"));
    // A name that is also an input column groups by the input column (PostgreSQL's rule), not by the alias.
    const v2 = await visualize("SELECT country AS city, COUNT(*) AS n FROM customers GROUP BY city", run);
    expect(v2.stages.find((s) => s.clause === "group by")!.rowsOut).toBe(await n1("SELECT count(DISTINCT city) FROM customers"));
    // A caller that already has the catalog passes it, and no catalog query is sent.
    const schema = (await liveCatalog(run))!;
    const sent: string[] = [];
    const v3 = await visualize("SELECT upper(country) AS c, COUNT(*) AS n FROM customers GROUP BY c", (q) => { sent.push(q); return run(q); }, { schema });
    expect(v3.stages.find((s) => s.clause === "group by")!.rowsOut).toBe(g.rowsOut);
    expect(sent.some((q) => q.includes("information_schema"))).toBe(false);
  });

  it("a query without alias-like GROUP BY keys sends no catalog query", async () => {
    const sent: string[] = [];
    await visualize("SELECT country, COUNT(*) FROM customers GROUP BY country", (q) => { sent.push(q); return run(q); });
    expect(sent.some((q) => q.includes("information_schema"))).toBe(false);
  });

  it("DISTINCT ON is worded as one row per key in ORDER BY order, plain DISTINCT as identical rows", async () => {
    const v = await visualize("SELECT DISTINCT ON (country) country, company_name FROM customers ORDER BY country, company_name", run);
    const d = v.stages.find((s) => s.clause === "distinct")!;
    expect(d.title).toMatch(/DISTINCT ON/);
    expect(d.explanation).toMatch(/one row for each different value of \(country\)/);
    expect(d.explanation).toMatch(/first of each key in the ORDER BY order/);
    expect(d.explanation).toMatch(/other columns can differ/);
    expect(d.explanation).not.toMatch(/identical across every selected column/);
    expect(d.rowsOut).toBe(await n1("SELECT count(DISTINCT country) FROM customers"));
    const u = await visualize("SELECT DISTINCT ON (country) country, company_name FROM customers", run);
    expect(u.stages.find((s) => s.clause === "distinct")!.explanation).toMatch(/With no ORDER BY, which row of each key is kept is not defined/);
    const p = await visualize("SELECT DISTINCT country FROM customers", run);
    expect(p.stages.find((s) => s.clause === "distinct")!.explanation).toMatch(/identical across every selected column/);
  });

  it("ROLLUP keys are not rewritten: the GROUP BY stage makes no group-count claim", async () => {
    const v = await visualize("SELECT country, COUNT(*) FROM customers GROUP BY ROLLUP (country)", run);
    const g = v.stages.find((s) => s.clause === "group by")!;
    expect(g.rowsOut).toBeUndefined();
    expect(g.source).toBe("parsed");
  });
});
