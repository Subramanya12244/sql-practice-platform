import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d052.md (Daily day 52). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d052",
  sourceHash: "0f936f028c17",
  title: "Day 52: Running totals and window frames",
  summary: "An ORDER BY inside OVER turns an aggregate into a running calculation over a window frame, by default RANGE from the partition start to the current row with ties as peers; PARTITION BY restarts it per group, explicit ROWS BETWEEN frames build moving and centred averages, and ROWS with a tie-breaker gives every row its own repeatable total.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC07", notes: ["lead (2026-12-24): visual passed after the renderer fix (sheet.css comparison row labels wrap; labels render through Md). Integrated preview DOM scan int-chrome and int-xb: 0 problems at 1280 and 390 px, light and dark, Chrome and Firefox; WebKit see RENDERER_HARDENING.md.", "lead: fixed 99 px desktop overflow (DOM scan daily-common-07; probe: comparison table right=1379 at 1280, unbreakable code row labels): long labels split into short code spans that can wrap.", "Content: passed. Read side by side with d052.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: revision summary (12 months, first 9/9/9.0, last 8/100/8.0, COUNT 100); `frame starting from current row cannot have preceding rows` exact. Sales and readings tables/transform values recomputed by hand (RANGE 35/35 vs ROWS 30/35; moving and centred averages).", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 14 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs. Frame-bounds diagram is an ordering line, labelled as such.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Compute a running total with `SUM(...) OVER (ORDER BY ...)` and restart it per group with `PARTITION BY`.",
          "Explain the default window frame and how it changes the result when the sort column has ties.",
          "Write explicit frames with `ROWS BETWEEN ... AND ...` to build moving averages and centred averages.",
          "Choose between `ROWS` and `RANGE` for a given task.",
        ] },
      ],
    },
    {
      id: "order-by-changes-aggregate",
      heading: "Adding ORDER BY changes what an aggregate sees",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Adding ORDER BY changes what an aggregate sees", "Without ORDER BY, no running behaviour"],
      blocks: [
        { type: "callout", tone: "definition", title: "Window frame", md: "The part of the partition a row can see. The `ORDER BY` decides which rows are \"earlier\"; the frame decides how many of them are included. With `ORDER BY` and no frame clause, PostgreSQL uses `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: from the first row of the partition up to the current row, **including rows that tie** with it." },
        {
          type: "dataframe",
          name: "sales: one SUM, three windows",
          columns: ["id", "day", "amount", "whole_partition", "range_running", "rows_running"],
          rows: [[1, 1, 10, 80, 10, 10], [2, 2, 20, 80, 35, 30], [3, 2, 5, 80, 35, 35], [4, 3, 30, 80, 65, 65], [5, 4, 15, 80, 80, 80]],
          highlight: { rows: [1, 2], tone: "highlight" },
          caption: "Output of the example below. `OVER ()` (day 49): the same grand total on every row. Add `ORDER BY`: a **running total**. Rows 2 and 3 share day 2, so the default `RANGE` frame gives both 35; `ROWS` with `id` gives 30 then 35.",
        },
        {
          type: "example",
          example: {
            title: "No ORDER BY, default RANGE, explicit ROWS",
            lang: "sql",
            setup: "CREATE TABLE sales (id INTEGER PRIMARY KEY, day INTEGER, amount INTEGER);\nINSERT INTO sales VALUES (1, 1, 10), (2, 2, 20), (3, 2, 5), (4, 3, 30), (5, 4, 15);",
            code: "SELECT id, day, amount,\n       SUM(amount) OVER () AS whole_partition,\n       SUM(amount) OVER (ORDER BY day) AS range_running,\n       SUM(amount) OVER (ORDER BY day, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_running\nFROM sales\nORDER BY day, id;",
            run: "pglite",
            output: { kind: "table", columns: ["id", "day", "amount", "whole_partition", "range_running", "rows_running"], rows: [["1", "1", "10", "80", "10", "10"], ["2", "2", "20", "80", "35", "30"], ["3", "2", "5", "80", "35", "35"], ["4", "3", "30", "80", "65", "65"], ["5", "4", "15", "80", "80", "80"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `ORDER BY`: the frame is the whole partition, same value on every row." },
              { lines: [3, 3], md: "`ORDER BY` switches on the default `RANGE` frame: both day-2 rows see each other (peers)." },
              { lines: [4, 6], md: "`ROWS` plus a unique tie-breaker: each row its own repeatable total." },
            ],
          },
        },
        { type: "margin", md: "No `ORDER BY` in `OVER`: the frame is the whole partition. A frame clause without `ORDER BY` is not meaningful: \"preceding\" has no definition." },
      ],
    },
    {
      id: "running-totals-per-group",
      heading: "Running totals per group",
      kicker: "3",
      layout: "wide",
      covers: ["Running totals per group"],
      blocks: [
        { type: "prose", md: "A running total usually restarts per entity: a customer's cumulative spend, a year's cumulative revenue. Add `PARTITION BY`: rows are split into groups, sorted inside each, and the total restarts at the first row of every group." },
        {
          type: "dataframe",
          name: "Example 2, year_to_date",
          columns: ["month", "revenue", "year_to_date"],
          rows: [["1996-07-01", "19336.35", "43127.82"], ["1996-10-01", "9197.44", "52325.26"], ["1997-02-01", "7450.80", "7450.80"], ["1997-05-01", "3460.08", "10910.88"]],
          highlight: { rows: [2], tone: "result" },
          caption: "Four rows of Example 2's printed output: the first 1997 month starts again from its own revenue.",
        },
      ],
    },
    {
      id: "frame-clauses",
      heading: "Frame clauses",
      kicker: "4",
      layout: "wide",
      covers: ["Frame clauses"],
      blocks: [
        { type: "code", lang: "sql", code: "ROWS BETWEEN 2 PRECEDING AND CURRENT ROW", caption: "The current row and the two before it: at most three rows." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Frame bounds, earliest to latest",
            desc: "The five frame bounds in order along a partition: UNBOUNDED PRECEDING is the first row of the partition, then n PRECEDING, then CURRENT ROW, then n FOLLOWING, then UNBOUNDED FOLLOWING, the last row. A frame is always written from the earlier bound to the later one.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "up", label: "UNBOUNDED PRECEDING", sub: "first row" },
              { id: "np", label: "n PRECEDING" },
              { id: "cr", label: "CURRENT ROW", tone: "definition", shape: "pill" },
              { id: "nf", label: "n FOLLOWING" },
              { id: "uf", label: "UNBOUNDED FOLLOWING", sub: "last row" },
            ],
            edges: [
              { from: "up", to: "np" },
              { from: "np", to: "cr" },
              { from: "cr", to: "nf" },
              { from: "nf", to: "uf" },
            ],
            caption: "`BETWEEN start AND end` always runs left to right on this line. Reversed, e.g. `BETWEEN CURRENT ROW AND 2 PRECEDING`, PostgreSQL reports `frame starting from current row cannot have preceding rows`.",
          },
        },
        { type: "comparison", title: "Same function, different frame", columns: [{ title: "Frame" }, { title: "Answers" }], rows: [
          { label: "`SUM`", cells: ["unbounded preceding to current row", "running total"] },
          { label: "`AVG`", cells: ["2 preceding to current row", "moving average of three rows"] },
          { label: "`AVG`", cells: ["1 preceding to 1 following", "centred average"] },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "value"], rows: [[1, 6], [2, 9], [3, 3], [4, 12], [5, 6]] }],
          op: "AVG(value) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          opLang: "sql",
          output: { type: "table", columns: ["day", "moving_avg_3", "frame_rows", "centred_avg"], rows: [[1, "6.00", 1, "7.50"], [2, "7.50", 2, "6.00"], [3, "6.00", 3, "8.00"], [4, "8.00", 3, "7.00"], [5, "7.00", 3, "9.00"]], highlightRows: [0, 1], tone: "warning" },
          caption: "Output of the example below. A **moving** (rolling) average smooths a series. Near the start the frame is short: day 1 averages one value, day 2 two. Show them, or hide them by comparing `COUNT(*)` with the expected size.",
        },
        {
          type: "example",
          example: {
            title: "Moving average, frame size and centred average",
            lang: "sql",
            setup: "CREATE TABLE readings (day INTEGER PRIMARY KEY, value INTEGER);\nINSERT INTO readings VALUES (1, 6), (2, 9), (3, 3), (4, 12), (5, 6);",
            code: "SELECT day, value,\n       ROUND(AVG(value) OVER w, 2) AS moving_avg_3,\n       COUNT(*) OVER w AS frame_rows,\n       ROUND(AVG(value) OVER (ORDER BY day ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING), 2) AS centred_avg\nFROM readings\nWINDOW w AS (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)\nORDER BY day;",
            run: "pglite",
            output: { kind: "table", columns: ["day", "value", "moving_avg_3", "frame_rows", "centred_avg"], rows: [["1", "6", "6.00", "1", "7.50"], ["2", "9", "7.50", "2", "6.00"], ["3", "3", "6.00", "3", "8.00"], ["4", "12", "8.00", "3", "7.00"], ["5", "6", "7.00", "3", "9.00"]] },
            walkthrough: [
              { lines: [2, 3], md: "Both use the named window `w`; `frame_rows` shows 1, 2, then 3." },
              { lines: [4, 4], md: "Centred: one row each side. Day 1 has no row before, day 5 none after, so both average only two values." },
              { lines: [5, 7], md: "`WINDOW w AS (...)` names the frame once." },
            ],
          },
        },
      ],
    },
    {
      id: "rows-versus-range",
      heading: "ROWS versus RANGE",
      kicker: "5",
      layout: "wide",
      covers: ["ROWS versus RANGE"],
      blocks: [
        { type: "comparison", title: "Two ways to count the frame", columns: [{ title: "ROWS", tone: "definition" }, { title: "RANGE", tone: "advanced" }], rows: [
          { label: "counts", cells: ["physical rows: \"the two rows before this one\"", "values of the sort column: all **peers** (equal values) are in or out together"] },
          { label: "`CURRENT ROW` means", cells: ["this row only", "all peers of this row"] },
          { label: "tied rows", cells: ["each its own total; the order among ties decides who is first", "share one total: two orders on one date show the same figure"] },
          { label: "use for", cells: ["running total of money, with a unique `ORDER BY`: distinct, repeatable", "\"total up to and including this date\": ties as one moment"] },
        ], note: "The default frame is `RANGE`. Numeric offsets in `RANGE` (`RANGE BETWEEN 7 PRECEDING AND CURRENT ROW`) need a single numeric or date-like sort column; not needed today." },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "6",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "\"`SUM() OVER (ORDER BY x)` is just the sum, sorted.\" No: the `ORDER BY` switches on the default frame, a different calculation from `SUM() OVER ()`.",
            "\"A moving average over three rows is over three days.\" It is three **rows**: missing dates make them span more days (day 51: months without data have no row).",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Cumulative revenue against a target, year-to-date figures, rolling seven-day averages and a balance after each transaction all rely on frames. They replace slower, harder-to-read self-joins and correlated subqueries." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "aggregate(expression) OVER (\n  [PARTITION BY group_column]\n  ORDER BY sort_column\n  [ROWS | RANGE BETWEEN frame_start AND frame_end]\n)", annotations: [
          { line: 2, note: "restart per group" },
          { line: 4, note: "optional explicit frame" },
        ] },
        { type: "code", lang: "sql", code: "frame_start / frame_end:\n  UNBOUNDED PRECEDING | n PRECEDING | CURRENT ROW | n FOLLOWING | UNBOUNDED FOLLOWING" },
        { type: "comparison", title: "Five expressions to know", columns: [{ title: "Meaning" }], rows: [
          { label: "`SUM(x) OVER (ORDER BY t)`", cells: ["running total with the default frame (ties share a total)"] },
          { label: "`SUM(x) OVER (ORDER BY t, id` `ROWS BETWEEN UNBOUNDED PRECEDING` `AND CURRENT ROW)`", cells: ["running total, one distinct value per row"] },
          { label: "`AVG(x) OVER (ORDER BY t` `ROWS BETWEEN 2 PRECEDING` `AND CURRENT ROW)`", cells: ["moving average of the last three rows"] },
          { label: "`AVG(x) OVER (ORDER BY t` `ROWS BETWEEN 1 PRECEDING` `AND 1 FOLLOWING)`", cells: ["centred average of three rows"] },
          { label: "`COUNT(*) OVER (...` `ROWS BETWEEN 2 PRECEDING` `AND CURRENT ROW)`", cells: ["number of rows actually in the frame"] },
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: running revenue, restarted each year",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: a running total of monthly revenue", "Example 2: restart the total each year"],
      blocks: [
        { type: "code", lang: "sql", code: "WITH monthly AS (\n  SELECT date_trunc('month', o.order_date)::date AS month,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY 1\n)\nSELECT month, revenue,\n       SUM(revenue) OVER (ORDER BY month) AS running_revenue,\n       ROUND(100.0 * SUM(revenue) OVER (ORDER BY month) / SUM(revenue) OVER (), 1) AS pct_of_total\nFROM monthly\nORDER BY month\nLIMIT 6;", caption: "Example 1", annotations: [
          { line: 9, note: "running total" },
          { line: 10, note: "OVER (): grand total" },
        ] },
        { type: "code", lang: "text", code: "month | revenue | running_revenue | pct_of_total\n1996-01-01 | 5217.41 | 5217.41 | 3.8\n1996-04-01 | 18574.06 | 23791.47 | 17.2\n1996-07-01 | 19336.35 | 43127.82 | 31.2\n1996-10-01 | 9197.44 | 52325.26 | 37.8\n1997-02-01 | 7450.80 | 59776.06 | 43.2\n1997-05-01 | 3460.08 | 63236.14 | 45.7", caption: "Output shown in the lesson (re-run on PGlite with the course's Northwind: identical). Last column: share of the final total reached so far." },
        { type: "code", lang: "sql", code: "WITH monthly AS (\n  SELECT date_trunc('month', o.order_date)::date AS month,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY 1\n)\nSELECT month, revenue,\n       SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month) ORDER BY month) AS year_to_date\nFROM monthly\nORDER BY month\nLIMIT 8;", caption: "Example 2: `EXTRACT` returns the year as a number.", annotations: [
          { line: 9, note: "restart when the year changes" },
        ] },
        { type: "code", lang: "text", code: "month | revenue | year_to_date\n1996-01-01 | 5217.41 | 5217.41\n1996-04-01 | 18574.06 | 23791.47\n1996-07-01 | 19336.35 | 43127.82\n1996-10-01 | 9197.44 | 52325.26\n1997-02-01 | 7450.80 | 7450.80\n1997-05-01 | 3460.08 | 10910.88\n1997-08-01 | 17801.84 | 28712.72\n1997-11-01 | 11346.05 | 40058.77", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: RANGE versus ROWS on ties, a moving average",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 3: RANGE (default) versus ROWS on ties", "Example 4: a moving average and the frame size"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT order_id, order_date, freight,\n       SUM(freight) OVER (ORDER BY order_date) AS range_total,\n       SUM(freight) OVER (ORDER BY order_date, order_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_total\nFROM orders\nORDER BY order_date, order_id\nLIMIT 6;", caption: "Example 3: orders 10248 and 10332 share 1996-01-01.", annotations: [
          { line: 2, note: "default RANGE: peers share" },
          { line: 3, note: "ROWS + tie-breaker" },
        ] },
        { type: "code", lang: "text", code: "order_id | order_date | freight | range_total | rows_total\n10248 | 1996-01-01 | 129.69 | 212.57 | 129.69\n10332 | 1996-01-01 | 82.88 | 212.57 | 212.57\n10308 | 1996-01-05 | 197.96 | 410.53 | 410.53\n10284 | 1996-01-09 | 166.73 | 577.26 | 577.26\n10260 | 1996-01-13 | 10.17 | 786.67 | 587.43\n10344 | 1996-01-13 | 199.24 | 786.67 | 786.67", caption: "Output shown in the lesson (re-run: identical). Both 1996-01-01 rows show the date's total 212.57 under `RANGE`; `ROWS` gives 129.69 then 212.57. Same on 1996-01-13." },
        { type: "code", lang: "sql", code: "WITH monthly AS (\n  SELECT date_trunc('month', o.order_date)::date AS month,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY 1\n)\nSELECT month, revenue,\n       ROUND(AVG(revenue) OVER w, 2) AS moving_avg_3,\n       COUNT(*) OVER w AS frame_rows\nFROM monthly\nWINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)\nORDER BY month\nLIMIT 5;", caption: "Example 4: `WINDOW w AS (...)` names the window once; optional, it only saves typing.", annotations: [
          { line: 10, note: "rows really in the frame" },
          { line: 12, note: "the named window" },
        ] },
        { type: "code", lang: "text", code: "month | revenue | moving_avg_3 | frame_rows\n1996-01-01 | 5217.41 | 5217.41 | 1\n1996-04-01 | 18574.06 | 11895.74 | 2\n1996-07-01 | 19336.35 | 14375.94 | 3\n1996-10-01 | 9197.44 | 15702.62 | 3\n1997-02-01 | 7450.80 | 11994.86 | 3", caption: "Output shown in the lesson (re-run: identical). The first two months average less data." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: centred average, whole partition, spend per customer",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 5: a centred average and a whole-partition frame", "Example 6: running spend per customer"],
      blocks: [
        { type: "code", lang: "sql", code: "WITH monthly AS (\n  SELECT date_trunc('month', o.order_date)::date AS month,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY 1\n)\nSELECT month, revenue,\n       ROUND(AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING), 2) AS centred_avg,\n       MAX(revenue) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS best_month_revenue\nFROM monthly\nORDER BY month\nLIMIT 4;", caption: "Example 5", annotations: [
          { line: 9, note: "needs a row after too" },
          { line: 10, note: "whole partition" },
        ] },
        { type: "code", lang: "text", code: "month | revenue | centred_avg | best_month_revenue\n1996-01-01 | 5217.41 | 11895.74 | 19336.35\n1996-04-01 | 18574.06 | 14375.94 | 19336.35\n1996-07-01 | 19336.35 | 15702.62 | 19336.35\n1996-10-01 | 9197.44 | 11994.86 | 19336.35", caption: "Output shown in the lesson (re-run: identical). The largest month sits next to every row." },
        { type: "code", lang: "sql", code: "WITH order_totals AS (\n  SELECT o.customer_id, o.order_id, o.order_date,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS order_value\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY o.customer_id, o.order_id, o.order_date\n)\nSELECT customer_id, order_id, order_date, order_value,\n       SUM(order_value) OVER (PARTITION BY customer_id ORDER BY order_date, order_id\n                              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_spend\nFROM order_totals\nWHERE customer_id IN ('ALFKI', 'BONAP', 'BERGS')\nORDER BY customer_id, order_date, order_id;", caption: "Example 6: the CTE totals each order; the window sums them per customer.", annotations: [
          { line: 9, note: "restart per customer" },
          { line: 10, note: "one distinct figure per order" },
        ] },
        { type: "code", lang: "text", code: "customer_id | order_id | order_date | order_value | cumulative_spend\nALFKI | 10248 | 1996-01-01 | 324.00 | 324.00\nALFKI | 10339 | 1997-08-08 | 4379.69 | 4703.69\nBERGS | 10252 | 1997-05-05 | 469.30 | 469.30\nBERGS | 10343 | 1998-12-12 | 1462.59 | 1931.89\nBONAP | 10347 | 1996-04-16 | 3506.25 | 3506.25\nBONAP | 10304 | 1998-09-01 | 706.56 | 4212.81\nBONAP | 10256 | 1998-09-09 | 296.65 | 4509.46", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Frames at work", columns: [{ title: "Shape" }, { title: "Use" }], rows: [
          { label: "Year-to-date, cumulative", cells: ["Examples 1 and 2", "year-to-date revenue, cumulative signups; divide by the final total for percent of target"] },
          { label: "Smoothing noisy series", cells: ["Example 4", "a seven-day average of tickets or orders hides weekday effects"] },
          { label: "Balances and inventory", cells: ["running sum of signed amounts", "balance after each transaction; Example 6 has the same shape"] },
          { label: "Pareto, share of total", cells: ["running total of sorted values / grand total", "how few customers or products make 80 percent of revenue"] },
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
            "Default frame unnoticed: tied rows share a running total.",
            "No `ORDER BY`: `SUM(x) OVER ()` is the grand total on every row.",
            "\"Three rows\" read as \"three days\" when dates are missing.",
            "`BETWEEN CURRENT ROW AND 2 PRECEDING`: error `frame starting from current row cannot have preceding rows`.",
            "First, incomplete moving averages shown as full-size.",
            "No `PARTITION BY`: one customer's total runs into the next.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`ROWS` and a unique `ORDER BY` for one total per row.",
            "Order the window for running behaviour.",
            "Check the date gaps.",
            "Earlier bound first.",
            "Compare `COUNT(*)` with the frame size.",
            "Partition by the entity.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Running total", md: "`SUM(x) OVER (ORDER BY t, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`" },
          { term: "Moving average of three", md: "`AVG(x) OVER (ORDER BY t ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`" },
          { term: "RANGE / ROWS", md: "`RANGE` groups ties together; `ROWS` does not" },
          { term: "No ORDER BY", md: "whole-partition frame" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 53 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Task", md: "One query on `orders`, per month with orders: `month`, `orders_count`, the running total as `cumulative_orders`, and the average over the current and previous row, 1 decimal, as `avg_2_months`. Order by `month`." },
          { title: "Check", md: "Last `cumulative_orders` = `SELECT COUNT(*) FROM orders`; first `avg_2_months` = first `orders_count`." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "WITH m AS (\n  SELECT date_trunc('month', order_date)::date AS month, COUNT(*) AS orders_count\n  FROM orders\n  GROUP BY 1\n)\nSELECT month, orders_count,\n       SUM(orders_count) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative_orders,\n       ROUND(AVG(orders_count) OVER (ORDER BY month ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), 1) AS avg_2_months\nFROM m\nORDER BY month;",
            run: "none",
            output: { kind: "text", text: "12 rows; first: 1996-01-01 | 9 | 9 | 9.0\nlast: 1998-12-01 | 8 | 100 | 8.0\nSELECT COUNT(*) FROM orders: 100" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [1, 5], md: "Count orders per month first." },
              { lines: [7, 7], md: "Running total; months are unique, so `ROWS` and `RANGE` agree here." },
              { lines: [8, 10], md: "Two-row frame; the first month has only itself, so it equals its own count." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 53 (NTILE, FIRST_VALUE, percentiles)", md: "Run `SELECT unit_price FROM products ORDER BY unit_price;` and note by eye the middle value (the median) of the 77 prices." },
      ],
    },
  ],
  takeaways: [
    "With `ORDER BY` in `OVER`, an aggregate becomes cumulative: each row sees the partition from its start up to itself.",
    "`PARTITION BY` restarts the cumulative result for each group.",
    "Default frame with `ORDER BY`: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`; ties are peers and share a value.",
    "`ROWS` counts physical rows; add a unique tie-breaker for a repeatable running total.",
    "A moving average needs an explicit frame such as `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`; the first rows have smaller frames.",
  ],
});
