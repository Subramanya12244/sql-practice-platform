/** Sales Pipeline dataset note: authored narrative (Agent B). Numbers are checked in src/test/vnotesDatasets.test.ts. */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

const LINE = "oi.quantity * oi.unit_price * (1 - oi.discount)";

export const SALES_CONTENT: DatasetContent = {
  id: "sales",
  summary: "A B2B software and hardware seller: reps own regions and customers, orders move through a status lifecycle, and every rep has a quarterly quota.",
  intro: [
    "A business-to-business sales team selling software, hardware, accessories and services. **Sales reps** work in a **region** and own **customers**; customers place **orders** made of **order items**; each rep has a quarterly **sales target**.",
    "Orders cover 2024 and 2025 and carry a status (pending, shipped, delivered, cancelled, returned), so every revenue question first has to say which orders count as a sale.",
  ],
  context: {
    business: [
      "This is the data behind a sales dashboard: pipeline and bookings by region, rep performance against quota, product mix, and customers who never bought.",
    ],
    technical: [
      "Two composite keys: `order_items (order_id, product_id)` and `sales_targets (rep_id, year, quarter)`.",
      "`rep_id` appears on both `customers` (the owner) and `orders` (who booked it); both can be NULL.",
      "Line value = `quantity * unit_price * (1 - discount)`; `discount` is `numeric(4,2)` (0 to 0.5 allowed).",
      "`products.category` is plain text, not a lookup table.",
    ],
  },
  purpose: [
    "Practise filtering by business state: realised revenue means shipped or delivered, not every order row.",
    "Join aggregated actuals to targets at the right grain (rep × year × quarter).",
    "Find what is missing: customers who never ordered, products never sold, reps with no quota.",
    "Detect duplicate orders that only look different because of their ids.",
  ],
  tables: {
    regions: { role: "Five sales regions.", grain: "one region." },
    sales_reps: { role: "Account executives with their region, hire date and an active flag.", grain: "one rep." },
    customers: { role: "Client companies with industry, region and owning rep.", grain: "one customer account." },
    products: { role: "The price list: 40 products in four text categories, some discontinued.", grain: "one product." },
    orders: { role: "Order headers: customer, booking rep, order and ship dates, status.", grain: "one order." },
    order_items: { role: "What was sold on each order: quantity, unit price and discount.", grain: "one product on one order." },
    sales_targets: { role: "Quarterly revenue quota per rep for 2024 and 2025.", grain: "one rep in one quarter." },
  },
  groups: [
    { label: "Sales team", tables: ["regions", "sales_reps", "sales_targets"] },
    { label: "Accounts and catalogue", tables: ["customers", "products"] },
    { label: "Bookings", tone: "highlight", tables: ["orders", "order_items"] },
  ],
  glossary: [
    { table: "orders", column: "status", md: "pending, shipped, delivered, cancelled or returned. Count only shipped and delivered as realised revenue.", tone: "warning" },
    { table: "orders", column: "ship_date", md: "NULL for exactly the pending and cancelled orders (148)." },
    { table: "orders", column: "rep_id", md: "The rep who booked the order; NULL on 34 orders from unassigned customers." },
    { table: "customers", column: "rep_id", md: "Owning rep; NULL for 8 unassigned customers." },
    { table: "customers", column: "industry", md: "Free text; NULL for some customers: group with `COALESCE(industry, 'Unknown')`." },
    { table: "order_items", column: "unit_price", md: "Price on the line. In this data it always equals the list price; the reduction is in `discount`." },
    { table: "order_items", column: "discount", md: "Fraction off the line (up to 0.15 here); 795 of 1,579 lines have one." },
    { table: "sales_targets", column: "target_amount", md: "Quota for the rep's quarter. Compare it with realised revenue of the same quarter." },
    { table: "sales_targets", column: "quarter", md: "1–4; together with `year` and `rep_id` it identifies the row." },
    { table: "products", column: "is_discontinued", md: "TRUE for products 12 and 33; past orders still reference them." },
  ],
  keyPaths: [
    { title: "Order to region", tables: ["orders", "customers", "regions"], md: "Revenue by region goes through the customer: the order itself has no region." },
    { title: "Order to its items", tables: ["orders", "order_items", "products"], md: "Money lives on `order_items`; join `products` only for names and categories." },
    { title: "Rep to quota", tables: ["sales_reps", "sales_targets"], md: "Aggregate revenue to rep × quarter first, then join on `(rep_id, year, quarter)`." },
    { title: "Rep to booked orders", tables: ["sales_reps", "orders"], md: "`orders.rep_id` can be NULL; a LEFT JOIN from reps keeps reps with no bookings." },
  ],
  samples: [
    { table: "orders", columns: ["order_id", "customer_id", "rep_id", "order_date", "ship_date", "status"], orderBy: "order_id", limit: 4, note: "order 2 is pending, so it has no ship date." },
    { table: "order_items", columns: ["order_id", "product_id", "quantity", "unit_price", "discount"], orderBy: "order_id, product_id", limit: 5 },
    { table: "customers", columns: ["customer_id", "company_name", "industry", "region_id", "rep_id"], orderBy: "customer_id", limit: 4 },
    { table: "products", columns: ["product_id", "product_name", "category", "unit_price", "is_discontinued"], orderBy: "product_id", limit: 4 },
    { table: "sales_targets", columns: ["rep_id", "year", "quarter", "target_amount"], orderBy: "rep_id, year, quarter", limit: 4 },
    { table: "sales_reps", columns: ["rep_id", "first_name", "last_name", "region_id", "hire_date", "is_active"], orderBy: "rep_id", limit: 3 },
    { table: "regions", columns: ["region_id", "region_name"], orderBy: "region_id", limit: 5 },
  ],
  concepts: [
    { label: "Multi-table JOIN", md: "Orders → customers → regions for regional revenue.", guide: "inner-join" },
    { label: "Conditional aggregation", md: "Status mix per year with `COUNT(*) FILTER (WHERE ...)`.", guide: "conditional-aggregation-pivot" },
    { label: "NOT EXISTS anti-join", md: "Customers who never ordered.", guide: "exists-vs-in" },
    { label: "Running totals", md: "Month-by-month revenue and its cumulative sum.", guide: "running-total" },
    { label: "CTE + LEFT JOIN", md: "Actual revenue against quota, zero when nothing was sold.", guide: "cte" },
    { label: "Finding duplicates", md: "Orders that repeat an earlier order line for line.", guide: "find-duplicates" },
    { label: "Date bucketing", md: "`DATE_TRUNC` and `EXTRACT` for months, quarters and years.", guide: "date-functions-postgresql" },
  ],
  questions: [
    "Which regions and product categories bring in the most realised revenue?",
    "How many orders are cancelled or returned each year?",
    "Which reps beat their quarterly quota, and by how much?",
    "Which customers never ordered, and which products never sold?",
    "How does monthly revenue build up through the year?",
    "Are there duplicate orders inflating the numbers?",
  ],
  useCases: [
    "**Sales operations:** quota attainment and commission inputs per rep and quarter.",
    "**Regional planning:** revenue and order volume by region.",
    "**Pipeline hygiene:** unassigned customers, stale pending orders, duplicates.",
    "**Product management:** category mix, discount depth, products that never sell.",
    "**Customer success:** accounts that signed up but never bought.",
  ],
  queries: [
    {
      id: "revenue-by-region", kind: "join", title: "Realised revenue by region",
      question: "How much revenue did each region realise from shipped and delivered orders?",
      sql: `SELECT r.region_name,
       COUNT(DISTINCT o.order_id) AS orders,
       ROUND(SUM(${LINE}), 2) AS revenue
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN regions r ON r.region_id = c.region_id
JOIN order_items oi ON oi.order_id = o.order_id
WHERE o.status IN ('shipped', 'delivered')
GROUP BY r.region_name
ORDER BY revenue DESC;`,
      explain: "The region is on the customer, so the path is orders → customers → regions; the amounts come from `order_items`. The status filter removes pending, cancelled and returned orders before anything is summed.",
      flow: {
        nodes: [
          { id: "o", label: "orders", sub: "shipped or delivered", shape: "db" },
          { id: "c", label: "customers", sub: "region_id", shape: "db" },
          { id: "r", label: "regions", shape: "db" },
          { id: "i", label: "order_items", sub: "line value", shape: "db" },
          { id: "g", label: "GROUP BY region", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "c", label: "customer_id" }, { from: "c", to: "r", label: "region_id" }, { from: "o", to: "i", label: "order_id" }, { from: "r", to: "g" }, { from: "i", to: "g" }],
      },
      annotations: [{ line: 8, note: "decide what counts as a sale first", tone: "warning" }],
    },
    {
      id: "status-mix-by-year", kind: "aggregation", title: "Lost orders per year",
      question: "How many orders were cancelled or returned each year, and what share is that?",
      sql: `SELECT EXTRACT(YEAR FROM order_date)::int AS year,
       COUNT(*) AS orders,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
       COUNT(*) FILTER (WHERE status = 'returned') AS returned,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status IN ('cancelled', 'returned'))
             / COUNT(*), 1) AS lost_pct
FROM orders
GROUP BY 1
ORDER BY 1;`,
      explain: "One pass over `orders`, one group per year. Each `FILTER` clause counts only the rows that match it, so several conditional counts sit side by side. `100.0` forces decimal division; with `100` the integer division would truncate.",
      flow: {
        nodes: [
          { id: "o", label: "orders", shape: "db" },
          { id: "y", label: "Year of order_date", sub: "EXTRACT" },
          { id: "g", label: "GROUP BY year", sub: "COUNT ... FILTER" },
          { id: "p", label: "Share lost", sub: "100.0 * lost / all", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "y" }, { from: "y", to: "g" }, { from: "g", to: "p" }],
      },
    },
    {
      id: "customers-never-ordered", kind: "subquery", title: "Customers who never ordered",
      question: "Which customer accounts have no orders at all?",
      sql: `SELECT c.customer_id, c.company_name, c.industry, r.region_name
FROM customers c
JOIN regions r ON r.region_id = c.region_id
WHERE NOT EXISTS (
  SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id
)
ORDER BY c.customer_id;`,
      explain: "`NOT EXISTS` keeps a customer when the subquery finds no matching order. Unlike `NOT IN`, it is not upset by NULLs, and it stops looking at the first match.",
      flow: {
        nodes: [
          { id: "c", label: "customers", shape: "db" },
          { id: "s", label: "Any order for this customer?", shape: "diamond" },
          { id: "o", label: "Keep: no orders", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "c", to: "s" }, { from: "s", to: "o", label: "no" }],
      },
      watch: { tone: "tip", md: "The same answer with a join: `LEFT JOIN orders o ... WHERE o.order_id IS NULL`." },
    },
    {
      id: "monthly-running-revenue", kind: "window", title: "Monthly revenue and running total, 2025",
      question: "How did realised revenue build up month by month in 2025?",
      sql: `WITH monthly AS (
  SELECT DATE_TRUNC('month', o.order_date)::date AS month,
         SUM(${LINE}) AS revenue
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.order_id
  WHERE o.status IN ('shipped', 'delivered')
    AND o.order_date >= DATE '2025-01-01'
  GROUP BY 1
)
SELECT month,
       ROUND(revenue, 2) AS revenue,
       ROUND(SUM(revenue) OVER (ORDER BY month), 2) AS running_total
FROM monthly
ORDER BY month;`,
      explain: "The CTE collapses lines to one row per month. `SUM(...) OVER (ORDER BY month)` then adds up every month up to the current one, keeping each month's own value beside the total.",
      flow: {
        nodes: [
          { id: "o", label: "Realised 2025 lines", shape: "db" },
          { id: "m", label: "Revenue per month", sub: "DATE_TRUNC + SUM" },
          { id: "w", label: "Running SUM", sub: "OVER (ORDER BY month)", tone: "advanced" },
          { id: "out", label: "12 months + cumulative", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "m" }, { from: "m", to: "w" }, { from: "w", to: "out" }],
      },
      watch: { tone: "advanced", md: "With `ORDER BY` and no frame, the window frame is `RANGE ... CURRENT ROW`: rows with the same month would be added together. One row per month makes that safe here." },
      show: 6,
    },
    {
      id: "quota-attainment", kind: "cte", title: "Quota attainment, Q4 2025",
      question: "How did each rep do against the Q4 2025 target?",
      sql: `WITH actual AS (
  SELECT o.rep_id, SUM(${LINE}) AS revenue
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.order_id
  WHERE o.status IN ('shipped', 'delivered')
    AND o.order_date >= DATE '2025-10-01'
    AND o.order_date < DATE '2026-01-01'
  GROUP BY o.rep_id
)
SELECT r.rep_id,
       r.first_name || ' ' || r.last_name AS rep,
       t.target_amount,
       ROUND(COALESCE(a.revenue, 0), 2) AS actual,
       ROUND(100 * COALESCE(a.revenue, 0) / t.target_amount, 1) AS attainment_pct
FROM sales_targets t
JOIN sales_reps r ON r.rep_id = t.rep_id
LEFT JOIN actual a ON a.rep_id = t.rep_id
WHERE t.year = 2025 AND t.quarter = 4
ORDER BY attainment_pct DESC, r.rep_id;`,
      explain: "Aggregate first, then join: `actual` has one row per rep for the quarter, the same grain as one `sales_targets` row. LEFT JOIN plus `COALESCE` reports 0 for a rep with a quota but no realised sales instead of dropping them.",
      flow: {
        nodes: [
          { id: "o", label: "Q4 2025 realised lines", shape: "db" },
          { id: "a", label: "actual", sub: "SUM per rep" },
          { id: "t", label: "sales_targets", sub: "2025 Q4", shape: "db" },
          { id: "j", label: "LEFT JOIN on rep", sub: "COALESCE to 0" },
          { id: "out", label: "Attainment %", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "a" }, { from: "t", to: "j" }, { from: "a", to: "j", dashed: true }, { from: "j", to: "out" }],
      },
      watch: { tone: "warning", md: "Joining `order_items` to `sales_targets` before aggregating would repeat each quota once per order line." },
    },
  ],
  watchOuts: [
    "Status decides revenue: 148 of 623 orders are pending or cancelled and 23 were returned.",
    "Orders 621, 622 and 623 repeat orders 5, 77 and 300 (same customer, date and lines) under new ids.",
    "Same customer and day is not proof of a duplicate: 10 customer-days have several orders, only those 3 pairs match line for line.",
    "16 customers never ordered and 4 products never sold: anti-joins must keep them.",
    "34 orders have no `rep_id`: grouping by rep produces a NULL group, and inner joins to `sales_reps` drop them.",
    "Reps 24 and 25 have no targets; reps 7 and 19 are inactive but still have history.",
  ],
  observations: [
    { md: "369 of 623 orders are delivered, 83 shipped: 452 orders count as realised.", sql: "SELECT COUNT(*) FILTER (WHERE status = 'delivered'), COUNT(*) FILTER (WHERE status = 'shipped'), COUNT(*) FILTER (WHERE status IN ('shipped', 'delivered')), COUNT(*) FROM orders", expect: [[369, 83, 452, 623]] },
    { md: "Latin America realises the most revenue (3,551,239.22 from 143 orders), well ahead of the other four regions.", sql: `SELECT r.region_name, COUNT(DISTINCT o.order_id), ROUND(SUM(${LINE}), 2) FROM orders o JOIN customers c ON c.customer_id = o.customer_id JOIN regions r ON r.region_id = c.region_id JOIN order_items oi ON oi.order_id = o.order_id WHERE o.status IN ('shipped', 'delivered') GROUP BY r.region_name ORDER BY 3 DESC LIMIT 1`, expect: [["Latin America", 143, "3551239.22"]] },
    { md: "The lost-order share fell from 13.2 % in 2024 to 10.5 % in 2025.", sql: "SELECT EXTRACT(YEAR FROM order_date)::int, ROUND(100.0 * COUNT(*) FILTER (WHERE status IN ('cancelled', 'returned')) / COUNT(*), 1) FROM orders GROUP BY 1 ORDER BY 1", expect: [[2024, "13.2"], [2025, "10.5"]] },
    { md: "In Q4 2025, 9 of the 23 reps with a quota reached it.", sql: `WITH a AS (SELECT o.rep_id, SUM(${LINE}) AS revenue FROM orders o JOIN order_items oi ON oi.order_id = o.order_id WHERE o.status IN ('shipped', 'delivered') AND o.order_date >= DATE '2025-10-01' AND o.order_date < DATE '2026-01-01' GROUP BY o.rep_id) SELECT COUNT(*) FILTER (WHERE COALESCE(a.revenue, 0) >= t.target_amount), COUNT(*) FROM sales_targets t LEFT JOIN a ON a.rep_id = t.rep_id WHERE t.year = 2025 AND t.quarter = 4`, expect: [[9, 23]] },
    { md: "Realised 2025 revenue adds up to 8,837,789.84, with November the strongest month.", sql: `SELECT ROUND(SUM(${LINE}), 2), (SELECT TO_CHAR(m, 'YYYY-MM') FROM (SELECT DATE_TRUNC('month', o2.order_date) AS m, SUM(i2.quantity * i2.unit_price * (1 - i2.discount)) AS v FROM orders o2 JOIN order_items i2 ON i2.order_id = o2.order_id WHERE o2.status IN ('shipped', 'delivered') AND o2.order_date >= DATE '2025-01-01' GROUP BY 1 ORDER BY v DESC LIMIT 1) t) FROM orders o JOIN order_items oi ON oi.order_id = o.order_id WHERE o.status IN ('shipped', 'delivered') AND o.order_date >= DATE '2025-01-01'`, expect: [["8837789.84", "2025-11"]] },
  ],
  verify: [
    { md: "ship_date NULL exactly for pending + cancelled", sql: "SELECT COUNT(*) FILTER (WHERE ship_date IS NULL), COUNT(*) FILTER (WHERE status IN ('pending', 'cancelled')), COUNT(*) FILTER (WHERE ship_date IS NULL AND status NOT IN ('pending', 'cancelled')) FROM orders", expect: [[148, 148, 0]] },
    { md: "orders and customers without rep", sql: "SELECT (SELECT COUNT(*) FROM orders WHERE rep_id IS NULL), (SELECT COUNT(*) FROM customers WHERE rep_id IS NULL)", expect: [[34, 8]] },
    { md: "line price equals list price", sql: "SELECT COUNT(*) FROM order_items oi JOIN products p ON p.product_id = oi.product_id WHERE oi.unit_price <> p.unit_price", expect: [[0]] },
    { md: "discount max and lines with discount", sql: "SELECT MAX(discount), COUNT(*) FILTER (WHERE discount > 0), COUNT(*) FROM order_items", expect: [["0.15", 795, 1579]] },
    { md: "discontinued products", sql: "SELECT product_id FROM products WHERE is_discontinued ORDER BY 1", expect: [[12], [33]] },
    { md: "returned orders", sql: "SELECT COUNT(*) FROM orders WHERE status = 'returned'", expect: [[23]] },
    { md: "exact duplicate orders", sql: "WITH s AS (SELECT o.order_id, o.customer_id, o.order_date, STRING_AGG(oi.product_id || 'x' || oi.quantity || 'x' || oi.unit_price, ',' ORDER BY oi.product_id) AS l FROM orders o JOIN order_items oi ON oi.order_id = o.order_id GROUP BY o.order_id) SELECT a.order_id, b.order_id FROM s a JOIN s b ON a.customer_id = b.customer_id AND a.order_date = b.order_date AND a.l = b.l AND a.order_id < b.order_id ORDER BY 1", expect: [[5, 621], [77, 622], [300, 623]] },
    { md: "customer-days with several orders", sql: "SELECT COUNT(*) FROM (SELECT 1 FROM orders GROUP BY customer_id, order_date HAVING COUNT(*) > 1) t", expect: [[10]] },
    { md: "never ordered / never sold", sql: "SELECT (SELECT COUNT(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)), (SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.product_id))", expect: [[16, 4]] },
    { md: "reps without targets, inactive reps", sql: "SELECT (SELECT STRING_AGG(rep_id::text, ',' ORDER BY rep_id) FROM sales_reps r WHERE NOT EXISTS (SELECT 1 FROM sales_targets t WHERE t.rep_id = r.rep_id)), (SELECT STRING_AGG(rep_id::text, ',' ORDER BY rep_id) FROM sales_reps WHERE NOT is_active)", expect: [["24,25", "7,19"]] },
    { md: "40 products in 4 categories; order years 2024-2025; targets 2024-2025", sql: "SELECT (SELECT COUNT(*) FROM products), (SELECT COUNT(DISTINCT category) FROM products), (SELECT MIN(EXTRACT(YEAR FROM order_date))::int FROM orders), (SELECT MAX(EXTRACT(YEAR FROM order_date))::int FROM orders), (SELECT MIN(year) FROM sales_targets), (SELECT MAX(year) FROM sales_targets)", expect: [[40, 4, 2024, 2025, 2024, 2025]] },
  ],
  takeaways: [
    "Define \"a sale\" (which statuses, which dates) before writing any SUM, and use the same definition everywhere.",
    "Join facts to targets only at the same grain: aggregate the facts to rep × quarter first.",
  ],
  tags: ["sales", "b2b", "quota", "running total", "anti-join", "duplicates", "conditional aggregation"],
};
