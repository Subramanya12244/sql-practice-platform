import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-dimension-tables.md (/notes/dwh-dimension-tables). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-dimension-tables",
  sourceHash: "07f7f6f95beb",
  title: "Dimension tables: every \"by\" in a report",
  summary: "What a dimension table holds (surrogate key, natural key, readable attributes), the date, conformed, junk and role-playing kinds, a denormalised product dimension and a generated date dimension in PostgreSQL, and the \"Unknown\" member that keeps inner joins from dropping facts.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX6", notes: ["HX6 re-check: anatomy Unknown row now has product_id -1 (was null), matches HTD6 text exactly; agrees with DDL (product_id int NOT NULL), Unknown-member section (key -1) and caption; gate 56/56; lead static/PDF/desktop/mobile JSON clean.", "lead: Unknown row product_id -1 per HTD6 [minor].", "[minor] big-idea / table \"Anatomy of one dimension\" (dwh-dimension-tables.ts:28) | `[-1, null, \"Unknown\", \"Unknown\", \"Unknown\"]` gives the Unknown member a NULL product_id, which the section 4 DDL (`product_id int NOT NULL`) would reject | `[-1, -1, \"Unknown\", \"Unknown\", \"Unknown\"]`", "HTD6 content check: read side by side with content/notes/warehousing/dwh-dimension-tables.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 5 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (no Northwind figures quoted); walkthrough and annotation line refs checked against the code.", "Visual passed: static 0 broken/long lines/crowded; PDF 12 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: facts give numbers, dimensions give the \"by\"",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "\"Revenue **by country** **by category** **by quarter**\": the numbers come from the fact table, and every \"by\" comes from a dimension." },
        { type: "callout", tone: "definition", title: "Dimension table", md: "Holds the **descriptive attributes** used to filter, group and label facts. One row per **member** (one customer, one product, one day), with a **surrogate key** that facts reference, the source **natural key**, and many text attributes." },
        {
          type: "table",
          columns: ["product_key", "product_id", "product_name", "category_name", "supplier_country"],
          rows: [
            [1, 1, "Chai", "Beverages", "UK"],
            [2, 2, "Chang", "Beverages", "UK"],
            [-1, -1, "Unknown", "Unknown", "Unknown"],
          ],
          highlightCols: [0, 1],
          caption: "Anatomy of one dimension (illustrative rows). Column 1 is the **surrogate key** facts point at; column 2 is the **natural key** from the source; the rest is readable text. The last row is the **Unknown member** (section 7).",
        },
        {
          type: "glossary",
          items: [
            { term: "Date dimension", md: "One row per calendar day, **generated**, not extracted.", tag: "kind" },
            { term: "Conformed dimension", md: "Shared by **several facts and marts** with the same keys and meaning.", tag: "kind" },
            { term: "Junk dimension", md: "Groups **low-cardinality flags** into one table.", tag: "kind" },
            { term: "Role-playing dimension", md: "One dimension used in **several roles** (order date, ship date).", tag: "kind" },
          ],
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
          type: "bullets", style: "arrow",
          items: [
            "Good dimensions make queries simple: analysts **group by readable columns** without extra joins.",
            "**Conformed** dimensions let you **compare facts across business processes**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: wide, short and denormalised",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "compare",
          left: { title: "Dimension", tone: "definition", blocks: [{ type: "bullets", style: "check", items: ["**Wide**: many columns.", "**Short**: few rows.", "Text you filter and group by."] }] },
          right: { title: "Fact", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["**Narrow**: keys plus measures.", "**Long**: many rows.", "Numbers you aggregate."] }] },
          verdict: "Dimensions are wide and short **compared with facts**.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Denormalised: category and supplier fold into the product row",
            desc: "In the source, a product row points to a category row and a supplier row. The product dimension copies the category name and the supplier country into each product row, so a query needs no extra join.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "products", sub: "category_id, supplier_id", shape: "db" },
              { id: "c", label: "categories", sub: "category_name", shape: "db" },
              { id: "s", label: "suppliers", sub: "country", shape: "db" },
              { id: "d", label: "dim_product", sub: "name, category, country", tone: "result" },
            ],
            edges: [
              { from: "p", to: "d", label: "one row each" },
              { from: "c", to: "d", label: "copy name" },
              { from: "s", to: "d", label: "copy country" },
            ],
            caption: "A product row **carries its category name and supplier country directly**.",
          },
        },
        { type: "margin", tone: "highlight", md: "Each dimension usually has an **\"Unknown\" row**, so facts never need NULL keys." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a product dimension",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE dim_product (
  product_key   int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id    int NOT NULL,           -- natural key
  product_name  text NOT NULL,
  category_name text,
  supplier_name text,
  supplier_country text,
  discontinued  boolean
);`,
          caption: "As printed (a syntax sketch).",
          annotations: [
            { line: 2, note: "**Surrogate key**: the database numbers rows; facts store this value.", tone: "definition" },
            { line: 3, note: "**Natural key** from the source, kept for lookups and lineage." },
            { line: 5, note: "Category and supplier **copied in** (denormalised), not foreign keys.", tone: "result" },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "dim_product", columns: [{ name: "product_key", type: "int", pk: true }, { name: "product_id", type: "int", notNull: true }, { name: "product_name", type: "text", notNull: true }, { name: "category_name", type: "text" }, { name: "supplier_name", type: "text" }, { name: "supplier_country", type: "text" }, { name: "discontinued", type: "boolean" }] },
          ],
          relations: [],
          caption: "One table, **no outgoing foreign keys**: everything a report needs about a product is in the row.",
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a product dimension and a date dimension",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "A **denormalised** product dimension:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_product (
  product_key      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id       int NOT NULL UNIQUE,
  product_name     text,
  category_name    text,
  supplier_country text
);

INSERT INTO dim_product (product_id, product_name, category_name, supplier_country)
SELECT p.product_id, p.product_name, c.category_name, s.country
FROM products p
LEFT JOIN categories c ON c.category_id = p.category_id
LEFT JOIN suppliers s  ON s.supplier_id = p.supplier_id
ORDER BY p.product_id;

SELECT * FROM dim_product ORDER BY product_key LIMIT 5;`,
          caption: "As printed. It reads the site's Northwind `products`, `categories` and `suppliers`.",
          annotations: [
            { line: 3, note: "`UNIQUE` on the natural key: one dimension row per product." },
            { line: 12, note: "`LEFT JOIN`: a product with no category **still gets a row**.", tone: "result" },
            { line: 14, note: "Insert in id order, so the identity numbers follow `product_id`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The product dimension on five sample products",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_product, products, categories, suppliers;
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');
CREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, country text);
INSERT INTO suppliers VALUES (1, 'Exotic Liquids', 'UK'), (2, 'New Orleans Cajun Delights', 'USA');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, supplier_id int);
INSERT INTO products VALUES (1, 'Chai', 1, 1), (2, 'Chang', 1, 1), (3, 'Aniseed Syrup', 2, 1), (4, 'Cajun Seasoning', 2, 2), (5, 'Mystery Sauce', NULL, 2);`,
            code: `CREATE TABLE dim_product (
  product_key      int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id       int NOT NULL UNIQUE,
  product_name     text,
  category_name    text,
  supplier_country text
);

INSERT INTO dim_product (product_id, product_name, category_name, supplier_country)
SELECT p.product_id, p.product_name, c.category_name, s.country
FROM products p
LEFT JOIN categories c ON c.category_id = p.category_id
LEFT JOIN suppliers s  ON s.supplier_id = p.supplier_id
ORDER BY p.product_id;

SELECT * FROM dim_product ORDER BY product_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_key", "product_id", "product_name", "category_name", "supplier_country"], rows: [["1", "1", "Chai", "Beverages", "UK"], ["2", "2", "Chang", "Beverages", "UK"], ["3", "3", "Aniseed Syrup", "Condiments", "UK"], ["4", "4", "Cajun Seasoning", "Condiments", "USA"], ["5", "5", "Mystery Sauce", null, "USA"]] },
            walkthrough: [
              { lines: [2, 2], md: "The identity column hands out keys **1 to 5** in insert order." },
              { lines: [10, 13], md: "Category name and supplier country land **in the product row**." },
              { lines: [12, 12], md: "Mystery Sauce has no category: the `LEFT JOIN` keeps it with a NULL `category_name`." },
            ],
            outputNote: "The query is the printed one without `TEMP` and `LIMIT 5`. The five products are sample rows typed here (Mystery Sauce is invented to show the NULL category).",
          },
        },
        { type: "prose", md: "A **date dimension** from `generate_series`:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_date AS
SELECT to_char(d, 'YYYYMMDD')::int        AS date_key,
       d::date                             AS full_date,
       EXTRACT(YEAR FROM d)::int           AS year,
       EXTRACT(QUARTER FROM d)::int        AS quarter,
       EXTRACT(MONTH FROM d)::int          AS month,
       to_char(d, 'FMMonth')               AS month_name,
       EXTRACT(ISODOW FROM d) IN (6, 7)    AS is_weekend
FROM generate_series(DATE '1996-01-01', DATE '1998-12-31', INTERVAL '1 day') AS g(d);

SELECT year, COUNT(*) AS days, SUM(is_weekend::int) AS weekend_days
FROM dim_date
GROUP BY year
ORDER BY year;`,
          caption: "As printed. It needs no source table: every day is generated.",
          annotations: [
            { line: 2, note: "Integer key such as `19970115`.", tone: "definition" },
            { line: 7, note: "`FM` drops the padding, so `January` has no trailing spaces." },
            { line: 8, note: "ISO day of week: **6 = Saturday, 7 = Sunday**." },
            { line: 9, note: "One row per day for three years, **including days with no orders**.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Run the date dimension",
            lang: "sql",
            setup: "DROP TABLE IF EXISTS dim_date;",
            code: `CREATE TABLE dim_date AS
SELECT to_char(d, 'YYYYMMDD')::int        AS date_key,
       d::date                             AS full_date,
       EXTRACT(YEAR FROM d)::int           AS year,
       EXTRACT(QUARTER FROM d)::int        AS quarter,
       EXTRACT(MONTH FROM d)::int          AS month,
       to_char(d, 'FMMonth')               AS month_name,
       EXTRACT(ISODOW FROM d) IN (6, 7)    AS is_weekend
FROM generate_series(DATE '1996-01-01', DATE '1998-12-31', INTERVAL '1 day') AS g(d);

SELECT year, COUNT(*) AS days, SUM(is_weekend::int) AS weekend_days
FROM dim_date
GROUP BY year
ORDER BY year;`,
            run: "pglite",
            output: { kind: "table", columns: ["year", "days", "weekend_days"], rows: [["1996", "366", "104"], ["1997", "365", "104"], ["1998", "365", "104"]] },
            walkthrough: [
              { lines: [9, 9], md: "1996 is a leap year, so it has **366** rows." },
              { lines: [11, 14], md: "Each year has **104** weekend days (52 weekends)." },
            ],
            outputNote: "The printed query without `TEMP`; the output is real.",
          },
        },
        {
          type: "example",
          example: {
            title: "Four rows of the date dimension",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_date;
CREATE TABLE dim_date AS
SELECT to_char(d, 'YYYYMMDD')::int        AS date_key,
       d::date                             AS full_date,
       EXTRACT(YEAR FROM d)::int           AS year,
       EXTRACT(QUARTER FROM d)::int        AS quarter,
       EXTRACT(MONTH FROM d)::int          AS month,
       to_char(d, 'FMMonth')               AS month_name,
       EXTRACT(ISODOW FROM d) IN (6, 7)    AS is_weekend
FROM generate_series(DATE '1996-01-01', DATE '1998-12-31', INTERVAL '1 day') AS g(d);`,
            code: `SELECT date_key, full_date, quarter, month_name, is_weekend
FROM dim_date
WHERE full_date BETWEEN DATE '1997-01-03' AND DATE '1997-01-06'
ORDER BY date_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["date_key", "full_date", "quarter", "month_name", "is_weekend"], rows: [["19970103", "1997-01-03", "1", "January", "false"], ["19970104", "1997-01-04", "1", "January", "true"], ["19970105", "1997-01-05", "1", "January", "true"], ["19970106", "1997-01-06", "1", "January", "false"]] },
            walkthrough: [
              { lines: [3, 3], md: "Friday to Monday: the **4th and 5th** are a weekend." },
            ],
            outputNote: "A query added here to show what the rows look like; the setup is the printed `dim_date` without `TEMP`.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: many sources in, one fact out",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sources collapse into dimensions that feed the fact",
            desc: "Products, categories and suppliers all flow into dim_product. generate_series flows into dim_date. Both dimensions flow into fact_sales.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "products", label: "products", shape: "db" },
              { id: "categories", label: "categories", shape: "db" },
              { id: "suppliers", label: "suppliers", shape: "db" },
              { id: "series", label: "generate_series", shape: "pill" },
              { id: "dp", label: "dim_product", tone: "definition" },
              { id: "dd", label: "dim_date", tone: "definition" },
              { id: "fact", label: "fact_sales", tone: "result" },
            ],
            edges: [
              { from: "products", to: "dp" },
              { from: "categories", to: "dp" },
              { from: "suppliers", to: "dp" },
              { from: "series", to: "dd" },
              { from: "dp", to: "fact" },
              { from: "dd", to: "fact" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. Several normalised source tables collapse into one dimension; the date dimension is **generated**.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Role-playing: one dim_date, two roles",
            desc: "A fact row carries an order date key and a ship date key. Both point at the same dim_date table, joined twice under different aliases.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f", label: "fact_orders", sub: "two date keys", tone: "result" },
              { id: "od", label: "dim_date AS od", sub: "role: order date" },
              { id: "sd", label: "dim_date AS sd", sub: "role: ship date" },
            ],
            edges: [
              { from: "f", to: "od", label: "order_date_key" },
              { from: "f", to: "sd", label: "ship_date_key" },
            ],
            caption: "**One physical table**, joined twice with different aliases (or exposed as two views).",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: the \"Unknown\" member",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Add an \"Unknown\" member and use it for the order with a NULL `employee_id`:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_employee AS
SELECT employee_id AS employee_key, first_name || ' ' || last_name AS employee_name, title
FROM employees
UNION ALL
SELECT -1, 'Unknown', 'Unknown';

SELECT d.employee_name, COUNT(*) AS orders
FROM orders o
JOIN dim_employee d ON d.employee_key = COALESCE(o.employee_id, -1)
GROUP BY d.employee_name
ORDER BY orders DESC
LIMIT 5;`,
          caption: "As printed. It reads the site's Northwind `employees` and `orders`.",
          annotations: [
            { line: 5, note: "The **Unknown member** with key `-1`.", tone: "definition" },
            { line: 9, note: "A NULL employee becomes `-1`, so the **inner join keeps the order**.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A NULL key finds the Unknown row",
            desc: "An order with employee_id 1 joins to Nancy Davolio. An order with a NULL employee_id is turned into -1 by COALESCE and joins to the Unknown row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o1", label: "order: employee 1" },
              { id: "o4", label: "order: employee NULL", tone: "warning" },
              { id: "co", label: "COALESCE(id, -1)", shape: "diamond" },
              { id: "n", label: "key 1: Nancy Davolio" },
              { id: "u", label: "key -1: Unknown", tone: "result" },
            ],
            edges: [
              { from: "o1", to: "co" },
              { from: "o4", to: "co" },
              { from: "co", to: "n", label: "1" },
              { from: "co", to: "u", label: "-1" },
            ],
            caption: "Without the `-1` row, the NULL order would **vanish from an inner join**.",
          },
        },
        {
          type: "example",
          example: {
            title: "Unknown member on six sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_employee, orders, employees;
CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text);
INSERT INTO employees VALUES
  (1, 'Nancy', 'Davolio', 'Sales Representative'),
  (2, 'Andrew', 'Fuller', 'Vice President, Sales'),
  (3, 'Janet', 'Leverling', 'Sales Representative');
CREATE TABLE orders (order_id int PRIMARY KEY, employee_id int);
INSERT INTO orders VALUES (1, 1), (2, 1), (3, 3), (4, NULL), (5, 2), (6, 1);`,
            code: `CREATE TABLE dim_employee AS
SELECT employee_id AS employee_key, first_name || ' ' || last_name AS employee_name, title
FROM employees
UNION ALL
SELECT -1, 'Unknown', 'Unknown';

SELECT d.employee_name, COUNT(*) AS orders
FROM orders o
JOIN dim_employee d ON d.employee_key = COALESCE(o.employee_id, -1)
GROUP BY d.employee_name
ORDER BY orders DESC, d.employee_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_name", "orders"], rows: [["Nancy Davolio", "3"], ["Andrew Fuller", "1"], ["Janet Leverling", "1"], ["Unknown", "1"]] },
            walkthrough: [
              { lines: [4, 5], md: "Three employees plus the **Unknown** row." },
              { lines: [9, 9], md: "Order 4 has no employee: it joins to key `-1`." },
              { lines: [11, 11], md: "Ties are broken by name so the order is stable. **3 + 1 + 1 + 1 = 6** orders: none lost." },
            ],
            outputNote: "The printed query without `TEMP` and `LIMIT 5`, plus a name tie-breaker. The employees and orders are sample rows typed here.",
          },
        },
        {
          type: "example",
          example: {
            title: "What a plain inner join would lose",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS orders, employees;
CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text);
INSERT INTO employees VALUES
  (1, 'Nancy', 'Davolio', 'Sales Representative'),
  (2, 'Andrew', 'Fuller', 'Vice President, Sales'),
  (3, 'Janet', 'Leverling', 'Sales Representative');
CREATE TABLE orders (order_id int PRIMARY KEY, employee_id int);
INSERT INTO orders VALUES (1, 1), (2, 1), (3, 3), (4, NULL), (5, 2), (6, 1);`,
            code: `SELECT (SELECT COUNT(*) FROM orders) AS all_orders,
       (SELECT COUNT(*) FROM orders o JOIN employees e ON e.employee_id = o.employee_id) AS inner_join_rows;`,
            run: "pglite",
            output: { kind: "table", columns: ["all_orders", "inner_join_rows"], rows: [["6", "5"]] },
            walkthrough: [
              { lines: [2, 2], md: "`NULL = 1` is never true, so order 4 **drops out**: 5 of 6." },
            ],
            outputNote: "A check added here on the same sample rows; the printed note states the point (\"the inner join keeps every order because no key is NULL\").",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is a conformed dimension?", "What is a role-playing dimension?", "What is a junk dimension?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why generate the date dimension instead of extracting dates from orders?", md: "Days with **no orders must still exist** (for zero-filled reports), and calendar attributes like quarter or weekend are **computed once**." },
            { title: "Order date and ship date both point at dim_date. What is this called?", md: "A **role-playing dimension**. Join it twice with different aliases or views." },
            { title: "Why keep the natural key in the dimension?", md: "To **look up surrogate keys** while loading facts and to **trace rows back** to the source." },
            { title: "What is a conformed dimension?", md: "A dimension with the **same keys, attributes and meaning** used by several fact tables, so results across marts can be compared and combined." },
            { title: "What is a role-playing dimension?", md: "One physical dimension used in **several roles**, e.g. `dim_date` as order date, required date and ship date." },
            { title: "What is a junk dimension?", md: "A dimension that combines several **low-cardinality flags** (is_gift, payment_type) into one table, so the fact holds **one key instead of many flags**." },
          ],
        },
        {
          type: "table",
          columns: ["junk_key", "is_gift", "payment_type"],
          rows: [[1, false, "card"], [2, false, "cash"], [3, true, "card"], [4, true, "cash"]],
          caption: "A junk dimension sketch (illustrative): every combination of the two flags once. The fact stores `junk_key` instead of both flags.",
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
            "**Normalising** dimensions into many small tables without a reason (see [snowflake schema](/notes/dwh-snowflake-schema)).",
            "**No \"Unknown\" row**, so facts get NULL keys and inner joins drop them.",
            "Using **codes without labels**: analysts need readable text.",
            "**Rebuilding** dimensions with new surrogate keys on every load, which **breaks fact links**.",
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
            "Dimensions are small; **index the natural key** for lookups during fact loads.",
            "Use `int` date keys like `19970115` for **readability and easy partitioning**.",
            "Keep attribute names **business-friendly**.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Dimensions: descriptive attributes, one row per member.",
    "Surrogate key for facts, natural key for lineage.",
    "Generate the date dimension with generate_series.",
    "Add an \"Unknown\" member instead of NULL keys.",
    "Conformed dimensions are shared across marts.",
    "Role-playing: one dimension, many roles.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the first architecture diagram in section 6 with the same nodes and edges." }],
});
