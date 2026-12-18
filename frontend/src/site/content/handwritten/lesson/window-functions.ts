import { defineHandwrittenNote } from "../../../lib/dual/types";

const PROD_SETUP =
  "CREATE TABLE products (product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO products VALUES ('Côte de Blaye', 1, 263.50), ('Ipoh Coffee', 1, 46.00), ('Chai', 1, 18.00), ('Steeleye Stout', 1, 18.00), ('Outback Lager', 1, 15.00), ('Vegie-spread', 2, 43.90), ('Aniseed Syrup', 2, 10.00);";

/** Handwritten counterpart of content/lessons/14-window-functions.md (/learn/window-functions). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:window-functions",
  sourceHash: "8be25026b778",
  title: "Window functions: per-row answers over related rows",
  summary: "A window function computes a value for each row from a set of related rows (the window) without collapsing them like GROUP BY: PARTITION BY picks the rows, ORDER BY orders them, and a frame narrows them further.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/14-window-functions.md in full; all 8 printed fences verbatim; every heading covered; the 3 function families listed as printed. PGlite gate re-ran 4 examples: match. Re-run on site Northwind: the 7 PROD_SETUP rows equal the site's products; category-1 RANK table (Chang 19.00 rank 3, four ties at 18.00 rank 4, Outback Lager rank 8) matches; running total 12 months, 5217.41 to 138319.80 = SUM of all order_details revenue; ALFKI LAG 10248 NULL, 10339 585 days; WHERE RANK() error text `window functions are not allowed in WHERE` matches; freight 129.69, 139.57, 198.20; Chai 18.00 vs Beverages avg 37.98. Frame and tie explanations are correct.", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 9 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: keep every row",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Window function", md: "Computes a value **for each row** using a set of related rows (**the window**) **without collapsing them** like `GROUP BY` does." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Côte de Blaye", "1", "263.50"], ["Ipoh Coffee", "1", "46.00"], ["Chai", "1", "18.00"], ["Steeleye Stout", "1", "18.00"], ["Outback Lager", "1", "15.00"], ["Vegie-spread", "2", "43.90"], ["Aniseed Syrup", "2", "10.00"]], caption: "products: 7 sample rows" }],
          op: "SUM(unit_price) OVER (PARTITION BY category_id)",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "unit_price", "category_total"], rows: [["Côte de Blaye", "263.50", "360.50"], ["Ipoh Coffee", "46.00", "360.50"], ["Chai", "18.00", "360.50"], ["Steeleye Stout", "18.00", "360.50"], ["Outback Lager", "15.00", "360.50"], ["Vegie-spread", "43.90", "53.90"], ["Aniseed Syrup", "10.00", "53.90"]], highlightCols: [2], tone: "result" },
          caption: "Real output of the executed example below: 7 rows in, 7 rows out. `GROUP BY category_id` would return 2 rows; the window puts each category's total next to every one of its rows.",
        },
        {
          type: "example",
          example: {
            title: "An aggregate as a window",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT product_name, unit_price,\n       SUM(unit_price) OVER (PARTITION BY category_id) AS category_total\nFROM products\nORDER BY category_id, unit_price DESC, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "category_total"], rows: [["Côte de Blaye", "263.50", "360.50"], ["Ipoh Coffee", "46.00", "360.50"], ["Chai", "18.00", "360.50"], ["Steeleye Stout", "18.00", "360.50"], ["Outback Lager", "15.00", "360.50"], ["Vegie-spread", "43.90", "53.90"], ["Aniseed Syrup", "10.00", "53.90"]] },
            walkthrough: [{ lines: [2, 2], md: "The window = the rows with the same `category_id`; each row sees its category's sum (263.50 + 46 + 18 + 18 + 15 = 360.50)." }],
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
          code: "function(...) OVER (\n    [PARTITION BY grp]\n    [ORDER BY col]\n    [ROWS BETWEEN n PRECEDING AND CURRENT ROW]\n)",
          annotations: [
            { line: 2, note: "Splits rows into independent windows (like groups, but rows are kept). Omit it: one window = all rows." },
            { line: 3, note: "Orders rows inside each window: needed for ranks, `LAG`/`LEAD` and running totals." },
            { line: 4, note: "The **frame**: which rows around the current one an aggregate sees." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From all rows to one row's window",
            desc: "PARTITION BY keeps only the rows that share the current row's group. ORDER BY sorts them. The frame then narrows them to a range around the current row, such as everything from the first row up to the current one for a running total. The function is computed over that frame and written on the current row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "all", label: "all result rows", shape: "db" },
              { id: "part", label: "PARTITION BY", sub: "same group as this row", tone: "definition" },
              { id: "ord", label: "ORDER BY", sub: "order inside it" },
              { id: "frame", label: "frame", sub: "e.g. first row → this row", tone: "advanced" },
              { id: "val", label: "value on this row", sub: "row is kept", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "all", to: "part" },
              { id: "e2", from: "part", to: "ord" },
              { id: "e3", from: "ord", to: "frame" },
              { id: "e4", from: "frame", to: "val", label: "function()" },
            ],
            steps: [
              { label: "Pick the rows of this row's partition", show: ["all", "part", "e1"] },
              { label: "Order them", show: ["ord", "e2"] },
              { label: "Narrow to the frame", show: ["frame", "e3"] },
              { label: "Compute and attach to the row", show: ["val", "e4"] },
            ],
          },
        },
        {
          type: "comparison",
          title: "The function families",
          columns: [{ title: "Functions", tone: "definition" }],
          rows: [
            { label: "Ranking", cells: ["`ROW_NUMBER()`, `RANK()`, `DENSE_RANK()`, `NTILE(n)`, `PERCENT_RANK()`"] },
            { label: "Offset", cells: ["`LAG(x)`, `LEAD(x)`, `FIRST_VALUE(x)`, `LAST_VALUE(x)`"] },
            { label: "Aggregates as windows", cells: ["`SUM(x) OVER (...)`, `AVG(x) OVER (...)`"] },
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
        { type: "prose", md: "**Rank products by price within each category:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT category_id, product_name, unit_price,\n       RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank\nFROM products;",
          annotations: [{ line: 2, note: "Ranks restart at 1 in every category. Tied prices share a rank and the next rank is skipped." }],
        },
        { type: "table", columns: ["category_id", "product_name", "unit_price", "price_rank"], rows: [["1", "Côte de Blaye", "263.50", "1"], ["1", "Ipoh Coffee", "46.00", "2"], ["1", "Chang", "19.00", "3"], ["1", "Chai", "18.00", "4"], ["1", "Chartreuse verte", "18.00", "4"], ["1", "Lakkalikööri", "18.00", "4"], ["1", "Steeleye Stout", "18.00", "4"], ["1", "Outback Lager", "15.00", "8"]], highlightRows: [3, 4, 5, 6, 7], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: the top 8 of category 1. Four products tie at 18.00 (rank 4), so the next rank is 8. Ties listed by name here; the query itself does not order them." },
        { type: "prose", md: "**Running total of monthly revenue:**" },
        {
          type: "code", lang: "sql",
          code: "WITH monthly AS (\n    SELECT DATE_TRUNC('month', o.order_date)::date AS month,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT month, ROUND(revenue::numeric, 2) AS revenue,\n       ROUND(SUM(revenue) OVER (ORDER BY month)::numeric, 2) AS running_total\nFROM monthly\nORDER BY month;",
          annotations: [
            { line: 6, note: "First collapse to one row per month (12 rows on this site's data)." },
            { line: 9, note: "`ORDER BY` in `OVER` with no frame: the sum of every month up to and including this one." },
          ],
        },
        { type: "table", columns: ["month", "revenue", "running_total"], rows: [["1996-01-01", "5217.41", "5217.41"], ["1996-04-01", "18574.06", "23791.47"], ["1996-07-01", "19336.35", "43127.82"], ["…", "…", "…"], ["1998-12-01", "18476.96", "138319.80"]], tone: "result", caption: "Re-run in PGlite: 12 months. The final running total, 138319.80, equals the all-time revenue from the Aggregates lesson." },
        { type: "prose", md: "**Gap between a customer's consecutive orders:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT customer_id, order_id, order_date,\n       order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS days_since_prev\nFROM orders;",
          annotations: [{ line: 2, note: "`LAG` = the previous row's value in the same customer's ordered window; NULL on a customer's first order. Re-run: ALFKI 10248 (1996-01-01) → NULL, 10339 (1997-08-08) → 585 days." }],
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
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE RANK() OVER (ORDER BY unit_price DESC) <= 3" }] },
          right: { title: "Filter outside", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WITH ranked AS (...) SELECT ... FROM ranked WHERE price_rank <= 3" }] },
          verdict: "Windows run after `WHERE`. PGlite: `window functions are not allowed in WHERE`. Wrap the query in a CTE and filter outside.",
        },
        {
          type: "example",
          example: {
            title: "Top product per category: rank inside, filter outside",
            lang: "sql",
            setup: PROD_SETUP,
            code: "WITH ranked AS (\n    SELECT category_id, product_name, unit_price,\n           RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank\n    FROM products\n)\nSELECT category_id, product_name, unit_price\nFROM ranked\nWHERE price_rank = 1\nORDER BY category_id;",
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price"], rows: [["1", "Côte de Blaye", "263.50"], ["2", "Vegie-spread", "43.90"]] },
            walkthrough: [{ lines: [8, 8], md: "By now `price_rank` is an ordinary column of `ranked`, so `WHERE` can use it." }],
          },
        },
        {
          type: "example",
          example: {
            title: "LAG, and LAST_VALUE with the default frame vs the full frame",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO orders VALUES (10248, 'ALFKI', '1996-01-01'), (10339, 'ALFKI', '1997-08-08'), (10400, 'ALFKI', '1997-09-01');",
            code: "SELECT order_id, order_date,\n       order_date - LAG(order_date) OVER (ORDER BY order_date) AS days_since_prev,\n       LAST_VALUE(order_date) OVER (ORDER BY order_date) AS last_default,\n       LAST_VALUE(order_date) OVER (ORDER BY order_date\n           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_full\nFROM orders\nORDER BY order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "order_date", "days_since_prev", "last_default", "last_full"], rows: [["10248", "1996-01-01", null, "1996-01-01", "1997-09-01"], ["10339", "1997-08-08", "585", "1997-08-08", "1997-09-01"], ["10400", "1997-09-01", "24", "1997-09-01", "1997-09-01"]] },
            walkthrough: [
              { lines: [3, 3], md: "The default frame ends at the current row (and its ties), so `LAST_VALUE` just returns the current row's date." },
              { lines: [4, 5], md: "Extend the frame to the whole window to get the real last date." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Ties: ROW_NUMBER vs RANK vs DENSE_RANK",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT product_name, unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_name) AS row_number,\n       RANK()       OVER (ORDER BY unit_price DESC) AS rank,\n       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rank\nFROM products\nWHERE category_id = 1\nORDER BY unit_price DESC, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "row_number", "rank", "dense_rank"], rows: [["Côte de Blaye", "263.50", "1", "1", "1"], ["Ipoh Coffee", "46.00", "2", "2", "2"], ["Chai", "18.00", "3", "3", "3"], ["Steeleye Stout", "18.00", "4", "3", "3"], ["Outback Lager", "15.00", "5", "5", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROW_NUMBER` always gives distinct numbers; which tied row gets 3 is arbitrary **unless** a tie-breaker (`product_name`) is added." },
              { lines: [3, 4], md: "`RANK` shares 3 and skips to 5; `DENSE_RANK` shares 3 and continues with 4." },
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
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. Try them at [/learn/window-functions](/learn/window-functions) first." },
        { type: "steps", items: [{ title: "1. Number products per category, priciest first (tie-break: name)." }] },
        { type: "code", lang: "sql", code: "SELECT category_id, product_name, unit_price, ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC, product_name) AS rn FROM products ORDER BY category_id, rn;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "2. The most expensive product per category with ROW_NUMBER." }] },
        { type: "code", lang: "sql", code: "WITH r AS (SELECT category_id, product_name, unit_price, ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC, product_name) AS rn FROM products) SELECT category_id, product_name, unit_price FROM r WHERE rn = 1 ORDER BY category_id;", caption: "Solution (from the lesson). Rank inside the CTE, filter outside." },
        { type: "steps", items: [{ title: "3. Running total of freight by order_id." }] },
        { type: "code", lang: "sql", code: "SELECT order_id, freight, SUM(freight) OVER (ORDER BY order_id) AS running_freight FROM orders ORDER BY order_id;", caption: "Solution (from the lesson). Re-run: 129.69, 139.57, 198.20, ..." },
        { type: "steps", items: [{ title: "4. Each product's price next to its category average." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, category_id, unit_price, ROUND(AVG(unit_price) OVER (PARTITION BY category_id), 2) AS avg_price FROM products;", caption: "Solution (from the lesson). Re-run: Chai 18.00 next to 37.98 (Beverages)." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [RANK vs DENSE_RANK on product prices](/questions/q148-rank-vs-dense-rank-product-prices), [Top 3 products by revenue per category](/questions/q149-top-3-products-by-revenue-per-category), [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue), [Month-over-month revenue change](/questions/q152-month-over-month-revenue-change), [Customer share of total revenue](/questions/q154-customer-share-of-total-revenue).",
            "**Concept guides:** [Window functions](/concepts/window-functions), [RANK vs DENSE_RANK vs ROW_NUMBER](/concepts/rank-vs-dense-rank-vs-row-number), [Running total](/concepts/running-total), [LAG and LEAD](/concepts/lag-and-lead), [Top N per group](/concepts/top-n-per-group).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "A window function adds a value to every row; `GROUP BY` collapses rows, a window keeps them.",
    "`PARTITION BY` = which rows; `ORDER BY` = their order; the frame = how many of them.",
    "`SUM(x) OVER (ORDER BY ...)` is a running total; `LAG` / `LEAD` read neighbouring rows.",
    "Windows run after `WHERE`: rank in a CTE, filter outside.",
    "`LAST_VALUE` needs `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.",
    "Add a tie-breaker to `ROW_NUMBER`'s `ORDER BY`.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 6, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
