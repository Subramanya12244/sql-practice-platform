import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's four months (Jan 100, Feb 120, Mar 90, Apr 150), year 2024 chosen for the sample. */
const VISUAL = `CREATE TABLE monthly (month date, rev int);
INSERT INTO monthly VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-03-01', 90), ('2024-04-01', 150);`;
/** Three made-up days with a gap (Mar 3 and 4 missing). */
const DAILY = `CREATE TABLE daily (day date, orders int);
INSERT INTO daily VALUES ('2024-03-01', 10), ('2024-03-02', 20), ('2024-03-05', 60);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/moving-averages.md (/notes/moving-averages). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:moving-averages",
  sourceHash: "41d18b58757f",
  title: "Moving averages: AVG over a sliding frame",
  summary: "A moving average is AVG over a sliding window frame: ROWS BETWEEN n-1 PRECEDING AND CURRENT ROW averages the last n rows, RANGE BETWEEN INTERVAL '...' PRECEDING AND CURRENT ROW averages a calendar window that survives date gaps, and the first rows see partial windows unless you hide them with COUNT(*) over the same frame.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 6/6 printed fences verbatim; Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (ma3 freight, ma_3m 12 rows, avg_30d with the 1996-01-01 peers both 106.29, centered 9.00 / 8.67); AVG result types (int/bigint numeric, real/float8 double precision) and the round(double precision, integer) error verified; 2 sample examples (frame size, ROWS vs RANGE over a date gap) match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 8 pages, 0 missing/out-of-page/overlaps/blank; ROWS vs RANGE diagram is correct. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a frame that slides with the row",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Moving (rolling) average",
          md: "`AVG(x) OVER (ORDER BY k ROWS BETWEEN n-1 PRECEDING AND CURRENT ROW)` is an **n-row trailing** moving average. `RANGE BETWEEN INTERVAL '...' PRECEDING AND CURRENT ROW` makes it **time-based**. It smooths noisy series: 3-month average revenue, 7-day average orders.",
        },
        {
          type: "code",
          lang: "text",
          code: `month  rev  ROWS 2 PRECEDING frame   ma3
Jan    100  [Jan]                     100   (partial)
Feb    120  [Jan Feb]                 110   (partial)
Mar     90  [Jan Feb Mar]             103.3
Apr    150  [Feb Mar Apr]             120`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["mon", "rev"], rows: [["Jan", "100"], ["Feb", "120"], ["Mar", "90"], ["Apr", "150"]], caption: "4 sample months" }],
          op: "AVG(rev) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["mon", "rev", "rows_in_frame", "ma3"],
            rows: [["Jan", "100", "1", "100.0"], ["Feb", "120", "2", "110.0"], ["Mar", "90", "3", "103.3"], ["Apr", "150", "3", "120.0"]],
            highlightRows: [0, 1],
            tone: "result",
          },
          caption: "Real output of the executed example below. Jan and Feb are **partial** windows: fewer than 3 rows in the frame.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed, with the frame size",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT to_char(month, 'Mon') AS mon, rev,
       COUNT(*) OVER w AS rows_in_frame,
       ROUND(AVG(rev) OVER w, 1) AS ma3
FROM monthly
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["mon", "rev", "rows_in_frame", "ma3"], rows: [["Jan", "100", "1", "100.0"], ["Feb", "120", "2", "110.0"], ["Mar", "90", "3", "103.3"], ["Apr", "150", "3", "120.0"]] },
            walkthrough: [
              { lines: [5, 5], md: "`2 PRECEDING AND CURRENT ROW` = **3 rows**: a 3-period average." },
              { lines: [2, 2], md: "`COUNT(*)` over the **same** named window shows how full each frame is." },
              { lines: [3, 3], md: "Mar: (100 + 120 + 90) / 3 = 103.3. Apr: (120 + 90 + 150) / 3 = 120." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "Why it matters and how it works: ROWS vs RANGE",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two ways to size the frame",
            desc: "ROWS n PRECEDING counts the last n+1 rows, whatever their dates. RANGE INTERVAL d PRECEDING keeps the rows whose key is within the interval of the current key, so missing days shrink the window. Either way the first rows have partial windows.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "cur", label: "current row", tone: "definition" },
              { id: "rows", label: "ROWS n PRECEDING", sub: "last n+1 rows" },
              { id: "range", label: "RANGE INTERVAL", sub: "key within interval", tone: "advanced" },
              { id: "rowsr", label: "ignores date gaps", tone: "warning", shape: "pill" },
              { id: "ranger", label: "gaps shrink window", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cur", to: "rows" },
              { from: "cur", to: "range" },
              { from: "rows", to: "rowsr" },
              { from: "range", to: "ranger" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Date gaps: ROWS vs RANGE",
            lang: "sql",
            setup: DAILY,
            code: `SELECT day, orders,
       AVG(orders) OVER (ORDER BY day ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)::int AS rows_2,
       AVG(orders) OVER (ORDER BY day
           RANGE BETWEEN INTERVAL '1 day' PRECEDING AND CURRENT ROW)::int AS range_2d
FROM daily
ORDER BY day;`,
            run: "pglite",
            output: { kind: "table", columns: ["day", "orders", "rows_2", "range_2d"], rows: [["2024-03-01", "10", "10", "10"], ["2024-03-02", "20", "15", "15"], ["2024-03-05", "60", "40", "60"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROWS`: Mar 5 averages with the previous **row**, Mar 2, three days earlier: (20 + 60) / 2 = 40." },
              { lines: [3, 4], md: "`RANGE`: Mar 5 only sees Mar 4 to Mar 5; Mar 4 is missing, so the average is just 60." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Three-month moving average revenue](/questions/q151-three-month-moving-average-revenue).",
            "Tests **`ROWS` vs `RANGE`** and **edge handling**.",
            "The first rows have **partial windows**: the average uses fewer values. Hide them with `COUNT(*) OVER same_frame` if needed.",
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
          code: `AVG(x) OVER ([PARTITION BY g] ORDER BY k ROWS BETWEEN n PRECEDING AND CURRENT ROW)
AVG(x) OVER ([PARTITION BY g] ORDER BY date_col
             RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW)`,
          annotations: [
            { line: 1, note: "Row-based: `n PRECEDING` + the current row = **n + 1 rows**." },
            { line: 3, note: "Time-based: a 7-day window (6 days back + today), one `ORDER BY` column of a date/time type." },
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
       ROUND(AVG(freight) OVER (ORDER BY order_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS ma3
FROM orders
ORDER BY order_id
LIMIT 6;`,
          caption: "Simple: 3-order moving average of freight (printed).",
        },
        {
          type: "table",
          columns: ["order_id", "freight", "ma3"],
          rows: [["10248", "129.69", "129.69"], ["10249", "9.88", "69.79"], ["10250", "58.63", "66.07"], ["10251", "48.53", "39.01"], ["10252", "148.61", "85.26"], ["10253", "136.96", "111.37"]],
          highlightRows: [0, 1],
          tone: "result",
          caption: `${NW} The first two rows are partial windows.`,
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
       CASE WHEN COUNT(*) OVER w = 3 THEN ROUND(AVG(revenue) OVER w, 2) END AS ma_3m
FROM m
WINDOW w AS (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY month;`,
          caption: "Intermediate: 3-month moving average revenue with a named window, hiding partial windows (printed).",
          annotations: [
            { line: 10, note: "Average only when the frame holds 3 rows; otherwise `CASE` returns NULL." },
            { line: 12, note: "One named window: `COUNT` and `AVG` see **identical** frames." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "ma_3m"],
          rows: [["1996-01-01", "5217.41", null], ["1996-04-01", "18574.06", null], ["1996-07-01", "19336.35", "14375.94"], ["1996-10-01", "9197.44", "15702.61"], ["…", "…", "…"], ["1998-12-01", "18476.96", "10162.28"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} 12 rows. This site's sample has orders in only 12 months, about 3 apart, so each \"3-month\" average here really spans 3 **rows** (7 or 8 calendar months): the \`ROWS\`-with-gaps mistake from section 6.`,
        },
        { type: "prose", md: "**Time-based window:** average freight over the last 30 days, robust to gaps." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date, freight,
       ROUND(AVG(freight) OVER (ORDER BY order_date
             RANGE BETWEEN INTERVAL '29 days' PRECEDING AND CURRENT ROW), 2) AS avg_30d
FROM orders
ORDER BY order_date, order_id
LIMIT 10;`,
          caption: "Advanced (printed).",
          annotations: [{ line: 3, note: "29 days back + today = 30 calendar days. `RANGE` also includes every **peer** (same date) of the current row." }],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "freight", "avg_30d"],
          rows: [["10248", "1996-01-01", "129.69", "106.29"], ["10332", "1996-01-01", "82.88", "106.29"], ["10308", "1996-01-05", "197.96", "136.84"], ["…", "…", "…", "…"], ["10272", "1996-01-25", "191.66", "142.58"], ["10251", "1996-04-04", "48.53", "76.45"]],
          highlightRows: [0, 1],
          tone: "result",
          caption: `${NW} The two 1996-01-01 orders are peers, so both get (129.69 + 82.88) / 2 = 106.29. On 1996-04-04 the window holds no January rows.`,
        },
        { type: "prose", md: "**Centered moving average** (1 before, 1 after):" },
        {
          type: "code",
          lang: "sql",
          code: `WITH m AS (
  SELECT DATE_TRUNC('month', order_date)::date AS month, COUNT(*) AS orders
  FROM orders
  GROUP BY 1
)
SELECT month, orders,
       ROUND(AVG(orders) OVER (ORDER BY month ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING), 2) AS centered_ma
FROM m
ORDER BY month;`,
          caption: "Advanced (printed). Northwind re-run: 1996-01 9 orders, centered 9.00 (only itself and the next month); 1996-04 9, centered 8.67.",
          annotations: [{ line: 7, note: "The frame reaches **one row ahead**: the first and last rows are partial (2 rows)." }],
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
          title: "PostgreSQL details",
          rowHeader: "Point",
          columns: [{ title: "Behaviour" }],
          rows: [
            { label: "`RANGE` with an interval offset", cells: ["Works on `date` and `timestamp` keys (PostgreSQL 11+); needs a **single** `ORDER BY` column."] },
            { label: "`AVG` result type", cells: ["`integer`/`bigint` give `numeric`; `real`/`double precision` give `double precision` (checked with `pg_typeof` in PGlite)."] },
            { label: "Sliding aggregates", cells: ["Computed **incrementally** for many built-in aggregates (moving-aggregate support)."] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**7-day average** active users.", "**Rolling 3-month revenue** for forecasting.", "**Smoothing** sensor or price series."],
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
          type: "compare",
          left: { title: "4 rows", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ROWS BETWEEN 3 PRECEDING AND CURRENT ROW" }] },
          right: { title: "3 rows", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ROWS BETWEEN 2 PRECEDING AND CURRENT ROW" }] },
          verdict: "An **n-period** average is `n-1 PRECEDING`.",
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`ROWS 3 PRECEDING` for a 3-period average:** that is 4 rows.",
            "**`ROWS` when dates have gaps** and a calendar window is intended: use `RANGE INTERVAL` or fill gaps with `generate_series`.",
            "**Not handling partial windows** at the start.",
            "**`ROUND` on `double precision` with two arguments fails**: cast to `numeric`. PGlite: `function round(double precision, integer) does not exist`.",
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
          items: ["**One sort plus a sliding pass.**", "An **index on the order key** (and partition key) avoids the sort on large tables."],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "Write a 3-month moving average.", "ROWS or RANGE for a 7-day average?", "How do you skip incomplete windows?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Write a 3-month moving average.", md: "Aggregate per month, then `AVG(revenue) OVER (ORDER BY month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`." },
            { title: "ROWS or RANGE for a 7-day average?", md: "`RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW` if **days can be missing**; `ROWS 6 PRECEDING` only if there is **exactly one row per day**." },
            { title: "How do you skip incomplete windows?", md: "Compute **`COUNT(*)` over the same frame** and return the average only when it equals the window size." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`AVG(x) OVER (ORDER BY k ROWS BETWEEN n-1 PRECEDING AND CURRENT ROW)`.",
    "`RANGE INTERVAL` for calendar windows.",
    "First rows are partial.",
    "Named `WINDOW` keeps `AVG` and `COUNT` frames identical.",
    "Centered: `1 PRECEDING AND 1 FOLLOWING`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
