import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/13-date-time.md (/learn/date-time). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:date-time",
  sourceHash: "deb73a1a0080",
  title: "Dates and times: slice, bucket, subtract",
  summary: "Northwind's dates are DATE columns; EXTRACT pulls out parts, DATE_TRUNC buckets them, subtraction gives days, INTERVAL shifts them, AGE gives years/months/days and TO_CHAR formats them.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/13-date-time.md in full; all 8 printed fences (Syntax, 3 examples, 4 exercise solutions) verbatim; covers Syntax, Examples, Common mistakes, Exercises; the DATE_TRUNC timestamptz source issue is annotated and verified with pg_typeof. PGlite gate re-ran 4 examples: match. Re-run on site Northwind: 12 (year, month) groups of 8 or 9; 8 late orders, 1 to 9 days (10252, 10263, 10340 rows match); AGE rows for Davolio, Leverling, Peacock match; exercise captions (1996 34 / 1997 33 / 1998 33; 85 shipped, 0 to 37 days; 12 months, first 1996-01-01 with 9; 6 hires, Peacock to Dodsworth) match; DATE + 7 stays date, DATE + INTERVAL gives timestamp. Observation, not a defect: the bucket-by-month transform uses classic Northwind ids and dates (10248 = 1996-07-04) in its own setup table; the site's 10248 is 1996-01-01.", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 7 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "DATE columns", md: "Northwind stores `order_date`, `required_date`, `shipped_date`, `birth_date` and `hire_date` as **`DATE`**. PostgreSQL gives you a rich toolkit for **slicing** and **computing** with them." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four things you do with a date",
            desc: "From one DATE value: EXTRACT returns a number for one part, DATE_TRUNC rounds down to the start of a period for grouping, subtraction and INTERVAL do arithmetic, and TO_CHAR formats it as text. Values shown are for 1997-07-14.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "DATE '1997-07-14'", shape: "db" },
              { id: "ex", label: "EXTRACT", sub: "YEAR → 1997, QUARTER → 3", tone: "definition" },
              { id: "tr", label: "DATE_TRUNC", sub: "'month' → 1997-07-01", tone: "definition" },
              { id: "ar", label: "arithmetic", sub: "d − d → days; + INTERVAL", tone: "definition" },
              { id: "fmt", label: "TO_CHAR", sub: "'YYYY-MM' → 1997-07", tone: "definition" },
            ],
            edges: [
              { id: "e1", from: "d", to: "ex", label: "a part" },
              { id: "e2", from: "d", to: "tr", label: "a bucket" },
              { id: "e3", from: "d", to: "ar", label: "a distance" },
              { id: "e4", from: "d", to: "fmt", label: "a label" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "EXTRACT(YEAR FROM d)           -- also MONTH, DAY, DOW, QUARTER\nDATE_TRUNC('month', d)         -- first instant of the month (timestamp)\nd2 - d1                        -- DATE minus DATE = integer days\nd + INTERVAL '7 days'          -- date arithmetic\nAGE(d2, d1)                    -- interval in years/months/days\nTO_CHAR(d, 'YYYY-MM')          -- format as text\nCURRENT_DATE, NOW()",
          annotations: [
            { line: 2, note: "On a `DATE` input PostgreSQL returns `timestamp with time zone` (verified below); add `::date` for a plain date." },
            { line: 4, note: "`DATE + INTERVAL` gives a `timestamp`; `DATE + 7` (an integer) keeps a `date`." },
            { line: 7, note: "Today and now: they change every run, so the examples here use fixed dates." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The toolkit on one fixed date",
            lang: "sql",
            code: "SELECT EXTRACT(YEAR FROM DATE '1997-07-14') AS yr,\n       EXTRACT(QUARTER FROM DATE '1997-07-14') AS qtr,\n       EXTRACT(DOW FROM DATE '1997-07-14') AS dow,\n       DATE_TRUNC('month', DATE '1997-07-14')::date AS month_start,\n       pg_typeof(DATE_TRUNC('month', DATE '1997-07-14'))::text AS trunc_type,\n       DATE '1997-07-14' - DATE '1997-07-04' AS days_between,\n       DATE '1997-07-04' + INTERVAL '7 days' AS plus_7_days,\n       AGE(DATE '1997-07-14', DATE '1963-08-30') AS age,\n       TO_CHAR(DATE '1997-07-14', 'YYYY-MM') AS yyyy_mm;",
            run: "pglite",
            output: { kind: "table", columns: ["yr", "qtr", "dow", "month_start", "trunc_type", "days_between", "plus_7_days", "age", "yyyy_mm"], rows: [["1997", "3", "1", "1997-07-01", "timestamp with time zone", "10", "1997-07-11 00:00:00", "33 years 10 mons 15 days", "1997-07"]] },
            walkthrough: [
              { lines: [3, 3], md: "14 July 1997 was a Monday: `DOW` 1." },
              { lines: [4, 5], md: "`DATE_TRUNC` on a date returns a time-zone-aware timestamp; the `::date` cast gives the clean `1997-07-01`." },
              { lines: [6, 7], md: "Date − date = an integer (10 days); date + interval = a timestamp." },
              { lines: [8, 8], md: "`AGE` answers in calendar units, not days." },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Orders per year and month:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT EXTRACT(YEAR FROM order_date) AS yr,\n       EXTRACT(MONTH FROM order_date) AS mon,\n       COUNT(*) AS orders\nFROM orders\nGROUP BY yr, mon\nORDER BY yr, mon;",
          annotations: [{ line: 5, note: "PostgreSQL lets `GROUP BY` use the output aliases. Re-run: 12 (year, month) groups, 8 or 9 orders each; only 4 months per year have orders in this site's 100-order sample." }],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "order_date"], rows: [["10248", "1996-07-04"], ["10249", "1996-07-05"], ["10250", "1996-07-08"], ["10270", "1996-08-01"], ["10271", "1996-08-01"]], caption: "5 sample orders" }],
          op: "GROUP BY DATE_TRUNC('month', order_date)::date",
          opLang: "sql",
          output: { type: "table", columns: ["month", "order_count"], rows: [["1996-07-01", "3"], ["1996-08-01", "2"]], tone: "result" },
          caption: "Real output of the executed example below: every date is rounded down to its month's first day, then counted. Same idea as year + month, but one sortable column.",
        },
        {
          type: "example",
          example: {
            title: "Bucket orders by month",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (10248, '1996-07-04'), (10249, '1996-07-05'), (10250, '1996-07-08'), (10270, '1996-08-01'), (10271, '1996-08-01');",
            code: "SELECT DATE_TRUNC('month', order_date)::date AS month, COUNT(*) AS order_count\nFROM orders\nGROUP BY 1\nORDER BY 1;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "order_count"], rows: [["1996-07-01", "3"], ["1996-08-01", "2"]] },
            walkthrough: [{ lines: [1, 1], md: "Three July dates collapse to `1996-07-01`, two August dates to `1996-08-01`." }],
          },
        },
        { type: "prose", md: "**Days late for late shipments:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT order_id, required_date, shipped_date,\n       shipped_date - required_date AS days_late\nFROM orders\nWHERE shipped_date > required_date;",
          annotations: [
            { line: 2, note: "`DATE - DATE` = whole days, an integer." },
            { line: 4, note: "Unshipped orders (NULL `shipped_date`) fail this test and are left out." },
          ],
        },
        { type: "table", columns: ["order_id", "required_date", "shipped_date", "days_late"], rows: [["10252", "1997-06-02", "1997-06-04", "2"], ["10263", "1996-05-14", "1996-05-18", "4"], ["10340", "1998-10-07", "1998-10-16", "9"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: 8 late orders, 1 to 9 days late; 3 shown (by order_id, first two and the latest)." },
        { type: "prose", md: "**Employee age at hire:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT last_name, AGE(hire_date, birth_date) AS age_at_hire\nFROM employees;",
          annotations: [{ line: 1, note: "`AGE(later, earlier)`: an interval in years, months and days. Re-run: Davolio `43 years 4 mons 24 days`, Leverling `28 years 7 mons 2 days`, Peacock `55 years 7 mons 14 days`." }],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "A timestamp", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "DATE_TRUNC('month', order_date)" }] },
          right: { title: "A date", tone: "result", blocks: [{ type: "code", lang: "sql", code: "DATE_TRUNC('month', order_date)::date" }] },
          verdict: "`DATE_TRUNC` returns a timestamp (with time zone, for a `DATE` input); cast with `::date` if you want a date.",
        },
        {
          type: "example",
          example: {
            title: "BETWEEN vs a half-open range on a timestamp column",
            lang: "sql",
            setup: "CREATE TABLE events (id int, created_at timestamp);\nINSERT INTO events VALUES (1, '1997-01-01 09:00'), (2, '1997-12-31 00:00'), (3, '1997-12-31 15:30'), (4, '1998-01-01 00:00');",
            code: "SELECT COUNT(*) FILTER (WHERE created_at BETWEEN '1997-01-01' AND '1997-12-31') AS with_between,\n       COUNT(*) FILTER (WHERE created_at >= '1997-01-01' AND created_at < '1998-01-01') AS half_open\nFROM events;",
            run: "pglite",
            output: { kind: "table", columns: ["with_between", "half_open"], rows: [["2", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "`'1997-12-31'` means midnight, so the 15:30 event on Dec 31 is missed." },
              { lines: [2, 2], md: "`>= start AND < next_start` catches every time on Dec 31 and excludes 1998." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Sunday is 0 for DOW, 7 for ISODOW",
            lang: "sql",
            code: "SELECT TO_CHAR(DATE '1997-07-13', 'Dy') AS day,\n       EXTRACT(DOW FROM DATE '1997-07-13') AS dow,\n       EXTRACT(ISODOW FROM DATE '1997-07-13') AS isodow;",
            run: "pglite",
            output: { kind: "table", columns: ["day", "dow", "isodow"], rows: [["Sun", "0", "7"]] },
            walkthrough: [{ lines: [2, 3], md: "`DOW` runs Sunday 0 to Saturday 6; `ISODOW` runs Monday 1 to Sunday 7." }],
          },
        },
        {
          type: "compare",
          left: { title: "Hides the column", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE EXTRACT(YEAR FROM order_date) = 1997" }] },
          right: { title: "Index-friendly range", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01'" }] },
          verdict: "Applying a function to the column in `WHERE` prevents a plain index on it from being used. Compare the bare column with a range instead (see [Indexes and EXPLAIN](/learn/indexes-explain)).",
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. Try them at [/learn/date-time](/learn/date-time) first." },
        { type: "steps", items: [{ title: "1. Orders per year." }] },
        { type: "code", lang: "sql", code: "SELECT EXTRACT(YEAR FROM order_date) AS yr, COUNT(*) AS order_count FROM orders GROUP BY yr ORDER BY yr;", caption: "Solution (from the lesson). Re-run: 1996 34, 1997 33, 1998 33." },
        { type: "steps", items: [{ title: "2. days_to_ship for every shipped order." }] },
        { type: "code", lang: "sql", code: "SELECT order_id, shipped_date - order_date AS days_to_ship FROM orders WHERE shipped_date IS NOT NULL;", caption: "Solution (from the lesson). Re-run: 85 shipped orders, 0 to 37 days." },
        { type: "steps", items: [{ title: "3. Orders per month with DATE_TRUNC, month as a date." }] },
        { type: "code", lang: "sql", code: "SELECT DATE_TRUNC('month', order_date)::date AS month, COUNT(*) AS order_count FROM orders GROUP BY 1 ORDER BY 1;", caption: "Solution (from the lesson). Re-run: 12 months, first 1996-01-01 with 9 orders." },
        { type: "steps", items: [{ title: "4. Employees hired in 1993 or later." }] },
        { type: "code", lang: "sql", code: "SELECT first_name, last_name, hire_date FROM employees WHERE hire_date >= DATE '1993-01-01';", caption: "Solution (from the lesson). Re-run: 6 employees, Peacock (1993-05-03) to Dodsworth (1994-11-15)." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Orders per year and month](/questions/q159-orders-per-year-and-month), [Revenue by quarter](/questions/q160-revenue-by-quarter), [Late shipments with days late](/questions/q161-late-shipments-with-days-late), [Average days to ship per shipper](/questions/q162-average-days-to-ship-per-shipper), [Orders by day of week](/questions/q165-orders-by-day-of-week).",
            "**Concept guides:** [Date functions in PostgreSQL](/concepts/date-functions-postgresql), [Year-over-year growth](/concepts/year-over-year-growth).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`EXTRACT(part FROM d)` → a number; `DATE_TRUNC('month', d)` → the period's start (a timestamp: cast `::date`).",
    "`DATE - DATE` = integer days; `d + INTERVAL '7 days'` shifts; `AGE(d2, d1)` = years/months/days.",
    "`TO_CHAR(d, 'YYYY-MM')` formats a date as text.",
    "Use `>= start AND < next_start` rather than `BETWEEN` on timestamps.",
    "`DOW`: Sunday 0; `ISODOW`: Sunday 7.",
    "Keep the bare column in `WHERE` so an index can be used.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
