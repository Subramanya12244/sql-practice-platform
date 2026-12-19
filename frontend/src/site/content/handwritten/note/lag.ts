import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three months (Jan 100, Feb 120, Mar 90), year 2024 chosen for the sample. */
const VISUAL = `CREATE TABLE monthly (month date, revenue int);
INSERT INTO monthly VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-03-01', 90);`;
/** Same idea with March missing. */
const GAP = `CREATE TABLE monthly (month date, revenue int);
INSERT INTO monthly VALUES ('2024-01-01', 100), ('2024-02-01', 120), ('2024-04-01', 90);`;
/** Two made-up customers with two orders each. */
const TWO_CUSTOMERS = `CREATE TABLE orders (order_id int, customer_id text, order_date date);
INSERT INTO orders VALUES (1, 'ALFKI', '2024-01-05'), (2, 'ALFKI', '2024-02-10'), (3, 'BONAP', '2024-01-20'), (4, 'BONAP', '2024-03-01');`;

const SAMPLE = "Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/lag.md (/notes/lag). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:lag",
  sourceHash: "12e4a1843783",
  title: "LAG: look back at the previous row",
  summary: "LAG(expr, offset, default) returns expr from the row offset rows before the current one in its ordered partition (NULL or the default when there is none), so month-over-month change and time between events need no self-join; the frame is ignored.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 6/6 printed fences verbatim; 4 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (prev_order_date incl. the 1996-01-01 tie 10248/10332 broken by order_id, MoM first 4 of 8, avg_gap_days first 4 of 8, LAG(freight, 2, 0)); claim 'orders in only 12 months, 3 apart in 1996' verified (12 distinct months); LAG(d, 1, 'none') error text verified; 4 sample examples match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 10 pages, 0 missing/out-of-page/overlaps/blank; LAG flow diagram (row exists? yes/no) matches the semantics. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: each row reads the row before it",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "LAG(expr [, offset [, default]])",
          md: "Returns `expr` evaluated on the row **`offset` rows before** the current row **in its partition** (offset defaults to **1**). If there is no such row, it returns `default` (**NULL** if omitted). No self-join needed.",
        },
        {
          type: "code",
          lang: "text",
          code: `month   revenue  LAG(revenue)
Jan     100      NULL
Feb     120      100
Mar     90       120`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["month", "revenue"], rows: [["Jan", "100"], ["Feb", "120"], ["Mar", "90"]], caption: "3 sample months" }],
          op: "LAG(revenue) OVER (ORDER BY month)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["mon", "revenue", "prev_revenue", "change"],
            rows: [["Jan", "100", null, null], ["Feb", "120", "100", "20"], ["Mar", "90", "120", "-30"]],
            highlightCols: [2],
            tone: "result",
          },
          caption: "Real output of the executed example below. Each value slides **one row down**; January has no previous row, so it gets NULL.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT to_char(month, 'Mon') AS mon, revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_revenue,
       revenue - LAG(revenue) OVER (ORDER BY month) AS change
FROM monthly
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["mon", "revenue", "prev_revenue", "change"], rows: [["Jan", "100", null, null], ["Feb", "120", "100", "20"], ["Mar", "90", "120", "-30"]] },
            walkthrough: [
              { lines: [2, 2], md: "The previous month's revenue, by date order." },
              { lines: [3, 3], md: "Change = this row − the previous row; NULL on the first row because NULL arithmetic gives NULL." },
              { lines: [5, 5], md: "Sort by the **date** column. The label is aliased `mon` so this `ORDER BY` cannot sort the text labels alphabetically." },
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
            title: "How LAG finds its row",
            desc: "Rows are partitioned and ordered. For each row LAG steps back offset physical rows inside the same partition. If that row exists its value is returned, otherwise the default or NULL. The frame clause plays no part.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sort", label: "1. partition + order", tone: "definition" },
              { id: "back", label: "2. step back n rows", sub: "same partition only" },
              { id: "has", label: "row exists?", shape: "diamond" },
              { id: "val", label: "its expr value", tone: "result", shape: "pill" },
              { id: "def", label: "default or NULL", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "sort", to: "back" },
              { from: "back", to: "has" },
              { from: "has", to: "val", label: "yes" },
              { from: "has", to: "def", label: "no" },
            ],
          },
        },
        { type: "margin", tone: "highlight", md: "**Frame is ignored:** only the order matters." },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Month-over-month** and **year-over-year** growth.",
            "**Time between events** per user.",
            "**Detecting changes** and streak starts.",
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
          code: "LAG(expr [, offset [, default]]) OVER ([PARTITION BY p] ORDER BY k)",
          annotations: [{ line: 1, note: "`offset` defaults to 1, `default` to NULL. No frame clause: `LAG` ignores frames." }],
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
          code: `SELECT order_id, order_date,
       LAG(order_date) OVER (ORDER BY order_date, order_id) AS prev_order_date
FROM orders
ORDER BY order_date, order_id
LIMIT 5;`,
          caption: "Simple: the previous order's date (printed).",
          annotations: [{ line: 2, note: "`order_id` breaks ties: two orders on 1996-01-01 still have a fixed \"previous\"." }],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "prev_order_date"],
          rows: [["10248", "1996-01-01", null], ["10332", "1996-01-01", "1996-01-01"], ["10308", "1996-01-05", "1996-01-01"], ["10284", "1996-01-09", "1996-01-05"], ["10260", "1996-01-13", "1996-01-09"]],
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
       ROUND(LAG(revenue) OVER (ORDER BY month), 2) AS prev_revenue,
       ROUND(100 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS pct_change
FROM m
ORDER BY month
LIMIT 8;`,
          caption: "Intermediate: month-over-month revenue change (printed). Practice: [Month-over-month revenue change](/questions/q152-month-over-month-revenue-change).",
          annotations: [
            { line: 6, note: "Collapse to one row per month first." },
            { line: 10, note: "Previous **row's** revenue, which is the previous month only if no month is missing." },
            { line: 12, note: "`NULLIF(prev, 0)` turns a zero divisor into NULL instead of an error." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "prev_revenue", "pct_change"],
          rows: [["1996-01-01", "5217.41", null, null], ["1996-04-01", "18574.06", "5217.41", "256.0"], ["1996-07-01", "19336.35", "18574.06", "4.1"], ["1996-10-01", "9197.44", "19336.35", "-52.4"], ["…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows. This site's sample has orders in only 12 months, 3 apart in 1996, so each row compares with the **previous month that has data**: the gap trap from section 6.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH g AS (
  SELECT employee_id, order_date,
         order_date - LAG(order_date) OVER (PARTITION BY employee_id
                                            ORDER BY order_date, order_id) AS gap_days
  FROM orders
  WHERE employee_id IS NOT NULL
)
SELECT employee_id, ROUND(AVG(gap_days), 1) AS avg_gap_days
FROM g
GROUP BY employee_id
ORDER BY employee_id;`,
          caption: "Advanced: days since previous order per employee, then the average gap (printed). Practice: [Average gap between employee orders](/questions/q158-average-gap-between-employee-orders).",
          annotations: [
            { line: 3, note: "`PARTITION BY employee_id`: each employee's first order gets NULL instead of another employee's date." },
            { line: 8, note: "`AVG` skips the NULL first gaps." },
          ],
        },
        {
          type: "table",
          columns: ["employee_id", "avg_gap_days"],
          rows: [["1", "29.9"], ["2", "29.8"], ["3", "30.0"], ["4", "29.5"], ["…", "…"]],
          totalRows: 8,
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        { type: "prose", md: "**Offset and default:** compare with two orders back, 0 when missing." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, freight,
       LAG(freight, 2, 0) OVER (ORDER BY order_id) AS freight_2_back
FROM orders
ORDER BY order_id
LIMIT 5;`,
          caption: "Advanced: offset 2, default 0 (printed).",
        },
        {
          type: "table",
          columns: ["order_id", "freight", "freight_2_back"],
          rows: [["10248", "129.69", "0"], ["10249", "9.88", "0"], ["10250", "58.63", "129.69"], ["10251", "48.53", "9.88"], ["10252", "148.61", "58.63"]],
          highlightRows: [0, 1],
          tone: "result",
          caption: `${NW} The first two rows have no row 2 back, so they get the default 0.`,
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
            { label: "`date - date`", cells: ["An **integer** number of days."] },
            { label: "`timestamp - timestamp`", cells: ["An **interval**."] },
            { label: "`IGNORE NULLS`", cells: ["Not supported for `LAG` in PostgreSQL 16: use a filtered subquery or a grouping trick."] },
            { label: "`default`", cells: ["Must be **type-compatible** with `expr`. PGlite: `LAG(d, 1, 'none')` on a date column fails with `invalid input syntax for type date: \"none\"`."] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Revenue growth** dashboards.", "**Session gaps** and churn signals.", "**Stock price** daily change."],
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
            title: "Missing PARTITION BY leaks across customers",
            lang: "sql",
            setup: TWO_CUSTOMERS,
            code: `SELECT customer_id, order_id, order_date,
       LAG(order_date) OVER (ORDER BY customer_id, order_date) AS prev_no_partition,
       LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date) AS prev_partitioned
FROM orders
ORDER BY customer_id, order_date;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "order_date", "prev_no_partition", "prev_partitioned"], rows: [["ALFKI", "1", "2024-01-05", null, null], ["ALFKI", "2", "2024-02-10", "2024-01-05", "2024-01-05"], ["BONAP", "3", "2024-01-20", "2024-02-10", null], ["BONAP", "4", "2024-03-01", "2024-01-20", "2024-01-20"]] },
            walkthrough: [
              { lines: [2, 2], md: "One window over everyone: BONAP's first order reads **ALFKI's** last date." },
              { lines: [3, 3], md: "Partitioned: BONAP's first order correctly gets NULL." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "A missing month: LAG reads the previous row, not the previous month",
            lang: "sql",
            setup: GAP,
            code: `SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev_row_revenue
FROM monthly
ORDER BY month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "prev_row_revenue"], rows: [["2024-01-01", "100", null], ["2024-02-01", "120", "100"], ["2024-04-01", "90", "120"]] },
            walkthrough: [{ lines: [2, 2], md: "March has no row, so April is compared with **February**." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Fix: generate a calendar first",
            lang: "sql",
            setup: GAP,
            code: `WITH cal AS (
  SELECT generate_series('2024-01-01'::date, '2024-04-01', interval '1 month')::date AS month
)
SELECT c.month, m.revenue,
       LAG(m.revenue) OVER (ORDER BY c.month) AS prev_month_revenue
FROM cal c
LEFT JOIN monthly m ON m.month = c.month
ORDER BY c.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue", "prev_month_revenue"], rows: [["2024-01-01", "100", null], ["2024-02-01", "120", "100"], ["2024-03-01", null, "120"], ["2024-04-01", "90", null]] },
            walkthrough: [
              { lines: [2, 2], md: "`generate_series` makes one row per month, including March." },
              { lines: [7, 7], md: "`LEFT JOIN` keeps the empty month; April now reads March (NULL), not February." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Missing `PARTITION BY`:** a customer's first row reads the previous customer's value.",
            "**Non-unique order:** `LAG` over tied dates picks an arbitrary previous row.",
            "**Division by zero** in growth: wrap in `NULLIF(prev, 0)`.",
            "**Missing months** make `LAG` compare non-adjacent periods: generate a calendar with `generate_series` if gaps matter.",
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
            "**One sort per window**; cheaper than a self-join on \"previous row\" conditions.",
            "**Reuse a named window** (`WINDOW w AS (...)`) for several `LAG` calls.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "How do you compute month-over-month growth?", "What does LAG return for the first row?", "Does the frame affect LAG?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you compute month-over-month growth?", md: "Aggregate per month, then `(rev - LAG(rev) OVER (ORDER BY month)) / NULLIF(LAG(rev) OVER (ORDER BY month), 0)`." },
            { title: "What does LAG return for the first row?", md: "**NULL**, or the **third argument** if given." },
            { title: "Does the frame affect LAG?", md: "**No.** `LAG` and `LEAD` work on **row offsets** within the partition and ignore the frame." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`LAG(x, n, default)` = value n rows back.",
    "First row(s) return NULL/default.",
    "Partition to avoid leaking across groups.",
    "Frame ignored.",
    "Use `NULLIF` for percent change.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
