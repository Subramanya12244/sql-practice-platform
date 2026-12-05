/** E-commerce Store dataset note: authored narrative (Agent B). Numbers are checked in src/test/vnotesDatasets.test.ts. */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

export const ECOMMERCE_CONTENT: DatasetContent = {
  id: "ecommerce",
  summary: "An online shop with a three-level category tree, timestamped orders, payment attempts (including failures, refunds and two double charges) and product reviews.",
  intro: [
    "A web store's operational database. **Users** sign up and place **orders**; each order holds **order items** for **products**, is paid through one or more **payment** attempts, and buyers leave **reviews**. Products sit in a **category** tree up to three levels deep (Clothing > Shoes > Running Shoes).",
    "Unlike Northwind, times here are full timestamps, payments are separate events from orders, and the data contains the mess real shops have: soft-deleted users, failed payments, refunds and a review from someone who never bought the product.",
  ],
  context: {
    business: [
      "E-commerce analysts answer conversion and revenue questions (what sells, in which category, paid how), payment-ops questions (failure rates, double charges, refunds) and customer questions (repeat purchase, reviews).",
    ],
    technical: [
      "`categories.parent_id` references `categories.category_id`: a tree with roots where `parent_id IS NULL`.",
      "`payments` is one-to-many from `orders`: a failed attempt followed by a success gives two rows for one order.",
      "`order_date`, `paid_at`, `created_at` (reviews) and `deleted_at` are `timestamp`; `signup_date` is a `date`.",
      "Soft delete: `users.is_deleted` with `deleted_at`; the rows stay, and so do their orders.",
    ],
  },
  purpose: [
    "Walk a self-referencing category tree with self-joins (fixed depth) or a recursive CTE (any depth).",
    "Keep event tables apart: payments and order items both hang off orders and multiply each other if joined together.",
    "Work with timestamps: gaps between orders, activity by hour or month.",
    "Audit data: double charges, refunds, reviews without a purchase.",
  ],
  tables: {
    users: { role: "Shop accounts with country, signup date and a soft-delete flag.", grain: "one account." },
    categories: { role: "The category tree; `parent_id` points at the parent category.", grain: "one category node." },
    products: { role: "Catalogue items with current price, stock, active flag and category.", grain: "one product." },
    orders: { role: "Checkouts: user, timestamp, status, shipping country and coupon.", grain: "one order." },
    order_items: { role: "Products on each order with quantity and the price paid.", grain: "one product line on one order." },
    payments: { role: "Every payment attempt with amount, method, outcome and time.", grain: "one payment attempt." },
    reviews: { role: "Star ratings (1–5) with optional title and text.", grain: "one review by one user of one product." },
  },
  groups: [
    { label: "Catalogue", tables: ["categories", "products"] },
    { label: "Customers", tables: ["users", "reviews"] },
    { label: "Orders and money", tone: "highlight", tables: ["orders", "order_items", "payments"] },
  ],
  glossary: [
    { table: "categories", column: "parent_id", md: "Parent category; NULL for the five roots. Up to three levels deep.", tone: "advanced" },
    { table: "orders", column: "status", md: "pending, paid, shipped, delivered, cancelled, refunded. Pending orders have no payment yet.", tone: "warning" },
    { table: "orders", column: "order_date", md: "A timestamp, not a date: compare with `>= DATE '2025-01-01'`, or cast before grouping by day." },
    { table: "order_items", column: "unit_price", md: "Price paid per unit; equals the product's current price in this data." },
    { table: "payments", column: "status", md: "success, failed or refunded. Only success rows are money received.", tone: "warning" },
    { table: "payments", column: "method", md: "card, paypal, bank_transfer or gift_card." },
    { table: "users", column: "is_deleted", md: "TRUE for 8 soft-deleted accounts; 7 of them still have orders." },
    { table: "products", column: "is_active", md: "FALSE hides a product from the shop; old orders still reference it." },
    { table: "reviews", column: "rating", md: "1 to 5, never NULL; `title` and `body` are optional." },
    { table: "orders", column: "coupon_code", md: "NULL when no coupon was used." },
  ],
  keyPaths: [
    { title: "Category tree", tables: ["categories"], md: "Join `categories` to itself once per level (child → parent → grandparent), or walk it with `WITH RECURSIVE`." },
    { title: "Order to product to category", tables: ["orders", "order_items", "products", "categories"], md: "The sales path; climb the tree afterwards to report at the top level." },
    { title: "Order to payments", tables: ["orders", "payments"], md: "One order, several attempts. Filter `status = 'success'` and aggregate per order before joining to items." },
    { title: "User to reviews to product", tables: ["users", "reviews", "products"], md: "Who said what about which product; compare with `order_items` to see whether they bought it." },
  ],
  samples: [
    { table: "categories", columns: ["category_id", "name", "parent_id"], orderBy: "category_id", where: "category_id IN (1, 6, 8, 3, 15, 16)", limit: 6, note: "two branches of the tree: Electronics > Computers > Laptops and Clothing > Shoes > Running Shoes." },
    { table: "orders", columns: ["order_id", "user_id", "order_date", "status", "shipping_country", "coupon_code"], orderBy: "order_id", limit: 4 },
    { table: "payments", columns: ["payment_id", "order_id", "amount", "method", "status", "paid_at"], orderBy: "payment_id", where: "order_id = 53", limit: 3, note: "order 53: a failed attempt, then two successful charges." },
    { table: "order_items", columns: ["order_item_id", "order_id", "product_id", "quantity", "unit_price"], orderBy: "order_item_id", limit: 4 },
    { table: "products", columns: ["product_id", "name", "category_id", "price", "stock", "is_active"], orderBy: "product_id", limit: 4 },
    { table: "users", columns: ["user_id", "username", "country", "signup_date", "is_deleted"], orderBy: "user_id", limit: 4 },
    { table: "reviews", columns: ["review_id", "product_id", "user_id", "rating", "title"], orderBy: "review_id", limit: 4 },
  ],
  concepts: [
    { label: "Self join on a tree", md: "Child, parent and grandparent category on one row.", guide: "self-join" },
    { label: "Conditional aggregation", md: "Payment success and failure counts per method.", guide: "conditional-aggregation-pivot" },
    { label: "NOT EXISTS", md: "Reviews with no matching purchase; products never ordered.", guide: "exists-vs-in" },
    { label: "LAG and ROW_NUMBER", md: "Order sequence per user and days since the previous order.", guide: "lag-and-lead" },
    { label: "Finding duplicates", md: "Orders with more than one successful payment.", guide: "find-duplicates" },
    { label: "Timestamps", md: "Gaps between events, truncating to day or month.", guide: "date-functions-postgresql" },
    { label: "COALESCE", md: "Picking the top-level category from whichever level is not NULL.", guide: "null-handling-coalesce" },
  ],
  questions: [
    "Which top-level categories earn the most from paid orders?",
    "Which payment methods fail most often?",
    "Were any orders charged twice? Which refunds were issued?",
    "How long do customers wait between orders, and how many buy again?",
    "Which products were never ordered, and which categories hold no products?",
    "Are there reviews from people who never bought the product?",
  ],
  useCases: [
    "**Merchandising:** revenue and units by category level.",
    "**Payments operations:** failure rate per method, double-charge and refund audits.",
    "**Retention:** repeat purchase and time between orders.",
    "**Trust and safety:** reviews without a verified purchase.",
    "**Catalogue clean-up:** inactive, out-of-stock and never-ordered products.",
  ],
  queries: [
    {
      id: "revenue-by-top-category", kind: "join", title: "Revenue by top-level category",
      question: "How much do paid, shipped and delivered orders earn per top-level category?",
      sql: `SELECT COALESCE(g.name, p.name, c.name) AS top_category,
       COUNT(DISTINCT o.order_id) AS orders,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items oi
JOIN orders o ON o.order_id = oi.order_id
JOIN products pr ON pr.product_id = oi.product_id
JOIN categories c ON c.category_id = pr.category_id
LEFT JOIN categories p ON p.category_id = c.parent_id
LEFT JOIN categories g ON g.category_id = p.parent_id
WHERE o.status IN ('paid', 'shipped', 'delivered')
GROUP BY 1
ORDER BY revenue DESC;`,
      explain: "Products point at the deepest category. Two LEFT self-joins fetch the parent and grandparent; `COALESCE` picks the highest level that exists, which is the root because the tree is at most three levels deep.",
      flow: {
        nodes: [
          { id: "i", label: "order_items", shape: "db" },
          { id: "o", label: "orders", sub: "paid / shipped / delivered", shape: "db" },
          { id: "c", label: "category c", sub: "product's own", shape: "db" },
          { id: "p", label: "parent p, grandparent g", sub: "LEFT self-joins", tone: "advanced" },
          { id: "t", label: "COALESCE(g, p, c)", sub: "the root" },
          { id: "out", label: "Revenue per root", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "i", to: "o" }, { from: "i", to: "c", label: "via products" }, { from: "c", to: "p", label: "parent_id" }, { from: "p", to: "t" }, { from: "o", to: "t" }, { from: "t", to: "out" }],
      },
      annotations: [{ line: 1, note: "highest non-NULL ancestor = root", tone: "definition" }],
      watch: { tone: "advanced", md: "Fixed self-joins only work while the depth is known. For any depth, use a recursive CTE that carries the root id down the tree." },
    },
    {
      id: "payment-failure-by-method", kind: "aggregation", title: "Payment failures per method",
      question: "How often does each payment method fail?",
      sql: `SELECT method,
       COUNT(*) AS attempts,
       COUNT(*) FILTER (WHERE status = 'success') AS succeeded,
       COUNT(*) FILTER (WHERE status = 'failed') AS failed,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'failed')
             / COUNT(*), 1) AS failure_pct
FROM payments
GROUP BY method
ORDER BY failure_pct DESC, method;`,
      explain: "The grain is the payment attempt, which is exactly what a failure rate needs. `FILTER` counts each outcome within the same group; refunds are neither success nor failure here and are left out of both columns.",
      flow: {
        nodes: [
          { id: "p", label: "payments", sub: "one row per attempt", shape: "db" },
          { id: "g", label: "GROUP BY method", sub: "COUNT ... FILTER" },
          { id: "r", label: "failed / attempts", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "p", to: "g" }, { from: "g", to: "r" }],
      },
    },
    {
      id: "reviews-without-purchase", kind: "subquery", title: "Reviews without a purchase",
      question: "Which reviews were written by someone who never ordered that product?",
      sql: `SELECT r.review_id, r.user_id, r.product_id, r.rating
FROM reviews r
WHERE NOT EXISTS (
  SELECT 1
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.order_id
  WHERE o.user_id = r.user_id
    AND oi.product_id = r.product_id
)
ORDER BY r.review_id;`,
      explain: "For each review the correlated subquery looks for an order by the same user containing the same product. Reviews for which it finds nothing are unverified. Exactly one turns up: user 5's one-star review of product 1.",
      flow: {
        nodes: [
          { id: "r", label: "reviews", shape: "db" },
          { id: "s", label: "Same user bought same product?", sub: "orders + order_items", shape: "diamond" },
          { id: "o", label: "Unverified review", tone: "warning", shape: "pill" },
        ],
        edges: [{ from: "r", to: "s" }, { from: "s", to: "o", label: "no" }],
      },
    },
    {
      id: "order-sequence", kind: "window", title: "Order sequence and gap per user",
      question: "For each user, which order is their first, second, third, and how many days passed since the previous one?",
      sql: `SELECT user_id, order_id, order_date,
       ROW_NUMBER() OVER w AS order_no,
       ROUND(EXTRACT(EPOCH FROM order_date - LAG(order_date) OVER w) / 86400)
         AS days_since_previous
FROM orders
WINDOW w AS (PARTITION BY user_id ORDER BY order_date, order_id)
ORDER BY user_id, order_no;`,
      explain: "Both window functions share one named window: rows of the same user, oldest first. `ROW_NUMBER` numbers the orders; `LAG` reads the previous row's timestamp, which is NULL for a user's first order. Subtracting timestamps gives an interval; `EXTRACT(EPOCH ...) / 86400` turns it into days.",
      flow: {
        nodes: [
          { id: "o", label: "orders", shape: "db" },
          { id: "w", label: "Window per user", sub: "ORDER BY order_date", tone: "advanced" },
          { id: "n", label: "ROW_NUMBER", sub: "1, 2, 3 ..." },
          { id: "l", label: "LAG(order_date)", sub: "previous order" },
          { id: "out", label: "Sequence + gap in days", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "o", to: "w" }, { from: "w", to: "n" }, { from: "w", to: "l" }, { from: "n", to: "out" }, { from: "l", to: "out" }],
      },
      show: 6,
    },
    {
      id: "double-charges", kind: "data-quality", title: "Orders charged twice",
      question: "Which orders have more than one successful payment?",
      sql: `SELECT order_id,
       COUNT(*) AS successful_payments,
       SUM(amount) AS charged
FROM payments
WHERE status = 'success'
GROUP BY order_id
HAVING COUNT(*) > 1
ORDER BY order_id;`,
      explain: "`WHERE` keeps successful attempts, `GROUP BY` collects them per order, `HAVING` keeps groups with more than one. A failed attempt followed by a success is normal and is not reported.",
      flow: {
        nodes: [
          { id: "p", label: "payments", shape: "db" },
          { id: "w", label: "WHERE success" },
          { id: "g", label: "GROUP BY order" },
          { id: "h", label: "HAVING COUNT > 1", shape: "diamond" },
          { id: "o", label: "Double charges", tone: "warning", shape: "pill" },
        ],
        edges: [{ from: "p", to: "w" }, { from: "w", to: "g" }, { from: "g", to: "h" }, { from: "h", to: "o" }],
      },
    },
  ],
  watchOuts: [
    "Joining `order_items` and `payments` to `orders` in one query multiplies rows: sum each side separately first.",
    "Orders 53 and 384 were charged twice; summing successful payments overstates cash received.",
    "Refunded orders keep their success payment and add a refunded one: net them out explicitly.",
    "50 users (every user_id divisible by 5) and 4 others never ordered; 5 products were never ordered.",
    "Soft-deleted users still own orders: decide whether to exclude them per question.",
    "7 categories hold no products directly (the 5 roots, Computers, Smart Home): LEFT JOIN from categories to see them.",
  ],
  observations: [
    { md: "Electronics earns more than the other three selling roots together: 246,785.91 of 454,366.60.", sql: "SELECT ROUND(SUM(oi.quantity * oi.unit_price) FILTER (WHERE COALESCE(g.name, p.name, c.name) = 'Electronics'), 2), ROUND(SUM(oi.quantity * oi.unit_price), 2) FROM order_items oi JOIN orders o ON o.order_id = oi.order_id JOIN products pr ON pr.product_id = oi.product_id JOIN categories c ON c.category_id = pr.category_id LEFT JOIN categories p ON p.category_id = c.parent_id LEFT JOIN categories g ON g.category_id = p.parent_id WHERE o.status IN ('paid', 'shipped', 'delivered')", expect: [["246785.91", "454366.60"]] },
    { md: "Payment failure rates are close across methods, from 13.6 % (gift card) to 16.1 % (bank transfer).", sql: "SELECT MIN(r), MAX(r) FROM (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'failed') / COUNT(*), 1) AS r FROM payments GROUP BY method) t", expect: [["13.6", "16.1"]] },
    { md: "707 payment rows exist for 700 orders, yet pending orders have none: some orders need several attempts.", sql: "SELECT (SELECT COUNT(*) FROM payments), (SELECT COUNT(*) FROM orders), (SELECT COUNT(*) FROM orders o WHERE o.status = 'pending' AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id))", expect: [[707, 700, 0]] },
    { md: "Only one review lacks a matching purchase (review 321, user 5, product 1).", sql: "SELECT r.review_id, r.user_id, r.product_id FROM reviews r WHERE NOT EXISTS (SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.order_id WHERE o.user_id = r.user_id AND oi.product_id = r.product_id)", expect: [[321, 5, 1]] },
    { md: "The average review is 3.88 stars; 62 of 321 reviews have no title.", sql: "SELECT ROUND(AVG(rating), 2), COUNT(*) FILTER (WHERE title IS NULL), COUNT(*) FROM reviews", expect: [["3.88", 62, 321]] },
  ],
  verify: [
    { md: "tree depth: Running Shoes is 3 levels deep, five roots", sql: "SELECT (SELECT COUNT(*) FROM categories WHERE parent_id IS NULL), (SELECT g.name || '>' || p.name || '>' || c.name FROM categories c JOIN categories p ON p.category_id = c.parent_id JOIN categories g ON g.category_id = p.parent_id WHERE c.name = 'Running Shoes'), (SELECT COUNT(*) FROM categories c JOIN categories p ON p.category_id = c.parent_id JOIN categories g ON g.category_id = p.parent_id WHERE g.parent_id IS NOT NULL)", expect: [[5, "Clothing>Shoes>Running Shoes", 0]] },
    { md: "pending orders have no payment; refunded orders have a refunded payment and a success", sql: "SELECT (SELECT COUNT(*) FROM orders o WHERE status = 'pending' AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id)), (SELECT COUNT(*) FROM orders o WHERE status = 'refunded' AND NOT (EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id AND p.status = 'refunded') AND EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.order_id AND p.status = 'success')))", expect: [[0, 0]] },
    { md: "line price equals product price", sql: "SELECT COUNT(*) FROM order_items oi JOIN products p ON p.product_id = oi.product_id WHERE oi.unit_price <> p.price", expect: [[0]] },
    { md: "soft-deleted users and those with orders", sql: "SELECT COUNT(*) FILTER (WHERE is_deleted), COUNT(*) FILTER (WHERE is_deleted AND EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.user_id)) FROM users u", expect: [[8, 7]] },
    { md: "users never ordered: 50 multiples of 5 plus 4 others; products never ordered", sql: "SELECT COUNT(*) FILTER (WHERE user_id % 5 = 0), COUNT(*) FILTER (WHERE user_id % 5 <> 0), (SELECT COUNT(*) FROM users WHERE user_id % 5 = 0), (SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.product_id)) FROM users u WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.user_id)", expect: [[50, 4, 50, 5]] },
    { md: "categories without products", sql: "SELECT STRING_AGG(name, ',' ORDER BY category_id) FROM categories c WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.category_id)", expect: [["Electronics,Home & Kitchen,Clothing,Books,Computers,Smart Home,Garden"]] },
    { md: "double-charged orders", sql: "SELECT order_id FROM payments WHERE status = 'success' GROUP BY order_id HAVING COUNT(*) > 1 ORDER BY 1", expect: [[53], [384]] },
    { md: "ratings never NULL", sql: "SELECT COUNT(*) FROM reviews WHERE rating IS NULL", expect: [[0]] },
  ],
  takeaways: [
    "Model each event table at its own grain: an order, an order line, a payment attempt. Aggregate to the order before combining them.",
    "A self-referencing tree needs one join per level, or a recursive CTE when the depth may change.",
  ],
  tags: ["ecommerce", "category tree", "payments", "reviews", "timestamps", "window functions", "data quality"],
};
