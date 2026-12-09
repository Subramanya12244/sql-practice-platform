/**
 * Ground truth for the SQL editor and visualizer upgrade: docs/sqlviz-audit/F_CASES.md as data (owner: agent F).
 * The owner's 20 required queries (C01–C20), extra constructs (X), malformed (M) and unsupported or edge (U) queries.
 * EXPECTED is what real PostgreSQL (PGlite, the site's own northwind.sql / datasets/hr.sql) returned through the app's execute()
 * on 2026-12-07; sqlvizCasesGroundTruth.test.ts re-runs every query and fails if the data or the runner drift.
 * STRUCTURE is the block model each query must produce (checked against agent B's analyzeSql in sqlvizCasesAnalyze.test.ts).
 * Not a test file itself (no .test. in the name), so vitest only runs it through the suites that import it.
 */
export type Order = { keys: string[] } | "unordered" | "volatile" | "error";
export interface Case {
  id: string;
  title: string;
  dataset: "northwind" | "hr" | "sales";
  sql: string;
  structure: string;
  order: Order;
  /** Extra verification queries run on the same database; each must return one row whose first cell is true. */
  checks?: { what: string; sql: string }[];
  /** Optional JS check on the result. */
  verify?: { what: string; fn: (cols: string[], rows: unknown[][]) => boolean }[];
}

const NW_LINE = "unit_price * quantity * (1 - discount)";

export const CASES: Case[] = [
  {
    id: "C01", title: "Basic SELECT with WHERE and ORDER BY", dataset: "northwind",
    sql: `SELECT product_id, product_name, unit_price, units_in_stock
FROM products
WHERE unit_price > 40 AND discontinued = false
ORDER BY unit_price DESC, product_id`,
    structure: "1 block (main SELECT). FROM products -> WHERE (2 predicates, AND) -> SELECT 4 columns -> ORDER BY 2 keys. No joins, CTEs or subqueries.",
    order: { keys: ["unit_price", "product_id"] },
    checks: [{ what: "WHERE removes rows (some products are > 40 but discontinued, or <= 40)", sql: "SELECT (SELECT count(*) FROM products) > (SELECT count(*) FROM products WHERE unit_price > 40 AND discontinued = false)" },
      { what: "the discontinued predicate itself removes at least one row priced > 40", sql: "SELECT count(*) > 0 FROM products WHERE unit_price > 40 AND discontinued" }],
  },
  {
    id: "C02", title: "INNER JOIN with multiple conditions", dataset: "northwind",
    sql: `SELECT d.order_id, p.product_id, p.product_name, d.unit_price AS sold_price, p.unit_price AS list_price, d.quantity
FROM order_details d
JOIN products p ON p.product_id = d.product_id AND d.unit_price < p.unit_price
ORDER BY d.order_id, p.product_id`,
    structure: "1 block. FROM order_details d INNER JOIN products p ON (equality p.product_id = d.product_id AND inequality d.unit_price < p.unit_price). The second ON condition is a non-equi filter inside the join: of 250 equi-matched pairs only 7 survive. ORDER BY 2 keys (PK of order_details, unique).",
    order: { keys: ["order_id", "product_id"] },
    checks: [{ what: "the equality alone matches every detail row (250); the extra ON condition cuts it down", sql: "SELECT (SELECT count(*) FROM order_details d JOIN products p ON p.product_id = d.product_id) = 250" }],
  },
  {
    id: "C03", title: "LEFT JOIN with unmatched rows", dataset: "northwind",
    sql: `SELECT c.customer_id, c.company_name, c.country, o.order_id, o.order_date
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE c.country IN ('France', 'Spain')
ORDER BY c.customer_id, o.order_id`,
    structure: "1 block. FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id -> WHERE on the preserved (left) side -> ORDER BY. FISSA (Spain) and PARIS (France) have no orders: two NULL-padded rows.",
    order: { keys: ["customer_id", "order_id"] },
    verify: [{ what: "exactly 2 unmatched (NULL-padded) rows: FISSA and PARIS", fn: (c, r) => { const u = r.filter((x) => x[c.indexOf("order_id")] === null).map((x) => x[0]); return u.length === 2 && u.includes("FISSA") && u.includes("PARIS"); } },
      { what: "matched rows also present", fn: (c, r) => r.some((x) => x[c.indexOf("order_id")] !== null) }],
  },
  {
    id: "C04", title: "GROUP BY with HAVING", dataset: "northwind",
    sql: `SELECT c.country, COUNT(*) AS orders, SUM(o.freight) AS total_freight
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
GROUP BY c.country
HAVING COUNT(*) >= 5
ORDER BY orders DESC, c.country`,
    structure: "1 block. FROM orders JOIN customers -> GROUP BY country -> HAVING COUNT(*) >= 5 (removes groups) -> SELECT with COUNT and SUM -> ORDER BY aggregate DESC, country.",
    order: { keys: ["orders", "country"] },
    checks: [{ what: "HAVING removes groups (more countries before HAVING than after)", sql: "SELECT count(*) > 7 FROM (SELECT c.country FROM orders o JOIN customers c ON c.customer_id = o.customer_id GROUP BY c.country) g" }],
  },
  {
    id: "C05", title: "Scalar subquery in SELECT", dataset: "northwind",
    sql: `SELECT product_id, product_name, unit_price,
       ROUND((SELECT AVG(unit_price) FROM products), 2) AS avg_price,
       ROUND(unit_price - (SELECT AVG(unit_price) FROM products), 2) AS diff_from_avg
FROM products
WHERE category_id = 1
ORDER BY unit_price DESC, product_id`,
    structure: "2 distinct uncorrelated scalar subqueries in the SELECT list (same text twice; each returns 1 row x 1 column, the overall AVG 28.87) + main block over products WHERE category_id = 1. Not correlated: each subquery's value is the same for every outer row.",
    order: { keys: ["unit_price", "product_id"] },
    verify: [{ what: "avg_price is constant across rows (uncorrelated)", fn: (c, r) => new Set(r.map((x) => String(x[c.indexOf("avg_price")]))).size === 1 },
      { what: "diff_from_avg has both signs", fn: (c, r) => r.some((x) => Number(x[c.indexOf("diff_from_avg")]) > 0) && r.some((x) => Number(x[c.indexOf("diff_from_avg")]) < 0) }],
  },
  {
    id: "C06", title: "IN subquery in WHERE", dataset: "northwind",
    sql: `SELECT customer_id, company_name, country
FROM customers
WHERE customer_id IN (SELECT customer_id FROM orders WHERE ship_via = 3 AND freight > 100)
ORDER BY customer_id`,
    structure: "Main block over customers + 1 uncorrelated IN subquery (orders filtered by ship_via and freight). The subquery's customer_id list can contain duplicates; IN is a semi-join so each customer appears once.",
    order: { keys: ["customer_id"] },
    checks: [{ what: "the subquery returns at least as many rows as the result (duplicates collapse) and fewer than all customers", sql: "SELECT (SELECT count(*) FROM orders WHERE ship_via = 3 AND freight > 100) >= (SELECT count(DISTINCT customer_id) FROM orders WHERE ship_via = 3 AND freight > 100) AND (SELECT count(DISTINCT customer_id) FROM orders WHERE ship_via = 3 AND freight > 100) < 91" }],
  },
  {
    id: "C07", title: "EXISTS and NOT EXISTS", dataset: "northwind",
    sql: `SELECT c.customer_id, c.company_name,
       EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.order_date >= DATE '1998-01-01') AS ordered_in_1998,
       NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id) AS never_ordered
FROM customers c
WHERE c.country IN ('France', 'Spain')
ORDER BY c.customer_id`,
    structure: "Main block over customers + 2 correlated subqueries used as boolean expressions in the SELECT list: EXISTS (correlated on c.customer_id, extra date filter) and NOT EXISTS (correlated on c.customer_id). Both evaluate per outer row; both produce true and false.",
    order: { keys: ["customer_id"] },
    verify: [{ what: "ordered_in_1998 has true and false", fn: (c, r) => { const i = c.indexOf("ordered_in_1998"); return r.some((x) => x[i] === true) && r.some((x) => x[i] === false); } },
      { what: "never_ordered has true and false", fn: (c, r) => { const i = c.indexOf("never_ordered"); return r.some((x) => x[i] === true) && r.some((x) => x[i] === false); } }],
  },
  {
    id: "C08", title: "Correlated subquery", dataset: "northwind",
    sql: `SELECT p.product_id, p.product_name, p.category_id, p.unit_price
FROM products p
WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id)
ORDER BY p.category_id, p.unit_price DESC, p.product_id`,
    structure: "Main block over products p + 1 correlated scalar subquery in WHERE (products p2, correlated on p2.category_id = p.category_id). Its value differs per outer row's category (8 distinct values).",
    order: { keys: ["category_id", "unit_price", "product_id"] },
    checks: [{ what: "the correlated value really varies: 8 different category averages", sql: "SELECT count(DISTINCT a) = 8 FROM (SELECT AVG(unit_price) a FROM products GROUP BY category_id) x" },
      { what: "result is not the same as comparing to the global average", sql: "SELECT (SELECT count(*) FROM products WHERE unit_price > (SELECT AVG(unit_price) FROM products)) <> (SELECT count(*) FROM products p WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id))" }],
  },
  {
    id: "C09", title: "Subquery nested in another subquery", dataset: "northwind",
    sql: `SELECT customer_id, company_name, country
FROM customers
WHERE customer_id IN (
  SELECT o.customer_id FROM orders o
  WHERE o.order_id IN (
    SELECT d.order_id FROM order_details d
    WHERE d.product_id IN (
      SELECT p.product_id FROM products p
      WHERE p.category_id = (SELECT category_id FROM categories WHERE category_name = 'Seafood')
    )
  )
)
ORDER BY customer_id`,
    structure: "5 blocks, nesting depth 4: main (customers) <- IN (orders) <- IN (order_details) <- IN (products) <- scalar = (categories). All uncorrelated; each inner result feeds the next outer predicate.",
    order: { keys: ["customer_id"] },
    checks: [{ what: "equals an independent JOIN formulation", sql: "SELECT count(*) = (SELECT count(DISTINCT o.customer_id) FROM orders o JOIN order_details d ON d.order_id = o.order_id JOIN products p ON p.product_id = d.product_id JOIN categories c ON c.category_id = p.category_id WHERE c.category_name = 'Seafood') FROM customers WHERE customer_id IN (SELECT o.customer_id FROM orders o WHERE o.order_id IN (SELECT d.order_id FROM order_details d WHERE d.product_id IN (SELECT p.product_id FROM products p WHERE p.category_id = 8)))" }],
  },
  {
    id: "C10", title: "Subquery in FROM (derived table)", dataset: "northwind",
    sql: `SELECT t.country, t.total_orders, t.total_freight, ROUND(t.total_freight / t.total_orders, 2) AS avg_freight
FROM (
  SELECT c.country, COUNT(*) AS total_orders, SUM(o.freight) AS total_freight
  FROM orders o
  JOIN customers c ON c.customer_id = o.customer_id
  GROUP BY c.country
) AS t
WHERE t.total_orders > 3
ORDER BY t.total_freight DESC, t.country`,
    structure: "2 blocks: derived table t (orders JOIN customers GROUP BY country) inside FROM; outer block filters t (WHERE on an aggregate column of t), computes avg, orders. Uncorrelated; t must be computed before the outer WHERE.",
    order: { keys: ["total_freight", "country"] },
  },
  {
    id: "C11", title: "Single CTE", dataset: "northwind",
    sql: `WITH expensive AS (
  SELECT product_id, product_name, unit_price, category_id
  FROM products
  WHERE unit_price > 30
)
SELECT e.product_name, e.unit_price, e.category_id
FROM expensive e
WHERE e.category_id IN (1, 2, 3, 4)
ORDER BY e.unit_price DESC, e.product_name`,
    structure: "1 CTE (expensive: products WHERE unit_price > 30) + main block reading it once with a further filter. CTE dependencies: main -> expensive -> products.",
    order: { keys: ["unit_price", "product_name"] },
    checks: [{ what: "the main WHERE removes some CTE rows", sql: "SELECT count(*) > 0 FROM products WHERE unit_price > 30 AND category_id NOT IN (1, 2, 3, 4)" }],
  },
  {
    id: "C12", title: "Multiple dependent CTEs", dataset: "northwind",
    sql: `WITH line AS (
  SELECT order_id, product_id, ${NW_LINE} AS amount
  FROM order_details
),
order_totals AS (
  SELECT order_id, SUM(amount) AS total
  FROM line
  GROUP BY order_id
),
big_orders AS (
  SELECT order_id, total
  FROM order_totals
  WHERE total > (SELECT AVG(total) FROM order_totals)
)
SELECT order_id, ROUND(total::numeric, 2) AS total
FROM big_orders
ORDER BY total DESC, order_id
LIMIT 10`,
    structure: "3 CTEs in a chain: line (order_details) <- order_totals (GROUP BY over line) <- big_orders (reads order_totals twice: FROM and an uncorrelated scalar subquery AVG). Main block reads big_orders, ORDER BY + LIMIT 10. Dependency graph: main -> big_orders -> order_totals -> line -> order_details.",
    order: { keys: ["total", "order_id"] },
    checks: [{ what: "LIMIT cuts the result: big_orders has more than 10 rows", sql: `SELECT count(*) > 10 FROM (SELECT order_id, SUM(${NW_LINE}) t FROM order_details GROUP BY order_id) x WHERE t > (SELECT AVG(t) FROM (SELECT SUM(${NW_LINE}) t FROM order_details GROUP BY order_id) y)` }],
  },
  {
    id: "C13", title: "CTE with a JOIN", dataset: "northwind",
    sql: `WITH german AS (
  SELECT customer_id, company_name
  FROM customers
  WHERE country = 'Germany'
)
SELECT g.company_name, o.order_id, o.order_date, e.last_name AS employee
FROM german g
JOIN orders o ON o.customer_id = g.customer_id
JOIN employees e ON e.employee_id = o.employee_id
ORDER BY o.order_date, o.order_id`,
    structure: "1 CTE (german: customers WHERE country = 'Germany') + main block joining the CTE to orders and employees (2 inner joins). Dependencies: main -> german -> customers; main -> orders, employees.",
    order: { keys: ["order_date", "order_id"] },
  },
  {
    id: "C14", title: "CTE with aggregation", dataset: "northwind",
    sql: `WITH category_stats AS (
  SELECT category_id, COUNT(*) AS n_products, ROUND(AVG(unit_price), 2) AS avg_price, SUM(units_in_stock) AS stock
  FROM products
  GROUP BY category_id
)
SELECT c.category_name, s.n_products, s.avg_price, s.stock
FROM category_stats s
JOIN categories c ON c.category_id = s.category_id
WHERE s.n_products >= 8
ORDER BY s.avg_price DESC, c.category_name`,
    structure: "1 CTE with GROUP BY and 3 aggregates (COUNT, AVG, SUM) over products; main block joins it to categories and filters on an aggregate column (acts like HAVING). Dependencies: main -> category_stats -> products; main -> categories.",
    order: { keys: ["avg_price", "category_name"] },
    checks: [{ what: "the filter on n_products removes at least one category", sql: "SELECT count(*) < 8 FROM (SELECT category_id FROM products GROUP BY category_id HAVING count(*) >= 8) x" }],
  },
  {
    id: "C15", title: "Window function with PARTITION BY", dataset: "northwind",
    sql: `SELECT category_id, product_id, product_name, unit_price,
       RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank
FROM products
WHERE category_id IN (1, 2)
ORDER BY category_id, price_rank, product_id`,
    structure: "1 block with 1 window function: RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC). 2 partitions (categories 1 and 2). Rank restarts at 1 in each partition.",
    order: { keys: ["category_id", "price_rank", "product_id"] },
    verify: [{ what: "rank restarts: two rows have price_rank 1 (one per partition) or more with ties", fn: (c, r) => r.filter((x) => Number(x[c.indexOf("price_rank")]) === 1).length >= 2 }],
  },
  {
    id: "C16", title: "Multiple window functions", dataset: "northwind",
    sql: `SELECT o.employee_id, o.order_id, o.order_date, o.freight,
       ROW_NUMBER() OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS nth_order,
       SUM(o.freight) OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS running_freight,
       LAG(o.order_date) OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS previous_order_date,
       ROUND(AVG(o.freight) OVER (PARTITION BY o.employee_id), 2) AS employee_avg_freight,
       COUNT(*) OVER () AS all_rows
FROM orders o
WHERE o.employee_id IN (1, 2, 3)
ORDER BY o.employee_id, nth_order`,
    structure: "1 block with 5 window functions over 3 window definitions: (PARTITION BY employee_id ORDER BY order_date, order_id) for ROW_NUMBER, running SUM (default frame RANGE UNBOUNDED PRECEDING..CURRENT ROW) and LAG; (PARTITION BY employee_id) for AVG; () for COUNT over the whole filtered set. 3 partitions.",
    order: { keys: ["employee_id", "nth_order"] },
    verify: [{ what: "LAG is NULL exactly once per partition (3 times)", fn: (c, r) => r.filter((x) => x[c.indexOf("previous_order_date")] === null).length === 3 }],
  },
  {
    id: "C17", title: "CASE with aggregation", dataset: "northwind",
    sql: `SELECT c.category_name,
       COUNT(*) AS products,
       SUM(CASE WHEN p.unit_price < 20 THEN 1 ELSE 0 END) AS budget,
       SUM(CASE WHEN p.unit_price BETWEEN 20 AND 50 THEN 1 ELSE 0 END) AS mid_range,
       SUM(CASE WHEN p.unit_price > 50 THEN 1 ELSE 0 END) AS premium,
       ROUND(AVG(CASE WHEN p.discontinued THEN p.unit_price END), 2) AS avg_discontinued_price
FROM products p
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY c.category_name`,
    structure: "1 block: products JOIN categories -> GROUP BY category_name -> 4 CASE expressions inside aggregates (3 conditional counts via SUM(CASE ... 1 ELSE 0), 1 AVG over CASE without ELSE so non-matching rows are NULL and ignored).",
    order: { keys: ["category_name"] },
    verify: [{ what: "budget + mid_range + premium = products in every row", fn: (c, r) => r.every((x) => Number(x[c.indexOf("budget")]) + Number(x[c.indexOf("mid_range")]) + Number(x[c.indexOf("premium")]) === Number(x[c.indexOf("products")])) },
      { what: "avg_discontinued_price is NULL for at least one category and set for at least one", fn: (c, r) => r.some((x) => x[c.indexOf("avg_discontinued_price")] === null) && r.some((x) => x[c.indexOf("avg_discontinued_price")] !== null) }],
  },
  {
    id: "C18", title: "UNION ALL", dataset: "northwind",
    sql: `SELECT country, 'customer' AS source FROM customers WHERE country IN ('Brazil', 'Italy', 'Japan')
UNION ALL
SELECT country, 'supplier' AS source FROM suppliers WHERE country IN ('Brazil', 'Italy', 'Japan')
ORDER BY country, source`,
    structure: "2 branches combined by UNION ALL (keeps duplicates), then ORDER BY applies to the combined result. Branch 1: customers; branch 2: suppliers. Same column count and compatible types.",
    order: "unordered",
    checks: [{ what: "UNION ALL keeps duplicates: more rows than UNION", sql: "SELECT (SELECT count(*) FROM (SELECT country, 'customer' FROM customers WHERE country IN ('Brazil','Italy','Japan') UNION ALL SELECT country, 'supplier' FROM suppliers WHERE country IN ('Brazil','Italy','Japan')) a) > (SELECT count(*) FROM (SELECT country, 'customer' FROM customers WHERE country IN ('Brazil','Italy','Japan') UNION SELECT country, 'supplier' FROM suppliers WHERE country IN ('Brazil','Italy','Japan')) b)" }],
  },
  {
    id: "C19", title: "Complex: CTEs + JOINs + subqueries + aggregation", dataset: "northwind",
    sql: `WITH order_value AS (
  SELECT o.order_id, o.customer_id, o.employee_id, SUM(d.unit_price * d.quantity * (1 - d.discount)) AS value
  FROM orders o
  JOIN order_details d ON d.order_id = o.order_id
  GROUP BY o.order_id, o.customer_id, o.employee_id
),
customer_value AS (
  SELECT customer_id, COUNT(*) AS orders, SUM(value) AS revenue
  FROM order_value
  GROUP BY customer_id
)
SELECT c.company_name, c.country, cv.orders, ROUND(cv.revenue::numeric, 2) AS revenue,
       (SELECT e.last_name
        FROM order_value ov
        JOIN employees e ON e.employee_id = ov.employee_id
        WHERE ov.customer_id = cv.customer_id
        GROUP BY e.last_name
        ORDER BY SUM(ov.value) DESC, e.last_name
        LIMIT 1) AS top_employee
FROM customer_value cv
JOIN customers c ON c.customer_id = cv.customer_id
WHERE cv.revenue > (SELECT AVG(revenue) FROM customer_value)
  AND c.country IN (SELECT country FROM suppliers)
ORDER BY cv.revenue DESC, c.company_name`,
    structure: "2 CTEs: order_value (orders JOIN order_details GROUP BY order) <- customer_value (GROUP BY customer over order_value). Main block: customer_value JOIN customers; WHERE has an uncorrelated scalar subquery over customer_value (AVG) and an uncorrelated IN subquery over suppliers; SELECT list has a CORRELATED scalar subquery (order_value JOIN employees, correlated on ov.customer_id = cv.customer_id, with GROUP BY, ORDER BY aggregate, LIMIT 1). order_value is referenced twice (customer_value and the correlated subquery); customer_value twice (FROM and the AVG subquery).",
    order: { keys: ["revenue", "company_name"] },
  },
  {
    id: "C20", title: "Complex analytical: window functions + multiple CTEs", dataset: "northwind",
    sql: `WITH monthly AS (
  SELECT date_trunc('month', o.order_date::timestamp)::date AS month, c.country,
         SUM(d.unit_price * d.quantity * (1 - d.discount)) AS revenue
  FROM orders o
  JOIN customers c ON c.customer_id = o.customer_id
  JOIN order_details d ON d.order_id = o.order_id
  GROUP BY 1, 2
),
country_month AS (
  SELECT month, country, revenue,
         RANK() OVER (PARTITION BY month ORDER BY revenue DESC) AS rk,
         SUM(revenue) OVER (PARTITION BY country ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
         LAG(revenue) OVER (PARTITION BY country ORDER BY month) AS prev_revenue
  FROM monthly
),
yearly AS (
  SELECT EXTRACT(YEAR FROM month)::int AS yr, country, SUM(revenue) AS year_revenue
  FROM monthly
  GROUP BY 1, 2
)
SELECT cm.month, cm.country, ROUND(cm.revenue::numeric, 2) AS revenue, cm.rk,
       ROUND(cm.running::numeric, 2) AS running_revenue,
       ROUND((cm.revenue - cm.prev_revenue)::numeric, 2) AS change_vs_prev,
       ROUND((100 * cm.revenue / y.year_revenue)::numeric, 1) AS pct_of_year
FROM country_month cm
JOIN yearly y ON y.yr = EXTRACT(YEAR FROM cm.month) AND y.country = cm.country
WHERE cm.rk <= 2
ORDER BY cm.month, cm.rk, cm.country`,
    structure: "3 CTEs: monthly (orders JOIN customers JOIN order_details GROUP BY month, country); country_month (reads monthly; 3 window functions over 2 windows: RANK by month, running SUM with explicit ROWS frame and LAG by country); yearly (reads monthly; GROUP BY year, country). monthly is referenced by 2 CTEs (fan-out). Main: country_month JOIN yearly on 2 conditions, WHERE rk <= 2 filters AFTER the windows were computed (window then filter), ORDER BY 3 keys.",
    order: { keys: ["month", "rk", "country"] },
    verify: [{ what: "change_vs_prev is NULL for a country's first month and non-NULL elsewhere", fn: (c, r) => r.some((x) => x[c.indexOf("change_vs_prev")] === null) && r.some((x) => x[c.indexOf("change_vs_prev")] !== null) }],
  },
  // ---------------- additional ----------------
  {
    id: "X01", title: "Recursive CTE (Northwind reporting chain)", dataset: "northwind",
    sql: `WITH RECURSIVE chain AS (
  SELECT employee_id, first_name || ' ' || last_name AS name, reports_to, 1 AS depth,
         (first_name || ' ' || last_name)::text AS path
  FROM employees
  WHERE reports_to IS NULL
  UNION ALL
  SELECT e.employee_id, e.first_name || ' ' || e.last_name, e.reports_to, c.depth + 1,
         c.path || ' > ' || e.first_name || ' ' || e.last_name
  FROM employees e
  JOIN chain c ON e.reports_to = c.employee_id
)
SELECT employee_id, name, depth, path
FROM chain
ORDER BY depth, employee_id`,
    structure: "1 recursive CTE: anchor (employees WHERE reports_to IS NULL: Andrew Fuller) UNION ALL recursive term (employees JOIN chain). 3 levels: depth 1 = 1 row, depth 2 = 5 rows, depth 3 = 3 rows. The recursive term references the CTE itself (self-dependency).",
    order: { keys: ["depth", "employee_id"] },
    verify: [{ what: "depths 1, 2, 3 with 1, 5, 3 rows", fn: (c, r) => { const d = r.map((x) => Number(x[c.indexOf("depth")])); return d.filter((v) => v === 1).length === 1 && d.filter((v) => v === 2).length === 5 && d.filter((v) => v === 3).length === 3; } }],
  },
  {
    id: "X02", title: "Recursive CTE (HR hierarchy depth, second dataset)", dataset: "hr",
    sql: `WITH RECURSIVE org AS (
  SELECT employee_id, manager_id, 0 AS level
  FROM employees
  WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, e.manager_id, o.level + 1
  FROM employees e
  JOIN org o ON e.manager_id = o.employee_id
)
SELECT level, COUNT(*) AS employees
FROM org
GROUP BY level
ORDER BY level`,
    structure: "1 recursive CTE over the HR dataset (anchor: employees with NULL manager_id, which includes the CEO and one contractor) + aggregation in the main block (GROUP BY level).",
    order: { keys: ["level"] },
  },
  {
    id: "X03", title: "INTERSECT", dataset: "northwind",
    sql: `SELECT country FROM customers
INTERSECT
SELECT country FROM suppliers
ORDER BY country`,
    structure: "2 branches, INTERSECT (distinct): countries that have both customers and suppliers. ORDER BY applies to the combined result.",
    order: { keys: ["country"] },
  },
  {
    id: "X04", title: "EXCEPT", dataset: "northwind",
    sql: `SELECT country FROM customers
EXCEPT
SELECT country FROM suppliers
ORDER BY country`,
    structure: "2 branches, EXCEPT (distinct): countries with customers but no supplier. Order of branches matters (not commutative).",
    order: { keys: ["country"] },
  },
  // ---------------- malformed ----------------
  { id: "M01", title: "Malformed: misspelled keyword", dataset: "northwind", sql: `SELEC product_name FROM products`, structure: "Syntax error at the first token. Nothing to visualise; the parser and PostgreSQL both reject it.", order: "error" },
  { id: "M02", title: "Malformed: unbalanced parenthesis", dataset: "northwind", sql: `SELECT * FROM (SELECT product_id, unit_price FROM products WHERE unit_price > 10 ORDER BY 1`, structure: "Syntax error at end of input (missing ')' and alias). Parser should fail with a location at the end.", order: "error" },
  { id: "M03", title: "Malformed: unknown column (parses, fails at execution)", dataset: "northwind", sql: `SELECT product_nme, unit_price FROM products WHERE unit_price > 10`, structure: "Syntactically valid; semantic error from PostgreSQL (column does not exist). A parser-only check passes; only execution finds it.", order: "error" },
  { id: "M04", title: "Malformed: column not in GROUP BY", dataset: "northwind", sql: `SELECT category_id, product_name, COUNT(*) FROM products GROUP BY category_id`, structure: "Syntactically valid; semantic error (product_name must appear in GROUP BY or an aggregate).", order: "error" },
  // ---------------- unsupported / edge ----------------
  {
    id: "U01", title: "Edge: LATERAL join (top 2 products per category)", dataset: "northwind",
    sql: `SELECT c.category_id, c.category_name, top2.product_name, top2.unit_price
FROM categories c
CROSS JOIN LATERAL (
  SELECT p.product_name, p.unit_price
  FROM products p
  WHERE p.category_id = c.category_id
  ORDER BY p.unit_price DESC, p.product_id
  LIMIT 2
) AS top2
ORDER BY c.category_id, top2.unit_price DESC, top2.product_name`,
    structure: "LATERAL derived table correlated on c.category_id (per-outer-row subquery in FROM, with ORDER BY + LIMIT). 8 categories x 2 = 16 rows.",
    order: { keys: ["category_id", "unit_price", "product_name"] },
  },
  {
    id: "U02", title: "Edge: GROUPING SETS", dataset: "northwind",
    sql: `SELECT ship_country, ship_via, COUNT(*) AS orders, SUM(freight) AS freight
FROM orders
WHERE ship_country IN ('Germany', 'USA')
GROUP BY GROUPING SETS ((ship_country, ship_via), (ship_country), ())
ORDER BY ship_country NULLS LAST, ship_via NULLS LAST`,
    structure: "GROUPING SETS: 3 grouping levels in one GROUP BY (detail, per-country subtotal, grand total). NULL in a grouping column means 'all', not a NULL value.",
    order: { keys: ["ship_country", "ship_via"] },
    verify: [{ what: "contains the grand-total row (both NULL)", fn: (_c, r) => r.some((x) => x[0] === null && x[1] === null) }],
  },
  {
    id: "U03", title: "Edge: volatile random()", dataset: "northwind",
    sql: `SELECT product_id, product_name FROM products ORDER BY random() LIMIT 3`,
    structure: "Volatile function: every execution returns different rows. Re-executing derived stage queries would NOT reproduce the user's result; must be flagged (sqlAst.volatileFunctions).",
    order: "volatile",
  },
  {
    id: "U04", title: "Edge: DISTINCT ON", dataset: "northwind",
    sql: `SELECT DISTINCT ON (category_id) category_id, product_name, unit_price
FROM products
ORDER BY category_id, unit_price DESC, product_id`,
    structure: "PostgreSQL-specific DISTINCT ON: keeps the first row per category_id according to ORDER BY (most expensive product per category).",
    order: { keys: ["category_id"] },
  },
];

/** Real results (DATE cells as YYYY-MM-DD, NUMERIC as the string PGlite returns). U03 is volatile: no rows recorded. */
export interface Expected {
  columns?: string[];
  rowCount?: number;
  first3?: unknown[][] | null;
  last?: unknown[] | null;
  error?: { message: string; position: number | null };
}

export const EXPECTED: Record<string, Expected> = {
  C01: {"columns": ["product_id", "product_name", "unit_price", "units_in_stock"], "rowCount": 9, "first3": [[38, "Côte de Blaye", "263.50", 58], [20, "Sir Rodney's Marmalade", "81.00", 40], [18, "Carnarvon Tigers", "62.50", 38]], "last": [63, "Vegie-spread", "43.90", 83]},
  C02: {"columns": ["order_id", "product_id", "product_name", "sold_price", "list_price", "quantity"], "rowCount": 7, "first3": [[10249, 29, "Thüringer Rostbratwurst", "97.00", "123.79", 10], [10250, 29, "Thüringer Rostbratwurst", "39.00", "123.79", 12], [10257, 29, "Thüringer Rostbratwurst", "39.00", "123.79", 18]], "last": [10334, 29, "Thüringer Rostbratwurst", "39.00", "123.79", 15]},
  C03: {"columns": ["customer_id", "company_name", "country", "order_id", "order_date"], "rowCount": 20, "first3": [["BLONP", "Blondesddsl père et fils", "France", 10254, "1996-07-07"], ["BLONP", "Blondesddsl père et fils", "France", 10345, "1997-02-14"], ["BOLID", "Bólido Comidas preparadas", "Spain", 10255, "1997-08-08"]], "last": ["VINET", "Vins et alcools Chevalier", "France", 10332, "1996-01-01"]},
  C04: {"columns": ["country", "orders", "total_freight"], "rowCount": 7, "first3": [["France", 13, "1436.84"], ["Germany", 13, "1455.01"], ["USA", 13, "1225.61"]], "last": ["Spain", 5, "575.81"]},
  C05: {"columns": ["product_id", "product_name", "unit_price", "avg_price", "diff_from_avg"], "rowCount": 12, "first3": [[38, "Côte de Blaye", "263.50", "28.87", "234.63"], [43, "Ipoh Coffee", "46.00", "28.87", "17.13"], [2, "Chang", "19.00", "28.87", "-9.87"]], "last": [24, "Guaraná Fantástica", "4.50", "28.87", "-24.37"]},
  C06: {"columns": ["customer_id", "company_name", "country"], "rowCount": 19, "first3": [["ANATR", "Ana Trujillo Emparedados", "Mexico"], ["BLAUS", "Blauer See Delikatessen", "Germany"], ["BOLID", "Bólido Comidas preparadas", "Spain"]], "last": ["WARTH", "Wartian Herkku", "Finland"]},
  C07: {"columns": ["customer_id", "company_name", "ordered_in_1998", "never_ordered"], "rowCount": 16, "first3": [["BLONP", "Blondesddsl père et fils", false, false], ["BOLID", "Bólido Comidas preparadas", true, false], ["BONAP", "Bon app'", true, false]], "last": ["VINET", "Vins et alcools Chevalier", false, false]},
  C08: {"columns": ["product_id", "product_name", "category_id", "unit_price"], "rowCount": 27, "first3": [[38, "Côte de Blaye", 1, "263.50"], [43, "Ipoh Coffee", 1, "46.00"], [63, "Vegie-spread", 2, "43.90"]], "last": [30, "Nord-Ost Matjeshering", 8, "25.89"]},
  C09: {"columns": ["customer_id", "company_name", "country"], "rowCount": 34, "first3": [["ALFKI", "Alfreds Futterkiste", "Germany"], ["ANTON", "Antonio Moreno Taquería", "Mexico"], ["AROUT", "Around the Horn", "UK"]], "last": ["WELLI", "Wellington Importadora", "Brazil"]},
  C10: {"columns": ["country", "total_orders", "total_freight", "avg_freight"], "rowCount": 9, "first3": [["Germany", 13, "1455.01", "111.92"], ["France", 13, "1436.84", "110.53"], ["Brazil", 9, "1247.26", "138.58"]], "last": ["Venezuela", 4, "263.46", "65.87"]},
  C11: {"columns": ["product_name", "unit_price", "category_id"], "rowCount": 14, "first3": [["Côte de Blaye", "263.50", 1], ["Sir Rodney's Marmalade", "81.00", 3], ["Raclette Courdavault", "55.00", 4]], "last": ["Gumbär Gummibärchen", "31.23", 3]},
  C12: {"columns": ["order_id", "total"], "rowCount": 10, "first3": [[10278, "9578.85"], [10271, "9159.67"], [10346, "5048.33"]], "last": [10311, "2937.42"]},
  C13: {"columns": ["company_name", "order_id", "order_date", "employee"], "rowCount": 13, "first3": [["Alfreds Futterkiste", 10248, "1996-01-01", "Davolio"], ["Blauer See Delikatessen", 10344, "1996-01-13", "King"], ["Frankenversand", 10272, "1996-01-25", "King"]], "last": ["Blauer See Delikatessen", 10253, "1998-06-06", "Suyama"]},
  C14: {"columns": ["category_name", "n_products", "avg_price", "stock"], "rowCount": 5, "first3": [["Beverages", 12, "37.98", 744], ["Dairy Products", 10, "28.73", 650], ["Confections", 13, "25.16", 738]], "last": ["Seafood", 12, "20.68", 687]},
  C15: {"columns": ["category_id", "product_id", "product_name", "unit_price", "price_rank"], "rowCount": 24, "first3": [[1, 38, "Côte de Blaye", "263.50", 1], [1, 43, "Ipoh Coffee", "46.00", 2], [1, 2, "Chang", "19.00", 3]], "last": [2, 3, "Aniseed Syrup", "10.00", 12]},
  C16: {"columns": ["employee_id", "order_id", "order_date", "freight", "nth_order", "running_freight", "previous_order_date", "employee_avg_freight", "all_rows"], "rowCount": 33, "first3": [[1, 10248, "1996-01-01", "129.69", 1, "129.69", null, "97.52", 33], [1, 10284, "1996-01-09", "166.73", 2, "296.42", "1996-01-01", "97.52", 33], [1, 10320, "1996-01-17", "175.89", 3, "472.31", "1996-01-09", "97.52", 33]], "last": [3, 10331, "1998-12-28", "180.08", 11, "1346.30", "1998-12-20", "122.39", 33]},
  C17: {"columns": ["category_name", "products", "budget", "mid_range", "premium", "avg_discontinued_price"], "rowCount": 8, "first3": [["Beverages", 12, 10, 1, 1, "4.50"], ["Condiments", 12, 5, 7, 0, "21.35"], ["Confections", 13, 8, 4, 1, null]], "last": ["Seafood", 12, 8, 3, 1, null]},
  C18: {"columns": ["country", "source"], "rowCount": 17, "first3": [["Brazil", "customer"], ["Brazil", "customer"], ["Brazil", "customer"]], "last": ["Japan", "supplier"]},
  C19: {"columns": ["company_name", "country", "orders", "revenue", "top_employee"], "rowCount": 24, "first3": [["Folk och fä HB", "Sweden", 2, "12905.32", "Suyama"], ["Gourmet Lanchonetes", "Brazil", 1, "9578.85", "Peacock"], ["Bólido Comidas preparadas", "Spain", 2, "8095.04", "Dodsworth"]], "last": ["Vaffeljernet", "Denmark", 1, "1580.16", "Fuller"]},
  C20: {"columns": ["month", "country", "revenue", "rk", "running_revenue", "change_vs_prev", "pct_of_year"], "rowCount": 24, "first3": [["1996-01-01", "Germany", "2260.07", 1, "2260.07", null, "45.3"], ["1996-01-01", "Mexico", "1701.00", 2, "1701.00", null, "47.8"], ["1996-04-01", "France", "4018.54", 1, "4209.97", "3827.12", "73.8"]], "last": ["1998-12-01", "USA", "2729.91", 2, "11055.18", "2643.46", "80.3"]},
  X01: {"columns": ["employee_id", "name", "depth", "path"], "rowCount": 9, "first3": [[2, "Andrew Fuller", 1, "Andrew Fuller"], [1, "Nancy Davolio", 2, "Andrew Fuller > Nancy Davolio"], [3, "Janet Leverling", 2, "Andrew Fuller > Janet Leverling"]], "last": [9, "Anne Dodsworth", 3, "Andrew Fuller > Steven Buchanan > Anne Dodsworth"]},
  X02: {"columns": ["level", "employees"], "rowCount": 4, "first3": [[0, 2], [1, 9], [2, 8]], "last": [3, 181]},
  X03: {"columns": ["country"], "rowCount": 12, "first3": [["Brazil"], ["Canada"], ["Denmark"]], "last": ["USA"]},
  X04: {"columns": ["country"], "rowCount": 9, "first3": [["Argentina"], ["Austria"], ["Belgium"]], "last": ["Venezuela"]},
  M01: {"error": {"message": "syntax error at or near \"SELEC\"", "position": 1}},
  M02: {"error": {"message": "syntax error at end of input", "position": 92}},
  M03: {"error": {"message": "column \"product_nme\" does not exist", "position": 8}},
  M04: {"error": {"message": "column \"products.product_name\" must appear in the GROUP BY clause or be used in an aggregate function", "position": 21}},
  U01: {"columns": ["category_id", "category_name", "product_name", "unit_price"], "rowCount": 16, "first3": [[1, "Beverages", "Côte de Blaye", "263.50"], [1, "Beverages", "Ipoh Coffee", "46.00"], [2, "Condiments", "Vegie-spread", "43.90"]], "last": [8, "Seafood", "Ikura", "31.00"]},
  U02: {"columns": ["ship_country", "ship_via", "orders", "freight"], "rowCount": 9, "first3": [["Germany", 1, 5, "623.09"], ["Germany", 2, 5, "408.32"], ["Germany", 3, 3, "423.60"]], "last": [null, null, 26, "2680.62"]},
  U03: {"columns": ["product_id", "product_name"], "rowCount": 3, "first3": null, "last": null},
  U04: {"columns": ["category_id", "product_name", "unit_price"], "rowCount": 8, "first3": [[1, "Côte de Blaye", "263.50"], [2, "Vegie-spread", "43.90"], [3, "Sir Rodney's Marmalade", "81.00"]], "last": [8, "Carnarvon Tigers", "62.50"]},
};

/**
 * Expected block model, in agent B's terms (src/site/lib/sqlviz/types.ts). Only facts that follow from the SQL text are listed:
 * - status: allowed QueryAnalysis.status values;
 * - kinds: exact count of blocks of each BlockKind (kinds not listed must be absent, except "main", which every query has once);
 * - ctes: CTE names in textual order, with recursive flag;
 * - cteRefs: [cte, consumer] pairs; the consumer is the CTE name or "main", and the edge may land on any block inside it;
 * - correlated: number of blocks in graph.correlated;
 * - features: SyntaxFeatureIds that must be reported (others may be reported too);
 * - setOp: the root set operation;
 * - volatile: volatile function names that must be detected;
 * - errorAt: for parse errors, the 0-based offset the diagnostic must start at (±1).
 */
export interface Structure {
  status: ("ok" | "partial" | "limited" | "unsupported" | "error")[];
  kinds?: Partial<Record<string, number>>;
  ctes?: { name: string; recursive: boolean }[];
  cteRefs?: [string, string][];
  correlated?: number;
  features?: string[];
  setOp?: { op: "union" | "intersect" | "except"; all: boolean };
  volatile?: string[];
  errorAt?: number;
  maxDepth?: number;
}

const OK: Structure["status"] = ["ok"];
const OK_OR_PARTIAL: Structure["status"] = ["ok", "partial"];

export const STRUCTURE: Record<string, Structure> = {
  C01: { status: OK, kinds: {}, ctes: [], correlated: 0, features: ["select", "where", "order-by"] },
  C02: { status: OK, kinds: {}, correlated: 0, features: ["join-inner", "join-multi-condition", "order-by"] },
  C03: { status: OK, kinds: {}, correlated: 0, features: ["join-left", "where"] },
  C04: { status: OK, kinds: {}, correlated: 0, features: ["join-inner", "group-by", "having", "aggregate"] },
  C05: { status: OK, kinds: { "subquery-scalar": 2 }, correlated: 0, features: ["subquery-scalar", "aggregate"] },
  C06: { status: OK, kinds: { "subquery-in": 1 }, correlated: 0, features: ["subquery-in"] },
  C07: { status: OK, kinds: { "subquery-exists": 2 }, correlated: 2, features: ["subquery-exists", "subquery-not-exists", "subquery-correlated"] },
  C08: { status: OK, kinds: { "subquery-scalar": 1 }, correlated: 1, features: ["subquery-scalar", "subquery-correlated", "aggregate"] },
  C09: { status: OK, kinds: { "subquery-in": 3, "subquery-scalar": 1 }, correlated: 0, maxDepth: 4, features: ["subquery-in", "subquery-scalar", "subquery-nested"] },
  C10: { status: OK, kinds: { "subquery-from": 1 }, correlated: 0, features: ["subquery-from", "group-by"] },
  C11: { status: OK, kinds: { cte: 1 }, ctes: [{ name: "expensive", recursive: false }], cteRefs: [["expensive", "main"]], correlated: 0, features: ["cte"] },
  C12: {
    status: OK, kinds: { cte: 3, "subquery-scalar": 1 },
    ctes: [{ name: "line", recursive: false }, { name: "order_totals", recursive: false }, { name: "big_orders", recursive: false }],
    cteRefs: [["line", "order_totals"], ["order_totals", "big_orders"], ["big_orders", "main"]], correlated: 0,
    features: ["cte", "cte-multiple", "cte-chained", "subquery-scalar", "limit"],
  },
  C13: { status: OK, kinds: { cte: 1 }, ctes: [{ name: "german", recursive: false }], cteRefs: [["german", "main"]], correlated: 0, features: ["cte", "join-inner"] },
  C14: { status: OK, kinds: { cte: 1 }, ctes: [{ name: "category_stats", recursive: false }], cteRefs: [["category_stats", "main"]], correlated: 0, features: ["cte", "group-by", "aggregate", "join-inner"] },
  C15: { status: OK, kinds: {}, correlated: 0, features: ["window", "window-partition", "window-order"] },
  C16: { status: OK, kinds: {}, correlated: 0, features: ["window", "window-partition", "window-order"] },
  C17: { status: OK, kinds: {}, correlated: 0, features: ["case", "aggregate", "group-by"] },
  C18: { status: OK, kinds: { setop: 1, "setop-branch": 2 }, correlated: 0, setOp: { op: "union", all: true }, features: ["union-all"] },
  C19: {
    status: OK, kinds: { cte: 2, "subquery-scalar": 2, "subquery-in": 1 },
    ctes: [{ name: "order_value", recursive: false }, { name: "customer_value", recursive: false }],
    cteRefs: [["order_value", "customer_value"], ["order_value", "main"], ["customer_value", "main"]], correlated: 1,
    features: ["cte", "cte-chained", "subquery-scalar", "subquery-in", "subquery-correlated", "join-inner", "aggregate"],
  },
  C20: {
    status: OK, kinds: { cte: 3 },
    ctes: [{ name: "monthly", recursive: false }, { name: "country_month", recursive: false }, { name: "yearly", recursive: false }],
    cteRefs: [["monthly", "country_month"], ["monthly", "yearly"], ["country_month", "main"], ["yearly", "main"]], correlated: 0,
    features: ["cte", "cte-multiple", "window", "window-frame", "join-multi-condition"],
  },
  X01: { status: OK, kinds: { cte: 1, "recursive-anchor": 1, "recursive-step": 1 }, ctes: [{ name: "chain", recursive: true }], cteRefs: [["chain", "main"]], features: ["cte-recursive"] },
  X02: { status: OK, kinds: { cte: 1, "recursive-anchor": 1, "recursive-step": 1 }, ctes: [{ name: "org", recursive: true }], cteRefs: [["org", "main"]], features: ["cte-recursive", "group-by"] },
  X03: { status: OK, kinds: { setop: 1, "setop-branch": 2 }, setOp: { op: "intersect", all: false }, features: ["intersect"] },
  X04: { status: OK, kinds: { setop: 1, "setop-branch": 2 }, setOp: { op: "except", all: false }, features: ["except"] },
  M01: { status: ["error"], errorAt: 0 },
  M02: { status: ["error"], errorAt: 91 },
  // M03 and M04 are valid syntax: only PostgreSQL finds the error. Without a schema the analyzer must not invent one.
  M03: { status: OK_OR_PARTIAL, kinds: {} },
  M04: { status: OK_OR_PARTIAL, kinds: {}, features: ["group-by", "aggregate"] },
  U01: { status: ["ok", "partial", "unsupported"], kinds: { lateral: 1 }, features: ["lateral"] },
  U02: { status: ["ok", "partial", "unsupported"], kinds: {}, features: ["grouping-sets"] },
  U03: { status: ["ok", "partial", "unsupported"], kinds: {}, volatile: ["random"], features: ["volatile-function", "limit"] },
  U04: { status: OK_OR_PARTIAL, kinds: {}, features: ["distinct-on"] },
};
