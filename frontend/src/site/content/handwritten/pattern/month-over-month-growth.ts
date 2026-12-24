import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Six made-up orders over four consecutive months (Jan 100, Feb 125, Mar 100, Apr 150). */
const ORDERS = `DROP TABLE IF EXISTS mom_orders CASCADE;
CREATE TABLE mom_orders (order_id int PRIMARY KEY, order_date date, amount numeric(10,2));
INSERT INTO mom_orders VALUES
  (1, '2024-01-05', 60), (2, '2024-01-19', 40),
  (3, '2024-02-11', 125),
  (4, '2024-03-02', 70), (5, '2024-03-28', 30),
  (6, '2024-04-15', 150);`;
/** Monthly totals stored as int, with a zero month (March). */
const INTS = `DROP TABLE IF EXISTS mom_int CASCADE;
CREATE TABLE mom_int (month date, revenue int);
INSERT INTO mom_int VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-03-01', 0), ('2024-04-01', 90);`;
/** Monthly totals with March missing entirely. */
const GAP = `DROP TABLE IF EXISTS mom_gap CASCADE;
CREATE TABLE mom_gap (month date PRIMARY KEY, revenue numeric);
INSERT INTO mom_gap VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-04-01', 90);`;
/** January and February of two different years. */
const YEARS = `DROP TABLE IF EXISTS mom_years CASCADE;
CREATE TABLE mom_years (order_id int PRIMARY KEY, order_date date, amount numeric);
INSERT INTO mom_years VALUES (1, '2023-01-10', 50), (2, '2023-02-10', 80), (3, '2024-01-10', 70), (4, '2024-02-10', 60);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/month-over-month-growth.md (/patterns/month-over-month-growth). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:month-over-month-growth",
  sourceHash: "5b8be8321de3",
  title: "Month-over-month growth",
  summary: "Total revenue per month, then use LAG(revenue) OVER (ORDER BY month) to read the previous month and compute the change and NULLIF-guarded percent change; fill or self-join months when the previous row is not the previous calendar month.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: 12 monthly rows (first 5 and last match); gaps between order months 3,3,3,4,3,3,3,4,3,3,3, so the caption '3 or 4 calendar months back' is right; calendar fill 36 rows head/tail match; self-join prev_freight NULL for all 12 rows. Freight vs revenue switch is captioned. NULLIF on a zero month and integer division are shown.", "Visual: passed. Linear 5-node flow, edges follow the data flow.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: this month against last month",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Month-over-month growth",
          md: "For each month, show **revenue**, the **previous month's revenue**, the **absolute change** and the **percent change**: `(current - previous) / previous`.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**KPI dashboards** and monthly business reviews.", "**\"Which month had the biggest drop?\"** interview questions."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Month-over-month revenue change](/questions/q152-month-over-month-revenue-change), [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue), [Year-over-year revenue growth](/questions/q166-year-over-year-revenue-growth).",
            "Notes: [LAG](/notes/lag), [Window ORDER BY](/notes/window-order-by), [Date and time functions](/notes/date-time-functions), [NULL handling](/notes/null-handling). Pattern: [Year-over-year growth](/patterns/year-over-year-growth).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: monthly totals, then LAG",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', o.order_date)::date AS month,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT month,
       ROUND(revenue, 2) AS revenue,
       ROUND(LAG(revenue) OVER (ORDER BY month), 2) AS prev_revenue,
       ROUND(revenue - LAG(revenue) OVER (ORDER BY month), 2) AS change,
       ROUND(100 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS pct_change
FROM monthly
ORDER BY month;`,
          caption: "Printed solution.",
          annotations: [
            { line: 2, note: "Aggregate to **one row per month** first." },
            { line: 10, note: "`LAG` reads the previous **row** of the sorted months; NULL on the first row." },
            { line: 12, note: "`100 *` before the division; the result stays `numeric`." },
            { line: 13, note: "`NULLIF(prev, 0)`: a zero month gives NULL, not a division error." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "prev_revenue", "change", "pct_change"],
          rows: [
            ["1996-01-01", "5217.41", null, null, null],
            ["1996-04-01", "18574.06", "5217.41", "13356.64", "256.0"],
            ["1996-07-01", "19336.35", "18574.06", "762.29", "4.1"],
            ["1996-10-01", "9197.44", "19336.35", "-10138.91", "-52.4"],
            ["1997-02-01", "7450.81", "9197.44", "-1746.63", "-19.0"],
            ["…", "…", "…", "…", "…"],
            ["1998-12-01", "18476.96", "3323.32", "15153.64", "456.0"],
          ],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 5 and last of 12 rows. **Read the months:** this site's orders fall in only 12 of 36 months, so every "previous" row here is 3 or 4 calendar months back. See section 4.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From order lines to percent change",
            desc: "Order lines are summed into one revenue per month. The months are sorted. LAG reads the previous row's revenue. The change is current minus previous, and the percent change divides that change by NULLIF(previous, 0), so the first month and any month after a zero month get NULL.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "agg", label: "1. SUM per month", sub: "monthly CTE", tone: "definition" },
              { id: "sort", label: "2. ORDER BY month", sub: "window order" },
              { id: "lag", label: "3. LAG(revenue)", sub: "previous row", tone: "highlight" },
              { id: "chg", label: "4. change", sub: "revenue - prev" },
              { id: "pct", label: "5. pct_change", sub: "/ NULLIF(prev, 0)", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "agg", to: "sort" },
              { from: "sort", to: "lag" },
              { from: "lag", to: "chg" },
              { from: "chg", to: "pct" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, step by step",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Total per month", md: "`monthly` totals revenue per month." },
            { title: "2. Sort and look back", md: "The window sorts the months; `LAG` reads the previous month's revenue." },
            { title: "3. First month", md: "No previous row, so its change columns are **NULL**." },
            { title: "4. Percent", md: "Multiplied by 100 before the division, divided by `NULLIF(previous, 0)`." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["2024-01-01", "100.00"], ["2024-02-01", "125.00"], ["2024-03-01", "100.00"], ["2024-04-01", "150.00"]], caption: "monthly (sample)" }],
          op: "LAG(revenue) OVER (ORDER BY month)",
          opLang: "sql",
          output: { type: "table", columns: ["month", "prev_revenue", "change", "pct_change"], rows: [["2024-01-01", null, null, null], ["2024-02-01", "100.00", "25.00", "25.0"], ["2024-03-01", "125.00", "-25.00", "-20.0"], ["2024-04-01", "100.00", "50.00", "50.0"]], highlightCols: [1], tone: "result" },
          caption: "Real output of the example below: each row borrows the revenue of the row above it.",
        },
        {
          type: "example",
          example: {
            title: "The solution on four sample months, with one named window",
            lang: "sql",
            setup: ORDERS,
            code: `WITH monthly AS (
  SELECT date_trunc('month', order_date)::date AS month,
         SUM(amount) AS revenue
  FROM mom_orders
  GROUP BY 1
)
SELECT month,
       revenue,
       LAG(revenue) OVER w AS prev_revenue,
       revenue - LAG(revenue) OVER w AS change,
       ROUND(100 * (revenue - LAG(revenue) OVER w)
             / NULLIF(LAG(revenue) OVER w, 0), 1) AS pct_change
FROM monthly
WINDOW w AS (ORDER BY month)
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "prev_revenue", "change", "pct_change"], rows: [["2024-01-01", "100.00", null, null, null], ["2024-02-01", "125.00", "100.00", "25.00", "25.0"], ["2024-03-01", "100.00", "125.00", "-25.00", "-20.0"], ["2024-04-01", "150.00", "100.00", "50.00", "50.0"]] },
            walkthrough: [
              { lines: [1, 6], md: "Six orders become four monthly totals." },
              { lines: [9, 9], md: "January has no row above it: NULL." },
              { lines: [11, 12], md: "March: 100 * (100 - 125) / 125 = **-20.0**." },
              { lines: [14, 14], md: "`WINDOW w` names the window once (section 6)." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: when the previous row is not last month",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "callout",
          tone: "warning",
          title: "LAG takes the previous row",
          md: "A **missing month** makes `LAG` compare with an **older** month. The calendar fill or the self-join compares with the **true previous month**.",
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH months AS (
  SELECT generate_series(date_trunc('month', MIN(order_date)),
                         date_trunc('month', MAX(order_date)),
                         interval '1 month')::date AS month
  FROM orders
),
monthly AS (
  SELECT m.month, COALESCE(SUM(o.freight), 0) AS freight
  FROM months m
  LEFT JOIN orders o ON date_trunc('month', o.order_date) = m.month
  GROUP BY m.month
)
SELECT month, freight,
       freight - LAG(freight) OVER (ORDER BY month) AS change
FROM monthly
ORDER BY month;`,
          caption: "Printed: fill empty months first so `LAG` compares true calendar neighbours (this one measures freight, not revenue).",
          annotations: [
            { line: 2, note: "Every calendar month between the first and last order." },
            { line: 8, note: "Empty months become **0**, not missing." },
          ],
        },
        {
          type: "table",
          columns: ["month", "freight", "change"],
          rows: [["1996-01-01", "1283.18", null], ["1996-02-01", "0", "-1283.18"], ["1996-03-01", "0", "0"], ["1996-04-01", "844.94", "844.94"], ["1996-05-01", "0", "-844.94"], ["…", "…", "…"], ["1998-12-01", "838.07", "838.07"]],
          totalRows: 36,
          tone: "result",
          caption: `${NW} First 5 and last of 36 rows: every month with orders is followed by one or more zero months.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', order_date)::date AS month, SUM(freight) AS freight
  FROM orders
  GROUP BY 1
)
SELECT cur.month, cur.freight, prev.freight AS prev_freight
FROM monthly cur
LEFT JOIN monthly prev ON prev.month = cur.month - interval '1 month'
ORDER BY cur.month;`,
          caption: "Printed: self-join on the previous month (portable, no window functions).",
          annotations: [{ line: 8, note: "Match the row whose month is exactly one calendar month earlier." }],
        },
        {
          type: "table",
          columns: ["month", "freight", "prev_freight"],
          rows: [["1996-01-01", "1283.18", null], ["1996-04-01", "844.94", null], ["1996-07-01", "817.71", null], ["…", "…", "…"], ["1998-12-01", "838.07", null]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} All 12 \`prev_freight\` values are NULL: no month with orders on this site directly follows another one.`,
        },
        {
          type: "example",
          example: {
            title: "Missing March: LAG against the true previous month",
            lang: "sql",
            setup: GAP,
            code: `SELECT g.month, g.revenue,
       LAG(g.revenue) OVER (ORDER BY g.month) AS lag_prev_row,
       p.revenue AS true_prev_month
FROM mom_gap g
LEFT JOIN mom_gap p ON p.month = g.month - interval '1 month'
ORDER BY g.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "lag_prev_row", "true_prev_month"], rows: [["2024-01-01", "100", null, null], ["2024-02-01", "120", "100", "100"], ["2024-04-01", "90", "120", null]] },
            walkthrough: [
              { lines: [2, 2], md: "April's previous **row** is February: 120." },
              { lines: [5, 5], md: "The self-join asks for March, which has no row: NULL." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which one when (added)",
          rowHeader: "Approach",
          columns: [{ title: "Previous value is" }, { title: "Use when" }],
          rows: [
            { label: "LAG on monthly rows", cells: ["the previous **row**", "every month is present (or you want the last active month)"], verdict: "good" },
            { label: "Calendar fill + LAG", cells: ["the previous calendar month, **0** if empty", "a report must show every month"], verdict: "good" },
            { label: "Self-join on month - 1", cells: ["the previous calendar month, **NULL** if empty", "no window functions, or any fixed offset"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes, run on sample rows",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Integer division and a zero month",
            lang: "sql",
            setup: INTS,
            code: `SELECT month, revenue,
       (revenue - LAG(revenue) OVER w) / NULLIF(LAG(revenue) OVER w, 0) AS int_ratio,
       ROUND(100.0 * (revenue - LAG(revenue) OVER w)
             / NULLIF(LAG(revenue) OVER w, 0), 1) AS pct_change
FROM mom_int
WINDOW w AS (ORDER BY month)
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "int_ratio", "pct_change"], rows: [["2024-01-01", "100", null, null], ["2024-02-01", "120", "0", "20.0"], ["2024-03-01", "0", "-1", "-100.0"], ["2024-04-01", "90", null, null]] },
            walkthrough: [
              { lines: [2, 2], md: "`int / int` truncates: 20 / 100 = **0**, not 0.2." },
              { lines: [3, 4], md: "`100.0` makes it numeric: **20.0**." },
              { lines: [4, 4], md: "April follows a zero month: `NULLIF` gives NULL. Without it PostgreSQL raises `division by zero` (checked in PGlite)." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Grouping by EXTRACT(MONTH) merges years",
            lang: "sql",
            setup: YEARS,
            code: `SELECT 'EXTRACT(MONTH)' AS grouped_by, EXTRACT(MONTH FROM order_date)::int::text AS month_key, SUM(amount) AS revenue
FROM mom_years GROUP BY 2
UNION ALL
SELECT 'date_trunc', date_trunc('month', order_date)::date::text, SUM(amount)
FROM mom_years GROUP BY 2
ORDER BY grouped_by, month_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["grouped_by", "month_key", "revenue"], rows: [["EXTRACT(MONTH)", "1", "120"], ["EXTRACT(MONTH)", "2", "140"], ["date_trunc", "2023-01-01", "50"], ["date_trunc", "2023-02-01", "80"], ["date_trunc", "2024-01-01", "70"], ["date_trunc", "2024-02-01", "60"]] },
            walkthrough: [
              { lines: [1, 2], md: "January 2023 and January 2024 land in one group: 50 + 70 = 120." },
              { lines: [4, 5], md: "`date_trunc('month', ...)` keeps the year: four separate months." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Integer division:** cast to `numeric` (or multiply by `100.0`) before dividing.",
            "**Dividing by zero:** wrap the denominator in `NULLIF(…, 0)`.",
            "**`LAG` on raw order rows** instead of monthly totals: it compares one order with the previous order.",
            "**Grouping by `EXTRACT(MONTH …)` only:** merges the same month from different years.",
            "**Missing months** (section 4): the previous row may be months older.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "All `LAG` calls share **one window definition**, so PostgreSQL sorts once.",
            "Name it with `WINDOW w AS (ORDER BY month)` for readability (section 3 example).",
            "The sort runs over **monthly totals** (a few dozen rows), not over order lines.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Aggregate to one row per month, **then** `LAG(revenue) OVER (ORDER BY month)`.",
    "Change = `revenue - prev`; percent = `100 * change / NULLIF(prev, 0)`.",
    "First month: NULL change; zero previous month: NULL percent.",
    "`LAG` reads the previous **row**: fill months or self-join for the true previous month.",
    "Group by `date_trunc('month', …)`, never by month number alone.",
    "Cast to numeric before dividing; reuse one `WINDOW`.",
  ],
});
