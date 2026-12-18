import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/11-case.md (/learn/case). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:case",
  sourceHash: "1c44f2de1636",
  title: "CASE: SQL's if/else",
  summary: "CASE returns a value chosen by the first true condition, so it fits anywhere an expression can: SELECT, WHERE, ORDER BY and inside aggregates, where it powers conditional counts and pivots.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["Content: passed. sourceHash matches; read side by side with lessons/11-case.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: bands 11/59/7, employee 6 19/3 and the NULL group, USA-first sort, stock 29 Medium / 48 High (min 21), late/on-time per shipper, the 3 PGlite error texts.", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 7 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "CASE", md: "SQL's **if/else**. It **returns a value**, so it can appear anywhere an expression can: `SELECT`, `WHERE`, `ORDER BY`, inside aggregates." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "First true WHEN wins",
            desc: "For each row, the WHEN conditions are tested top to bottom. The first true one returns its THEN value and the rest are skipped. If none is true, ELSE is returned, or NULL when there is no ELSE. Shown with the lesson's price bands.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "row", label: "one row", sub: "unit_price", shape: "db" },
              { id: "w1", label: "unit_price < 10?", shape: "diamond" },
              { id: "w2", label: "unit_price < 50?", shape: "diamond" },
              { id: "budget", label: "'Budget'", tone: "result" },
              { id: "standard", label: "'Standard'", tone: "result" },
              { id: "else", label: "ELSE 'Premium'", sub: "no ELSE → NULL", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "row", to: "w1" },
              { id: "e2", from: "w1", to: "budget", label: "true" },
              { id: "e3", from: "w1", to: "w2", label: "not true" },
              { id: "e4", from: "w2", to: "standard", label: "true" },
              { id: "e5", from: "w2", to: "else", label: "not true" },
            ],
            steps: [
              { label: "Test the first WHEN", show: ["row", "w1", "e1"] },
              { label: "True: return its THEN and stop", show: ["budget", "e2"] },
              { label: "Otherwise try the next WHEN", show: ["w2", "e3", "standard", "e4"] },
              { label: "Nothing true: ELSE (or NULL)", show: ["else", "e5"] },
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
          code: "-- searched form\nCASE WHEN condition1 THEN result1\n     WHEN condition2 THEN result2\n     ELSE default\nEND\n\n-- simple form\nCASE column WHEN value1 THEN result1 ELSE default END",
          annotations: [
            { line: 2, note: "Searched: any condition per `WHEN`." },
            { line: 5, note: "Every `CASE` ends with `END`." },
            { line: 8, note: "Simple: compares one expression with each value using `=`." },
          ],
        },
        { type: "callout", tone: "warning", title: "Two rules", md: "Conditions are tested **top to bottom**; the **first true one wins**. Without `ELSE` the result is **`NULL`**." },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Price bands:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price,\n       CASE WHEN unit_price < 10 THEN 'Budget'\n            WHEN unit_price < 50 THEN 'Standard'\n            ELSE 'Premium' END AS price_band\nFROM products;",
          annotations: [{ line: 3, note: "Reached only when the first test failed, so this means 10 ≤ price < 50. Re-run: 11 Budget, 59 Standard, 7 Premium." }],
        },
        { type: "prose", md: "**Conditional aggregation (pivot):** shipped vs unshipped per employee." },
        {
          type: "code", lang: "sql",
          code: "SELECT employee_id,\n       SUM(CASE WHEN shipped_date IS NOT NULL THEN 1 ELSE 0 END) AS shipped,\n       SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END) AS pending\nFROM orders\nGROUP BY employee_id;",
          annotations: [{ line: 2, note: "Each row contributes 1 or 0 to each column: rows become counts in columns." }],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "employee_id", "shipped_date"], rows: [["1", "1", "1997-01-03"], ["2", "1", null], ["3", "1", "1997-01-09"], ["4", "3", "1997-01-10"]], highlightRows: [1], caption: "orders: 4 sample rows" },
          ],
          op: "GROUP BY employee_id · SUM(CASE ... 1 ELSE 0)",
          opLang: "sql",
          output: { type: "table", columns: ["employee_id", "shipped", "pending"], rows: [["1", "2", "1"], ["3", "1", "0"]], tone: "result" },
          caption: "Real output of the executed example below: one row per employee, one column per condition.",
        },
        {
          type: "example",
          example: {
            title: "The lesson's pivot on four sample orders",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, employee_id int, shipped_date date);\nINSERT INTO orders VALUES (1, 1, '1997-01-03'), (2, 1, NULL), (3, 1, '1997-01-09'), (4, 3, '1997-01-10');",
            code: "SELECT employee_id,\n       SUM(CASE WHEN shipped_date IS NOT NULL THEN 1 ELSE 0 END) AS shipped,\n       SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END) AS pending\nFROM orders\nGROUP BY employee_id\nORDER BY employee_id;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "shipped", "pending"], rows: [["1", "2", "1"], ["3", "1", "0"]] },
            walkthrough: [{ lines: [2, 3], md: "Employee 1: orders 1 and 3 add to `shipped`, order 2 adds to `pending`." }],
          },
        },
        { type: "margin", tone: "definition", md: "On this site's Northwind (re-run), employee 6 has 19 shipped and 3 pending; one order has no `employee_id` and forms its own NULL group." },
        { type: "prose", md: "**Custom sort order:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nORDER BY CASE WHEN country = 'USA' THEN 0 ELSE 1 END, company_name;",
          annotations: [{ line: 3, note: "USA rows sort as 0, everyone else as 1; then by name. Re-run: the 13 USA customers (Great Lakes Food Market first) come before Alfreds Futterkiste." }],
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
          type: "comparison",
          title: "Branches of different types (PGlite errors on Northwind)",
          columns: [{ title: "Error", tone: "warning" }],
          rows: [
            { label: "`CASE WHEN unit_price < 10 THEN 'cheap' ELSE unit_price END`", cells: ["`invalid input syntax for type numeric: \"cheap\"`"] },
            { label: "`CASE WHEN unit_price < 10 THEN product_name ELSE unit_price END`", cells: ["`CASE types numeric and character varying cannot be matched`"] },
          ],
          note: "All branches must share one type: cast the number (`unit_price::text`) or return text everywhere.",
        },
        {
          type: "example",
          example: {
            title: "WHEN order matters, and no ELSE means NULL",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES ('Geitost', 2.50), ('Chai', 18.00), ('Côte de Blaye', 263.50);",
            code: "SELECT product_name, unit_price,\n       CASE WHEN unit_price < 50 THEN 'Standard'\n            WHEN unit_price < 10 THEN 'Budget'\n            ELSE 'Premium' END AS wrong_order,\n       CASE WHEN unit_price < 10 THEN 'Budget'\n            WHEN unit_price < 50 THEN 'Standard'\n            ELSE 'Premium' END AS right_order,\n       CASE WHEN unit_price < 10 THEN 'Budget' END AS no_else\nFROM products\nORDER BY unit_price;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "wrong_order", "right_order", "no_else"], rows: [["Geitost", "2.50", "Standard", "Budget", "Budget"], ["Chai", "18.00", "Standard", "Standard", null], ["Côte de Blaye", "263.50", "Premium", "Premium", null]] },
            walkthrough: [
              { lines: [2, 3], md: "2.50 is also < 50, so the wider test wins first and `'Budget'` is never reached. Put the narrowest condition first." },
              { lines: [8, 8], md: "No `ELSE`: rows that match no `WHEN` get NULL." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Syntax error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "CASE WHEN unit_price < 10 THEN 'Budget' ELSE 'Other' AS band" }] },
          right: { title: "Close it", tone: "result", blocks: [{ type: "code", lang: "sql", code: "CASE WHEN unit_price < 10 THEN 'Budget' ELSE 'Other' END AS band" }] },
          verdict: "Forgetting `END`. PGlite: `syntax error at or near \"AS\"`.",
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/case](/learn/case) first." },
        { type: "steps", items: [{ title: "1. Stock level: Low (< 20), Medium (< 50), High." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, CASE WHEN units_in_stock < 20 THEN 'Low' WHEN units_in_stock < 50 THEN 'Medium' ELSE 'High' END AS stock_level FROM products;", caption: "Solution (from the lesson). Re-run: 29 Medium, 48 High; no product is Low on this site's data (lowest stock is 21)." },
        { type: "steps", items: [{ title: "2. Late and on-time orders per shipper." }] },
        { type: "code", lang: "sql", code: "SELECT ship_via, SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END) AS late, SUM(CASE WHEN shipped_date <= required_date THEN 1 ELSE 0 END) AS on_time FROM orders GROUP BY ship_via;", caption: "Solution (from the lesson). Re-run: shipper 1: 3 late / 26 on time, 2: 2 / 26, 3: 3 / 25. Unshipped orders (NULL `shipped_date`) fall into neither column." },
        { type: "steps", items: [{ title: "3. Products per price band." }] },
        { type: "code", lang: "sql", code: "SELECT CASE WHEN unit_price < 10 THEN 'Budget' WHEN unit_price < 50 THEN 'Standard' ELSE 'Premium' END AS price_band, COUNT(*) AS product_count FROM products GROUP BY 1;", caption: "Solution (from the lesson). Re-run: Budget 11, Standard 59, Premium 7. `GROUP BY 1` groups by the first output column." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Contact directory with type label](/questions/q82-contact-directory-with-type-label), [Customer revenue quartiles](/questions/q155-customer-revenue-quartiles), [Late shipments with days late](/questions/q161-late-shipments-with-days-late).",
            "**Concept guides:** [Conditional aggregation (pivot)](/concepts/conditional-aggregation-pivot), [Pivot rows to columns](/concepts/pivot-rows-to-columns).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`CASE` returns a value: use it in `SELECT`, `WHERE`, `ORDER BY` and inside aggregates.",
    "`WHEN`s are tested top to bottom; the first true one wins, so put the narrowest first.",
    "No `ELSE` → NULL.",
    "`SUM(CASE WHEN ... THEN 1 ELSE 0 END)` turns rows into per-condition counts (a pivot).",
    "All branches must have one type, and every `CASE` needs its `END`.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
