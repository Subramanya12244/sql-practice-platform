import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/date-functions-postgresql.md (/concepts/date-functions-postgresql). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:date-functions-postgresql",
  sourceHash: "97cb0f014d34",
  title: "PostgreSQL date functions: bucket, extract, subtract, shift, format",
  summary: "Five PostgreSQL tools answer almost every date interview question: DATE_TRUNC buckets, EXTRACT pulls out parts, subtraction and AGE measure differences, INTERVAL shifts dates, TO_CHAR makes labels.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. Both source code blocks with printed tables verbatim; every rule (DATE_TRUNC, EXTRACT DOW/ISODOW, DATE-DATE, AGE, INTERVAL, TO_CHAR), mistake, use table and interview answer matches. Both printed tables re-run on northwind.sql in PGlite: identical rows (10249..10252; Nancy/Andrew/Janet AGE and tenure 6). The \"not re-run\" labels are honest; they could now say \"re-run: same rows\".", "Converter point checked: pg_typeof(DATE_TRUNC('month', DATE ...)) is \"timestamp with time zone\" (PGlite, matches the example output). Optional precision: the walkthrough says \"comes back as a timestamp\"; \"timestamp with time zone (the DATE is cast to timestamptz)\" would match the printed output exactly. Not blocking.", "6 new pglite examples verified by test; toolkit diagram values (provenance real) match the executed example.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "toolkit",
      heading: "The toolkit at a glance",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "prose", md: "Revenue by month, days to ship, customers inactive for six months, tenure in years: each maps to one small tool." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One date, five tools: what each returns for 1997-02-16",
            desc: "Starting from the DATE 1997-02-16: DATE_TRUNC month gives 1997-02-01; EXTRACT gives year 1997, quarter 1 and day of week 0 (Sunday); subtracting it from 1997-03-01 gives 13 days; adding 30 gives 1997-03-18 and adding INTERVAL 1 month gives 1997-03-16 00:00:00; AGE from 1998-12-31 gives 1 year 10 mons 15 days; TO_CHAR gives Feb 1997.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "d", label: "DATE '1997-02-16'", sub: "a Sunday", shape: "db" },
              { id: "trunc", label: "DATE_TRUNC('month', d)::date", sub: "1997-02-01 · bucket", tone: "definition" },
              { id: "ext", label: "EXTRACT(YEAR / QUARTER / DOW)", sub: "1997 · 1 · 0 · numbers", tone: "definition" },
              { id: "sub", label: "DATE '1997-03-01' - d", sub: "13 · integer days", tone: "definition" },
              { id: "age", label: "AGE(DATE '1998-12-31', d)", sub: "1 year 10 mons 15 days", tone: "advanced" },
              { id: "add", label: "d + 30 · d + INTERVAL '1 month'", sub: "1997-03-18 (date) · 1997-03-16 00:00:00 (timestamp)", tone: "advanced" },
              { id: "fmt", label: "TO_CHAR(d, 'Mon YYYY')", sub: "Feb 1997 · text, display only", tone: "result" },
            ],
            edges: [
              { from: "d", to: "trunc", label: "bucket" },
              { from: "d", to: "ext", label: "pull a part" },
              { from: "d", to: "sub", label: "difference" },
              { from: "d", to: "age", label: "calendar difference" },
              { from: "d", to: "add", label: "shift" },
              { from: "d", to: "fmt", label: "label" },
            ],
            caption: "Values from the executed example below.",
          },
        },
        {
          type: "example",
          example: {
            title: "Every tool applied to one date",
            lang: "sql",
            code: "SELECT DATE_TRUNC('month', d)::date      AS month_start,\n       DATE_TRUNC('quarter', d)::date    AS quarter_start,\n       EXTRACT(YEAR FROM d)              AS yr,\n       EXTRACT(QUARTER FROM d)           AS qtr,\n       EXTRACT(DOW FROM d)               AS dow,\n       EXTRACT(ISODOW FROM d)            AS isodow,\n       TO_CHAR(d, 'Mon YYYY')            AS mon_label,\n       TO_CHAR(d, 'YYYY-\"Q\"Q')           AS q_label,\n       DATE '1997-03-01' - d             AS days_until_mar,\n       d + 30                            AS plus_30,\n       d + INTERVAL '1 month'            AS plus_1_month,\n       AGE(DATE '1998-12-31', d)         AS age_to_end\nFROM (SELECT DATE '1997-02-16' AS d) t;",
            run: "pglite",
            output: { kind: "table", columns: ["month_start", "quarter_start", "yr", "qtr", "dow", "isodow", "mon_label", "q_label", "days_until_mar", "plus_30", "plus_1_month", "age_to_end"], rows: [["1997-02-01", "1997-01-01", "1997", "1", "0", "7", "Feb 1997", "1997-Q1", "13", "1997-03-18", "1997-03-16 00:00:00", "1 year 10 mons 15 days"]] },
            walkthrough: [
              { lines: [1, 2], md: "Round down to the start of the month / quarter, cast back to `date`." },
              { lines: [3, 6], md: "Numeric parts. Sunday is `DOW` 0 but `ISODOW` 7." },
              { lines: [7, 8], md: "Text labels for display." },
              { lines: [9, 10], md: "DATE − DATE = integer days; DATE + integer stays a DATE." },
              { lines: [11, 12], md: "`INTERVAL` arithmetic gives a timestamp; `AGE` gives a calendar interval." },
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
          code: "DATE_TRUNC('month', date_col)          -- first instant of the month (timestamp)\nEXTRACT(YEAR FROM date_col)            -- numeric part: YEAR, QUARTER, MONTH, DOW, DAY\ndate_b - date_a                        -- integer days (DATE minus DATE)\nAGE(later, earlier)                    -- interval in years, months, days\ndate_col + INTERVAL '30 days'          -- timestamp arithmetic\ndate_col + 30                          -- DATE plus integer days, stays DATE\nTO_CHAR(date_col, 'YYYY-MM')           -- formatted text",
          annotations: [
            { line: 4, note: "Later date first.", tone: "warning" },
            { line: 5, note: "Result is a timestamp, not a date.", tone: "warning" },
          ],
        },
        {
          type: "example",
          example: {
            title: "What type does each tool return?",
            lang: "sql",
            code: "SELECT pg_typeof(DATE_TRUNC('month', d))::text AS date_trunc_type,\n       pg_typeof(EXTRACT(YEAR FROM d))::text   AS extract_type,\n       pg_typeof(d - DATE '1997-01-01')::text  AS minus_type,\n       pg_typeof(AGE(DATE '1998-12-31', d))::text AS age_type,\n       pg_typeof(d + 30)::text                 AS plus_int_type,\n       pg_typeof(d + INTERVAL '30 days')::text AS plus_interval_type\nFROM (SELECT DATE '1997-02-16' AS d) t;",
            run: "pglite",
            output: { kind: "table", columns: ["date_trunc_type", "extract_type", "minus_type", "age_type", "plus_int_type", "plus_interval_type"], rows: [["timestamp with time zone", "numeric", "integer", "interval", "date", "timestamp without time zone"]] },
            walkthrough: [
              { lines: [1, 1], md: "`DATE_TRUNC` on a DATE comes back as a timestamp: cast with `::date` for clean output." },
              { lines: [3, 3], md: "DATE − DATE is a plain integer of days." },
              { lines: [5, 6], md: "`+ 30` keeps a DATE; `+ INTERVAL` turns it into a timestamp." },
            ],
          },
        },
      ],
    },
    {
      id: "worked-examples",
      heading: "Worked examples: order dates, age and tenure",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for the first shipped orders, show the month bucket, year, weekday, a label, days to ship and a 30-day follow-up date." },
        {
          type: "code", lang: "sql",
          code: "SELECT order_id,\n       order_date,\n       DATE_TRUNC('month', order_date)::date AS month_start,\n       EXTRACT(YEAR FROM order_date)         AS yr,\n       EXTRACT(DOW FROM order_date)          AS dow,\n       TO_CHAR(order_date, 'YYYY-MM Dy')     AS label,\n       shipped_date - order_date             AS days_to_ship,\n       order_date + 30                       AS follow_up\nFROM orders\nWHERE shipped_date IS NOT NULL\nORDER BY order_id\nLIMIT 4;",
          annotations: [
            { line: 3, note: "Bucket, cast to `date`." },
            { line: 5, note: "0 = Sunday … 6 = Saturday." },
            { line: 6, note: "`Dy` = abbreviated weekday name." },
            { line: 7, note: "Integer days." },
            { line: 10, note: "Unshipped orders would give NULL days." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["order_id", "order_date", "month_start", "yr", "dow", "label", "days_to_ship", "follow_up"], rows: [[10249, "1997-02-02", "1997-02-01", 1997, 0, "1997-02 Sun", 3, "1997-03-04"], [10250, "1998-03-03", "1998-03-01", 1998, 2, "1998-03 Tue", 3, "1998-04-02"], [10251, "1996-04-04", "1996-04-01", 1996, 4, "1996-04 Thu", 3, "1996-05-04"], [10252, "1997-05-05", "1997-05-01", 1997, 1, "1997-05 Mon", 30, "1997-06-04"]] },
        { type: "callout", tone: "tip", title: "Age and tenure on historical data", md: "The dataset ends in 1998, so use a fixed \"today\" of `DATE '1998-12-31'` instead of `CURRENT_DATE`." },
        {
          type: "code", lang: "sql",
          code: "SELECT employee_id, first_name, birth_date, hire_date,\n       AGE(hire_date, birth_date) AS age_at_hire,\n       EXTRACT(YEAR FROM AGE(DATE '1998-12-31', hire_date)) AS tenure_years\nFROM employees\nORDER BY employee_id\nLIMIT 3;",
          annotations: [
            { line: 2, note: "Calendar interval: years, months, days." },
            { line: 3, note: "Completed years only: `EXTRACT(YEAR FROM AGE(...))`." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (not re-run here):", tone: "warning" },
        { type: "table", columns: ["employee_id", "first_name", "birth_date", "hire_date", "age_at_hire", "tenure_years"], rows: [[1, "Nancy", "1948-12-08", "1992-05-01", "43 years 4 mons 24 days", 6], [2, "Andrew", "1952-02-19", "1992-08-14", "40 years 5 mons 24 days", 6], [3, "Janet", "1963-08-30", "1992-04-01", "28 years 7 mons 2 days", 6]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Each tool: returns, best for, watch out",
          columns: [{ title: "Returns" }, { title: "Use it for" }],
          rows: [
            { label: "`DATE_TRUNC`", cells: ["Timestamp at the start of `'year'`, `'quarter'`, `'month'`, `'week'`; cast `::date`", "Monthly grouping: keeps year and month together and sorts correctly"] },
            { label: "`EXTRACT`", cells: ["A number. `DOW` 0 = Sunday … 6 = Saturday; `ISODOW` 1 = Monday … 7 = Sunday", "Filtering or labelling one part"] },
            { label: "`DATE - DATE`", cells: ["Integer days", "Days to ship, days late, as in [Late Shipments with Days Late](/questions/q161-late-shipments-with-days-late)"] },
            { label: "`AGE`", cells: ["Calendar-aware interval", "Ages and tenure; `EXTRACT(YEAR FROM AGE(...))` = completed years"] },
            { label: "`INTERVAL`", cells: ["Handles months and years correctly", "`DATE '1998-12-31' - INTERVAL '6 months'`, as [Customers Inactive in Last Six Months](/questions/q167-customers-inactive-in-last-six-months) needs"] },
            { label: "`TO_CHAR`", cells: ["Text", "Display only: `'Mon YYYY'`, `'YYYY-\"Q\"Q'`, `'Day'`"] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "order_date"], rows: [[1, "1997-01-10"], [2, "1997-01-25"], [3, "1997-02-03"], [4, "1998-01-07"]], caption: "orders" },
          ],
          op: "GROUP BY EXTRACT(MONTH ...)  vs  GROUP BY DATE_TRUNC('month', ...)",
          opLang: "sql",
          output: { type: "table", columns: ["grouped_by", "bucket", "orders"], rows: [["EXTRACT(MONTH)", "1", "3"], ["EXTRACT(MONTH)", "2", "1"], ["DATE_TRUNC(month)", "1997-01-01", "2"], ["DATE_TRUNC(month)", "1997-02-01", "1"], ["DATE_TRUNC(month)", "1998-01-01", "1"]], highlightRows: [0], tone: "result" },
          caption: "Real result of the example below (PGlite): month 1 merges January 1997 and January 1998; `DATE_TRUNC` keeps them apart.",
        },
        {
          type: "example",
          example: {
            title: "EXTRACT(MONTH) merges years; DATE_TRUNC does not",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (1, '1997-01-10'), (2, '1997-01-25'), (3, '1997-02-03'), (4, '1998-01-07');",
            code: "SELECT 'EXTRACT(MONTH)' AS grouped_by, EXTRACT(MONTH FROM order_date)::text AS bucket, COUNT(*) AS orders\nFROM orders GROUP BY EXTRACT(MONTH FROM order_date)\nUNION ALL\nSELECT 'DATE_TRUNC(month)', DATE_TRUNC('month', order_date)::date::text, COUNT(*)\nFROM orders GROUP BY DATE_TRUNC('month', order_date)\nORDER BY grouped_by DESC, bucket;",
            run: "pglite",
            output: { kind: "table", columns: ["grouped_by", "bucket", "orders"], rows: [["EXTRACT(MONTH)", "1", "3"], ["EXTRACT(MONTH)", "2", "1"], ["DATE_TRUNC(month)", "1997-01-01", "2"], ["DATE_TRUNC(month)", "1997-02-01", "1"], ["DATE_TRUNC(month)", "1998-01-01", "1"]] },
            walkthrough: [
              { lines: [1, 2], md: "Month number alone: 3 orders in \"January\" across two years." },
              { lines: [4, 5], md: "Truncated month keeps the year in the key: three separate buckets." },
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
          left: { title: "Merges years", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "GROUP BY EXTRACT(MONTH FROM order_date)" }] },
          right: { title: "Year-aware", tone: "result", blocks: [{ type: "code", lang: "sql", code: "GROUP BY DATE_TRUNC('month', order_date)" }] },
          verdict: "Group by `DATE_TRUNC('month', ...)` or by both year and month.",
        },
        {
          type: "compare",
          left: { title: "Alphabetical", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ORDER BY TO_CHAR(order_date, 'Mon')" }] },
          right: { title: "Chronological", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ORDER BY order_date  -- or the DATE_TRUNC bucket" }] },
          verdict: "`'Apr'` sorts before `'Jan'`: sort by the underlying date.",
        },
        {
          type: "example",
          example: {
            title: "Sorting labels vs sorting dates",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (1, '1997-01-10'), (2, '1997-04-02'), (3, '1997-08-19'), (4, '1997-12-01');",
            code: "SELECT TO_CHAR(order_date, 'Mon') AS label,\n       ROW_NUMBER() OVER (ORDER BY TO_CHAR(order_date, 'Mon')) AS sorted_by_label,\n       ROW_NUMBER() OVER (ORDER BY order_date)                 AS sorted_by_date\nFROM orders\nORDER BY order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["label", "sorted_by_label", "sorted_by_date"], rows: [["Jan", "4", "1"], ["Apr", "1", "2"], ["Aug", "2", "3"], ["Dec", "3", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "As text, Jan comes last (Apr, Aug, Dec, Jan)." },
              { lines: [3, 3], md: "By the date, Jan is first." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Drops most of Dec 31 for timestamps", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "BETWEEN '1997-01-01' AND '1997-12-31'" }] },
          right: { title: "Half-open range", tone: "result", blocks: [{ type: "code", lang: "sql", code: ">= '1997-01-01' AND < '1998-01-01'" }] },
          verdict: "`BETWEEN` is fine for `DATE`; for timestamps the upper bound means midnight at the start of Dec 31.",
        },
        {
          type: "example",
          example: {
            title: "BETWEEN on a timestamp misses the evening of Dec 31",
            lang: "sql",
            setup: "CREATE TABLE events (id int, happened_at timestamp);\nINSERT INTO events VALUES (1, '1997-06-01 09:00'), (2, '1997-12-31 00:00'), (3, '1997-12-31 18:30'), (4, '1998-01-01 00:00');",
            code: "SELECT COUNT(*) FILTER (WHERE happened_at BETWEEN '1997-01-01' AND '1997-12-31') AS between_count,\n       COUNT(*) FILTER (WHERE happened_at >= '1997-01-01' AND happened_at < '1998-01-01') AS half_open_count\nFROM events;",
            run: "pglite",
            output: { kind: "table", columns: ["between_count", "half_open_count"], rows: [["2", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "`'1997-12-31'` means 00:00 that day, so the 18:30 event is out." },
              { lines: [2, 2], md: "The half-open range keeps all three 1997 events and excludes 1998-01-01." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "NULL dates vanish from AVG",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date, shipped_date date);\nINSERT INTO orders VALUES (1, '1997-03-01', '1997-03-04'), (2, '1997-03-02', '1997-03-12'), (3, '1997-03-05', NULL);",
            code: "SELECT COUNT(*)                              AS orders,\n       COUNT(shipped_date - order_date)      AS with_days,\n       AVG(shipped_date - order_date)::numeric(5,2) AS avg_days_to_ship\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["orders", "with_days", "avg_days_to_ship"], rows: [["3", "2", "6.50"]] },
            walkthrough: [
              { lines: [2, 2], md: "Order 3 is unshipped: its difference is NULL." },
              { lines: [3, 3], md: "`AVG` silently averages only (3 + 10) / 2. Decide whether to filter or count unshipped orders separately." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`CURRENT_DATE` on historical data**: every Northwind order is decades old, so \"last 30 days\" returns nothing. Anchor to a fixed date or `MAX(order_date)`.",
            "**`DATE + INTERVAL`** produces a timestamp: cast back with `::date` if you need a date.",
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
          title: "Need → use",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Group by month / quarter / year", cells: ["`DATE_TRUNC`"] },
            { label: "Filter or label a single part (weekday, quarter number)", cells: ["`EXTRACT`"] },
            { label: "Whole days between two dates", cells: ["`date_b - date_a`"] },
            { label: "Years and months between dates", cells: ["`AGE`"] },
            { label: "Add or subtract months", cells: ["`+ / - INTERVAL '1 month'`"] },
            { label: "Human-readable label", cells: ["`TO_CHAR`"] },
          ],
          note: "Across periods, combine these with window functions: see [year-over-year growth](/concepts/year-over-year-growth) and [running total](/concepts/running-total).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you group orders by month in PostgreSQL?",
        "How do you calculate the number of days between two dates?",
        "What is the difference between AGE and date subtraction?",
        "How do you find records from the last six months?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Group orders by month?", md: "`GROUP BY DATE_TRUNC('month', order_date)`: keeps the year in the key, sorts chronologically, cast `::date` for output." },
            { title: "Days between two dates?", md: "Subtract: `shipped_date - order_date` is an integer when both are `DATE`. For timestamps the result is an interval: use `EXTRACT(EPOCH FROM ...)/86400` or cast to `DATE` first." },
            { title: "AGE vs subtraction?", md: "Subtraction gives a day count. `AGE` gives a calendar interval like \"43 years 4 mons 24 days\" that respects month lengths: ideal for ages and tenure." },
            { title: "Records from the last six months?", md: "`WHERE order_date >= anchor_date - INTERVAL '6 months'`; anchor = `CURRENT_DATE` in live systems, a fixed date for historical data." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Bucket with `DATE_TRUNC` (cast `::date`); never group by `EXTRACT(MONTH)` alone.",
    "`EXTRACT` returns numbers: `DOW` 0 = Sunday, `ISODOW` 7 = Sunday.",
    "DATE − DATE = integer days; `AGE(later, earlier)` = calendar interval for ages and tenure.",
    "`+ INTERVAL` handles months and years but returns a timestamp; `+ 30` keeps a DATE.",
    "`TO_CHAR` is for display: sort by the date, not the label.",
    "Use half-open ranges for timestamps and a fixed anchor date for historical data.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
