import { describe, expect, it } from "vitest";
import { formatStandardSql } from "../utils/formatSql";
import src from "../utils/formatSql.ts?raw";

const tokens = (s: string) => s.replace(/([(),])/g, " $1 ").replace(/\s+/g, " ").toLowerCase().split(/[\s,]+/).filter(Boolean);

describe("formatter: PostgreSQL dialect only, nested queries laid out at their depth (S16)", () => {
  it("imports only sql-formatter's postgresql dialect", () => {
    expect(src).toMatch(/import \{ formatDialect, postgresql \} from "sql-formatter"/);
    expect(src).not.toMatch(/\bformat\(/);
  });
  it("lays out CTE bodies, scalar and IN subqueries as river blocks (intentional change, accepted in S16)", () => {
    const out = formatStandardSql("with rev as (select o.order_id, sum(od.unit_price*od.quantity) total from orders o join order_details od on od.order_id=o.order_id group by o.order_id) select r.order_id, (select count(*) from rev) n from rev r where r.order_id in (select order_id from rev) order by 2 desc limit 5;");
    expect(out).toBe([
      "WITH rev AS (",
      "       SELECT o.order_id,",
      "              SUM(od.unit_price * od.quantity) total",
      "       FROM orders o",
      "       JOIN order_details od ON od.order_id = o.order_id",
      "       GROUP BY o.order_id",
      "     )",
      "SELECT r.order_id,",
      "       (",
      "         SELECT COUNT(*)",
      "         FROM rev",
      "       ) n",
      "FROM rev r",
      "WHERE r.order_id IN (",
      "        SELECT order_id",
      "        FROM rev",
      "      )",
      "ORDER BY 2 DESC",
      "LIMIT 5;",
    ].join("\n"));
  });
  it("never changes tokens or their order (window, CASE, set operations, FILTER)", () => {
    for (const sql of [
      "SELECT category_id, product_name, RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rk FROM products",
      "SELECT CASE WHEN freight > 100 THEN 'high' ELSE 'low' END AS band, COUNT(*) FILTER (WHERE ship_country = 'USA') FROM orders GROUP BY 1",
      "SELECT city FROM customers INTERSECT SELECT city FROM suppliers EXCEPT SELECT city FROM employees",
    ]) expect(tokens(formatStandardSql(sql))).toEqual(tokens(sql));
  });
  it("throws on SQL it cannot read (the editor then leaves the text unchanged)", () => {
    expect(() => formatStandardSql("select from where (")).toThrow();
  });
});
