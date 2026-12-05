/** Warehouse Inventory dataset note: authored narrative (Agent B). Numbers are checked in src/test/vnotesDatasets.test.ts. */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

export const INVENTORY_CONTENT: DatasetContent = {
  id: "inventory",
  summary: "Warehouses, suppliers and a three-level product category tree, with a stock snapshot per warehouse, purchase orders and a signed log of stock movements.",
  intro: [
    "A hardware distributor's stock system. **Products** (screws, tools, cables, safety gear, packaging) sit in a **category** tree and come from **suppliers**. Each **warehouse** holds a **stock level** per product; **purchase orders** bring goods in, and every receipt, shipment, transfer or adjustment is logged in **stock movements**.",
    "Two views of stock live side by side: the counted snapshot in `stock_levels` and the movement log in `stock_movements`. They do not reconcile, which is exactly the kind of gap an inventory analyst has to explain.",
  ],
  context: {
    business: [
      "Operations and procurement teams use this data for reorder alerts, stock value per site, warehouse utilisation, supplier lead times and shrinkage investigations.",
    ],
    technical: [
      "`stock_levels` has a composite primary key `(warehouse_id, product_id)`: one row per product per site.",
      "`stock_movements.quantity` is signed: receipts positive, shipments negative, transfers and adjustments either way.",
      "`categories.parent_id` references `categories.category_id`: Hardware > Fasteners > Screws is three levels deep.",
      "`stock_movements.po_id` optionally links a receipt to the purchase order it fulfilled.",
    ],
  },
  purpose: [
    "Practise composite keys and joins from a snapshot table to two lookups.",
    "Compare each row with a threshold column (`quantity_on_hand` against `reorder_level`).",
    "Walk a category tree with a recursive CTE to build full paths.",
    "Aggregate signed quantities, and learn why a movement log is not a stock count.",
  ],
  tables: {
    warehouses: { role: "Six sites with city, capacity and an active flag.", grain: "one warehouse." },
    suppliers: { role: "Vendors with country, contact and a 1–5 rating.", grain: "one supplier." },
    categories: { role: "The category tree; `parent_id` points at the parent.", grain: "one category node." },
    products: { role: "SKUs with category, supplier, unit cost, reorder level and a discontinued flag.", grain: "one product (SKU)." },
    stock_levels: { role: "Counted quantity on hand per product per warehouse, with the last count date.", grain: "one product in one warehouse." },
    purchase_orders: { role: "Orders to suppliers: product, destination warehouse, quantity, cost, dates and status.", grain: "one purchase order line." },
    stock_movements: { role: "Signed log of receipts, shipments, transfers and adjustments.", grain: "one movement of one product at one warehouse." },
  },
  groups: [
    { label: "Sites and partners", tables: ["warehouses", "suppliers"] },
    { label: "Catalogue", tables: ["categories", "products"] },
    { label: "Stock", tone: "highlight", tables: ["stock_levels", "stock_movements"] },
    { label: "Procurement", tables: ["purchase_orders"] },
  ],
  glossary: [
    { table: "stock_levels", column: "quantity_on_hand", md: "Counted units at the site; can be 0. Compare with `products.reorder_level`." },
    { table: "stock_levels", column: "last_counted", md: "Date of the last physical count; NULL on 22 rows." },
    { table: "products", column: "reorder_level", md: "Below this many units the product should be reordered." },
    { table: "products", column: "supplier_id", md: "NULL for 4 products; an inner join to suppliers drops them.", tone: "warning" },
    { table: "products", column: "category_id", md: "NULL for 2 products (product 29 and 58)." },
    { table: "products", column: "unit_cost", md: "Cost per unit; stock value = `quantity_on_hand * unit_cost`." },
    { table: "stock_movements", column: "quantity", md: "Signed: + receipt, − shipment. `SUM` gives net movement, not stock.", tone: "warning" },
    { table: "stock_movements", column: "movement_type", md: "receipt, shipment, transfer or adjustment." },
    { table: "purchase_orders", column: "status", md: "draft, ordered, received or cancelled; only received orders have a `received_date`." },
    { table: "warehouses", column: "is_active", md: "FALSE for Old Annex, which holds no stock and no activity." },
    { table: "categories", column: "parent_id", md: "Parent category; NULL for the four roots.", tone: "advanced" },
  ],
  keyPaths: [
    { title: "Stock to product and site", tables: ["stock_levels", "products", "warehouses"], md: "The snapshot joined to its two parents; both are part of the composite key." },
    { title: "Category tree", tables: ["categories"], md: "Self-reference; walk it with `WITH RECURSIVE` to build `Hardware > Fasteners > Screws`." },
    { title: "Purchase order flow", tables: ["purchase_orders", "suppliers", "warehouses", "products"], md: "Who supplied what, to which site; lead time is `received_date - order_date`." },
    { title: "Movement to purchase order", tables: ["stock_movements", "purchase_orders"], md: "Receipts may carry the `po_id` they fulfilled." },
  ],
  samples: [
    { table: "stock_levels", columns: ["warehouse_id", "product_id", "quantity_on_hand", "last_counted"], orderBy: "warehouse_id, product_id", limit: 4 },
    { table: "products", columns: ["product_id", "sku", "product_name", "category_id", "supplier_id", "unit_cost", "reorder_level"], orderBy: "product_id", limit: 4 },
    { table: "stock_movements", columns: ["movement_id", "warehouse_id", "product_id", "movement_type", "quantity", "moved_at"], orderBy: "moved_at, movement_id", where: "product_id = 20 AND warehouse_id = 5", limit: 4, note: "signed quantities for one product at South Depot." },
    { table: "purchase_orders", columns: ["po_id", "supplier_id", "warehouse_id", "product_id", "quantity", "order_date", "received_date", "status"], orderBy: "po_id", limit: 4, note: "PO 2 is a draft, so it has no received date." },
    { table: "categories", columns: ["category_id", "name", "parent_id"], orderBy: "category_id", where: "category_id IN (1, 5, 7, 8)", limit: 4, note: "Hardware > Fasteners > Screws / Bolts." },
    { table: "warehouses", columns: ["warehouse_id", "name", "city", "capacity_units", "is_active"], orderBy: "warehouse_id", limit: 6 },
  ],
  concepts: [
    { label: "Joins on a composite key", md: "Stock rows to products and warehouses.", guide: "inner-join" },
    { label: "LEFT JOIN + COALESCE", md: "Every warehouse in the report, empty ones as 0.", guide: "left-join" },
    { label: "NOT EXISTS", md: "Suppliers that never received a purchase order.", guide: "exists-vs-in" },
    { label: "Top N per group", md: "Most-shipped products per warehouse with RANK.", guide: "top-n-per-group" },
    { label: "Recursive CTE", md: "Full category paths from a self-referencing tree.", guide: "cte" },
    { label: "Date arithmetic", md: "Supplier lead time from order to receipt.", guide: "date-functions-postgresql" },
  ],
  questions: [
    "Which products are below their reorder level, and where?",
    "What is the stock value and fill rate of each warehouse?",
    "Which products ship most from each warehouse?",
    "Which suppliers have no purchase orders, and how long do the others take to deliver?",
    "How many products sit in each branch of the category tree?",
    "Do the movement log and the stock counts agree?",
  ],
  useCases: [
    "**Replenishment:** reorder alerts per site from stock against reorder levels.",
    "**Finance:** inventory valuation per warehouse.",
    "**Capacity planning:** units on hand against stated capacity.",
    "**Procurement:** supplier lead times and unused suppliers.",
    "**Stock control:** reconciling counts with the movement log; spotting duplicate movements.",
  ],
  queries: [
    {
      id: "below-reorder-level", kind: "join", title: "Products below their reorder level",
      question: "Which active products are below their reorder level, and in which warehouse?",
      sql: `SELECT w.name AS warehouse, p.sku, p.product_name,
       s.quantity_on_hand, p.reorder_level
FROM stock_levels s
JOIN products p ON p.product_id = s.product_id
JOIN warehouses w ON w.warehouse_id = s.warehouse_id
WHERE s.quantity_on_hand < p.reorder_level
  AND NOT p.is_discontinued
ORDER BY s.quantity_on_hand, w.name, p.sku;`,
      explain: "Each stock row is compared with the threshold stored on its product, so the join comes before the filter. Discontinued products are excluded: nobody reorders them. Empty shelves sort first.",
      flow: {
        nodes: [
          { id: "s", label: "stock_levels", sub: "per product and site", shape: "db" },
          { id: "p", label: "products", sub: "reorder_level", shape: "db" },
          { id: "w", label: "warehouses", sub: "name", shape: "db" },
          { id: "f", label: "on hand < reorder level", sub: "and not discontinued", shape: "diamond" },
          { id: "o", label: "Reorder list", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "s", to: "p", label: "product_id" }, { from: "s", to: "w", label: "warehouse_id" }, { from: "p", to: "f" }, { from: "w", to: "f" }, { from: "f", to: "o" }],
      },
      show: 6,
    },
    {
      id: "warehouse-stock-value", kind: "aggregation", title: "Stock value and fill rate per warehouse",
      question: "How many units and how much stock value does each warehouse hold, against its capacity?",
      sql: `SELECT w.name AS warehouse, w.capacity_units,
       COUNT(s.product_id) AS products,
       COALESCE(SUM(s.quantity_on_hand), 0) AS units,
       ROUND(100.0 * COALESCE(SUM(s.quantity_on_hand), 0)
             / w.capacity_units, 1) AS fill_pct,
       ROUND(COALESCE(SUM(s.quantity_on_hand * p.unit_cost), 0), 2) AS stock_value
FROM warehouses w
LEFT JOIN stock_levels s ON s.warehouse_id = w.warehouse_id
LEFT JOIN products p ON p.product_id = s.product_id
GROUP BY w.warehouse_id, w.name, w.capacity_units
ORDER BY stock_value DESC, w.name;`,
      explain: "Starting from `warehouses` with LEFT JOINs keeps Old Annex, which has no stock rows; `COALESCE` turns its NULL sums into 0. Value multiplies units by cost per row before summing.",
      flow: {
        nodes: [
          { id: "w", label: "warehouses", sub: "all 6", shape: "db" },
          { id: "s", label: "stock_levels + products", sub: "LEFT JOIN", shape: "db" },
          { id: "g", label: "GROUP BY warehouse", sub: "SUM units, SUM units × cost" },
          { id: "o", label: "Value and fill %", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "w", to: "g" }, { from: "s", to: "g", dashed: true }, { from: "g", to: "o" }],
      },
      watch: { tone: "warning", md: "North Depot holds more units (21,734) than its stated capacity (20,000): either capacity is not measured in the same units, or the data needs a question to the owner." },
      show: 6,
    },
    {
      id: "suppliers-without-pos", kind: "subquery", title: "Suppliers with no purchase orders",
      question: "Which suppliers have never been sent a purchase order, and do they supply any product?",
      sql: `SELECT s.supplier_id, s.supplier_name, s.country,
       (SELECT COUNT(*) FROM products p
        WHERE p.supplier_id = s.supplier_id) AS products
FROM suppliers s
WHERE NOT EXISTS (
  SELECT 1 FROM purchase_orders po WHERE po.supplier_id = s.supplier_id
)
ORDER BY s.supplier_id;`,
      explain: "`NOT EXISTS` finds the unused suppliers; a scalar subquery in the `SELECT` list counts their products. None of the four supplies a product, so they are candidates for removal from the vendor list.",
      flow: {
        nodes: [
          { id: "s", label: "suppliers", shape: "db" },
          { id: "x", label: "Any purchase order?", shape: "diamond" },
          { id: "c", label: "COUNT products", sub: "scalar subquery" },
          { id: "o", label: "Unused suppliers", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "s", to: "x" }, { from: "x", to: "c", label: "no" }, { from: "c", to: "o" }],
      },
    },
    {
      id: "top-shipped-per-warehouse", kind: "window", title: "Two most-shipped products per warehouse",
      question: "Which two products leave each warehouse in the largest quantities?",
      sql: `SELECT warehouse, product_name, units_shipped, rnk
FROM (
  SELECT w.name AS warehouse, p.product_name,
         -SUM(m.quantity) AS units_shipped,
         RANK() OVER (PARTITION BY w.warehouse_id
                      ORDER BY -SUM(m.quantity) DESC) AS rnk
  FROM stock_movements m
  JOIN warehouses w ON w.warehouse_id = m.warehouse_id
  JOIN products p ON p.product_id = m.product_id
  WHERE m.movement_type = 'shipment'
  GROUP BY w.warehouse_id, w.name, p.product_name
) ranked
WHERE rnk <= 2
ORDER BY warehouse, rnk, product_name;`,
      explain: "Shipments are negative, so `-SUM(quantity)` gives positive units shipped. The window ranks the grouped rows inside each warehouse; the outer query keeps the top two.",
      flow: {
        nodes: [
          { id: "m", label: "shipments", sub: "negative quantities", shape: "db" },
          { id: "g", label: "Units per product and site", sub: "−SUM" },
          { id: "w", label: "RANK per warehouse", tone: "advanced" },
          { id: "f", label: "rank <= 2", shape: "diamond" },
          { id: "o", label: "Top 2 per site", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "m", to: "g" }, { from: "g", to: "w" }, { from: "w", to: "f" }, { from: "f", to: "o" }],
      },
      show: 6,
    },
    {
      id: "category-paths", kind: "cte", title: "Category paths and product counts",
      question: "What is the full path of every category, and how many products sit directly in it?",
      sql: `WITH RECURSIVE tree AS (
  SELECT category_id, name::text AS path, 1 AS depth
  FROM categories
  WHERE parent_id IS NULL
  UNION ALL
  SELECT c.category_id, t.path || ' > ' || c.name, t.depth + 1
  FROM categories c
  JOIN tree t ON c.parent_id = t.category_id
)
SELECT t.path, t.depth, COUNT(p.product_id) AS products
FROM tree t
LEFT JOIN products p ON p.category_id = t.category_id
GROUP BY t.path, t.depth
ORDER BY t.path;`,
      explain: "The anchor takes the roots; each recursive step appends a child's name to its parent's path. Products attach only to leaf categories here, so the roots and Fasteners show 0.",
      flow: {
        nodes: [
          { id: "a", label: "Roots", sub: "parent_id IS NULL", shape: "db" },
          { id: "r", label: "Append children", sub: "path || ' > ' || name", tone: "advanced" },
          { id: "p", label: "LEFT JOIN products" },
          { id: "o", label: "Path + product count", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "a", to: "r" }, { from: "r", to: "p", label: "until no children" }, { from: "p", to: "o" }],
      },
      show: 7,
    },
  ],
  watchOuts: [
    "Stock counts and the movement log never agree (0 of 268 stock rows equal the net movement): there is no opening stock in the log.",
    "A running sum of movements goes negative: it is net movement, not stock on hand.",
    "4 products have no supplier and 2 no category: inner joins drop them silently.",
    "2 products have no stock row anywhere; Old Annex is inactive and empty.",
    "Two movement rows are duplicated under new ids (same site, product, time and quantity).",
    "Only received purchase orders have a `received_date`: other orders give a NULL lead time, which `AVG` skips, so an average covers received orders only.",
  ],
  observations: [
    { md: "Central DC holds the most stock value (2,143,459.99) while using only 24.0 % of its capacity.", sql: "SELECT ROUND(SUM(s.quantity_on_hand * p.unit_cost), 2), ROUND(100.0 * SUM(s.quantity_on_hand) / MAX(w.capacity_units), 1) FROM stock_levels s JOIN products p ON p.product_id = s.product_id JOIN warehouses w ON w.warehouse_id = s.warehouse_id WHERE w.name = 'Central DC'", expect: [["2143459.99", "24.0"]] },
    { md: "26 stock rows are below the reorder level; 24 of them are for products still sold.", sql: "SELECT COUNT(*), COUNT(*) FILTER (WHERE NOT p.is_discontinued) FROM stock_levels s JOIN products p ON p.product_id = s.product_id WHERE s.quantity_on_hand < p.reorder_level", expect: [[26, 24]] },
    { md: "Shipments dominate the log: 1,132 of 1,670 movements, 34,676 units out against 56,850 received.", sql: "SELECT COUNT(*) FILTER (WHERE movement_type = 'shipment'), COUNT(*), -SUM(quantity) FILTER (WHERE movement_type = 'shipment'), SUM(quantity) FILTER (WHERE movement_type = 'receipt') FROM stock_movements", expect: [[1132, 1670, 34676, 56850]] },
    { md: "168 of 240 purchase orders were received; 15 are drafts and 15 were cancelled.", sql: "SELECT COUNT(*) FILTER (WHERE status = 'received'), COUNT(*) FILTER (WHERE status = 'draft'), COUNT(*) FILTER (WHERE status = 'cancelled'), COUNT(*) FROM purchase_orders", expect: [[168, 15, 15, 240]] },
    { md: "The four suppliers without purchase orders (2, 18, 19, 20) supply no products either.", sql: "SELECT STRING_AGG(s.supplier_id::text, ',' ORDER BY s.supplier_id), SUM((SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.supplier_id)) FROM suppliers s WHERE NOT EXISTS (SELECT 1 FROM purchase_orders po WHERE po.supplier_id = s.supplier_id)", expect: [["2,18,19,20", "0"]] },
  ],
  verify: [
    { md: "North Depot over capacity", sql: "SELECT SUM(s.quantity_on_hand), MAX(w.capacity_units) FROM stock_levels s JOIN warehouses w ON w.warehouse_id = s.warehouse_id WHERE w.name = 'North Depot'", expect: [[21734, 20000]] },
    { md: "stock vs movement reconciliation", sql: "SELECT COUNT(*) FILTER (WHERE s.quantity_on_hand = COALESCE(m.q, 0)), COUNT(*) FROM stock_levels s LEFT JOIN (SELECT warehouse_id, product_id, SUM(quantity) AS q FROM stock_movements GROUP BY 1, 2) m ON m.warehouse_id = s.warehouse_id AND m.product_id = s.product_id", expect: [[0, 268]] },
    { md: "running net movement of product 20 at warehouse 5 goes negative", sql: "SELECT MIN(r) < 0 FROM (SELECT SUM(quantity) OVER (ORDER BY moved_at, movement_id) AS r FROM stock_movements WHERE product_id = 20 AND warehouse_id = 5) t", expect: [[true]] },
    { md: "NULL supplier / category products", sql: "SELECT COUNT(*) FILTER (WHERE supplier_id IS NULL), STRING_AGG(product_id::text, ',' ORDER BY product_id) FILTER (WHERE category_id IS NULL) FROM products", expect: [[4, "29,58"]] },
    { md: "products without stock rows; Old Annex empty and inactive", sql: "SELECT (SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM stock_levels s WHERE s.product_id = p.product_id)), (SELECT COUNT(*) FROM stock_levels s JOIN warehouses w ON w.warehouse_id = s.warehouse_id WHERE w.name = 'Old Annex'), (SELECT is_active FROM warehouses WHERE name = 'Old Annex')", expect: [[2, 0, false]] },
    { md: "duplicate movements", sql: "SELECT COUNT(*) FROM (SELECT 1 FROM stock_movements GROUP BY warehouse_id, product_id, moved_at, quantity HAVING COUNT(*) > 1) d", expect: [[2]] },
    { md: "received_date only on received POs", sql: "SELECT COUNT(*) FILTER (WHERE received_date IS NOT NULL), COUNT(*) FILTER (WHERE status = 'received'), COUNT(*) FILTER (WHERE received_date IS NOT NULL AND status <> 'received') FROM purchase_orders", expect: [[168, 168, 0]] },
    { md: "NULL last_counted; four roots; products only in leaf categories", sql: "SELECT (SELECT COUNT(*) FROM stock_levels WHERE last_counted IS NULL), (SELECT COUNT(*) FROM categories WHERE parent_id IS NULL), (SELECT COUNT(*) FROM products p WHERE EXISTS (SELECT 1 FROM categories c WHERE c.parent_id = p.category_id))", expect: [[22, 4, 0]] },
  ],
  takeaways: [
    "A snapshot (counts) and a log (movements) answer different questions; reconcile them before using either as the truth.",
    "Signed quantities make sums easy and sign mistakes easy: name the direction in the column alias (`units_shipped`).",
  ],
  tags: ["inventory", "warehouse", "stock", "purchase orders", "recursive cte", "composite key", "reorder"],
};
