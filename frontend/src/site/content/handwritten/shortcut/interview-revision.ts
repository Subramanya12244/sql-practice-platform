import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/interview-revision.md (/shortcuts/interview-revision). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "shortcut:interview-revision",
  sourceHash: "437dd5e1a7e3",
  title: "SQL interview revision, on one sheet",
  summary: "The one-page SQL interview revision drawn out: logical execution order, joins, aggregation, NULLs, subqueries and CTEs, window functions, classic patterns, data changes and design, a performance checklist and interview habits.",
  author: "E2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRX", notes: ["lead: fixed per HB: habits diagram is now forward-only (retitled 'Interview habits, for every question'; pg -> new pill 'Next question' / 'start again at step 1'; return edge removed); joins fan-out: GROUP BY customer_id moved from the lines -> agg edge label into the agg node sub", "Step 1 re-check (HB). Content PASSED: both H3r content defects are fixed in the file. joins / flow 'One-to-many fan-out: aggregate first, then join' now has lines -> agg ('GROUP BY customer_id'), agg -> ok, one -> ok, and the dashed one -> fan and lines -> fan wrong path; this matches the printed bullet 'Joining a one-to-many table multiplies rows. Aggregate first, then join.' habits / flow now has pg -> grain ('next question', dashed). The earlier H3r checks (hash, 10 headings, verbatim SQL, PGlite runs, annotation refs) are unchanged by the edit.", "Visual FAIL 1 (390 px and PDF): habits / flow diagram 'Interview habits as a loop' | the return edge pg -> grain is routed along the same column as the three forward edges, so grain<->ask, ask<->build and build<->pg all look double-headed (bidirectional), and the label 'next question' sits under the last node, away from its arrow | the return must read as one separate arrow back to the first step: either retitle 'Interview habits, in order' and drop the return edge (H3r's second option), or give the return its own pill node 'Next question' between pg and grain so every edge is forward-only. At 1280 px the loop reads correctly.", "Visual FAIL 2 (390 px only, minor): joins / flow diagram 'One-to-many fan-out: aggregate first, then join' | in the stacked mobile layout the label 'GROUP BY customer_id' sits next to the dashed one -> fan arrowhead and reads as that wrong-path edge's label, and the long skip edges one -> ok and one -> fan run down the right edge | 1280 px and the PDF are correct (label on lines -> agg). Make it narrow-safe by dropping the dashed wrong-path edges from the figure (the printed bullet only needs lines -> agg -> ok and one -> ok) or by showing the multiplied-rows case as a separate two-node figure.", "Visual checks that passed (preview build dist-site-b, e2e/dual-qa-b.spec.ts, 390 px and 1280 px, light and dark, reduced motion): 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. PDF (src/test/dualQaPdfB.test.ts, b-pdf.json): 10 pages, every heading present, nothing outside the page, no overlaps, no blank page; the fan-out diagram is correct in the PDF.", "HRX re-check (2026-12-18): visual passed (content stays passed). Habits diagram is forward-only (grain -> ask -> build -> pg -> new 'Next question' pill, sub 'start again at step 1'); no bidirectional-looking edges at 390 px (qa/screens/HRX/shortcut-interview-revision-390-dark-diagram5.png), 1280 px or PDF page 9. Fan-out diagram: 'GROUP BY customer_id, 1 row each' is now the agg node sub, no longer next to the dashed one -> fan arrowhead; at 390 px the sub wraps after customer_id (the comma moves to the next line, no mid-token split); 1280 px and PDF page 2 correct. Scan clean (qa/hrx-visual-*.json); PDF 9 pages (qa/hrx-pdf.json); gate green."] },
  sections: [
    {
      id: "execution-order",
      heading: "Logical order of execution",
      kicker: "1",
      tone: "definition",
      layout: "wide",
      covers: ["Logical order of execution"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical order of execution",
            desc: "FROM / JOIN, then WHERE, GROUP BY, HAVING, SELECT, window functions, DISTINCT, ORDER BY, and finally LIMIT / OFFSET.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM / JOIN", shape: "db" },
              { id: "where", label: "WHERE" },
              { id: "group", label: "GROUP BY" },
              { id: "having", label: "HAVING" },
              { id: "select", label: "SELECT", tone: "definition" },
              { id: "win", label: "window functions", tone: "advanced" },
              { id: "distinct", label: "DISTINCT" },
              { id: "order", label: "ORDER BY" },
              { id: "limit", label: "LIMIT / OFFSET", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "group" },
              { from: "group", to: "having" },
              { from: "having", to: "select" },
              { from: "select", to: "win" },
              { from: "win", to: "distinct" },
              { from: "distinct", to: "order" },
              { from: "order", to: "limit" },
            ],
            notes: [
              { target: "where", md: "No aggregates, no SELECT aliases yet.", tone: "warning" },
              { target: "order", md: "PostgreSQL: may use SELECT aliases.", tone: "result" },
            ],
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "`WHERE` cannot use aggregates or `SELECT` aliases.",
            "Window functions cannot appear in `WHERE`. Filter them in an outer query or CTE.",
            "In PostgreSQL `ORDER BY` can use `SELECT` aliases.",
          ],
        },
      ],
    },
    {
      id: "joins",
      heading: "Joins",
      kicker: "2",
      layout: "wide",
      covers: ["Joins"],
      blocks: [
        {
          type: "comparison",
          title: "Which rows each join keeps",
          columns: [{ title: "Keeps" }],
          rows: [
            { label: "INNER", cells: ["matches only"] },
            { label: "LEFT", cells: ["all left rows plus matches"] },
            { label: "FULL", cells: ["everything"] },
            { label: "CROSS", cells: ["every combination"] },
          ],
        },
        {
          type: "compare",
          left: { title: "Right-table filter in ON", tone: "result", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'shipped'" }] },
          right: { title: "Same filter in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE o.status = 'shipped'" }] },
          verdict: "In WHERE the filter turns the LEFT JOIN into an inner join: padded NULL rows fail it.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One-to-many fan-out: aggregate first, then join",
            desc: "Joining a one-to-many table multiplies rows, so totals inflate. Aggregating the many side to one row per key first keeps the join one to one.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "one", label: "customers", sub: "1 row each", shape: "db" },
              { id: "lines", label: "order lines", sub: "many per customer", shape: "db" },
              { id: "fan", label: "JOIN order lines", sub: "rows multiply", tone: "warning" },
              { id: "agg", label: "aggregate per customer", sub: "GROUP BY customer_id, 1 row each", tone: "result" },
              { id: "ok", label: "JOIN 1 : 1", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "one", to: "fan", style: "dashed" },
              { from: "lines", to: "fan", style: "dashed" },
              { from: "lines", to: "agg" },
              { from: "agg", to: "ok" },
              { from: "one", to: "ok" },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Self join: one table, two aliases (employee `e`, manager `m`)." },
      ],
    },
    {
      id: "aggregation",
      heading: "Aggregation",
      kicker: "3",
      tone: "result",
      covers: ["Aggregation"],
      blocks: [
        {
          type: "comparison",
          title: "The three COUNTs",
          columns: [{ title: "Counts" }],
          rows: [
            { label: "COUNT(*)", cells: ["rows"] },
            { label: "COUNT(col)", cells: ["skips NULLs"] },
            { label: "COUNT(DISTINCT col)", cells: ["unique non-NULL values"] },
          ],
        },
        {
          type: "bullets",
          items: [
            "Every non-aggregated `SELECT` column must be in `GROUP BY`.",
            "Conditional totals: `SUM(CASE WHEN … THEN 1 ELSE 0 END)` or `COUNT(*) FILTER (WHERE …)` in PostgreSQL.",
          ],
        },
        {
          type: "code", lang: "sql",
          code: "SELECT employee_id,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL) AS unshipped\nFROM orders\nGROUP BY employee_id\nHAVING COUNT(*) > 5\nORDER BY orders DESC;",
          caption: "Northwind query, not executed for this sheet.",
          annotations: [
            { line: 3, note: "Conditional count with FILTER." },
            { line: 6, note: "Group filter after counting." },
          ],
        },
      ],
    },
    {
      id: "nulls",
      heading: "NULLs",
      kicker: "4",
      tone: "warning",
      covers: ["NULLs"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "`= NULL` is never true. Use `IS NULL` or `IS DISTINCT FROM`.",
            "`NOT IN` with a NULL in the subquery returns nothing. Use `NOT EXISTS`.",
          ],
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "`COALESCE(x, 0)` for defaults, `NULLIF(x, 0)` to avoid division by zero.",
            "PostgreSQL sorts NULLs last in `ASC` and first in `DESC`. Override with `NULLS FIRST` / `NULLS LAST`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "NULL sort order, IS DISTINCT FROM and NULLIF",
            lang: "sql",
            code: "SELECT\n  (SELECT string_agg(coalesce(x::text, 'NULL'), ', ' ORDER BY x ASC) FROM (VALUES (2), (NULL), (1)) t(x)) AS asc_order,\n  (SELECT string_agg(coalesce(x::text, 'NULL'), ', ' ORDER BY x DESC) FROM (VALUES (2), (NULL), (1)) t(x)) AS desc_order,\n  (SELECT string_agg(coalesce(x::text, 'NULL'), ', ' ORDER BY x DESC NULLS LAST) FROM (VALUES (2), (NULL), (1)) t(x)) AS desc_nulls_last,\n  NULL IS DISTINCT FROM 1 AS distinct_from,\n  10 / NULLIF(0, 0) AS safe_division;",
            run: "pglite",
            output: { kind: "table", columns: ["asc_order", "desc_order", "desc_nulls_last", "distinct_from", "safe_division"], rows: [["1, 2, NULL", "NULL, 2, 1", "2, 1, NULL", "true", null]] },
            walkthrough: [
              { lines: [2, 4], md: "NULL comes last in ASC, first in DESC, and `NULLS LAST` overrides it." },
              { lines: [5, 5], md: "`IS DISTINCT FROM` is a real true/false, never unknown." },
              { lines: [6, 6], md: "`NULLIF(0, 0)` is NULL, so the division returns NULL instead of an error." },
            ],
          },
        },
      ],
    },
    {
      id: "subqueries-ctes",
      heading: "Subqueries and CTEs",
      kicker: "5",
      covers: ["Subqueries and CTEs"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Subqueries and CTEs: four tools",
            provenance: "conceptual",
            nodes: [
              { id: "sq", label: "Subqueries and CTEs", shape: "pill", tone: "definition" },
              { id: "scalar", label: "Scalar subquery", sub: "one value: > (SELECT AVG(…))" },
              { id: "corr", label: "Correlated subquery", sub: "refers to the outer row" },
              { id: "ex", label: "EXISTS / NOT EXISTS", sub: "semi- / anti-join, never duplicates", tone: "result" },
              { id: "cte", label: "CTEs", sub: "readable steps; WITH RECURSIVE walks hierarchies", tone: "result" },
            ],
            edges: [
              { from: "sq", to: "scalar", kind: "relates" },
              { from: "sq", to: "corr", kind: "relates" },
              { from: "sq", to: "ex", kind: "relates" },
              { from: "sq", to: "cte", kind: "relates" },
            ],
          },
        },
      ],
    },
    {
      id: "window-functions",
      heading: "Window functions",
      kicker: "6",
      tone: "advanced",
      layout: "wide",
      covers: ["Window functions"],
      blocks: [
        { type: "callout", tone: "definition", title: "Shape", md: "`fn() OVER (PARTITION BY g ORDER BY k frame)` **keeps every row**." },
        {
          type: "bullets",
          items: [
            "`ROW_NUMBER` is unique, `RANK` has gaps after ties, `DENSE_RANK` has no gaps.",
            "`LAG` / `LEAD` read neighbouring rows. `FIRST_VALUE` / `LAST_VALUE` need the right frame.",
            "The default frame with `ORDER BY` is `RANGE … CURRENT ROW`, which includes ties. Use `ROWS` for exact running totals.",
          ],
        },
        {
          type: "example",
          example: {
            title: "The printed query on a 5-product table",
            lang: "sql",
            setup: "CREATE TABLE products (category_id int, product_name text, unit_price int);\nINSERT INTO products VALUES (1, 'Ale', 18), (1, 'Stout', 16), (1, 'Tea', 14), (2, 'Syrup', 22), (2, 'Jam', 25);",
            code: "SELECT category_id, product_name, unit_price,\n       DENSE_RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS price_rank,\n       unit_price - LAG(unit_price) OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS diff_from_prev\nFROM products\nORDER BY category_id, price_rank\nLIMIT 10;",
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price", "price_rank", "diff_from_prev"], rows: [["1", "Ale", "18", "1", null], ["1", "Stout", "16", "2", "-2"], ["1", "Tea", "14", "3", "-2"], ["2", "Jam", "25", "1", null], ["2", "Syrup", "22", "2", "-3"]] },
            walkthrough: [
              { lines: [2, 2], md: "The rank restarts in each category." },
              { lines: [3, 3], md: "`LAG` reads the previous (pricier) product in the same category; the first one has none, so NULL." },
            ],
          },
        },
      ],
    },
    {
      id: "classic-patterns",
      heading: "Classic patterns",
      kicker: "7",
      tone: "result",
      layout: "wide",
      covers: ["Classic patterns"],
      blocks: [
        {
          type: "comparison",
          title: "Question → tool",
          columns: [{ title: "Tool", tone: "result" }],
          rows: [
            { label: "Duplicates", cells: ["`GROUP BY … HAVING COUNT(*) > 1`"] },
            { label: "Second / Nth highest", cells: ["`DENSE_RANK() = N`, or `MAX(x) WHERE x < MAX(x)`"] },
            { label: "Top N per group", cells: ["`ROW_NUMBER() OVER (PARTITION BY …) <= N`"] },
            { label: "Latest row per group", cells: ["`ROW_NUMBER … = 1` or `DISTINCT ON` (PostgreSQL)"] },
            { label: "Never / without", cells: ["`NOT EXISTS` or `LEFT JOIN … IS NULL`"] },
            { label: "Running total", cells: ["`SUM(x) OVER (ORDER BY k ROWS UNBOUNDED PRECEDING)`"] },
            { label: "Month-over-month", cells: ["`LAG(x) OVER (ORDER BY month)` with `NULLIF`"] },
            { label: "Streaks / islands", cells: ["`date - ROW_NUMBER()` or `LAG` flags plus a running `SUM`"] },
            { label: "Pivot", cells: ["`SUM(x) FILTER (WHERE col = 'v')` per column"] },
            { label: "Hierarchy", cells: ["`WITH RECURSIVE`"] },
          ],
          note: "Deeper write-ups: [top N per group](/patterns/top-n-per-group), [gaps and islands](/patterns/gaps-and-islands), [anti-join](/patterns/anti-join), [pivot report](/patterns/pivot-report).",
        },
        {
          type: "example",
          example: {
            title: "Never / without: the printed NOT EXISTS query on 3 customers",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI'), ('FISSA'), ('PARIS');\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, 'ALFKI');",
            code: "SELECT customer_id\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id"], rows: [["FISSA"], ["PARIS"]] },
            walkthrough: [{ lines: [3, 3], md: "Customers with no matching order: the anti-join. On Northwind the printed query runs against the full tables." }],
          },
        },
      ],
    },
    {
      id: "data-changes-design",
      heading: "Data changes and design",
      kicker: "8",
      tone: "warning",
      covers: ["Data changes and design"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "DELETE" }, { title: "TRUNCATE" }, { title: "DROP" }],
          rows: [
            { label: "Does", cells: ["removes rows", "empties the table", "removes the table"] },
            { label: "Roll back in PostgreSQL", cells: ["yes", "yes", "yes"] },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "text", pk: true }, { name: "company_name", type: "text" }] },
            { name: "orders", columns: [{ name: "order_id", type: "int", pk: true }, { name: "customer_id", type: "text", fk: { table: "customers", column: "customer_id" } }] },
          ],
          relations: [{ from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "FK: not indexed automatically" }],
          caption: "Primary key: unique and NOT NULL. Foreign key: references a parent key. PostgreSQL does not index foreign-key columns automatically. Illustrative schema.",
        },
        {
          type: "bullets",
          items: [
            "Use `RETURNING` to see changed rows, and `INSERT … ON CONFLICT` to upsert.",
            "Normalise to remove redundancy. Denormalise deliberately for read speed.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance checklist",
      kicker: "9",
      tone: "advanced",
      covers: ["Performance checklist"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Read the plan", md: "`EXPLAIN (ANALYZE, BUFFERS)`." },
            { title: "Index what you filter, join and sort on", md: "Selective `WHERE`, `JOIN` and `ORDER BY` columns. Most selective equality column first in a composite index." },
            { title: "Keep predicates sargable", md: "`d >= x AND d < y`, not `EXTRACT(YEAR FROM d) = …`." },
            { title: "Avoid needless work", md: "`UNION ALL` over `UNION` when duplicates are impossible; `EXISTS` instead of `COUNT(*) > 0`; keyset pagination instead of large `OFFSET`s." },
          ],
        },
        {
          type: "compare",
          left: { title: "Not sargable", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE EXTRACT(YEAR FROM order_date) = 2024" }] },
          right: { title: "Sargable", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE order_date >= '2024-01-01' AND order_date < '2025-01-01'" }] },
          verdict: "A function on the column hides it from a plain index on that column; a range on the bare column can use it.",
        },
      ],
    },
    {
      id: "habits",
      heading: "Interview habits",
      kicker: "10",
      tone: "result",
      covers: ["Interview habits"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Interview habits, for every question",
            desc: "Restate the grain, ask about ties, NULLs and empty groups, build in CTE steps checking row counts, and say which behaviour is PostgreSQL-specific.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "grain", label: "Restate the grain", sub: "\"one row per customer per month\"", tone: "definition" },
              { id: "ask", label: "Ask first", sub: "ties, NULLs, empty groups", tone: "warning" },
              { id: "build", label: "Build in CTE steps", sub: "check row counts each step" },
              { id: "pg", label: "Flag PostgreSQL-specific behaviour", tone: "result" },
              { id: "next", label: "Next question", sub: "start again at step 1", shape: "pill" },
            ],
            edges: [
              { from: "grain", to: "ask" },
              { from: "ask", to: "build" },
              { from: "build", to: "pg" },
              { from: "pg", to: "next" },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "FROM → WHERE → GROUP BY → HAVING → SELECT → windows → DISTINCT → ORDER BY → LIMIT.",
    "A right-table filter of a LEFT JOIN belongs in ON; aggregate before joining one-to-many.",
    "COUNT(*) counts rows, COUNT(col) skips NULLs; FILTER or SUM(CASE ...) for conditional totals.",
    "`= NULL` is never true; NOT IN with a NULL returns nothing; use NOT EXISTS.",
    "Rank in a CTE, filter outside; the default ORDER BY frame is RANGE, use ROWS for running totals.",
    "Read plans with EXPLAIN (ANALYZE, BUFFERS) and keep predicates sargable.",
    "Restate the grain, ask about ties and NULLs, build in CTE steps.",
  ],
});
