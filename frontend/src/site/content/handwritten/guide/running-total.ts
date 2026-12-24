import { defineHandwrittenNote } from "../../../lib/dual/types";

const MONTHLY_SETUP =
  "CREATE TABLE monthly (month date, revenue numeric);\nINSERT INTO monthly VALUES\n  ('1996-10-01', 100), ('1996-12-01', 50), ('1997-02-01', 70), ('1997-03-01', 30), ('1997-05-01', 20);";

/** Handwritten counterpart of content/concepts/running-total.md (/concepts/running-total). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:running-total",
  sourceHash: "ad5a822aab02",
  title: "Running totals with SUM() OVER",
  summary: "A running total adds each row's value to the sum of all rows before it in a chosen order: SUM(value) OVER (ORDER BY sort_col), restarted per group with PARTITION BY, with ROWS vs RANGE deciding how ties are added.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Worked example re-run matches all 6 printed rows (5217.41 ... 63236.14, ytd 10910.88); 12 distinct months confirm sparsity; ROWS vs RANGE example uses a tiebreaker (deterministic); moving-average frames (April = Jan, Feb, Apr = 60) correct; default RANGE frame matches source :63. Optional: the transform op (:137) omits the `amount` tiebreaker used by the example.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 11 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B numbers split across lines at 390 px (23791.4/7, 52325.2/6)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Running total = cumulative sum", md: "Each row gets its own value **plus the sum of all rows before it** in a given order: `SUM(value) OVER (ORDER BY sort_col)`. Add `PARTITION BY` to restart it per group, e.g. year-to-date." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["1996-10-01", 100], ["1996-12-01", 50], ["1997-02-01", 70], ["1997-03-01", 30], ["1997-05-01", 20]], caption: "one row per month" }],
          op: "SUM OVER (ORDER BY month) · SUM OVER (PARTITION BY year ORDER BY month) · SUM OVER ()",
          opLang: "sql",
          output: { type: "table", columns: ["month", "revenue", "running_total", "ytd", "grand_total"], rows: [["1996-10-01", "100", "100", "100", "270"], ["1996-12-01", "50", "150", "150", "270"], ["1997-02-01", "70", "220", "70", "270"], ["1997-03-01", "30", "250", "100", "270"], ["1997-05-01", "20", "270", "120", "270"]], highlightRows: [2], tone: "result" },
          caption: "Real result of the example below (PGlite). `ytd` restarts in the first 1997 row; `running_total` keeps growing; an empty `OVER ()` puts the grand total on every row.",
        },
        {
          type: "example",
          example: {
            title: "Running total, year-to-date and grand total",
            lang: "sql",
            setup: MONTHLY_SETUP,
            code: "SELECT month, revenue,\n       SUM(revenue) OVER (ORDER BY month) AS running_total,\n       SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month)\n                          ORDER BY month) AS ytd,\n       SUM(revenue) OVER ()                AS grand_total\nFROM monthly\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "running_total", "ytd", "grand_total"], rows: [["1996-10-01", "100", "100", "100", "270"], ["1996-12-01", "50", "150", "150", "270"], ["1997-02-01", "70", "220", "70", "270"], ["1997-03-01", "30", "250", "100", "270"], ["1997-05-01", "20", "270", "120", "270"]] },
            walkthrough: [
              { lines: [2, 2], md: "100, 100 + 50, 150 + 70, …" },
              { lines: [3, 4], md: "Each year is its own window: 1997 starts again at 70." },
              { lines: [5, 5], md: "No `ORDER BY`: the whole table, the same total on every row." },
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
          code: "SELECT sort_col,\n       value,\n       SUM(value) OVER (\n           PARTITION BY group_col           -- optional reset\n           ORDER BY sort_col\n           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW\n       ) AS running_total\nFROM some_table;",
          annotations: [
            { line: 4, note: "Restart the total for each group." },
            { line: 5, note: "Decides which rows count as \"before\"." },
            { line: 6, note: "The frame: partition start → this row." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The running-total frame inside one partition",
            desc: "Rows of a partition sorted by sort_col. The frame for the current row runs from the first row of the partition (UNBOUNDED PRECEDING) to the current row; later rows are outside it. The next partition starts a fresh frame.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "first", label: "first row", sub: "UNBOUNDED PRECEDING", tone: "result" },
              { id: "mid", label: "earlier rows", sub: "in the frame", tone: "result" },
              { id: "cur", label: "CURRENT ROW", sub: "SUM ends here", tone: "definition" },
              { id: "later", label: "later rows", sub: "not yet counted", tone: "graphite", shape: "note" },
              { id: "next", label: "next partition", sub: "starts again at 0", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "first", to: "mid" },
              { from: "mid", to: "cur" },
              { from: "cur", to: "later", style: "dashed" },
              { from: "later", to: "next", label: "PARTITION BY boundary", style: "dotted", tone: "warning" },
            ],
          },
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: monthly, running and year-to-date revenue",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** monthly revenue, the all-time running total, and a year-to-date total that resets every January." },
        {
          type: "code", lang: "sql",
          code: "WITH monthly AS (\n    SELECT DATE_TRUNC('month', o.order_date)::date AS month,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT month,\n       ROUND(revenue::numeric, 2) AS revenue,\n       ROUND(SUM(revenue) OVER (ORDER BY month)::numeric, 2) AS running_total,\n       ROUND(SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month)\n                                ORDER BY month)::numeric, 2) AS ytd\nFROM monthly\nORDER BY month;",
          annotations: [
            { line: 1, note: "Aggregate to one row per month **first**." },
            { line: 10, note: "All-time running total." },
            { line: 11, note: "Resets at each new year." },
          ],
        },
        { type: "prose", md: "**Illustrative result, first rows** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same rows):", tone: "warning" },
        {
          type: "dataframe",
          columns: ["month", "revenue", "running_total", "ytd"],
          rows: [["1996-01-01", "5217.41", "5217.41", "5217.41"], ["1996-04-01", "18574.06", "23791.47", "23791.47"], ["1996-07-01", "19336.35", "43127.82", "43127.82"], ["1996-10-01", "9197.44", "52325.26", "52325.26"], ["1997-02-01", "7450.81", "59776.06", "7450.81"], ["1997-05-01", "3460.08", "63236.14", "10910.89"]],
          highlight: { cells: [[4, 3]], tone: "result" },
          caption: "`ytd` restarts at 1997-02 while `running_total` keeps growing. Months with no orders do not appear: the dataset is sparse.",
        },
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
            { title: "The CTE aggregates to one row per month first", md: "A window over raw order lines would give a line-level cumulative sum." },
            { title: "`ORDER BY month` inside `OVER` says which rows are \"before\"" },
            { title: "Default frame with `ORDER BY` and no frame clause", md: "`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: from the partition start to the current row, **plus its peers** (rows with the same sort value).", tone: "advanced" },
            { title: "`PARTITION BY EXTRACT(YEAR FROM month)` makes each year an independent window" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["sale_day", "amount"], rows: [["1997-01-01", 10], ["1997-01-02", 20], ["1997-01-02", 5], ["1997-01-03", 1]], caption: "two sales on Jan 2 (a tie)" }],
          op: "SUM OVER (ORDER BY sale_day)  vs  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW",
          opLang: "sql",
          output: { type: "table", columns: ["sale_day", "amount", "range_default", "rows_frame"], rows: [["1997-01-01", "10", "10", "10"], ["1997-01-02", "5", "35", "15"], ["1997-01-02", "20", "35", "35"], ["1997-01-03", "1", "36", "36"]], highlightRows: [1, 2], tone: "warning" },
          caption: "Real result of the example below (PGlite). Under the default `RANGE` frame both Jan 2 rows get the combined 35 at once; `ROWS` adds them one at a time.",
        },
        {
          type: "example",
          example: {
            title: "ROWS vs RANGE on a tie",
            lang: "sql",
            setup: "CREATE TABLE sales (sale_day date, amount int);\nINSERT INTO sales VALUES ('1997-01-01', 10), ('1997-01-02', 20), ('1997-01-02', 5), ('1997-01-03', 1);",
            code: "SELECT sale_day, amount,\n       SUM(amount) OVER (ORDER BY sale_day) AS range_default,\n       SUM(amount) OVER (ORDER BY sale_day, amount\n                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_frame\nFROM sales\nORDER BY sale_day, amount;",
            run: "pglite",
            output: { kind: "table", columns: ["sale_day", "amount", "range_default", "rows_frame"], rows: [["1997-01-01", "10", "10", "10"], ["1997-01-02", "5", "35", "15"], ["1997-01-02", "20", "35", "35"], ["1997-01-03", "1", "36", "36"]] },
            walkthrough: [
              { lines: [2, 2], md: "Default frame: the two Jan 2 rows are peers and are summed together." },
              { lines: [3, 4], md: "`ROWS` plus a tiebreaker (`amount`) gives a strict row-by-row total." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Moving average", md: "Swap `SUM` for `AVG` and narrow the frame, as in [Three-Month Moving Average Revenue](/questions/q151-three-month-moving-average-revenue)." },
        {
          type: "code", lang: "sql",
          code: "WITH monthly AS (\n    SELECT DATE_TRUNC('month', o.order_date)::date AS month,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT month,\n       ROUND(revenue::numeric, 2) AS revenue,\n       -- frame: current month and the two rows before it\n       ROUND(AVG(revenue) OVER (ORDER BY month\n                                ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)::numeric, 2) AS moving_avg_3\nFROM monthly\nORDER BY month;",
          annotations: [{ line: 12, note: "Three **rows**, not three calendar months: the data skips months." }],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["1997-01-01", 30], ["1997-02-01", 60], ["1997-04-01", 90], ["1997-05-01", 30]], caption: "March is missing" }],
          op: "AVG OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          opLang: "sql",
          output: { type: "table", columns: ["month", "revenue", "rows_in_frame", "moving_avg_3"], rows: [["1997-01-01", "30", "1", "30.00"], ["1997-02-01", "60", "2", "45.00"], ["1997-04-01", "90", "3", "60.00"], ["1997-05-01", "30", "3", "60.00"]], highlightRows: [0, 1], tone: "warning" },
          caption: "Real result of the example below (PGlite). Rows 1 and 2 average 1 and 2 months; the April frame spans Jan–Apr because March has no row.",
        },
        {
          type: "example",
          example: {
            title: "How many rows each moving-average frame holds",
            lang: "sql",
            setup: "CREATE TABLE monthly (month date, revenue numeric);\nINSERT INTO monthly VALUES\n  ('1997-01-01', 30), ('1997-02-01', 60), ('1997-04-01', 90), ('1997-05-01', 30);",
            code: "SELECT month, revenue,\n       COUNT(*)               OVER w AS rows_in_frame,\n       ROUND(AVG(revenue) OVER w, 2) AS moving_avg_3\nFROM monthly\nWINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "rows_in_frame", "moving_avg_3"], rows: [["1997-01-01", "30", "1", "30.00"], ["1997-02-01", "60", "2", "45.00"], ["1997-04-01", "90", "3", "60.00"], ["1997-05-01", "30", "3", "60.00"]] },
            walkthrough: [
              { lines: [5, 5], md: "One named window, reused by both functions." },
              { lines: [2, 3], md: "The frame grows 1, 2, then stays at 3 rows. A `generate_series` calendar fixes the missing-month problem when it matters." },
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
          left: { title: "Wrong: no ORDER BY", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SUM(revenue) OVER ()" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SUM(revenue) OVER (ORDER BY month)" }] },
          verdict: "An empty `OVER ()` puts the grand total on every row (the `grand_total` column above), not a running total.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Ties under the default `RANGE` frame**: rows sharing an `ORDER BY` value get the combined total at once. Use `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` or a unique tiebreaker.",
            "**Not aggregating first**: running totals over `order_details` give one row per line item. Group by the period in a CTE.",
            "**Outer `ORDER BY` differs from window order**: the window is still right, but the output looks jumbled. Sort the final result the same way.",
            "**Gaps in periods**: missing months simply do not appear. Generate a calendar with `generate_series` and left join if every month must show.",
            "**Correlated subquery**: `(SELECT SUM(...) WHERE month <= m.month)` works but re-scans per row. The window version is a single pass.",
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
          title: "Which window tool?",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Cumulative totals, YTD, running counts", cells: ["`SUM()` / `COUNT()` `OVER (ORDER BY ...)`"], verdict: "good" },
            { label: "Change from previous period", cells: ["`LAG()`; see [LAG and LEAD](/concepts/lag-and-lead)"] },
            { label: "Share of total", cells: ["`value / SUM(value) OVER ()`, as in [Customer Share of Total Revenue](/questions/q154-customer-share-of-total-revenue)"] },
            { label: "Older databases without window functions", cells: ["Correlated subquery or self-join with `<=`, accepting the cost"], verdict: "bad" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Share of total with an empty OVER ()",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, revenue numeric);\nINSERT INTO customers VALUES ('ALFKI', 50), ('BONAP', 30), ('FISSA', 20);",
            code: "SELECT customer_id, revenue,\n       ROUND(100 * revenue / SUM(revenue) OVER (), 1) AS pct_of_total\nFROM customers\nORDER BY customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue", "pct_of_total"], rows: [["ALFKI", "50", "50.0"], ["BONAP", "30", "30.0"], ["FISSA", "20", "20.0"]] },
            walkthrough: [{ lines: [2, 2], md: "Here the grand total on every row is exactly what you want: each value divided by it." }],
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
        "How do you calculate a running total in SQL?",
        "How do you reset a running total each year?",
        "What is the difference between ROWS and RANGE in a running total?",
        "How would you compute a 3-month moving average?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Running total?", md: "`SUM(value) OVER (ORDER BY sort_col)`: each row gets the sum of all rows up to and including itself. Aggregate to the right grain first if there are several rows per period." },
            { title: "Reset each year?", md: "`PARTITION BY` the year: `SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month) ORDER BY month)`. The sum restarts at each partition's first row." },
            { title: "ROWS vs RANGE?", md: "`ROWS` counts physical rows, adding tied values one at a time. `RANGE` treats equal sort values as peers and includes them together. They differ only when the `ORDER BY` column has duplicates." },
            { title: "3-month moving average?", md: "`AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`. The first two rows average fewer than three months; blank them with a `CASE` on `ROW_NUMBER()` if needed." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Running total: `SUM(value) OVER (ORDER BY sort_col)`.",
    "`PARTITION BY` restarts it per group: year-to-date = partition by year.",
    "Default frame is `RANGE ... CURRENT ROW`: ties are added together; `ROWS` adds them one by one.",
    "Aggregate to the period grain first, and sort the output like the window.",
    "`OVER ()` = grand total on every row; moving average = `AVG` with `ROWS BETWEEN n PRECEDING`.",
    "Missing periods do not appear: build a `generate_series` calendar when every period must show.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
