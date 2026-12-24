import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d051.md (Daily day 51). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d051",
  sourceHash: "75da485396a7",
  title: "Day 51: LAG and LEAD",
  summary: "LAG and LEAD place a value from the previous or next row of an ordered window next to the current row, with an optional offset and default; PARTITION BY keeps each entity's comparison inside that entity, and the neighbour value turns period-over-period change, percentage change with NULLIF and gaps between events into simple arithmetic, remembering that the previous row is not always the previous calendar period.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC07", notes: ["Content: passed. Read side by side with d051.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: 12 distinct order months 1996-01 to 1998-12; BONAP/BERGS freight solution (5 rows) identical; division error text `division by zero`. The \"five\" vs six months source slip is labelled in the Day 52 tip. Visits dataframe caption (every prev_anyone after the first from the other customer) holds.", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 13 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs. \"Previous row is not previous month\" diagram: dashed LAG edges point from the current row to the row read (Apr to Jan, Jul to Apr); correct.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Read the previous or next row's value with `LAG` and `LEAD` inside an ordered window.",
          "Change the offset and supply a default value for rows that have no neighbour.",
          "Compute period-over-period change and percentage change.",
          "Use `PARTITION BY` so that the comparison never crosses from one entity into another.",
        ] },
      ],
    },
    {
      id: "looking-sideways",
      heading: "Looking sideways in a window",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Looking sideways in a window"],
      blocks: [
        { type: "callout", tone: "definition", title: "LAG and LEAD", md: "Ranking functions (day 50) assign a position. `LAG` and `LEAD` instead **fetch a value from another row** of the same ordered window and place it next to the current row. `LAG(x)`: `x` from the row **before**; `LEAD(x)`: from the row **after**. Before and after come from the `ORDER BY` inside `OVER`, so that clause is mandatory." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "temp"], rows: [["03-01", 12], ["03-02", 15], ["03-03", 11], ["03-04", 14]], caption: "daily temperatures, in date order" }],
          op: "LAG(temp), LEAD(temp) OVER (ORDER BY day)",
          opLang: "sql",
          output: { type: "table", columns: ["temp", "yesterday", "tomorrow", "change"], rows: [[12, null, 15, null], [15, 12, 11, 3], [11, 15, 14, -4], [14, 11, null, 3]], highlightCols: [1, 2], tone: "result" },
          caption: "The lesson's analogy, run below. `LAG` is the list copied **one line down** (yesterday), `LEAD` copied **one line up** (tomorrow). With yesterday on the same line, a subtraction gives the change.",
        },
        {
          type: "example",
          example: {
            title: "The temperature list, copied down and up",
            lang: "sql",
            setup: "CREATE TABLE temps (day DATE PRIMARY KEY, temp INTEGER);\nINSERT INTO temps VALUES ('2024-03-01', 12), ('2024-03-02', 15), ('2024-03-03', 11), ('2024-03-04', 14);",
            code: "SELECT day, temp,\n       LAG(temp)  OVER (ORDER BY day) AS yesterday,\n       LEAD(temp) OVER (ORDER BY day) AS tomorrow,\n       temp - LAG(temp) OVER (ORDER BY day) AS change\nFROM temps\nORDER BY day;",
            run: "pglite",
            output: { kind: "table", columns: ["day", "temp", "yesterday", "tomorrow", "change"], rows: [["2024-03-01", "12", null, "15", null], ["2024-03-02", "15", "12", "11", "3"], ["2024-03-03", "11", "15", "14", "-4"], ["2024-03-04", "14", "11", null, "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Previous row's `temp`; the first day has none, so NULL." },
              { lines: [3, 3], md: "Next row's `temp`; the last day has none, so NULL." },
              { lines: [4, 6], md: "Day-to-day change; NULL on the first day because NULL arithmetic gives NULL." },
            ],
          },
        },
      ],
    },
    {
      id: "offset-and-default",
      heading: "Offset and default",
      kicker: "3",
      layout: "wide",
      covers: ["Offset and default"],
      blocks: [
        { type: "comparison", title: "Arguments of LAG", columns: [{ title: "Reads" }, { title: "When no such row" }], rows: [
          { label: "`LAG(x)`", cells: ["one row back", "NULL"] },
          { label: "`LAG(x, 2)`", cells: ["two rows back", "NULL"] },
          { label: "`LAG(x, 1, 0)`", cells: ["one row back", "0, the default"] },
        ], note: "Without a default, the **first** row of every partition has NULL for `LAG` and the **last** row has NULL for `LEAD`: there is nothing to read." },
        {
          type: "compare",
          left: { title: "Default 0", tone: "warning", blocks: [{ type: "prose", md: "Can invent a change: \"revenue jumped from 0 to 5217\". Use it only when the meaning is real, e.g. \"stock before the first record was 0\"." }] },
          right: { title: "NULL (no default)", tone: "result", blocks: [{ type: "prose", md: "Says \"no earlier value\". The first change is then NULL too, which is usually honest: there is no earlier period to compare with." }] },
          verdict: "Choose defaults carefully.",
        },
      ],
    },
    {
      id: "partition-by",
      heading: "PARTITION BY keeps entities apart",
      kicker: "4",
      layout: "wide",
      covers: ["PARTITION BY keeps entities apart"],
      blocks: [
        { type: "prose", md: "`LAG(order_date) OVER (ORDER BY order_date)` compares each order with the previous order **of anyone**. Add `PARTITION BY customer_id` to compare with **that customer's** previous order: the window restarts per customer, so each customer's first order gets NULL." },
        {
          type: "dataframe",
          name: "visits, with and without PARTITION BY",
          columns: ["customer", "visit_date", "prev_anyone", "prev_same_customer"],
          rows: [["A", "2024-01-01", null, null], ["A", "2024-01-10", "2024-01-03", "2024-01-01"], ["B", "2024-01-03", "2024-01-01", null], ["B", "2024-01-20", "2024-01-10", "2024-01-03"]],
          highlight: { cols: [2], tone: "warning" },
          caption: "Output of the example below. Every value in `prev_anyone` after the first comes from the **other** customer (B's first visit even gets A's date).",
        },
        {
          type: "example",
          example: {
            title: "The same LAG with and without a partition",
            lang: "sql",
            setup: "CREATE TABLE visits (customer TEXT, visit_date DATE);\nINSERT INTO visits VALUES ('A', '2024-01-01'), ('B', '2024-01-03'), ('A', '2024-01-10'), ('B', '2024-01-20');",
            code: "SELECT customer, visit_date,\n       LAG(visit_date) OVER (ORDER BY visit_date) AS prev_anyone,\n       LAG(visit_date) OVER (PARTITION BY customer ORDER BY visit_date) AS prev_same_customer\nFROM visits\nORDER BY customer, visit_date;",
            run: "pglite",
            output: { kind: "table", columns: ["customer", "visit_date", "prev_anyone", "prev_same_customer"], rows: [["A", "2024-01-01", null, null], ["A", "2024-01-10", "2024-01-03", "2024-01-01"], ["B", "2024-01-03", "2024-01-01", null], ["B", "2024-01-20", "2024-01-10", "2024-01-03"]] },
            walkthrough: [
              { lines: [2, 2], md: "One window over all visits: neighbours cross customers." },
              { lines: [3, 5], md: "One window per customer: the first visit of each has no previous row." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "The most common error", md: "Forgetting the partition: the query runs, the numbers look plausible, and they are wrong." },
      ],
    },
    {
      id: "period-over-period",
      heading: "Period-over-period change",
      kicker: "5",
      layout: "wide",
      covers: ["Period-over-period change"],
      blocks: [
        { type: "steps", items: [
          { title: "Change", md: "`revenue - LAG(revenue) OVER (ORDER BY month)`" },
          { title: "Percentage change", md: "`100.0 * (revenue - previous) / previous`" },
          { title: "Guard the zero", md: "`NULLIF(previous, 0)` returns NULL for a zero, so no division-by-zero error." },
          { title: "Structure", md: "Window functions cannot be nested and are awkward to repeat: compute `LAG` **once** in a CTE or subquery, then do the arithmetic in the next step." },
        ] },
        {
          type: "example",
          example: {
            title: "NULLIF turns a zero previous value into NULL",
            lang: "sql",
            setup: "CREATE TABLE monthly (month DATE PRIMARY KEY, revenue NUMERIC(10,2));\nINSERT INTO monthly VALUES ('2024-01-01', 0), ('2024-02-01', 50), ('2024-03-01', 75);",
            code: "WITH with_prev AS (\n  SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue\n  FROM monthly\n)\nSELECT month, revenue, prev_revenue,\n       ROUND(100.0 * (revenue - prev_revenue) / NULLIF(prev_revenue, 0), 1) AS pct_change\nFROM with_prev\nORDER BY month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "prev_revenue", "pct_change"], rows: [["2024-01-01", "0.00", null, null], ["2024-02-01", "50.00", "0.00", null], ["2024-03-01", "75.00", "50.00", "50.0"]] },
            walkthrough: [
              { lines: [1, 4], md: "Step one: `LAG` once, in a CTE." },
              { lines: [5, 8], md: "Step two: February's previous value is 0; `NULLIF` makes it NULL, so the result is NULL instead of a `division by zero` error." },
            ],
          },
        },
      ],
    },
    {
      id: "rows-not-calendar",
      heading: "LAG looks at rows, not at calendar periods",
      kicker: "6",
      layout: "wide",
      covers: ["LAG looks at rows, not at calendar periods", "Dates in PostgreSQL"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Previous row is not previous month",
            desc: "In this copy of Northwind, orders exist in only 12 different months over three years. The monthly revenue rows go 1996-01, then 1996-04, then 1996-07. February and March 1996 have no row, so LAG on the April row returns January's revenue: a three-month change, labelled as if it were one month.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "jan", label: "1996-01", sub: "row", shape: "db" },
              { id: "gap", label: "Feb, Mar", sub: "no rows", tone: "warning", shape: "note" },
              { id: "apr", label: "1996-04", sub: "row", shape: "db" },
              { id: "jul", label: "1996-07", sub: "row", shape: "db" },
            ],
            edges: [
              { from: "jan", to: "gap", style: "dotted" },
              { from: "gap", to: "apr", style: "dotted" },
              { from: "apr", to: "jan", label: "LAG reads this", tone: "warning", style: "dashed" },
              { from: "jul", to: "apr", label: "LAG reads this", style: "dashed" },
            ],
            caption: "Months from Example 5. When calendar adjacency matters, build a complete list of periods (day 54 generates a series) and join the data to it; at minimum, print the date difference next to the change.",
          },
        },
        { type: "callout", tone: "definition", title: "Dates in PostgreSQL", md: "`date - date` is an **integer number of days**: `'1996-01-05'::date - '1996-01-01'::date` is 4. Examples 1 and 4 measure gaps between orders this way." },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"LAG needs a self-join / reads the table's previous row\"", tone: "warning", blocks: [{ type: "bullets", style: "arrow", items: [
            "It reads the previous row **of the window**, in the window's `ORDER BY`, **after** `WHERE` has filtered.",
            "Rows removed by `WHERE` cannot be the previous row.",
            "Two rows tied on the sort column: which is \"previous\" is arbitrary without a tie-breaker.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Growth rates, time between events, session gaps, status changes and \"did the value change since last time\" all need the neighbour row. `LAG` and `LEAD` do it in one pass, without a self-join." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "LAG(expression [, offset [, default]]) OVER ([PARTITION BY group_column] ORDER BY sort_column)\nLEAD(expression [, offset [, default]]) OVER ([PARTITION BY group_column] ORDER BY sort_column)", caption: "`expression`: the value to fetch. `offset`: rows back (`LAG`) or forward (`LEAD`), default 1. `default`: returned when that row does not exist, default NULL. `PARTITION BY` restarts the window per group." },
        { type: "comparison", title: "What each form returns", columns: [{ title: "Returns" }], rows: [
          { label: "`LAG(x)`", cells: ["`x` from the previous row in the window, NULL for the first row"] },
          { label: "`LAG(x, n)`", cells: ["`x` from `n` rows back"] },
          { label: "`LAG(x, n, d)`", cells: ["as above, but `d` instead of NULL when there is no such row"] },
          { label: "`LEAD(x)`", cells: ["`x` from the next row, NULL for the last row"] },
          { label: "`LEAD(x, n, d)`", cells: ["`x` from `n` rows ahead, `d` when missing"] },
          { label: "`NULLIF(a, b)`", cells: ["NULL when `a = b`, else `a`; guards a division by zero"] },
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: previous date, next price, offset and default",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: the previous order date", "Example 2: LEAD, the next row", "Example 3: offset and default"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT order_id, order_date,\n       LAG(order_date) OVER (ORDER BY order_date, order_id) AS prev_date,\n       order_date - LAG(order_date) OVER (ORDER BY order_date, order_id) AS days_since_prev\nFROM orders\nORDER BY order_date, order_id\nLIMIT 6;", caption: "Example 1: `order_id` is the tie-breaker.", annotations: [
          { line: 2, note: "previous order's date" },
          { line: 3, note: "date - date = days" },
        ] },
        { type: "code", lang: "text", code: "order_id | order_date | prev_date | days_since_prev\n10248 | 1996-01-01 | NULL | NULL\n10332 | 1996-01-01 | 1996-01-01 | 0\n10308 | 1996-01-05 | 1996-01-01 | 4\n10284 | 1996-01-09 | 1996-01-05 | 4\n10260 | 1996-01-13 | 1996-01-09 | 4\n10344 | 1996-01-13 | 1996-01-13 | 0", caption: "Output shown in the lesson (re-run on PGlite with the course's Northwind: identical). First row NULL; same-day orders give 0." },
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price,\n       LEAD(unit_price) OVER (ORDER BY unit_price, product_id) AS next_price,\n       LEAD(unit_price) OVER (ORDER BY unit_price, product_id) - unit_price AS step_up\nFROM products\nWHERE category_id = 1\nORDER BY unit_price, product_id\nLIMIT 6;", caption: "Example 2: `LEAD` reads forward, to the next dearer price.", annotations: [
          { line: 2, note: "next row's price" },
          { line: 3, note: "step to it" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | next_price | step_up\n24 | 4.50 | 7.75 | 3.25\n75 | 7.75 | 14.00 | 6.25\n34 | 14.00 | 14.00 | 0.00\n67 | 14.00 | 15.00 | 1.00\n70 | 15.00 | 18.00 | 3.00\n1 | 18.00 | 18.00 | 0.00", caption: "Output shown in the lesson (re-run: identical). The dearest product, cut by `LIMIT`, would show NULL." },
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price,\n       LAG(unit_price) OVER (ORDER BY product_id) AS prev_price,\n       LAG(unit_price, 2, 0) OVER (ORDER BY product_id) AS two_back_or_zero\nFROM products\nORDER BY product_id\nLIMIT 4;", caption: "Example 3", annotations: [
          { line: 3, note: "2 rows back, 0 if none" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | prev_price | two_back_or_zero\n1 | 18.00 | NULL | 0\n2 | 19.00 | 18.00 | 0\n3 | 10.00 | 19.00 | 18.00\n4 | 22.00 | 10.00 | 19.00", caption: "Output shown in the lesson (re-run: identical). Rows 1 and 2 have no row two back, so the default 0." },
      ],
    },
    {
      id: "examples-4-6",
      heading: "Examples 4 to 6: gaps per customer, monthly change, long silences",
      kicker: "10",
      layout: "wide",
      covers: ["Example 4: gaps per customer with PARTITION BY", "Example 5: change in monthly revenue", "Example 6: find long gaps between a customer's orders"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT customer_id, order_id, order_date,\n       order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS days_since_prev\nFROM orders\nWHERE customer_id IN ('ALFKI', 'ANTON', 'BONAP')\nORDER BY customer_id, order_date, order_id;", caption: "Example 4: each customer compared only with their own previous order.", annotations: [
          { line: 2, note: "window restarts per customer" },
        ] },
        { type: "code", lang: "text", code: "customer_id | order_id | order_date | days_since_prev\nALFKI | 10248 | 1996-01-01 | NULL\nALFKI | 10339 | 1997-08-08 | 585\nANTON | 10341 | 1996-10-10 | NULL\nANTON | 10250 | 1998-03-03 | 509\nBONAP | 10347 | 1996-04-16 | NULL\nBONAP | 10304 | 1998-09-01 | 868\nBONAP | 10256 | 1998-09-09 | 8", caption: "Output shown in the lesson (re-run: identical). Without the partition, ANTON's first row would be compared with another customer's order." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 5 in three steps",
            desc: "The monthly CTE joins orders to order_details and sums discounted revenue per month. The with_prev CTE adds LAG(revenue) over month order as prev_revenue. The final SELECT computes change as revenue minus prev_revenue and pct_change with NULLIF protecting the division.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders + details", shape: "db" },
              { id: "m", label: "monthly", sub: "revenue per month", tone: "definition" },
              { id: "p", label: "with_prev", sub: "LAG(revenue)", tone: "advanced" },
              { id: "f", label: "final SELECT", sub: "change, pct_change", tone: "result" },
            ],
            edges: [
              { from: "src", to: "m", label: "GROUP BY month" },
              { from: "m", to: "p", label: "neighbour once" },
              { from: "p", to: "f", label: "arithmetic" },
            ],
          },
        },
        { type: "code", lang: "sql", code: "WITH monthly AS (\n  SELECT date_trunc('month', o.order_date)::date AS month,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY 1\n), with_prev AS (\n  SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue\n  FROM monthly\n)\nSELECT month, revenue, prev_revenue,\n       revenue - prev_revenue AS change,\n       ROUND(100.0 * (revenue - prev_revenue) / NULLIF(prev_revenue, 0), 1) AS pct_change\nFROM with_prev\nORDER BY month\nLIMIT 6;", caption: "Example 5: discount included.", annotations: [
          { line: 2, note: "first day of the month" },
          { line: 8, note: "previous row's revenue" },
          { line: 13, note: "NULLIF guards zero" },
        ] },
        { type: "code", lang: "text", code: "month | revenue | prev_revenue | change | pct_change\n1996-01-01 | 5217.41 | NULL | NULL | NULL\n1996-04-01 | 18574.06 | 5217.41 | 13356.65 | 256.0\n1996-07-01 | 19336.35 | 18574.06 | 762.29 | 4.1\n1996-10-01 | 9197.44 | 19336.35 | -10138.91 | -52.4\n1997-02-01 | 7450.81 | 9197.44 | -1746.63 | -19.0\n1997-05-01 | 3460.08 | 7450.81 | -3990.73 | -53.6", caption: "Output shown in the lesson (re-run: identical). The row before 1996-04-01 is 1996-01-01: no orders in February or March." },
        { type: "code", lang: "sql", code: "WITH gaps AS (\n  SELECT customer_id, order_id, order_date,\n         LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS prev_order_date\n  FROM orders\n)\nSELECT customer_id, prev_order_date, order_date, order_date - prev_order_date AS gap_days\nFROM gaps\nWHERE order_date - prev_order_date > 500\nORDER BY gap_days DESC, customer_id\nLIMIT 5;", caption: "Example 6: the filter needs the CTE, because a window function cannot be in `WHERE`.", annotations: [
          { line: 3, note: "neighbour first" },
          { line: 8, note: "filter after" },
        ] },
        { type: "code", lang: "text", code: "customer_id | prev_order_date | order_date | gap_days\nBLAUS | 1996-01-13 | 1998-06-06 | 875\nBONAP | 1996-04-16 | 1998-09-01 | 868\nFOLKO | 1996-10-22 | 1998-12-24 | 793\nAROUT | 1996-04-04 | 1997-11-11 | 586\nBERGS | 1997-05-05 | 1998-12-12 | 586", caption: "Output shown in the lesson (re-run: identical). Both dates show the silent period." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Neighbour rows at work", columns: [{ title: "Shape" }, { title: "Use" }], rows: [
          { label: "Growth reporting", cells: ["Example 5", "month-over-month dashboards; `LAG(revenue, 1)` over years, or `LAG(value, 12)` over a **complete** monthly series for the same month last year"] },
          { label: "Time between events", cells: ["Examples 4 and 6", "gaps between tickets, sessions or machine readings; long silences flag churn"] },
          { label: "Change of value", cells: ["column vs its `LAG`", "rows where a status or price changed: the basis of slowly changing history tables"] },
          { label: "Look-ahead checks", cells: ["`LEAD`, Example 2", "the next price tier, next shipment, next event in a funnel"] },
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
            "No `PARTITION BY`: one customer's first order compared with another's last. No error, wrong numbers.",
            "No `ORDER BY` in `OVER`: window order undefined, results meaningless.",
            "Default 0 for the first row: a huge fake growth rate.",
            "Dividing by a zero `LAG(x)`: `division by zero`.",
            "Filtering in `WHERE` first, removing rows that should have been neighbours.",
            "Assuming one row per month when months are missing.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Partition by the entity.",
            "Always order the window, with a tie-breaker.",
            "Prefer NULL.",
            "`NULLIF(LAG(x) OVER (...), 0)`.",
            "Compute `LAG` first, filter after.",
            "Build a full period list, or print the date gap.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Shape", md: "`LAG(x, n, d) OVER (PARTITION BY g ORDER BY t)`; `LEAD` is the mirror image" },
          { term: "Dates", md: "date minus date is an integer number of days" },
          { term: "Structure", md: "neighbour in a CTE; arithmetic and filtering outside" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 52 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Task", md: "For each order of `BONAP` and `BERGS`: `customer_id`, `order_id`, `order_date`, that customer's previous freight as `prev_freight`, the change as `freight_change`; order by `customer_id`, `order_date`, `order_id`." },
          { title: "Check", md: "Each customer's first row is NULL in both new columns; row count equals `SELECT COUNT(*) FROM orders WHERE customer_id IN ('BONAP','BERGS')`." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "SELECT customer_id, order_id, order_date,\n       LAG(freight) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS prev_freight,\n       freight - LAG(freight) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS freight_change\nFROM orders\nWHERE customer_id IN ('BONAP', 'BERGS')\nORDER BY customer_id, order_date, order_id;",
            run: "none",
            output: { kind: "text", text: "customer_id | order_id | order_date | prev_freight | freight_change\nBERGS | 10252 | 1997-05-05 | NULL | NULL\nBERGS | 10343 | 1998-12-12 | 148.61 | -69.19\nBONAP | 10347 | 1996-04-16 | NULL | NULL\nBONAP | 10304 | 1998-09-01 | 172.85 | -134.48\nBONAP | 10256 | 1998-09-09 | 38.37 | 48.90" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Pasted from a PGlite run against the course's Northwind copy: 5 rows, matching the 5 orders of the two customers.",
            walkthrough: [
              { lines: [2, 3], md: "Partition by customer so BONAP never reads BERGS' freight; `order_id` breaks same-day ties." },
              { lines: [4, 6], md: "Filtering here is safe: both customers' own orders are all kept, so no neighbour is lost." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 52 (running totals and frames)", md: "Take the monthly revenue numbers of Example 5 and work out by hand the sum so far after each month. The lesson says \"five\"; Example 5 prints six months, so carry on to the sixth." },
      ],
    },
  ],
  takeaways: [
    "`LAG` reads an earlier row and `LEAD` a later one, in the window's `ORDER BY`.",
    "`LAG(x, n, d)`: `n` rows back, `d` instead of NULL when there is no such row.",
    "Without a default, the first row of a partition has NULL for `LAG`, the last for `LEAD`.",
    "`PARTITION BY` keeps comparisons inside one customer, product or account.",
    "Change is `x - LAG(x)`; percentage change divides by the previous value with `NULLIF`.",
    "`LAG` means the previous row, not the previous calendar period.",
  ],
});
