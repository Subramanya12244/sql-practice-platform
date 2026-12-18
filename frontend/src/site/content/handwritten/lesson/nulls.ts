import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/04-nulls.md (/learn/nulls). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:nulls",
  sourceHash: "301a132411a9",
  title: "NULLs: unknown is not zero",
  summary: "NULL means unknown or missing; any comparison with it yields NULL, so WHERE drops the row; test with IS NULL and replace or create NULLs with COALESCE and NULLIF.",
  author: "C4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HC", notes: ["Content: passed. Re-run in PGlite: 15 of 100 orders unshipped, all 91 regions NULL, no zero-stock product (sample rows correctly labelled made-up), Andrew Fuller only top manager; =NULL vs IS NULL diagram correct; all code verbatim.", "Visual: passed. e2e/dual-qa-c.spec.ts on preview dist-site-c at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher, SVGs non-empty, no clipped SVG or HTML text, heading order, axe contrast clean, no console errors; every diagram screenshot inspected. PDF (src/test/dualQaPdfC.test.ts): all headings present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: table headers wrap (E-B)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "NULL", md: "\"Unknown\" or \"missing\". **Not** zero and **not** an empty string. Any comparison with `NULL` yields `NULL` (not true), so `WHERE` filters such rows out." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why = NULL finds nothing",
            desc: "A row with shipped_date NULL meets the test shipped_date = NULL. The comparison gives NULL, not true, so WHERE drops it. The test shipped_date IS NULL gives true, so the row is kept.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "row: shipped_date NULL", shape: "db" },
              { id: "eq", label: "shipped_date = NULL", sub: "gives NULL", shape: "diamond", tone: "warning" },
              { id: "is", label: "shipped_date IS NULL", sub: "gives true", shape: "diamond", tone: "definition" },
              { id: "drop", label: "dropped by WHERE", tone: "warning" },
              { id: "keep", label: "kept", tone: "result" },
            ],
            edges: [
              { from: "row", to: "eq" },
              { from: "row", to: "is" },
              { from: "eq", to: "drop", label: "not true" },
              { from: "is", to: "keep", label: "true" },
            ],
            steps: [
              { label: "One unshipped order", show: ["row"] },
              { label: "= NULL is unknown: dropped", show: ["eq", "drop"] },
              { label: "IS NULL is true: kept", show: ["is", "keep"] },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Comparisons with NULL",
            lang: "sql",
            code: "SELECT NULL = NULL                 AS null_eq_null,\n       1 <> NULL                   AS one_ne_null,\n       NULL IS NULL                AS null_is_null,\n       1 IS DISTINCT FROM NULL     AS one_distinct_null,\n       NULL IS DISTINCT FROM NULL  AS null_distinct_null;",
            run: "pglite",
            output: { kind: "table", columns: ["null_eq_null", "one_ne_null", "null_is_null", "one_distinct_null", "null_distinct_null"], rows: [[null, null, "true", "true", "false"]] },
            walkthrough: [
              { lines: [1, 2], md: "`=` and `<>` with a NULL operand give NULL, even NULL = NULL." },
              { lines: [3, 3], md: "`IS NULL` always answers true or false." },
              { lines: [4, 5], md: "`IS DISTINCT FROM` is the NULL-safe `<>`: two NULLs are not distinct." },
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
          code: "WHERE col IS NULL\nWHERE col IS NOT NULL\nWHERE a IS DISTINCT FROM b      -- NULL-safe <>\nCOALESCE(a, b, c)               -- first non-NULL argument\nNULLIF(a, b)                    -- NULL if a = b, else a",
          annotations: [
            { line: 1, note: "The only reliable test for a missing value." },
            { line: 4, note: "Replaces NULL: returns the first argument that is not NULL." },
            { line: 5, note: "Creates NULL: turns a chosen value (often 0) into NULL." },
          ],
        },
        {
          type: "comparison",
          title: "COALESCE vs NULLIF",
          columns: [{ title: "COALESCE(a, b, c)", tone: "definition" }, { title: "NULLIF(a, b)", tone: "advanced" }],
          rows: [
            { label: "Direction", cells: ["NULL → a value", "a value → NULL"] },
            { label: "Returns", cells: ["first non-NULL argument", "NULL if a = b, else a"] },
            { label: "Typical use", cells: ["display default: `COALESCE(region, 'n/a')`", "avoid ÷ 0: `x / NULLIF(y, 0)`"] },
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
        { type: "prose", md: "**Orders not shipped yet:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT order_id, order_date\nFROM orders\nWHERE shipped_date IS NULL;",
          annotations: [{ line: 3, note: "Re-run on this site's data: 15 of the 100 orders have no `shipped_date`." }],
        },
        { type: "prose", md: "**Replace missing values for display:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT company_name, COALESCE(region, 'n/a') AS region\nFROM customers;",
          annotations: [{ line: 1, note: "NULL region → `'n/a'`; a real region passes through. In this site's data all 91 customers have a NULL region, so every row shows `n/a`." }],
        },
        { type: "prose", md: "**Avoid division by zero with NULLIF:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name,\n       units_on_order / NULLIF(units_in_stock, 0)::numeric AS order_to_stock\nFROM products;",
          annotations: [{ line: 2, note: "Stock 0 → `NULLIF` gives NULL → the division gives NULL instead of an error. `::numeric` casts the divisor, so the division is not integer division." }],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["product_name", "units_on_order", "units_in_stock"], rows: [["Chai", 10, 40], ["Chang", 40, 0], ["Tofu", 0, 35]], highlightRows: [1], caption: "3 made-up rows (the site's products have no zero stock)" },
          ],
          op: "units_on_order / NULLIF(units_in_stock, 0)::numeric",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "order_to_stock"], rows: [["Chai", "0.25000000000000000000"], ["Chang", null], ["Tofu", "0.00000000000000000000"]], highlightRows: [1], tone: "result" },
          caption: "Real output of the executed example below: Chang's stock is 0, so its ratio is NULL, not a division-by-zero error.",
        },
        {
          type: "example",
          example: {
            title: "NULLIF turns ÷ 0 into NULL",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, units_on_order int, units_in_stock int);\nINSERT INTO products VALUES ('Chai', 10, 40), ('Chang', 40, 0), ('Tofu', 0, 35);",
            code: "SELECT product_name,\n       units_on_order / NULLIF(units_in_stock, 0)::numeric AS order_to_stock\nFROM products;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "order_to_stock"], rows: [["Chai", "0.25000000000000000000"], ["Chang", null], ["Tofu", "0.00000000000000000000"]] },
            walkthrough: [{ lines: [2, 2], md: "The lesson's expression, run on three sample rows: 10 / 40 = 0.25; 40 / NULL = NULL; 0 / 35 = 0." }],
          },
        },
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
          left: { title: "Always unknown", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE col = NULL   -- or col <> NULL" }] },
          right: { title: "Works", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE col IS NULL  -- or IS NOT NULL" }] },
          verdict: "`= NULL` and `<> NULL` are always unknown, so they return nothing.",
        },
        {
          type: "example",
          example: {
            title: "NOT IN meets a NULL: zero rows",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI'), ('BONAP'), ('CACTU');\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, NULL);",
            code: "SELECT (SELECT count(*) FROM customers\n        WHERE customer_id NOT IN (SELECT customer_id FROM orders)) AS not_in_rows,\n       (SELECT count(*) FROM customers c\n        WHERE NOT EXISTS (SELECT 1 FROM orders o\n                          WHERE o.customer_id = c.customer_id)) AS not_exists_rows;",
            run: "pglite",
            output: { kind: "table", columns: ["not_in_rows", "not_exists_rows"], rows: [["0", "2"]] },
            walkthrough: [
              { lines: [1, 2], md: "`'BONAP' NOT IN ('ALFKI', NULL)` is unknown, not true, so even BONAP and CACTU are dropped: 0 rows." },
              { lines: [3, 5], md: "`NOT EXISTS` only asks whether a matching row exists: BONAP and CACTU have none, so 2 rows." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "COUNT(*) vs COUNT(col), and || vs concat()",
            lang: "sql",
            setup: "CREATE TABLE t (v int);\nINSERT INTO t VALUES (5), (NULL), (7);",
            code: "SELECT COUNT(*)            AS count_star,\n       COUNT(v)            AS count_v,\n       'abc' || NULL       AS pipe,\n       concat('abc', NULL) AS concat_fn\nFROM t;",
            run: "pglite",
            output: { kind: "table", columns: ["count_star", "count_v", "pipe", "concat_fn"], rows: [["3", "2", null, "abc"]] },
            walkthrough: [
              { lines: [1, 2], md: "`COUNT(*)` counts all 3 rows; `COUNT(v)` skips the NULL: 2." },
              { lines: [3, 4], md: "`||` with a NULL operand gives NULL; `concat()` treats NULL as empty." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Wrap nullable parts of a `||` chain in `COALESCE(part, '')`, or use `concat()`." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/nulls](/learn/nulls) first." },
        { type: "steps", items: [{ title: "1. Employees who report to no one." }] },
        { type: "code", lang: "sql", code: "SELECT first_name, last_name FROM employees WHERE reports_to IS NULL;", caption: "Solution (from the lesson). Re-run on this site's data: 1 row, Andrew Fuller." },
        { type: "steps", items: [{ title: "2. order_date in place of a missing shipped_date." }] },
        { type: "code", lang: "sql", code: "SELECT order_id, COALESCE(shipped_date, order_date) AS ship_or_order_date FROM orders;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "3. How many orders are unshipped?" }] },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS unshipped FROM orders WHERE shipped_date IS NULL;", caption: "Solution (from the lesson). Re-run: 15." },
      ],
    },
  ],
  takeaways: [
    "NULL = unknown or missing; not 0, not `''`.",
    "Any comparison with NULL is NULL, so `WHERE` drops the row: test with `IS NULL` / `IS NOT NULL`.",
    "`IS DISTINCT FROM` is the NULL-safe `<>`.",
    "`COALESCE` replaces NULL with the first non-NULL value; `NULLIF(a, b)` turns a into NULL when a = b.",
    "`NOT IN` with a NULL in the list returns nothing: prefer `NOT EXISTS`.",
    "`COUNT(col)` skips NULLs, `COUNT(*)` does not; `'abc' || NULL` is NULL.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
