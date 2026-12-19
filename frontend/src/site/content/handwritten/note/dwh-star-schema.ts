import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-star-schema.md (/notes/dwh-star-schema). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-star-schema",
  sourceHash: "f1e71c7c9a7f",
  title: "Star schema: one fact in the centre, one join to each dimension",
  summary: "The default warehouse shape: a fact table whose keys each point to one denormalised dimension; Kimball's four design steps; a complete small star built and queried in PostgreSQL; validating totals and orphan rows after a load; and combining two facts by drilling across.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX6", notes: ["HX6 re-check: bullet 3 and margin match HTD6 text exactly; correct (PostgreSQL has no dedicated star-join operator, plans star queries with ordinary joins, usually hash joins on small dimensions; star-join stated as engine-specific); no other star-join claim in the note; gate 56/56; lead static/PDF/desktop/mobile JSON clean.", "lead: replaced star-join bullet and margin per HTD6 [minor].", "[minor] why / bullet 3 and margin (dwh-star-schema.ts:35, :38) | bullet `Planners in PostgreSQL and in cloud warehouses **optimise this shape** (\"star join\").` presents a named star-join optimisation as a PostgreSQL feature; PostgreSQL plans star queries with ordinary joins (usually hash joins on the small dimensions) and has no dedicated star-join operator; the print's claim is copied without a label | bullet: `Planners handle this shape well: PostgreSQL with ordinary joins (usually hash joins on the small dimensions); some engines add a dedicated **star join** optimisation.` and margin: `Dedicated star-join optimisations are engine-specific; the printed note gives no figures.`", "HTD6 content check: read side by side with content/notes/warehousing/dwh-star-schema.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (1996 Beverages 11705.40; validation 138319.80 / 138319.70 / 0); walkthrough and annotation line refs checked against the code.", "Visual passed: static 0 broken/long lines/crowded; PDF 12 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: draw it and it looks like a star",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "The star schema is the **default shape** of a warehouse. One fact table in the centre, **one join to each dimension** around it." },
        { type: "callout", tone: "definition", title: "Star schema", md: "One **fact table** whose foreign keys each point to one **denormalised dimension** table. Dimensions **do not join to each other**. Every query is \"fact joined to the dimensions it needs, then grouped\"." },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Simple, predictable** queries for analysts and BI tools.",
            "**Few joins**, each on an integer key.",
            "Planners handle this shape well: PostgreSQL with ordinary joins (usually hash joins on the small dimensions); some engines add a dedicated **star join** optimisation.",
          ],
        },
        { type: "margin", tone: "highlight", md: "Dedicated star-join optimisations are engine-specific; the printed note gives no figures." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: Kimball's four steps",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Pick a business process", md: "Sales." },
            { title: "Declare the grain", md: "One row per **order line**." },
            { title: "Choose dimensions", md: "Date, customer, product, employee." },
            { title: "Choose measures", md: "Quantity, revenue, discount amount." },
          ],
        },
        { type: "prose", md: "These four steps are **Kimball's dimensional design process**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the star query",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `SELECT d.year, p.category_name, c.country, SUM(f.revenue) AS revenue
FROM fact_sales f
JOIN dim_date d     ON d.date_key     = f.date_key
JOIN dim_product p  ON p.product_key  = f.product_key
JOIN dim_customer c ON c.customer_key = f.customer_key
WHERE d.year = 1997
GROUP BY d.year, p.category_name, c.country;`,
          caption: "As printed (a template over a star like the one in section 5).",
          annotations: [
            { line: 2, note: "Start from the **fact**.", tone: "result" },
            { line: 3, note: "Lines 3 to 5: **one join per dimension**, each on an integer key.", tone: "definition" },
            { line: 6, note: "Filter on a **dimension attribute**, not on the fact." },
            { line: 7, note: "Group by the \"by\" columns." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: build a complete small star and query it",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text UNIQUE NOT NULL,
  company_name text, city text, country text
);
INSERT INTO dim_customer (customer_id, company_name, city, country)
SELECT customer_id, company_name, city, country FROM customers ORDER BY customer_id;

CREATE TEMP TABLE dim_product (
  product_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   int UNIQUE NOT NULL,
  product_name text, category_name text
);
INSERT INTO dim_product (product_id, product_name, category_name)
SELECT p.product_id, p.product_name, c.category_name
FROM products p LEFT JOIN categories c ON c.category_id = p.category_id
ORDER BY p.product_id;

CREATE TEMP TABLE dim_date AS
SELECT to_char(d, 'YYYYMMDD')::int AS date_key, d::date AS full_date,
       EXTRACT(YEAR FROM d)::int AS year, EXTRACT(QUARTER FROM d)::int AS quarter
FROM generate_series(DATE '1996-01-01', DATE '1998-12-31', INTERVAL '1 day') g(d);

CREATE TEMP TABLE fact_sales AS
SELECT to_char(o.order_date, 'YYYYMMDD')::int AS date_key,
       dc.customer_key, dp.product_key, o.order_id,
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN dim_customer dc  ON dc.customer_id = o.customer_id
JOIN dim_product dp   ON dp.product_id  = od.product_id;

SELECT d.year, p.category_name, SUM(f.revenue) AS revenue
FROM fact_sales f
JOIN dim_date d    ON d.date_key = f.date_key
JOIN dim_product p ON p.product_key = f.product_key
GROUP BY d.year, p.category_name
ORDER BY d.year, revenue DESC
LIMIT 6;`,
          caption: "As printed. On the site's Northwind data the first row was `1996, Beverages, 11705.40` (run while converting this note).",
          annotations: [
            { line: 1, note: "Customer dimension: surrogate key plus natural key `customer_id`." },
            { line: 16, note: "Category name **copied into** the product row (denormalised).", tone: "definition" },
            { line: 22, note: "Date dimension **generated**, not extracted." },
            { line: 31, note: "Lines 31 and 32: swap natural keys for **surrogate keys** while loading the fact.", tone: "result" },
            { line: 36, note: "Lines 36 and 37: the report touches only the dimensions it needs." },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "fact_sales", columns: [{ name: "date_key", type: "int", fk: { table: "dim_date", column: "date_key" } }, { name: "customer_key", type: "int", fk: { table: "dim_customer", column: "customer_key" } }, { name: "product_key", type: "int", fk: { table: "dim_product", column: "product_key" } }, { name: "order_id", type: "int" }, { name: "quantity", type: "int" }, { name: "revenue", type: "numeric(12,2)" }] },
            { name: "dim_date", columns: [{ name: "date_key", type: "int", pk: true }, { name: "full_date", type: "date" }, { name: "year", type: "int" }, { name: "quarter", type: "int" }] },
            { name: "dim_customer", columns: [{ name: "customer_key", type: "int", pk: true }, { name: "customer_id", type: "text", notNull: true }, { name: "company_name", type: "text" }, { name: "city", type: "text" }, { name: "country", type: "text" }] },
            { name: "dim_product", columns: [{ name: "product_key", type: "int", pk: true }, { name: "product_id", type: "int", notNull: true }, { name: "product_name", type: "text" }, { name: "category_name", type: "text" }] },
          ],
          relations: [
            { from: { table: "fact_sales", column: "date_key" }, to: { table: "dim_date", column: "date_key" } },
            { from: { table: "fact_sales", column: "customer_key" }, to: { table: "dim_customer", column: "customer_key" } },
            { from: { table: "fact_sales", column: "product_key" }, to: { table: "dim_product", column: "product_key" } },
          ],
          focus: ["fact_sales"],
          caption: "The star built above. The printed code creates these as plain tables **without declared foreign keys**; the lines show the key each fact column matches. `dim_date` has no primary key in the printed `CREATE TABLE AS` either; `date_key` is unique by construction.",
        },
        {
          type: "example",
          example: {
            title: "The star on three sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, dim_date, dim_product, dim_customer, order_details, orders, products, categories, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, city text, country text);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Berlin', 'Germany'), ('BONAP', 'Bon app''', 'Marseille', 'France');
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int);
INSERT INTO products VALUES (1, 'Chai', 1), (2, 'Chang', 1), (3, 'Aniseed Syrup', 2);
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);
INSERT INTO orders VALUES (1, 'ALFKI', '1996-08-25'), (2, 'BONAP', '1997-02-10'), (3, 'ALFKI', '1997-10-03');
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2));
INSERT INTO order_details VALUES
  (1, 1, 18.00, 10, 0), (1, 3, 10.00, 6, 0),
  (2, 2, 19.00, 20, 0.10), (2, 3, 10.00, 12, 0),
  (3, 1, 18.00, 5, 0);`,
            code: `CREATE TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text UNIQUE NOT NULL,
  company_name text, city text, country text
);
INSERT INTO dim_customer (customer_id, company_name, city, country)
SELECT customer_id, company_name, city, country FROM customers ORDER BY customer_id;

CREATE TABLE dim_product (
  product_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   int UNIQUE NOT NULL,
  product_name text, category_name text
);
INSERT INTO dim_product (product_id, product_name, category_name)
SELECT p.product_id, p.product_name, c.category_name
FROM products p LEFT JOIN categories c ON c.category_id = p.category_id
ORDER BY p.product_id;

CREATE TABLE dim_date AS
SELECT to_char(d, 'YYYYMMDD')::int AS date_key, d::date AS full_date,
       EXTRACT(YEAR FROM d)::int AS year, EXTRACT(QUARTER FROM d)::int AS quarter
FROM generate_series(DATE '1996-01-01', DATE '1998-12-31', INTERVAL '1 day') g(d);

CREATE TABLE fact_sales AS
SELECT to_char(o.order_date, 'YYYYMMDD')::int AS date_key,
       dc.customer_key, dp.product_key, o.order_id,
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN dim_customer dc  ON dc.customer_id = o.customer_id
JOIN dim_product dp   ON dp.product_id  = od.product_id;

SELECT d.year, p.category_name, SUM(f.revenue) AS revenue
FROM fact_sales f
JOIN dim_date d    ON d.date_key = f.date_key
JOIN dim_product p ON p.product_key = f.product_key
GROUP BY d.year, p.category_name
ORDER BY d.year, revenue DESC
LIMIT 6;`,
            run: "pglite",
            output: { kind: "table", columns: ["year", "category_name", "revenue"], rows: [["1996", "Beverages", "180.00"], ["1996", "Condiments", "60.00"], ["1997", "Beverages", "432.00"], ["1997", "Condiments", "120.00"]] },
            walkthrough: [
              { lines: [24, 32], md: "Five order lines become **five fact rows**, each carrying three dimension keys." },
              { lines: [34, 38], md: "1997 Beverages: Chang 19 × 20 × 0.9 = 342, plus Chai 18 × 5 = 90: **432.00**." },
            ],
            outputNote: "The printed statements without `TEMP`. Customers, products and orders are sample rows typed here.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: dimensions touch only the fact",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The star: four dimensions around fact_sales",
            desc: "fact_sales sits in the middle. dim_date, dim_customer, dim_product and dim_employee each connect only to fact_sales, never to each other.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "fact", label: "fact_sales", tone: "result" },
              { id: "date", label: "dim_date", tone: "definition" },
              { id: "cust", label: "dim_customer", tone: "definition" },
              { id: "prod", label: "dim_product", tone: "definition" },
              { id: "emp", label: "dim_employee", tone: "definition" },
            ],
            edges: [
              { from: "fact", to: "date", kind: "relates" },
              { from: "fact", to: "cust", kind: "relates" },
              { from: "fact", to: "prod", kind: "relates" },
              { from: "fact", to: "emp", kind: "relates" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and links. The print draws plain lines (`---`); here each line points from the fact to the dimension its key references. Every dimension connects **only to the fact**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: validate the star after loading",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Validate the star after loading: the **fact total must match the source total**, and **no fact row may miss a dimension**." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_sales AS
SELECT o.order_id, od.product_id, o.customer_id,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o JOIN order_details od ON od.order_id = o.order_id;

SELECT
  (SELECT ROUND(SUM(unit_price * quantity * (1 - discount))::numeric, 2) FROM order_details) AS source_total,
  (SELECT SUM(revenue) FROM fact_sales)                                                   AS fact_total,
  (SELECT COUNT(*) FROM fact_sales f
     LEFT JOIN customers c ON c.customer_id = f.customer_id
    WHERE c.customer_id IS NULL)                                                          AS orphan_rows;`,
          caption: "As printed. On the site's Northwind data it returned `138319.80, 138319.70, 0` (run while converting this note): 10 cents apart, no orphans.",
          annotations: [
            { line: 3, note: "Each line is **rounded to cents** in the fact.", tone: "warning" },
            { line: 7, note: "Source total: sum first, **round once**." },
            { line: 9, note: "Lines 9 to 11: fact rows whose customer has **no match**.", tone: "result" },
          ],
        },
        { type: "callout", tone: "warning", title: "Why the totals differ", md: "Totals can differ by **a few cents** because each line is rounded to two decimals in the fact." },
        {
          type: "example",
          example: {
            title: "Rounding drift and an orphan, on purpose",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, order_details, orders, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY);
INSERT INTO customers VALUES ('ALFKI'), ('BONAP');
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text);
INSERT INTO orders VALUES (1, 'ALFKI'), (2, 'BONAP'), (3, 'ZZZZZ');
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2));
INSERT INTO order_details VALUES
  (1, 1, 2.10, 1, 0.05), (1, 2, 2.10, 1, 0.05),
  (2, 1, 2.10, 1, 0.05), (3, 3, 4.00, 2, 0);`,
            code: `CREATE TABLE fact_sales AS
SELECT o.order_id, od.product_id, o.customer_id,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o JOIN order_details od ON od.order_id = o.order_id;

SELECT
  (SELECT ROUND(SUM(unit_price * quantity * (1 - discount))::numeric, 2) FROM order_details) AS source_total,
  (SELECT SUM(revenue) FROM fact_sales)                                                   AS fact_total,
  (SELECT COUNT(*) FROM fact_sales f
     LEFT JOIN customers c ON c.customer_id = f.customer_id
    WHERE c.customer_id IS NULL)                                                          AS orphan_rows;`,
            run: "pglite",
            output: { kind: "table", columns: ["source_total", "fact_total", "orphan_rows"], rows: [["13.99", "14.00", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "2.10 × 0.95 = 1.995 rounds **up** to 2.00 on each of three lines: 6.00 + 8.00 = **14.00**." },
              { lines: [7, 7], md: "Unrounded: 3 × 1.995 + 8 = 13.985, rounded once: **13.99**." },
              { lines: [9, 11], md: "Order 3's customer `ZZZZZ` is not in `customers`: **1** orphan." },
            ],
            outputNote: "The printed validation without `TEMP`, on sample rows typed here to trigger both checks.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      layout: "wide",
      covers: ["Exercises", "Interview questions", "What is a star schema?", "Star vs snowflake?", "How do you combine two fact tables?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "List Kimball's four design steps.", md: "Choose the **business process**, declare the **grain**, identify the **dimensions**, identify the **facts** (measures)." },
            { title: "Why join the fact to dim_customer with an inner join while loading?", md: "**Only safe when every natural key exists** in the dimension. Otherwise use a left join and map misses to the **Unknown member**, or rows are silently lost." },
            { title: "Why do dimensions not join to each other in a star?", md: "Each dimension is denormalised, so **all attributes are one join from the fact**. That keeps queries simple and fast." },
            { title: "What is a star schema?", md: "A fact table surrounded by **denormalised dimension tables**, each joined by **one key**. It is the standard model for analytics." },
            { title: "Star vs snowflake?", md: "A snowflake **normalises dimensions** into sub-tables (product, then category). Star has **fewer joins** and is simpler; snowflake saves some storage and keeps hierarchies in one place." },
            { title: "How do you combine two fact tables?", md: "**Aggregate each to the same grain** on conformed dimensions, then **join the aggregates** (drill across). Never join raw facts to each other." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Drill across: aggregate first, then join",
            desc: "fact_sales is summed to one row per month. fact_shipments is summed to one row per month. The two monthly aggregates are joined on month.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "fact_sales", shape: "db" },
              { id: "h", label: "fact_shipments", shape: "db" },
              { id: "sa", label: "revenue by month" },
              { id: "ha", label: "freight by month" },
              { id: "j", label: "JOIN on month", tone: "result" },
            ],
            edges: [
              { from: "s", to: "sa", label: "SUM" },
              { from: "h", to: "ha", label: "SUM" },
              { from: "sa", to: "j" },
              { from: "ha", to: "j" },
            ],
            caption: "Month is the shared (conformed) grain. Both runs below use the same sample facts.",
          },
        },
        {
          type: "example",
          example: {
            title: "Drill across: correct totals",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, fact_shipments;
CREATE TABLE fact_sales (month text, order_id int, revenue numeric(12,2));
INSERT INTO fact_sales VALUES ('1997-01', 1, 100), ('1997-01', 1, 50), ('1997-01', 2, 30), ('1997-02', 3, 80);
CREATE TABLE fact_shipments (month text, order_id int, freight numeric(12,2));
INSERT INTO fact_shipments VALUES ('1997-01', 1, 10), ('1997-01', 2, 5), ('1997-02', 3, 7);`,
            code: `WITH s AS (SELECT month, SUM(revenue) AS revenue FROM fact_sales GROUP BY month),
     h AS (SELECT month, SUM(freight) AS freight FROM fact_shipments GROUP BY month)
SELECT s.month, s.revenue, h.freight
FROM s JOIN h ON h.month = s.month
ORDER BY s.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "freight"], rows: [["1997-01", "180.00", "15.00"], ["1997-02", "80.00", "7.00"]] },
            walkthrough: [
              { lines: [1, 2], md: "Each fact is reduced to **one row per month** first." },
              { lines: [4, 4], md: "Then a one-to-one join: January revenue 100 + 50 + 30 = **180**, freight 10 + 5 = **15**." },
            ],
            outputNote: "Written here for the printed answer \"aggregate each to the same grain, then join the aggregates\". Sample facts typed here.",
          },
        },
        {
          type: "example",
          example: {
            title: "Joining raw facts multiplies rows",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, fact_shipments;
CREATE TABLE fact_sales (month text, order_id int, revenue numeric(12,2));
INSERT INTO fact_sales VALUES ('1997-01', 1, 100), ('1997-01', 1, 50), ('1997-01', 2, 30), ('1997-02', 3, 80);
CREATE TABLE fact_shipments (month text, order_id int, freight numeric(12,2));
INSERT INTO fact_shipments VALUES ('1997-01', 1, 10), ('1997-01', 2, 5), ('1997-02', 3, 7);`,
            code: `SELECT s.month, SUM(s.revenue) AS revenue, SUM(h.freight) AS freight
FROM fact_sales s
JOIN fact_shipments h ON h.month = s.month
GROUP BY s.month
ORDER BY s.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "freight"], rows: [["1997-01", "360.00", "45.00"], ["1997-02", "80.00", "7.00"]] },
            walkthrough: [
              { lines: [3, 3], md: "January: 3 sales rows × 2 shipment rows = **6 pairs**. Revenue counts twice (360), freight three times (45)." },
            ],
            outputNote: "The printed mistake \"joining two facts directly\", shown on the same sample facts.",
          },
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
            "**Joining two facts directly**, which multiplies rows. Aggregate each fact to a common grain first (\"drill across\").",
            "Dimension keys that **change on every rebuild**.",
            "**Inner joins during load** that drop rows with unknown members.",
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
            "**Index fact foreign keys** or **partition** the fact by date.",
            "**Filter on dimension attributes**; the planner pushes them into the join.",
            "**Pre-aggregate** popular combinations into summary tables or materialized views.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "One fact, many denormalised dimensions.",
    "Process, grain, dimensions, measures.",
    "Dimensions join only to the fact.",
    "Validate totals against the source after load.",
    "Drill across facts via conformed dimensions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and links." }],
});
