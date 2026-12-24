import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d050.md (Daily day 50). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d050",
  sourceHash: "d06f2581dc7a",
  title: "Day 50: Ranking and top N per group",
  summary: "ORDER BY inside OVER gives a window an order, so ROW_NUMBER, RANK and DENSE_RANK can number rows inside each partition; they differ only on ties, a unique tie-breaker makes ROW_NUMBER repeatable, and top N per group is written by ranking in a subquery or CTE and filtering on the rank outside.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC07", notes: ["Content: passed. Read side by side with d050.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: every supplier has 2 or 3 products (77 rows, 29 suppliers; RANK version 0 suppliers over 3), so the revision check is trivially true as the outputNote says; a FROM subquery without alias runs on PG 18.6 (callout correct, alias still recommended); `window functions are not allowed in WHERE` exact. Transform 30/20/20/10 and Example 2 tie dataframe match the outputs.", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 15 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Number rows inside each group with `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`.",
          "Choose between `ROW_NUMBER`, `RANK` and `DENSE_RANK` by predicting what each does with ties.",
          "Write the top N per group pattern: rank in a subquery or CTE, then filter on the rank.",
          "Add a tie-breaker column to make a ranking deterministic.",
        ] },
      ],
    },
    {
      id: "ordering-inside-a-window",
      heading: "Ordering inside a window",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Ordering inside a window"],
      blocks: [
        { type: "prose", md: "On day 49 every `OVER` had at most a `PARTITION BY`, and the function ignored row order. Ranking needs an order: \"first\", \"second\" and \"third\" only mean something relative to a sort. You give it with `ORDER BY` **inside** the `OVER` parentheses." },
        { type: "code", lang: "sql", code: "ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC)", caption: "Read it as: split by category, sort each category by price high to low, number the rows in that order." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What ORDER BY inside OVER controls",
            desc: "The rows of products are split into partitions by category_id. Inside each partition the rows are sorted by unit_price descending, and ROW_NUMBER numbers them 1, 2, 3 in that order, restarting in every partition. The ORDER BY inside OVER only drives this calculation. A separate ORDER BY at the end of the query decides the order in which the result rows are shown.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "products rows", shape: "db" },
              { id: "part", label: "PARTITION BY", sub: "one group per category" },
              { id: "sort", label: "ORDER BY in OVER", sub: "sort inside each group", tone: "definition" },
              { id: "num", label: "ROW_NUMBER()", sub: "1, 2, 3 per group", tone: "result" },
              { id: "outer", label: "outer ORDER BY", sub: "sorts the output", tone: "warning" },
            ],
            edges: [
              { from: "rows", to: "part" },
              { from: "part", to: "sort" },
              { from: "sort", to: "num" },
              { from: "num", to: "outer", label: "separate step", style: "dashed" },
            ],
            caption: "The `ORDER BY` inside `OVER` does **not** sort the final result. To control the output order, still write a normal `ORDER BY` at the end.",
          },
        },
      ],
    },
    {
      id: "three-ranking-functions",
      heading: "Three ranking functions",
      kicker: "3",
      layout: "wide",
      covers: ["Three ranking functions"],
      blocks: [
        { type: "callout", tone: "definition", title: "Tie", md: "Rows that have **equal values** in the window's `ORDER BY` column. All three functions give each row a position inside its partition; they differ only in how they treat ties. With no ties, all three return the same numbers." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["item", "price"], rows: [["a", 30], ["b", 20], ["c", 20], ["d", 10]], caption: "prices 30, 20, 20, 10" }],
          op: "ORDER BY price DESC",
          opLang: "sql",
          output: { type: "table", columns: ["price", "row_num", "rnk", "dense_rnk"], rows: [[30, 1, 1, 1], [20, 2, 2, 2], [20, 3, 2, 2], [10, 4, 4, 3]], highlightRows: [1, 2], tone: "result" },
          caption: "The lesson's short example, run in PGlite below. `ROW_NUMBER` still counts 1, 2, 3, 4; `RANK` repeats 2 and **skips** 3; `DENSE_RANK` repeats 2 and continues with 3.",
        },
        {
          type: "example",
          example: {
            title: "30, 20, 20, 10 under the three functions",
            lang: "sql",
            setup: "CREATE TABLE scores (item TEXT PRIMARY KEY, price INTEGER);\nINSERT INTO scores VALUES ('a', 30), ('b', 20), ('c', 20), ('d', 10);",
            code: "SELECT item, price,\n       ROW_NUMBER() OVER (ORDER BY price DESC, item) AS row_num,\n       RANK()       OVER (ORDER BY price DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY price DESC) AS dense_rnk\nFROM scores\nORDER BY row_num;",
            run: "pglite",
            output: { kind: "table", columns: ["item", "price", "row_num", "rnk", "dense_rnk"], rows: [["a", "30", "1", "1", "1"], ["b", "20", "2", "2", "2"], ["c", "20", "3", "2", "2"], ["d", "10", "4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROW_NUMBER` gets the tie-breaker `item`, so b is 2 and c is 3 on every run." },
              { lines: [3, 4], md: "`RANK` and `DENSE_RANK` sort on `price` only, so the two 20s really tie." },
              { lines: [6, 6], md: "The outer `ORDER BY` only decides the display order." },
            ],
          },
        },
      ],
    },
    {
      id: "deterministic",
      heading: "Making a ranking deterministic",
      kicker: "4",
      covers: ["Making a ranking deterministic"],
      blocks: [
        {
          type: "compare",
          left: { title: "Ties left to chance", tone: "warning", blocks: [
            { type: "code", lang: "sql", code: "ORDER BY unit_price DESC" },
            { type: "prose", md: "PostgreSQL may number tied rows in **any** order. The order can change between runs or after a data change." },
          ] },
          right: { title: "Unique tie-breaker", tone: "result", blocks: [
            { type: "code", lang: "sql", code: "ORDER BY unit_price DESC, product_id" },
            { type: "prose", md: "The primary key is unique, so every run gives the same numbering." },
          ] },
          verdict: "This matters most when you later filter on `row_number = 1`: without a tie-breaker the chosen row is arbitrary.",
        },
      ],
    },
    {
      id: "top-n-per-group",
      heading: "The top N per group pattern",
      kicker: "5",
      layout: "wide",
      covers: ["The top N per group pattern"],
      blocks: [
        { type: "callout", tone: "warning", title: "LIMIT cuts the whole result", md: "\"Top 3 products in each category\" cannot be written with `LIMIT`: `LIMIT` cuts the whole result, not each group." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Top N per group in two steps",
            desc: "Step one, inside a subquery or CTE: rank the rows inside each group and expose the rank as a column, for example rn. Step two, in the outer query: filter WHERE rn <= N. The second step is needed because window functions cannot be used in WHERE; the outer query sees rn as an ordinary column.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "table rows", shape: "db" },
              { id: "inner", label: "subquery or CTE", sub: "adds rank column rn", tone: "definition" },
              { id: "outer", label: "outer WHERE", sub: "rn <= N" },
              { id: "out", label: "top N rows", sub: "in every group", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "src", to: "inner", label: "rank per group" },
              { from: "inner", to: "outer", label: "rn is a column now" },
              { from: "outer", to: "out" },
            ],
            caption: "Window functions cannot be used in `WHERE` (day 49), so the ranking must happen one level down.",
          },
        },
        { type: "comparison", title: "What \"top N\" means with each function", rowHeader: "Filter", columns: [{ title: "Rows per group" }, { title: "Ties at the boundary" }], rows: [
          { label: "`ROW_NUMBER() <= N`", cells: ["exactly N", "cut arbitrarily, or by your tie-breaker"] },
          { label: "`RANK() <= N`", cells: ["can be more than N", "every row whose rank is within N is kept"] },
          { label: "`DENSE_RANK() <= N`", cells: ["can be more than N", "the N highest **distinct** values, with all rows that have them"] },
        ], note: "State which meaning the business asks for before choosing." },
        {
          type: "example",
          example: {
            title: "Same data, same N = 2, three row counts",
            lang: "sql",
            setup: "CREATE TABLE items (grp TEXT, item TEXT PRIMARY KEY, price INTEGER);\nINSERT INTO items VALUES ('A', 'a1', 50), ('A', 'a2', 40), ('A', 'a3', 40), ('A', 'a4', 30), ('B', 'b1', 20), ('B', 'b2', 10);",
            code: "WITH ranked AS (\n  SELECT grp, item, price,\n         ROW_NUMBER() OVER (PARTITION BY grp ORDER BY price DESC, item) AS rn,\n         RANK()       OVER (PARTITION BY grp ORDER BY price DESC) AS rnk,\n         DENSE_RANK() OVER (PARTITION BY grp ORDER BY price DESC) AS drnk\n  FROM items\n)\nSELECT grp,\n       COUNT(*) FILTER (WHERE rn <= 2)   AS row_number_top2,\n       COUNT(*) FILTER (WHERE rnk <= 2)  AS rank_top2,\n       COUNT(*) FILTER (WHERE drnk <= 2) AS dense_rank_top2\nFROM ranked\nGROUP BY grp\nORDER BY grp;",
            run: "pglite",
            output: { kind: "table", columns: ["grp", "row_number_top2", "rank_top2", "dense_rank_top2"], rows: [["A", "2", "3", "3"], ["B", "2", "2", "2"]] },
            walkthrough: [
              { lines: [1, 7], md: "Step one: three ranks per row, restarting in each `grp`. Group A has prices 50, 40, 40, 30." },
              { lines: [9, 11], md: "Step two, counted instead of listed: how many rows each \"top 2\" keeps. A's tie at 40 adds a third row for `RANK` and `DENSE_RANK`." },
              { lines: [12, 14], md: "Group B has no ties, so all three agree." },
            ],
          },
        },
      ],
    },
    {
      id: "related-uses",
      heading: "Related uses, misconception and why it matters",
      kicker: "6",
      covers: ["Related uses", "Common misconception", "Why it matters"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "`ROW_NUMBER() = 1` per group picks **one row per group**: the latest order per customer, the highest-paid employee per department.",
          "Day 55 uses the same idea to remove duplicates.",
          "No `PARTITION BY`: rank over the whole result, e.g. all products by revenue.",
        ] },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Rank in `WHERE` directly, or `LIMIT 3`, and expect three rows per group.",
            "`RANK` and `ROW_NUMBER` are interchangeable: with ties they return **different row counts** after filtering, with no error message.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Leaderboards, best sellers per category, latest status per entity and \"top three reasons per region\" are ranking problems. One ranked query is shorter and faster than correlated subqueries, and the tie behaviour is explicit." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "ranking_function() OVER (\n  PARTITION BY group_column [, ...]\n  ORDER BY sort_column [ASC | DESC] [, tie_breaker ...]\n)", caption: "`PARTITION BY` is optional: without it the whole result is one group. `ORDER BY` is required for a meaningful ranking. The ranking functions take no arguments.", annotations: [
          { line: 2, note: "optional" },
          { line: 3, note: "needed; tie-breaker last" },
        ] },
        { type: "code", lang: "sql", code: "SELECT *\nFROM (\n  SELECT t.*,\n         ROW_NUMBER() OVER (PARTITION BY group_column ORDER BY sort_column DESC, id) AS rn\n  FROM table_name AS t\n) AS ranked\nWHERE rn <= N;", caption: "The top N pattern.", annotations: [
          { line: 4, note: "rank inside each group" },
          { line: 6, note: "alias the derived table" },
          { line: 7, note: "filter outside" },
        ] },
        { type: "comparison", title: "The three functions", columns: [{ title: "Returns" }, { title: "Ties" }], rows: [
          { label: "`ROW_NUMBER()`", cells: ["sequence number 1, 2, 3 within the partition", "different numbers; order undefined without a tie-breaker"] },
          { label: "`RANK()`", cells: ["position with gaps", "same number, next number skipped"] },
          { label: "`DENSE_RANK()`", cells: ["position without gaps", "same number, no skipped numbers"] },
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: number all products, three functions on real ties",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: number all products by price", "Example 2: ROW_NUMBER, RANK and DENSE_RANK with ties"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_id, product_name, unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_id) AS price_position\nFROM products\nORDER BY price_position\nLIMIT 5;", caption: "Example 1: no `PARTITION BY`, so the whole result is numbered.", annotations: [
          { line: 2, note: "numbering order + tie-breaker" },
          { line: 4, note: "display order" },
        ] },
        { type: "code", lang: "text", code: "product_id | product_name | unit_price | price_position\n38 | Côte de Blaye | 263.50 | 1\n29 | Thüringer Rostbratwurst | 123.79 | 2\n9 | Mishi Kobe Niku | 97.00 | 3\n20 | Sir Rodney's Marmalade | 81.00 | 4\n18 | Carnarvon Tigers | 62.50 | 5", caption: "Output shown in the lesson (re-run on PGlite with the course's Northwind: identical)." },
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_id) AS row_num,\n       RANK() OVER (ORDER BY unit_price DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rnk\nFROM products\nWHERE category_id = 1\nORDER BY row_num\nLIMIT 10;", caption: "Example 2: four beverages share 18.00.", annotations: [
          { line: 2, note: "tie-breaker only here" },
          { line: 3, note: "price only: real ties" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | row_num | rnk | dense_rnk\n38 | 263.50 | 1 | 1 | 1\n43 | 46.00 | 2 | 2 | 2\n2 | 19.00 | 3 | 3 | 3\n1 | 18.00 | 4 | 4 | 4\n35 | 18.00 | 5 | 4 | 4\n39 | 18.00 | 6 | 4 | 4\n76 | 18.00 | 7 | 4 | 4\n70 | 15.00 | 8 | 8 | 5\n34 | 14.00 | 9 | 9 | 6\n67 | 14.00 | 10 | 9 | 6", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "dataframe",
          name: "Example 2, the tie",
          columns: ["product_id", "unit_price", "row_num", "rnk", "dense_rnk"],
          rows: [[2, "19.00", 3, 3, 3], [1, "18.00", 4, 4, 4], [35, "18.00", 5, 4, 4], [39, "18.00", 6, 4, 4], [76, "18.00", 7, 4, 4], [70, "15.00", 8, 8, 5]],
          highlight: { rows: [1, 2, 3, 4], tone: "highlight" },
          caption: "Rows 3 to 8 of the printed output. After four rows ranked 4, `RANK` jumps to **8**; `DENSE_RANK` continues with **5**.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: top 2 per category, how ties change the top N",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 3: top 2 products per category", "Example 4: how ties change the top N"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT category_id, product_id, product_name, unit_price, rn\nFROM (\n  SELECT category_id, product_id, product_name, unit_price,\n         ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC, product_id) AS rn\n  FROM products\n) AS ranked\nWHERE rn <= 2 AND category_id <= 3\nORDER BY category_id, rn;", caption: "Example 3: rank inside each category, keep `rn <= 2` outside. Categories 1 to 3 only, to keep it short.", annotations: [
          { line: 4, note: "restarts at 1 per category" },
          { line: 7, note: "filter on the rank" },
        ] },
        { type: "code", lang: "text", code: "category_id | product_id | product_name | unit_price | rn\n1 | 38 | Côte de Blaye | 263.50 | 1\n1 | 43 | Ipoh Coffee | 46.00 | 2\n2 | 63 | Vegie-spread | 43.90 | 1\n2 | 8 | Northwoods Cranberry Sauce | 40.00 | 2\n3 | 20 | Sir Rodney's Marmalade | 81.00 | 1\n3 | 62 | Tarte au sucre | 49.30 | 2", caption: "Output shown in the lesson (re-run: identical). Same on every run thanks to the tie-breaker." },
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price, rnk\nFROM (\n  SELECT product_id, unit_price,\n         RANK() OVER (ORDER BY unit_price DESC) AS rnk\n  FROM products\n  WHERE category_id = 1\n) AS ranked\nWHERE rnk <= 4\nORDER BY rnk, product_id;", caption: "Example 4: \"price rank 4 or better\" with `RANK`.", annotations: [
          { line: 8, note: "keeps every rank-4 row" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | rnk\n38 | 263.50 | 1\n43 | 46.00 | 2\n2 | 19.00 | 3\n1 | 18.00 | 4\n35 | 18.00 | 4\n39 | 18.00 | 4\n76 | 18.00 | 4", caption: "Output shown in the lesson (re-run: identical). **7** rows with `RANK`; `ROW_NUMBER <= 4` would give exactly 4." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: latest order per customer, top revenue per category",
      kicker: "10",
      layout: "wide",
      covers: ["Example 5: the latest order for each customer", "Example 6: top 2 products by revenue in each category"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT customer_id, order_id, order_date\nFROM (\n  SELECT customer_id, order_id, order_date,\n         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS rn\n  FROM orders\n) AS ranked\nWHERE rn = 1\nORDER BY customer_id\nLIMIT 5;", caption: "Example 5: `ROW_NUMBER() = 1` picks one row per partition.", annotations: [
          { line: 4, note: "newest first; order_id breaks same-day ties" },
          { line: 7, note: "one row per customer" },
          { line: 9, note: "five customers shown" },
        ] },
        { type: "code", lang: "text", code: "customer_id | order_id | order_date\nALFKI | 10339 | 1997-08-08\nANATR | 10340 | 1998-09-09\nANTON | 10250 | 1998-03-03\nAROUT | 10342 | 1997-11-11\nBERGS | 10343 | 1998-12-12", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 6: a window over grouped rows",
            desc: "order_details is joined to products. GROUP BY category, product turns the order lines into one revenue row per product: the product_revenue CTE. The ranked CTE adds DENSE_RANK per category ordered by that revenue, descending. The final SELECT keeps revenue_rank <= 2 for categories 1 to 3.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "order_details", sub: "JOIN products", shape: "db" },
              { id: "pr", label: "product_revenue", sub: "GROUP BY: 1 row/product", tone: "definition" },
              { id: "rk", label: "ranked", sub: "DENSE_RANK per category", tone: "advanced" },
              { id: "fin", label: "final SELECT", sub: "revenue_rank <= 2", tone: "result" },
            ],
            edges: [
              { from: "od", to: "pr", label: "SUM revenue" },
              { from: "pr", to: "rk", label: "rank the sums" },
              { from: "rk", to: "fin", label: "filter" },
            ],
            caption: "`GROUP BY` runs before the window, so the `ORDER BY` inside `OVER` can use the aggregate. The CTEs keep the steps readable.",
          },
        },
        { type: "code", lang: "sql", code: "WITH product_revenue AS (\n  SELECT p.category_id, p.product_id, p.product_name,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM order_details AS od\n  JOIN products AS p ON p.product_id = od.product_id\n  GROUP BY p.category_id, p.product_id, p.product_name\n), ranked AS (\n  SELECT *, DENSE_RANK() OVER (PARTITION BY category_id ORDER BY revenue DESC) AS revenue_rank\n  FROM product_revenue\n)\nSELECT category_id, product_name, revenue, revenue_rank\nFROM ranked\nWHERE revenue_rank <= 2 AND category_id <= 3\nORDER BY category_id, revenue_rank, product_id;", caption: "Example 6", annotations: [
          { line: 3, note: "revenue includes the discount" },
          { line: 6, note: "one row per product" },
          { line: 8, note: "rank the aggregated rows" },
          { line: 13, note: "top 2 per category" },
        ] },
        { type: "code", lang: "text", code: "category_id | product_name | revenue | revenue_rank\n1 | Côte de Blaye | 17509.57 | 1\n1 | Ipoh Coffee | 2371.30 | 2\n2 | Northwoods Cranberry Sauce | 3148.00 | 1\n2 | Gula Malacca | 2396.24 | 2\n3 | Sir Rodney's Marmalade | 5576.85 | 1\n3 | Schoggi Schokolade | 3700.77 | 2", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Ranking at work", columns: [{ title: "Shape" }, { title: "Who uses it" }], rows: [
          { label: "Best sellers per category", cells: ["Example 6", "merchandising: top products per store, region or month"] },
          { label: "Latest record per entity", cells: ["Example 5, `ROW_NUMBER() = 1`", "pipelines keep the newest version of each customer, device or account from a history table"] },
          { label: "Leaderboards with ties", cells: ["Example 2", "`RANK` shows two people as 1st and skips 2nd; `DENSE_RANK` does not skip"] },
          { label: "Head of every group", cells: ["`rn <= 3`", "inspect a few rows per category for a data-quality report, without exporting the whole table"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`LIMIT 3` for three rows per group: it cuts the whole result.",
            "`WHERE ROW_NUMBER() OVER (...) <= 3`: error `window functions are not allowed in WHERE`.",
            "No tie-breaker: a report returns different rows on different runs.",
            "Forgetting `DESC`: ascending is the default, so rank 1 is the cheapest.",
            "`RANK` for \"exactly N rows\": boundary ties add rows.",
            "A derived table with no alias.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Use the ranking pattern.",
            "Rank in a subquery, filter outside.",
            "Add the primary key to the window's `ORDER BY`.",
            "Write `DESC` for \"highest first\".",
            "`ROW_NUMBER` when exactly N rows are needed.",
            "Always write `AS ranked`.",
          ] }] },
        },
        { type: "callout", tone: "warning", title: "The alias rule, checked", md: "The lesson says PostgreSQL rejects a subquery in `FROM` without an alias (`subquery in FROM must have an alias`). That was true before PostgreSQL 16 and is still true in many other databases; PostgreSQL 16 and later accept it (checked on PGlite, PostgreSQL 18.6). Naming it is still the portable, readable habit." },
        { type: "glossary", items: [
          { term: "Pattern", md: "`ROW_NUMBER() OVER (PARTITION BY g ORDER BY x DESC, id)` in a subquery, then `WHERE rn <= N`" },
          { term: "30, 20, 20, 10", md: "ROW_NUMBER 1,2,3,4; RANK 1,2,2,4; DENSE_RANK 1,2,2,3" },
          { term: "Output order", md: "the outer `ORDER BY` controls it" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 51 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "The three most expensive products of each supplier: `supplier_id`, `product_id`, `unit_price`, position as `rn`, ordered by `supplier_id`, `rn`." },
          { title: "Query 2", md: "Include every product tied with the third price. Does any supplier now return more than three rows?" },
          { title: "Check", md: "With `ROW_NUMBER` no supplier has more than three rows; count rows per supplier in the second query and compare." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) top 3 per supplier, exactly 3 at most\nSELECT supplier_id, product_id, unit_price, rn\nFROM (\n  SELECT supplier_id, product_id, unit_price,\n         ROW_NUMBER() OVER (PARTITION BY supplier_id ORDER BY unit_price DESC, product_id) AS rn\n  FROM products\n) AS ranked\nWHERE rn <= 3\nORDER BY supplier_id, rn;\n\n-- (2) keep ties with the third price; suppliers with more than 3 rows\nSELECT supplier_id, COUNT(*) AS rows_returned\nFROM (\n  SELECT supplier_id, RANK() OVER (PARTITION BY supplier_id ORDER BY unit_price DESC) AS rn\n  FROM products\n) AS ranked\nWHERE rn <= 3\nGROUP BY supplier_id\nHAVING COUNT(*) > 3;",
            run: "none",
            output: { kind: "text", text: "query 1: 77 rows (29 suppliers)\nquery 2: 0 rows" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy: every supplier there has only 2 or 3 products, so both versions return all 77 products and no supplier exceeds three rows.",
            walkthrough: [
              { lines: [2, 9], md: "Rank inside each supplier with a unique tie-breaker, keep `rn <= 3`." },
              { lines: [12, 19], md: "`RANK` keeps ties at the boundary; counting per supplier shows whether any group grew past three." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 51 (LAG and LEAD)", md: "Run `SELECT order_id, order_date FROM orders ORDER BY order_date, order_id LIMIT 6;` and work out by hand how many days each order is after the one before it." },
      ],
    },
  ],
  takeaways: [
    "`ORDER BY` inside `OVER` orders the window's calculation; it does not sort the output.",
    "`ROW_NUMBER` is unique per row; `RANK` repeats ties and leaves gaps; `DENSE_RANK` repeats ties without gaps.",
    "Top N per group: rank in a subquery or CTE, filter on the rank outside.",
    "Add a unique tie-breaker, usually the primary key, so `ROW_NUMBER` is deterministic.",
    "`RANK <= N` and `DENSE_RANK <= N` can return more than N rows per group.",
  ],
});
