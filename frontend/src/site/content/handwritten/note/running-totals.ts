import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three months (Jan 100, Feb 120, Mar 90), year 2024 chosen for the sample. */
const VISUAL = `DROP TABLE IF EXISTS monthly;
CREATE TABLE monthly (month date, revenue int);
INSERT INTO monthly VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-03-01', 90);`;
/** Same idea with March missing. */
const GAP = `DROP TABLE IF EXISTS monthly;
CREATE TABLE monthly (month date, revenue int);
INSERT INTO monthly VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-04-01', 90);`;
/** Four made-up orders, two on the same day. */
const TIES = `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int, order_date date, freight int);
INSERT INTO orders VALUES (1, '2024-01-01', 10), (2, '2024-01-02', 20), (3, '2024-01-02', 5), (4, '2024-01-03', 1);`;
/** Five made-up orders of two customers, interleaved. */
const CUST = `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int, customer_id text, freight int);
INSERT INTO orders VALUES (1, 'A', 10), (2, 'B', 7), (3, 'A', 20), (4, 'B', 3), (5, 'A', 5);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/running-totals.md (/notes/running-totals). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:running-totals",
  sourceHash: "9a65804fc033",
  title: "Running totals: SUM over everything so far",
  summary: "A running total is SUM(x) OVER (ORDER BY k ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), optionally with PARTITION BY to restart per group; the default RANGE frame includes peers, so tied order keys share one total unless ROWS or a unique key is used.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 7/7 printed fences verbatim; 5 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (running freight; monthly running revenue first 4 + last of 12; ytd/pct_of_year rows 4-8; RANGE vs ROWS on order_date with peers 10248/10332 and 10260/10344 sharing range_total; cohort cumulative ending at 89 = customers who ordered); SUM types (int->bigint, numeric, real) and the round(double precision, integer) error verified; freight is numeric; stale printed question numbers (101, 119) replaced by real practice links; 5 sample examples match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 12 pages, 0 missing/out-of-page/overlaps/blank; frame-end diamond has labelled ROWS/default edges. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: each row adds to everything before it",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Running total",
          md: "`SUM(x) OVER (ORDER BY k ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)` adds each row's value to **everything before it**: cumulative revenue, account balance, cumulative signups. Add `PARTITION BY` to **restart** the total per group.",
        },
        {
          type: "code",
          lang: "text",
          code: `month  rev   running
Jan    100   100
Feb    120   220
Mar     90   310`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["Jan", "100"], ["Feb", "120"], ["Mar", "90"]], caption: "3 sample months" }],
          op: "SUM(revenue) OVER (ORDER BY month ROWS UNBOUNDED PRECEDING)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["mon", "revenue", "running"],
            rows: [["Jan", "100", "100"], ["Feb", "120", "220"], ["Mar", "90", "310"]],
            highlightCols: [2],
            tone: "result",
          },
          caption: "Real output of the executed example below: 100, then 100 + 120 = 220, then 220 + 90 = 310.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT to_char(month, 'Mon') AS mon, revenue,
       SUM(revenue) OVER (ORDER BY month ROWS UNBOUNDED PRECEDING) AS running
FROM monthly
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["mon", "revenue", "running"], rows: [["Jan", "100", "100"], ["Feb", "120", "220"], ["Mar", "90", "310"]] },
            walkthrough: [
              { lines: [2, 2], md: "Frame = first row of the partition through the current row; the sum grows by one row each step." },
              { lines: [4, 4], md: "Sort by the **date** column, not by the `mon` text label." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "why-how",
      heading: "Why it matters and how it works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a running total is computed",
            desc: "Rows are ordered by time. For each row the frame runs from the start of the partition to the current row, and the frame is summed. With the default RANGE frame, the current row's peers (rows with the same order key) are inside the frame too, so tied rows show the same total; ROWS stops at the current row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ord", label: "1. order by time", tone: "definition" },
              { id: "mode", label: "2. frame end?", sub: "start .. current", shape: "diamond" },
              { id: "rows", label: "ROWS", sub: "current row only", tone: "result" },
              { id: "range", label: "RANGE (default)", sub: "current row + peers", tone: "warning" },
              { id: "sum", label: "3. sum the frame", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "ord", to: "mode" },
              { from: "mode", to: "rows", label: "ROWS" },
              { from: "mode", to: "range", label: "default" },
              { from: "rows", to: "sum" },
              { from: "range", to: "sum" },
            ],
          },
        },
        { type: "margin", tone: "highlight", md: "**Default frame** with `ORDER BY` = `RANGE ... CURRENT ROW`: it includes **peers**." },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Very common in analytics interviews**: [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue).",
            "**Tests understanding** of default frames and ties.",
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SUM(x) OVER ([PARTITION BY g] ORDER BY k
             ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
-- shorthand
SUM(x) OVER ([PARTITION BY g] ORDER BY k ROWS UNBOUNDED PRECEDING)`,
          annotations: [
            { line: 2, note: "Explicit `ROWS` frame: strictly row by row, even with ties." },
            { line: 4, note: "`ROWS UNBOUNDED PRECEDING` means the same frame." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "4",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples", "Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, freight,
       SUM(freight) OVER (ORDER BY order_id ROWS UNBOUNDED PRECEDING) AS running_freight
FROM orders
ORDER BY order_id
LIMIT 5;`,
          caption: "Simple: running freight by order (printed).",
        },
        {
          type: "table",
          columns: ["order_id", "freight", "running_freight"],
          rows: [["10248", "129.69", "129.69"], ["10249", "9.88", "139.57"], ["10250", "58.63", "198.20"], ["10251", "48.53", "246.73"], ["10252", "148.61", "395.34"]],
          tone: "result",
          caption: NW,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH m AS (
  SELECT DATE_TRUNC('month', o.order_date)::date AS month,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT month,
       ROUND(revenue, 2) AS revenue,
       ROUND(SUM(revenue) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 2) AS running_revenue
FROM m
ORDER BY month;`,
          caption: "Intermediate: running total of monthly revenue (printed). Practice: [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue).",
          annotations: [
            { line: 6, note: "Aggregate to one row per month first." },
            { line: 10, note: "Then the window adds each month to all earlier months." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "running_revenue"],
          rows: [["1996-01-01", "5217.41", "5217.41"], ["1996-04-01", "18574.06", "23791.47"], ["1996-07-01", "19336.35", "43127.82"], ["1996-10-01", "9197.44", "52325.26"], ["…", "…", "…"], ["1998-12-01", "18476.96", "138319.80"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 4 and last of 12 rows. This site's sample has orders in only 12 months, 3 apart in 1996.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH m AS (
  SELECT DATE_TRUNC('month', o.order_date)::date AS month,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT month,
       ROUND(SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month) ORDER BY month
                                ROWS UNBOUNDED PRECEDING), 2) AS ytd_revenue,
       ROUND(100 * SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month) ORDER BY month
                                      ROWS UNBOUNDED PRECEDING)
             / SUM(revenue) OVER (PARTITION BY EXTRACT(YEAR FROM month)), 1) AS pct_of_year
FROM m
ORDER BY month;`,
          caption: "Advanced: reset per year and show the running share of the yearly total (printed).",
          annotations: [
            { line: 9, note: "`PARTITION BY` the year: the total **restarts** every January." },
            { line: 13, note: "No `ORDER BY` in this window: it is the **whole** year's total, the denominator." },
          ],
        },
        {
          type: "table",
          columns: ["month", "ytd_revenue", "pct_of_year"],
          rows: [["1996-10-01", "52325.26", "100.0"], ["1997-02-01", "7450.81", "18.6"], ["1997-05-01", "10910.89", "27.2"], ["1997-08-01", "28712.73", "71.7"], ["1997-11-01", "40058.78", "100.0"]],
          highlightRows: [1],
          tone: "result",
          caption: `${NW} Rows 4 to 8 of 12: 1996 ends at 100.0%, and 1997 starts again from its first month.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date, freight,
       SUM(freight) OVER (ORDER BY order_date) AS range_total,
       SUM(freight) OVER (ORDER BY order_date, order_id ROWS UNBOUNDED PRECEDING) AS rows_total
FROM orders
ORDER BY order_date, order_id
LIMIT 10;`,
          caption: "Advanced: ties, `RANGE` vs `ROWS` on `order_date` (printed).",
          annotations: [
            { line: 2, note: "Default `RANGE` frame: all orders of the same day are peers and share one total." },
            { line: 3, note: "`ROWS` plus the unique `order_id`: a strictly row-by-row total." },
          ],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "freight", "range_total", "rows_total"],
          rows: [["10248", "1996-01-01", "129.69", "212.57", "129.69"], ["10332", "1996-01-01", "82.88", "212.57", "212.57"], ["10308", "1996-01-05", "197.96", "410.53", "410.53"], ["10284", "1996-01-09", "166.73", "577.26", "577.26"], ["10260", "1996-01-13", "10.17", "786.67", "587.43"], ["10344", "1996-01-13", "199.24", "786.67", "786.67"], ["…", "…", "…", "…", "…"]],
          highlightRows: [0, 4],
          tone: "result",
          caption: `${NW} First 6 of 10 rows. On 1996-01-01 and 1996-01-13 the first order already shows the whole day in \`range_total\`.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH firsts AS (
  SELECT customer_id, DATE_TRUNC('month', MIN(order_date))::date AS cohort
  FROM orders
  GROUP BY customer_id
)
SELECT cohort, COUNT(*) AS new_customers,
       SUM(COUNT(*)) OVER (ORDER BY cohort) AS cumulative_customers
FROM firsts
GROUP BY cohort
ORDER BY cohort;`,
          caption: "Advanced: cumulative cohort size by first-order month (printed). Practice: [First-order month cohort size](/questions/q168-first-order-month-cohort-size).",
          annotations: [{ line: 7, note: "`SUM(COUNT(*))`: the inner `COUNT` is the group aggregate, the outer `SUM ... OVER` runs over the grouped rows. `cohort` is unique per row, so the default frame is safe here." }],
        },
        {
          type: "table",
          columns: ["cohort", "new_customers", "cumulative_customers"],
          rows: [["1996-01-01", "9", "9"], ["1996-04-01", "9", "18"], ["1996-07-01", "8", "26"], ["…", "…", "…"], ["1998-12-01", "6", "89"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 3 and last of 12 rows: the total reaches all 89 customers who ordered.`,
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Result types (checked in PGlite)",
          rowHeader: "Input",
          columns: [{ title: "SUM returns" }],
          rows: [
            { label: "`integer`", cells: ["`bigint`"] },
            { label: "`numeric`", cells: ["`numeric` (Northwind's `freight` is numeric)"] },
            { label: "`real`", cells: ["`real`"] },
            { label: "`ROUND(x, n)`", cells: ["Needs `numeric`: `ROUND(1.2345::double precision, 2)` fails with `function round(double precision, integer) does not exist`. Cast money-like values to `numeric` before rounding."] },
          ],
        },
        {
          type: "example",
          example: {
            title: "What type does SUM return?",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT pg_typeof(SUM(revenue)) AS sum_of_int,
       pg_typeof(SUM(revenue::numeric)) AS sum_of_numeric,
       pg_typeof(SUM(revenue::real)) AS sum_of_real
FROM monthly;`,
            run: "pglite",
            output: { kind: "table", columns: ["sum_of_int", "sum_of_numeric", "sum_of_real"], rows: [["bigint", "numeric", "real"]] },
            walkthrough: [{ lines: [1, 1], md: "`revenue` is `int` in the sample, so its sum widens to `bigint`." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Year-to-date revenue.**", "**Account balances** from a transaction ledger.", "**Cumulative signups** or inventory movements."],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Default RANGE frame with tied keys",
            lang: "sql",
            setup: TIES,
            code: `SELECT order_id, order_date, freight,
       SUM(freight) OVER (ORDER BY order_date) AS range_total,
       SUM(freight) OVER (ORDER BY order_date, order_id ROWS UNBOUNDED PRECEDING) AS rows_total
FROM orders
ORDER BY order_date, order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "order_date", "freight", "range_total", "rows_total"], rows: [["1", "2024-01-01", "10", "10", "10"], ["2", "2024-01-02", "20", "35", "30"], ["3", "2024-01-02", "5", "35", "35"], ["4", "2024-01-03", "1", "36", "36"]] },
            walkthrough: [
              { lines: [2, 2], md: "Orders 2 and 3 share a date, so both see 10 + 20 + 5 = **35**." },
              { lines: [3, 3], md: "`ROWS` with a unique tie-breaker: 30, then 35." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Missing PARTITION BY when totals should reset",
            lang: "sql",
            setup: CUST,
            code: `SELECT order_id, customer_id, freight,
       SUM(freight) OVER (ORDER BY order_id ROWS UNBOUNDED PRECEDING) AS no_partition,
       SUM(freight) OVER (PARTITION BY customer_id ORDER BY order_id
                          ROWS UNBOUNDED PRECEDING) AS per_customer
FROM orders
ORDER BY order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "customer_id", "freight", "no_partition", "per_customer"], rows: [["1", "A", "10", "10", "10"], ["2", "B", "7", "17", "7"], ["3", "A", "20", "37", "30"], ["4", "B", "3", "40", "10"], ["5", "A", "5", "45", "35"]] },
            walkthrough: [
              { lines: [2, 2], md: "One total across both customers: B's first order already shows 17." },
              { lines: [3, 4], md: "Per customer: A goes 10, 30, 35 and B goes 7, 10." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Correlated subquery: same numbers, O(n²) work",
            lang: "sql",
            setup: CUST,
            code: `SELECT o.order_id, o.freight,
       (SELECT SUM(i.freight) FROM orders i WHERE i.order_id <= o.order_id) AS correlated,
       SUM(o.freight) OVER (ORDER BY o.order_id ROWS UNBOUNDED PRECEDING) AS windowed
FROM orders o
ORDER BY o.order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "freight", "correlated", "windowed"], rows: [["1", "10", "10", "10"], ["2", "7", "17", "17"], ["3", "20", "37", "37"], ["4", "3", "40", "40"], ["5", "5", "45", "45"]] },
            walkthrough: [
              { lines: [2, 2], md: "Re-sums every earlier row for **each** row: correct, but quadratic." },
              { lines: [3, 3], md: "The window adds one row at a time in a single pass." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Missing months: fill them with generate_series",
            lang: "sql",
            setup: GAP,
            code: `WITH cal AS (
  SELECT generate_series('2024-01-01'::date, '2024-04-01', interval '1 month')::date AS month
)
SELECT c.month, COALESCE(m.revenue, 0) AS revenue,
       SUM(COALESCE(m.revenue, 0)) OVER (ORDER BY c.month ROWS UNBOUNDED PRECEDING) AS running
FROM cal c
LEFT JOIN monthly m ON m.month = c.month
ORDER BY c.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "running"], rows: [["2024-01-01", "100", "100"], ["2024-02-01", "120", "220"], ["2024-03-01", "0", "220"], ["2024-04-01", "90", "310"]] },
            walkthrough: [
              { lines: [2, 2], md: "One row per month, including the missing March." },
              { lines: [7, 7], md: "`LEFT JOIN` keeps March; its revenue becomes 0 and the total stays flat **visibly**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Default `RANGE` frame with tied keys:** same total on tied rows.",
            "**Missing `PARTITION BY`** when totals should reset per customer or year.",
            "**Correlated subquery** `SELECT SUM(...) WHERE d <= outer.d`: correct but O(n²).",
            "**Missing months:** totals look flat but months are absent. Use `generate_series` to fill.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**One pass after sorting:** the running sum is computed incrementally.",
            "**Much faster** than a self-join or a correlated subquery (section 6).",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "Write a running total of monthly revenue.", "Why do some rows show the same running total?", "How do you reset the total every year?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Write a running total of monthly revenue.", md: "Aggregate by month in a CTE, then `SUM(revenue) OVER (ORDER BY month ROWS UNBOUNDED PRECEDING)` (section 4)." },
            { title: "Why do some rows show the same running total?", md: "The default **`RANGE`** frame includes **peers**. Use `ROWS` or a unique order key." },
            { title: "How do you reset the total every year?", md: "Add `PARTITION BY EXTRACT(YEAR FROM month)` (or `DATE_TRUNC('year', ...)`)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`SUM(x) OVER (ORDER BY k ROWS UNBOUNDED PRECEDING)`.",
    "`PARTITION BY` to reset.",
    "Prefer `ROWS`; default `RANGE` merges ties.",
    "`SUM(SUM(x)) OVER (...)` for running totals of grouped data.",
    "Fill date gaps if needed.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
