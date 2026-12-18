import { defineHandwrittenNote } from "../../../lib/dual/types";

const ORD_SETUP =
  "CREATE TABLE orders (order_id int, customer_id text, amount numeric);\nINSERT INTO orders VALUES (1, 'ALFKI', 30), (2, 'ALFKI', 50), (3, 'BONAP', 20), (4, 'BONAP', 60), (5, 'BONAP', 40);";

const MONTHLY_SETUP =
  "CREATE TABLE monthly (month date, revenue numeric);\nINSERT INTO monthly VALUES ('1997-01-01', 100), ('1997-02-01', 200), ('1997-03-01', 300), ('1997-04-01', 600);";

/** Handwritten counterpart of content/concepts/window-functions.md (/concepts/window-functions). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:window-functions",
  sourceHash: "89f38a42a772",
  title: "Window functions",
  summary: "A window function computes a value for each row from a set of related rows (its window) without collapsing them like GROUP BY, so detail rows and aggregates, ranks or neighbouring values sit side by side; OVER (...) with PARTITION BY, ORDER BY and a frame defines the window.",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. Both source SQL blocks verbatim; annotations checked. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). Top-5 employee table (revenue, pct_of_total, rnk) and '8 employees in all' (Steven has no orders) verified. Frame, LAST_VALUE and RANGE vs ROWS examples verified by the gate.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "Keep every row, add a computed column",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Window function", md: "Computes a value **for each row** using a set of related rows (its **window**), **without collapsing** those rows the way `GROUP BY` does. Recognised by its `OVER (...)` clause." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer_id", "order_id", "amount"], rows: [["ALFKI", "1", "30"], ["ALFKI", "2", "50"], ["BONAP", "3", "20"], ["BONAP", "4", "60"], ["BONAP", "5", "40"]], caption: "orders: 5 rows" }],
          op: "SUM(amount) OVER (PARTITION BY customer_id)",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "order_id", "amount", "customer_total"], rows: [["ALFKI", "1", "30", "80"], ["ALFKI", "2", "50", "80"], ["BONAP", "3", "20", "120"], ["BONAP", "4", "60", "120"], ["BONAP", "5", "40", "120"]], highlightCols: [3], tone: "result" },
          caption: "Real result of the example in section 4 (PGlite). Still 5 rows: each one now carries its customer's total. `GROUP BY customer_id` would have returned 2 rows.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the OVER clause",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "function_name(expression) OVER (\n    PARTITION BY partition_col      -- optional: restart per group\n    ORDER BY sort_col               -- optional: defines row order\n    ROWS BETWEEN start AND end      -- optional: frame\n)",
          annotations: [
            { line: 2, note: "**Which rows** belong together." },
            { line: 3, note: "**In what order** inside each partition." },
            { line: 4, note: "**How many** ordered rows count for the current row." },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "Ranking", md: "`ROW_NUMBER()`, `RANK()`, `DENSE_RANK()`, `NTILE(n)`, `PERCENT_RANK()`", tone: "definition" },
            { term: "Offset", md: "`LAG()`, `LEAD()`, `FIRST_VALUE()`, `LAST_VALUE()`", tone: "advanced" },
            { term: "Aggregates as windows", md: "`SUM()`, `AVG()`, `COUNT()`, `MIN()`, `MAX()`", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: revenue, share and rank per employee",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for each employee, show total revenue, their share of company revenue, and their rank." },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue,\n       ROUND((100 * SUM(od.unit_price * od.quantity * (1 - od.discount))\n              / SUM(SUM(od.unit_price * od.quantity * (1 - od.discount))) OVER ())::numeric, 1) AS pct_of_total,\n       RANK() OVER (ORDER BY SUM(od.unit_price * od.quantity * (1 - od.discount)) DESC) AS rnk\nFROM employees e\nJOIN orders o         ON o.employee_id = e.employee_id\nJOIN order_details od ON od.order_id   = o.order_id\nGROUP BY e.employee_id, e.first_name\nORDER BY rnk;",
          annotations: [
            { line: 3, note: "Group aggregate: one revenue per employee." },
            { line: 5, note: "`SUM(SUM(...)) OVER ()`: inner = group total, outer = sum of all group totals." },
            { line: 6, note: "Rank the **groups** by their total." },
            { line: 10, note: "Windows run after this, on the grouped rows." },
          ],
        },
        { type: "table", columns: ["employee_id", "first_name", "revenue", "pct_of_total", "rnk"], rows: [[6, "Michael", "32276.55", "23.9", 1], [4, "Margaret", "22617.81", "16.8", 2], [2, "Andrew", "16311.83", "12.1", 3], [9, "Anne", "14310.56", "10.6", 4], [1, "Nancy", "13542.17", "10.0", 5]], caption: "**Illustrative result (top 5)** as the guide labels it. Re-running the query on the site's Northwind data in PGlite gave these same five rows (8 employees in all)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "SUM(SUM(...)) OVER (): two levels",
            desc: "Order lines are grouped per employee and summed: that inner SUM is the group aggregate. The outer SUM with an empty OVER treats the whole grouped result as one window and adds up all group totals, putting the company total on every row. Dividing gives each employee's share.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "lines", label: "order lines", shape: "db" },
              { id: "inner", label: "inner SUM", sub: "GROUP BY employee", tone: "definition" },
              { id: "outer", label: "outer SUM … OVER ()", sub: "all group totals", tone: "advanced" },
              { id: "pct", label: "pct_of_total", sub: "group / company × 100", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "lines", to: "inner", label: "1 row per employee" },
              { from: "inner", to: "outer", label: "OVER () = whole result" },
              { from: "outer", to: "pct", label: "same total on every row" },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Empty `OVER ()` = \"the whole result set is one window\"." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: when, partitions, order, frames",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where window functions run",
            desc: "FROM, WHERE, GROUP BY and HAVING run first. Window functions are computed next, at the SELECT stage, on the grouped rows. ORDER BY and LIMIT come after. So windows see grouped rows, and WHERE cannot filter on them.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pre", label: "FROM · WHERE", sub: "rows" },
              { id: "grp", label: "GROUP BY · HAVING", sub: "groups" },
              { id: "win", label: "window functions", sub: "OVER (…)", tone: "advanced" },
              { id: "post", label: "ORDER BY · LIMIT", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "pre", to: "grp" },
              { from: "grp", to: "win", label: "sees grouped rows" },
              { from: "win", to: "post" },
            ],
            notes: [{ target: "pre", md: "Cannot filter on a window here.", tone: "warning", side: "bottom" }],
          },
        },
        {
          type: "steps",
          items: [
            { title: "PARTITION BY splits rows into independent windows", md: "Like `GROUP BY`, but rows are not merged." },
            { title: "ORDER BY inside OVER defines sequence", md: "Ranking and `LAG`/`LEAD` need it. For aggregates, adding `ORDER BY` turns the result into a **running** value." },
            { title: "The frame limits which ordered rows count", md: "With `ORDER BY` and no explicit frame the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: that is why `SUM() OVER (ORDER BY month)` is a [running total](/concepts/running-total). A 3-month moving average uses `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`.", tone: "advanced" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Partition total, rank and previous value on one row",
            lang: "sql",
            setup: ORD_SETUP,
            code: "SELECT customer_id, order_id, amount,\n       SUM(amount) OVER (PARTITION BY customer_id) AS customer_total,\n       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY amount DESC) AS rn,\n       LAG(amount) OVER (PARTITION BY customer_id ORDER BY order_id) AS prev_amount\nFROM orders\nORDER BY customer_id, order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "amount", "customer_total", "rn", "prev_amount"], rows: [["ALFKI", "1", "30", "80", "2", null], ["ALFKI", "2", "50", "80", "1", "30"], ["BONAP", "3", "20", "120", "3", null], ["BONAP", "4", "60", "120", "1", "20"], ["BONAP", "5", "40", "120", "2", "60"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `ORDER BY`: the whole partition is the window, so every row gets the customer total." },
              { lines: [3, 3], md: "Numbering restarts per customer, biggest amount first." },
              { lines: [4, 4], md: "The previous order's amount; the first order of each customer has none (NULL)." },
            ],
          },
        },
        {
          type: "array",
          name: "revenue by month (ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          values: [100, 200, 300, 600],
          highlight: { cells: [[1], [2], [3]], tone: "advanced" },
          caption: "The frame for April: April plus the 2 preceding months, (200 + 300 + 600) / 3 = 366.67, as in the example below.",
        },
        {
          type: "example",
          example: {
            title: "Running total (default frame) and 3-month moving average",
            lang: "sql",
            setup: MONTHLY_SETUP,
            code: "SELECT month, revenue,\n       SUM(revenue) OVER (ORDER BY month) AS running_total,\n       ROUND(AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg_3\nFROM monthly\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "running_total", "moving_avg_3"], rows: [["1997-01-01", "100", "100", "100.00"], ["1997-02-01", "200", "300", "150.00"], ["1997-03-01", "300", "600", "200.00"], ["1997-04-01", "600", "1200", "366.67"]] },
            walkthrough: [
              { lines: [2, 2], md: "Default frame: start of partition to current row, so a running total." },
              { lines: [3, 3], md: "Explicit frame: at most 3 rows; January and February average fewer rows." },
            ],
          },
        },
        { type: "prose", md: "**Named window:** define the `OVER` clause once and reuse it." },
        {
          type: "code", lang: "sql",
          code: "-- Named window: reuse one definition\nSELECT product_name, unit_price,\n       RANK()       OVER w AS rnk,\n       DENSE_RANK() OVER w AS dense_rnk\nFROM products\nWINDOW w AS (ORDER BY unit_price DESC);",
          annotations: [{ line: 6, note: "`WINDOW` sits after `FROM`/`WHERE`/`GROUP BY`/`HAVING`; both functions use `w`." }],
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
            "**Filtering in `WHERE`.** `WHERE RANK() OVER (...) = 1` fails (PGlite: `window functions are not allowed in WHERE`). Wrap the query in a CTE and filter outside.",
            "**Mixing levels.** Windows over raw order lines give line-level results. Aggregate first (often in a CTE), then apply the window.",
            "**Expecting fewer rows.** A window function never removes rows. Use `GROUP BY` for one row per group.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Default frame surprise with LAST_VALUE",
            lang: "sql",
            setup: MONTHLY_SETUP,
            code: "SELECT month, revenue,\n       LAST_VALUE(revenue) OVER (ORDER BY month) AS last_default,\n       LAST_VALUE(revenue) OVER (ORDER BY month\n           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_full\nFROM monthly\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "last_default", "last_full"], rows: [["1997-01-01", "100", "100", "600"], ["1997-02-01", "200", "200", "600"], ["1997-03-01", "300", "300", "600"], ["1997-04-01", "600", "600", "600"]] },
            walkthrough: [
              { lines: [2, 2], md: "The default frame ends at the current row, so the \"last\" value is the current row's own." },
              { lines: [3, 4], md: "Extend the frame to the end of the partition to get the real last value." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "RANGE vs ROWS when ORDER BY values tie",
            lang: "sql",
            setup: "CREATE TABLE sales (d date, amount numeric, id int);\nINSERT INTO sales VALUES ('1997-01-01', 10, 1), ('1997-01-02', 20, 2), ('1997-01-02', 5, 3), ('1997-01-03', 1, 4);",
            code: "SELECT d, amount,\n       SUM(amount) OVER (ORDER BY d) AS range_default,\n       SUM(amount) OVER (ORDER BY d, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_frame\nFROM sales\nORDER BY d, id;",
            run: "pglite",
            output: { kind: "table", columns: ["d", "amount", "range_default", "rows_frame"], rows: [["1997-01-01", "10", "10", "10"], ["1997-01-02", "20", "35", "30"], ["1997-01-02", "5", "35", "35"], ["1997-01-03", "1", "36", "36"]] },
            walkthrough: [
              { lines: [2, 2], md: "Both 01-02 rows are peers under `RANGE`: each shows 35, the total including both." },
              { lines: [3, 3], md: "`ROWS` (plus a tiebreaker) gives a strict row-by-row running total: 30, then 35." },
            ],
          },
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "Window function or alternative?",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Need → window function → alternative",
          columns: [{ title: "Window function", tone: "advanced" }, { title: "Alternative" }],
          rows: [
            { label: "Group total next to each row", cells: ["`SUM(x) OVER (PARTITION BY g)`", "Join to a grouped subquery"] },
            { label: "Top N per group", cells: ["`ROW_NUMBER()` + filter", "`LATERAL`, correlated subquery"] },
            { label: "Previous row value", cells: ["`LAG()`", "Self-join on row number"] },
            { label: "Running total", cells: ["`SUM() OVER (ORDER BY ...)`", "Correlated subquery (slow)"] },
          ],
          note: "Use `GROUP BY` alone when you only need one summary row per group. See [aggregate functions](/concepts/aggregate-functions) and [GROUP BY and HAVING](/concepts/group-by-having).",
        },
        {
          type: "example",
          example: {
            title: "GROUP BY collapses, OVER keeps",
            lang: "sql",
            setup: ORD_SETUP,
            code: "SELECT 'GROUP BY' AS method, customer_id, SUM(amount) AS total, NULL::int AS order_id\nFROM orders GROUP BY customer_id\nUNION ALL\nSELECT 'OVER (PARTITION BY)', customer_id, SUM(amount) OVER (PARTITION BY customer_id), order_id\nFROM orders\nORDER BY 1, 2, 4;",
            run: "pglite",
            output: { kind: "table", columns: ["method", "customer_id", "total", "order_id"], rows: [["GROUP BY", "ALFKI", "80", null], ["GROUP BY", "BONAP", "120", null], ["OVER (PARTITION BY)", "ALFKI", "80", "1"], ["OVER (PARTITION BY)", "ALFKI", "80", "2"], ["OVER (PARTITION BY)", "BONAP", "120", "3"], ["OVER (PARTITION BY)", "BONAP", "120", "4"], ["OVER (PARTITION BY)", "BONAP", "120", "5"]] },
            walkthrough: [
              { lines: [1, 2], md: "2 rows: one per customer, `order_id` is gone." },
              { lines: [4, 5], md: "5 rows: same totals, every order kept." },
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
        "What is the difference between GROUP BY and a window function?",
        "Why can't I use a window function in WHERE?",
        "What does PARTITION BY do?",
        "What is a window frame?",
        "What does OVER () with nothing inside mean?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "GROUP BY vs window function?", md: "`GROUP BY` collapses rows to one per group. A window function keeps every input row and adds a computed column. Combine them: aggregate with `GROUP BY`, then rank the groups with a window." },
            { title: "Why not in WHERE?", md: "`WHERE` is evaluated before window functions are computed. Compute it in a subquery or CTE, then filter on the alias outside." },
            { title: "What does PARTITION BY do?", md: "Divides rows into groups; the function restarts per group. Without it, the whole result is one partition." },
            { title: "What is a window frame?", md: "The subset of ordered rows in the partition an aggregate uses for the current row, e.g. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`. Drives moving averages and running totals." },
            { title: "OVER () with nothing inside?", md: "The window is the entire result set. `SUM(x) OVER ()` puts the grand total on every row: percent of total." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Window = value per row from related rows; rows are never removed.",
    "`PARTITION BY` = which rows, `ORDER BY` = sequence, frame = how many.",
    "With `ORDER BY` and no frame: running value (`RANGE ... CURRENT ROW`).",
    "`OVER ()` = whole result: grand total on every row.",
    "Runs after `GROUP BY`/`HAVING`: filter in an outer query.",
    "`LAST_VALUE` and ties need an explicit `ROWS` frame.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
