import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-oltp-vs-olap.md (/notes/dwh-oltp-vs-olap). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-oltp-vs-olap",
  sourceHash: "c3198450448f",
  title: "OLTP vs OLAP: one order at a time, or all of them at once",
  summary: "Transaction processing versus analytical processing: query shape, rows touched, schema, history, users, storage and freshness; a point lookup and a whole-history aggregate in PostgreSQL; the pipeline from the application database to the warehouse; and flattening normalised tables into an analysis-ready one.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-oltp-vs-olap.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 3 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (min order 10248); walkthrough and annotation line refs checked against the code.", "Visual passed: static 0 broken/long lines/crowded; PDF 10 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: same data, two workloads",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "Northwind is an **OLTP** database: it records orders **one at a time**. A warehouse is an **OLAP** system: it answers questions over **millions** of those orders at once. The same data, modelled differently, serves both." },
        {
          type: "compare",
          left: { title: "OLTP: online transaction processing", tone: "definition", blocks: [{ type: "bullets", style: "dot", items: ["**Many short** reads and writes that touch **a few rows**.", "Insert an order, update stock.", "Schemas are **normalised (3NF)**."] }] },
          right: { title: "OLAP: online analytical processing", tone: "result", blocks: [{ type: "bullets", style: "dot", items: ["**Fewer, long** read queries that scan and aggregate **many rows**.", "Revenue by country by month.", "Schemas are **denormalised** (star or snowflake)."] }] },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Heavy reports on the OLTP database **slow down the application** and fight with its **locks**.",
            "Normalised schemas need **many joins** for a single report.",
          ],
        },
        { type: "callout", tone: "result", title: "The data engineer's answer", md: "Copy OLTP data into an **OLAP model**, so both workloads stay fast." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: seven differences",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "OLTP and OLAP side by side",
          rowHeader: "Aspect",
          columns: [{ title: "OLTP", tone: "definition" }, { title: "OLAP", tone: "result" }],
          rows: [
            { label: "Typical query", cells: ["`INSERT` or `UPDATE` one order", "`SUM` over all orders"] },
            { label: "Rows per query", cells: ["1 to 100", "Thousands to billions"] },
            { label: "Schema", cells: ["Normalised, 3NF", "Star or snowflake, denormalised"] },
            { label: "History", cells: ["Current state", "Full history, snapshots"] },
            { label: "Users", cells: ["Application", "Analysts, BI tools"] },
            { label: "Storage", cells: ["Row store", "Often column store"] },
            { label: "Freshness", cells: ["Real time", "Batch or micro-batch"] },
          ],
          note: "The printed table, row for row.",
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Row store vs column store for SUM(revenue)",
            desc: "A row store keeps each order's columns together, so summing revenue reads whole rows. A column store keeps each column together, so the same query reads only the revenue column.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "row", label: "Row store (OLTP)" },
              { id: "col", label: "Column store (OLAP)" },
            ],
            nodes: [
              { id: "r1", label: "row 1: all columns", group: "row" },
              { id: "r2", label: "row 2: all columns", group: "row" },
              { id: "rq", label: "SUM reads every column", tone: "warning", group: "row" },
              { id: "c1", label: "revenue column", tone: "result", group: "col" },
              { id: "c2", label: "other columns", sub: "not read", group: "col" },
              { id: "cq", label: "SUM reads one column", tone: "result", group: "col" },
            ],
            edges: [
              { from: "r1", to: "rq" },
              { from: "r2", to: "rq" },
              { from: "c1", to: "cq" },
              { from: "c2", to: "cq", style: "dotted", label: "skipped" },
            ],
            caption: "Why warehouses are **often** column stores: analytical queries read **a few columns over many rows** (interview question 2).",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: two query shapes",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        { type: "prose", md: "An OLTP query and an OLAP query have **different shapes**:" },
        {
          type: "code", lang: "sql",
          code: `-- OLTP: point lookup / write by primary key
SELECT * FROM orders WHERE order_id = :id;
UPDATE products SET units_in_stock = units_in_stock - :qty WHERE product_id = :pid;

-- OLAP: scan, join to dimensions, aggregate
SELECT d.year, c.country, SUM(f.revenue)
FROM fact_sales f
JOIN dim_date d     ON d.date_key = f.date_key
JOIN dim_customer c ON c.customer_key = f.customer_key
GROUP BY d.year, c.country;`,
          caption: "As printed (a sketch). `:id`, `:qty` and `:pid` are parameter placeholders.",
          annotations: [
            { line: 2, note: "One row, found by **primary key**.", tone: "definition" },
            { line: 3, note: "A small **write** to one row." },
            { line: 7, note: "Scans the **whole fact**.", tone: "result" },
            { line: 8, note: "Lines 8 and 9: join to dimensions for the \"by\" columns." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a point lookup and a whole-history aggregate",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**OLTP-style** point lookup on Northwind:" },
        {
          type: "code", lang: "sql",
          code: `SELECT order_id, customer_id, order_date, freight
FROM orders
WHERE order_id = (SELECT MIN(order_id) FROM orders);`,
          caption: "As printed. On the site's Northwind data it returned order **10248** (run while converting this note).",
          annotations: [{ line: 3, note: "Exactly **one** row, by key." }],
        },
        {
          type: "example",
          example: {
            title: "Point lookup on five sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (1, 'ALFKI', '1996-08-25', 29.46), (2, 'BONAP', '1996-10-03', 61.02),
  (3, 'QUICK', '1997-01-15', 10.14), (4, 'ALFKI', '1997-03-16', 23.94),
  (5, 'BONAP', '1997-05-12', 4.93);`,
            code: `SELECT order_id, customer_id, order_date, freight
FROM orders
WHERE order_id = (SELECT MIN(order_id) FROM orders);`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "customer_id", "order_date", "freight"], rows: [["1", "ALFKI", "1996-08-25", "29.46"]] },
            walkthrough: [{ lines: [3, 3], md: "The smallest id is **1**: one row comes back." }],
            outputNote: "The printed query, unchanged, on sample rows typed here.",
          },
        },
        { type: "prose", md: "**OLAP-style** aggregate over the whole history:" },
        {
          type: "code", lang: "sql",
          code: `SELECT EXTRACT(YEAR FROM o.order_date)::int AS year,
       c.country,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY 1, 2
ORDER BY revenue DESC
LIMIT 5;`,
          caption: "As printed. On the normalised OLTP tables it needs **two joins** before it can aggregate.",
          annotations: [
            { line: 3, note: "Revenue is computed from the lines, after discount.", tone: "result" },
            { line: 7, note: "Group by year and country: every order is read." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The aggregate on sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS order_details, orders, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, country text);
INSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BONAP', 'France'), ('QUICK', 'Germany');
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (1, 'ALFKI', '1996-08-25', 29.46), (2, 'BONAP', '1996-10-03', 61.02),
  (3, 'QUICK', '1997-01-15', 10.14), (4, 'ALFKI', '1997-03-16', 23.94),
  (5, 'BONAP', '1997-05-12', 4.93);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2));
INSERT INTO order_details VALUES
  (1, 28, 45.60, 15, 0), (1, 39, 18.00, 21, 0),
  (2, 11, 21.00, 10, 0.10),
  (3, 51, 53.00, 20, 0), (3, 72, 34.80, 4, 0),
  (4, 6, 25.00, 16, 0.05),
  (5, 59, 55.00, 6, 0);`,
            code: `SELECT EXTRACT(YEAR FROM o.order_date)::int AS year,
       c.country,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY 1, 2
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["year", "country", "revenue"], rows: [["1997", "Germany", "1579.20"], ["1996", "Germany", "1062.00"], ["1997", "France", "330.00"], ["1996", "France", "189.00"]] },
            walkthrough: [
              { lines: [5, 6], md: "Each line picks up its order's year and its customer's country." },
              { lines: [7, 7], md: "1997 Germany = order 3 (1060 + 139.20) + order 4 (25 × 16 × 0.95 = 380) = **1579.20**." },
              { lines: [9, 9], md: "Only four groups exist, so `LIMIT 5` returns four." },
            ],
            outputNote: "The printed query, unchanged, on sample rows typed here.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: from the application to the dashboard",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The application writes OLTP; BI reads OLAP",
            desc: "The application writes to the OLTP database (Northwind). ETL or ELT copies and reshapes the data into the OLAP warehouse with a star schema. BI dashboards query the warehouse.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "app", label: "Application", shape: "pill" },
              { id: "oltp", label: "OLTP database", sub: "Northwind", shape: "db", tone: "definition" },
              { id: "etl", label: "ETL / ELT" },
              { id: "olap", label: "OLAP warehouse", sub: "star schema", shape: "db", tone: "result" },
              { id: "bi", label: "BI dashboards", shape: "pill" },
            ],
            edges: [
              { from: "app", to: "oltp", label: "writes" },
              { from: "oltp", to: "etl" },
              { from: "etl", to: "olap", label: "reshapes" },
              { from: "olap", to: "bi", label: "queries" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges (edge labels from the printed caption).",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: flatten for analysis",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Flatten the normalised order tables into **one wide, analysis-ready table**. This is the first step from OLTP to OLAP." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE sales_flat AS
SELECT o.order_id, o.order_date, c.country, cat.category_name,
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
JOIN products p       ON p.product_id = od.product_id
JOIN categories cat   ON cat.category_id = p.category_id;

SELECT category_name, COUNT(*) AS lines, SUM(revenue) AS revenue
FROM sales_flat
GROUP BY category_name
ORDER BY revenue DESC
LIMIT 3;`,
          caption: "As printed.",
          annotations: [
            { line: 5, note: "Lines 5 to 9: **four joins, paid once** at load time.", tone: "definition" },
            { line: 11, note: "Reports on `sales_flat` need **no joins**.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Five normalised tables become one wide table",
            desc: "orders, customers, order_details, products and categories are joined once into sales_flat, which holds order id, date, country, category, quantity and revenue per order line.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "orders", shape: "db" },
              { id: "c", label: "customers", shape: "db" },
              { id: "od", label: "order_details", shape: "db" },
              { id: "p", label: "products", shape: "db" },
              { id: "cat", label: "categories", shape: "db" },
              { id: "flat", label: "sales_flat", sub: "one row per line", tone: "result" },
            ],
            edges: [
              { from: "o", to: "flat" },
              { from: "c", to: "flat", label: "country" },
              { from: "od", to: "flat", label: "qty, revenue" },
              { from: "p", to: "flat" },
              { from: "cat", to: "flat", label: "category" },
            ],
            caption: "`products` contributes only the link to `categories`.",
          },
        },
        {
          type: "example",
          example: {
            title: "Flatten sample orders and report by category",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS sales_flat, order_details, orders, products, categories, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, country text);
INSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BONAP', 'France'), ('QUICK', 'Germany');
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (6, 'Meat/Poultry'), (8, 'Seafood');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int);
INSERT INTO products VALUES (6, 'Boysenberry Spread', 2), (11, 'Cajun Seasoning', 2), (28, 'Pate chinois', 6), (39, 'Chartreuse verte', 1), (51, 'Tourtiere', 6), (59, 'Mishi Kobe Niku', 6), (72, 'Ikura', 8);
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (1, 'ALFKI', '1996-08-25', 29.46), (2, 'BONAP', '1996-10-03', 61.02),
  (3, 'QUICK', '1997-01-15', 10.14), (4, 'ALFKI', '1997-03-16', 23.94),
  (5, 'BONAP', '1997-05-12', 4.93);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2));
INSERT INTO order_details VALUES
  (1, 28, 45.60, 15, 0), (1, 39, 18.00, 21, 0),
  (2, 11, 21.00, 10, 0.10),
  (3, 51, 53.00, 20, 0), (3, 72, 34.80, 4, 0),
  (4, 6, 25.00, 16, 0.05),
  (5, 59, 55.00, 6, 0);`,
            code: `CREATE TABLE sales_flat AS
SELECT o.order_id, o.order_date, c.country, cat.category_name,
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
JOIN products p       ON p.product_id = od.product_id
JOIN categories cat   ON cat.category_id = p.category_id;

SELECT category_name, COUNT(*) AS lines, SUM(revenue) AS revenue
FROM sales_flat
GROUP BY category_name
ORDER BY revenue DESC
LIMIT 3;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_name", "lines", "revenue"], rows: [["Meat/Poultry", "3", "2074.00"], ["Condiments", "2", "569.00"], ["Beverages", "1", "378.00"]] },
            walkthrough: [
              { lines: [1, 9], md: "Seven order lines become seven wide rows." },
              { lines: [11, 13], md: "Meat/Poultry: 684 + 1060 + 330 = **2074.00** from three lines." },
              { lines: [15, 15], md: "Seafood (139.20) is fourth, so `LIMIT 3` cuts it." },
            ],
            outputNote: "The printed query without `TEMP`. All rows are sample data typed here; product names and categories are illustrative.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is the difference between OLTP and OLAP?", "Why are warehouses often column stores?", "Can PostgreSQL be used for OLAP?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Classify: \"show a customer's last order\" and \"top 10 products by revenue per year\".", md: "The first is **OLTP** (point lookup by key). The second is **OLAP** (scan and aggregate across history)." },
            { title: "Why are OLAP schemas denormalised?", md: "**Fewer joins** and simpler queries for analysts. Redundancy is acceptable because the data is **loaded in batches**, not updated by users." },
            { title: "Why not just run reports on the production database?", md: "Long scans **compete for CPU, I/O and locks** with the application, and the normalised schema makes reports complex. It also keeps **only current state**, not history." },
            { title: "What is the difference between OLTP and OLAP?", md: "OLTP handles **many small transactions on current data** with a normalised schema. OLAP handles **large analytical scans over historical data** with a denormalised dimensional schema." },
            { title: "Why are warehouses often column stores?", md: "Analytical queries read **a few columns over many rows**. A column store reads **only those columns** and compresses them well." },
            { title: "Can PostgreSQL be used for OLAP?", md: "Yes, for **small and medium** warehouses. Use partitioning, BRIN indexes, materialized views and parallel query. Large scale usually moves to a **columnar** warehouse." },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Treating a **read replica** as a warehouse: it has the same normalised schema and **no history**.",
            "Normalising the warehouse to 3NF \"for cleanliness\", which makes **every report a 6-table join**.",
            "**Updating warehouse rows in place** and losing history.",
          ],
        },
      ],
    },
    {
      id: "best-practices",
      heading: "Performance and best practices",
      kicker: "10",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Keep **OLTP indexes narrow and selective**; OLAP benefits from **partitioning, column stores and pre-aggregation**.",
            "Load the warehouse **in batches**; avoid row-by-row inserts.",
            "**Isolate analytical load** from the application database.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "OLTP: many small writes, normalised, current state.",
    "OLAP: big scans and aggregates, denormalised, full history.",
    "ETL moves data from OLTP to OLAP.",
    "Star schemas are the usual OLAP model.",
    "Do not run heavy reports on the production OLTP database.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
