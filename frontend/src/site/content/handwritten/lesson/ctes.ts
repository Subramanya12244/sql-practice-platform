import { defineHandwrittenNote } from "../../../lib/dual/types";

const EMP_SETUP =
  "CREATE TABLE employees (employee_id int PRIMARY KEY, last_name text, reports_to int);\nINSERT INTO employees VALUES (1, 'Davolio', 2), (2, 'Fuller', NULL), (3, 'Leverling', 2), (4, 'Peacock', 2), (5, 'Buchanan', 2), (6, 'Suyama', 5), (7, 'King', 5), (8, 'Callahan', 2), (9, 'Dodsworth', 5);";

/** Handwritten counterpart of content/lessons/09-ctes.md (/learn/ctes). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:ctes",
  sourceHash: "680405f28201",
  title: "CTEs and WITH RECURSIVE: name each step",
  summary: "A common table expression names a temporary result set with WITH so the main query can use it like a table; WITH RECURSIVE lets a CTE reference itself to walk trees and generate series.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["Content: passed. sourceHash matches; read side by side with lessons/09-ctes.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: `discount` is real so revenue is double precision (`ROUND(double, int)` errors), average 1554.16, 30 of 89 above, orders per employee (6: 22, seven others 11, one NULL), WITH-twice error.", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 9 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "CTE (common table expression)", md: "`WITH name AS (SELECT ...)` names a **temporary result set**; the main query uses it **like a table**. CTEs make multi-step logic readable. `WITH RECURSIVE` lets a CTE **reference itself**: that is how SQL walks trees and generates series." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A CTE pipeline reads top to bottom",
            desc: "Each named step can read the steps defined before it. The lesson's revenue example: customer_revenue sums order lines per customer, the main query reads it twice, once for the rows and once for the average used in the filter.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders + order_details", shape: "db" },
              { id: "cte", label: "customer_revenue", sub: "1 row per customer", tone: "definition" },
              { id: "avg", label: "AVG(revenue)", sub: "scalar subquery" },
              { id: "main", label: "main SELECT", sub: "revenue > average", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "src", to: "cte", label: "GROUP BY" },
              { id: "e2", from: "cte", to: "avg" },
              { id: "e3", from: "cte", to: "main", label: "rows" },
              { id: "e4", from: "avg", to: "main", label: "threshold" },
            ],
            steps: [
              { label: "Step 1: name the per-customer revenue", show: ["src", "cte", "e1"] },
              { label: "Reuse it for the average", show: ["avg", "e2"] },
              { label: "Filter its rows against that average", show: ["main", "e3", "e4"] },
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
          code: "WITH a AS (SELECT ...),\n     b AS (SELECT ... FROM a)\nSELECT ... FROM b;\n\nWITH RECURSIVE tree AS (\n    SELECT ...            -- anchor: starting rows\n    UNION ALL\n    SELECT ... FROM t JOIN tree ON ...   -- recursive step\n)\nSELECT ... FROM tree;",
          annotations: [
            { line: 2, note: "One `WITH`, CTEs separated by **commas**; `b` may read `a`." },
            { line: 6, note: "**Anchor**: runs once and seeds the result." },
            { line: 8, note: "**Recursive step**: joins to `tree`, i.e. to the rows produced by the previous round only." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How WITH RECURSIVE runs",
            desc: "The anchor query produces the first rows. The recursive step runs against the rows of the previous round and produces the next round. This repeats until a round produces no rows; UNION ALL of every round is the CTE's result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "anchor", label: "anchor SELECT", sub: "starting rows", shape: "db" },
              { id: "work", label: "previous round", sub: "working rows", tone: "definition" },
              { id: "step", label: "recursive SELECT", sub: "JOIN tree ON ..." },
              { id: "empty", label: "new rows?", shape: "diamond" },
              { id: "out", label: "UNION ALL of rounds", sub: "the CTE result", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "anchor", to: "work", label: "round 1" },
              { id: "e2", from: "work", to: "step" },
              { id: "e3", from: "step", to: "empty" },
              { id: "e4", from: "empty", to: "work", label: "yes: next round", style: "dashed" },
              { id: "e5", from: "empty", to: "out", label: "no: stop" },
            ],
            steps: [
              { label: "The anchor seeds round 1", show: ["anchor", "work", "e1"] },
              { label: "The step reads only the previous round", show: ["step", "e2", "e3"] },
              { label: "Repeat while rows keep coming", show: ["empty", "e4"] },
              { label: "Stop on an empty round; append all rounds", show: ["out", "e5"] },
            ],
          },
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
        { type: "prose", md: "**Revenue per customer, then filter above average:**" },
        {
          type: "code", lang: "sql",
          code: "WITH customer_revenue AS (\n    SELECT o.customer_id, SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY o.customer_id\n)\nSELECT customer_id, ROUND(revenue::numeric, 2) AS revenue\nFROM customer_revenue\nWHERE revenue > (SELECT AVG(revenue) FROM customer_revenue);",
          annotations: [
            { line: 5, note: "One row per customer who ordered: 89 rows." },
            { line: 7, note: "`discount` is `numeric(4,2)`, so `revenue` is already numeric; the cast is harmless here and is what a `real` or `double precision` sum needs before `ROUND(x, 2)`." },
            { line: 9, note: "The CTE is read a second time for the average (1554.16 on this site's data)." },
          ],
        },
        { type: "table", columns: ["customer_id", "revenue"], rows: [["FOLKO", "12905.32"], ["GOURL", "9578.85"], ["BOLID", "8095.04"], ["…", "…"], ["VAFFE", "1580.17"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: 30 of 89 customers are above the average. The lesson's query has no `ORDER BY`; shown here by revenue, highest first." },
        { type: "prose", md: "**Recursive: the reporting chain with depth:**" },
        {
          type: "example",
          example: {
            title: "The lesson's reporting chain, run on Northwind's 9 employees",
            lang: "sql",
            setup: EMP_SETUP,
            code: "WITH RECURSIVE chain AS (\n    SELECT employee_id, last_name, reports_to, 1 AS depth\n    FROM employees\n    WHERE reports_to IS NULL\n    UNION ALL\n    SELECT e.employee_id, e.last_name, e.reports_to, c.depth + 1\n    FROM employees e\n    JOIN chain c ON e.reports_to = c.employee_id\n)\nSELECT * FROM chain ORDER BY depth, employee_id;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "last_name", "reports_to", "depth"], rows: [["2", "Fuller", null, "1"], ["1", "Davolio", "2", "2"], ["3", "Leverling", "2", "2"], ["4", "Peacock", "2", "2"], ["5", "Buchanan", "2", "2"], ["8", "Callahan", "2", "2"], ["6", "Suyama", "5", "3"], ["7", "King", "5", "3"], ["9", "Dodsworth", "5", "3"]] },
            walkthrough: [
              { lines: [2, 4], md: "Anchor: the top of the tree, Fuller (no manager), depth 1." },
              { lines: [6, 8], md: "Each round finds the employees who report to someone found in the previous round, one level deeper." },
              { lines: [10, 10], md: "Round 3 (Suyama, King, Dodsworth) has no reports, so round 4 is empty and the recursion stops." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["round", "found"], rows: [["1 (anchor)", "Fuller"], ["2", "Davolio, Leverling, Peacock, Buchanan, Callahan"], ["3", "Suyama, King, Dodsworth"], ["4", "nothing: stop"]], highlightRows: [3], caption: "what each round adds" },
          ],
          op: "UNION ALL of every round",
          output: { type: "table", columns: ["depth", "employees"], rows: [["1", "1"], ["2", "5"], ["3", "3"]], tone: "result" },
          caption: "Counts read off the executed output above: 1 + 5 + 3 = all 9 employees.",
        },
        { type: "prose", md: "**Recursive number series:**" },
        {
          type: "example",
          example: {
            title: "Months 1 to 12 from nothing",
            lang: "sql",
            code: "WITH RECURSIVE n AS (\n    SELECT 1 AS i\n    UNION ALL\n    SELECT i + 1 FROM n WHERE i < 12\n)\nSELECT i AS month FROM n;",
            run: "pglite",
            output: { kind: "table", columns: ["month"], rows: [["1"], ["2"], ["3"], ["4"], ["5"], ["6"], ["7"], ["8"], ["9"], ["10"], ["11"], ["12"]] },
            walkthrough: [
              { lines: [2, 2], md: "Anchor: one row, `i = 1`." },
              { lines: [4, 4], md: "`WHERE i < 12` is the **stopping condition**: when `i` is 12 the step returns no row." },
            ],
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
          left: { title: "Syntax error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WITH a AS (...) WITH b AS (...) SELECT ..." }] },
          right: { title: "One WITH, commas", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WITH a AS (...), b AS (...) SELECT ..." }] },
          verdict: "Writing `WITH` twice fails. PGlite: `syntax error at or near \"WITH\"`.",
        },
        {
          type: "example",
          example: {
            title: "Two CTEs under one WITH",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, employee_id int);\nINSERT INTO orders VALUES (1, 6), (2, 6), (3, 6), (4, 1), (5, 1), (6, 5);",
            code: "WITH emp_orders AS (\n    SELECT employee_id, COUNT(*) AS order_count\n    FROM orders GROUP BY employee_id\n),\nbusy AS (\n    SELECT * FROM emp_orders WHERE order_count >= 2\n)\nSELECT * FROM busy ORDER BY order_count DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "order_count"], rows: [["6", "3"], ["1", "2"]] },
            walkthrough: [
              { lines: [4, 5], md: "A comma, then the next name: `busy` reads `emp_orders`." },
            ],
          },
        },
        {
          type: "comparison",
          title: "Two recursion traps",
          columns: [{ title: "What happens", tone: "warning" }, { title: "Fix", tone: "result" }],
          rows: [
            { label: "No stopping condition", cells: ["the step never returns zero rows, so it loops until it errors or runs out of memory", "a `WHERE` in the step (`i < 12`), or data that ends (a tree's leaves)"] },
            { label: "`UNION` instead of `UNION ALL`", cells: ["duplicate rows are removed even when you need them, and every round pays a dedupe cost", "`UNION ALL`, unless you deliberately want de-duplication"] },
          ],
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/ctes](/learn/ctes) first." },
        { type: "steps", items: [{ title: "1. Orders per employee via a CTE; only employees with more than 10." }] },
        { type: "code", lang: "sql", code: "WITH emp_orders AS (SELECT employee_id, COUNT(*) AS order_count FROM orders GROUP BY employee_id) SELECT employee_id, order_count FROM emp_orders WHERE order_count > 10;", caption: "Solution (from the lesson). Re-run: 8 rows (employee 6 has 22 orders, the other seven 11 each). Employee 5 has no orders, and the one order with a NULL employee_id forms a group of 1 that the filter drops." },
        { type: "steps", items: [{ title: "2. Every employee with depth in the reporting tree (depth, employee_id)." }] },
        { type: "code", lang: "sql", code: "WITH RECURSIVE chain AS (SELECT employee_id, last_name, 1 AS depth FROM employees WHERE reports_to IS NULL UNION ALL SELECT e.employee_id, e.last_name, c.depth + 1 FROM employees e JOIN chain c ON e.reports_to = c.employee_id) SELECT employee_id, last_name, depth FROM chain ORDER BY depth, employee_id;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "3. The numbers 1 to 10 in a column n." }] },
        { type: "code", lang: "sql", code: "WITH RECURSIVE s AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM s WHERE n < 10) SELECT n FROM s ORDER BY n;", caption: "Solution (from the lesson)" },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Customers above average revenue using a CTE](/questions/q19-customers-above-average-revenue-using-cte), [Top 5 customers by revenue using a CTE](/questions/q20-top-5-customers-by-revenue-using-cte), [Employees above average revenue using multiple CTEs](/questions/q21-employees-above-average-revenue-using-multiple-ctes), [Top employee by revenue using 3 CTEs](/questions/q22-top-employee-by-revenue-using-3-ctes).",
            "**Concept guide:** [CTE](/concepts/cte).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WITH name AS (...)` names a step; the main query reads it like a table.",
    "Several CTEs: one `WITH`, separated by commas; later ones can read earlier ones.",
    "`WITH RECURSIVE` = anchor `UNION ALL` recursive step; each round reads only the previous round.",
    "The recursion stops when a round returns no rows: always give it a stopping condition.",
    "Use `UNION ALL` in recursion unless you want de-duplication (and its cost).",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 6, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
  ],
});
