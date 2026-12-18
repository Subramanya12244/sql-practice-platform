import { defineHandwrittenNote } from "../../../lib/dual/types";

const CO_SETUP =
  "CREATE TABLE customers (customer_id text, country text);\nCREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BLONP', 'France'), ('BONAP', 'France'), ('GREAL', 'USA'), ('SEVES', 'UK');\nINSERT INTO orders VALUES (1, 'ALFKI', '1997-03-01'), (2, 'ALFKI', '1997-08-25'), (3, 'BLONP', '1997-05-02'), (4, 'BONAP', '1997-10-03'), (5, 'BONAP', '1997-12-01'), (6, 'GREAL', '1997-06-14'), (7, 'GREAL', '1998-01-15'), (8, 'SEVES', '1996-11-20');";

const CUST_SETUP =
  "CREATE TABLE customers (customer_id text, country text);\nINSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BLONP', 'France'), ('BONAP', 'France'), ('GREAL', 'USA'), ('SEVES', 'UK'), ('LAZYK', 'USA'), ('OLDWO', 'USA');";

const PROD_SETUP =
  "CREATE TABLE products (product_name text, unit_price numeric);\nINSERT INTO products VALUES ('Chai', 18.00), ('Ikura', 31.00), ('Konbu', 6.00), ('Tofu', 23.25), ('Pavlova', 31.00);";

/** Handwritten counterpart of content/concepts/sql-order-of-execution.md (/concepts/sql-order-of-execution). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:sql-order-of-execution",
  sourceHash: "29ec034045ae",
  title: "SQL order of execution",
  summary: "SQL is written from SELECT but evaluated logically from FROM; each clause only sees what earlier steps produced, which explains why aliases, aggregates and window functions fail in WHERE.",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. All 3 source SQL blocks verbatim; the 7 annotations of the worked example point at the right lines. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). France/Germany/USA 5, UK 4 verified. Each 'No' in the legality grid and every quoted PGlite error message reproduced.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "Written order is not evaluation order",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Logical query processing", md: "A query is **written** starting with `SELECT`, but it is **logically evaluated** starting with `FROM`. The database may physically execute it differently, but the **result must match** this logical order." },
        {
          type: "compare",
          left: { title: "How you write it", tone: "graphite", blocks: [{ type: "bullets", style: "number", items: ["`SELECT`", "`FROM` / `JOIN`", "`WHERE`", "`GROUP BY`", "`HAVING`", "`ORDER BY`", "`LIMIT`"] }] },
          right: { title: "How it is evaluated", tone: "definition", blocks: [{ type: "bullets", style: "number", items: ["`FROM` / `JOIN`", "`WHERE`", "`GROUP BY`", "`HAVING`", "`SELECT` (+ windows)", "`ORDER BY`", "`LIMIT`"] }] },
          verdict: "`SELECT` moves from first to fifth. Anything it creates (aliases, window results) does not exist yet in the steps before it.",
        },
        { type: "margin", tone: "warning", md: "This one fact explains the classic interview errors: alias in `WHERE`, aggregate in `WHERE`, window function in `WHERE`." },
      ],
    },
    {
      id: "logical-order",
      heading: "The ten logical steps",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- 1. FROM / JOIN ... ON     build the working row set\n-- 2. WHERE                  filter individual rows\n-- 3. GROUP BY               form groups\n-- 4. HAVING                 filter groups\n-- 5. SELECT                 compute expressions and aliases\n-- 6. window functions       OVER (...) computed on the grouped rows\n-- 7. DISTINCT               remove duplicate output rows\n-- 8. UNION / INTERSECT / EXCEPT\n-- 9. ORDER BY               sort (can use SELECT aliases)\n-- 10. LIMIT / OFFSET        keep a slice",
          annotations: [
            { line: 2, note: "Rows, not groups: no aggregates here." },
            { line: 5, note: "Aliases are **born** here." },
            { line: 9, note: "Runs after `SELECT`, so aliases work." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical processing order of a SELECT",
            desc: "FROM and JOIN build the row set, WHERE filters rows, GROUP BY forms groups, HAVING filters groups, SELECT computes expressions and aliases, window functions run on the grouped rows, DISTINCT removes duplicates, set operators combine queries, ORDER BY sorts and LIMIT keeps a slice.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "from", label: "1 FROM / JOIN … ON", sub: "build the row set", shape: "db" },
              { id: "where", label: "2 WHERE", sub: "filter rows" },
              { id: "group", label: "3 GROUP BY", sub: "form groups" },
              { id: "having", label: "4 HAVING", sub: "filter groups" },
              { id: "select", label: "5 SELECT", sub: "expressions, aliases", tone: "definition" },
              { id: "window", label: "6 window functions", sub: "OVER (…) on grouped rows", tone: "advanced" },
              { id: "distinct", label: "7 DISTINCT", sub: "drop duplicate rows" },
              { id: "setop", label: "8 UNION / INTERSECT / EXCEPT" },
              { id: "order", label: "9 ORDER BY", sub: "may use aliases" },
              { id: "limit", label: "10 LIMIT / OFFSET", sub: "keep a slice", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "from", to: "where" },
              { id: "e2", from: "where", to: "group" },
              { id: "e3", from: "group", to: "having" },
              { id: "e4", from: "having", to: "select" },
              { id: "e5", from: "select", to: "window" },
              { id: "e6", from: "window", to: "distinct" },
              { id: "e7", from: "distinct", to: "setop" },
              { id: "e8", from: "setop", to: "order" },
              { id: "e9", from: "order", to: "limit" },
            ],
            steps: [
              { label: "Rows are gathered and filtered", show: ["from", "where", "e1"] },
              { label: "Rows become groups, groups are filtered", show: ["group", "having", "e2", "e3"] },
              { label: "Output columns and aliases appear", show: ["select", "window", "e4", "e5"] },
              { label: "Result set is de-duplicated and combined", show: ["distinct", "setop", "e6", "e7"] },
              { label: "Sorted, then sliced", show: ["order", "limit", "e8", "e9"] },
            ],
            notes: [
              { target: "select", md: "Aliases exist from here on.", tone: "definition", side: "right" },
              { target: "where", md: "No aggregates, no aliases, no windows.", tone: "warning", side: "right" },
            ],
          },
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: countries with 3+ orders in 1997",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which customer countries placed at least 3 orders in 1997? Show the top countries." },
        {
          type: "code", lang: "sql",
          code: "SELECT c.country,\n       COUNT(DISTINCT o.order_id) AS orders_1997\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_date >= DATE '1997-01-01'\n  AND o.order_date <  DATE '1998-01-01'\nGROUP BY c.country\nHAVING COUNT(DISTINCT o.order_id) >= 3\nORDER BY orders_1997 DESC, c.country\nLIMIT 5;",
          annotations: [
            { line: 3, note: "**1** FROM / JOIN pairs every order with its customer." },
            { line: 5, note: "**2** WHERE keeps 1997 orders; runs before grouping, so no `COUNT` here." },
            { line: 7, note: "**3** one group per country." },
            { line: 8, note: "**4** must repeat the aggregate: `orders_1997` does not exist yet." },
            { line: 2, note: "**5** SELECT computes `orders_1997`." },
            { line: 9, note: "**6** ORDER BY can use the alias: it runs after SELECT." },
            { line: 10, note: "**7** at most 5 rows; only 4 countries qualified." },
          ],
        },
        { type: "table", columns: ["country", "orders_1997"], rows: [["France", 5], ["Germany", 5], ["USA", 5], ["UK", 4]], caption: "Result as printed in the guide (re-running it on the site's Northwind data in PGlite gave the same four rows).", tone: "result" },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["step", "rows_left"], rows: [["1 FROM / JOIN", "8"], ["2 WHERE (1997 only)", "6"], ["3 GROUP BY country", "3"]], caption: "rows, then groups" }],
          op: "HAVING COUNT(DISTINCT o.order_id) >= 2",
          opLang: "sql",
          output: { type: "table", columns: ["step", "rows_left"], rows: [["4 HAVING COUNT >= 2", "2"]], tone: "result" },
          caption: "Real counts from the funnel example below (PGlite, 5 customers and 8 orders). Each step can only shrink or regroup what the previous one produced.",
        },
        {
          type: "example",
          example: {
            title: "Row count after each step",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT '1 FROM / JOIN' AS step, COUNT(*) AS rows_left\nFROM customers c JOIN orders o ON o.customer_id = c.customer_id\nUNION ALL\nSELECT '2 WHERE (1997 only)', COUNT(*)\nFROM customers c JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1998-01-01'\nUNION ALL\nSELECT '3 GROUP BY country', COUNT(*)\nFROM (SELECT c.country\n      FROM customers c JOIN orders o ON o.customer_id = c.customer_id\n      WHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1998-01-01'\n      GROUP BY c.country) g\nUNION ALL\nSELECT '4 HAVING COUNT >= 2', COUNT(*)\nFROM (SELECT c.country\n      FROM customers c JOIN orders o ON o.customer_id = c.customer_id\n      WHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1998-01-01'\n      GROUP BY c.country\n      HAVING COUNT(DISTINCT o.order_id) >= 2) h;",
            run: "pglite",
            output: { kind: "table", columns: ["step", "rows_left"], rows: [["1 FROM / JOIN", "8"], ["2 WHERE (1997 only)", "6"], ["3 GROUP BY country", "3"], ["4 HAVING COUNT >= 2", "2"]] },
            walkthrough: [
              { lines: [4, 6], md: "WHERE removes the 1996 and 1998 orders: 8 rows become 6." },
              { lines: [8, 12], md: "The 6 rows collapse into 3 country groups (France, Germany, USA)." },
              { lines: [14, 19], md: "HAVING drops USA (1 order in 1997): 2 groups remain." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The same pipeline, as one query",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT c.country,\n       COUNT(DISTINCT o.order_id) AS orders_1997\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_date >= DATE '1997-01-01'\n  AND o.order_date <  DATE '1998-01-01'\nGROUP BY c.country\nORDER BY orders_1997 DESC, c.country;",
            run: "pglite",
            output: { kind: "table", columns: ["country", "orders_1997"], rows: [["France", "3"], ["Germany", "2"], ["USA", "1"]] },
            walkthrough: [
              { lines: [5, 6], md: "Only 1997 rows reach `GROUP BY`." },
              { lines: [8, 8], md: "`ORDER BY` sorts by the alias created in `SELECT`." },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: each step sees only earlier steps",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Where each kind of value is legal",
          columns: [{ title: "WHERE" }, { title: "GROUP BY" }, { title: "HAVING" }, { title: "ORDER BY" }],
          rows: [
            { label: "`SELECT` alias", cells: ["No", "PostgreSQL only (output names)", "No", "Yes"], verdict: "neutral" },
            { label: "Aggregate `COUNT(*)`", cells: ["No", "No", "Yes", "Yes"], verdict: "neutral" },
            { label: "Window `RANK() OVER`", cells: ["No", "No", "No", "Yes"], verdict: "neutral" },
          ],
          note: "Standard SQL rejects aliases in `WHERE`, `GROUP BY` and `HAVING`. PostgreSQL is lenient in `GROUP BY` only. Each \"No\" was confirmed as an error in PGlite.",
        },
        {
          type: "steps",
          items: [
            { title: "Aliases are created in SELECT (step 5)", md: "`WHERE`, `GROUP BY` and `HAVING` run earlier, so the alias does not exist there yet." },
            { title: "Aggregates are computed on groups (steps 3-4)", md: "Legal in `HAVING`, `SELECT` and `ORDER BY`, not in `WHERE`." },
            { title: "Window functions run after HAVING (step 6)", md: "To filter by `ROW_NUMBER()` or `RANK()`, wrap the query in a CTE or subquery and filter in the outer `WHERE`. See [top N per group](/concepts/top-n-per-group).", tone: "advanced" },
            { title: "ON builds the row set; WHERE filters afterwards", md: "That is why a `WHERE` on the right table turns a [LEFT JOIN](/concepts/left-join) into an inner join.", tone: "warning" },
            { title: "LIMIT is last", md: "It applies to the sorted final result, not per group." },
          ],
        },
        {
          type: "code", lang: "sql",
          code: "-- Filtering on a window result requires an outer query\nWITH ranked AS (\n    SELECT product_name, unit_price,\n           RANK() OVER (ORDER BY unit_price DESC) AS rnk\n    FROM products\n)\nSELECT product_name, unit_price\nFROM ranked\nWHERE rnk <= 3;",
          annotations: [
            { line: 4, note: "Inner query: `rnk` is computed at step 6." },
            { line: 9, note: "Outer query: `rnk` is now an ordinary column, so `WHERE` can see it." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Add a layer to reach a later-step value",
            desc: "The inner query computes the window column rnk in its step 6. Its output becomes the outer query's FROM in step 1, where WHERE can filter on rnk.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "inner", label: "inner query", sub: "step 6: RANK() AS rnk", tone: "advanced" },
              { id: "cte", label: "ranked", sub: "CTE result set", shape: "db" },
              { id: "outer", label: "outer FROM ranked", sub: "step 1 of the next query" },
              { id: "filter", label: "WHERE rnk <= 3", sub: "rnk is a plain column now", tone: "result" },
            ],
            edges: [
              { from: "inner", to: "cte", label: "output" },
              { from: "cte", to: "outer", label: "input" },
              { from: "outer", to: "filter" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Window filter in an outer query (with a tie)",
            lang: "sql",
            setup: PROD_SETUP,
            code: "WITH ranked AS (\n    SELECT product_name, unit_price,\n           RANK() OVER (ORDER BY unit_price DESC) AS rnk\n    FROM products\n)\nSELECT product_name, unit_price, rnk\nFROM ranked\nWHERE rnk <= 3\nORDER BY rnk, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk"], rows: [["Ikura", "31.00", "1"], ["Pavlova", "31.00", "1"], ["Tofu", "23.25", "3"]] },
            walkthrough: [
              { lines: [3, 3], md: "Ikura and Pavlova tie at 31.00: both get rank 1, and rank 2 is skipped." },
              { lines: [8, 9], md: "The outer `WHERE` filters the finished ranks; `ORDER BY` then sorts what is left." },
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
          left: { title: "Wrong: alias in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT unit_price * 2 AS doubled FROM products WHERE doubled > 50;" }, { type: "margin", tone: "warning", md: "PGlite: `column \"doubled\" does not exist`" }] },
          right: { title: "Right: repeat the expression", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT unit_price * 2 AS doubled FROM products WHERE unit_price * 2 > 50;" }] },
          verdict: "Or compute it in a subquery or CTE, and filter in the outer query.",
        },
        {
          type: "example",
          example: {
            title: "Repeat the expression in WHERE, use the alias in ORDER BY",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT product_name, unit_price * 2 AS doubled\nFROM products\nWHERE unit_price * 2 > 50\nORDER BY doubled DESC, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "doubled"], rows: [["Ikura", "62.00"], ["Pavlova", "62.00"]] },
            walkthrough: [
              { lines: [3, 3], md: "Step 2: the alias does not exist yet, so the expression is written out." },
              { lines: [4, 4], md: "Step 9: the alias exists, so `ORDER BY doubled` works." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Wrong: aggregate in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT country FROM customers WHERE COUNT(*) > 3 GROUP BY country;" }, { type: "margin", tone: "warning", md: "PGlite: `aggregate functions are not allowed in WHERE`" }] },
          right: { title: "Right: move it to HAVING", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT country FROM customers GROUP BY country HAVING COUNT(*) > 3;" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Row filters in `HAVING`.** `HAVING country = 'USA'` works but runs after grouping every country. Put row conditions in `WHERE` so less data is grouped.",
            "**Window function in `WHERE`.** PGlite: `window functions are not allowed in WHERE`. Use an outer query.",
            "**Expecting `LIMIT` to apply before `ORDER BY`.** It always takes the first rows **after** sorting.",
            "**`DISTINCT` and `ORDER BY`.** With `SELECT DISTINCT`, `ORDER BY` expressions must appear in the select list, because sorting happens after duplicates are removed. PGlite: `for SELECT DISTINCT, ORDER BY expressions must appear in select list`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Row condition in WHERE or HAVING: same answer, different work",
            lang: "sql",
            setup: CUST_SETUP,
            code: "SELECT 'WHERE' AS filter_in, country, COUNT(*) AS customers\nFROM customers\nWHERE country = 'USA'\nGROUP BY country\nUNION ALL\nSELECT 'HAVING', country, COUNT(*)\nFROM customers\nGROUP BY country\nHAVING country = 'USA';",
            run: "pglite",
            output: { kind: "table", columns: ["filter_in", "country", "customers"], rows: [["WHERE", "USA", "3"], ["HAVING", "USA", "3"]] },
            walkthrough: [
              { lines: [3, 4], md: "Filter first: only the 3 USA rows are grouped." },
              { lines: [8, 9], md: "Group first: all 4 countries are grouped, then 3 groups are thrown away." },
            ],
          },
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "Use the order as a debugging checklist",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Debugging an unknown column or misplaced aggregate",
            desc: "When a query errors, ask which step the failing clause runs in and whether the value exists yet. If it does not, add a layer with a CTE or subquery so the value becomes an input column of the next query.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "err", label: "error: unknown column / aggregate", tone: "warning", shape: "pill" },
              { id: "step", label: "Which step runs this clause?" },
              { id: "exists", label: "Does the value exist yet?", shape: "diamond" },
              { id: "other", label: "look elsewhere", sub: "typo, missing join" },
              { id: "layer", label: "add a layer", sub: "CTE or subquery", tone: "result" },
            ],
            edges: [
              { from: "err", to: "step" },
              { from: "step", to: "exists" },
              { from: "exists", to: "other", label: "yes" },
              { from: "exists", to: "layer", label: "no: created later" },
            ],
          },
        },
        { type: "prose", md: "A [CTE](/concepts/cte) or subquery turns step 5-6 output into the next query's step 1 input. For \"filter rows vs filter groups\", see [GROUP BY and HAVING](/concepts/group-by-having)." },
        {
          type: "example",
          example: {
            title: "PostgreSQL accepts an output alias in GROUP BY",
            lang: "sql",
            setup: CUST_SETUP,
            code: "SELECT country AS ctry, COUNT(*) AS n\nFROM customers\nGROUP BY ctry\nORDER BY n DESC, ctry;",
            run: "pglite",
            output: { kind: "table", columns: ["ctry", "n"], rows: [["USA", "3"], ["France", "2"], ["Germany", "1"], ["UK", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "PostgreSQL resolves `ctry` to the output column. Standard SQL would reject it; `HAVING n > 2` still fails here (`column \"n\" does not exist`)." },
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
        "What is the logical order of execution of a SQL query?",
        "Why can't you use a column alias in the WHERE clause?",
        "What is the difference between WHERE and HAVING?",
        "Why can you use an alias in ORDER BY but not in WHERE?",
        "When are window functions evaluated?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Logical order of execution?", md: "`FROM` and joins, `WHERE`, `GROUP BY`, `HAVING`, `SELECT` (including window functions), `DISTINCT`, set operators, `ORDER BY`, then `LIMIT`/`OFFSET`. The engine may optimise physically, but results follow this order." },
            { title: "Why no alias in WHERE?", md: "The alias is defined in `SELECT`, which is evaluated after `WHERE`. Repeat the expression or compute it in a subquery or CTE." },
            { title: "WHERE vs HAVING?", md: "`WHERE` filters individual rows before grouping and cannot use aggregates. `HAVING` filters groups after `GROUP BY` and can use `COUNT(*)` or `SUM(...)`." },
            { title: "Alias in ORDER BY but not WHERE?", md: "`ORDER BY` runs after `SELECT`, so the alias already exists. `WHERE` runs before `SELECT`." },
            { title: "When are window functions evaluated?", md: "After `WHERE`, `GROUP BY` and `HAVING`, at the `SELECT` stage and before `ORDER BY`. So they can rank aggregated groups but cannot be referenced in `WHERE` or `HAVING` of the same query." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Evaluation order: FROM, WHERE, GROUP BY, HAVING, SELECT, windows, DISTINCT, set ops, ORDER BY, LIMIT.",
    "Aliases are born in `SELECT`: usable in `ORDER BY`, not in `WHERE` or `HAVING`.",
    "Aggregates need groups: `HAVING`, `SELECT`, `ORDER BY`; never `WHERE`.",
    "Filter on a window result in an outer query (CTE or subquery).",
    "Row conditions in `WHERE`, group conditions in `HAVING`.",
    "`LIMIT` slices the final sorted result, not each group.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
