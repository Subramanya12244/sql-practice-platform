// Candidate questions for the SQL bank (audit SQL-011) and the renderer of docs/roadmap/PHASE3_SQL_QUESTIONS_BRIEF.md.
//
// The question sources live in the sibling repository northwind-sql-practice, which this phase does not edit. This file holds
// the reference queries and the learning goals; `build-sql-questions-brief.ts` runs every reference on the reduced PGlite
// database the learner runs on (public/data/northwind.sql, through the grader's own `runRaw`) and writes the brief with the
// results it really got. `src/test/siteSqlContent.test.ts` fails when the committed brief no longer matches.
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SqlDb } from "../src/site/lib/sqlRunner";
import { derivePolicy } from "../src/site/workspace/adapters/sql/policy";
import { cellText, realResult, type RealResult } from "./expectedOutput";

export interface Candidate {
  /** Proposed question number (the bank ends at Q208). */
  no: number;
  title: string;
  tier: "beginner" | "gap";
  /** Proposed topic folder in the sibling repository. */
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tables: string[];
  concepts: string[];
  goal: string;
  problem: string;
  reference: string;
  /** Grader sort keys (`orderBy` of the question file); null when row order is not part of the answer. */
  orderBy: { column: string; desc: boolean }[] | null;
  note?: string;
}

const asc = (...c: string[]) => c.map((column) => ({ column, desc: false }));

export const BEGINNER_TOPIC = "00_Basics_Select_Filter";

export const CANDIDATES: Candidate[] = [
  // ------------------------------------------------------------------------------------------------ beginner ladder
  {
    no: 209, title: "List All Categories", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["categories"],
    concepts: ["SELECT", "ORDER BY"],
    goal: "First query: choose columns and sort.",
    problem: "Return every product category with its id, name and description, in id order.",
    reference: "SELECT category_id, category_name, description\nFROM categories\nORDER BY category_id;",
    orderBy: asc("category_id"),
  },
  {
    no: 210, title: "Customers In Germany", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["customers"],
    concepts: ["WHERE", "text equality", "ORDER BY"],
    goal: "Filter rows with WHERE; strings are quoted with single quotes.",
    problem: "Return the id, company name and city of every customer in Germany, sorted by company name.",
    reference: "SELECT customer_id, company_name, city\nFROM customers\nWHERE country = 'Germany'\nORDER BY company_name, customer_id;",
    orderBy: asc("company_name", "customer_id"),
  },
  {
    no: 211, title: "Countries Our Customers Live In", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["customers"],
    concepts: ["DISTINCT", "ORDER BY"],
    goal: "Remove duplicates with DISTINCT.",
    problem: "List each country that has at least one customer, once, in alphabetical order.",
    reference: "SELECT DISTINCT country\nFROM customers\nORDER BY country;",
    orderBy: asc("country"),
  },
  {
    no: 212, title: "Products Priced Above 50", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["WHERE", "comparison operators", "ORDER BY DESC"],
    goal: "Numeric comparison and descending sort.",
    problem: "Return the id, name and unit price of products that cost more than 50, most expensive first; break price ties by product id.",
    reference: "SELECT product_id, product_name, unit_price\nFROM products\nWHERE unit_price > 50\nORDER BY unit_price DESC, product_id;",
    orderBy: [{ column: "unit_price", desc: true }, { column: "product_id", desc: false }],
  },
  {
    no: 213, title: "Mid-Priced Products", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["BETWEEN", "inclusive bounds"],
    goal: "BETWEEN includes both ends.",
    problem: "Return the id, name and price of products whose unit price is between 10 and 20 inclusive, cheapest first; break ties by product id.",
    reference: "SELECT product_id, product_name, unit_price\nFROM products\nWHERE unit_price BETWEEN 10 AND 20\nORDER BY unit_price, product_id;",
    orderBy: asc("unit_price", "product_id"),
  },
  {
    no: 214, title: "Customers In North America", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["customers"],
    concepts: ["IN", "multi-column ORDER BY"],
    goal: "IN replaces a chain of ORs.",
    problem: "Return id, company name and country of customers in the USA, Canada or Mexico, ordered by country, then company name, then customer id.",
    reference: "SELECT customer_id, company_name, country\nFROM customers\nWHERE country IN ('USA', 'Canada', 'Mexico')\nORDER BY country, company_name, customer_id;",
    orderBy: asc("country", "company_name", "customer_id"),
  },
  {
    no: 215, title: "Five Cheapest Products", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["ORDER BY", "LIMIT", "tie-break"],
    goal: "LIMIT after ORDER BY; a tie-breaker makes the answer unique.",
    problem: "Return the id, name and price of the five cheapest products. If prices tie, the lower product id comes first.",
    reference: "SELECT product_id, product_name, unit_price\nFROM products\nORDER BY unit_price, product_id\nLIMIT 5;",
    orderBy: asc("unit_price", "product_id"),
  },
  {
    no: 216, title: "Product Catalogue Page 2", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["LIMIT", "OFFSET", "pagination"],
    goal: "Page through a sorted list with LIMIT and OFFSET.",
    problem: "The catalogue shows 10 products per page in product id order. Return the id and name of the products on page 2.",
    reference: "SELECT product_id, product_name\nFROM products\nORDER BY product_id\nLIMIT 10 OFFSET 10;",
    orderBy: asc("product_id"),
  },
  {
    no: 217, title: "Companies Starting With A", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["customers"],
    concepts: ["LIKE", "wildcards"],
    goal: "Pattern matching with LIKE and %.",
    problem: "Return the id and company name of customers whose company name starts with the letter A, alphabetically.",
    reference: "SELECT customer_id, company_name\nFROM customers\nWHERE company_name LIKE 'A%'\nORDER BY company_name, customer_id;",
    orderBy: asc("company_name", "customer_id"),
  },
  {
    no: 218, title: "Orders Not Shipped Yet", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["orders"],
    concepts: ["IS NULL", "NULL is not a value"],
    goal: "NULL is tested with IS NULL, never with = NULL.",
    problem: "Return the id, customer, order date and required date of orders that have no shipped date, oldest order first (ties by order id).",
    reference: "SELECT order_id, customer_id, order_date, required_date\nFROM orders\nWHERE shipped_date IS NULL\nORDER BY order_date, order_id;",
    orderBy: asc("order_date", "order_id"),
  },
  {
    no: 219, title: "Stock Value Of Active Products", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["computed column", "alias", "AND", "boolean column"],
    goal: "Compute a column, name it with AS, combine conditions with AND.",
    problem: "For products that are not discontinued and have stock, return the name, unit price, units in stock and stock_value (price times units), largest stock value first; break ties by product id.",
    reference: "SELECT product_name, unit_price, units_in_stock, unit_price * units_in_stock AS stock_value\nFROM products\nWHERE NOT discontinued AND units_in_stock > 0\nORDER BY stock_value DESC, product_id;",
    orderBy: [{ column: "stock_value", desc: true }, { column: "product_id", desc: false }],
    note: "The tie-break column product_id is not selected; the grader compares columns and the order of the selected ones only.",
  },
  {
    no: 220, title: "Employee Directory", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["employees"],
    concepts: ["string concatenation", "alias", "ORDER BY date"],
    goal: "Build a text value with || and sort by a date.",
    problem: "Return each employee's full_name (first name, a space, last name), title and hire date, earliest hire first.",
    reference: "SELECT first_name || ' ' || last_name AS full_name, title, hire_date\nFROM employees\nORDER BY hire_date, employee_id;",
    orderBy: asc("hire_date"),
  },
  {
    no: 221, title: "How Many Orders, How Many Shipped", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["orders"],
    concepts: ["COUNT(*)", "COUNT(column)", "NULL"],
    goal: "COUNT(*) counts rows; COUNT(column) skips NULLs.",
    problem: "Return one row with total_orders (all orders) and shipped_orders (orders that have a shipped date).",
    reference: "SELECT COUNT(*) AS total_orders, COUNT(shipped_date) AS shipped_orders\nFROM orders;",
    orderBy: null,
  },
  {
    no: 222, title: "Price Summary", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["MIN", "MAX", "AVG", "ROUND"],
    goal: "Aggregate a whole table into one row.",
    problem: "Return one row with products (how many), cheapest, dearest and average_price (rounded to 2 decimals) over all products.",
    reference: "SELECT COUNT(*) AS products, MIN(unit_price) AS cheapest, MAX(unit_price) AS dearest, ROUND(AVG(unit_price), 2) AS average_price\nFROM products;",
    orderBy: null,
  },
  {
    no: 223, title: "Heavy Freight Orders In 1997", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["orders"],
    concepts: ["date range", "AND", "half-open interval"],
    goal: "Filter a date range with >= and < instead of BETWEEN on a calendar year.",
    problem: "Return id, order date and freight of orders placed in 1997 whose freight is above 50, highest freight first (ties by order id).",
    reference: "SELECT order_id, order_date, freight\nFROM orders\nWHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01'\n  AND freight > 50\nORDER BY freight DESC, order_id;",
    orderBy: [{ column: "freight", desc: true }, { column: "order_id", desc: false }],
  },
  {
    no: 224, title: "Beverages And Condiments By Price", tier: "beginner", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["products"],
    concepts: ["IN", "ORDER BY two keys", "DESC"],
    goal: "Sort by two keys with different directions.",
    problem: "For categories 1 and 2, return category id, product name and price, ordered by category id and, inside a category, dearest first (ties by product id).",
    reference: "SELECT category_id, product_name, unit_price\nFROM products\nWHERE category_id IN (1, 2)\nORDER BY category_id, unit_price DESC, product_id;",
    orderBy: [{ column: "category_id", desc: false }, { column: "unit_price", desc: true }],
    note: "product_id is the last tie-breaker and is not selected; the problem text names it, so the order is unique.",
  },

  // ------------------------------------------------------------------------------------------------ gap filling
  {
    no: 225, title: "Orders Per Year With A Grand Total", tier: "gap", topic: "02_GroupBy_Having", difficulty: "Medium", tables: ["orders"],
    concepts: ["ROLLUP", "EXTRACT"],
    goal: "ROLLUP adds a grand-total row; the total row has NULL in the grouped column.",
    problem: "Return the number of orders per order year, plus one extra row with the total over all years. Show the year as an integer column order_year (NULL on the total row) and order_count. Years ascending, total last.",
    reference: "SELECT EXTRACT(YEAR FROM order_date)::int AS order_year, COUNT(*) AS order_count\nFROM orders\nGROUP BY ROLLUP (EXTRACT(YEAR FROM order_date)::int)\nORDER BY order_year NULLS LAST;",
    orderBy: asc("order_year"),
    note: "ORDER BY ... NULLS LAST is part of the answer; ascending order already puts NULL last in PostgreSQL.",
  },
  {
    no: 226, title: "Category And Year Subtotals", tier: "gap", topic: "02_GroupBy_Having", difficulty: "Hard", tables: ["order_details", "orders", "products", "categories"],
    concepts: ["ROLLUP", "GROUPING()", "CASE", "CTE"],
    goal: "ROLLUP with two levels; GROUPING() tells a subtotal NULL from a real NULL.",
    problem: "Sum the quantity sold (units_sold) per product category and order year, with a subtotal row per category and a grand total row. Return category (the category name, the text 'ALL CATEGORIES' on the grand total), year (the year as text, the text 'subtotal' on a category subtotal row) and units_sold. Order by category name (grand total last), then year (subtotal last).",
    reference:
      "WITH lines AS (\n" +
      "  SELECT c.category_name, EXTRACT(YEAR FROM o.order_date)::int AS order_year, d.quantity\n" +
      "  FROM order_details d\n" +
      "  JOIN orders o ON o.order_id = d.order_id\n" +
      "  JOIN products p ON p.product_id = d.product_id\n" +
      "  JOIN categories c ON c.category_id = p.category_id\n" +
      ")\n" +
      "SELECT CASE WHEN GROUPING(category_name) = 1 THEN 'ALL CATEGORIES' ELSE category_name END AS category,\n" +
      "       CASE WHEN GROUPING(order_year) = 1 THEN 'subtotal' ELSE order_year::text END AS year,\n" +
      "       SUM(quantity) AS units_sold\n" +
      "FROM lines\n" +
      "GROUP BY ROLLUP (category_name, order_year)\n" +
      "ORDER BY GROUPING(category_name), category_name, GROUPING(order_year), order_year;",
    orderBy: null,
    note: "The ORDER BY uses expressions, not output columns, so the grader's orderBy cannot name them: store sortRequired true and no orderBy (the whole result order is compared). Every category sold in every year, so the subtotals are not degenerate.",
  },
  {
    no: 227, title: "Orders By Employee And By Shipper In One Result", tier: "gap", topic: "02_GroupBy_Having", difficulty: "Hard", tables: ["orders"],
    concepts: ["GROUPING SETS", "GROUPING()", "UNION ALL alternative"],
    goal: "One scan, several independent groupings.",
    problem: "In a single query return the order count per employee, per shipper (ship_via) and overall. Columns: grouping_level ('employee', 'shipper' or 'all'), key (the employee id or shipper id as text, NULL for the overall row) and order_count. Order: employee rows by id (the order with no employee last), then shipper rows by id, then the overall row.",
    reference:
      "SELECT CASE WHEN GROUPING(employee_id) = 0 THEN 'employee' WHEN GROUPING(ship_via) = 0 THEN 'shipper' ELSE 'all' END AS grouping_level,\n" +
      "       COALESCE(employee_id, ship_via)::text AS key,\n" +
      "       COUNT(*) AS order_count\n" +
      "FROM orders\n" +
      "GROUP BY GROUPING SETS ((employee_id), (ship_via), ())\n" +
      "ORDER BY GROUPING(employee_id), GROUPING(ship_via), COALESCE(employee_id, ship_via) NULLS LAST;",
    orderBy: null,
    note: "One order has employee_id NULL: with GROUPING SETS it forms its own employee row whose key is NULL. The expected result has that row; it is the point of the question (GROUPING tells it apart from the total).",
  },
  {
    no: 228, title: "Category By Year Cross-Totals", tier: "gap", topic: "02_GroupBy_Having", difficulty: "Hard", tables: ["order_details", "orders", "products", "categories"],
    concepts: ["CUBE", "GROUPING()", "CTE"],
    goal: "CUBE produces every combination of the grouped columns, including each single-column total.",
    problem: "For the categories Beverages and Condiments, sum the quantity sold (units_sold) for every combination of category and order year, plus the total per category, the total per year and a grand total. Show a rolled-up value as the text 'All' in columns category and year. Order by category (All last), then year (All last).",
    reference:
      "WITH lines AS (\n" +
      "  SELECT c.category_name, EXTRACT(YEAR FROM o.order_date)::int AS order_year, d.quantity\n" +
      "  FROM order_details d\n" +
      "  JOIN orders o ON o.order_id = d.order_id\n" +
      "  JOIN products p ON p.product_id = d.product_id\n" +
      "  JOIN categories c ON c.category_id = p.category_id\n" +
      "  WHERE c.category_name IN ('Beverages', 'Condiments')\n" +
      ")\n" +
      "SELECT CASE WHEN GROUPING(category_name) = 1 THEN 'All' ELSE category_name END AS category,\n" +
      "       CASE WHEN GROUPING(order_year) = 1 THEN 'All' ELSE order_year::text END AS year,\n" +
      "       SUM(quantity) AS units_sold\n" +
      "FROM lines\n" +
      "GROUP BY CUBE (category_name, order_year)\n" +
      "ORDER BY GROUPING(category_name), category_name, GROUPING(order_year), order_year;",
    orderBy: null,
    note: "Expression ORDER BY: store sortRequired true and no orderBy. 2 categories x 3 years + 2 category totals + 3 year totals + 1 grand total = 12 rows.",
  },
  {
    no: 229, title: "Latest Order Of Each Customer", tier: "gap", topic: "13_Date_Time", difficulty: "Medium", tables: ["orders"],
    concepts: ["DISTINCT ON", "ORDER BY tie-break"],
    goal: "DISTINCT ON keeps the first row of each group as defined by ORDER BY.",
    problem: "For each customer who has orders, return the customer id, the id of the most recent order and its order date. If a customer has two orders on the latest date, take the higher order id. Order by customer id.",
    reference: "SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date\nFROM orders\nORDER BY customer_id, order_date DESC, order_id DESC;",
    orderBy: asc("customer_id"),
  },
  {
    no: 230, title: "Most Expensive Product In Each Category", tier: "gap", topic: "03_Category_Product_Analytics", difficulty: "Medium", tables: ["products", "categories"],
    concepts: ["DISTINCT ON", "JOIN"],
    goal: "DISTINCT ON as the short form of the top-1-per-group pattern.",
    problem: "For every category return the category name, the name and the price of its most expensive product (the lower product id wins a price tie). Order by category name.",
    reference: "SELECT DISTINCT ON (c.category_id) c.category_name, p.product_name, p.unit_price\nFROM categories c\nJOIN products p ON p.category_id = c.category_id\nORDER BY c.category_id, p.unit_price DESC, p.product_id;",
    orderBy: asc("category_name"),
    note: "Output order follows category_id, which equals alphabetical category_name order on this dataset (checked in the result below). If the owner prefers independence from that, ORDER BY the DISTINCT ON key only.",
  },
  {
    no: 231, title: "First Order Handled By Each Employee", tier: "gap", topic: "13_Date_Time", difficulty: "Medium", tables: ["orders", "employees"],
    concepts: ["DISTINCT ON", "JOIN", "date ordering"],
    goal: "DISTINCT ON with ascending dates.",
    problem: "For each employee return the employee id, last name, the id and the date of the first order they handled (earliest date, lower order id on a tie). Order by employee id.",
    reference: "SELECT DISTINCT ON (e.employee_id) e.employee_id, e.last_name, o.order_id, o.order_date\nFROM employees e\nJOIN orders o ON o.employee_id = e.employee_id\nORDER BY e.employee_id, o.order_date, o.order_id;",
    orderBy: asc("employee_id"),
  },
  {
    no: 232, title: "Orders In The Last Seven Days (RANGE Frame)", tier: "gap", topic: "12_Window_Functions", difficulty: "Hard", tables: ["orders"],
    concepts: ["window frame", "RANGE", "INTERVAL offset"],
    goal: "A RANGE frame is measured in values of the ORDER BY column, not in rows.",
    problem: "For every order return the order id, the order date and orders_last_7_days: how many orders (this one included) have an order date within the 6 days before this order's date up to and including it. Order by order id.",
    reference: "SELECT order_id, order_date,\n       COUNT(*) OVER (ORDER BY order_date RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW) AS orders_last_7_days\nFROM orders\nORDER BY order_id;",
    orderBy: asc("order_id"),
  },
  {
    no: 233, title: "Running Freight: ROWS Versus RANGE", tier: "gap", topic: "12_Window_Functions", difficulty: "Hard", tables: ["orders"],
    concepts: ["ROWS", "RANGE", "peers", "default frame"],
    goal: "Orders on the same date are peers: a RANGE frame includes all of them, a ROWS frame stops at the current row.",
    problem: "For each order return the order id, the order date, rows_running (running sum of freight with ROWS UNBOUNDED PRECEDING, in order of date then order id) and range_running (running sum of freight over the same ordering by order_date only with RANGE UNBOUNDED PRECEDING). Order by order date then order id.",
    reference: "SELECT order_id, order_date,\n       SUM(freight) OVER (ORDER BY order_date, order_id ROWS UNBOUNDED PRECEDING) AS rows_running,\n       SUM(freight) OVER (ORDER BY order_date RANGE UNBOUNDED PRECEDING) AS range_running\nFROM orders\nORDER BY order_date, order_id;",
    orderBy: asc("order_date", "order_id"),
  },
  {
    no: 234, title: "Days Since A Customer's Previous Order", tier: "gap", topic: "12_Window_Functions", difficulty: "Medium", tables: ["orders"],
    concepts: ["LAG", "PARTITION BY", "date subtraction"],
    goal: "LAG looks at the previous row of the partition; the first row has NULL.",
    problem: "For each order return the customer id, the order id, the order date and days_since_previous: the number of days since the same customer's previous order (NULL for a customer's first order). Order by customer id, then order date, then order id.",
    reference: "SELECT customer_id, order_id, order_date,\n       order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS days_since_previous\nFROM orders\nORDER BY customer_id, order_date, order_id;",
    orderBy: asc("customer_id", "order_date", "order_id"),
  },
  {
    no: 235, title: "Orders Not Handled By Employee 6", tier: "gap", topic: "15_CASE_Conditional", difficulty: "Medium", tables: ["orders"],
    concepts: ["IS DISTINCT FROM", "NULL-safe comparison", "three-valued logic"],
    goal: "<> drops rows where the column is NULL; IS DISTINCT FROM treats NULL as a value.",
    problem: "Return the id and employee id of every order that was not handled by employee 6, including the order that has no employee recorded. Order by order id.",
    reference: "SELECT order_id, employee_id\nFROM orders\nWHERE employee_id IS DISTINCT FROM 6\nORDER BY order_id;",
    orderBy: asc("order_id"),
    note: "Result has one more row than WHERE employee_id <> 6 (the order with NULL employee_id): record both counts in the explanation.",
  },
  {
    no: 236, title: "Largest Order Quantities, Ties Included", tier: "gap", topic: BEGINNER_TOPIC, difficulty: "Medium", tables: ["order_details"],
    concepts: ["FETCH FIRST", "WITH TIES"],
    goal: "FETCH FIRST n ROWS WITH TIES returns every row that ties with the last one, so asking for 3 can return more than 3.",
    problem: "Return the order id, product id and quantity of the order lines with the three largest quantities; if several lines share the third-largest quantity, return all of them. Sort by quantity, largest first; the order of tied lines does not matter.",
    reference: "SELECT order_id, product_id, quantity\nFROM order_details\nORDER BY quantity DESC\nFETCH FIRST 3 ROWS WITH TIES;",
    orderBy: [{ column: "quantity", desc: true }],
    note: "The only ORDER BY key must be quantity: WITH TIES compares all ORDER BY keys, so adding order_id as a tie-breaker would remove the ties. The grader's orderBy handling accepts any order among rows tied on quantity.",
  },
  {
    no: 237, title: "Order Page 3 With OFFSET And FETCH", tier: "gap", topic: BEGINNER_TOPIC, difficulty: "Easy", tables: ["orders"],
    concepts: ["OFFSET", "FETCH FIRST ROWS ONLY", "standard SQL pagination"],
    goal: "The standard-SQL spelling of LIMIT/OFFSET.",
    problem: "Orders are shown 10 per page, ordered by order id. Return the id, customer and date of the orders on page 3 using OFFSET and FETCH FIRST.",
    reference: "SELECT order_id, customer_id, order_date\nFROM orders\nORDER BY order_id\nOFFSET 20 ROWS\nFETCH FIRST 10 ROWS ONLY;",
    orderBy: asc("order_id"),
  },
  {
    no: 238, title: "Two Dearest Products Per Category With LATERAL", tier: "gap", topic: "04_Correlated_Subqueries", difficulty: "Hard", tables: ["categories", "products"],
    concepts: ["LATERAL", "top-N per group", "LIMIT inside a subquery"],
    goal: "LATERAL lets a subquery refer to the row on its left, so LIMIT works per group.",
    problem: "For each category return the category name and its two most expensive products (name and price; the lower product id wins a price tie). Order by category name, then price descending, then product name.",
    reference: "SELECT c.category_name, t.product_name, t.unit_price\nFROM categories c\nCROSS JOIN LATERAL (\n  SELECT p.product_name, p.unit_price\n  FROM products p\n  WHERE p.category_id = c.category_id\n  ORDER BY p.unit_price DESC, p.product_id\n  LIMIT 2\n) t\nORDER BY c.category_name, t.unit_price DESC, t.product_name;",
    orderBy: [{ column: "category_name", desc: false }, { column: "unit_price", desc: true }, { column: "product_name", desc: false }],
  },
  {
    no: 239, title: "Products As JSONB Documents", tier: "gap", topic: "17_JSONB", difficulty: "Medium", tables: ["products"],
    concepts: ["jsonb_build_object", "JSONB value"],
    goal: "Build a JSONB document from columns. jsonb sorts keys, so the output is stable.",
    problem: "For products 1 to 3 return product_id and doc, a JSONB object with the keys name (the product name), price (the unit price) and in_stock (units in stock). Order by product id.",
    reference: "SELECT product_id,\n       jsonb_build_object('name', product_name, 'price', unit_price, 'in_stock', units_in_stock) AS doc\nFROM products\nWHERE product_id <= 3\nORDER BY product_id;",
    orderBy: asc("product_id"),
    note: "The grader compares object values as JSON text. Key order inside jsonb is canonical (shorter keys first, then bytewise), so the learner's key order does not matter.",
  },
  {
    no: 240, title: "Find Discontinued Products Inside A JSONB Document", tier: "gap", topic: "17_JSONB", difficulty: "Hard", tables: ["products"],
    concepts: ["to_jsonb", "@> containment", "->> extraction"],
    goal: "Convert a row to JSONB, test containment with @> and pull a field out as text with ->>.",
    problem: "Convert each product row to JSONB with to_jsonb(p). Return product_id, product_name and the price as text (price_text, taken from the JSONB document with ->>) for products whose document contains {\"discontinued\": true}. Order by product id.",
    reference: "SELECT p.product_id, p.product_name, to_jsonb(p) ->> 'unit_price' AS price_text\nFROM products p\nWHERE to_jsonb(p) @> '{\"discontinued\": true}'\nORDER BY p.product_id;",
    orderBy: asc("product_id"),
  },
  {
    no: 241, title: "Supplier Products As A JSONB Array", tier: "gap", topic: "17_JSONB", difficulty: "Hard", tables: ["products", "suppliers"],
    concepts: ["jsonb_agg", "ORDER BY inside an aggregate", "jsonb_array_length"],
    goal: "Aggregate rows into a JSONB array and measure it.",
    problem: "For suppliers 1 to 3 return the supplier id, the company name, product_names (a JSONB array of the supplier's product names in alphabetical order) and product_count (the length of that array). Order by supplier id.",
    reference: "SELECT s.supplier_id, s.company_name,\n       jsonb_agg(p.product_name ORDER BY p.product_name) AS product_names,\n       jsonb_array_length(jsonb_agg(p.product_name)) AS product_count\nFROM suppliers s\nJOIN products p ON p.supplier_id = s.supplier_id\nWHERE s.supplier_id <= 3\nGROUP BY s.supplier_id, s.company_name\nORDER BY s.supplier_id;",
    orderBy: asc("supplier_id"),
  },
  {
    no: 242, title: "A Reusable Report As A View", tier: "gap", topic: "16_DML_DDL", difficulty: "Medium", tables: ["products", "categories"],
    concepts: ["CREATE VIEW", "query a view"],
    goal: "A view stores a query; selecting from it runs that query.",
    problem: "Create a view named category_price_summary with category_name, product_count and average_price (rounded to 2 decimals) per category. Then select all of its rows ordered by category name.",
    reference: "CREATE VIEW category_price_summary AS\nSELECT c.category_name, COUNT(*) AS product_count, ROUND(AVG(p.unit_price), 2) AS average_price\nFROM categories c\nJOIN products p ON p.category_id = c.category_id\nGROUP BY c.category_name;\n\nSELECT category_name, product_count, average_price\nFROM category_price_summary\nORDER BY category_name;",
    orderBy: asc("category_name"),
    note: "Needs the own-tables policy level (CREATE VIEW in the same script). The policy deriver decides this from the reference; it is recorded in the table of the brief.",
  },
  {
    no: 243, title: "Average Freight Of This And The Previous Order Date (GROUPS Frame)", tier: "gap", topic: "12_Window_Functions", difficulty: "Hard", tables: ["orders"],
    concepts: ["GROUPS frame", "peer groups"],
    goal: "GROUPS counts whole peer groups (all orders of one date) instead of rows.",
    problem: "For orders placed in February 1997 return the order id, the order date and avg_freight: the average freight of all orders on this order's date and on the previous order date that exists in the data (GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW over order_date), rounded to 2 decimals. Compute the window over all orders and filter to February 1997 afterwards. Order by order date, then order id.",
    reference: "SELECT order_id, order_date, avg_freight\nFROM (\n  SELECT order_id, order_date,\n         ROUND(AVG(freight) OVER (ORDER BY order_date GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW), 2) AS avg_freight\n  FROM orders\n) w\nWHERE order_date >= DATE '1997-02-01' AND order_date < DATE '1997-03-01'\nORDER BY order_date, order_id;",
    orderBy: asc("order_date", "order_id"),
  },
];

/* ------------------------------------------------------------------ rendering ----------------------------------------- */

export interface Verified { c: Candidate; real: RealResult; policy: { level: string; allow: string[]; problems: string[] } }

const SHOWN = 12;
const fingerprint = (r: RealResult) =>
  createHash("sha256").update(JSON.stringify({ columns: r.columns, rows: r.rows.map((row) => row.map(cellText)) })).digest("hex").slice(0, 12);

const table = (r: RealResult) => {
  const rows = r.rows.slice(0, SHOWN).map((row) => `| ${r.columns.map((_, k) => cellText(row[k])).join(" | ")} |`);
  return [`| ${r.columns.join(" | ")} |`, `| ${r.columns.map(() => "---").join(" | ")} |`, ...rows].join("\n");
};

export function renderEntry(v: Verified): string {
  const { c, real } = v;
  const more = real.rows.length > SHOWN ? `\n\nFirst ${SHOWN} of ${real.rows.length} rows shown.` : "";
  const sort = c.orderBy
    ? `sortRequired true, orderBy ${c.orderBy.map((k) => `${k.column}${k.desc ? " DESC" : ""}`).join(", ")}`
    : real.rows.length <= 1 ? "sortRequired false (one row)" : "sortRequired true, no orderBy (the ORDER BY is on expressions; the whole row order is compared)";
  return [
    `#### Q${c.no} · ${c.title}`,
    "",
    `- Difficulty ${c.difficulty}. Topic folder \`${c.topic}\`. Tables: ${c.tables.map((t) => `\`${t}\``).join(", ")}.`,
    `- Concepts: ${c.concepts.join(" · ")}.`,
    `- Learning goal: ${c.goal}`,
    `- Problem text: ${c.problem}`,
    `- Grading: ${sort}. Safety policy derived from the reference: \`${v.policy.level}\`${v.policy.allow.length ? ` (grants ${v.policy.allow.join(", ")})` : ""}${v.policy.problems.length ? `, PROBLEMS: ${v.policy.problems.join("; ")}` : ""}.`,
    ...(c.note ? [`- Note: ${c.note}`] : []),
    "",
    "```sql",
    c.reference,
    "```",
    "",
    `Verified result on the practice database: ${real.rows.length} row${real.rows.length === 1 ? "" : "s"}, columns \`${real.columns.join(", ")}\`, result fingerprint \`${fingerprint(real)}\`.`,
    "",
    table(real) + more,
    "",
  ].join("\n");
}

export function renderBrief(verified: Verified[]): string {
  const beginner = verified.filter((v) => v.c.tier === "beginner");
  const gap = verified.filter((v) => v.c.tier === "gap");
  const summary = (list: Verified[]) =>
    ["| Q | Title | Level | Rows | Policy |", "| --- | --- | --- | --- | --- |", ...list.map((v) => `| Q${v.c.no} | ${v.c.title} | ${v.c.difficulty} | ${v.real.rows.length} | ${v.policy.level} |`)].join("\n");
  return `# Phase 3: authoring brief for new SQL practice questions (SQL-011)

Status: brief only. The question sources live in the sibling repository \`northwind-sql-practice\` (\`Q##_<Title>.md\` and \`Q##_<Title>.sql\`, format in its \`STYLE.md\`). This phase did not edit it. The owner adds the questions there and rebuilds the public data with \`scripts/build_public_data.py\` and \`frontend/scripts/build-expected-output.ts\`.

This file is generated: \`cd frontend && npx vite-node scripts/build-sql-questions-brief.ts\` (add \`--check\` to fail when it is stale; \`src/test/siteSqlContent.test.ts\` does that in CI). Every reference query below was run on the reduced PGlite database the learner runs on (\`frontend/public/data/northwind.sql\`, 91 customers, 100 orders, 77 products, 250 order lines) through the grader's own \`runRaw\`, and every result shown is what it returned. Nothing was computed on the full public Northwind. The audit finding is SQL-011 in \`docs/audit/parts/agent-1-sql.md\`.

## What is in this brief

- ${beginner.length} beginner questions (single table, no JOIN, GROUP BY, CTE or window) so a new learner has an on-ramp before Q1: proposed numbers Q${beginner[0].c.no} to Q${beginner[beginner.length - 1].c.no}, new topic folder \`${BEGINNER_TOPIC}\`.
- ${gap.length} gap-filling questions for PostgreSQL features the notes teach but the bank never grades: ROLLUP, GROUPING SETS, CUBE, GROUPING(), DISTINCT ON, RANGE and GROUPS frames, IS DISTINCT FROM, FETCH FIRST WITH TIES, OFFSET/FETCH, LATERAL, JSONB, views. Proposed numbers Q${gap[0].c.no} to Q${gap[gap.length - 1].c.no}.
- What could not be turned into a graded question (MERGE, indexes, EXPLAIN) and why.
- Ordering: how to present the ladder.

## Authoring rules that apply to every entry

- Question numbers are proposals: the bank ends at Q208 (numbers 1-58, 61-97, 147-208 exist). Keep the numbers of existing questions and slugs as they are.
- Difficulty is Easy, Medium or Hard only (the label set is now enforced in this repository: see below).
- Each question needs the usual sections of \`STYLE.md\` (approach, mistakes, why it works, pitfalls, follow-ups, takeaway). The "Problem text", "Learning goal", concepts and reference query below are the specified part; the prose is the author's.
- Every problem text that depends on row order names its tie-breakers, so the answer is unique (audit SQL-002, SQL-003). The \`orderBy\` keys listed are for the question file's \`orderBy\` field; where it says order is by expression, store \`sortRequired: true\` and no \`orderBy\`.
- Run \`build-expected-output.ts\` after adding the files so the sample table in "Expected output" is the real first rows. The "Verified result" below is the source of truth for the first rows; this is the same sample the Phase 1 tooling produces.
- Results below are on the reduced dataset: 100 orders instead of 830, every customer has a NULL region, order dates run 1996-1998 every few days, each shipper handled the orders of one single year. Do not copy answers from public Northwind tutorials.
- \`Safety policy\` is what \`derivePolicy\` (\`workspace/adapters/sql/policy.ts\`) derives from the reference, i.e. what the page will allow the learner to run. All entries except the view question are read-only, like the rest of the bank.

## Done inside this repository (the code part of SQL-011)

- Difficulty labels: Q93 (Advanced), Q96 and Q97 (Expert) are now Hard in \`public/data/index.json\` and the three question files; \`scripts/build_public_data.py\` maps Advanced/Expert to Hard so a rebuild keeps it; \`lib/data.ts\` (\`normalizeDifficulty\`, used by \`loadIndex\` and \`loadQuestion\`) does the same at load time; \`lib/readiness.ts\` uses it for \`hardSolved\` and the efficiency target. Owner action in the sibling repo: change \`**Difficulty:** Advanced/Expert\` to \`Hard\` in Q93, Q96, Q97 (\`.md\` and the \`.sql\` header) so the source agrees.
- Ordering metadata: none lives in this repository. The question list is ordered by number, the "next question" and recommendation code sorts by difficulty then number. A ladder therefore comes from numbering or from a new field, see "Ordering".

## Ordering

The bank is ordered by question number (Q1-Q208, mixed difficulty), and existing numbers and slugs must not change. New numbers start at Q209, so by number alone the beginner on-ramp would sit after Q208. To show it first the question list needs a display-order field: a \`ladder\` integer in the question file, read by \`QuestionsPage\` as a sort key before \`number\` and by the recommendation code in \`solveAnalytics\`. That is a code change, not part of this phase. Until it exists the beginner questions are found through the Easy filter and through their own topic page (\`${BEGINNER_TOPIC}\`).

## Not turned into graded questions

- **MERGE.** It works on the practice database (PostgreSQL 18 in PGlite: \`MERGE ... RETURNING merge_action()\` verified inside a CTE), but \`checkSqlPolicy\` refuses both a bare MERGE and a MERGE inside a CTE (a test in \`siteSqlContent.test.ts\` records that), so a learner could not run the reference. A graded MERGE question needs the policy to learn MERGE first (an exact grant derived from the reference, like the ones Q184-Q189 use for INSERT/UPDATE/DELETE). Not done here: it is a change to the safety boundary.
- **Indexes and EXPLAIN reading.** A result-graded question cannot check "which plan did PostgreSQL choose": plan text and costs depend on statistics and are not stable. Keep them as lesson exercises and scenarios.
- **Views** are included (Q242) because the \`own-tables\` policy level allows CREATE VIEW in the same script.

## Beginner ladder (${beginner.length})

${summary(beginner)}

${beginner.map(renderEntry).join("\n")}
## Gap-filling questions (${gap.length})

${summary(gap)}

${gap.map(renderEntry).join("\n")}`;
}

/** Runs every reference on the reduced practice database (the grader's own `runRaw`) and derives the safety policy of each. */
export async function verifyAll(): Promise<Verified[]> {
  const pg = new PGlite();
  await pg.exec(readFileSync(join(import.meta.dirname, "../public/data/northwind.sql"), "utf8"));
  const db = pg as unknown as SqlDb;
  const verified: Verified[] = [];
  for (const c of CANDIDATES) {
    const real = await realResult(db, c.reference);
    const d = await derivePolicy(c.reference);
    verified.push({ c, real, policy: { level: d.spec.level, allow: [...(d.spec.allow ?? [])], problems: d.problems } });
  }
  await pg.close();
  return verified;
}
