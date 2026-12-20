import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Yearly totals with 2022 missing. */
const YEARS = `DROP TABLE IF EXISTS yy_years CASCADE;
CREATE TABLE yy_years (year int PRIMARY KEY, revenue numeric);
INSERT INTO yy_years VALUES (2021, 800), (2023, 1000), (2024, 1100);`;
/** Monthly totals from 2022-12 to 2024-02 with June 2023 missing; revenue = 100 + 10 x month number. */
const MONTHS = `DROP TABLE IF EXISTS yy_monthly CASCADE;
CREATE TABLE yy_monthly (month date PRIMARY KEY, revenue numeric);
INSERT INTO yy_monthly
SELECT m::date, 100 + 10 * EXTRACT(MONTH FROM m)
FROM generate_series('2022-12-01'::date, '2024-02-01', interval '1 month') AS m
WHERE m <> '2023-06-01';`;
/** Four orders in 2023 and two in early 2024 (the data ends on 2024-03-18). */
const ORDERS = `DROP TABLE IF EXISTS yy_orders CASCADE;
CREATE TABLE yy_orders (order_id int PRIMARY KEY, order_date date, amount numeric);
INSERT INTO yy_orders VALUES
  (1, '2023-01-15', 100), (2, '2023-03-10', 100), (3, '2023-07-01', 300), (4, '2023-11-20', 300),
  (5, '2024-02-05', 150), (6, '2024-03-18', 120);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/year-over-year-growth.md (/patterns/year-over-year-growth). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:year-over-year-growth",
  sourceHash: "ed32b9a99b62",
  title: "Year-over-year growth",
  summary: "Compare each year (or month) with the same period one year earlier: aggregate per period, then take the previous year with LAG or the exact period with a self-join on period - 1 year, and compute current / NULLIF(previous, 0) - 1 over equal spans.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX10", notes: ["HX10 re-check: table rows and caption match HTP3 text exactly; diff vs pre-fix shows only those two lines and the review block. Re-ran query in PGlite on whole northwind.sql: 12 rows, first 3 are 1996-01-01 1283.18, 1996-04-01 844.94, 1996-07-01 817.71, last 1998-12-01 838.07, all 12 freight_last_year NULL. Caption First 3 and last of 12 rows is accurate. Lead static/pdf/visual desktop+mobile JSON clean. Gate re-run passed.", "lead: fixed same-month-last-year table rows and caption per HTP3 [minor].", "Content: changes-requested [minor]. alternatives / same-month-last-year table rows (year-over-year-growth.ts:193) | rows 1996-01, 1996-04, 1997-02, …, 1998-12: 1996-07 and 1996-10 are skipped with no '…' row, so the first rows read as consecutive output | rows: [[\"1996-01-01\", \"1283.18\", null], [\"1996-04-01\", \"844.94\", null], [\"1996-07-01\", \"817.71\", null], [\"…\", \"…\", \"…\"], [\"1998-12-01\", \"838.07\", null]], and caption (line 196) starts `${NW} First 3 and last of 12 rows. All 12 ...` (values re-run in PGlite).", "Everything else re-run and correct: yearly 1996 52325.26, 1997 40058.78 (-23.4), 1998 45935.76 (14.7); each year has 4 order months (01,04,07,10 / 02,05,08,11 / 03,06,09,12), so LAG over years is valid here; same-month join NULL for all 12; category FILTER head/tail match. Missing year, LAG(…, 12) with a gap and year-to-date examples correct.", "Visual: passed. 5-node flow with LAG vs self-join branches.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: same period, one year earlier",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Year-over-year growth",
          md: "Compare revenue for each **year**, or each **month**, with the **same period one year earlier**. Growth = `current / previous - 1`.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Annual reports** and **seasonal businesses**, where month-over-month is misleading.",
            "Interview questions such as **\"growth by category compared with last year\"**.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Year-over-year revenue growth](/questions/q166-year-over-year-revenue-growth), [Revenue by quarter](/questions/q160-revenue-by-quarter), [Pivot category revenue by year](/questions/q180-pivot-category-revenue-by-year).",
            "Notes: [LAG](/notes/lag), [Date and time functions](/notes/date-time-functions), [Conditional aggregation](/notes/conditional-aggregation), [FILTER clause](/notes/filter-clause). Patterns: [Month-over-month growth](/patterns/month-over-month-growth), [Pivot report](/patterns/pivot-report).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: yearly totals with LAG",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH yearly AS (
  SELECT EXTRACT(YEAR FROM o.order_date)::int AS year,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT year,
       ROUND(revenue, 2) AS revenue,
       ROUND(LAG(revenue) OVER (ORDER BY year), 2) AS prev_year,
       ROUND(100 * (revenue / NULLIF(LAG(revenue) OVER (ORDER BY year), 0) - 1), 1) AS yoy_pct
FROM yearly
ORDER BY year;`,
          caption: "Printed solution.",
          annotations: [
            { line: 2, note: "One row per calendar year." },
            { line: 10, note: "The previous **row**: last year only if every year exists." },
            { line: 11, note: "`current / previous - 1`, as a percentage; `NULLIF` guards against zero." },
          ],
        },
        {
          type: "table",
          columns: ["year", "revenue", "prev_year", "yoy_pct"],
          rows: [["1996", "52325.26", null, null], ["1997", "40058.78", "52325.26", "-23.4"], ["1998", "45935.76", "40058.78", "14.7"]],
          tone: "result",
          caption: `${NW} All three years have orders (four order months each), so \`LAG\` does compare with the previous calendar year here.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Aggregate, fetch last year, divide",
            desc: "Order lines are summed into one row per period. The comparison period is fetched either as the previous row with LAG, which is right only when no period is missing, or with a self-join on period minus one year, which matches the exact calendar period and gives NULL when it has no row. Growth is current divided by NULLIF(previous, 0), minus 1.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "agg", label: "1. SUM per period", sub: "year or month", tone: "definition" },
              { id: "how", label: "2. previous period?", shape: "diamond" },
              { id: "lag", label: "LAG(revenue)", sub: "previous row" },
              { id: "join", label: "self-join", sub: "period - 1 year" },
              { id: "pct", label: "3. cur / prev - 1", sub: "NULLIF(prev, 0)", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "agg", to: "how" },
              { from: "how", to: "lag", label: "no gaps" },
              { from: "how", to: "join", label: "gaps possible" },
              { from: "lag", to: "pct" },
              { from: "join", to: "pct" },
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
            { title: "1. Total per year", md: "`yearly` sums revenue per calendar year." },
            { title: "2. Previous year", md: "`LAG` returns the previous year's revenue. The **first year gets NULL**." },
            { title: "3. Growth", md: "`revenue / previous - 1` gives the rate, multiplied by 100 for a percentage." },
            { title: "4. Equal periods", md: "A **partial final year** shows a misleading drop: compare equal periods (year to date) in real reports." },
          ],
        },
        {
          type: "example",
          example: {
            title: "A missing year: LAG vs a join on year - 1",
            lang: "sql",
            setup: YEARS,
            code: `SELECT y.year, y.revenue,
       LAG(y.revenue) OVER (ORDER BY y.year) AS lag_prev_row,
       p.revenue AS true_prev_year,
       ROUND(100 * (y.revenue / NULLIF(p.revenue, 0) - 1), 1) AS yoy_pct
FROM yy_years y
LEFT JOIN yy_years p ON p.year = y.year - 1
ORDER BY y.year;`,
            run: "pglite",
            output: { kind: "table", columns: ["year", "revenue", "lag_prev_row", "true_prev_year", "yoy_pct"], rows: [["2021", "800", null, null, null], ["2023", "1000", "800", null, null], ["2024", "1100", "1000", "1000", "10.0"]] },
            walkthrough: [
              { lines: [2, 2], md: "2023's previous **row** is 2021: a two-year gap passed off as YoY." },
              { lines: [3, 3], md: "The join asks for 2022, which has no row: NULL." },
              { lines: [4, 4], md: "2024: 1100 / 1000 - 1 = **10.0%**." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: same month last year, years side by side",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', order_date)::date AS month, SUM(freight) AS freight
  FROM orders
  GROUP BY 1
)
SELECT cur.month, cur.freight, prev.freight AS freight_last_year
FROM monthly cur
LEFT JOIN monthly prev ON prev.month = cur.month - interval '1 year'
ORDER BY cur.month;`,
          caption: "Printed: same month last year (NULL when that month had no orders), by left-joining monthly totals on `month - 1 year`.",
          annotations: [{ line: 8, note: "Exact calendar match: a missing month cannot shift the comparison." }],
        },
        {
          type: "table",
          columns: ["month", "freight", "freight_last_year"],
          rows: [["1996-01-01", "1283.18", null], ["1996-04-01", "844.94", null], ["1996-07-01", "817.71", null], ["…", "…", "…"], ["1998-12-01", "838.07", null]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 3 and last of 12 rows. All 12 \`freight_last_year\` values are NULL: on this site the order months shift every year (1996-01, 1997-02, 1998-03, …), so no month has orders in the same month of the previous year.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH lines AS (
  SELECT p.category_id,
         EXTRACT(YEAR FROM o.order_date)::int AS year,
         od.unit_price * od.quantity * (1 - od.discount) AS revenue
  FROM order_details od
  JOIN orders o   ON o.order_id = od.order_id
  JOIN products p ON p.product_id = od.product_id
),
last_year AS (SELECT MAX(year) AS y FROM lines)
SELECT l.category_id,
       ROUND(SUM(revenue) FILTER (WHERE year = y)::numeric, 2)     AS this_year,
       ROUND(SUM(revenue) FILTER (WHERE year = y - 1)::numeric, 2) AS previous_year
FROM lines l CROSS JOIN last_year
GROUP BY l.category_id
ORDER BY l.category_id;`,
          caption: "Printed: years side by side per category with `FILTER` (PostgreSQL), relative to the latest year in the data.",
          annotations: [
            { line: 9, note: "The latest year is derived, not hard-coded." },
            { line: 11, note: "Each `FILTER` builds one year column." },
          ],
        },
        {
          type: "table",
          columns: ["category_id", "this_year", "previous_year"],
          rows: [["1", "12857.70", "4772.42"], ["2", "3351.39", "5794.68"], ["3", "7592.03", "5119.97"], ["…", "…", "…"], ["8", "4570.86", "5875.95"]],
          totalRows: 8,
          tone: "result",
          caption: `${NW} First 3 and last of 8 rows: this_year = 1998, previous_year = 1997.`,
        },
        {
          type: "comparison",
          title: "Which one when",
          rowHeader: "Form",
          columns: [{ title: "Compares with" }, { title: "Best for" }],
          rows: [
            { label: "LAG over years", cells: ["the previous **row**", "yearly data where every year exists"], verdict: "good" },
            { label: "Self-join on - 1 year", cells: ["the exact calendar period, NULL if absent", "monthly data with possible gaps"], verdict: "good" },
            { label: "FILTER per year", cells: ["fixed year columns", "a report with one column per year"], verdict: "neutral" },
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
          type: "example",
          example: {
            title: "LAG(revenue, 12) over months with a gap",
            lang: "sql",
            setup: MONTHS,
            code: `SELECT month, revenue, lag_12_rows, lag_month, same_month_last_year
FROM (
  SELECT cur.month, cur.revenue,
         LAG(cur.revenue, 12) OVER (ORDER BY cur.month) AS lag_12_rows,
         LAG(cur.month, 12)   OVER (ORDER BY cur.month) AS lag_month,
         prev.revenue AS same_month_last_year
  FROM yy_monthly cur
  LEFT JOIN yy_monthly prev ON prev.month = cur.month - interval '1 year'
) t
WHERE month >= '2024-01-01'
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "lag_12_rows", "lag_month", "same_month_last_year"], rows: [["2024-01-01", "110", "220", "2022-12-01", "110"], ["2024-02-01", "120", "110", "2023-01-01", "120"]] },
            walkthrough: [
              { lines: [4, 5], md: "June 2023 is missing, so 12 rows back from January 2024 is **December 2022**." },
              { lines: [8, 8], md: "The join finds January 2023 itself." },
              { lines: [10, 10], md: "Filter **after** the window (outer query), or `LAG` would see no earlier rows." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Partial year: compare equal spans",
            lang: "sql",
            setup: ORDERS,
            code: `WITH bounds AS (
  SELECT MAX(order_date) AS last_day, EXTRACT(YEAR FROM MAX(order_date))::int AS y FROM yy_orders
)
SELECT SUM(amount) FILTER (WHERE EXTRACT(YEAR FROM order_date) = y - 1) AS full_last_year,
       SUM(amount) FILTER (WHERE EXTRACT(YEAR FROM order_date) = y)     AS this_year_so_far,
       SUM(amount) FILTER (WHERE EXTRACT(YEAR FROM order_date) = y - 1
                             AND order_date <= last_day - interval '1 year') AS last_year_same_span
FROM yy_orders CROSS JOIN bounds;`,
            run: "pglite",
            output: { kind: "table", columns: ["full_last_year", "this_year_so_far", "last_year_same_span"], rows: [["800", "270", "200"]] },
            walkthrough: [
              { lines: [2, 2], md: "Data ends on 2024-03-18; the year is derived, not hard-coded." },
              { lines: [4, 5], md: "270 against a full 800 looks like a **66% drop**." },
              { lines: [6, 7], md: "Same span last year (to 2023-03-18) is 200: year to date is **up 35%**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Comparing a partial year with a full year.**",
            "**`LAG(revenue, 12)` over months** when some months are missing: it compares the wrong months.",
            "**Hard-coding years:** derive them from `MAX(order_date)` or parameters.",
            "**Integer or zero division** (added): keep `numeric` and wrap the denominator in `NULLIF(…, 0)`.",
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
          type: "compare",
          left: {
            title: "Scan everything",
            tone: "warning",
            blocks: [{ type: "prose", md: "Aggregating first already makes the **window input tiny**, but the fact table is still read in full." }],
          },
          right: {
            title: "Range on the date",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1999-01-01'" },
              { type: "prose", md: "Only the two years you need; an index on `order_date` can be used." },
            ],
          },
          verdict: "Large fact tables: **filter to the two years with a range** on `order_date`.",
        },
      ],
    },
  ],
  takeaways: [
    "Aggregate to one row per period first.",
    "Yearly: `LAG(revenue) OVER (ORDER BY year)`, if every year exists.",
    "Monthly: self-join on `month - interval '1 year'`, not `LAG(…, 12)`.",
    "Growth = `current / NULLIF(previous, 0) - 1`, times 100.",
    "Compare equal spans: year to date against the same dates last year.",
  ],
});
