// @vitest-environment node
/**
 * Legacy clause splitter (src/site/lib/sqlClauses.ts), still called by visualize.ts, rowTrace, windows, aggregate, tutor and sqlAst:
 * audit regressions B-14 (window calls with nested parentheses / named windows) and B-15 (DISTINCT ON).
 */
import { describe, expect, it } from "vitest";
import { buildQuery, parseSelect } from "../site/lib/sqlClauses";

describe("legacy sqlClauses: B-14 window detection", () => {
  it("nested parentheses in the arguments and in the OVER spec", () => {
    const p = parseSelect("SELECT order_id, SUM(ROUND(freight * (1 - 0.1), 2)) OVER (PARTITION BY date_trunc('month', order_date) ORDER BY order_id) AS s FROM orders");
    expect(p.windows).toEqual(["SUM() OVER (PARTITION BY date_trunc('month', order_date) ORDER BY order_id)"]);
  });
  it("FILTER before OVER, named window expanded from WINDOW, plain calls kept in order", () => {
    const p = parseSelect("SELECT COUNT(*) FILTER (WHERE freight > 10) OVER (PARTITION BY customer_id), RANK() OVER w, ROW_NUMBER() OVER () FROM orders WINDOW w AS (ORDER BY freight DESC)");
    expect(p.windows).toEqual(["COUNT() OVER (PARTITION BY customer_id)", "RANK() OVER (ORDER BY freight DESC)", "ROW_NUMBER() OVER ()"]);
  });
  it("no window call: none reported (OVER inside a string is not a call)", () => {
    expect(parseSelect("SELECT 'sum(x) over (y)' AS t, SUM(freight) FROM orders").windows).toEqual([]);
  });
});

describe("legacy sqlClauses: B-15 DISTINCT ON", () => {
  const sql = "SELECT DISTINCT ON (customer_id, date_trunc('month', order_date)) customer_id, order_date FROM orders ORDER BY customer_id, date_trunc('month', order_date), order_date DESC";
  it("keys are taken out of the SELECT list", () => {
    const p = parseSelect(sql);
    expect(p.distinct).toBe(true);
    expect(p.distinctOn).toBe("(customer_id, date_trunc('month', order_date))");
    expect(p.clauses.select).toBe("customer_id, order_date");
  });
  it("buildQuery: DISTINCT becomes the query's DISTINCT ON, with its ORDER BY so the kept rows match", () => {
    const p = parseSelect(sql);
    const q = buildQuery(p, { select: `DISTINCT ${p.clauses.select}`, from: p.clauses.from });
    expect(q).toBe("SELECT DISTINCT ON (customer_id, date_trunc('month', order_date)) customer_id, order_date\nFROM orders\nORDER BY customer_id, date_trunc('month', order_date), order_date DESC");
    expect(buildQuery(p, { select: p.clauses.select!, from: p.clauses.from })).toBe("SELECT customer_id, order_date\nFROM orders");
    expect(buildQuery(p, { select: `DISTINCT ${p.clauses.select}`, from: p.clauses.from, orderBy: "1" })).toMatch(/^SELECT DISTINCT ON [\s\S]*\nORDER BY 1$/);
  });
  it("plain DISTINCT is unchanged", () => {
    const p = parseSelect("SELECT DISTINCT country FROM customers");
    expect([p.distinct, p.distinctOn, p.clauses.select]).toEqual([true, undefined, "country"]);
    expect(buildQuery(p, { select: `DISTINCT ${p.clauses.select}`, from: p.clauses.from })).toBe("SELECT DISTINCT country\nFROM customers");
  });
});

describe("legacy sqlAst: data-changing statements (F3-03)", () => {
  it("reads a DELETE / UPDATE from the syntax tree without a raw JavaScript error", async () => {
    const { analyze } = await import("../site/lib/sqlAst");
    for (const sql of ["DELETE FROM orders WHERE order_id = 10248", "UPDATE products SET unit_price = unit_price * 1.1 WHERE product_id = 1"]) {
      const s = await analyze(sql);
      expect(s.parseError ?? "").not.toMatch(/iterable|Symbol|undefined|TypeError/);
      expect(s.source).toBe("ast");
    }
  });
});
