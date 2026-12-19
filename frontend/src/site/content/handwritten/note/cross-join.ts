import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/cross-join.md (/notes/cross-join). Converter TS3. */
const ES = "CREATE TABLE employees (employee text);\nCREATE TABLE shippers (shipper text);\nINSERT INTO employees VALUES ('E1'), ('E2');\nINSERT INTO shippers VALUES ('S1'), ('S2'), ('S3');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cross-join",
  sourceHash: "32939af1ecf1",
  title: "CROSS JOIN: every row with every row",
  summary: "How CROSS JOIN builds the Cartesian product of two inputs, how to use it for combination grids, date scaffolds and one-row totals, how it finds missing combinations with a LEFT JOIN, and how to avoid accidental Cartesian products.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 162-line source; all 6 printed fences verbatim; the printed E×S table is redrawn as a 2 × 3 transform with the 27-row Northwind count stated. Converter's correction verified: mixing comma and JOIN (`FROM orders a, customers b JOIN employees e ON e.employee_id = a.employee_id`) fails in PGlite with `invalid reference to FROM-clause entry for table \"a\"`, so the printed \"missing FROM-clause entry\" is correctly replaced. `CROSS JOIN ... ON true` is a `syntax error at or near \"ON\"`, as the mistakes list says. All 5 NW tables re-run by me on the full northwind.sql and identical: employee × shipper first 6; 27/27; share of total (Confections 13 16.9 ... Produce 5 6.5); scaffold first 6 zero pairs; months 1996-01 9, 02 0, 03 0, 04 9, 05 0, 06 0, 07 8, 08 0. Observation, not a defect: in the share-of-total table Condiments, Seafood and Beverages (three, not two as TS3_CONVERTER.md says) tie at 12 and keep PGlite's order; the caption does not mention it. Three-spellings and LATERAL examples gate-checked. Annotations (syntax 3; share 3, 6, 7; scaffold 1, 3, 4; months 2, 6) match. Both flows correct. PostgreSQL specifics, 4 Common mistakes, Performance, 4 interview answers present.","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (8 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: |A| × |B| rows",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "How it works", "Visual explanation"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "2 employees", columns: ["employee"], rows: [["E1"], ["E2"]] },
            { type: "table", caption: "3 shippers", columns: ["shipper"], rows: [["S1"], ["S2"], ["S3"]] },
          ],
          op: "CROSS JOIN",
          opLang: "sql",
          output: {
            type: "table",
            caption: "2 × 3 = 6 rows",
            columns: ["employee", "shipper"],
            rows: [["E1", "S1"], ["E1", "S2"], ["E1", "S3"], ["E2", "S1"], ["E2", "S2"], ["E2", "S3"]],
          },
          caption: "Re-run in PGlite on a 2 × 3 sample. Each employee row is output **once per shipper row**. With Northwind's 9 employees and 3 shippers the printed table goes on to **27 rows**.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`A CROSS JOIN B` returns the **Cartesian product**: `|A| × |B|` rows. It has **no join condition**. It is equivalent to `A JOIN B ON TRUE` and to `FROM A, B`.",
        },
        {
          type: "example",
          example: {
            title: "Three spellings, one product",
            lang: "sql",
            setup: ES,
            code: "SELECT (SELECT COUNT(*) FROM employees CROSS JOIN shippers)    AS cross_join,\n       (SELECT COUNT(*) FROM employees JOIN shippers ON TRUE)  AS join_on_true,\n       (SELECT COUNT(*) FROM employees, shippers)              AS comma_from;",
            run: "pglite",
            walkthrough: [{ lines: [1, 3], md: "All three return the 2 × 3 = 6 combinations." }],
            output: { kind: "table", columns: ["cross_join", "join_on_true", "comma_from"], rows: [["6", "6", "6"]] },
          },
        },
      ],
    },
    {
      id: "why-syntax",
      heading: "Why it matters, syntax and simple examples",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "Syntax", "Simple examples"],
      blocks: [
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "It builds **every-combination grids**, finds **missing combinations**, and attaches a **single-row aggregate** (like a grand total) to every row. Accidental Cartesian products are also a classic bug.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.col, b.col\nFROM table_a a\nCROSS JOIN table_b b;",
          caption: "As printed.",
          annotations: [{ line: 3, note: "No `ON` clause: `CROSS JOIN` takes none." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT e.first_name || ' ' || e.last_name AS employee, s.company_name AS shipper\nFROM employees e\nCROSS JOIN shippers s\nORDER BY employee, shipper\nLIMIT 6;",
          caption: "Every employee-shipper combination. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["employee", "shipper"],
          rows: [
            ["Andrew Fuller", "Federal Shipping"],
            ["Andrew Fuller", "Speedy Express"],
            ["Andrew Fuller", "United Package"],
            ["Anne Dodsworth", "Federal Shipping"],
            ["Anne Dodsworth", "Speedy Express"],
            ["Anne Dodsworth", "United Package"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT (SELECT COUNT(*) FROM employees) * (SELECT COUNT(*) FROM shippers) AS expected,\n       (SELECT COUNT(*) FROM employees CROSS JOIN shippers)                 AS actual;",
          caption: "Row count is the product. As printed.",
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: 9 × 3 = 27.",
          columns: ["expected", "actual"],
          rows: [["27", "27"]],
        },
      ],
    },
    {
      id: "share-of-total",
      heading: "Attach a one-row aggregate to every row",
      kicker: "3",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "A one-row total on every row",
            desc: "Products joined to categories produce one row per product. A subquery counts all products and returns exactly one row. Cross joining with a one-row input keeps the row count and adds the total column to every row, so each group can divide by it.",
            direction: "right",
            nodes: [
              { id: "pc", label: "products ⋈ categories", sub: "one row per product" },
              { id: "t", label: "t: COUNT(*) total", sub: "exactly 1 row", tone: "definition" },
              { id: "x", label: "CROSS JOIN", sub: "rows × 1", shape: "diamond" },
              { id: "out", label: "same rows + total", sub: "then GROUP BY", tone: "result" },
            ],
            edges: [{ from: "pc", to: "x" }, { from: "t", to: "x" }, { from: "x", to: "out" }],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.category_name,\n       COUNT(*) AS products,\n       ROUND(100.0 * COUNT(*) / t.total, 1) AS pct_of_products\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nCROSS JOIN (SELECT COUNT(*) AS total FROM products) t\nGROUP BY c.category_name, t.total\nORDER BY products DESC;",
          caption: "Share of total. As printed.",
          annotations: [
            { line: 3, note: "Each category's count over the grand total." },
            { line: 6, note: "One-row subquery: safe to cross join." },
            { line: 7, note: "`t.total` must be grouped (or aggregated) too." },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["category_name", "products", "pct_of_products"],
          rows: [
            ["Confections", "13", "16.9"],
            ["Condiments", "12", "15.6"],
            ["Seafood", "12", "15.6"],
            ["Beverages", "12", "15.6"],
            ["Dairy Products", "10", "13.0"],
            ["Grains/Cereals", "7", "9.1"],
            ["Meat/Poultry", "6", "7.8"],
            ["Produce", "5", "6.5"],
          ],
        },
      ],
    },
    {
      id: "scaffolding",
      heading: "Scaffolding: show the combinations that never happened",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Scaffold, then LEFT JOIN facts",
            desc: "Cross join employees and shippers to build every combination. LEFT JOIN orders on both keys; combinations with no order keep a NULL order id. COUNT(o.order_id) then gives 0 for them, so missing combinations appear in the report.",
            direction: "right",
            nodes: [
              { id: "e", label: "employees" },
              { id: "s", label: "shippers" },
              { id: "grid", label: "employee × shipper", sub: "every combination", tone: "definition" },
              { id: "facts", label: "LEFT JOIN orders", sub: "NULL if none" },
              { id: "out", label: "COUNT(o.order_id)", sub: "0 = never happened", tone: "result" },
            ],
            edges: [
              { from: "e", to: "grid", label: "CROSS JOIN" },
              { from: "s", to: "grid", label: "CROSS JOIN" },
              { from: "grid", to: "facts" },
              { from: "facts", to: "out" },
            ],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT e.employee_id, s.shipper_id, COUNT(o.order_id) AS orders\nFROM employees e\nCROSS JOIN shippers s\nLEFT JOIN orders o ON o.employee_id = e.employee_id AND o.ship_via = s.shipper_id\nGROUP BY e.employee_id, s.shipper_id\nORDER BY orders, e.employee_id, s.shipper_id\nLIMIT 6;",
          caption: "Build the full employee × shipper grid, then `LEFT JOIN` facts. As printed.",
          annotations: [
            { line: 1, note: "`COUNT(o.order_id)` skips NULLs: 0 for empty pairs." },
            { line: 3, note: "The scaffold: every pair." },
            { line: 4, note: "Match on **both** keys; unmatched pairs keep NULLs." },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["employee_id", "shipper_id", "orders"],
          rows: [["1", "2", "0"], ["1", "3", "0"], ["2", "1", "0"], ["2", "3", "0"], ["3", "1", "0"], ["3", "2", "0"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT m.month::date AS month, COUNT(o.order_id) AS orders\nFROM generate_series(\n       (SELECT date_trunc('month', MIN(order_date)) FROM orders),\n       (SELECT date_trunc('month', MAX(order_date)) FROM orders),\n       interval '1 month') AS m(month)\nLEFT JOIN orders o ON date_trunc('month', o.order_date) = m.month\nGROUP BY m.month\nORDER BY m.month\nLIMIT 8;",
          caption: "Calendar scaffolding with `generate_series` (PostgreSQL): every month, including months with no orders. As printed.",
          annotations: [{ line: 2, note: "One row per month, first to last." }, { line: 6, note: "Orders joined to their month; empty months keep NULL." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["month", "orders"],
          rows: [
            ["1996-01-01", "9"],
            ["1996-02-01", "0"],
            ["1996-03-01", "0"],
            ["1996-04-01", "9"],
            ["1996-05-01", "0"],
            ["1996-06-01", "0"],
            ["1996-07-01", "8"],
            ["1996-08-01", "0"],
          ],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "5",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "generate_series", md: "A set-returning function for numbers, dates and timestamps; often cross-joined." },
            { term: "CROSS JOIN LATERAL", md: "The subquery may reference the **outer row**: useful for top-N per row.", tone: "advanced" },
            {
              term: "Comma syntax",
              md: "`FROM a, b` binds **less tightly** than explicit `JOIN`s. Mixed, it fails with `invalid reference to FROM-clause entry for table \"a\"` (checked in PGlite).",
              tone: "warning",
            },
          ],
        },
        {
          type: "example",
          example: {
            title: "CROSS JOIN LATERAL: the top product per category",
            lang: "sql",
            setup: "CREATE TABLE categories (category_id int, category_name text);\nCREATE TABLE products (product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nINSERT INTO products VALUES ('Chai', 1, 18.00), ('Cote de Blaye', 1, 263.50),\n  ('Aniseed Syrup', 2, 10.00), ('Vegie-spread', 2, 43.90);",
            code: "SELECT c.category_name, top.product_name, top.unit_price\nFROM categories c\nCROSS JOIN LATERAL (\n  SELECT p.product_name, p.unit_price\n  FROM products p\n  WHERE p.category_id = c.category_id\n  ORDER BY p.unit_price DESC\n  LIMIT 1) AS top\nORDER BY c.category_name;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "`LATERAL` lets the subquery see `c`." },
              { lines: [6, 8], md: "Runs once per category: its own products, most expensive first, keep 1." },
            ],
            output: {
              kind: "table",
              columns: ["category_name", "product_name", "unit_price"],
              rows: [["Beverages", "Cote de Blaye", "263.50"], ["Condiments", "Vegie-spread", "43.90"]],
            },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Product × store grids for inventory or pricing.",
            "Date × entity scaffolds so reports show zero rows.",
            "Test-data generation.",
            "Comparing every row with a single benchmark row.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "6",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "compare",
          left: { title: "Accidental product", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT * FROM orders o, customers c;" }] },
          right: {
            title: "Linked",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "... FROM orders o JOIN customers c ON c.customer_id = o.customer_id;" }],
          },
          verdict: "A forgotten join condition with comma syntax pairs every order with every customer.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "Cross-joining two large tables: 10k × 10k = 100M rows.",
            "Adding an `ON` clause: `CROSS JOIN` takes none (syntax error).",
            "Cross-joining a \"single-row\" subquery that actually returns several rows.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Output size is the **product** of the input sizes, so keep at least one side small (lookup table, one-row aggregate, generated series). Filtering after a large cross join is wasteful: use an inner join instead.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What does CROSS JOIN return?",
        "How do you find combinations that never occurred?",
        "Is FROM a, b the same as CROSS JOIN?",
        "When is a CROSS JOIN safe on large data?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does CROSS JOIN return?", md: "Every combination of rows: **|A| × |B|** rows." },
            {
              title: "Combinations that never occurred?",
              md: "Cross join the dimensions to build all combinations, then `LEFT JOIN` the facts and keep rows where the fact key is NULL (or the count is 0).",
            },
            { title: "Is FROM a, b the same as CROSS JOIN?", md: "Yes, unless a `WHERE` condition links them, which makes it an inner join." },
            {
              title: "When is a CROSS JOIN safe on large data?",
              md: "When one side has **very few rows**: a single-row aggregate or a small lookup table.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "No `ON`; result = |A| × |B| rows.",
    "Use for grids, scaffolds and one-row totals.",
    "Cross join + `LEFT JOIN` finds missing combinations.",
    "`generate_series` builds date scaffolds in PostgreSQL.",
    "Accidental Cartesian products come from missing join conditions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
