import { defineHandwrittenNote } from "../../../lib/dual/types";

const ORDERS_SETUP =
  "CREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO orders VALUES\n  (1, 'ALFKI', '1997-08-25'), (2, 'ALFKI', '1997-10-03'), (3, 'ALFKI', '1997-10-13'),\n  (4, 'BONAP', '1997-01-07'), (5, 'BONAP', '1997-03-12');";

const OFFSETS_ROWS = [
  ["ALFKI", "1", "1997-08-25", null, "1997-10-03", null, "0"],
  ["ALFKI", "2", "1997-10-03", "1997-08-25", "1997-10-13", null, "1"],
  ["ALFKI", "3", "1997-10-13", "1997-10-03", null, "1", "2"],
  ["BONAP", "4", "1997-01-07", null, "1997-03-12", null, "0"],
  ["BONAP", "5", "1997-03-12", "1997-01-07", null, null, "4"],
];

/** Handwritten counterpart of content/concepts/lag-and-lead.md (/concepts/lag-and-lead). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:lag-and-lead",
  sourceHash: "50c28814de65",
  title: "LAG and LEAD: look at the previous and next row",
  summary: "LAG and LEAD are window functions that read a value from an earlier or later row of the same partition, replacing the previous-row self-join for gaps between events and period-over-period change.",
  author: "C2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. BONAP re-run matches (10347 / 10304 / 10256, 868 and 8 days); partition diagram edges (LAG reads previous, LEAD next, NULL at edges) correct; all 6 source mistakes covered; code verbatim; links exist.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 11 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B 7-column tables wrap dates and ids mid-token (1997/-08-/25, cust/omer_id)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "LAG and LEAD", md: "Window functions that read a value from **another row in the same window**: `LAG` looks **backward**, `LEAD` looks **forward**. They replace the classic self-join on \"previous row\"." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "LAG and LEAD point to neighbours inside one partition",
            desc: "Partition ALFKI holds orders 1, 2, 3 in date order; partition BONAP holds orders 4 and 5. LAG of order 2 reads order 1, LEAD of order 2 reads order 3. LAG of the first row in a partition and LEAD of the last row have no neighbour and return NULL; they never cross into the other customer's partition.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "p1", label: "PARTITION customer_id = ALFKI", tone: "definition" },
              { id: "p2", label: "PARTITION customer_id = BONAP", tone: "advanced" },
            ],
            nodes: [
              { id: "n1", label: "NULL", sub: "no previous row", tone: "warning", shape: "note", group: "p1" },
              { id: "a1", label: "order 1", sub: "1997-08-25", group: "p1" },
              { id: "a2", label: "order 2 (current)", sub: "1997-10-03", tone: "highlight", group: "p1" },
              { id: "a3", label: "order 3", sub: "1997-10-13", group: "p1" },
              { id: "b4", label: "order 4", sub: "1997-01-07", group: "p2" },
              { id: "b5", label: "order 5", sub: "1997-03-12", group: "p2" },
              { id: "n2", label: "NULL", sub: "no next row", tone: "warning", shape: "note", group: "p2" },
            ],
            edges: [
              { id: "lag", from: "a2", to: "a1", label: "LAG = 1997-08-25", tone: "definition" },
              { id: "lead", from: "a2", to: "a3", label: "LEAD = 1997-10-13", tone: "result" },
              { id: "first", from: "a1", to: "n1", label: "LAG", style: "dashed", tone: "warning" },
              { id: "last", from: "b5", to: "n2", label: "LEAD", style: "dashed", tone: "warning" },
            ],
            steps: [
              { label: "Partition and order the rows", show: ["a1", "a2", "a3", "b4", "b5"] },
              { label: "LAG reads one row back, LEAD one row forward", show: ["lag", "lead"] },
              { label: "Edges of a partition return NULL", show: ["n1", "first", "n2", "last"] },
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
          code: "LAG(expression [, offset [, default]])  OVER (PARTITION BY grp ORDER BY sort_col)\nLEAD(expression [, offset [, default]]) OVER (PARTITION BY grp ORDER BY sort_col)",
          annotations: [
            { line: 1, note: "`offset` defaults to **1**: the row right before." },
            { line: 2, note: "`default` is returned when no such row exists; otherwise NULL." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer_id", "order_id", "order_date"], rows: [["ALFKI", 1, "1997-08-25"], ["ALFKI", 2, "1997-10-03"], ["ALFKI", 3, "1997-10-13"], ["BONAP", 4, "1997-01-07"], ["BONAP", 5, "1997-03-12"]], caption: "orders" }],
          op: "LAG(order_date) · LEAD(order_date) · LAG(order_id, 2) · LAG(order_id, 1, 0)  OVER (PARTITION BY customer_id ORDER BY order_date, order_id)",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "order_id", "order_date", "prev_order", "next_order", "two_back", "prev_or_0"], rows: OFFSETS_ROWS, highlightRows: [0, 3], tone: "result" },
          caption: "Real result of the example below (PGlite). Highlighted rows start a partition: `LAG` is NULL there, and `prev_or_0` shows the default 0 instead.",
        },
        {
          type: "example",
          example: {
            title: "Offset, default and partition, side by side",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: "SELECT customer_id, order_id, order_date,\n       LAG(order_date)  OVER w          AS prev_order,\n       LEAD(order_date) OVER w          AS next_order,\n       LAG(order_id, 2) OVER w          AS two_back,\n       LAG(order_id, 1, 0) OVER w       AS prev_or_0\nFROM orders\nWINDOW w AS (PARTITION BY customer_id ORDER BY order_date, order_id)\nORDER BY customer_id, order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "order_date", "prev_order", "next_order", "two_back", "prev_or_0"], rows: OFFSETS_ROWS },
            walkthrough: [
              { lines: [2, 3], md: "One row back and one row forward; NULL at the partition edges." },
              { lines: [4, 4], md: "Offset 2: only ALFKI's third order has a row two back (order 1)." },
              { lines: [5, 5], md: "Third argument = default: 0 instead of NULL on each first row." },
              { lines: [7, 7], md: "A named `WINDOW` saves repeating the same `OVER (...)`." },
            ],
          },
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: BONAP's order gaps",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for customer BONAP, show each order with the previous order date, days since that order, and the next order date." },
        {
          type: "code", lang: "sql",
          code: "WITH x AS (\n    SELECT o.customer_id,\n           o.order_id,\n           o.order_date,\n           LAG(o.order_date)  OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS prev_order,\n           LEAD(o.order_date) OVER (PARTITION BY o.customer_id ORDER BY o.order_date, o.order_id) AS next_order\n    FROM orders o\n)\nSELECT customer_id, order_id, order_date, prev_order,\n       order_date - prev_order AS days_since_prev,\n       next_order\nFROM x\nWHERE customer_id = 'BONAP'\nORDER BY order_date, order_id;",
          annotations: [
            { line: 5, note: "`order_id` breaks same-day ties." },
            { line: 7, note: "The window runs over **all** orders." },
            { line: 10, note: "DATE − DATE = integer days." },
            { line: 13, note: "Filter **after** the window." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same rows):", tone: "warning" },
        { type: "table", columns: ["customer_id", "order_id", "order_date", "prev_order", "days_since_prev", "next_order"], rows: [["BONAP", 10347, "1996-04-16", null, null, "1998-09-01"], ["BONAP", 10304, "1998-09-01", "1996-04-16", 868, "1998-09-09"], ["BONAP", 10256, "1998-09-09", "1998-09-01", 8, null]], highlightRows: [0, 2] },
        { type: "margin", tone: "definition", md: "First order: no previous row → `LAG` NULL, so `days_since_prev` is NULL too. Last order: no next row → `LEAD` NULL." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "PARTITION BY customer_id", md: "Keeps each customer's history separate: one customer's first order never looks at another customer's last order." },
            { title: "ORDER BY order_date, order_id", md: "Defines \"previous\" and \"next\". The `order_id` tiebreaker makes same-day orders deterministic." },
            { title: "Window first, filter after", md: "The window runs on all orders; the outer query filters to one customer. Filtering on other columns (a date range) **before** `LAG` can remove the row you wanted to compare against." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "order_date"], rows: [[1, "1997-11-20"], [2, "1997-12-15"], [3, "1998-01-10"], [4, "1998-02-01"]], caption: "orders" }],
          op: "WHERE order_date >= '1998-01-01' before vs after LAG",
          opLang: "sql",
          output: { type: "table", columns: ["method", "order_id", "order_date", "prev_order"], rows: [["filter inside", "3", "1998-01-10", null], ["filter inside", "4", "1998-02-01", "1998-01-10"], ["filter outside", "3", "1998-01-10", "1997-12-15"], ["filter outside", "4", "1998-02-01", "1998-01-10"]], highlightRows: [0, 2], tone: "warning" },
          caption: "Real result of the example below (PGlite). Filtering inside removed 1997-12-15, so the first 1998 order lost its true previous date.",
        },
        {
          type: "example",
          example: {
            title: "Filtering before the window loses the previous row",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (1, '1997-11-20'), (2, '1997-12-15'), (3, '1998-01-10'), (4, '1998-02-01');",
            code: "SELECT 'filter inside' AS method, order_id, order_date, prev_order\nFROM (SELECT order_id, order_date,\n             LAG(order_date) OVER (ORDER BY order_date) AS prev_order\n      FROM orders\n      WHERE order_date >= '1998-01-01') a\nUNION ALL\nSELECT 'filter outside', order_id, order_date, prev_order\nFROM (SELECT order_id, order_date,\n             LAG(order_date) OVER (ORDER BY order_date) AS prev_order\n      FROM orders) b\nWHERE order_date >= '1998-01-01'\nORDER BY method, order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["method", "order_id", "order_date", "prev_order"], rows: [["filter inside", "3", "1998-01-10", null], ["filter inside", "4", "1998-02-01", "1998-01-10"], ["filter outside", "3", "1998-01-10", "1997-12-15"], ["filter outside", "4", "1998-02-01", "1998-01-10"]] },
            walkthrough: [
              { lines: [5, 5], md: "`WHERE` runs before the window: the 1997 rows are gone when `LAG` looks back." },
              { lines: [10, 11], md: "Window over every row, then filter: order 3 keeps 1997-12-15." },
            ],
          },
        },
        { type: "callout", tone: "advanced", title: "Month-over-month change", md: "Aggregate revenue per month in a CTE, then `LAG` the monthly total. That is the core of [Month-over-Month Revenue Change](/questions/q152-month-over-month-revenue-change); for yearly comparison see [year-over-year growth](/concepts/year-over-year-growth)." },
        {
          type: "code", lang: "sql",
          code: "WITH monthly AS (\n    SELECT DATE_TRUNC('month', o.order_date)::date AS month,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT month,\n       ROUND(revenue::numeric, 2) AS revenue,\n       ROUND((revenue - LAG(revenue) OVER (ORDER BY month))::numeric, 2) AS change\nFROM monthly\nORDER BY month;",
          annotations: [
            { line: 2, note: "Step 1: one row per month." },
            { line: 10, note: "Step 2: this month minus the previous **row**. No `PARTITION BY`: one series." },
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
          type: "bullets", style: "cross",
          items: [
            "**No `PARTITION BY`**: gaps are computed across customers, mixing unrelated histories.",
            "**Missing tiebreaker**: two orders on the same date may swap between runs, changing the \"previous\" row.",
            "**Filtering before the window**: `WHERE order_date >= '1998-01-01'` inside the windowed query gives the first 1998 row NULL instead of its true previous value (see the example above).",
            "**Treating NULL as zero**: the first row's difference is NULL, not 0. Use `LAG(x, 1, 0)` or `COALESCE` only if zero is actually correct.",
          ],
        },
        { type: "callout", tone: "warning", title: "Previous row ≠ previous month; and divide safely", md: "`LAG` returns the previous **row**. If months are missing, the comparison spans a gap. For percent change wrap the denominator with `NULLIF(prev, 0)`." },
        {
          type: "example",
          example: {
            title: "A missing month and a zero month",
            lang: "sql",
            setup: "CREATE TABLE monthly (month date, revenue numeric);\nINSERT INTO monthly VALUES ('1997-01-01', 100), ('1997-02-01', 0), ('1997-04-01', 150);",
            code: "SELECT month,\n       revenue,\n       LAG(month) OVER (ORDER BY month) AS compared_with,\n       revenue - LAG(revenue) OVER (ORDER BY month) AS change,\n       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))\n             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS pct_change\nFROM monthly\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "compared_with", "change", "pct_change"], rows: [["1997-01-01", "100", null, null, null], ["1997-02-01", "0", "1997-01-01", "-100", "-100.0"], ["1997-04-01", "150", "1997-02-01", "150", null]] },
            walkthrough: [
              { lines: [3, 3], md: "April is compared with **February**: March has no row." },
              { lines: [5, 6], md: "February's revenue is 0, so `NULLIF` makes April's percentage NULL instead of a division-by-zero error." },
            ],
          },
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
          title: "Need → function",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Value from previous / next row", cells: ["`LAG` / `LEAD`"], verdict: "good" },
            { label: "Value N rows away", cells: ["`LAG(x, N)`"] },
            { label: "First or last value in the group", cells: ["`FIRST_VALUE` / `LAST_VALUE` with a full frame"] },
            { label: "Cumulative value up to this row", cells: ["`SUM() OVER (ORDER BY ...)`, see [running total](/concepts/running-total)"] },
            { label: "Databases without window functions", cells: ["Self-join on `ROW_NUMBER`, or correlated `MAX(date) WHERE date < current`"] },
          ],
          note: "Average gap between events: compute the gap with `LAG`, then `AVG` it per group, as in [Average Gap Between Employee Orders](/questions/q158-average-gap-between-employee-orders).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between LAG and LEAD?",
        "How do you calculate days between consecutive orders per customer?",
        "How do you compute month-over-month growth in SQL?",
        "What does LAG return for the first row?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "LAG vs LEAD?", md: "`LAG` reads an earlier row in the window order, `LEAD` a later one. Both take an optional offset and default, and both need `ORDER BY` inside `OVER` to be meaningful." },
            { title: "Days between consecutive orders per customer?", md: "`order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date)`. Date minus date is an integer day count; the first order per customer is NULL." },
            { title: "Month-over-month growth?", md: "Aggregate revenue per month in a CTE, then `(revenue - LAG(revenue) OVER (ORDER BY month)) / NULLIF(LAG(revenue) OVER (ORDER BY month), 0)`; × 100 for a percentage." },
            { title: "LAG on the first row?", md: "NULL, unless you pass a default as the third argument, such as `LAG(revenue, 1, 0)`. Choose it carefully: 0 can distort percentage calculations." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`LAG` = previous row, `LEAD` = next row, inside the same partition.",
    "`PARTITION BY` the entity; `ORDER BY` with a tiebreaker.",
    "Edges return NULL unless a default is given: `LAG(x, 1, 0)`.",
    "Compute the window first, filter in an outer query.",
    "Previous row is not the previous month; guard percentages with `NULLIF(prev, 0)`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
