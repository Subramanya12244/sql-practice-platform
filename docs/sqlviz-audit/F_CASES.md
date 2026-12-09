# F_CASES: ground-truth queries for the SQL visualizer upgrade

Agent F, stage 1, 2026-12-07. Worktree `sql-practice-platform-sqlnext`, base `262eab0`. Read-only audit: no source was changed.

These are the owner's 20 required real-world queries, plus a recursive CTE, INTERSECT/EXCEPT, 4 malformed queries and 4 unsupported or edge constructs. Each one was run on real PostgreSQL (PGlite) in Node. The figures below are measured, not written by hand. Stage 2 tests should assert against them.

## How the results were produced

- **Engine.** `@electric-sql/pglite` in Node. One fresh instance per dataset, loaded from `frontend/public/data/northwind.sql` or `frontend/public/data/datasets/hr.sql`. This is the same loading the existing tests use (`src/test/siteSqlPracticeVizData.test.ts:20-25`). Each dataset has its own instance, because `hr.sql` drops and recreates its own `employees` table.
- **Runner.** Every query goes through the app's own `execute()` (`src/site/lib/sqlRunner.ts:123`). This is the path the question page uses, including its `BEGIN … ROLLBACK` wrapper.
- **Baseline columns.** Each case also records two things about today's code:
  - what the current parser layer reports (`analyze()` in `src/site/lib/sqlAst.ts:60`, which uses pgsql-ast-parser 12.0.2 and falls back to the clause splitter);
  - which stages the current visualizer builds (`visualize()` in `src/site/lib/visualize.ts:122`).
- **Construct checks.** Each case runs extra SQL on the same database, or a JS check on the result, to prove that the query really exercises its construct. Examples: the LEFT JOIN has unmatched rows, EXISTS gives both true and false, the correlated value varies, and UNION ALL keeps duplicates.
  - All 25 checks pass (0 FAIL).
- **Determinism.** "Deterministic" means the ORDER BY key tuple was checked to be unique across every returned row, so the order is total. "Unordered" means compare the rows as a multiset.
- **Commands and scripts.** Run from `frontend/`: `TZ=UTC npx vite-node /private/tmp/claude-501/s/043377805808/scratchpad/sF/run-cases.ts`. The case definitions, with every check's SQL, are in `/private/tmp/claude-501/s/043377805808/scratchpad/sF/cases.ts`. The raw output is in `/private/tmp/claude-501/s/043377805808/scratchpad/sF/results.json`.
  - The scratchpad may be cleared. All the SQL and every result needed for stage 2 is repeated in this file.
- **Value formats.** Values are shown as `execute()` returns them:
  - NUMERIC columns come back as strings (`"263.50"`);
  - `COUNT(*)` comes back as a number;
  - DATE values are shown here as `YYYY-MM-DD` (from a JS `Date` at UTC midnight);
  - `date_trunc` on a timestamp is cast back to `::date` in C20, so the result does not depend on the session time zone.

## Summary

| ID | Construct | Dataset | Rows | Order | Parser today | Visualizer today |
|---|---|---|---|---|---|---|
| C01 | Basic SELECT with WHERE and ORDER BY | northwind | 9 | deterministic | ok | from>where>select>order by |
| C02 | INNER JOIN with multiple conditions | northwind | 7 | deterministic | ok | from>select>order by |
| C03 | LEFT JOIN with unmatched rows | northwind | 20 | deterministic | ok | from>where>select>order by |
| C04 | GROUP BY with HAVING | northwind | 7 | deterministic | ok | from>group by>having>select>order by |
| C05 | Scalar subquery in SELECT | northwind | 12 | deterministic | ok | from>where>group by>select>order by |
| C06 | IN subquery in WHERE | northwind | 19 | deterministic | ok | from>where>select>order by |
| C07 | EXISTS and NOT EXISTS | northwind | 16 | deterministic | ok | from>where>select>order by |
| C08 | Correlated subquery | northwind | 27 | deterministic | ok | from>where>select>order by |
| C09 | Subquery nested in another subquery | northwind | 34 | deterministic | ok | from>where>select>order by |
| C10 | Subquery in FROM (derived table) | northwind | 9 | deterministic | ok | from>where>select>order by |
| C11 | Single CTE | northwind | 14 | deterministic | ok | from>where>select>order by |
| C12 | Multiple dependent CTEs | northwind | 10 | deterministic | ok | from>select>order by>limit |
| C13 | CTE with a JOIN | northwind | 13 | deterministic | ok | from>select>order by |
| C14 | CTE with aggregation | northwind | 5 | deterministic | ok | from>where>select>order by |
| C15 | Window function with PARTITION BY | northwind | 24 | deterministic | ok | from>where>window>select>order by |
| C16 | Multiple window functions | northwind | 33 | deterministic | ok | from>where>window>select>order by |
| C17 | CASE with aggregation | northwind | 8 | deterministic | ok | from>group by>select>order by |
| C18 | UNION ALL | northwind | 17 | deterministic (ties are identical rows) | ok | union>order by |
| C19 | Complex: CTEs + JOINs + subqueries + aggregation | northwind | 24 | deterministic | ok | from>where>group by>select>order by |
| C20 | Complex analytical: window functions + multiple CTEs | northwind | 24 | deterministic | FAILS | from>where>select>order by |
| X01 | Recursive CTE (Northwind reporting chain) | northwind | 9 | deterministic | FAILS | from>select>order by |
| X02 | Recursive CTE (HR hierarchy depth, second dataset) | hr | 4 | deterministic | FAILS | from>group by>select>order by |
| X03 | INTERSECT | northwind | 12 | deterministic | FAILS | intersect>order by |
| X04 | EXCEPT | northwind | 9 | deterministic | FAILS | except>order by |
| M01 | Malformed: misspelled keyword | northwind | error | error | FAILS | unsupported |
| M02 | Malformed: unbalanced parenthesis | northwind | error | error | FAILS | from!>select!>select! |
| M03 | Malformed: unknown column (parses, fails at execution) | northwind | error | error | ok | from>where>select!>select! |
| M04 | Malformed: column not in GROUP BY | northwind | error | error | ok | from>group by>select!>select! |
| U01 | Edge: LATERAL join (top 2 products per category) | northwind | 16 | deterministic | ok | from>select>order by |
| U02 | Edge: GROUPING SETS | northwind | 9 | deterministic | FAILS | from>where>group by!>select>order by |
| U03 | Edge: volatile random() | northwind | 3 | volatile | ok | from>select>order by>limit |
| U04 | Edge: DISTINCT ON | northwind | 8 | deterministic | ok | from>select>distinct>order by |


## Required cases (owner's 20)

### C01. Basic SELECT with WHERE and ORDER BY

Dataset: `northwind`

```sql
SELECT product_id, product_name, unit_price, units_in_stock
FROM products
WHERE unit_price > 40 AND discontinued = false
ORDER BY unit_price DESC, product_id
```

**Expected structure.** 1 block (main SELECT). FROM products -> WHERE (2 predicates, AND) -> SELECT 4 columns -> ORDER BY 2 keys. No joins, CTEs or subqueries.

**Real result.** 9 rows. Columns: `product_id`, `product_name`, `unit_price`, `units_in_stock`.

First 3 rows:

| product_id | product_name | unit_price | units_in_stock |
|---|---|---|---|
| 38 | Côte de Blaye | 263.50 | 58 |
| 20 | Sir Rodney's Marmalade | 81.00 | 40 |
| 18 | Carnarvon Tigers | 62.50 | 38 |

Last row: 63 · Vegie-spread · 43.90 · 83

**Order.** deterministic: ORDER BY keys (unit_price, product_id) unique across all 9 rows

**Construct checks (run on the same database).** PASS: WHERE removes rows (some products are > 40 but discontinued, or <= 40); PASS: the discontinued predicate itself removes at least one row priced > 40.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C02. INNER JOIN with multiple conditions

Dataset: `northwind`

```sql
SELECT d.order_id, p.product_id, p.product_name, d.unit_price AS sold_price, p.unit_price AS list_price, d.quantity
FROM order_details d
JOIN products p ON p.product_id = d.product_id AND d.unit_price < p.unit_price
ORDER BY d.order_id, p.product_id
```

**Expected structure.** 1 block. FROM order_details d INNER JOIN products p ON (equality p.product_id = d.product_id AND inequality d.unit_price < p.unit_price). The second ON condition is a non-equi filter inside the join: of 250 equi-matched pairs only 7 survive. ORDER BY 2 keys (PK of order_details, unique).

**Real result.** 7 rows. Columns: `order_id`, `product_id`, `product_name`, `sold_price`, `list_price`, `quantity`.

First 3 rows:

| order_id | product_id | product_name | sold_price | list_price | quantity |
|---|---|---|---|---|---|
| 10249 | 29 | Thüringer Rostbratwurst | 97.00 | 123.79 | 10 |
| 10250 | 29 | Thüringer Rostbratwurst | 39.00 | 123.79 | 12 |
| 10257 | 29 | Thüringer Rostbratwurst | 39.00 | 123.79 | 18 |

Last row: 10334 · 29 · Thüringer Rostbratwurst · 39.00 · 123.79 · 15

**Order.** deterministic: ORDER BY keys (order_id, product_id) unique across all 7 rows

**Construct checks (run on the same database).** PASS: the equality alone matches every detail row (250); the extra ON condition cuts it down.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > select > order by.

### C03. LEFT JOIN with unmatched rows

Dataset: `northwind`

```sql
SELECT c.customer_id, c.company_name, c.country, o.order_id, o.order_date
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE c.country IN ('France', 'Spain')
ORDER BY c.customer_id, o.order_id
```

**Expected structure.** 1 block. FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id -> WHERE on the preserved (left) side -> ORDER BY. FISSA (Spain) and PARIS (France) have no orders: two NULL-padded rows.

**Real result.** 20 rows. Columns: `customer_id`, `company_name`, `country`, `order_id`, `order_date`.

First 3 rows:

| customer_id | company_name | country | order_id | order_date |
|---|---|---|---|---|
| BLONP | Blondesddsl père et fils | France | 10254 | 1996-07-07 |
| BLONP | Blondesddsl père et fils | France | 10345 | 1997-02-14 |
| BOLID | Bólido Comidas preparadas | Spain | 10255 | 1997-08-08 |

Last row: VINET · Vins et alcools Chevalier · France · 10332 · 1996-01-01

**Order.** deterministic: ORDER BY keys (customer_id, order_id) unique across all 20 rows

**Construct checks (run on the same database).** PASS: exactly 2 unmatched (NULL-padded) rows: FISSA and PARIS; PASS: matched rows also present.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C04. GROUP BY with HAVING

Dataset: `northwind`

```sql
SELECT c.country, COUNT(*) AS orders, SUM(o.freight) AS total_freight
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
GROUP BY c.country
HAVING COUNT(*) >= 5
ORDER BY orders DESC, c.country
```

**Expected structure.** 1 block. FROM orders JOIN customers -> GROUP BY country -> HAVING COUNT(*) >= 5 (removes groups) -> SELECT with COUNT and SUM -> ORDER BY aggregate DESC, country.

**Real result.** 7 rows. Columns: `country`, `orders`, `total_freight`.

First 3 rows:

| country | orders | total_freight |
|---|---|---|
| France | 13 | 1436.84 |
| Germany | 13 | 1455.01 |
| USA | 13 | 1225.61 |

Last row: Spain · 5 · 575.81

**Order.** deterministic: ORDER BY keys (orders, country) unique across all 7 rows

**Construct checks (run on the same database).** PASS: HAVING removes groups (more countries before HAVING than after).

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > group by > having > select > order by.

### C05. Scalar subquery in SELECT

Dataset: `northwind`

```sql
SELECT product_id, product_name, unit_price,
       ROUND((SELECT AVG(unit_price) FROM products), 2) AS avg_price,
       ROUND(unit_price - (SELECT AVG(unit_price) FROM products), 2) AS diff_from_avg
FROM products
WHERE category_id = 1
ORDER BY unit_price DESC, product_id
```

**Expected structure.** 2 distinct uncorrelated scalar subqueries in the SELECT list (same text twice; each returns 1 row x 1 column, the overall AVG 28.87) + main block over products WHERE category_id = 1. Not correlated: each subquery's value is the same for every outer row.

**Real result.** 12 rows. Columns: `product_id`, `product_name`, `unit_price`, `avg_price`, `diff_from_avg`.

First 3 rows:

| product_id | product_name | unit_price | avg_price | diff_from_avg |
|---|---|---|---|---|
| 38 | Côte de Blaye | 263.50 | 28.87 | 234.63 |
| 43 | Ipoh Coffee | 46.00 | 28.87 | 17.13 |
| 2 | Chang | 19.00 | 28.87 | -9.87 |

Last row: 24 · Guaraná Fantástica · 4.50 · 28.87 · -24.37

**Order.** deterministic: ORDER BY keys (unit_price, product_id) unique across all 12 rows

**Construct checks (run on the same database).** PASS: avg_price is constant across rows (uncorrelated); PASS: diff_from_avg has both signs.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 2, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > group by > select > order by.

### C06. IN subquery in WHERE

Dataset: `northwind`

```sql
SELECT customer_id, company_name, country
FROM customers
WHERE customer_id IN (SELECT customer_id FROM orders WHERE ship_via = 3 AND freight > 100)
ORDER BY customer_id
```

**Expected structure.** Main block over customers + 1 uncorrelated IN subquery (orders filtered by ship_via and freight). The subquery's customer_id list can contain duplicates; IN is a semi-join so each customer appears once.

**Real result.** 19 rows. Columns: `customer_id`, `company_name`, `country`.

First 3 rows:

| customer_id | company_name | country |
|---|---|---|
| ANATR | Ana Trujillo Emparedados | Mexico |
| BLAUS | Blauer See Delikatessen | Germany |
| BOLID | Bólido Comidas preparadas | Spain |

Last row: WARTH · Wartian Herkku · Finland

**Order.** deterministic: ORDER BY keys (customer_id) unique across all 19 rows

**Construct checks (run on the same database).** PASS: the subquery returns at least as many rows as the result (duplicates collapse) and fewer than all customers.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 1, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C07. EXISTS and NOT EXISTS

Dataset: `northwind`

```sql
SELECT c.customer_id, c.company_name,
       EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.order_date >= DATE '1998-01-01') AS ordered_in_1998,
       NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id) AS never_ordered
FROM customers c
WHERE c.country IN ('France', 'Spain')
ORDER BY c.customer_id
```

**Expected structure.** Main block over customers + 2 correlated subqueries used as boolean expressions in the SELECT list: EXISTS (correlated on c.customer_id, extra date filter) and NOT EXISTS (correlated on c.customer_id). Both evaluate per outer row; both produce true and false.

**Real result.** 16 rows. Columns: `customer_id`, `company_name`, `ordered_in_1998`, `never_ordered`.

First 3 rows:

| customer_id | company_name | ordered_in_1998 | never_ordered |
|---|---|---|---|
| BLONP | Blondesddsl père et fils | false | false |
| BOLID | Bólido Comidas preparadas | true | false |
| BONAP | Bon app' | true | false |

Last row: VINET · Vins et alcools Chevalier · false · false

**Order.** deterministic: ORDER BY keys (customer_id) unique across all 16 rows

**Construct checks (run on the same database).** PASS: ordered_in_1998 has true and false; PASS: never_ordered has true and false.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 2, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C08. Correlated subquery

Dataset: `northwind`

```sql
SELECT p.product_id, p.product_name, p.category_id, p.unit_price
FROM products p
WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id)
ORDER BY p.category_id, p.unit_price DESC, p.product_id
```

**Expected structure.** Main block over products p + 1 correlated scalar subquery in WHERE (products p2, correlated on p2.category_id = p.category_id). Its value differs per outer row's category (8 distinct values).

**Real result.** 27 rows. Columns: `product_id`, `product_name`, `category_id`, `unit_price`.

First 3 rows:

| product_id | product_name | category_id | unit_price |
|---|---|---|---|
| 38 | Côte de Blaye | 1 | 263.50 |
| 43 | Ipoh Coffee | 1 | 46.00 |
| 63 | Vegie-spread | 2 | 43.90 |

Last row: 30 · Nord-Ost Matjeshering · 8 · 25.89

**Order.** deterministic: ORDER BY keys (category_id, unit_price, product_id) unique across all 27 rows

**Construct checks (run on the same database).** PASS: the correlated value really varies: 8 different category averages; PASS: result is not the same as comparing to the global average.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 1, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C09. Subquery nested in another subquery

Dataset: `northwind`

```sql
SELECT customer_id, company_name, country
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
ORDER BY customer_id
```

**Expected structure.** 5 blocks, nesting depth 4: main (customers) <- IN (orders) <- IN (order_details) <- IN (products) <- scalar = (categories). All uncorrelated; each inner result feeds the next outer predicate.

**Real result.** 34 rows. Columns: `customer_id`, `company_name`, `country`.

First 3 rows:

| customer_id | company_name | country |
|---|---|---|
| ALFKI | Alfreds Futterkiste | Germany |
| ANTON | Antonio Moreno Taquería | Mexico |
| AROUT | Around the Horn | UK |

Last row: WELLI · Wellington Importadora · Brazil

**Order.** deterministic: ORDER BY keys (customer_id) unique across all 34 rows

**Construct checks (run on the same database).** PASS: equals an independent JOIN formulation.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 4, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C10. Subquery in FROM (derived table)

Dataset: `northwind`

```sql
SELECT t.country, t.total_orders, t.total_freight, ROUND(t.total_freight / t.total_orders, 2) AS avg_freight
FROM (
  SELECT c.country, COUNT(*) AS total_orders, SUM(o.freight) AS total_freight
  FROM orders o
  JOIN customers c ON c.customer_id = o.customer_id
  GROUP BY c.country
) AS t
WHERE t.total_orders > 3
ORDER BY t.total_freight DESC, t.country
```

**Expected structure.** 2 blocks: derived table t (orders JOIN customers GROUP BY country) inside FROM; outer block filters t (WHERE on an aggregate column of t), computes avg, orders. Uncorrelated; t must be computed before the outer WHERE.

**Real result.** 9 rows. Columns: `country`, `total_orders`, `total_freight`, `avg_freight`.

First 3 rows:

| country | total_orders | total_freight | avg_freight |
|---|---|---|---|
| Germany | 13 | 1455.01 | 111.92 |
| France | 13 | 1436.84 | 110.53 |
| Brazil | 9 | 1247.26 | 138.58 |

Last row: Venezuela · 4 · 263.46 · 65.87

**Order.** deterministic: ORDER BY keys (total_freight, country) unique across all 9 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 1, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C11. Single CTE

Dataset: `northwind`

```sql
WITH expensive AS (
  SELECT product_id, product_name, unit_price, category_id
  FROM products
  WHERE unit_price > 30
)
SELECT e.product_name, e.unit_price, e.category_id
FROM expensive e
WHERE e.category_id IN (1, 2, 3, 4)
ORDER BY e.unit_price DESC, e.product_name
```

**Expected structure.** 1 CTE (expensive: products WHERE unit_price > 30) + main block reading it once with a further filter. CTE dependencies: main -> expensive -> products.

**Real result.** 14 rows. Columns: `product_name`, `unit_price`, `category_id`.

First 3 rows:

| product_name | unit_price | category_id |
|---|---|---|
| Côte de Blaye | 263.50 | 1 |
| Sir Rodney's Marmalade | 81.00 | 3 |
| Raclette Courdavault | 55.00 | 4 |

Last row: Gumbär Gummibärchen · 31.23 · 3

**Order.** deterministic: ORDER BY keys (unit_price, product_name) unique across all 14 rows

**Construct checks (run on the same database).** PASS: the main WHERE removes some CTE rows.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes expensive<-[], subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C12. Multiple dependent CTEs

Dataset: `northwind`

```sql
WITH line AS (
  SELECT order_id, product_id, unit_price * quantity * (1 - discount) AS amount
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
LIMIT 10
```

**Expected structure.** 3 CTEs in a chain: line (order_details) <- order_totals (GROUP BY over line) <- big_orders (reads order_totals twice: FROM and an uncorrelated scalar subquery AVG). Main block reads big_orders, ORDER BY + LIMIT 10. Dependency graph: main -> big_orders -> order_totals -> line -> order_details.

**Real result.** 10 rows. Columns: `order_id`, `total`.

First 3 rows:

| order_id | total |
|---|---|
| 10278 | 9578.85 |
| 10271 | 9159.67 |
| 10346 | 5048.33 |

Last row: 10311 · 2937.42

**Order.** deterministic: ORDER BY keys (total, order_id) unique across all 10 rows

**Construct checks (run on the same database).** PASS: LIMIT cuts the result: big_orders has more than 10 rows.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes line<-[] order_totals<-[line] big_orders<-[order_totals], subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > select > order by > limit.

### C13. CTE with a JOIN

Dataset: `northwind`

```sql
WITH german AS (
  SELECT customer_id, company_name
  FROM customers
  WHERE country = 'Germany'
)
SELECT g.company_name, o.order_id, o.order_date, e.last_name AS employee
FROM german g
JOIN orders o ON o.customer_id = g.customer_id
JOIN employees e ON e.employee_id = o.employee_id
ORDER BY o.order_date, o.order_id
```

**Expected structure.** 1 CTE (german: customers WHERE country = 'Germany') + main block joining the CTE to orders and employees (2 inner joins). Dependencies: main -> german -> customers; main -> orders, employees.

**Real result.** 13 rows. Columns: `company_name`, `order_id`, `order_date`, `employee`.

First 3 rows:

| company_name | order_id | order_date | employee |
|---|---|---|---|
| Alfreds Futterkiste | 10248 | 1996-01-01 | Davolio |
| Blauer See Delikatessen | 10344 | 1996-01-13 | King |
| Frankenversand | 10272 | 1996-01-25 | King |

Last row: Blauer See Delikatessen · 10253 · 1998-06-06 · Suyama

**Order.** deterministic: ORDER BY keys (order_date, order_id) unique across all 13 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes german<-[], subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > select > order by.

### C14. CTE with aggregation

Dataset: `northwind`

```sql
WITH category_stats AS (
  SELECT category_id, COUNT(*) AS n_products, ROUND(AVG(unit_price), 2) AS avg_price, SUM(units_in_stock) AS stock
  FROM products
  GROUP BY category_id
)
SELECT c.category_name, s.n_products, s.avg_price, s.stock
FROM category_stats s
JOIN categories c ON c.category_id = s.category_id
WHERE s.n_products >= 8
ORDER BY s.avg_price DESC, c.category_name
```

**Expected structure.** 1 CTE with GROUP BY and 3 aggregates (COUNT, AVG, SUM) over products; main block joins it to categories and filters on an aggregate column (acts like HAVING). Dependencies: main -> category_stats -> products; main -> categories.

**Real result.** 5 rows. Columns: `category_name`, `n_products`, `avg_price`, `stock`.

First 3 rows:

| category_name | n_products | avg_price | stock |
|---|---|---|---|
| Beverages | 12 | 37.98 | 744 |
| Dairy Products | 10 | 28.73 | 650 |
| Confections | 13 | 25.16 | 738 |

Last row: Seafood · 12 · 20.68 · 687

**Order.** deterministic: ORDER BY keys (avg_price, category_name) unique across all 5 rows

**Construct checks (run on the same database).** PASS: the filter on n_products removes at least one category.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes category_stats<-[], subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select > order by.

### C15. Window function with PARTITION BY

Dataset: `northwind`

```sql
SELECT category_id, product_id, product_name, unit_price,
       RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank
FROM products
WHERE category_id IN (1, 2)
ORDER BY category_id, price_rank, product_id
```

**Expected structure.** 1 block with 1 window function: RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC). 2 partitions (categories 1 and 2). Rank restarts at 1 in each partition.

**Real result.** 24 rows. Columns: `category_id`, `product_id`, `product_name`, `unit_price`, `price_rank`.

First 3 rows:

| category_id | product_id | product_name | unit_price | price_rank |
|---|---|---|---|---|
| 1 | 38 | Côte de Blaye | 263.50 | 1 |
| 1 | 43 | Ipoh Coffee | 46.00 | 2 |
| 1 | 2 | Chang | 19.00 | 3 |

Last row: 2 · 3 · Aniseed Syrup · 10.00 · 12

**Order.** deterministic: ORDER BY keys (category_id, price_rank, product_id) unique across all 24 rows

**Construct checks (run on the same database).** PASS: rank restarts: two rows have price_rank 1 (one per partition) or more with ties.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 1, branches 1. Visualizer (`lib/visualize`) stages: from > where > window > select > order by.

### C16. Multiple window functions

Dataset: `northwind`

```sql
SELECT o.employee_id, o.order_id, o.order_date, o.freight,
       ROW_NUMBER() OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS nth_order,
       SUM(o.freight) OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS running_freight,
       LAG(o.order_date) OVER (PARTITION BY o.employee_id ORDER BY o.order_date, o.order_id) AS previous_order_date,
       ROUND(AVG(o.freight) OVER (PARTITION BY o.employee_id), 2) AS employee_avg_freight,
       COUNT(*) OVER () AS all_rows
FROM orders o
WHERE o.employee_id IN (1, 2, 3)
ORDER BY o.employee_id, nth_order
```

**Expected structure.** 1 block with 5 window functions over 3 window definitions: (PARTITION BY employee_id ORDER BY order_date, order_id) for ROW_NUMBER, running SUM (default frame RANGE UNBOUNDED PRECEDING..CURRENT ROW) and LAG; (PARTITION BY employee_id) for AVG; () for COUNT over the whole filtered set. 3 partitions.

**Real result.** 33 rows. Columns: `employee_id`, `order_id`, `order_date`, `freight`, `nth_order`, `running_freight`, `previous_order_date`, `employee_avg_freight`, `all_rows`.

First 3 rows:

| employee_id | order_id | order_date | freight | nth_order | running_freight | previous_order_date | employee_avg_freight | all_rows |
|---|---|---|---|---|---|---|---|---|
| 1 | 10248 | 1996-01-01 | 129.69 | 1 | 129.69 | NULL | 97.52 | 33 |
| 1 | 10284 | 1996-01-09 | 166.73 | 2 | 296.42 | 1996-01-01 | 97.52 | 33 |
| 1 | 10320 | 1996-01-17 | 175.89 | 3 | 472.31 | 1996-01-09 | 97.52 | 33 |

Last row: 3 · 10331 · 1998-12-28 · 180.08 · 11 · 1346.30 · 1998-12-20 · 122.39 · 33

**Order.** deterministic: ORDER BY keys (employee_id, nth_order) unique across all 33 rows

**Construct checks (run on the same database).** PASS: LAG is NULL exactly once per partition (3 times).

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 5, branches 1. Visualizer (`lib/visualize`) stages: from > where > window > select > order by.

### C17. CASE with aggregation

Dataset: `northwind`

```sql
SELECT c.category_name,
       COUNT(*) AS products,
       SUM(CASE WHEN p.unit_price < 20 THEN 1 ELSE 0 END) AS budget,
       SUM(CASE WHEN p.unit_price BETWEEN 20 AND 50 THEN 1 ELSE 0 END) AS mid_range,
       SUM(CASE WHEN p.unit_price > 50 THEN 1 ELSE 0 END) AS premium,
       ROUND(AVG(CASE WHEN p.discontinued THEN p.unit_price END), 2) AS avg_discontinued_price
FROM products p
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY c.category_name
```

**Expected structure.** 1 block: products JOIN categories -> GROUP BY category_name -> 4 CASE expressions inside aggregates (3 conditional counts via SUM(CASE ... 1 ELSE 0), 1 AVG over CASE without ELSE so non-matching rows are NULL and ignored).

**Real result.** 8 rows. Columns: `category_name`, `products`, `budget`, `mid_range`, `premium`, `avg_discontinued_price`.

First 3 rows:

| category_name | products | budget | mid_range | premium | avg_discontinued_price |
|---|---|---|---|---|---|
| Beverages | 12 | 10 | 1 | 1 | 4.50 |
| Condiments | 12 | 5 | 7 | 0 | 21.35 |
| Confections | 13 | 8 | 4 | 1 | NULL |

Last row: Seafood · 12 · 8 · 3 · 1 · NULL

**Order.** deterministic: ORDER BY keys (category_name) unique across all 8 rows

**Construct checks (run on the same database).** PASS: budget + mid_range + premium = products in every row; PASS: avg_discontinued_price is NULL for at least one category and set for at least one.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > group by > select > order by.

### C18. UNION ALL

Dataset: `northwind`

```sql
SELECT country, 'customer' AS source FROM customers WHERE country IN ('Brazil', 'Italy', 'Japan')
UNION ALL
SELECT country, 'supplier' AS source FROM suppliers WHERE country IN ('Brazil', 'Italy', 'Japan')
ORDER BY country, source
```

**Expected structure.** 2 branches combined by UNION ALL (keeps duplicates), then ORDER BY applies to the combined result. Branch 1: customers; branch 2: suppliers. Same column count and compatible types.

**Real result.** 17 rows. Columns: `country`, `source`.

First 3 rows:

| country | source |
|---|---|
| Brazil | customer |
| Brazil | customer |
| Brazil | customer |

Last row: Japan · supplier

**Order.** ORDER BY (country, source) covers every output column. Its ties are rows that are identical in every column (duplicates kept by UNION ALL by design), so the visible sequence is deterministic. A comparison by key uniqueness would wrongly call it nondeterministic.

**Construct checks (run on the same database).** PASS: UNION ALL keeps duplicates: more rows than UNION.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 2. Visualizer (`lib/visualize`) stages: union > order by.

### C19. Complex: CTEs + JOINs + subqueries + aggregation

Dataset: `northwind`

```sql
WITH order_value AS (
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
ORDER BY cv.revenue DESC, c.company_name
```

**Expected structure.** 2 CTEs: order_value (orders JOIN order_details GROUP BY order) <- customer_value (GROUP BY customer over order_value). Main block: customer_value JOIN customers; WHERE has an uncorrelated scalar subquery over customer_value (AVG) and an uncorrelated IN subquery over suppliers; SELECT list has a CORRELATED scalar subquery (order_value JOIN employees, correlated on ov.customer_id = cv.customer_id, with GROUP BY, ORDER BY aggregate, LIMIT 1). order_value is referenced twice (customer_value and the correlated subquery); customer_value twice (FROM and the AVG subquery).

**Real result.** 24 rows. Columns: `company_name`, `country`, `orders`, `revenue`, `top_employee`.

First 3 rows:

| company_name | country | orders | revenue | top_employee |
|---|---|---|---|---|
| Folk och fä HB | Sweden | 2 | 12905.32 | Suyama |
| Gourmet Lanchonetes | Brazil | 1 | 9578.85 | Peacock |
| Bólido Comidas preparadas | Spain | 2 | 8095.04 | Dodsworth |

Last row: Vaffeljernet · Denmark · 1 · 1580.16 · Fuller

**Order.** deterministic: ORDER BY keys (revenue, company_name) unique across all 24 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes order_value<-[] customer_value<-[order_value], subqueries 3, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > group by > select > order by.

### C20. Complex analytical: window functions + multiple CTEs

Dataset: `northwind`

```sql
WITH monthly AS (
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
ORDER BY cm.month, cm.rk, cm.country
```

**Expected structure.** 3 CTEs: monthly (orders JOIN customers JOIN order_details GROUP BY month, country); country_month (reads monthly; 3 window functions over 2 windows: RANK by month, running SUM with explicit ROWS frame and LAG by country); yearly (reads monthly; GROUP BY year, country). monthly is referenced by 2 CTEs (fan-out). Main: country_month JOIN yearly on 2 conditions, WHERE rk <= 2 filters AFTER the windows were computed (window then filter), ORDER BY 3 keys.

**Real result.** 24 rows. Columns: `month`, `country`, `revenue`, `rk`, `running_revenue`, `change_vs_prev`, `pct_of_year`.

First 3 rows:

| month | country | revenue | rk | running_revenue | change_vs_prev | pct_of_year |
|---|---|---|---|---|---|---|
| 1996-01-01 | Germany | 2260.07 | 1 | 2260.07 | NULL | 45.3 |
| 1996-01-01 | Mexico | 1701.00 | 2 | 1701.00 | NULL | 47.8 |
| 1996-04-01 | France | 4018.54 | 1 | 4209.97 | 3827.12 | 73.8 |

Last row: 1998-12-01 · USA · 2729.91 · 2 · 11055.18 · 2643.46 · 80.3

**Order.** deterministic: ORDER BY keys (month, rk, country) unique across all 24 rows

**Construct checks (run on the same database).** PASS: change_vs_prev is NULL for a country's first month and non-NULL elsewhere.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 12 col 70:"), fell back to the clause splitter; ctes none, subqueries 3, windows 0, branches 0. Visualizer (`lib/visualize`) stages: from > where > select > order by.

## Additional constructs

### X01. Recursive CTE (Northwind reporting chain)

Dataset: `northwind`

```sql
WITH RECURSIVE chain AS (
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
ORDER BY depth, employee_id
```

**Expected structure.** 1 recursive CTE: anchor (employees WHERE reports_to IS NULL: Andrew Fuller) UNION ALL recursive term (employees JOIN chain). 3 levels: depth 1 = 1 row, depth 2 = 5 rows, depth 3 = 3 rows. The recursive term references the CTE itself (self-dependency).

**Real result.** 9 rows. Columns: `employee_id`, `name`, `depth`, `path`.

First 3 rows:

| employee_id | name | depth | path |
|---|---|---|---|
| 2 | Andrew Fuller | 1 | Andrew Fuller |
| 1 | Nancy Davolio | 2 | Andrew Fuller > Nancy Davolio |
| 3 | Janet Leverling | 2 | Andrew Fuller > Janet Leverling |

Last row: 9 · Anne Dodsworth · 3 · Andrew Fuller > Steven Buchanan > Anne Dodsworth

**Order.** deterministic: ORDER BY keys (depth, employee_id) unique across all 9 rows

**Construct checks (run on the same database).** PASS: depths 1, 2, 3 with 1, 5, 3 rows.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 1 col 22:"), fell back to the clause splitter; ctes none, subqueries 1, windows 0, branches 0. Visualizer (`lib/visualize`) stages: from > select > order by.

### X02. Recursive CTE (HR hierarchy depth, second dataset)

Dataset: `hr`

```sql
WITH RECURSIVE org AS (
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
ORDER BY level
```

**Expected structure.** 1 recursive CTE over the HR dataset (anchor: employees with NULL manager_id, which includes the CEO and one contractor) + aggregation in the main block (GROUP BY level).

**Real result.** 4 rows. Columns: `level`, `employees`.

First 3 rows:

| level | employees |
|---|---|
| 0 | 2 |
| 1 | 9 |
| 2 | 8 |

Last row: 3 · 181

**Order.** deterministic: ORDER BY keys (level) unique across all 4 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 1 col 20:"), fell back to the clause splitter; ctes none, subqueries 1, windows 0, branches 0. Visualizer (`lib/visualize`) stages: from > group by > select > order by.

### X03. INTERSECT

Dataset: `northwind`

```sql
SELECT country FROM customers
INTERSECT
SELECT country FROM suppliers
ORDER BY country
```

**Expected structure.** 2 branches, INTERSECT (distinct): countries that have both customers and suppliers. ORDER BY applies to the combined result.

**Real result.** 12 rows. Columns: `country`.

First 3 rows:

| country |
|---|
| Brazil |
| Canada |
| Denmark |

Last row: USA

**Order.** deterministic: ORDER BY keys (country) unique across all 12 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 2 col 1:"), fell back to the clause splitter; ctes none, subqueries 0, windows 0, branches 2. Visualizer (`lib/visualize`) stages: intersect > order by.

### X04. EXCEPT

Dataset: `northwind`

```sql
SELECT country FROM customers
EXCEPT
SELECT country FROM suppliers
ORDER BY country
```

**Expected structure.** 2 branches, EXCEPT (distinct): countries with customers but no supplier. Order of branches matters (not commutative).

**Real result.** 9 rows. Columns: `country`.

First 3 rows:

| country |
|---|
| Argentina |
| Austria |
| Belgium |

Last row: Venezuela

**Order.** deterministic: ORDER BY keys (country) unique across all 9 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 2 col 1:"), fell back to the clause splitter; ctes none, subqueries 0, windows 0, branches 2. Visualizer (`lib/visualize`) stages: except > order by.

## Malformed queries

### M01. Malformed: misspelled keyword

Dataset: `northwind`

```sql
SELEC product_name FROM products
```

**Expected structure.** Syntax error at the first token. Nothing to visualise; the parser and PostgreSQL both reject it.

**Real result.** Error from PostgreSQL (PGlite via `execute()`): `SQL_ERROR`: "syntax error at or near "SELEC"", position 1.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 1 col 7:"), fell back to the clause splitter; ctes none, subqueries 0, windows 0, branches 0. Visualizer (`lib/visualize`): unsupported, "Only SELECT queries can be visualized.".

### M02. Malformed: unbalanced parenthesis

Dataset: `northwind`

```sql
SELECT * FROM (SELECT product_id, unit_price FROM products WHERE unit_price > 10 ORDER BY 1
```

**Expected structure.** Syntax error at end of input (missing ')' and alias). Parser should fail with a location at the end.

**Real result.** Error from PostgreSQL (PGlite via `execute()`): `SQL_ERROR`: "syntax error at end of input", position 92.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Unexpected end of input"), fell back to the clause splitter; ctes none, subqueries 1, windows 0, branches 0. Visualizer (`lib/visualize`) stages: from! > select! > select! (stage errors: "syntax error at end of input").

### M03. Malformed: unknown column (parses, fails at execution)

Dataset: `northwind`

```sql
SELECT product_nme, unit_price FROM products WHERE unit_price > 10
```

**Expected structure.** Syntactically valid; semantic error from PostgreSQL (column does not exist). A parser-only check passes; only execution finds it.

**Real result.** Error from PostgreSQL (PGlite via `execute()`): `SQL_ERROR`: "column "product_nme" does not exist", position 8.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > where > select! > select! (stage errors: "column "product_nme" does not exist").

### M04. Malformed: column not in GROUP BY

Dataset: `northwind`

```sql
SELECT category_id, product_name, COUNT(*) FROM products GROUP BY category_id
```

**Expected structure.** Syntactically valid; semantic error (product_name must appear in GROUP BY or an aggregate).

**Real result.** Error from PostgreSQL (PGlite via `execute()`): `SQL_ERROR`: "column "products.product_name" must appear in the GROUP BY clause or be used in an aggregate function", position 21.

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > group by > select! > select! (stage errors: "column "products.product_name" must appear in the GROUP BY clause or be used in an aggregate function").

## Unsupported or edge constructs

### U01. Edge: LATERAL join (top 2 products per category)

Dataset: `northwind`

```sql
SELECT c.category_id, c.category_name, top2.product_name, top2.unit_price
FROM categories c
CROSS JOIN LATERAL (
  SELECT p.product_name, p.unit_price
  FROM products p
  WHERE p.category_id = c.category_id
  ORDER BY p.unit_price DESC, p.product_id
  LIMIT 2
) AS top2
ORDER BY c.category_id, top2.unit_price DESC, top2.product_name
```

**Expected structure.** LATERAL derived table correlated on c.category_id (per-outer-row subquery in FROM, with ORDER BY + LIMIT). 8 categories x 2 = 16 rows.

**Real result.** 16 rows. Columns: `category_id`, `category_name`, `product_name`, `unit_price`.

First 3 rows:

| category_id | category_name | product_name | unit_price |
|---|---|---|---|
| 1 | Beverages | Côte de Blaye | 263.50 |
| 1 | Beverages | Ipoh Coffee | 46.00 |
| 2 | Condiments | Vegie-spread | 43.90 |

Last row: 8 · Seafood · Ikura · 31.00

**Order.** deterministic: ORDER BY keys (category_id, unit_price, product_name) unique across all 16 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 1, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > select > order by.

### U02. Edge: GROUPING SETS

Dataset: `northwind`

```sql
SELECT ship_country, ship_via, COUNT(*) AS orders, SUM(freight) AS freight
FROM orders
WHERE ship_country IN ('Germany', 'USA')
GROUP BY GROUPING SETS ((ship_country, ship_via), (ship_country), ())
ORDER BY ship_country NULLS LAST, ship_via NULLS LAST
```

**Expected structure.** GROUPING SETS: 3 grouping levels in one GROUP BY (detail, per-country subtotal, grand total). NULL in a grouping column means 'all', not a NULL value.

**Real result.** 9 rows. Columns: `ship_country`, `ship_via`, `orders`, `freight`.

First 3 rows:

| ship_country | ship_via | orders | freight |
|---|---|---|---|
| Germany | 1 | 5 | 623.09 |
| Germany | 2 | 5 | 408.32 |
| Germany | 3 | 3 | 423.60 |

Last row: NULL · NULL · 26 · 2680.62

**Order.** deterministic: ORDER BY keys (ship_country, ship_via) unique across all 9 rows

**Construct checks (run on the same database).** PASS: contains the grand-total row (both NULL).

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): **failed** ("Syntax error at line 4 col 24:"), fell back to the clause splitter; ctes none, subqueries 0, windows 0, branches 0. Visualizer (`lib/visualize`) stages: from > where > group by! > select > order by (stage errors: "syntax error at or near "(" (if GROUP BY uses a SELECT alias, the groups can't be shown separately)").

### U03. Edge: volatile random()

Dataset: `northwind`

```sql
SELECT product_id, product_name FROM products ORDER BY random() LIMIT 3
```

**Expected structure.** Volatile function: every execution returns different rows. Re-executing derived stage queries would NOT reproduce the user's result; must be flagged (sqlAst.volatileFunctions).

**Real result.** 3 rows. Columns: `product_id`, `product_name`.

First 3 rows of one run (they change on every run):

| product_id | product_name |
|---|---|
| 27 | Schoggi Schokolade |
| 56 | Gnocchi di nonna Alice |
| 60 | Camembert Pierrot |

**Order.** volatile: second run first rows [[34,"Sasquatch Ale"],[6,"Grandma's Boysenberry Spread"],[48,"Chocolade"]]

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1, volatile random(). Visualizer (`lib/visualize`) stages: from > select > order by > limit; volatile flagged random().

### U04. Edge: DISTINCT ON

Dataset: `northwind`

```sql
SELECT DISTINCT ON (category_id) category_id, product_name, unit_price
FROM products
ORDER BY category_id, unit_price DESC, product_id
```

**Expected structure.** PostgreSQL-specific DISTINCT ON: keeps the first row per category_id according to ORDER BY (most expensive product per category).

**Real result.** 8 rows. Columns: `category_id`, `product_name`, `unit_price`.

First 3 rows:

| category_id | product_name | unit_price |
|---|---|---|
| 1 | Côte de Blaye | 263.50 |
| 2 | Vegie-spread | 43.90 |
| 3 | Sir Rodney's Marmalade | 81.00 |

Last row: 8 · Carnarvon Tigers · 62.50

**Order.** deterministic: ORDER BY keys (category_id) unique across all 8 rows

**Baseline today.** Parser (`lib/sqlAst.analyze`, pgsql-ast-parser 12.0.2): parsed; ctes none, subqueries 0, windows 0, branches 1. Visualizer (`lib/visualize`) stages: from > select > distinct > order by.

## What the cases show about today's code (baseline defects)

Each item comes from running the cases above. Agent B owns the parser findings: see `docs/sqlviz-audit/B_AUDIT.md`, which reaches the same result on a 174-query corpus.

1. **pgsql-ast-parser 12.0.2 rejects 5 of the constructs.**
   - The rejected constructs: `WITH RECURSIVE` without a column list (X01, X02), `INTERSECT`/`EXCEPT` (X03, X04), window frames `ROWS BETWEEN …` (C20) and `GROUPING SETS` (U02).
   - Minimal repro, `npx vite-node /private/tmp/claude-501/s/043377805808/scratchpad/sF/parse-min.ts`. It returned FAIL for those 5 constructs and OK for `LATERAL`, `DISTINCT ON` and `FILTER`.
   - On these queries `analyze()` falls back to the clause splitter. It then reports no CTEs at all for C20, X01 and X02, even though C20 has 3 CTEs.
2. **A phantom GROUP BY stage appears for an aggregate inside a scalar subquery.** Affects C05 and C19.
   - `visualize.ts:139` decides `grouped` with the regex `AGG` (`visualize.ts:67`), tested against the whole SELECT text.
   - So `(SELECT AVG(unit_price) FROM products)` in the select list makes an ungrouped query show a "group by" stage.
3. **CTE bodies are never staged.** C11–C14, C19, C20, X01 and X02 show only the main block's clauses.
   - For C12, the 3-CTE chain line → order_totals → big_orders appears as `from > select > order by > limit`.
4. **Subqueries are not staged** (C05–C10, C19). Correlation is not shown (C07, C08, C19).
   - The nesting in C09 (depth 4) is invisible: the stages are `from > where > select > order by`.
5. **Errors are reported badly.**
   - M01, a typo in the first keyword, gets "Only SELECT queries can be visualized.", which is misleading.
   - M02, M03 and M04 build a partial stage list that repeats the engine error 2–3 times instead of one clear message.
6. **GROUPING SETS produces broken derived SQL.** U02's group-by stage shows `syntax error at or near "("`, plus a hint about SELECT aliases that does not apply.
7. **What works today.**
   - `volatile` is flagged for `random()` (U03).
   - The set-operation stages work for UNION ALL, INTERSECT and EXCEPT. They come from the clause splitter, even when the AST parser fails.
   - Window queries get a `window` stage (C15, C16), but not C20, where the parser fails.
   - DISTINCT ON gets a `distinct` stage (U04).
   - Every non-error case's final row count matches `execute()`.

## Completeness

- All 20 required cases are present, run and verified: C01–C20.
- The additions are all present:
  - recursive CTE ×2 (X01 Northwind, X02 HR);
  - INTERSECT (X03) and EXCEPT (X04);
  - 4 malformed (M01–M04): 2 syntax errors and 2 semantic errors that only execution finds;
  - 4 unsupported or edge constructs (U01 LATERAL, U02 GROUPING SETS, U03 volatile `random()`, U04 DISTINCT ON).
- Every query that is not an error returns rows. Every one except U03 has a verified total order.
- Every construct check passes: 25 of 25.
