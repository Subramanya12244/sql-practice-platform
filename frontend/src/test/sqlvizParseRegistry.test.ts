// @vitest-environment node
/**
 * Backs every entry of the supported-syntax registry (src/site/lib/sqlviz/registry.ts): one probe query per feature.
 * For each probe the analyzer (libpg-query backend) must detect the feature, and the analysis status must match the entry's level:
 * full -> ok, structure-only -> partial, unsupported -> unsupported. Probes use only that one feature plus full features.
 * "tested" here means structure detection and the support verdict; whether C's stages execute a full feature is tested in C's suites.
 */
import { describe, expect, it } from "vitest";
import { analyzeSql } from "../site/lib/sqlviz/analyze";
import { SYNTAX_REGISTRY } from "../site/lib/sqlviz/registry";
import type { SchemaCatalog, SyntaxFeatureId } from "../site/lib/sqlviz/types";

/** Test fixture only (GROUP BY alias resolution needs known input columns, as PostgreSQL resolves input columns first). */
const ORDERS_SCHEMA: SchemaCatalog = { version: "test-orders", tables: [{ name: "orders", columns: [{ name: "order_id", type: "integer" }, { name: "customer_id", type: "text" }, { name: "freight", type: "numeric" }] }] };
const WITH_SCHEMA: Partial<Record<SyntaxFeatureId, SchemaCatalog>> = { "group-by-alias": ORDERS_SCHEMA };

const PROBES: Record<SyntaxFeatureId, string> = {
  "select": "SELECT order_id FROM orders",
  "values": "VALUES (1, 'a'), (2, 'b')",
  "table-stmt": "TABLE orders",
  "cte": "WITH big AS (SELECT * FROM orders WHERE freight > 100) SELECT * FROM big",
  "cte-multiple": "WITH a AS (SELECT * FROM orders), b AS (SELECT * FROM customers) SELECT * FROM a, b",
  "cte-chained": "WITH a AS (SELECT * FROM orders), b AS (SELECT * FROM a) SELECT * FROM b",
  "cte-recursive": "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5) SELECT i FROM n",
  "cte-materialized": "WITH a AS MATERIALIZED (SELECT * FROM orders) SELECT * FROM a",
  "cte-nested": "SELECT * FROM (WITH a AS (SELECT * FROM orders) SELECT * FROM a) t",
  "cte-search-cycle": "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5) SEARCH DEPTH FIRST BY i SET ord SELECT i FROM n",
  "cte-data-modifying": "WITH d AS (DELETE FROM orders WHERE freight < 0 RETURNING *) SELECT * FROM d",
  "subquery-scalar": "SELECT order_id, (SELECT MAX(freight) FROM orders) AS m FROM orders",
  "subquery-in": "SELECT * FROM orders WHERE customer_id IN (SELECT customer_id FROM customers)",
  "subquery-not-in": "SELECT * FROM orders WHERE customer_id NOT IN (SELECT customer_id FROM customers)",
  "subquery-exists": "SELECT * FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)",
  "subquery-not-exists": "SELECT * FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)",
  "subquery-any-all": "SELECT * FROM products WHERE unit_price > ALL (SELECT unit_price FROM products WHERE category_id = 1)",
  "subquery-correlated": "SELECT * FROM orders o WHERE freight > (SELECT AVG(freight) FROM orders i WHERE i.customer_id = o.customer_id)",
  "subquery-from": "SELECT * FROM (SELECT customer_id FROM orders) t",
  "subquery-nested": "SELECT * FROM orders WHERE customer_id IN (SELECT customer_id FROM customers WHERE country IN (SELECT country FROM suppliers))",
  "lateral": "SELECT c.customer_id, t.order_id FROM customers c CROSS JOIN LATERAL (SELECT o.order_id FROM orders o WHERE o.customer_id = c.customer_id LIMIT 1) t",
  "join-inner": "SELECT * FROM orders o INNER JOIN customers c ON c.customer_id = o.customer_id",
  "join-left": "SELECT * FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id",
  "join-right": "SELECT * FROM orders o RIGHT JOIN customers c ON c.customer_id = o.customer_id",
  "join-full": "SELECT * FROM orders o FULL JOIN customers c ON c.customer_id = o.customer_id",
  "join-cross": "SELECT * FROM shippers CROSS JOIN categories",
  "join-comma": "SELECT * FROM shippers, categories",
  "join-natural": "SELECT * FROM orders NATURAL JOIN order_details",
  "join-using": "SELECT * FROM orders JOIN order_details USING (order_id)",
  "join-self": "SELECT e.first_name, m.first_name FROM employees e JOIN employees m ON m.employee_id = e.reports_to",
  "join-multi-condition": "SELECT * FROM orders o JOIN order_details d ON d.order_id = o.order_id AND d.quantity > 10",
  "join-parenthesised": "SELECT * FROM orders o JOIN (order_details d JOIN products p ON p.product_id = d.product_id) ON d.order_id = o.order_id",
  "where": "SELECT * FROM orders WHERE freight > 10",
  "group-by": "SELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id",
  "group-by-implicit": "SELECT COUNT(*) FROM orders",
  "group-by-ordinal": "SELECT customer_id, COUNT(*) FROM orders GROUP BY 1",
  "group-by-alias": "SELECT customer_id AS c, COUNT(*) FROM orders GROUP BY c",
  "grouping-sets": "SELECT customer_id, employee_id, COUNT(*) FROM orders GROUP BY GROUPING SETS ((customer_id), (employee_id))",
  "rollup": "SELECT customer_id, employee_id, COUNT(*) FROM orders GROUP BY ROLLUP (customer_id, employee_id)",
  "cube": "SELECT customer_id, employee_id, COUNT(*) FROM orders GROUP BY CUBE (customer_id, employee_id)",
  "having": "SELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id HAVING COUNT(*) > 5",
  "aggregate": "SELECT SUM(freight) FROM orders",
  "aggregate-distinct": "SELECT COUNT(DISTINCT customer_id) FROM orders",
  "aggregate-filter": "SELECT COUNT(*) FILTER (WHERE freight > 100) FROM orders",
  "aggregate-ordered": "SELECT string_agg(company_name, ', ' ORDER BY company_name) FROM shippers",
  "within-group": "SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY freight) FROM orders",
  "case": "SELECT CASE WHEN freight > 100 THEN 'high' ELSE 'low' END FROM orders",
  "case-nested": "SELECT CASE WHEN freight > 100 THEN CASE WHEN freight > 500 THEN 'very high' ELSE 'high' END ELSE 'low' END FROM orders",
  "cast": "SELECT freight::int FROM orders",
  "window": "SELECT order_id, ROW_NUMBER() OVER () FROM orders",
  "window-partition": "SELECT order_id, COUNT(*) OVER (PARTITION BY customer_id) FROM orders",
  "window-order": "SELECT order_id, RANK() OVER (ORDER BY freight DESC) FROM orders",
  "window-frame": "SELECT order_id, SUM(freight) OVER (ORDER BY order_date ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) FROM orders",
  "window-frame-exclude": "SELECT order_id, SUM(freight) OVER (ORDER BY order_date ROWS BETWEEN 2 PRECEDING AND CURRENT ROW EXCLUDE CURRENT ROW) FROM orders",
  "window-named": "SELECT order_id, RANK() OVER w FROM orders WINDOW w AS (PARTITION BY customer_id ORDER BY freight DESC)",
  "distinct": "SELECT DISTINCT country FROM customers",
  "distinct-on": "SELECT DISTINCT ON (customer_id) customer_id, order_date FROM orders ORDER BY customer_id, order_date DESC",
  "union": "SELECT city FROM customers UNION SELECT city FROM suppliers",
  "union-all": "SELECT city FROM customers UNION ALL SELECT city FROM suppliers",
  "intersect": "SELECT city FROM customers INTERSECT SELECT city FROM suppliers",
  "except": "SELECT city FROM customers EXCEPT SELECT city FROM suppliers",
  "setop-mixed": "SELECT city FROM customers UNION SELECT city FROM suppliers EXCEPT SELECT city FROM employees",
  "setop-parenthesised": "SELECT city FROM customers UNION (SELECT city FROM suppliers EXCEPT SELECT city FROM employees)",
  "setop-tail": "SELECT city FROM customers UNION SELECT city FROM suppliers ORDER BY city",
  "order-by": "SELECT * FROM orders ORDER BY freight DESC",
  "limit": "SELECT * FROM orders LIMIT 5",
  "offset": "SELECT * FROM orders OFFSET 5",
  "fetch": "SELECT * FROM orders ORDER BY freight FETCH FIRST 5 ROWS ONLY",
  "fetch-with-ties": "SELECT * FROM orders ORDER BY freight FETCH FIRST 5 ROWS WITH TIES",
  "locking": "SELECT * FROM orders FOR UPDATE",
  "set-returning-function": "SELECT * FROM generate_series(1, 3) AS g",
  "volatile-function": "SELECT order_id, random() FROM orders",
  "dml": "UPDATE orders SET freight = 0",
  "ddl": "CREATE TABLE t (a int)",
  "utility": "SET search_path = public",
};

const EXPECTED_STATUS = { full: "ok", "structure-only": "partial", "explain-only": "partial", unsupported: "unsupported" } as const;

describe("sqlviz supported-syntax registry", () => {
  it("has a probe for every entry, and every entry names this test", () => {
    expect(Object.keys(PROBES).sort()).toEqual(Object.keys(SYNTAX_REGISTRY).sort());
    for (const f of Object.values(SYNTAX_REGISTRY)) expect(f.test).toBe("src/test/sqlvizParseRegistry.test.ts");
  });

  it("status matches level: tested = full, partial = structure-only, unsupported = unsupported", () => {
    for (const f of Object.values(SYNTAX_REGISTRY)) {
      const want = f.level === "full" ? "tested" : f.level === "unsupported" ? "unsupported" : "partial";
      expect(f.status, f.id).toBe(want);
      if (f.level !== "full") expect(f.note, `${f.id} explains its limit`).toBeTruthy();
    }
  });

  for (const f of Object.values(SYNTAX_REGISTRY)) {
    it(`${f.id} (${f.level})`, async () => {
      const sql = PROBES[f.id];
      const a = await analyzeSql(sql, WITH_SCHEMA[f.id] ? { schema: WITH_SCHEMA[f.id] } : {});
      expect(a.backend).toBe("libpg-query");
      const found = a.features.filter((u) => u.feature === f.id);
      expect(found.length, `${f.id} detected in: ${sql}; got ${a.features.map((u) => u.feature).join(", ")}`).toBeGreaterThan(0);
      for (const u of found) {
        expect(u.range.start).toBeGreaterThanOrEqual(0);
        expect(u.range.end).toBeLessThanOrEqual(sql.length);
      }
      expect(a.status, `status for ${f.id}; fallbacks: ${a.fallbacks.map((x) => x.message).join(" | ")}`).toBe(EXPECTED_STATUS[f.level]);
      if (f.level !== "full") expect(a.fallbacks.length, `${f.id} gives the learner a reason`).toBeGreaterThan(0);
    });
  }
});
