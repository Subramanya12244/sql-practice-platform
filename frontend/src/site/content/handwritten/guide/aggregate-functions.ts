import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/aggregate-functions.md (/concepts/aggregate-functions). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:aggregate-functions",
  sourceHash: "79d7bcd18844",
  title: "Aggregate functions: many rows in, one value out",
  summary: "SUM, COUNT, AVG, MIN and MAX collapse many rows into one value per table or per group; NULL handling and the grain of the input rows decide what that value means.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. Read side by side: syntax and both source code blocks verbatim; every NULL/grain rule, mistake, table row and interview answer matches. Re-ran the revenue-by-category query on northwind.sql in PGlite: the printed rows (Beverages 29335.52/31/9248.85 etc.) are the real top 3; the note labels them illustrative as the source does. All 5 new pglite examples verified by handwrittenNotes.test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Aggregate function", md: "Takes **many rows** and returns **one value**: a total, a count, an average, a minimum or a maximum. Alone it summarizes the **whole table**; with `GROUP BY` it summarizes **each group**." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["id", "region", "amount"], rows: [[1, "East", 100], [2, "East", null], [3, "West", 50], [4, "West", 50], [5, null, null]], highlightRows: [1, 4], caption: "sales: 5 rows, 2 NULL amounts" },
          ],
          op: "COUNT(*), COUNT(amount), COUNT(DISTINCT amount), SUM, AVG, MIN, MAX",
          opLang: "sql",
          output: { type: "table", columns: ["all_rows", "non_null", "distinct_vals", "total", "avg_amount", "low", "high"], rows: [["5", "3", "2", "200", "66.67", "50", "100"]], tone: "result" },
          caption: "Real result of the example below (PGlite): `COUNT(*)` counts all 5 rows; every other aggregate skips the NULL amounts, so `AVG` = 200 / 3, not 200 / 5.",
        },
        {
          type: "example",
          example: {
            title: "Five aggregates over one column with NULLs",
            lang: "sql",
            setup: "CREATE TABLE sales (id int, region text, amount numeric);\nINSERT INTO sales VALUES (1, 'East', 100), (2, 'East', NULL), (3, 'West', 50), (4, 'West', 50), (5, NULL, NULL);",
            code: "SELECT COUNT(*)               AS all_rows,\n       COUNT(amount)          AS non_null,\n       COUNT(DISTINCT amount) AS distinct_vals,\n       SUM(amount)            AS total,\n       ROUND(AVG(amount), 2)  AS avg_amount,\n       MIN(amount)            AS low,\n       MAX(amount)            AS high\nFROM sales;",
            run: "pglite",
            output: { kind: "table", columns: ["all_rows", "non_null", "distinct_vals", "total", "avg_amount", "low", "high"], rows: [["5", "3", "2", "200", "66.67", "50", "100"]] },
            walkthrough: [
              { lines: [1, 1], md: "`COUNT(*)` counts rows, even row 5 where everything is NULL." },
              { lines: [2, 3], md: "`COUNT(amount)` counts the 3 non-NULL values; `DISTINCT` collapses the two 50s into one." },
              { lines: [4, 5], md: "`SUM` and `AVG` ignore NULLs: 100 + 50 + 50 = 200, averaged over 3 values." },
              { lines: [6, 7], md: "`MIN` / `MAX` also skip NULLs." },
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
          code: "SELECT SUM(expr), COUNT(*), COUNT(expr), COUNT(DISTINCT expr),\n       AVG(expr), MIN(expr), MAX(expr)\nFROM some_table\n[WHERE ...]\n[GROUP BY ...];\n\n-- PostgreSQL also supports a per-aggregate filter:\nSELECT COUNT(*) FILTER (WHERE condition) FROM some_table;",
          annotations: [
            { line: 1, note: "`COUNT(*)` = rows · `COUNT(expr)` = non-NULL values · `COUNT(DISTINCT expr)` = unique non-NULL values." },
            { line: 4, note: "`WHERE` removes rows **before** they are aggregated." },
            { line: 5, note: "Without `GROUP BY`: one result row for the whole table." },
            { line: 8, note: "`FILTER` aggregates only the rows that pass its condition, per aggregate.", tone: "advanced" },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "SUM / AVG", md: "Total / mean of the non-NULL inputs.", tone: "definition" },
            { term: "COUNT", md: "`*` rows, `col` non-NULL values, `DISTINCT col` unique non-NULL values.", tone: "definition" },
            { term: "MIN / MAX", md: "Smallest / largest; works on numbers, dates and text. `MAX(order_date)` = latest order.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: revenue by category",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for each category, what is total net revenue, the number of distinct orders, and the largest single line-item value?" },
        {
          type: "er",
          columns: "all",
          focus: ["order_details"],
          tables: [
            { name: "categories", columns: [{ name: "category_id", type: "integer", pk: true }, { name: "category_name", type: "varchar(50)" }] },
            { name: "products", columns: [{ name: "product_id", type: "integer", pk: true }, { name: "category_id", type: "integer", fk: { table: "categories", column: "category_id" } }, { name: "unit_price", type: "numeric(10,2)" }], note: "current catalog price" },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }, { name: "unit_price", type: "numeric(10,2)" }, { name: "quantity", type: "integer" }, { name: "discount", type: "numeric" }], note: "price at the time of sale" },
          ],
          relations: [
            { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" } },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" } },
          ],
          caption: "Two `unit_price` columns: revenue must use `order_details.unit_price`, the price at the time of sale.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Join down to line items, then collapse each category to one row",
            desc: "categories joined to products joined to order_details gives one row per line item; GROUP BY category_name groups them; SUM, COUNT DISTINCT and MAX produce one row per category; ORDER BY sorts by revenue.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "join", label: "categories ⋈ products ⋈ order_details", sub: "1 row = 1 line item", shape: "db" },
              { id: "grp", label: "GROUP BY category_name", sub: "one bucket per category", tone: "definition" },
              { id: "agg", label: "SUM · COUNT(DISTINCT) · MAX", sub: "1 row per category", tone: "advanced" },
              { id: "out", label: "ORDER BY revenue DESC", sub: "result", tone: "result" },
            ],
            edges: [
              { from: "join", to: "grp" },
              { from: "grp", to: "agg", label: "many lines → 1 value" },
              { from: "agg", to: "out" },
            ],
            steps: [
              { label: "Join to the line-item grain", show: ["join"] },
              { label: "Bucket the lines by category", show: ["grp"] },
              { label: "Aggregate each bucket, then sort", show: ["agg", "out"] },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "SELECT cat.category_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue,\n       COUNT(DISTINCT od.order_id)                                            AS orders,\n       ROUND(MAX(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS biggest_line\nFROM categories cat\nJOIN products p       ON p.category_id = cat.category_id\nJOIN order_details od ON od.product_id = p.product_id\nGROUP BY cat.category_name\nORDER BY revenue DESC;",
          annotations: [
            { line: 2, note: "Net line revenue = price × qty × (1 − discount), summed per category." },
            { line: 3, note: "`DISTINCT`: an order with 3 lines in one category counts once." },
            { line: 4, note: "`MAX` of the same expression = biggest single line." },
            { line: 7, note: "After this join, 1 row = 1 line item (the grain)." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["category_name", "revenue", "orders", "biggest_line"], rows: [["Beverages", "29335.53", 31, "9248.85"], ["Confections", "20511.84", 42, "1701.00"], ["Meat/Poultry", "18705.28", 18, "3342.33"]] },
        { type: "margin", tone: "warning", md: "`products.unit_price` is today's catalog price, which may have changed since the order." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: NULLs and grain",
      kicker: "4",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "What each aggregate does with NULLs and empty input",
          columns: [{ title: "Counts / uses" }, { title: "All inputs NULL or no rows", tone: "warning" }],
          rows: [
            { label: "SUM / AVG", cells: ["Non-NULL values only", "**NULL**, not 0"] },
            { label: "COUNT(*)", cells: ["Every row, even all-NULL rows", "0 for no rows"] },
            { label: "COUNT(col)", cells: ["Non-NULL values", "0"] },
            { label: "COUNT(DISTINCT col)", cells: ["Unique non-NULL values", "0"] },
            { label: "MIN / MAX", cells: ["Non-NULL numbers, dates, text", "NULL"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "No matching rows: SUM is NULL, COUNT is 0",
            lang: "sql",
            setup: "CREATE TABLE sales (id int, region text, amount numeric);\nINSERT INTO sales VALUES (1, 'East', 100), (2, 'East', NULL), (3, 'West', 50), (4, 'West', 50), (5, NULL, NULL);",
            code: "SELECT COUNT(*)                AS all_rows,\n       COUNT(amount)           AS non_null,\n       SUM(amount)             AS total,\n       COALESCE(SUM(amount), 0) AS total_or_zero\nFROM sales\nWHERE region = 'North';",
            run: "pglite",
            output: { kind: "table", columns: ["all_rows", "non_null", "total", "total_or_zero"], rows: [["0", "0", null, "0"]] },
            walkthrough: [
              { lines: [6, 6], md: "No row has region 'North', so the aggregates see an empty input." },
              { lines: [1, 3], md: "Counts return 0; `SUM` returns NULL." },
              { lines: [4, 4], md: "`COALESCE` turns the NULL into 0 when 0 is the answer you want." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Grain matters", md: "An aggregate's meaning depends on **what one input row represents**. After joining `orders` to `order_details`, one row = one **line item**, so `COUNT(*)` counts lines, not orders." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "line_value"], rows: [[1, 10], [1, 10], [1, 10], [2, 90]], caption: "order_details: 1 row = 1 line" },
          ],
          op: "SUM(line_value) GROUP BY order_id",
          opLang: "sql",
          output: { type: "table", columns: ["order_id", "order_value"], rows: [[1, 30], [2, 90]], tone: "result", caption: "order_totals: 1 row = 1 order" },
          caption: "AVG over the 4 lines = **30.00** (average line item); AVG over the 2 order totals = **60.00** (average order value). Same data as the executed example below.",
        },
        { type: "prose", md: "**Average order value**, the classic grain trap: total each order first, then average those totals." },
        {
          type: "code", lang: "sql",
          code: "WITH order_totals AS (\n    SELECT o.order_id, o.customer_id,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS order_value\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY o.order_id, o.customer_id\n)\nSELECT customer_id, ROUND(AVG(order_value)::numeric, 2) AS avg_order_value\nFROM order_totals\nGROUP BY customer_id\nORDER BY avg_order_value DESC;",
          annotations: [
            { line: 1, note: "Step 1: change the grain from line item to order." },
            { line: 6, note: "One row per order." },
            { line: 8, note: "Step 2: average the order totals, per customer." },
          ],
        },
        { type: "margin", tone: "warning", md: "`AVG(od.unit_price * od.quantity * (1 - od.discount))` straight on the join averages **line items** and understates order value." },
        {
          type: "example",
          example: {
            title: "Line-item average vs order average on the same rows",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, 'ALFKI');\nINSERT INTO order_details VALUES (1, 11, 10, 1, 0), (1, 12, 10, 1, 0), (1, 13, 10, 1, 0), (2, 14, 90, 1, 0);",
            code: "SELECT COUNT(*)                   AS line_rows,\n       COUNT(DISTINCT o.order_id) AS orders,\n       ROUND(AVG(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS avg_line_value,\n       (SELECT ROUND(AVG(order_value)::numeric, 2)\n        FROM (SELECT order_id, SUM(unit_price * quantity * (1 - discount)) AS order_value\n              FROM order_details GROUP BY order_id) t) AS avg_order_value\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["line_rows", "orders", "avg_line_value", "avg_order_value"], rows: [["4", "2", "30.00", "60.00"]] },
            walkthrough: [
              { lines: [7, 8], md: "The join fans 2 orders out to 4 line rows." },
              { lines: [1, 2], md: "`COUNT(*)` = 4 lines; `COUNT(DISTINCT order_id)` = 2 orders." },
              { lines: [3, 3], md: "Averaging on the join: (10 + 10 + 10 + 90) / 4 = 30." },
              { lines: [4, 6], md: "Total per order first (30 and 90), then average: 60." },
            ],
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
          type: "compare",
          left: { title: "Wrong grain", tone: "warning", blocks: [{ type: "prose", md: "`AVG` of line-item revenue straight on `order_details`." }] },
          right: { title: "Right grain", tone: "result", blocks: [{ type: "prose", md: "`SUM` per order in a CTE, then `AVG` of the order totals." }] },
          verdict: "A recorded mistake on this site's Q40. Ask **\"one row = what?\"** before calling `AVG`.",
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(o.order_id)" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(DISTINCT o.order_id)" }] },
          verdict: "After joining `order_details`, each order appears once per line: a fan-out join inflates plain counts.",
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SUM(...)  -- NULL when a LEFT JOIN finds no matches" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COALESCE(SUM(...), 0)" }] },
          verdict: "Do not expect `SUM` to return 0 for no rows.",
        },
        {
          type: "compare",
          left: { title: "Truncates", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SUM(quantity) / COUNT(*)" }] },
          right: { title: "Keeps decimals", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SUM(quantity)::numeric / COUNT(*)" }] },
          verdict: "Integer ÷ integer is integer division in PostgreSQL.",
        },
        {
          type: "example",
          example: {
            title: "Integer division truncates; a numeric cast does not",
            lang: "sql",
            code: "SELECT 7 / 2 AS int_division, 7::numeric / 2 AS numeric_division;",
            run: "pglite",
            output: { kind: "table", columns: ["int_division", "numeric_division"], rows: [["3", "3.5000000000000000"]] },
            walkthrough: [{ lines: [1, 1], md: "Both operands integer → 3. Cast one side to `numeric` → 3.5." }],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Catalog price for history**: `products.unit_price` may have changed since the order. Use `order_details.unit_price`.",
            "**Rounding a `real` value**: `discount` is `numeric(4,2)`, so the revenue expression is already `numeric`. A `real` or `double precision` expression is different: `ROUND(x, 2)` needs `numeric`, so cast with `::numeric` first.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Goal → tool",
          columns: [{ title: "Tool", tone: "result" }],
          rows: [
            { label: "One total for the whole table", cells: ["Aggregate without `GROUP BY`"] },
            { label: "One total per group", cells: ["Aggregate + `GROUP BY`"] },
            { label: "Total shown beside each detail row", cells: ["Window aggregate: `SUM(...) OVER (PARTITION BY ...)`"] },
            { label: "Conditional counts in one pass", cells: ["`COUNT(*) FILTER (WHERE ...)` or `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`"] },
            { label: "Breadth (how many different things)", cells: ["`COUNT(DISTINCT ...)`"] },
            { label: "Volume (how much)", cells: ["`SUM` / `COUNT(*)`"] },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Do aggregate functions ignore NULL values?",
        "What is the difference between COUNT(col) and COUNT(DISTINCT col)?",
        "How do you calculate average order value correctly?",
        "Can you nest aggregate functions in SQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Do aggregates ignore NULLs?", md: "Yes, all standard aggregates except `COUNT(*)` skip NULLs; `COUNT(*)` counts rows regardless of content. All inputs NULL: `SUM`, `AVG`, `MIN`, `MAX` return NULL, `COUNT(col)` returns 0." },
            { title: "COUNT(col) vs COUNT(DISTINCT col)?", md: "`COUNT(col)` counts every non-NULL value, repeats included; `COUNT(DISTINCT col)` counts each unique non-NULL value once. Use the distinct form for breadth, e.g. how many different categories a customer bought from." },
            { title: "Average order value, correctly?", md: "Sum line items to one total per order, then `AVG` those totals. Averaging `order_details` rows gives the average **line-item** value, a different metric." },
            { title: "Can you nest aggregates?", md: "Not directly: `AVG(SUM(x))` is an error in PostgreSQL. Compute the inner aggregate in a CTE or subquery, then aggregate it. `AVG(SUM(x)) OVER ()` is allowed because the window runs **after** grouping." },
          ],
        },
        {
          type: "example",
          example: {
            title: "AVG(SUM(x)) OVER (): the window runs after GROUP BY",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, amount numeric);\nINSERT INTO orders VALUES (1, 'A', 30), (2, 'A', 90), (3, 'B', 40), (4, 'C', 20), (5, 'C', 20);",
            code: "SELECT customer_id,\n       SUM(amount)                       AS total,\n       ROUND(AVG(SUM(amount)) OVER (), 2) AS avg_of_totals\nFROM orders\nGROUP BY customer_id\nORDER BY customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "total", "avg_of_totals"], rows: [["A", "120", "66.67"], ["B", "40", "66.67"], ["C", "40", "66.67"]] },
            walkthrough: [
              { lines: [2, 2], md: "`GROUP BY` produces one total per customer: 120, 40, 40." },
              { lines: [3, 3], md: "The window `AVG` then averages those grouped totals: 200 / 3." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "Aggregates collapse many rows to one value: per table, or per group with `GROUP BY`.",
    "Every aggregate except `COUNT(*)` skips NULLs; `SUM`/`AVG` of nothing is NULL, so wrap with `COALESCE(..., 0)`.",
    "Ask \"one row = what?\" first: after a fan-out join, count with `COUNT(DISTINCT ...)`.",
    "Average order value: total per order in a CTE, then `AVG` the totals.",
    "Use `order_details.unit_price` for history; cast to `numeric` for ratios and `ROUND`.",
    "No `AVG(SUM(x))`: use a CTE, or `AVG(SUM(x)) OVER ()`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
