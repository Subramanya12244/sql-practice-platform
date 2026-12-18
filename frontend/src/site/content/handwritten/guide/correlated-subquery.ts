import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/correlated-subquery.md (/concepts/correlated-subquery). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:correlated-subquery",
  sourceHash: "e40ae24539a7",
  title: "Correlated subqueries: compare each row to its own group",
  summary: "A correlated subquery references a column of the outer query, so it is logically re-evaluated for every outer row; that makes it the natural tool for comparing a row with its own group.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 5 source code blocks verbatim; correlated vs non-correlated, per-row evaluation, planner caveat, EXISTS, mistakes, alternatives table and interview answers match. Printed result table labelled illustrative as in the source. 3 new pglite examples verified by test (per-row inner value, global vs correlated, unaliased inner query); window transform values match the executed example and are labelled rounded.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Correlated subquery", md: "A subquery that **references a column from the outer query**, so it is logically **re-evaluated for each outer row**. A **non-correlated** subquery runs **once** and returns the same value for every row." },
        {
          type: "compare",
          left: { title: "Non-correlated: runs once", tone: "definition", blocks: [{ type: "code", lang: "sql", code: "WHERE unit_price > (SELECT AVG(unit_price) FROM products)" }, { type: "prose", md: "One global average for every row. The inner query runs on its own." }] },
          right: { title: "Correlated: runs per outer row", tone: "advanced", blocks: [{ type: "code", lang: "sql", code: "WHERE p2.category_id = p.category_id" }, { type: "prose", md: "The inner query uses `p` from the outer row, so it cannot run on its own." }] },
          verdict: "The test: can you run the inner query by itself? If not, it is correlated.",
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
          code: "SELECT outer_cols\nFROM table_a a\nWHERE a.value > (\n    SELECT AGG(b.value)\n    FROM table_b b\n    WHERE b.group_key = a.group_key   -- reference to the outer row\n);\n\n-- Existence check\nSELECT ... FROM table_a a\nWHERE EXISTS (SELECT 1 FROM table_b b WHERE b.key = a.key);",
          annotations: [
            { line: 3, note: "Scalar comparison: the subquery must return **one** value." },
            { line: 4, note: "An aggregate guarantees one value per outer row." },
            { line: 6, note: "`a.group_key` comes from the outer row: this line makes it correlated.", tone: "advanced" },
            { line: 11, note: "`EXISTS` form: true/false per outer row." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: above the category average",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which products are priced above the average price of **their own** category?" },
        {
          type: "code", lang: "sql",
          code: "SELECT p.product_name,\n       p.category_id,\n       p.unit_price\nFROM products p\nWHERE p.unit_price > (\n    SELECT AVG(p2.unit_price)\n    FROM products p2\n    WHERE p2.category_id = p.category_id\n)\nORDER BY p.category_id, p.unit_price DESC;",
          annotations: [
            { line: 4, note: "Outer alias `p`: the row being judged." },
            { line: 7, note: "Inner alias `p2`: the same table, read again." },
            { line: 8, note: "Same category as the outer row → that category's average." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Côte de Blaye", 1, "263.50"], ["Ipoh Coffee", 1, "46.00"], ["Vegie-spread", 2, "43.90"]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: one inner run per outer row",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical evaluation of the correlated subquery for one outer row",
            desc: "The outer row Wine in category 1 priced 60 passes category_id 1 into the inner query, which averages category 1 prices to 30. The outer WHERE checks 60 greater than 30, keeps Wine, and moves on to the next outer row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "outer row p", sub: "Wine · category 1 · 60.00", shape: "db" },
              { id: "inner", label: "inner query p2", sub: "AVG(unit_price) WHERE p2.category_id = 1", tone: "advanced" },
              { id: "avg", label: "30.00", sub: "category 1 average", tone: "definition", shape: "pill" },
              { id: "test", label: "60.00 > 30.00?", shape: "diamond" },
              { id: "keep", label: "keep Wine", tone: "result" },
            ],
            edges: [
              { id: "e1", from: "row", to: "inner", label: "passes p.category_id" },
              { from: "inner", to: "avg" },
              { from: "avg", to: "test" },
              { from: "test", to: "keep", label: "yes", tone: "result" },
              { id: "next", from: "test", to: "row", label: "next outer row", style: "dashed" },
            ],
            steps: [
              { label: "Take one outer row", show: ["row"] },
              { label: "Run the inner query with its category", show: ["e1", "inner", "avg"] },
              { label: "Compare, keep or drop", show: ["test", "keep"] },
              { label: "Repeat for every outer row", show: ["next"] },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Showing the per-row inner value",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO products VALUES\n  (1, 'Tea', 1, 10), (2, 'Coffee', 1, 20), (3, 'Wine', 1, 60),\n  (4, 'Salt', 2, 4), (5, 'Syrup', 2, 10), (6, 'Spread', 2, 16);",
            code: "SELECT p.product_name, p.category_id, p.unit_price,\n       (SELECT ROUND(AVG(p2.unit_price), 2)\n        FROM products p2\n        WHERE p2.category_id = p.category_id) AS cat_avg,\n       p.unit_price > (SELECT AVG(p2.unit_price)\n                       FROM products p2\n                       WHERE p2.category_id = p.category_id) AS kept\nFROM products p\nORDER BY p.category_id, p.unit_price DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price", "cat_avg", "kept"], rows: [["Wine", "1", "60.00", "30.00", "true"], ["Coffee", "1", "20.00", "30.00", "false"], ["Tea", "1", "10.00", "30.00", "false"], ["Spread", "2", "16.00", "10.00", "true"], ["Syrup", "2", "10.00", "10.00", "false"], ["Salt", "2", "4.00", "10.00", "false"]] },
            walkthrough: [
              { lines: [2, 4], md: "The same correlated subquery, moved into `SELECT`, prints the value each outer row is compared with." },
              { lines: [5, 7], md: "`kept` is exactly the `WHERE` test of the worked example: only Wine and Spread beat their own category." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "The alias is the correlation", md: "Remove `WHERE p2.category_id = p.category_id` and it becomes a **single global average**." },
        {
          type: "example",
          example: {
            title: "Correlated vs non-correlated on the same rows",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO products VALUES\n  (1, 'Tea', 1, 10), (2, 'Coffee', 1, 20), (3, 'Wine', 1, 60),\n  (4, 'Salt', 2, 4), (5, 'Syrup', 2, 10), (6, 'Spread', 2, 16);",
            code: "SELECT 'correlated' AS version, p.product_name\nFROM products p\nWHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2\n                      WHERE p2.category_id = p.category_id)\nUNION ALL\nSELECT 'non-correlated', p.product_name\nFROM products p\nWHERE p.unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY version, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["version", "product_name"], rows: [["correlated", "Spread"], ["correlated", "Wine"], ["non-correlated", "Wine"]] },
            walkthrough: [
              { lines: [1, 4], md: "Per-category averages 30 and 10: Wine and Spread qualify." },
              { lines: [6, 8], md: "One global average (120 / 6 = 20): Spread (16) is lost. A valid query, the wrong question." },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "PostgreSQL's planner may not literally run the subquery once per row (it can cache or transform it), but **reason about it** that way." },
        { type: "prose", md: "**Harder variant:** which customers bring an employee more revenue than that employee's average customer? Each customer-employee pair is compared with the average for **that same employee** only." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Aggregate first, then correlate on employee_id",
            desc: "orders joined to order_details are grouped by employee and customer into cust_emp. The outer query reads cust_emp as ce; the correlated subquery reads cust_emp again as x, filtered to the same employee, and averages it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders ⋈ order_details", sub: "line items", shape: "db" },
              { id: "cte", label: "cust_emp", sub: "SUM revenue per (employee, customer)", tone: "definition" },
              { id: "outer", label: "outer: cust_emp ce", sub: "one pair per row" },
              { id: "inner", label: "inner: cust_emp x", sub: "AVG(x.revenue) WHERE x.employee_id = ce.employee_id", tone: "advanced" },
              { id: "out", label: "ce.revenue > employee's average", tone: "result" },
            ],
            edges: [
              { from: "src", to: "cte", label: "GROUP BY employee_id, customer_id" },
              { from: "cte", to: "outer" },
              { from: "cte", to: "inner" },
              { from: "outer", to: "inner", label: "ce.employee_id", style: "dashed" },
              { from: "inner", to: "out" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH cust_emp AS (\n    SELECT o.employee_id, o.customer_id,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY o.employee_id, o.customer_id\n)\nSELECT ce.employee_id, ce.customer_id, ROUND(ce.revenue::numeric, 2) AS revenue\nFROM cust_emp ce\nWHERE ce.revenue > (\n    SELECT AVG(x.revenue)\n    FROM cust_emp x\n    WHERE x.employee_id = ce.employee_id\n)\nORDER BY ce.employee_id, revenue DESC;",
          annotations: [
            { line: 6, note: "One row per customer-employee pair." },
            { line: 12, note: "The CTE is read a second time, as `x`." },
            { line: 13, note: "Correlation: same employee as the outer pair." },
          ],
        },
        { type: "prose", md: "**`EXISTS`**, the other common correlated form: it stops at the **first match** and returns true or false, so it **never duplicates** outer rows." },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE EXISTS (\n    SELECT 1 FROM orders o\n    WHERE o.customer_id = c.customer_id\n      AND o.order_date >= DATE '1998-01-01'\n);",
          annotations: [
            { line: 4, note: "`SELECT 1`: only existence matters, not the columns." },
            { line: 5, note: "Correlated on the outer customer." },
          ],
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
          left: { title: "Ambiguous: always true", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "FROM products WHERE category_id = category_id" }] },
          right: { title: "Aliased: correlated", tone: "result", blocks: [{ type: "code", lang: "sql", code: "FROM products p2 WHERE p2.category_id = p.category_id" }] },
          verdict: "Without distinct aliases the inner table is compared **to itself**. Always alias both levels (`p`, `p2`).",
        },
        {
          type: "example",
          example: {
            title: "Unaliased inner query silently becomes global",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO products VALUES\n  (1, 'Tea', 1, 10), (2, 'Coffee', 1, 20), (3, 'Wine', 1, 60),\n  (4, 'Salt', 2, 4), (5, 'Syrup', 2, 10), (6, 'Spread', 2, 16);",
            code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (\n    SELECT AVG(unit_price)\n    FROM products\n    WHERE category_id = category_id   -- inner table compared to itself\n);",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price"], rows: [["Wine", "60.00"]] },
            walkthrough: [
              { lines: [6, 6], md: "Both `category_id`s resolve to the inner `products`: the filter is always true." },
              { lines: [3, 4], md: "So the average is global (20) and Spread disappears, with no error." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Forgetting the correlation**: without the outer reference every row is compared to a global value; valid SQL, wrong question.",
            "**Scalar subquery returning many rows**: a subquery used with `>` must return one value. A missing `AVG` or filter raises \"more than one row returned by a subquery\".",
            "**Nesting aggregates instead**: `AVG(COUNT(*))` is not allowed; compare a count to an average of counts with a correlated subquery or a CTE.",
            "**Assuming it is always slow**: modern planners handle many correlated subqueries well, but on big tables a pre-aggregated CTE or a window function is usually safer.",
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
          title: "Four ways to compare a row with its group",
          columns: [{ title: "Best for" }, { title: "Notes" }],
          rows: [
            { label: "Correlated subquery", cells: ["Per-row comparison to its own group", "Readable for one condition"] },
            { label: "CTE + join on group key", cells: ["Reusing group averages", "Computes each group once"] },
            { label: "Window `AVG(...) OVER (PARTITION BY ...)`", cells: ["Same result in one pass", "Needs an outer query to filter"] },
            { label: "`EXISTS` / `NOT EXISTS`", cells: ["Semi-join / anti-join", "NULL-safe, no duplicates"] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Wine", 1, "60.00"], ["Coffee", 1, "20.00"], ["Tea", 1, "10.00"], ["Spread", 2, "16.00"], ["Syrup", 2, "10.00"], ["Salt", 2, "4.00"]], caption: "products (sample from the examples above)" },
          ],
          op: "AVG(unit_price) OVER (PARTITION BY category_id) AS cat_avg",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "category_id", "unit_price", "cat_avg"], rows: [["Wine", 1, "60.00", "30.00"], ["Coffee", 1, "20.00", "30.00"], ["Tea", 1, "10.00", "30.00"], ["Spread", 2, "16.00", "10.00"], ["Syrup", 2, "10.00", "10.00"], ["Salt", 2, "4.00", "10.00"]], highlightRows: [0, 3], tone: "result" },
          caption: "The window puts each partition's average beside every row (cat_avg values as computed in the executed example above, shown rounded); the outer `WHERE unit_price > cat_avg` keeps the highlighted rows.",
        },
        { type: "prose", md: "**Window version of the example:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, category_id, unit_price\nFROM (\n    SELECT p.*, AVG(unit_price) OVER (PARTITION BY category_id) AS cat_avg\n    FROM products p\n) t\nWHERE unit_price > cat_avg;",
          annotations: [
            { line: 3, note: "Every row gets its category's average in one pass." },
            { line: 6, note: "A window result can only be filtered in an outer query." },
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
        "What is the difference between a correlated and a non-correlated subquery?",
        "When would you use EXISTS instead of IN?",
        "Can a correlated subquery be rewritten as a join?",
        "Are correlated subqueries slow?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Correlated vs non-correlated?", md: "Non-correlated: independent of the outer query, runs once. Correlated: references an outer column, evaluated for each outer row. Test: can the inner query run on its own?" },
            { title: "EXISTS instead of IN?", md: "When you only need to know whether a match exists, especially if the subquery column can contain NULLs. `NOT EXISTS` is NULL-safe; `NOT IN` returns **no rows** if the subquery yields any NULL." },
            { title: "Rewrite as a join?", md: "Usually: pre-aggregate the inner query by the correlation key in a CTE or derived table, then join on that key. A window function with `PARTITION BY` is another common rewrite." },
            { title: "Are they slow?", md: "They can be on large tables if the planner cannot optimize them, since the logic is per row. PostgreSQL often transforms them efficiently; check with `EXPLAIN`. A pre-aggregated join or a window function is the usual faster alternative." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Correlated = the inner query uses an outer column, so it is logically evaluated per outer row.",
    "Test: if the inner query cannot run on its own, it is correlated.",
    "Alias both levels (`p`, `p2`); an unaliased filter compares the inner table to itself.",
    "A scalar subquery after `>` must return exactly one value: use an aggregate.",
    "`EXISTS` stops at the first match and never duplicates outer rows; `NOT EXISTS` is NULL-safe.",
    "Rewrites: pre-aggregated CTE + join, or `AVG(...) OVER (PARTITION BY ...)` filtered outside.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
