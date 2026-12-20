import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five consecutive made-up months. */
const MONTHS = `DROP TABLE IF EXISTS ma_monthly CASCADE;
CREATE TABLE ma_monthly (month date PRIMARY KEY, revenue numeric);
INSERT INTO ma_monthly VALUES ('2024-01-01', 100), ('2024-02-01', 130), ('2024-03-01', 70), ('2024-04-01', 160), ('2024-05-01', 100);`;
/** The same idea with March missing. */
const GAP = `DROP TABLE IF EXISTS ma_gap CASCADE;
CREATE TABLE ma_gap (month date PRIMARY KEY, revenue numeric);
INSERT INTO ma_gap VALUES ('2024-01-01', 100), ('2024-02-01', 130), ('2024-04-01', 160), ('2024-05-01', 100);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/moving-average.md (/patterns/moving-average). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:moving-average",
  sourceHash: "c6739d1c4a4d",
  title: "Moving average",
  summary: "Average the current row and the previous N-1 rows with AVG(x) OVER (ORDER BY k ROWS BETWEEN N-1 PRECEDING AND CURRENT ROW); use RANGE with an interval when gaps in the series must not stretch the window.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: ROWS solution head/tail match; every full 3-row window spans 7 or 8 calendar months (7,7,8,8,7,7,8,8,7,7); the RANGE '2 months' frame holds 1 row for all 12 months, so the average equals each month's freight; NULL-until-full table matches. ROWS vs RANGE with a gap and 3 PRECEDING = 4 rows are correct.", "Visual: passed. 4-node frame flow and transform match the example output.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: smooth a noisy series",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Moving average",
          md: "The average of the **current row and the previous N-1 rows**, for example a **3-month moving average** of revenue. The window slides down one row at a time.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**Smoothing noisy** daily or monthly metrics.", "**Trend lines** in dashboards.", "**Rolling 7-day or 30-day** activity."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Three-month moving average revenue](/questions/q151-three-month-moving-average-revenue), [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue), [Average gap between employee orders](/questions/q158-average-gap-between-employee-orders).",
            "Notes: [Moving averages](/notes/moving-averages), [Window ORDER BY](/notes/window-order-by), [AVG](/notes/avg), [Running totals](/notes/running-totals). Pattern: [Running total](/patterns/running-total).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: a 3-row frame over monthly totals",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', o.order_date)::date AS month,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT month,
       ROUND(revenue::numeric, 2) AS revenue,
       ROUND(AVG(revenue) OVER w::numeric, 2) AS moving_avg_3m,
       COUNT(*) OVER w AS months_in_window
FROM monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY month;`,
          caption: "Printed solution.",
          annotations: [
            { line: 2, note: "One row per month first." },
            { line: 10, note: "Average of whatever rows the frame holds." },
            { line: 11, note: "How many rows each average used: 1, 2, then 3." },
            { line: 13, note: "2 preceding + current = **3 rows**; one named window for both calls." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "moving_avg_3m", "months_in_window"],
          rows: [["1996-01-01", "5217.41", "5217.41", "1"], ["1996-04-01", "18574.06", "11895.73", "2"], ["1996-07-01", "19336.35", "14375.94", "3"], ["1996-10-01", "9197.44", "15702.61", "3"], ["…", "…", "…", "…"], ["1998-12-01", "18476.96", "10162.28", "3"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 4 and last of 12 rows. **Read the months:** this site has orders in only 12 of 36 months, so each "3-month" window here spans 7 or 8 calendar months (section 4).`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The ROWS frame slides down",
            desc: "Months are sorted. For row 1 the frame holds only row 1; for row 2 it holds rows 1 and 2; from row 3 on it holds the current row and the two before it. AVG and COUNT read the same frame.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "r1", label: "row 1", sub: "frame: 1 row" },
              { id: "r2", label: "row 2", sub: "frame: 2 rows" },
              { id: "r3", label: "row 3", sub: "frame: rows 1-3", tone: "result" },
              { id: "r4", label: "row 4", sub: "frame: rows 2-4", tone: "result" },
            ],
            edges: [
              { from: "r1", to: "r2", label: "slide 1 row" },
              { from: "r2", to: "r3", label: "slide 1 row" },
              { from: "r3", to: "r4", label: "drop oldest" },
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
            { title: "1. One row per month", md: "`monthly` produces one row per month." },
            { title: "2. Sort", md: "The window sorts months in ascending order." },
            { title: "3. Frame of at most 3 rows", md: "Row 1 averages 1 month, row 2 averages 2, row 3 onward averages 3. `AVG` uses whatever the frame holds." },
            { title: "4. One sort", md: "The named window `w` is reused by `AVG` and `COUNT`, so PostgreSQL sorts once." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["Jan", "100"], ["Feb", "130"], ["Mar", "70"], ["Apr", "160"], ["May", "100"]], caption: "ma_monthly (2024)" }],
          op: "AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          opLang: "sql",
          output: { type: "table", columns: ["month", "moving_avg_3m", "months_in_window"], rows: [["Jan", "100.00", "1"], ["Feb", "115.00", "2"], ["Mar", "100.00", "3"], ["Apr", "120.00", "3"], ["May", "110.00", "3"]], highlightRows: [3], tone: "result" },
          caption: "Real output of the example below. April = (130 + 70 + 160) / 3 = 120.",
        },
        {
          type: "example",
          example: {
            title: "3-month moving average on five sample months",
            lang: "sql",
            setup: MONTHS,
            code: `SELECT month, revenue,
       ROUND(AVG(revenue) OVER w, 2) AS moving_avg_3m,
       COUNT(*) OVER w AS months_in_window
FROM ma_monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "moving_avg_3m", "months_in_window"], rows: [["2024-01-01", "100", "100.00", "1"], ["2024-02-01", "130", "115.00", "2"], ["2024-03-01", "70", "100.00", "3"], ["2024-04-01", "160", "120.00", "3"], ["2024-05-01", "100", "110.00", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "January averages only itself; February averages 100 and 130." },
              { lines: [3, 3], md: "The count shows when the window is full (3)." },
              { lines: [5, 5], md: "The month is unique, so the `ROWS` frame is deterministic." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: calendar windows and full windows only",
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
SELECT month, freight,
       ROUND(AVG(freight) OVER (ORDER BY month
             RANGE BETWEEN interval '2 months' PRECEDING AND CURRENT ROW), 2) AS freight_avg_3m
FROM monthly
ORDER BY month;`,
          caption: "Printed: calendar-based window with `RANGE` and an interval, so missing months do not stretch the window (PostgreSQL 11+).",
          annotations: [{ line: 8, note: "Rows whose month is within 2 months before the current month." }],
        },
        {
          type: "table",
          columns: ["month", "freight", "freight_avg_3m"],
          rows: [["1996-01-01", "1283.18", "1283.18"], ["1996-04-01", "844.94", "844.94"], ["1996-07-01", "817.71", "817.71"], ["…", "…", "…"], ["1998-12-01", "838.07", "838.07"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} On this data every average equals the month's own freight: no other month with orders lies within 2 months.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', order_date)::date AS month, SUM(freight) AS freight
  FROM orders
  GROUP BY 1
)
SELECT month, freight,
       CASE WHEN COUNT(*) OVER w = 3 THEN ROUND(AVG(freight) OVER w, 2) END AS freight_avg_3m
FROM monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY month;`,
          caption: "Printed: show NULL until the window is full.",
          annotations: [{ line: 7, note: "No `ELSE`: rows with fewer than 3 in the frame get NULL." }],
        },
        {
          type: "table",
          columns: ["month", "freight", "freight_avg_3m"],
          rows: [["1996-01-01", "1283.18", null], ["1996-04-01", "844.94", null], ["1996-07-01", "817.71", "981.94"], ["1996-10-01", "745.04", "802.56"], ["…", "…", "…"], ["1998-12-01", "838.07", "814.19"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 4 and last of 12 rows.`,
        },
        {
          type: "example",
          example: {
            title: "ROWS vs RANGE when March is missing",
            lang: "sql",
            setup: GAP,
            code: `SELECT month, revenue,
       ROUND(AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS rows_avg,
       ROUND(AVG(revenue) OVER (ORDER BY month
             RANGE BETWEEN interval '2 months' PRECEDING AND CURRENT ROW), 2) AS range_avg,
       COUNT(*) OVER (ORDER BY month
             RANGE BETWEEN interval '2 months' PRECEDING AND CURRENT ROW) AS range_rows
FROM ma_gap
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "rows_avg", "range_avg", "range_rows"], rows: [["2024-01-01", "100", "100.00", "100.00", "1"], ["2024-02-01", "130", "115.00", "115.00", "2"], ["2024-04-01", "160", "130.00", "145.00", "2"], ["2024-05-01", "100", "130.00", "130.00", "2"]] },
            walkthrough: [
              { lines: [2, 2], md: "April's 3 rows are Jan, Feb, Apr: the window reaches back **4 months**." },
              { lines: [3, 4], md: "`RANGE` keeps Feb to Apr only: (130 + 160) / 2 = **145**." },
              { lines: [5, 6], md: "Only 2 months fall in that calendar window." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "ROWS or RANGE",
          rowHeader: "Frame",
          columns: [{ title: "Counts" }, { title: "Use when" }],
          rows: [
            { label: "ROWS 2 PRECEDING", cells: ["3 **rows**", "the series has no gaps (or gaps are filled)"], verdict: "good" },
            { label: "RANGE interval '2 months'", cells: ["**calendar time**", "months may be missing"], verdict: "good" },
            { label: "Calendar fill + ROWS (added)", cells: ["3 rows, empty months as 0", "empty months should pull the average down"], verdict: "neutral" },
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
            title: "3 PRECEDING covers 4 rows",
            lang: "sql",
            setup: MONTHS,
            code: `SELECT month, revenue,
       COUNT(*) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS rows_2_preceding,
       COUNT(*) OVER (ORDER BY month ROWS BETWEEN 3 PRECEDING AND CURRENT ROW) AS rows_3_preceding,
       ROUND(AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 3 PRECEDING AND CURRENT ROW), 2) AS avg_3_preceding
FROM ma_monthly
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "rows_2_preceding", "rows_3_preceding", "avg_3_preceding"], rows: [["2024-01-01", "100", "1", "1", "100.00"], ["2024-02-01", "130", "2", "2", "115.00"], ["2024-03-01", "70", "3", "3", "100.00"], ["2024-04-01", "160", "3", "4", "115.00"], ["2024-05-01", "100", "3", "4", "115.00"]] },
            walkthrough: [
              { lines: [2, 2], md: "N-1 = 2 preceding: never more than 3 rows." },
              { lines: [3, 4], md: "3 preceding + current = **4 rows**: April averages Jan to Apr (115, not 120)." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`ROWS BETWEEN 3 PRECEDING …`** for a 3-period average: that covers 4 rows.",
            "**Averaging raw order rows** instead of monthly totals: you get a per-order average, not a monthly trend.",
            "**Ignoring gaps** in the series: fill them with `generate_series` or use `RANGE` with an interval.",
            "**Partial windows** (added): the first N-1 rows average fewer values; use the `COUNT(*) OVER w = 3` check to hide them.",
            "**Non-unique ORDER BY key with `ROWS`** (added): tied rows fall into the frame in an unspecified order; aggregate first or add a tie-breaker.",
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
            "The frame moves **one row at a time**: one sort plus a linear scan.",
            "**Aggregate first** to keep the sorted input small (12 monthly rows instead of every order line).",
            "Reuse one named `WINDOW` so `AVG` and `COUNT` share the sort.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`AVG(x) OVER (ORDER BY k ROWS BETWEEN N-1 PRECEDING AND CURRENT ROW)`.",
    "3-period average = **2** preceding + current.",
    "The first N-1 rows average fewer values; `COUNT(*) OVER w` shows how many.",
    "`ROWS` counts rows; `RANGE` + interval counts calendar time.",
    "Aggregate to one row per period first; fill or handle gaps.",
  ],
});
