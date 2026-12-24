import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/05-aggregates.md (/learn/aggregates). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:aggregates",
  sourceHash: "c3664aa2ca09",
  title: "Aggregates: collapse many rows into one value",
  summary: "COUNT, SUM, AVG, MIN and MAX collapse the rows left after WHERE into one value; FILTER makes conditional counts, and NULLs, integer division and rounding each need care.",
  author: "C4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HC", notes: ["Content: passed. Re-run in PGlite: 77/2.50/263.50/28.87, revenue 138319.80 over 250 lines, 100/15/89, 91 customers, freight 6.27/199.52/98.52 (numeric), 75 distinct products, both quoted error messages; all code verbatim.", "Visual: passed. e2e/dual-qa-c.spec.ts on preview dist-site-c at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher, SVGs non-empty, no clipped SVG or HTML text, heading order, axe contrast clean, no console errors; every diagram screenshot inspected. PDF (src/test/dualQaPdfC.test.ts): all headings present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: table headers wrap (E-B)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Aggregate function", md: "Collapses **many rows into one value**. Without `GROUP BY` it summarizes the **whole table**, or the rows left after `WHERE`." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "customer_id", "shipped_date"], rows: [[1, "ALFKI", "1997-01-03"], [2, "ALFKI", null], [3, "BONAP", "1997-01-09"], [4, "CACTU", null]], highlightRows: [1, 3], caption: "orders: 4 sample rows" },
          ],
          op: "COUNT(*), COUNT(*) FILTER (WHERE shipped_date IS NULL), COUNT(DISTINCT customer_id)",
          opLang: "sql",
          output: { type: "table", columns: ["orders", "unshipped", "customers"], rows: [["4", "2", "3"]], tone: "result" },
          caption: "4 rows in, 1 row out. Real output of the executed example below.",
        },
        {
          type: "example",
          example: {
            title: "Three counts in one pass",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, shipped_date date);\nINSERT INTO orders VALUES (1, 'ALFKI', '1997-01-03'), (2, 'ALFKI', NULL), (3, 'BONAP', '1997-01-09'), (4, 'CACTU', NULL);",
            code: "SELECT COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL) AS unshipped,\n       COUNT(DISTINCT customer_id) AS customers\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["orders", "unshipped", "customers"], rows: [["4", "2", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "All 4 rows." },
              { lines: [2, 2], md: "`FILTER` counts only the rows passing its condition: orders 2 and 4." },
              { lines: [3, 3], md: "ALFKI appears twice but counts once: 3 different customers." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*), COUNT(col), COUNT(DISTINCT col),\n       SUM(col), AVG(col), MIN(col), MAX(col),\n       COUNT(*) FILTER (WHERE condition)\nFROM t;",
          annotations: [
            { line: 1, note: "Rows · non-NULL values · different non-NULL values." },
            { line: 2, note: "Total, mean, smallest, largest of the non-NULL values." },
            { line: 3, note: "PostgreSQL's per-aggregate filter: count only matching rows.", tone: "advanced" },
          ],
        },
        {
          type: "comparison",
          title: "Three ways to count",
          columns: [{ title: "Counts", tone: "definition" }, { title: "NULLs", tone: "warning" }],
          rows: [
            { label: "`COUNT(*)`", cells: ["rows", "counted"] },
            { label: "`COUNT(col)`", cells: ["values in `col`", "skipped"] },
            { label: "`COUNT(DISTINCT col)`", cells: ["different values in `col`", "skipped"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Basic stats on products:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*) AS products,\n       MIN(unit_price) AS cheapest,\n       MAX(unit_price) AS priciest,\n       ROUND(AVG(unit_price), 2) AS avg_price\nFROM products;",
          annotations: [{ line: 4, note: "`unit_price` is `numeric`, so `ROUND(x, 2)` works directly." }],
        },
        { type: "table", columns: ["products", "cheapest", "priciest", "avg_price"], rows: [["77", "2.50", "263.50", "28.87"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: 77 rows in, 1 row out." },
        { type: "prose", md: "**Total net revenue across all order lines:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT ROUND(SUM(unit_price * quantity * (1 - discount))::numeric, 2) AS revenue\nFROM order_details;",
          annotations: [{ line: 1, note: "Net line value = price × qty × (1 − discount). `discount` is `numeric(4,2)`, so the sum is already numeric and the cast is harmless; a `real` or `double precision` sum needs `::numeric` before `ROUND(x, 2)`." }],
        },
        { type: "table", columns: ["revenue"], rows: [["138319.80"]], tone: "result", caption: "Re-run: 250 order lines summed to one value." },
        { type: "prose", md: "**Conditional counts with FILTER:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL) AS unshipped,\n       COUNT(DISTINCT customer_id) AS customers\nFROM orders;",
          annotations: [{ line: 2, note: "One pass, several conditional counts." }],
        },
        { type: "table", columns: ["orders", "unshipped", "customers"], rows: [["100", "15", "89"]], tone: "result", caption: "Re-run on this site's data: 100 orders, 15 unshipped, from 89 different customers." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT product_name, COUNT(*) FROM products;" }] },
          right: { title: "Pick one", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT COUNT(*) FROM products;" }] },
          verdict: "Mixing aggregates and plain columns without `GROUP BY` is an error. PGlite: `column \"products.product_name\" must appear in the GROUP BY clause or be used in an aggregate function`. See [GROUP BY and HAVING](/learn/group-by-having).",
        },
        {
          type: "example",
          example: {
            title: "AVG is numeric; SUM / COUNT(*) truncates",
            lang: "sql",
            setup: "CREATE TABLE t (qty int);\nINSERT INTO t VALUES (1), (2), (2), (2);",
            code: "SELECT AVG(qty)                     AS avg_qty,\n       SUM(qty) / COUNT(*)          AS int_division,\n       SUM(qty)::numeric / COUNT(*) AS numeric_division\nFROM t;",
            run: "pglite",
            output: { kind: "table", columns: ["avg_qty", "int_division", "numeric_division"], rows: [["1.7500000000000000", "1", "1.7500000000000000"]] },
            walkthrough: [
              { lines: [1, 1], md: "`AVG` of an integer column returns `numeric`: 7 / 4 = 1.75." },
              { lines: [2, 2], md: "`SUM` of int is bigint, `COUNT` is bigint: integer division gives 1." },
              { lines: [3, 3], md: "Cast one side to `numeric` to keep the decimals." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ROUND(SUM(unit_price * quantity * (1 - discount::real)), 2)" }] },
          right: { title: "Works", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ROUND(SUM(...)::numeric, 2)" }] },
          verdict: "With a `real` discount the expression is double precision. PGlite: `function round(double precision, integer) does not exist`. Northwind's own `discount` is `numeric(4,2)`, so without the `::real` the left query works.",
        },
        {
          type: "example",
          example: {
            title: "SUM of zero rows is NULL, not 0",
            lang: "sql",
            setup: "CREATE TABLE t (qty int);\nINSERT INTO t VALUES (1), (NULL), (2);",
            code: "SELECT COUNT(*)  AS count_star,\n       COUNT(qty) AS count_qty,\n       (SELECT SUM(qty) FROM t WHERE qty > 100) AS sum_no_rows\nFROM t;",
            run: "pglite",
            output: { kind: "table", columns: ["count_star", "count_qty", "sum_no_rows"], rows: [["3", "2", null]] },
            walkthrough: [
              { lines: [1, 2], md: "Aggregates ignore NULLs, except `COUNT(*)`: 3 rows, 2 values." },
              { lines: [3, 3], md: "No row has qty > 100: `SUM` over nothing is NULL. Wrap it in `COALESCE(..., 0)` if you want 0." },
            ],
          },
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/aggregates](/learn/aggregates) first." },
        { type: "steps", items: [{ title: "1. How many customers? Column customer_count." }] },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS customer_count FROM customers;", caption: "Solution (from the lesson). Re-run: 91." },
        { type: "steps", items: [{ title: "2. Min, max and average freight (avg to 2 dp)." }] },
        { type: "code", lang: "sql", code: "SELECT MIN(freight) AS min_freight, MAX(freight) AS max_freight, ROUND(AVG(freight), 2) AS avg_freight FROM orders;", caption: "Solution (from the lesson). Re-run: 6.27, 199.52, 98.52." },
        { type: "steps", items: [{ title: "3. How many distinct products were ever ordered?" }] },
        { type: "code", lang: "sql", code: "SELECT COUNT(DISTINCT product_id) AS distinct_products FROM order_details;", caption: "Solution (from the lesson). Re-run: 75." },
      ],
    },
  ],
  takeaways: [
    "Aggregates collapse many rows into one value; no `GROUP BY` = the whole table (after `WHERE`).",
    "`COUNT(*)` rows, `COUNT(col)` non-NULL values, `COUNT(DISTINCT col)` different values.",
    "`COUNT(*) FILTER (WHERE ...)` gives conditional counts in one pass.",
    "Plain column + aggregate without `GROUP BY` is an error.",
    "`AVG(int)` is numeric, but `SUM(a)/COUNT(*)` is integer division: cast to `numeric`.",
    "`discount` is `numeric(4,2)`; cast a `real` or `double precision` expression to `numeric` before `ROUND(x, 2)`; `SUM` of zero rows is NULL.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
