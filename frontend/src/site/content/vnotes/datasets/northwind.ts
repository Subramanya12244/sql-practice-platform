/**
 * Northwind dataset note: authored narrative (Agent B). Every number in `observations` is checked by a query in
 * src/test/vnotesDatasets.test.ts; sample rows and example query results live in generated/northwind.json (also checked).
 */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

const REVENUE = "od.unit_price * od.quantity * (1 - od.discount)";

export const NORTHWIND_CONTENT: DatasetContent = {
  id: "northwind",
  summary: "The trading company behind all 150 SQL practice questions: who ordered what, from whom, sold by which employee and shipped by which carrier.",
  intro: [
    "Northwind Traders is a small food importer. A customer places an **order**, an **employee** takes it, a **shipper** delivers it, and each order holds one or more **order lines** for **products** that belong to a **category** and come from a **supplier**.",
    "DataForge ships a compact copy (100 orders, 250 order lines) so every query answers instantly in your browser, yet it keeps every relationship of the classic Northwind schema. The rows themselves are invented sample data, not the original Northwind records: the order dates fall in only 12 of the 36 months between 1996 and 1998, and the shipper depends on the year (all of 1996 shipped with shipper 1, 1997 with shipper 2, 1998 with shipper 3), so do not read real business trends into them. All 150 graded SQL questions run on it.",
  ],
  context: {
    business: [
      "The business questions are the ones a sales or operations team asks every week: which products and categories earn the most, which customers matter, how employees perform, how fast orders ship and what freight costs.",
    ],
    technical: [
      "A normalised OLTP schema: 8 tables, every one with a single-column primary key except `order_details` (composite key `order_id, product_id`).",
      "`orders` and `order_details` are the transaction tables; the other six are reference data.",
      "Money: `order_details.unit_price` is `numeric(10,2)`, `discount` is `numeric(4,2)` (0 to 0.15 in this copy), so revenue is exact decimal arithmetic: round only for display.",
      "Dates are `date` columns (`order_date`, `required_date`, `shipped_date`) spanning 1996 to 1998.",
    ],
  },
  purpose: [
    "Learn joins on a schema small enough to keep in your head: one fact table, clear lookups, one self-reference.",
    "Practise revenue aggregation with a real trap: the sale price lives on the order line, not on the product.",
    "Meet NULLs that matter: unshipped orders, an order without an employee, customers who never ordered.",
    "Move from GROUP BY to subqueries, CTEs and window functions without switching datasets.",
  ],
  tables: {
    customers: { role: "Companies that buy from Northwind, with contact and address details. Keyed by a 5-letter code such as `ALFKI`.", grain: "one customer company." },
    orders: { role: "Order headers: who ordered, which employee took it, when it was ordered, required and shipped, which shipper, and the freight charge.", grain: "one order." },
    order_details: { role: "Order lines: which product, how many, at what price and discount. The only table that holds sales amounts.", grain: "one product within one order." },
    products: { role: "The catalogue: name, supplier, category, current list price, stock and a discontinued flag.", grain: "one product." },
    categories: { role: "Eight product groups such as Beverages and Seafood.", grain: "one category." },
    suppliers: { role: "Companies Northwind buys products from, in 16 countries.", grain: "one supplier." },
    employees: { role: "Sales staff and their managers; `reports_to` points at another employee.", grain: "one employee." },
    shippers: { role: "The three carriers that deliver orders (`orders.ship_via`).", grain: "one shipping company." },
  },
  groups: [
    { label: "Sales transactions", tone: "highlight", tables: ["orders", "order_details"] },
    { label: "Catalogue", tables: ["products", "categories", "suppliers"] },
    { label: "People and partners", tables: ["customers", "employees", "shippers"] },
  ],
  glossary: [
    { table: "orders", column: "order_id", md: "Order number (10248 upward). Joins the header to its lines." },
    { table: "orders", column: "customer_id", md: "Who placed the order; 89 of the 91 customers have at least one order." },
    { table: "orders", column: "employee_id", md: "Who took the order. NULL on one order (10347), so an inner join to employees drops it.", tone: "warning" },
    { table: "orders", column: "shipped_date", md: "NULL while the order has not shipped (15 orders)." },
    { table: "orders", column: "ship_via", md: "The shipper; the name differs from the usual `shipper_id` pattern." },
    { table: "orders", column: "freight", md: "Shipping charge for the whole order. Sum it per order, never per line." },
    { table: "order_details", column: "unit_price", md: "Price **at the time of sale**. Use this, not `products.unit_price`, for revenue.", tone: "warning" },
    { table: "order_details", column: "quantity", md: "Units of the product on this line." },
    { table: "order_details", column: "discount", md: "Fraction off the line (0.05 = 5 %). Revenue = `unit_price * quantity * (1 - discount)`." },
    { table: "products", column: "unit_price", md: "Current list price; it can differ from the price on old order lines." },
    { table: "products", column: "discontinued", md: "TRUE for 8 of the 77 products; they still appear in past orders." },
    { table: "products", column: "category_id", md: "Links each product to one of the 8 categories." },
    { table: "employees", column: "reports_to", md: "The employee's manager (self-reference). NULL for the Vice President, Sales.", tone: "advanced" },
    { table: "customers", column: "customer_id", md: "A 5-letter text key, not a number: compare it with quotes (`'ALFKI'`)." },
  ],
  keyPaths: [
    { title: "Order to customer", tables: ["orders", "customers"], md: "`orders.customer_id` → `customers.customer_id`. Many orders per customer; start from `customers` with a LEFT JOIN to keep the two who never ordered." },
    { title: "Order to its lines", tables: ["orders", "order_details"], md: "`order_details.order_id` → `orders.order_id`. Joining multiplies the header: an order with 3 lines appears 3 times, so header columns such as `freight` must not be summed after this join." },
    { title: "Line to product to category", tables: ["order_details", "products", "categories"], md: "The revenue path: lines carry the money, products carry the category. Every category-level sales question walks this path." },
    { title: "Product to supplier", tables: ["products", "suppliers"], md: "`products.supplier_id` → `suppliers.supplier_id`: who you buy from, for supplier and sourcing questions." },
    { title: "Employee to manager", tables: ["employees"], md: "`employees.reports_to` → `employees.employee_id`: join `employees` to itself (aliases `e` and `m`) to put each person next to their manager." },
  ],
  samples: [
    { table: "customers", columns: ["customer_id", "company_name", "contact_name", "city", "country"], orderBy: "customer_id", limit: 4 },
    { table: "orders", columns: ["order_id", "customer_id", "employee_id", "order_date", "shipped_date", "ship_via", "freight"], orderBy: "order_id", limit: 4, note: "the first order has not shipped yet (NULL `shipped_date`)." },
    { table: "order_details", columns: ["order_id", "product_id", "unit_price", "quantity", "discount"], orderBy: "order_id, product_id", limit: 5, note: "order 10249 has two lines; discount is a fraction." },
    { table: "products", columns: ["product_id", "product_name", "supplier_id", "category_id", "unit_price", "discontinued"], orderBy: "product_id", limit: 5 },
    { table: "categories", columns: ["category_id", "category_name", "description"], orderBy: "category_id", limit: 3 },
    { table: "suppliers", columns: ["supplier_id", "company_name", "country"], orderBy: "supplier_id", limit: 3 },
    { table: "employees", columns: ["employee_id", "first_name", "last_name", "title", "reports_to"], orderBy: "employee_id", limit: 5, note: "employee 2 has no manager." },
    { table: "shippers", columns: ["shipper_id", "company_name", "phone"], orderBy: "shipper_id", limit: 3 },
  ],
  concepts: [
    { label: "INNER JOIN", md: "Lines to products to categories; orders to customers.", guide: "inner-join" },
    { label: "LEFT JOIN", md: "Customers or products with no orders, keeping the unmatched side.", guide: "left-join" },
    { label: "Self join", md: "Employees next to their managers through `reports_to`.", guide: "self-join" },
    { label: "GROUP BY and HAVING", md: "Revenue and order counts per customer, product, employee, category.", guide: "group-by-having" },
    { label: "Subqueries and CTEs", md: "Compare each customer with the average; build revenue once, reuse it.", guide: "cte" },
    { label: "Window functions", md: "Rank products inside each category; running totals by date.", guide: "window-functions" },
    { label: "Date functions", md: "Shipping delay, monthly and yearly trends from the order dates.", guide: "date-functions-postgresql" },
    { label: "NULL handling", md: "Unshipped orders and missing managers.", guide: "null-handling-coalesce" },
  ],
  questions: [
    "Which products, categories and suppliers bring in the most revenue after discounts?",
    "Who are the top customers, and which customers spend more than the average customer?",
    "How much does each employee sell, and who reports to whom?",
    "How long does each shipper take, and which orders shipped after their required date?",
    "Which customers or products have never appeared on an order?",
    "How do monthly sales move over time, and what is the running total?",
  ],
  useCases: [
    "**Sales reporting:** revenue by product, category and country for a monthly review.",
    "**Account management:** rank customers by spend and spot accounts that stopped ordering.",
    "**Sales performance:** revenue per employee and per manager's team.",
    "**Logistics:** shipper volume, freight cost and late deliveries.",
    "**Catalogue decisions:** best and worst sellers per category, discontinued items still in stock.",
  ],
  queries: [
    {
      id: "category-revenue", kind: "join", title: "Revenue per category",
      question: "How much revenue does each category earn, and from how many orders?",
      sql: `SELECT c.category_name,
       COUNT(DISTINCT od.order_id) AS orders,
       ROUND(SUM(${REVENUE})::numeric, 2) AS revenue
FROM order_details od
JOIN products p ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY revenue DESC, c.category_name;`,
      explain: "The money is on `order_details`; the category is two hops away. Join lines to products, products to categories, then group by category. `COUNT(DISTINCT order_id)` counts orders, not lines, because one order can hold several products of the same category.",
      flow: {
        nodes: [
          { id: "od", label: "order_details", sub: "price, qty, discount", shape: "db" },
          { id: "p", label: "products", sub: "category_id", shape: "db" },
          { id: "c", label: "categories", sub: "category_name", shape: "db" },
          { id: "g", label: "GROUP BY category", sub: "SUM revenue, COUNT DISTINCT orders" },
          { id: "o", label: "Sort by revenue", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "od", to: "p", label: "product_id" }, { from: "p", to: "c", label: "category_id" }, { from: "c", to: "g" }, { from: "g", to: "o" }],
      },
      annotations: [{ line: 3, note: "revenue per line, summed per category", tone: "definition" }, { line: 2, note: "orders, not lines", tone: "warning" }],
      show: 8,
    },
    {
      id: "top-customers", kind: "aggregation", title: "Top customers by revenue",
      question: "Which customers spend the most, and how many orders did they place?",
      sql: `SELECT o.customer_id, cu.company_name,
       COUNT(DISTINCT o.order_id) AS orders,
       ROUND(SUM(${REVENUE})::numeric, 2) AS revenue
FROM orders o
JOIN customers cu ON cu.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.customer_id, cu.company_name
ORDER BY revenue DESC, o.customer_id;`,
      explain: "Orders link the customer to the lines. Every selected column that is not aggregated (`customer_id`, `company_name`) goes into `GROUP BY`. Ties on revenue are broken by `customer_id`, so the order of rows is stable.",
      flow: {
        nodes: [
          { id: "o", label: "orders", shape: "db" },
          { id: "cu", label: "customers", sub: "company_name", shape: "db" },
          { id: "od", label: "order_details", sub: "line revenue", shape: "db" },
          { id: "g", label: "GROUP BY customer", sub: "SUM, COUNT DISTINCT" },
          { id: "s", label: "Sort by revenue", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "cu", to: "o", label: "customer_id" }, { from: "o", to: "od", label: "order_id" }, { from: "od", to: "g" }, { from: "g", to: "s" }],
      },
      watch: { tone: "warning", md: "Folk och fä HB leads with only 2 orders: order count and revenue rank customers differently. Say which one the question means." },
    },
    {
      id: "above-average-customers", kind: "subquery", title: "Customers above average revenue",
      question: "Which customers spend more than the average customer?",
      sql: `WITH customer_revenue AS (
  SELECT o.customer_id,
         SUM(${REVENUE}) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
)
SELECT customer_id,
       ROUND(revenue::numeric, 2) AS revenue,
       ROUND((SELECT AVG(revenue) FROM customer_revenue)::numeric, 2) AS avg_revenue
FROM customer_revenue
WHERE revenue > (SELECT AVG(revenue) FROM customer_revenue)
ORDER BY revenue DESC, customer_id;`,
      explain: "Two levels of aggregation: first revenue per customer (the CTE), then the average of those totals (the scalar subquery). Comparing with `AVG(od.unit_price * ...)` directly would average order lines, not customers.",
      flow: {
        nodes: [
          { id: "o", label: "Orders + lines", shape: "db" },
          { id: "r", label: "Customer revenue", sub: "SUM per customer" },
          { id: "a", label: "Average revenue", sub: "AVG of the totals", tone: "definition" },
          { id: "c", label: "Compare", shape: "diamond" },
          { id: "out", label: "Customers above average", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "r" }, { from: "r", to: "a" }, { from: "r", to: "c" }, { from: "a", to: "c", dashed: true }, { from: "c", to: "out", label: "revenue > avg" }],
      },
      annotations: [{ line: 1, note: "step 1: one row per customer", tone: "definition" }, { line: 12, note: "step 2: compare with the average of step 1", tone: "result" }],
      watch: { tone: "tip", md: "The average is over the 89 customers who ordered. Customers with no orders are not in the CTE; include them as 0 with a LEFT JOIN from `customers` if the question asks for every customer." },
    },
    {
      id: "best-product-per-category", kind: "window", title: "Best-selling product in each category",
      question: "Which product earns the most revenue within its own category?",
      sql: `SELECT category_name, product_name, revenue
FROM (
  SELECT c.category_name, p.product_name,
         ROUND(SUM(${REVENUE})::numeric, 2) AS revenue,
         RANK() OVER (PARTITION BY c.category_name
                      ORDER BY SUM(${REVENUE}) DESC) AS rnk
  FROM order_details od
  JOIN products p ON p.product_id = od.product_id
  JOIN categories c ON c.category_id = p.category_id
  GROUP BY c.category_name, p.product_name
) ranked
WHERE rnk = 1
ORDER BY revenue DESC, category_name;`,
      explain: "`GROUP BY` produces one row per product with its revenue; `RANK() OVER (PARTITION BY category ...)` then numbers products inside each category without collapsing them. A window result cannot be filtered in the same `WHERE`, so the ranking sits in a subquery and the outer query keeps rank 1.",
      flow: {
        nodes: [
          { id: "j", label: "Lines → products → categories", shape: "db" },
          { id: "g", label: "Revenue per product", sub: "GROUP BY" },
          { id: "w", label: "RANK within category", sub: "PARTITION BY category", tone: "advanced" },
          { id: "f", label: "Keep rank 1", shape: "diamond" },
          { id: "o", label: "One product per category", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "j", to: "g" }, { from: "g", to: "w" }, { from: "w", to: "f" }, { from: "f", to: "o" }],
      },
      watch: { tone: "advanced", md: "`RANK` keeps both products when two tie for first; `ROW_NUMBER` would silently pick one." },
      show: 8,
    },
    {
      id: "employee-managers", kind: "self-join", title: "Employees and their managers",
      question: "Who reports to whom?",
      sql: `SELECT e.employee_id,
       e.first_name || ' ' || e.last_name AS employee,
       e.title,
       m.first_name || ' ' || m.last_name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.reports_to
ORDER BY e.employee_id;`,
      explain: "The same table plays two roles: `e` is the employee, `m` is the manager row that `e.reports_to` points at. LEFT JOIN keeps Andrew Fuller, who reports to nobody (manager is NULL).",
      flow: {
        nodes: [
          { id: "e", label: "employees e", shape: "db" },
          { id: "m", label: "employees m", sub: "the manager", shape: "db" },
          { id: "j", label: "LEFT JOIN", sub: "m.employee_id = e.reports_to" },
          { id: "o", label: "Employee + manager name", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "e", to: "j" }, { from: "m", to: "j", dashed: true }, { from: "j", to: "o" }],
      },
      show: 9,
    },
  ],
  watchOuts: [
    "Revenue uses `order_details.unit_price`, the price at the time of sale; 7 of the 250 lines differ from today's `products.unit_price`.",
    "`freight` is per order. After joining `order_details`, each order appears once per line: sum freight before the join (or from `orders` alone).",
    "Order 10347 has no `employee_id`: an inner join to `employees` silently drops it.",
    "15 orders have no `shipped_date`; date differences on them are NULL.",
    "`customers.region` is NULL for every customer: do not group by it.",
    "2 customers and 2 products never appear on an order: anti-joins and LEFT JOINs must keep them.",
  ],
  observations: [
    { md: "The practice copy holds 100 orders with 250 order lines, placed between 1996-01-01 and 1998-12-28.", sql: "SELECT (SELECT COUNT(*) FROM orders), (SELECT COUNT(*) FROM order_details), (SELECT MIN(order_date) FROM orders), (SELECT MAX(order_date) FROM orders)", expect: [[100, 250, "1996-01-01", "1998-12-28"]] },
    { md: "Beverages is the top category (29,335.53), and one wine, Côte de Blaye, earns 17,509.58 of it.", sql: `SELECT ROUND(SUM(${REVENUE})::numeric, 2), ROUND(SUM(${REVENUE}) FILTER (WHERE p.product_name = 'Côte de Blaye')::numeric, 2) FROM order_details od JOIN products p ON p.product_id = od.product_id WHERE p.category_id = 1`, expect: [["29335.53", "17509.58"]] },
    { md: "30 of the 89 ordering customers spend more than the average customer (1,554.16).", sql: `WITH r AS (SELECT o.customer_id, SUM(${REVENUE}) AS revenue FROM orders o JOIN order_details od ON od.order_id = o.order_id GROUP BY o.customer_id) SELECT COUNT(*) FILTER (WHERE revenue > (SELECT AVG(revenue) FROM r)), COUNT(*), ROUND((SELECT AVG(revenue) FROM r)::numeric, 2) FROM r`, expect: [[30, 89, "1554.16"]] },
    { md: "150 of the 250 order lines carry a discount.", sql: "SELECT COUNT(*) FILTER (WHERE discount > 0), COUNT(*) FROM order_details", expect: [[150, 250]] },
    { md: "Orders are spread almost evenly over the three shippers (34, 33, 33).", sql: "SELECT COUNT(*) FROM orders GROUP BY ship_via ORDER BY ship_via", expect: [[34], [33], [33]] },
    { md: "The hierarchy has two levels under the Vice President, Sales: Steven Buchanan manages 3 of the 8 other employees.", sql: "SELECT m.last_name, COUNT(*) FROM employees e JOIN employees m ON m.employee_id = e.reports_to GROUP BY m.last_name ORDER BY m.last_name", expect: [["Buchanan", 3], ["Fuller", 5]] },
  ],
  verify: [
    { md: "customers that ordered / all customers", sql: "SELECT COUNT(DISTINCT customer_id), (SELECT COUNT(*) FROM customers) FROM orders", expect: [[89, 91]] },
    { md: "order without employee", sql: "SELECT order_id FROM orders WHERE employee_id IS NULL", expect: [[10347]] },
    { md: "unshipped orders", sql: "SELECT COUNT(*) FROM orders WHERE shipped_date IS NULL", expect: [[15]] },
    { md: "discontinued products", sql: "SELECT COUNT(*) FILTER (WHERE discontinued), COUNT(*) FROM products", expect: [[8, 77]] },
    { md: "discount range and first order id", sql: "SELECT MIN(discount), MAX(discount), MIN(order_id) FROM order_details", expect: [["0.00", "0.15", 10248]] },
    { md: "lines whose sale price differs from the list price", sql: "SELECT COUNT(*) FILTER (WHERE od.unit_price <> p.unit_price), COUNT(*) FROM order_details od JOIN products p ON p.product_id = od.product_id", expect: [[7, 250]] },
    { md: "customers with NULL region", sql: "SELECT COUNT(*) FILTER (WHERE region IS NULL), COUNT(*) FROM customers", expect: [[91, 91]] },
    { md: "customers and products never ordered", sql: "SELECT (SELECT COUNT(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)), (SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id))", expect: [[2, 2]] },
    { md: "supplier countries", sql: "SELECT COUNT(DISTINCT country) FROM suppliers", expect: [[16]] },
    { md: "manager of nobody: the VP has NULL reports_to", sql: "SELECT employee_id, title FROM employees WHERE reports_to IS NULL", expect: [[2, "Vice President, Sales"]] },
    { md: "top customer by revenue has 2 orders", sql: "SELECT customer_id, COUNT(*) FROM orders WHERE customer_id = 'FOLKO' GROUP BY customer_id", expect: [["FOLKO", 2]] },
  ],
  takeaways: [
    "Start a sales query from `order_details`: it is the only table with the money. Join outwards for names and categories.",
    "Decide the grain before you aggregate: per line, per order, per customer. Most wrong Northwind answers count or sum at the wrong grain.",
  ],
  tags: ["northwind", "joins", "revenue", "aggregation", "window functions", "self join", "subquery"],
};
