// @vitest-environment node
/**
 * E's copy fixes: the visualizer's existing text (teach cards, stepCopy fallbacks, explain.ts steps) states logical meaning only.
 * No "runs first", no "computed once", no "evaluates again for each outer row" as a fact about PostgreSQL. Teach cards are checked
 * on real runs (PGlite + Northwind), on the queries whose old copy was wrong (E_AUDIT E-01 … E-04, E-11).
 */
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { visualize, type Run } from "../site/lib/visualize";
import { traceRows } from "../site/lib/visual/classic/rowTrace";
import { teachSteps } from "../site/lib/visual/classic/teach";
import { rememberFallback, whyFallback } from "../site/components/visual/classic/stepCopy";
import { sqlSteps } from "../site/lib/visual/explain";
import { groupKeyMeaning } from "../site/lib/visual/groupKeyText";
import { physicalClaims } from "../site/lib/visual/classic/explain";
import type { TeachKind } from "../site/lib/visual/classic/contract";
import { C08_SQL, Q207_SQL } from "./sqlvizExplainFixtures";

const KINDS: TeachKind[] = ["from", "join", "where", "group", "aggregate", "having", "select", "distinct", "window", "order", "limit", "setop", "subquery", "cte"];
const Q16 = `SELECT cu.customer_id, cu.company_name, SUM(od.unit_price * od.quantity * (1 - od.discount)) AS total_revenue
FROM customers cu JOIN orders o ON o.customer_id = cu.customer_id JOIN order_details od ON od.order_id = o.order_id
GROUP BY cu.customer_id, cu.company_name
HAVING SUM(od.unit_price * od.quantity * (1 - od.discount)) > (SELECT AVG(rev) FROM (SELECT SUM(od2.unit_price * od2.quantity * (1 - od2.discount)) AS rev FROM orders o2 JOIN order_details od2 ON od2.order_id = o2.order_id GROUP BY o2.customer_id) sub)
ORDER BY total_revenue DESC`;

describe("static copy", () => {
  it("stepCopy fallbacks make no physical claims", () => {
    for (const k of KINDS) {
      expect(physicalClaims(whyFallback(k)), `why ${k}`).toEqual([]);
      expect(physicalClaims(rememberFallback(k)), `remember ${k}`).toEqual([]);
    }
    expect(whyFallback("subquery")).not.toMatch(/runs first/i);
  });
  it("sqlSteps lists FROM before its joins and does not say WITH runs first", () => {
    const steps = sqlSteps("WITH t AS (SELECT 1 AS x) SELECT a.x FROM t a JOIN t b ON b.x = a.x");
    expect(steps.findIndex((s) => s.startsWith("FROM"))).toBeLessThan(steps.findIndex((s) => /^JOIN/.test(s)));
    for (const s of steps) expect(physicalClaims(s), s).toEqual([]);
  });
  it("GROUP BY ordinals and aliases are worded by the expression they name (never 'the same 1')", () => {
    expect(groupKeyMeaning("1", "country, COUNT(*) AS n", ["customer_id", "country"])).toEqual({ written: "1", meant: "country", resolved: true });
    expect(groupKeyMeaning("1, 2", "DISTINCT c.country, date_trunc('month', o.order_date) AS m, COUNT(*)", undefined).meant).toBe("c.country, date_trunc('month', o.order_date)");
    expect(groupKeyMeaning("yr", "EXTRACT(year FROM order_date) AS yr, COUNT(*)", ["order_id", "order_date"]).meant).toBe("EXTRACT(year FROM order_date)");
    // An input column of the same name wins over the alias (PostgreSQL's rule); without the input columns it cannot be proven.
    expect(groupKeyMeaning("country", "city AS country, COUNT(*)", ["city", "country"]).resolved).toBe(false);
    expect(groupKeyMeaning("yr", "EXTRACT(year FROM order_date) AS yr", undefined).resolved).toBe(false);
    expect(groupKeyMeaning("country", "country, COUNT(*)", ["country"]).resolved).toBe(false);
    expect(sqlSteps("SELECT country, COUNT(*) AS n FROM customers GROUP BY 1 ORDER BY n DESC").join(" ")).toMatch(/GROUP BY 1 \(country\): forms groups/);
    expect(rememberFallback("select")).not.toMatch(/GROUP BY cannot/);
  });
  it("sqlSteps describes DISTINCT ON by its key, plain DISTINCT by whole rows", () => {
    expect(sqlSteps("SELECT DISTINCT ON (customer_id) customer_id, order_id FROM orders ORDER BY customer_id, order_date DESC").join(" ")).toMatch(/DISTINCT ON \(customer_id\): keeps one row per distinct ON key, the first of each key in the ORDER BY order/);
    expect(sqlSteps("SELECT DISTINCT country FROM customers").join(" ")).toMatch(/DISTINCT removes duplicate output rows/);
  });
});

describe("teach cards on real runs", () => {
  let run: Run;
  beforeAll(async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    run = (sql) => execute(pg as unknown as SqlDb, sql);
  }, 60_000);

  for (const [name, sql] of [["q207 NOT EXISTS", Q207_SQL.replace(/;$/, "")], ["C08 correlated scalar", C08_SQL], ["q16 uncorrelated scalar in HAVING", Q16]] as const) {
    it(`${name}: no card states a physical execution fact`, async () => {
      const viz = await visualize(sql, run);
      const trace = await traceRows(sql, run, viz);
      const cards = teachSteps(viz, trace);
      expect(cards.length).toBeGreaterThan(0);
      for (const c of cards) for (const t of [c.operation, c.what, c.changed, c.why, c.remember, ...c.notes]) expect(physicalClaims(t), t).toEqual([]);
      const text = cards.flatMap((c) => [c.what, ...c.notes]).join(" ");
      if (name !== "q16 uncorrelated scalar in HAVING") expect(text).toMatch(/correlated subquery.*Logically, it is evaluated once per outer row/);
      else expect(text).toMatch(/does not depend on the outer row/);
    });
  }

  for (const [sql, head, same] of [
    ["SELECT country, COUNT(*) AS n FROM customers GROUP BY 1 ORDER BY n DESC", "GROUP BY 1 (country)", "country"],
    ["SELECT EXTRACT(year FROM order_date) AS yr, COUNT(*) AS n FROM orders GROUP BY yr", "GROUP BY yr (EXTRACT(year FROM order_date))", "EXTRACT(year FROM order_date)"],
    ["SELECT city AS country, COUNT(*) AS n FROM customers GROUP BY country", "GROUP BY country", "country"],
  ] as const) {
    it(`group card names what the key means: ${head}`, async () => {
      const viz = await visualize(sql, run);
      const card = teachSteps(viz, await traceRows(sql, run, viz)).find((c) => c.kind === "group");
      expect(card, "group card").toBeDefined();
      expect(card!.operation.endsWith(`: ${head}: rows with the same ${same} fall into one group.`), card!.operation).toBe(true);
      expect(card!.what).toMatch(new RegExp(`gather into \\d+ groups by ${same.replace(/[()]/g, "\\$&")}\\.`));
      expect([card!.operation, card!.what, ...card!.notes].join(" ")).not.toMatch(/same 1\b|by 1\.|same yr\b/);
    });
  }

  it("DISTINCT ON: the card says one row per ON key (first in ORDER BY), not identical rows", async () => {
    const sql = "SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date FROM orders ORDER BY customer_id, order_date DESC, order_id";
    const viz = await visualize(sql, run);
    const card = teachSteps(viz, await traceRows(sql, run, viz)).find((c) => c.kind === "distinct");
    expect(card, "distinct card").toBeDefined();
    const text = [card!.operation, card!.what, card!.why, card!.remember, ...card!.notes].join(" ");
    expect(text).toMatch(/one row per distinct ON key/);
    expect(text).toMatch(/first of each key in the ORDER BY order/);
    expect(text).not.toMatch(/identical|every selected column|each different combination of the output columns/i);
    const pv = await visualize("SELECT DISTINCT country FROM customers", run);
    const plain = teachSteps(pv, await traceRows("SELECT DISTINCT country FROM customers", run, pv)).find((c) => c.kind === "distinct")!;
    expect(plain.what).toMatch(/each different combination of the output columns/);
  });

  it("verdict counts of 1 read 'gives' (q18-style NULL row)", async () => {
    const viz = await visualize("SELECT order_id FROM orders WHERE order_id = 10248", run);
    const trace = await traceRows("SELECT order_id FROM orders WHERE order_id = 10248", run, viz);
    const where = teachSteps(viz, trace).find((c) => c.label === "WHERE")!;
    expect(where.what).toMatch(/1 row gives true, \d+ give false/);
  });
});
