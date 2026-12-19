import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/set-operators/union-all.md (/notes/union-all). Converter TS4. */
const SET = "DROP TABLE IF EXISTS customers, suppliers, employees, categories, products, orders, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Ana Trujillo', 'Mexico D.F.', 'Mexico'),\n  ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', 'UK'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Hanna Moos', 'Mannheim', 'Germany'),\n  ('FRANK', 'Frankenversand', 'Peter Franken', 'Munich', 'Germany');\nCREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO suppliers VALUES\n  (1, 'Exotic Liquids', 'Charlotte Cooper', 'London', 'UK'),\n  (2, 'New Orleans Cajun Delights', 'Shelley Burke', 'New Orleans', 'USA'),\n  (4, 'Tokyo Traders', 'Yoshi Nagase', 'Tokyo', 'Japan'),\n  (11, 'Heli Suesswaren', 'Petra Winkler', 'Berlin', 'Germany');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, city text, country text);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 'Seattle', 'USA'), (5, 'Steven', 'Buchanan', 'London', 'UK');\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, supplier_id int, category_id int, unit_price numeric);\nINSERT INTO products VALUES (1, 'Chai', 1, 1, 18), (2, 'Chang', 1, 1, 19), (3, 'Aniseed Syrup', 1, 2, 10), (4, 'Ikura', 4, 8, 31);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 5, '1997-08-25'), (10692, 'ALFKI', 1, '1997-10-03'),\n  (10308, 'ANATR', 1, '1996-09-18'), (10614, 'BLAUS', 5, '1997-07-29');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0), (10614, 2, 19, 10, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:union-all",
  sourceHash: "e8d7511b693d",
  title: "UNION ALL: stack rows, keep them all",
  summary: "How UNION ALL appends the rows of several queries without deduplication, why it is the right choice before COUNT or SUM, how to label and pivot stacked rows, and what the plan looks like next to UNION.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Whole-data figures re-run: counts 91, 29, 9, 77; pivot first row USA 13/4/5. Sample examples 2-4 labelled; EXPLAIN plans re-run by gate.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: every row counts",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`query1 UNION ALL query2` returns **all rows of `query1` followed by all rows of `query2`, duplicates included**. Column rules are the same as for `UNION`: same count, compatible types, matched by position.",
        },
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "customers.country (5)", columns: ["country"], rows: [["Germany"], ["Mexico"], ["UK"], ["Germany"], ["Germany"]] },
            { type: "table", caption: "suppliers.country (4)", columns: ["country"], rows: [["UK"], ["USA"], ["Japan"], ["Germany"]] },
          ],
          op: "UNION ALL",
          opLang: "sql",
          output: {
            type: "table",
            caption: "5 + 4 = 9 rows, repeats kept",
            columns: ["country"],
            rows: [["Germany"], ["Mexico"], ["UK"], ["Germany"], ["Germany"], ["UK"], ["USA"], ["Japan"], ["Germany"]],
          },
          caption: "The printed text picture, re-run in PGlite on the sample rows. Row count = **sum of the branch row counts**. This order is what PostgreSQL returned here; without `ORDER BY` it is **not guaranteed**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: append, nothing else",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "UNION ALL is a plain append",
            provenance: "conceptual",
            direction: "down",
            desc: "Run each branch, append the rows matching columns by position, then apply the final ORDER BY or LIMIT if any. There is no sort, no hash and no duplicate check.",
            nodes: [
              { id: "run", label: "1. run each branch" },
              { id: "app", label: "2. append rows", sub: "match by position" },
              { id: "ord", label: "3. ORDER BY / LIMIT", sub: "if any", tone: "result" },
              { id: "no", label: "no sort, no hash", sub: "no duplicate check", shape: "note", tone: "definition" },
            ],
            edges: [{ from: "run", to: "app" }, { from: "app", to: "ord" }, { from: "no", to: "app", style: "dotted", kind: "relates" }],
          },
        },
        { type: "code", lang: "sql", code: "SELECT col1, col2 FROM table_a\nUNION ALL\nSELECT col1, col2 FROM table_b;", caption: "Syntax, as printed." },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Counting or summing across sources** needs every row; `UNION` would silently drop repeats and change totals.",
            "**Cheaper** than `UNION`: no deduplication step.",
            "Interview pattern: `UNION ALL` the sources **with a label**, then `GROUP BY` with conditional aggregation.",
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Row counts: UNION ALL vs UNION",
            lang: "sql",
            setup: SET,
            code: "SELECT\n  (SELECT COUNT(*) FROM (SELECT country FROM customers UNION ALL SELECT country FROM suppliers) a) AS union_all_rows,\n  (SELECT COUNT(*) FROM (SELECT country FROM customers UNION SELECT country FROM suppliers) u)     AS union_rows;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "All 9 country rows (5 customers + 4 suppliers)." }, { lines: [3, 3], md: "Distinct countries only: 5." }],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (5 customers, 4 suppliers, 2 employees, 4 products), not the full dataset.",
            output: { kind: "table", columns: ["union_all_rows", "union_rows"], rows: [["9", "5"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Record count per entity",
            lang: "sql",
            setup: SET,
            code: "SELECT 'customers' AS entity, COUNT(*) AS records FROM customers\nUNION ALL\nSELECT 'suppliers', COUNT(*) FROM suppliers\nUNION ALL\nSELECT 'employees', COUNT(*) FROM employees\nUNION ALL\nSELECT 'products',  COUNT(*) FROM products;",
            run: "pglite",
            outputNote: "Run on the small sample. On the site's Northwind data the counts are 91, 29, 9 and 77.",
            walkthrough: [
              { lines: [1, 1], md: "Each branch returns one row: a label and a count." },
              { lines: [2, 7], md: "`UNION ALL` stacks them; `UNION` would also work here but pays for a dedupe it does not need." },
            ],
            output: { kind: "table", columns: ["entity", "records"], rows: [["customers", "5"], ["suppliers", "4"], ["employees", "2"], ["products", "4"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: stack with a label, then pivot",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Countries with more customers than suppliers and employees",
            lang: "sql",
            setup: SET,
            code: "WITH entities AS (\n  SELECT country, 'customer' AS kind FROM customers\n  UNION ALL\n  SELECT country, 'supplier' FROM suppliers\n  UNION ALL\n  SELECT country, 'employee' FROM employees\n)\nSELECT country,\n       COUNT(*) FILTER (WHERE kind = 'customer') AS customers,\n       COUNT(*) FILTER (WHERE kind = 'supplier') AS suppliers,\n       COUNT(*) FILTER (WHERE kind = 'employee') AS employees\nFROM entities\nGROUP BY country\nHAVING COUNT(*) FILTER (WHERE kind = 'customer')\n     > COUNT(*) FILTER (WHERE kind IN ('supplier', 'employee'))\nORDER BY customers DESC, country\nLIMIT 5;",
            run: "pglite",
            outputNote: "Run on the small sample. On the site's Northwind data the first row is USA (13 customers, 4 suppliers, 5 employees).",
            walkthrough: [
              { lines: [1, 7], md: "Stack one row per entity, tagged with `kind`." },
              { lines: [8, 11], md: "`COUNT(*) FILTER (...)` pivots the kinds into columns." },
              { lines: [14, 15], md: "Keep countries where customers outnumber suppliers plus employees." },
            ],
            output: { kind: "table", columns: ["country", "customers", "suppliers", "employees"], rows: [["Germany", "3", "1", "0"], ["Mexico", "1", "0", "0"]] },
          },
        },
        {
          type: "compare",
          left: {
            title: "UNION ALL",
            tone: "result",
            blocks: [{ type: "prose", md: "Three German customers give three `('Germany', 'customer')` rows: count **3**." }],
          },
          right: { title: "UNION", tone: "warning", blocks: [{ type: "prose", md: "The three identical rows collapse to one: count **1**." }] },
          verdict: "Before an aggregate, `UNION` **undercounts**.",
        },
        {
          type: "example",
          example: {
            title: "The same stack with UNION undercounts",
            lang: "sql",
            setup: SET,
            code: "WITH entities AS (\n  SELECT country, 'customer' AS kind FROM customers\n  UNION\n  SELECT country, 'supplier' FROM suppliers\n  UNION\n  SELECT country, 'employee' FROM employees\n)\nSELECT country,\n       COUNT(*) FILTER (WHERE kind = 'customer') AS customers\nFROM entities\nGROUP BY country\nORDER BY customers DESC, country\nLIMIT 3;",
            run: "pglite",
            outputNote: "Run on the small sample, not the full dataset.",
            walkthrough: [
              { lines: [3, 5], md: "`UNION` removes the repeated `('Germany', 'customer')` rows." },
              { lines: [9, 9], md: "Germany now shows 1 customer instead of 3." },
            ],
            output: { kind: "table", columns: ["country", "customers"], rows: [["Germany", "1"], ["Mexico", "1"], ["UK", "1"]] },
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "`UNION` **before an aggregate**, which undercounts.",
            "**No label column**, so you cannot tell which source a row came from.",
            "**Mismatched column order**: columns match by position.",
            "**Assuming the output order** without `ORDER BY`.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "6",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Event logs or fact tables **split by month or region**, combined for reporting.",
            "Per-source metrics stacked into **one long table** for a dashboard.",
            "Building an **\"entities\" list** before a `GROUP BY` pivot.",
          ],
        },
        {
          type: "compare",
          left: { title: "UNION ALL plan", tone: "result", blocks: [{ type: "prose", md: "A plain **Append** of the two scans." }] },
          right: {
            title: "UNION plan",
            tone: "warning",
            blocks: [{ type: "prose", md: "The same Append with a **HashAggregate** (or Unique over a sort) on top." }],
          },
          verdict: "Run below on the sample tables; on large tables the branches can also run as a **Parallel Append**.",
        },
        {
          type: "example",
          example: {
            title: "UNION ALL plan",
            lang: "sql",
            setup: SET,
            code: "EXPLAIN (COSTS OFF)\nSELECT country FROM customers\nUNION ALL\nSELECT country FROM suppliers;",
            run: "pglite",
            walkthrough: [{ lines: [1, 1], md: "`COSTS OFF` hides estimates, leaving the plan shape." }],
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Append"], ["  ->  Seq Scan on customers"], ["  ->  Seq Scan on suppliers"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "UNION plan",
            lang: "sql",
            setup: SET,
            code: "EXPLAIN (COSTS OFF)\nSELECT country FROM customers\nUNION\nSELECT country FROM suppliers;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "`UNION` adds a dedupe node above the Append." }],
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["HashAggregate"],
                ["  Group Key: customers.country"],
                ["  ->  Append"],
                ["        ->  Seq Scan on customers"],
                ["        ->  Seq Scan on suppliers"],
              ],
            },
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Performance",
          md: "`UNION ALL` is a plain append: it **streams rows** and needs no extra memory. **Default to it**; use `UNION` only when you need distinct rows. PostgreSQL usually returns rows in branch order, but SQL does not guarantee it.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "When must you use UNION ALL instead of UNION?",
        "Is UNION ALL faster than UNION? Why?",
        "How do you know which branch a row came from?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "When must you use UNION ALL?",
              md: "When **duplicates are meaningful** (before `COUNT` or `SUM`), or when branches cannot overlap and you want to avoid the dedupe cost.",
            },
            { title: "Is UNION ALL faster? Why?", md: "**Yes.** `UNION` must sort or hash all rows to remove duplicates. `UNION ALL` only appends." },
            { title: "Which branch did a row come from?", md: "Add a **literal column** in each branch, such as `'customer' AS kind`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`UNION ALL` keeps every row, including duplicates.",
    "Row count = sum of branch row counts.",
    "Cheaper than `UNION`: no dedupe.",
    "Use it before aggregates.",
    "Add a label column, then `GROUP BY` with `FILTER` or `CASE`.",
    "Order is not guaranteed without `ORDER BY`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 4,
      reason: "Plain-text picture of two country lists appended; redrawn natively as the UNION ALL transform in section 1, re-run in PGlite on sample rows.",
    },
  ],
});
