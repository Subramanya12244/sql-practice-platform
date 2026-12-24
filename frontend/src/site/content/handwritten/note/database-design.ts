import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data for the examples: a small slice of Northwind with its real column names (frontend/public/data/northwind.sql). */
const NW = `CREATE TABLE categories (category_id integer PRIMARY KEY, category_name text NOT NULL);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL,
  category_id integer REFERENCES categories, unit_price numeric(10,2));
CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL);
CREATE TABLE employees (employee_id integer PRIMARY KEY, first_name text NOT NULL,
  reports_to integer REFERENCES employees);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers,
  employee_id integer REFERENCES employees, order_date date, shipped_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, discount numeric(4,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, product_id));
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');
INSERT INTO products VALUES (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10),
  (4, 'Chef Anton''s Cajun Seasoning', 2, 22);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('ANATR', 'Ana Trujillo Emparedados'),
  ('FISSA', 'FISSA Fabrica Inter. Salchichas');
INSERT INTO employees VALUES (2, 'Andrew', NULL), (1, 'Nancy', 2), (3, 'Janet', 2), (5, 'Steven', 2), (6, 'Michael', 5);
INSERT INTO orders VALUES (10248, 'ALFKI', 5, '1996-07-04', '1996-07-16'), (10249, 'ALFKI', 6, '1996-07-05', '1996-07-10'),
  (10250, 'ANATR', 1, '1996-10-08', '1996-10-12'), (10251, 'ANATR', 3, '1997-01-15', NULL);
INSERT INTO order_details VALUES (10248, 1, 18, 10, 0), (10248, 2, 19, 5, 0), (10249, 1, 18, 9, 0),
  (10250, 3, 10, 20, 0.1), (10250, 1, 18, 4, 0.05), (10251, 2, 19, 6, 0);`;

const SYNTAX = `CREATE TABLE customer (
  customer_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email        text NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "order" (
  order_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  bigint NOT NULL REFERENCES customer,
  status       text NOT NULL CHECK (status IN ('new','paid','shipped','cancelled')),
  ordered_at   timestamptz NOT NULL
);
CREATE INDEX ON "order" (customer_id, ordered_at DESC);`;

/** Handwritten counterpart of content/notes/advanced-sql/database-design.md (/notes/database-design). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:database-design",
  sourceHash: "69329412981d",
  title: "Database design: from requirements to tables",
  summary: "Turning requirements into entities, cardinalities, keys, types, constraints and indexes: 1:N and M:N relationships, a junction table, a self-referencing hierarchy walked with a recursive CTE, a small star schema for analytics, PostgreSQL type choices and the mistakes that cause wrong totals.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter corrections checked: Northwind DDL has `orders.ship_via REFERENCES shippers(shipper_id)` (no customers-shippers link), and the redrawn ER (section 10) matches every FK in frontend/public/data/northwind.sql, including products.supplier_id and employees.reports_to; the 'inside a transaction' wording is labelled (no BEGIN in the printed code). Caption claim re-run: after loading the whole northwind.sql in PGlite 0.5.10, every `n_live_tup` in pg_stat_user_tables reads 0, so leaving that block unrun is right. Float-leak walkthrough arithmetic (18 x 4 x 0.95 = 68.4, 10 x 20 x 0.9 = 180) correct. Checks: side-by-side read of content/notes/advanced-sql/database-design.md; 8 of 9 printed fenced blocks verbatim, block 9 (ASCII sketch) declared in omittedCode and redrawn; every covers heading taught; sample hierarchy uses the real reports_to values (Nancy 1 -> 2, Michael 6 -> 5); gate handwrittenNotes -t note:database-design passed; walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: FK arrows point from the referencing table to the referenced one (caption says so); the hierarchy flow matches the recursive CTE output; ER types match the DDL. Static: 0 broken/long/crowded. PDF (re-run): 19 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so the 8-table ER layout at 390 px is unverified at pixel level.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the schema outlives the app",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Database design", md: "Turning **requirements** into tables, columns, types, keys, constraints and indexes. Good design makes queries simple and bad data impossible; bad design forces workarounds in every query." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three models, one design",
            desc: "Design moves from a conceptual model (entities and relationships, usually an ER diagram) to a logical model (normalised tables) to a physical model (types, indexes, partitioning).",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "req", label: "requirements", shape: "doc" },
              { id: "con", label: "conceptual", sub: "entities + ER diagram", tone: "definition" },
              { id: "log", label: "logical", sub: "normalised tables", tone: "definition" },
              { id: "phy", label: "physical", sub: "types, indexes, parts", tone: "result" },
            ],
            edges: [
              { from: "req", to: "con" },
              { from: "con", to: "log" },
              { from: "log", to: "phy" },
            ],
            caption: "\"parts\" = partitioning.",
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "System-design and data-engineering interviews ask you to **design a schema live**.",
            "**Cardinality mistakes** cause duplicate rows in joins and wrong totals.",
            "Type and constraint choices decide **data quality for years**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: seven decisions in order",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Entities", md: "The **nouns** in the requirements: customer, order, product, employee." },
            { title: "Relationships and cardinality", md: "1:1, **1:N (FK on the N side)**, **M:N (junction table)**.", tone: "definition" },
            { title: "Keys", md: "Surrogate PK, natural key as `UNIQUE`." },
            { title: "Attributes and types", md: "`numeric` for money, `date`/`timestamptz` for time, `text` with `CHECK` for codes." },
            { title: "Constraints", md: "NOT NULL, CHECK, FK actions." },
            { title: "Indexes", md: "For the **actual query patterns**." },
            { title: "Workload", md: "OLTP (normalised) vs OLAP (star schema).", tone: "advanced" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the foreign key goes",
            desc: "In a 1:N relationship the foreign key sits on the N side: each order points to one customer. In an M:N relationship neither side can hold the key, so a junction table holds a foreign key to each side: order_details points to orders and to products.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cust", label: "customers", sub: "the 1 side", shape: "db" },
              { id: "ord", label: "orders", sub: "FK customer_id", tone: "definition", shape: "db" },
              { id: "od", label: "order_details", sub: "junction table", tone: "result", shape: "db" },
              { id: "prod", label: "products", shape: "db" },
            ],
            edges: [
              { from: "ord", to: "cust", label: "N : 1" },
              { from: "od", to: "ord", label: "FK order_id" },
              { from: "od", to: "prod", label: "FK product_id" },
            ],
            caption: "Arrows point from the table holding the FK to the table it references.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a customer and its orders",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: SYNTAX,
          caption: "As printed. `order` is a reserved word, so the table name must be quoted everywhere.",
          annotations: [
            { line: 2, note: "**Surrogate key**: IDENTITY, the standard replacement for `SERIAL`." },
            { line: 3, note: "**Natural key** kept as `UNIQUE`.", tone: "definition" },
            { line: 4, note: "`timestamptz` for events." },
            { line: 6, note: "Quoted because `order` is reserved.", tone: "warning" },
            { line: 8, note: "FK on the N side; `REFERENCES customer` uses its PK." },
            { line: 9, note: "Status codes as `text` + `CHECK`." },
            { line: 12, note: "Index for the main query: a customer's orders, newest first.", tone: "result" },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "customer", columns: [{ name: "customer_id", type: "bigint", pk: true }, { name: "email", type: "text", notNull: true }, { name: "created_at", type: "timestamptz", notNull: true }] },
            { name: "order", columns: [{ name: "order_id", type: "bigint", pk: true }, { name: "customer_id", type: "bigint", fk: { table: "customer", column: "customer_id" }, notNull: true }, { name: "status", type: "text", notNull: true }, { name: "ordered_at", type: "timestamptz", notNull: true }] },
          ],
          relations: [{ from: { table: "order", column: "customer_id" }, to: { table: "customer", column: "customer_id" }, label: "N : 1" }],
          caption: "The two tables the syntax block creates.",
        },
        {
          type: "example",
          example: {
            title: "IDENTITY, CHECK and FK at work",
            lang: "sql",
            setup: `${SYNTAX}
CREATE TABLE attempts (attempt text, outcome text);`,
            code: `INSERT INTO customer (email) VALUES ('ana@example.com');
INSERT INTO "order" (customer_id, status, ordered_at)
VALUES (1, 'paid', '2024-03-01 10:00+00');
DO $$
BEGIN
  INSERT INTO "order" (customer_id, status, ordered_at) VALUES (1, 'lost', now());
EXCEPTION WHEN check_violation THEN
  INSERT INTO attempts VALUES ('status ''lost''', 'rejected by CHECK');
END $$;
DO $$
BEGIN
  INSERT INTO "order" (customer_id, status, ordered_at) VALUES (99, 'new', now());
EXCEPTION WHEN foreign_key_violation THEN
  INSERT INTO attempts VALUES ('customer_id 99', 'rejected by FK');
END $$;
INSERT INTO attempts SELECT 'order_id generated', order_id::text FROM "order";
SELECT * FROM attempts;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["attempt", "outcome"],
              rows: [["status 'lost'", "rejected by CHECK"], ["customer_id 99", "rejected by FK"], ["order_id generated", "1"]],
            },
            walkthrough: [
              { lines: [1, 3], md: "No ids supplied: IDENTITY generates them." },
              { lines: [4, 9], md: "A status outside the list fails the `CHECK`; the error is caught and logged." },
              { lines: [10, 15], md: "A customer that does not exist fails the foreign key." },
              { lines: [16, 17], md: "Only the valid order was stored, with generated id 1." },
            ],
          },
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: inspect what exists",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `SELECT relname AS table_name, n_live_tup AS approx_rows
FROM pg_stat_user_tables
ORDER BY relname;`,
          caption: "Northwind's tables and approximate row counts, as printed. Not run here for output: `n_live_tup` comes from the statistics collector, so it is an estimate. In a PGlite run straight after loading sample data, every count read 0.",
          annotations: [{ line: 1, note: "`n_live_tup`: an **estimate**, not `COUNT(*)`.", tone: "warning" }],
        },
        {
          type: "example",
          example: {
            title: "Column types chosen for orders",
            lang: "sql",
            setup: `CREATE TABLE orders (
  order_id     SERIAL PRIMARY KEY,
  customer_id  VARCHAR(10),
  employee_id  INTEGER,
  order_date   DATE,
  shipped_date DATE,
  freight      NUMERIC(10, 2) DEFAULT 0
);`,
            code: `SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'orders'
ORDER BY ordinal_position;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["column_name", "data_type", "is_nullable", "column_default"],
              rows: [
                ["order_id", "integer", "NO", "nextval('orders_order_id_seq'::regclass)"],
                ["customer_id", "character varying", "YES", null],
                ["employee_id", "integer", "YES", null],
                ["order_date", "date", "YES", null],
                ["shipped_date", "date", "YES", null],
                ["freight", "numeric", "YES", "0"],
              ],
            },
            walkthrough: [
              { lines: [2, 2], md: "`information_schema` is the standard catalog view; it works across databases." },
              { lines: [4, 4], md: "Columns in the order they were declared." },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "The sample `orders` uses a subset of Northwind's real columns. `SERIAL` shows up as a `nextval(...)` default: the legacy form that IDENTITY replaces." },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: check the real cardinality",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Is customers to orders 1:N, and who has none?",
            lang: "sql",
            setup: NW,
            code: `SELECT MIN(n) AS min_orders, MAX(n) AS max_orders,
       COUNT(*) FILTER (WHERE n = 0) AS customers_with_none
FROM (
  SELECT c.customer_id, COUNT(o.order_id) AS n
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id
  GROUP BY c.customer_id
) t;`,
            run: "pglite",
            output: { kind: "table", columns: ["min_orders", "max_orders", "customers_with_none"], rows: [["0", "2", "1"]] },
            walkthrough: [
              { lines: [4, 6], md: "Orders per customer. `LEFT JOIN` keeps customers without orders; `COUNT(o.order_id)` counts them as 0." },
              { lines: [1, 2], md: "Max above 1 confirms the N side; min 0 shows the relationship is optional for customers." },
            ],
          },
        },
        {
          type: "er",
          tables: [
            { name: "orders", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "order_date", type: "date" }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }, { name: "quantity", type: "integer", notNull: true }] },
            { name: "products", columns: [{ name: "product_id", type: "integer", pk: true }, { name: "product_name", type: "text", notNull: true }] },
          ],
          relations: [
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" }, label: "N : 1" },
          ],
          focus: ["order_details"],
          caption: "M:N between orders and products, resolved by the junction table `order_details` with a composite primary key.",
        },
        {
          type: "example",
          example: {
            title: "M:N: products meet orders in order_details",
            lang: "sql",
            setup: NW,
            code: `SELECT p.product_name, COUNT(DISTINCT od.order_id) AS orders
FROM products p
LEFT JOIN order_details od ON od.product_id = p.product_id
GROUP BY p.product_name
ORDER BY orders, p.product_name
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "orders"], rows: [["Chef Anton's Cajun Seasoning", "0"], ["Aniseed Syrup", "1"], ["Chang", "2"], ["Chai", "3"]] },
            walkthrough: [
              { lines: [3, 3], md: "Go through the junction table; `LEFT JOIN` keeps never-ordered products." },
              { lines: [5, 6], md: "Least-ordered first: candidates for review." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-status",
      heading: "Advanced: prototype a status column",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Order status derived from dates, with a CHECK",
            lang: "sql",
            setup: NW,
            code: `ALTER TABLE orders ADD COLUMN status text;
UPDATE orders SET status = CASE WHEN shipped_date IS NULL THEN 'pending' ELSE 'shipped' END;
ALTER TABLE orders ALTER COLUMN status SET NOT NULL,
  ADD CONSTRAINT chk_order_status CHECK (status IN ('pending', 'shipped', 'cancelled'));
SELECT status, COUNT(*) FROM orders GROUP BY status ORDER BY status;`,
            run: "pglite",
            output: { kind: "table", columns: ["status", "count"], rows: [["pending", "1"], ["shipped", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Backfill from existing facts: no ship date means pending." },
              { lines: [3, 4], md: "One `ALTER` with two actions: `NOT NULL` plus an allowed-values `CHECK`. `cancelled` is allowed for the future." },
              { lines: [5, 5], md: "Check the result." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Wrap it in a transaction", md: "The source calls this a prototype \"inside a transaction\", but the printed code has no `BEGIN`. On a shared database, run `BEGIN;` first and `ROLLBACK;` after looking at the result, so the experiment leaves no trace. (DDL is transactional in PostgreSQL.)" },
      ],
    },
    {
      id: "advanced-star",
      heading: "Advanced: a small star schema",
      kicker: "7",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "dim_date + fact_sales, revenue by quarter",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables
${NW}`,
            code: `CREATE TEMP TABLE dim_date AS
SELECT d::date AS date_key, EXTRACT(YEAR FROM d)::int AS year,
       EXTRACT(QUARTER FROM d)::int AS quarter, EXTRACT(MONTH FROM d)::int AS month
FROM generate_series((SELECT MIN(order_date) FROM orders),
                     (SELECT MAX(order_date) FROM orders), INTERVAL '1 day') AS d;

CREATE TEMP TABLE fact_sales AS
SELECT o.order_date AS date_key, o.customer_id, od.product_id, p.category_id,
       od.quantity, od.unit_price * od.quantity * (1 - od.discount) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id;

SELECT d.year, d.quarter, ROUND(SUM(f.revenue)::numeric, 2) AS revenue
FROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key
GROUP BY d.year, d.quarter
ORDER BY d.year, d.quarter;`,
            run: "pglite",
            output: { kind: "table", columns: ["year", "quarter", "revenue"], rows: [["1996", "3", "437.00"], ["1996", "4", "248.40"], ["1997", "1", "114.00"]] },
            walkthrough: [
              { lines: [1, 5], md: "**Date dimension**: one row per calendar day between the first and last order, with year, quarter and month." },
              { lines: [7, 12], md: "**Fact table** at a clear grain: one row per order line, with keys to the dimensions and the revenue measure." },
              { lines: [14, 17], md: "Analytics query: join fact to dimension and group by its attributes." },
            ],
          },
        },
        {
          type: "er",
          tables: [
            { name: "fact_sales", columns: [{ name: "date_key", type: "date", fk: { table: "dim_date", column: "date_key" } }, { name: "customer_id", type: "varchar" }, { name: "product_id", type: "integer" }, { name: "category_id", type: "integer" }, { name: "quantity", type: "integer" }, { name: "revenue", type: "numeric" }], note: "grain: one row per order line" },
            { name: "dim_date", columns: [{ name: "date_key", type: "date", pk: true }, { name: "year", type: "integer" }, { name: "quarter", type: "integer" }, { name: "month", type: "integer" }] },
          ],
          relations: [{ from: { table: "fact_sales", column: "date_key" }, to: { table: "dim_date", column: "date_key" }, label: "N : 1" }],
          focus: ["fact_sales"],
          caption: "The two tables the example builds, with the types PostgreSQL gave them. `date_key` is a logical key here: `CREATE TABLE AS` declares no PK or FK. `revenue` is `numeric` because `unit_price` and `discount` are `numeric`.",
        },
      ],
    },
    {
      id: "advanced-hierarchy",
      heading: "Advanced: a hierarchy through self-reference",
      kicker: "8",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Walk employees to their manager chain",
            lang: "sql",
            setup: NW,
            code: `WITH RECURSIVE chain AS (
  SELECT employee_id, first_name, reports_to, 0 AS depth
  FROM employees WHERE reports_to IS NULL
  UNION ALL
  SELECT e.employee_id, e.first_name, e.reports_to, c.depth + 1
  FROM employees e JOIN chain c ON e.reports_to = c.employee_id
)
SELECT * FROM chain ORDER BY depth, employee_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["employee_id", "first_name", "reports_to", "depth"],
              rows: [["2", "Andrew", null, "0"], ["1", "Nancy", "2", "1"], ["3", "Janet", "2", "1"], ["5", "Steven", "2", "1"], ["6", "Michael", "5", "2"]],
            },
            walkthrough: [
              { lines: [2, 3], md: "Anchor: the top of the tree, who reports to nobody." },
              { lines: [5, 6], md: "Recursive step: everyone whose manager is already in `chain`, one level deeper." },
              { lines: [8, 8], md: "Level by level." },
            ],
          },
        },
        {
          type: "flow",
          direction: "down",
          nodes: [
            { id: "a", label: "Andrew (2)", sub: "depth 0", tone: "definition" },
            { id: "n", label: "Nancy (1)", sub: "depth 1" },
            { id: "j", label: "Janet (3)", sub: "depth 1" },
            { id: "s", label: "Steven (5)", sub: "depth 1" },
            { id: "m", label: "Michael (6)", sub: "depth 2", tone: "result" },
          ],
          edges: [
            { from: "a", to: "n", label: "manages" },
            { from: "a", to: "j", label: "manages" },
            { from: "a", to: "s", label: "manages" },
            { from: "s", to: "m", label: "manages" },
          ],
          caption: "The tree from the output above. Each row stores only `reports_to`, the arrow pointing up; the recursive CTE walks it downwards.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "9",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "**E-commerce**: customers, addresses (1:N), orders, order lines, products, categories, payments.",
            "**SaaS multi-tenancy**: `tenant_id` on every table, in every PK/index, optionally with row-level security.",
            "**Audit/history**: append-only tables or `valid_from`/`valid_to` periods.",
            "**Analytics**: star schema with fact tables at a clear grain (one row per order line).",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "Types: `numeric` for money (not `float`/`real`; Northwind follows this with `unit_price numeric(10,2)` and `discount numeric(4,2)`), `timestamptz` for events, `text` instead of arbitrary `varchar(n)` limits (same performance in PostgreSQL), `uuid` for distributed keys, `jsonb` for flexible attributes, enums or lookup tables for statuses.",
            "`GENERATED ALWAYS AS IDENTITY` is the standard replacement for `SERIAL`.",
            "Avoid reserved words as names (`order`, `user`) or you must quote them forever.",
            "Schemas (`CREATE SCHEMA`) namespace tables; declarative partitioning splits very large tables by range/list/hash.",
            "Row-level security (`CREATE POLICY`) enforces per-tenant access in the database.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Northwind at a glance",
      kicker: "10",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "er",
          columns: "keys",
          tables: [
            { name: "categories", columns: [{ name: "category_id", type: "serial", pk: true }] },
            { name: "suppliers", columns: [{ name: "supplier_id", type: "serial", pk: true }] },
            { name: "products", columns: [{ name: "product_id", type: "serial", pk: true }, { name: "supplier_id", type: "integer", fk: { table: "suppliers", column: "supplier_id" } }, { name: "category_id", type: "integer", fk: { table: "categories", column: "category_id" } }] },
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }] },
            { name: "employees", columns: [{ name: "employee_id", type: "serial", pk: true }, { name: "reports_to", type: "integer", fk: { table: "employees", column: "employee_id" } }] },
            { name: "shippers", columns: [{ name: "shipper_id", type: "serial", pk: true }] },
            { name: "orders", columns: [{ name: "order_id", type: "serial", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "employee_id", type: "integer", fk: { table: "employees", column: "employee_id" } }, { name: "ship_via", type: "integer", fk: { table: "shippers", column: "shipper_id" } }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }], note: "junction, PK = order_id + product_id" },
          ],
          relations: [
            { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" }, label: "N : 1" },
            { from: { table: "products", column: "supplier_id" }, to: { table: "suppliers", column: "supplier_id" }, label: "N : 1" },
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "N : 1" },
            { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" }, label: "N : 1" },
            { from: { table: "orders", column: "ship_via" }, to: { table: "shippers", column: "shipper_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" }, label: "N : 1" },
            { from: { table: "employees", column: "reports_to" }, to: { table: "employees", column: "employee_id" }, label: "self 1 : N" },
          ],
          focus: ["order_details", "orders", "products"],
          caption: "The printed ASCII diagram, redrawn from Northwind's real DDL. Shippers relate to **orders** (`ship_via`), not to customers as the printed sketch's layout suggests.",
        },
        {
          type: "comparison",
          title: "Questions to ask while designing",
          rowHeader: "Question to ask",
          columns: [{ title: "Example decision" }],
          rows: [
            { label: "What is the grain?", cells: ["one row per order line"] },
            { label: "Who references whom?", cells: ["FK on the \"many\" side"] },
            { label: "What must never be NULL?", cells: ["order.customer_id, order_date"] },
            { label: "What will be queried most?", cells: ["orders by customer and date: composite index"] },
            { label: "What changes over time?", cells: ["price: copy into order line at sale time"] },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "11",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**Money in `float`**: rounding errors.",
            "Missing junction table, **storing lists in a column**.",
            "**Ambiguous grain** in fact tables, causing double counting.",
            "Timestamps **without time zone** for global events.",
            "Generic **EAV** (`entity, attribute, value`) tables that make every query a pivot.",
            "Designing without the main queries in mind, then **indexing blindly**.",
          ],
        },
        {
          type: "example",
          example: {
            title: "A real discount leaks float error into money",
            lang: "sql",
            setup: NW,
            code: `SELECT product_id, unit_price * quantity * (1 - CAST(discount AS real)) AS revenue
FROM order_details
WHERE order_id = 10250
ORDER BY product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "revenue"], rows: [["1", "68.39999994635582"], ["3", "179.99999970197678"]] },
            walkthrough: [
              { lines: [1, 1], md: "The discount is cast to `real` here (Northwind stores it as `numeric(4,2)`), so the whole product becomes `double precision`: 18 × 4 × 0.95 should be 68.4 and 10 × 20 × 0.9 should be 180." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "The star-schema query above casts to `numeric` before rounding; with a `numeric` discount that cast changes nothing. Storing the discount as `numeric`, as Northwind does, avoids the float error at the source." },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "12",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Design indexes from the **top queries**, not from columns.",
            "**Narrow keys** (`bigint`) keep indexes and FKs compact; random UUIDv4 keys fragment B-trees more than sequential keys.",
            "**Partition** only very large tables with a natural range key (time).",
            "Read-heavy reporting: **materialized views** or a separate star schema.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "13",
      covers: [
        "Interview questions",
        "How would you model a many-to-many relationship?",
        "How do you store an employee hierarchy?",
        "OLTP vs OLAP schema?",
        "Which type for money and why?",
        "How do you keep historical prices?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How would you model a many-to-many relationship?", md: "With a **junction table** holding FKs to both sides and a composite primary key (or a surrogate key plus `UNIQUE` on the pair), like `order_details(order_id, product_id)`." },
            { title: "How do you store an employee hierarchy?", md: "A **self-referencing FK** (`reports_to -> employee_id`) and recursive CTEs to traverse it. Alternatives for heavy read workloads: materialized path, `ltree`, or closure tables." },
            { title: "Which type for money and why?", md: "`numeric(p, s)`: **exact** decimal arithmetic. Floating types cannot represent most decimal fractions exactly." },
            { title: "How do you keep historical prices?", md: "**Copy the price into the order line** at sale time, or keep a price history table with validity periods." },
          ],
        },
        {
          type: "comparison",
          title: "OLTP vs OLAP schema?",
          columns: [{ title: "OLTP" }, { title: "OLAP" }],
          rows: [
            { label: "Shape", cells: ["normalised", "denormalised star or snowflake (facts + dimensions)"] },
            { label: "Built for", cells: ["many small consistent writes", "large scans and aggregations"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Requirements -> entities -> cardinality -> keys -> types -> constraints -> indexes.",
    "1:N = FK on N side; M:N = junction table.",
    "Surrogate PK + UNIQUE natural key.",
    "`numeric` for money, `timestamptz` for events, IDENTITY for keys.",
    "Define the grain of fact tables.",
    "OLTP normalised, OLAP star schema.",
    "Index for real queries.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 8, reason: "ASCII relationship sketch; redrawn natively as the Northwind ER diagram in section 10 from the real DDL (with shippers attached to orders)." }],
});
