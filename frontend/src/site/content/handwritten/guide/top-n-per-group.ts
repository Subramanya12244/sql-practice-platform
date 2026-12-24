import { defineHandwrittenNote } from "../../../lib/dual/types";

const PROD_SETUP =
  "CREATE TABLE products (product_name text, category text, unit_price numeric);\nINSERT INTO products VALUES ('Chai', 'Beverages', 18), ('Chang', 'Beverages', 19), ('Ipoh Coffee', 'Beverages', 46), ('Lakkalikoori', 'Beverages', 18), ('Konbu', 'Seafood', 6), ('Ikura', 'Seafood', 31), ('Carnarvon Tigers', 'Seafood', 62.5);";

/** Handwritten counterpart of content/concepts/top-n-per-group.md (/concepts/top-n-per-group). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:top-n-per-group",
  sourceHash: "21250bd62113",
  title: "Top N per group",
  summary: "Top N per group returns the best few rows inside each group; LIMIT cannot do it because it applies to the whole result, so you rank with a window function partitioned by the group and filter in an outer query (or use LATERAL or DISTINCT ON in PostgreSQL).",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. All 3 source SQL blocks verbatim; annotations and walkthrough line numbers checked. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). First six revenue rows, Chef Anton's 1397.00 at rank 3, and the LATERAL rows match. DISTINCT ON and window-in-WHERE error texts reproduced.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The best few rows inside each group",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Top N per group", md: "Return the best few rows **inside each group**: the top 3 products per category, the latest order per customer, the best customer per employee." },
        {
          type: "compare",
          left: { title: "ORDER BY ... LIMIT", tone: "warning", blocks: [{ type: "prose", md: "`LIMIT` applies **once, to the whole result**: you get the top N overall, and some groups get nothing." }] },
          right: { title: "Rank per group, filter outside", tone: "result", blocks: [{ type: "prose", md: "A ranking window function **partitioned by the group**, filtered in an **outer query**: N rows from every group." }] },
          verdict: "The standard answer is the right-hand one; `LATERAL` and `DISTINCT ON` are PostgreSQL alternatives.",
        },
        {
          type: "example",
          example: {
            title: "Global LIMIT 2 vs 2 per category",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT 'global LIMIT 2' AS approach, category, product_name, unit_price\nFROM (SELECT * FROM products ORDER BY unit_price DESC LIMIT 2) g\nUNION ALL\nSELECT 'ROW_NUMBER per category', category, product_name, unit_price\nFROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY unit_price DESC) AS rn\n      FROM products) r\nWHERE rn <= 2\nORDER BY 1, 2, 4 DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["approach", "category", "product_name", "unit_price"], rows: [["ROW_NUMBER per category", "Beverages", "Ipoh Coffee", "46"], ["ROW_NUMBER per category", "Beverages", "Chang", "19"], ["ROW_NUMBER per category", "Seafood", "Carnarvon Tigers", "62.5"], ["ROW_NUMBER per category", "Seafood", "Ikura", "31"], ["global LIMIT 2", "Beverages", "Ipoh Coffee", "46"], ["global LIMIT 2", "Seafood", "Carnarvon Tigers", "62.5"]] },
            walkthrough: [
              { lines: [2, 2], md: "Two rows in total: the two most expensive products anywhere." },
              { lines: [5, 7], md: "Numbering restarts per category, so `rn <= 2` gives two rows **per** category." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: ranked CTE, or LATERAL",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "WITH ranked AS (\n    SELECT group_col,\n           item_col,\n           metric,\n           ROW_NUMBER() OVER (PARTITION BY group_col ORDER BY metric DESC) AS rn\n    FROM some_table\n)\nSELECT *\nFROM ranked\nWHERE rn <= N;\n\n-- PostgreSQL alternative: LATERAL\nSELECT g.group_col, t.*\nFROM groups g\nCROSS JOIN LATERAL (\n    SELECT ... FROM items i\n    WHERE i.group_id = g.group_id\n    ORDER BY i.metric DESC\n    LIMIT N\n) t;",
          annotations: [
            { line: 5, note: "`PARTITION BY` = the group; `ORDER BY` = what \"best\" means." },
            { line: 10, note: "Filter **outside**: window results do not exist in the inner `WHERE`." },
            { line: 15, note: "Runs the inner query once per outer group row." },
            { line: 19, note: "Each group gets its own `LIMIT`." },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: top 2 products by revenue per category",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for each category, show the two products with the highest revenue." },
        {
          type: "code", lang: "sql",
          code: "WITH product_revenue AS (\n    SELECT c.category_name,\n           p.product_name,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM order_details od\n    JOIN products p   ON p.product_id  = od.product_id\n    JOIN categories c ON c.category_id = p.category_id\n    GROUP BY c.category_name, p.product_name\n),\nranked AS (\n    SELECT *,\n           ROW_NUMBER() OVER (PARTITION BY category_name ORDER BY revenue DESC) AS rn\n    FROM product_revenue\n)\nSELECT category_name, product_name, ROUND(revenue::numeric, 2) AS revenue, rn\nFROM ranked\nWHERE rn <= 2\nORDER BY category_name, rn;",
          annotations: [
            { line: 8, note: "**1** Aggregate to one row per product." },
            { line: 12, note: "**2** Restart at 1 in every category; best revenue first." },
            { line: 17, note: "**3** Filter in the outer query ([order of execution](/concepts/sql-order-of-execution))." },
          ],
        },
        { type: "table", columns: ["category_name", "product_name", "revenue", "rn"], rows: [["Beverages", "Côte de Blaye", "17509.58", 1], ["Beverages", "Ipoh Coffee", "2371.30", 2], ["Condiments", "Northwoods Cranberry Sauce", "3148.00", 1], ["Condiments", "Gula Malacca", "2396.24", 2], ["Confections", "Sir Rodney's Marmalade", "5576.85", 1], ["Confections", "Schoggi Schokolade", "3700.77", 2]], caption: "**Illustrative result (first rows)** as the guide labels it. Re-running the query on the site's Northwind data in PGlite gave these same first six rows." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_name", "product_name", "revenue"], rows: [["Condiments", "Northwoods Cranberry Sauce", "3148.00"], ["Condiments", "Gula Malacca", "2396.24"], ["Condiments", "Chef Anton's Cajun Seasoning", "1397.00"], ["Confections", "Sir Rodney's Marmalade", "5576.85"], ["Confections", "Schoggi Schokolade", "3700.77"]], caption: "product_revenue (sample, sorted)" }],
          op: "ROW_NUMBER() OVER (PARTITION BY category_name ORDER BY revenue DESC)",
          opLang: "sql",
          output: { type: "table", columns: ["category_name", "product_name", "rn"], rows: [["Condiments", "Northwoods Cranberry Sauce", "1"], ["Condiments", "Gula Malacca", "2"], ["Condiments", "Chef Anton's Cajun Seasoning", "3"], ["Confections", "Sir Rodney's Marmalade", "1"], ["Confections", "Schoggi Schokolade", "2"]], highlightRows: [0, 1, 3, 4], tone: "result" },
          caption: "Numbering restarts at each new category. Revenues from the converter's PGlite run on the site's Northwind data; highlighted rows survive `WHERE rn <= 2`.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: rank, LATERAL, first row",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The first CTE aggregates revenue to one row per product" },
            { title: "PARTITION BY restarts numbering per category", md: "`ORDER BY revenue DESC` puts the best product at 1." },
            { title: "The outer query filters rn <= 2", md: "Window functions are computed after `WHERE`, so the filter must be outside.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LATERAL: one small top-N query per group",
            desc: "For each row of categories, the LATERAL subquery runs with that category id, sorts its products by price descending and keeps LIMIT 2. CROSS JOIN LATERAL drops a category whose subquery returns nothing; LEFT JOIN LATERAL ON true keeps it with NULLs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cat", label: "categories", sub: "one row at a time", shape: "db" },
              { id: "sub", label: "LATERAL subquery", sub: "WHERE category_id = c…", tone: "definition" },
              { id: "lim", label: "ORDER BY price DESC", sub: "LIMIT 2", tone: "advanced" },
              { id: "out", label: "≤ 2 rows per category", tone: "result", shape: "pill" },
              { id: "empty", label: "no products?", sub: "CROSS: dropped · LEFT … ON true: NULLs", tone: "warning", shape: "note" },
            ],
            edges: [
              { id: "e1", from: "cat", to: "sub", label: "c.category_id" },
              { id: "e2", from: "sub", to: "lim" },
              { id: "e3", from: "lim", to: "out" },
              { id: "e4", from: "sub", to: "empty", style: "dashed", tone: "warning" },
            ],
          },
        },
        { type: "prose", md: "**The LATERAL version** runs a small \"top N\" subquery once per outer row. Handy when the inner query needs `LIMIT` and the group table is small." },
        {
          type: "code", lang: "sql",
          code: "SELECT c.category_name, t.product_name, t.unit_price\nFROM categories c\nCROSS JOIN LATERAL (\n    SELECT p.product_name, p.unit_price\n    FROM products p\n    WHERE p.category_id = c.category_id\n    ORDER BY p.unit_price DESC\n    LIMIT 2\n) t\nORDER BY c.category_name, t.unit_price DESC;",
          annotations: [
            { line: 6, note: "Correlated to the current category `c`." },
            { line: 8, note: "Top 2 by price, per category." },
          ],
        },
        { type: "table", columns: ["category_name", "product_name", "unit_price"], rows: [["Beverages", "Côte de Blaye", "263.50"], ["Beverages", "Ipoh Coffee", "46.00"], ["Condiments", "Vegie-spread", "43.90"]], caption: "First rows as printed in the guide (re-running it on the site's Northwind data in PGlite gave the same rows).", tone: "result" },
        {
          type: "example",
          example: {
            title: "CROSS vs LEFT JOIN LATERAL with an empty category",
            lang: "sql",
            setup: "CREATE TABLE categories (category_id int, category_name text);\nCREATE TABLE products (product_name text, category_id int, unit_price numeric);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Seafood'), (3, 'Produce');\nINSERT INTO products VALUES ('Chai', 1, 18), ('Ipoh Coffee', 1, 46), ('Chang', 1, 19), ('Ikura', 2, 31), ('Konbu', 2, 6);",
            code: "SELECT 'CROSS' AS lateral_join, c.category_name, t.product_name\nFROM categories c\nCROSS JOIN LATERAL (\n    SELECT p.product_name FROM products p\n    WHERE p.category_id = c.category_id\n    ORDER BY p.unit_price DESC LIMIT 1\n) t\nUNION ALL\nSELECT 'LEFT ... ON true', c.category_name, t.product_name\nFROM categories c\nLEFT JOIN LATERAL (\n    SELECT p.product_name FROM products p\n    WHERE p.category_id = c.category_id\n    ORDER BY p.unit_price DESC LIMIT 1\n) t ON true\nORDER BY 1, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["lateral_join", "category_name", "product_name"], rows: [["CROSS", "Beverages", "Ipoh Coffee"], ["CROSS", "Seafood", "Ikura"], ["LEFT ... ON true", "Beverages", "Ipoh Coffee"], ["LEFT ... ON true", "Produce", null], ["LEFT ... ON true", "Seafood", "Ikura"]] },
            walkthrough: [
              { lines: [3, 7], md: "Produce has no products: its subquery is empty, so `CROSS JOIN LATERAL` drops it." },
              { lines: [11, 15], md: "`LEFT JOIN LATERAL ... ON true` keeps Produce with NULL." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "First row per group = N of 1", md: "PostgreSQL also offers `DISTINCT ON`: it keeps the **first row per key** according to `ORDER BY`. The idea behind [Latest Order per Customer](/questions/q147-latest-order-per-customer)." },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date\nFROM orders\nORDER BY customer_id, order_date DESC, order_id DESC;",
          annotations: [
            { line: 1, note: "One row per `customer_id`." },
            { line: 3, note: "Leftmost `ORDER BY` = the `DISTINCT ON` key; the rest decides which row is \"first\" (latest date, then highest id)." },
          ],
        },
        {
          type: "example",
          example: {
            title: "DISTINCT ON and ROW_NUMBER = 1 agree",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO orders VALUES (10643, 'ALFKI', '1997-08-25'), (10692, 'ALFKI', '1997-10-03'), (10702, 'ALFKI', '1997-10-13'), (10308, 'ANATR', '1996-09-18'), (10625, 'ANATR', '1997-08-08'), (10759, 'ANATR', '1997-11-28'), (10760, 'ANATR', '1997-11-28');",
            code: "SELECT 'DISTINCT ON' AS method, customer_id, order_id, order_date\nFROM (SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date\n      FROM orders\n      ORDER BY customer_id, order_date DESC, order_id DESC) d\nUNION ALL\nSELECT 'ROW_NUMBER rn = 1', customer_id, order_id, order_date\nFROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id\n                                   ORDER BY order_date DESC, order_id DESC) AS rn\n      FROM orders) r\nWHERE rn = 1\nORDER BY 1, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["method", "customer_id", "order_id", "order_date"], rows: [["DISTINCT ON", "ALFKI", "10702", "1997-10-13"], ["DISTINCT ON", "ANATR", "10760", "1997-11-28"], ["ROW_NUMBER rn = 1", "ALFKI", "10702", "1997-10-13"], ["ROW_NUMBER rn = 1", "ANATR", "10760", "1997-11-28"]] },
            walkthrough: [
              { lines: [4, 4], md: "ANATR has two orders on 1997-11-28; `order_id DESC` breaks the tie, so 10760 wins every time." },
              { lines: [7, 10], md: "The portable spelling of the same thing." },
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
          type: "bullets", style: "cross",
          items: [
            "**Window column in `WHERE`.** `WHERE ROW_NUMBER() OVER (...) <= 3` is an error (PGlite: `window functions are not allowed in WHERE`). Wrap the query in a CTE or subquery first.",
            "**Forgetting `PARTITION BY`.** You get the global top N, not N per group.",
            "**Ignoring ties.** `ROW_NUMBER` picks an arbitrary winner among equal values. Use `RANK` / `DENSE_RANK` to return tied rows, or add a tiebreaker column to `ORDER BY` for a deterministic result.",
            "**Ranking before aggregating.** Rank per-product totals, not raw order lines, or one product appears several times.",
            "**`DISTINCT ON` order mismatch.** The leftmost `ORDER BY` columns must match the `DISTINCT ON` expressions (PGlite: `SELECT DISTINCT ON expressions must match initial ORDER BY expressions`).",
          ],
        },
        {
          type: "example",
          example: {
            title: "A tie at the cut-off: who survives top 2?",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, unit_price numeric);\nINSERT INTO products VALUES ('Chai', 18), ('Chang', 19), ('Ipoh Coffee', 46), ('Steeleye Stout', 19);",
            code: "SELECT product_name, unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_name) AS rn,\n       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS drnk\nFROM products\nORDER BY unit_price DESC, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rn", "rnk", "drnk"], rows: [["Ipoh Coffee", "46", "1", "1", "1"], ["Chang", "19", "2", "2", "2"], ["Steeleye Stout", "19", "3", "2", "2"], ["Chai", "18", "4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`product_name` is the tiebreaker: Chang always gets 2, Steeleye Stout 3, so `rn <= 2` cuts Steeleye Stout." },
              { lines: [3, 4], md: "Both 19s share rank 2: `rnk <= 2` and `drnk <= 2` keep three rows." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Ranking raw lines vs ranking product totals",
            lang: "sql",
            setup: "CREATE TABLE order_details (order_id int, product_name text, category text, revenue numeric);\nINSERT INTO order_details VALUES (1, 'Chai', 'Beverages', 500), (2, 'Chai', 'Beverages', 450), (3, 'Chang', 'Beverages', 400), (4, 'Ipoh Coffee', 'Beverages', 100);",
            code: "SELECT 'ranked raw lines' AS approach, product_name, revenue, rn\nFROM (SELECT product_name, revenue,\n             ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC) AS rn\n      FROM order_details) x\nWHERE rn <= 2\nUNION ALL\nSELECT 'ranked product totals', product_name, revenue, rn\nFROM (SELECT product_name, SUM(revenue) AS revenue,\n             ROW_NUMBER() OVER (PARTITION BY category ORDER BY SUM(revenue) DESC) AS rn\n      FROM order_details\n      GROUP BY category, product_name) y\nWHERE rn <= 2\nORDER BY 1, 4;",
            run: "pglite",
            output: { kind: "table", columns: ["approach", "product_name", "revenue", "rn"], rows: [["ranked product totals", "Chai", "950", "1"], ["ranked product totals", "Chang", "400", "2"], ["ranked raw lines", "Chai", "500", "1"], ["ranked raw lines", "Chai", "450", "2"]] },
            walkthrough: [
              { lines: [2, 4], md: "Lines ranked directly: Chai fills both slots and Chang disappears." },
              { lines: [8, 11], md: "Aggregate first (`GROUP BY` product), then rank: two different products." },
            ],
          },
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "Which approach?",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Five ways to get top N per group",
          columns: [{ title: "Ties" }, { title: "Best for" }],
          rows: [
            { label: "`ROW_NUMBER()` + filter", cells: ["Exactly N rows", "Default; portable to every major database"], verdict: "good" },
            { label: "`RANK()` / `DENSE_RANK()` + filter", cells: ["Keeps ties", "\"All products tied for first\""], verdict: "good" },
            { label: "`CROSS JOIN LATERAL ... LIMIT N`", cells: ["Exactly N", "Few groups, indexed inner table"], verdict: "neutral" },
            { label: "`DISTINCT ON`", cells: ["One row", "N = 1 in PostgreSQL only"], verdict: "neutral" },
            { label: "Correlated subquery with `MAX`", cells: ["Keeps ties", "N = 1, older SQL dialects"], verdict: "neutral" },
          ],
          note: "How each ranking treats ties: [RANK vs DENSE_RANK vs ROW_NUMBER](/concepts/rank-vs-dense-rank-vs-row-number).",
        },
        {
          type: "example",
          example: {
            title: "N = 1 with a correlated MAX keeps ties",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, category text, unit_price numeric);\nINSERT INTO products VALUES ('Chai', 'Beverages', 18), ('Ipoh Coffee', 'Beverages', 46), ('Steeleye Stout', 'Beverages', 46), ('Konbu', 'Seafood', 6), ('Ikura', 'Seafood', 31);",
            code: "SELECT p.category, p.product_name, p.unit_price\nFROM products p\nWHERE p.unit_price = (SELECT MAX(p2.unit_price)\n                      FROM products p2\n                      WHERE p2.category = p.category)\nORDER BY p.category, p.product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "product_name", "unit_price"], rows: [["Beverages", "Ipoh Coffee", "46"], ["Beverages", "Steeleye Stout", "46"], ["Seafood", "Ikura", "31"]] },
            walkthrough: [
              { lines: [3, 5], md: "Each product is compared with its own category's maximum: both 46s match." },
            ],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you get the top 3 rows per group in SQL?",
        "Why can't you use LIMIT for top N per group?",
        "What happens with ties when using ROW_NUMBER?",
        "How do you return the first row per group in PostgreSQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Top 3 rows per group?", md: "`ROW_NUMBER() OVER (PARTITION BY group ORDER BY metric DESC)` in a CTE or subquery, then keep `<= 3` in the outer query. Swap in `DENSE_RANK` if ties should all be included." },
            { title: "Why not LIMIT?", md: "`LIMIT` is applied once to the final result set: top N overall. Per group you need a partitioned window function or a `LATERAL` subquery with its own `LIMIT`." },
            { title: "Ties with ROW_NUMBER?", md: "Tied rows get different numbers in an unpredictable order, so one may be cut at the boundary. Add a tiebreaker (e.g. the primary key) or use `RANK`." },
            { title: "First row per group in PostgreSQL?", md: "`DISTINCT ON (group_col)` with `ORDER BY group_col, sort_col DESC`, or `ROW_NUMBER() ... WHERE rn = 1`. `DISTINCT ON` is shorter but PostgreSQL-specific." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`LIMIT` cuts the whole result; per-group needs `PARTITION BY` or `LATERAL`.",
    "Pattern: rank in a CTE, filter `rn <= N` in the outer query.",
    "Aggregate to the right grain before ranking.",
    "Ties: `ROW_NUMBER` cuts arbitrarily; add a tiebreaker or use `RANK`/`DENSE_RANK`.",
    "`LEFT JOIN LATERAL ... ON true` keeps groups with no rows.",
    "N = 1 in PostgreSQL: `DISTINCT ON`, with matching leftmost `ORDER BY`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
