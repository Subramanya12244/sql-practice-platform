import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/intro-to-sql.md (/notes/intro-to-sql). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:intro-to-sql",
  sourceHash: "ea00b3643a17",
  title: "Introduction to SQL: tables, keys and evaluation order",
  summary: "What a relational database and SQL are, the four SQL sub-languages, the Northwind tables this site uses, and the logical evaluation order of a SELECT that explains most beginner errors.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 164-line source. Converter's correction verified: PGlite `SELECT version()` returns `PostgreSQL 18.6 (PGlite 0.5.10)`, so replacing the printed \"PostgreSQL 16\" is right. Printed fences 1-4 and 6 verbatim; fence 5 (ASCII table map) is redrawn as the ER block, whose 8 tables, key types (SERIAL, VARCHAR(10), INTEGER, composite order_details PK) and 7 FK links match public/data/northwind.sql lines 10-101. The NW table under the advanced query re-run by me on the full northwind.sql: Beverages 11 41.02, Dairy Products 10 28.73, Confections 13 25.16, as shown. The case-folding example is gate-checked. Evaluation-order flow, syntax annotations (lines 1-8) and the advanced-query annotations (lines 3, 5-10) match their lines and the printed order. Sub-languages, PostgreSQL specifics, the 4 Common mistakes, Performance and 4 interview answers all present.","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (8 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: the 8-node horizontal flow and the 8-table ER block at 390 px are judged from the DOM JSON only; their legibility is not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: describe what, not how",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "A relational database stores data in **tables**. Each table has named, typed **columns** and holds **rows**. Tables link through **keys**: `orders.customer_id` references `customers.customer_id`. SQL is **declarative**: a query states the result, not the algorithm.",
        },
        {
          type: "prose",
          md: "SQL (Structured Query Language) asks questions of relational databases. You describe *what* rows you want; the database decides *how* to fetch them. This site runs PostgreSQL in the browser (PGlite, which reports PostgreSQL 18.6) on the **Northwind** sample database.",
        },
        {
          type: "mindmap",
          center: "SQL",
          branches: [
            { label: "DQL: read data", tone: "definition", children: ["SELECT"] },
            { label: "DML: change data", tone: "result", children: ["INSERT", "UPDATE", "DELETE"] },
            { label: "DDL: change structure", tone: "advanced", children: ["CREATE", "ALTER", "DROP"] },
            { label: "TCL: transactions", tone: "warning", children: ["BEGIN", "COMMIT", "ROLLBACK"] },
          ],
          caption: "The four sub-languages SQL is usually split into.",
        },
      ],
    },
    {
      id: "evaluation-order",
      heading: "How it works: written order versus evaluated order",
      kicker: "2",
      layout: "wide",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Logical evaluation order of SELECT",
            desc: "A SELECT is evaluated logically in this order: 1 FROM and JOIN build the working rows, 2 WHERE filters rows, 3 GROUP BY forms groups, 4 HAVING filters groups, 5 SELECT computes output columns and aliases, 6 DISTINCT removes duplicates, 7 ORDER BY sorts, 8 LIMIT and OFFSET cut the result.",
            direction: "right",
            nodes: [
              { id: "from", label: "1 FROM / JOIN", sub: "build working rows" },
              { id: "where", label: "2 WHERE", sub: "filter rows" },
              { id: "group", label: "3 GROUP BY", sub: "form groups" },
              { id: "having", label: "4 HAVING", sub: "filter groups" },
              { id: "select", label: "5 SELECT", sub: "columns + aliases", tone: "definition" },
              { id: "distinct", label: "6 DISTINCT", sub: "remove duplicates" },
              { id: "order", label: "7 ORDER BY", sub: "sort" },
              { id: "limit", label: "8 LIMIT / OFFSET", sub: "cut the result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "group" },
              { from: "group", to: "having" },
              { from: "having", to: "select" },
              { from: "select", to: "distinct" },
              { from: "distinct", to: "order" },
              { from: "order", to: "limit" },
            ],
            notes: [{ target: "select", md: "Aliases exist only **from here on**: usable in `ORDER BY`, not in `WHERE`.", tone: "warning" }],
            caption: "The planner may execute steps physically in another way, but the **result must match** this logical order.",
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Almost every data role uses SQL daily, and interviews test it directly. The evaluation order explains most \"why doesn't this work?\" errors, such as using a `SELECT` alias inside `WHERE`.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the clauses in written order",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT   column_list\nFROM     table_name\nJOIN     other_table ON join_condition\nWHERE    row_condition\nGROUP BY grouping_columns\nHAVING   group_condition\nORDER BY sort_columns\nLIMIT    n OFFSET m;",
          caption: "The full clause skeleton, as printed. Margin numbers give the **evaluation** step of each line.",
          annotations: [
            { line: 1, note: "Written first, evaluated **5th**.", tone: "definition" },
            { line: 2, note: "Evaluated **1st**." },
            { line: 3, note: "Also **1st**: part of building the rows." },
            { line: 4, note: "**2nd**: row filter." },
            { line: 5, note: "**3rd**." },
            { line: 6, note: "**4th**: group filter." },
            { line: 7, note: "**7th** (after `DISTINCT`, 6th)." },
            { line: 8, note: "**8th**: last." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples, from one table to most clauses",
      kicker: "4",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples", "Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_id, product_name, unit_price\nFROM products\nLIMIT 5;",
          caption: "Read a few rows from one table. As printed; without `ORDER BY` which 5 rows come back is not guaranteed.",
        },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS order_count FROM orders;", caption: "Count rows in a table. As printed." },
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nWHERE country = 'Germany'\nORDER BY company_name;",
          caption: "Filter, then sort. As printed.",
          annotations: [{ line: 3, note: "Single quotes: a string literal." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.category_name,\n       COUNT(*) AS products,\n       ROUND(AVG(p.unit_price), 2) AS avg_price\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nWHERE NOT p.discontinued\nGROUP BY c.category_name\nHAVING COUNT(*) >= 5\nORDER BY avg_price DESC\nLIMIT 3;",
          caption: "A query that uses most clauses. Read it in evaluation order: join, filter, group, filter groups, select, sort, limit.",
          annotations: [
            { line: 3, note: "5: the output and the `avg_price` alias are computed here.", tone: "definition" },
            { line: 5, note: "1: products joined to their category." },
            { line: 6, note: "2: drop discontinued products (a boolean column)." },
            { line: 7, note: "3: one group per category." },
            { line: 8, note: "4: keep categories with 5 or more products." },
            { line: 9, note: "7: `avg_price` is usable here, after `SELECT`.", tone: "result" },
            { line: 10, note: "8: keep the top 3." },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["category_name", "products", "avg_price"],
          rows: [["Beverages", "11", "41.02"], ["Dairy Products", "10", "28.73"], ["Confections", "13", "25.16"]],
        },
      ],
    },
    {
      id: "northwind",
      heading: "Visual explanation: the Northwind tables",
      kicker: "5",
      layout: "wide",
      covers: ["Visual explanation", "Real-world scenarios"],
      blocks: [
        {
          type: "er",
          columns: "keys",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }] },
            {
              name: "orders",
              columns: [
                { name: "order_id", type: "serial", pk: true },
                { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } },
                { name: "employee_id", type: "integer", fk: { table: "employees", column: "employee_id" } },
                { name: "ship_via", type: "integer", fk: { table: "shippers", column: "shipper_id" } },
              ],
            },
            {
              name: "order_details",
              columns: [
                { name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } },
                { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } },
              ],
            },
            {
              name: "products",
              columns: [
                { name: "product_id", type: "serial", pk: true },
                { name: "supplier_id", type: "integer", fk: { table: "suppliers", column: "supplier_id" } },
                { name: "category_id", type: "integer", fk: { table: "categories", column: "category_id" } },
              ],
            },
            { name: "categories", columns: [{ name: "category_id", type: "serial", pk: true }] },
            { name: "suppliers", columns: [{ name: "supplier_id", type: "serial", pk: true }] },
            { name: "employees", columns: [{ name: "employee_id", type: "serial", pk: true }] },
            { name: "shippers", columns: [{ name: "shipper_id", type: "serial", pk: true }] },
          ],
          relations: [
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "many orders per customer" },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "many lines per order" },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" } },
            { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" } },
            { from: { table: "products", column: "supplier_id" }, to: { table: "suppliers", column: "supplier_id" } },
            { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" } },
            { from: { table: "orders", column: "ship_via" }, to: { table: "shippers", column: "shipper_id" } },
          ],
          focus: ["orders", "order_details"],
          caption: "The printed text diagram, redrawn with the key columns from `public/data/northwind.sql`. `orders.ship_via` points at `shippers`.",
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Sales dashboards: revenue by month, region or product.",
            "Operations: find late or unshipped orders.",
            "Data quality: find duplicates, missing references or NULLs.",
            "Application back ends: every page load usually runs several SQL queries.",
          ],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics, mistakes and performance",
      kicker: "6",
      covers: ["PostgreSQL specifics", "Common mistakes", "Performance"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Unquoted names fold to lower case",
            lang: "sql",
            code: "SELECT 'Chai' AS Product_Name,\n       'Chai' AS \"Product_Name\";",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Unquoted `Product_Name` is folded to `product_name`." },
              { lines: [2, 2], md: "Double quotes keep the exact case: they name an **identifier**, never a string." },
            ],
            output: { kind: "table", columns: ["product_name", "Product_Name"], rows: [["Chai", "Chai"]] },
          },
        },
        {
          type: "compare",
          left: { title: "A column name", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE country = \"Germany\"" }] },
          right: { title: "A string", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE country = 'Germany'" }] },
          verdict: "String literals use **single quotes**; double quotes are for identifiers.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "A `SELECT` alias in `WHERE`: `WHERE` runs before `SELECT`.",
            "Assuming a fixed row order without `ORDER BY`.",
            "`= NULL` instead of `IS NULL`.",
          ],
        },
        {
          type: "margin",
          md: "Not all standard SQL: `LIMIT`/`OFFSET`, `ILIKE`, `RETURNING`, `::` casts and `FILTER` on aggregates are PostgreSQL features.",
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Filter early with `WHERE`, select only the columns you need, and index columns used in joins and filters. `EXPLAIN` shows the plan PostgreSQL chose.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the logical order of evaluation of a SELECT query?",
        "Why can you use a SELECT alias in ORDER BY but not in WHERE?",
        "What is the difference between DDL and DML?",
        "What does \"declarative\" mean for SQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Logical order of a SELECT?",
              md: "`FROM`/`JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `SELECT`, `DISTINCT`, `ORDER BY`, `LIMIT`/`OFFSET`.",
            },
            {
              title: "Alias in ORDER BY but not in WHERE?",
              md: "`ORDER BY` is evaluated **after** `SELECT`, so the alias exists. `WHERE` is evaluated **before** `SELECT`.",
            },
            {
              title: "DDL versus DML?",
              md: "DDL changes **structure** (`CREATE`, `ALTER`, `DROP`). DML changes **data** (`INSERT`, `UPDATE`, `DELETE`).",
            },
            {
              title: "What does \"declarative\" mean?",
              md: "You state the result you want; the query planner picks the algorithm (index scan, hash join and so on).",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Tables hold rows; columns have types; keys link tables.",
    "Evaluation order: FROM, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT.",
    "No `ORDER BY` means no guaranteed order.",
    "Strings use single quotes; identifiers fold to lower case in PostgreSQL.",
    "`NULL` needs `IS NULL`, never `= NULL`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Plain-text table map; redrawn natively as the ER diagram in section 5 with the same tables and links." }],
});
