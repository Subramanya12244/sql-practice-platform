import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data for the examples: a small slice of Northwind with its real column names (frontend/public/data/northwind.sql). */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL);
CREATE TABLE employees (employee_id integer PRIMARY KEY, first_name text, last_name text, birth_date date, hire_date date);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers,
  order_date date, required_date date, shipped_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer,
  unit_price numeric(10,2), quantity integer, discount real, PRIMARY KEY (order_id, product_id));
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('ANATR', 'Ana Trujillo Emparedados'),
  ('BONAP', 'Bon app'''), ('FISSA', 'FISSA Fabrica Inter. Salchichas');
INSERT INTO employees VALUES (1, 'Nancy', 'Davolio', '1948-12-08', '1992-05-01'),
  (2, 'Andrew', 'Fuller', '1952-02-19', '1992-08-14'), (3, 'Janet', 'Leverling', '1963-08-30', '1992-04-01');
INSERT INTO orders VALUES
  (10248, 'BONAP', '1996-07-04', '1996-08-01', '1996-07-16'),
  (10249, 'ANATR', '1996-07-05', '1996-08-16', '1996-07-10'),
  (10264, 'ANATR', '1996-07-24', '1996-08-21', '1996-08-23'),
  (10308, 'ANATR', '1996-09-18', '1996-10-16', '1996-09-24'),
  (10450, 'BONAP', '1997-03-17', '1997-04-14', '1997-04-15'),
  (10462, 'ALFKI', '1997-03-29', '1997-04-26', '1997-04-02'),
  (10883, 'BONAP', '1998-02-12', '1998-03-12', '1998-02-20'),
  (10907, 'BONAP', '1998-03-02', '1998-03-30', NULL);
INSERT INTO order_details VALUES (10248, 11, 14, 12, 0), (10248, 42, 9.8, 10, 0),
  (10249, 14, 18.6, 9, 0), (10264, 2, 15.2, 35, 0), (10308, 69, 28.8, 1, 0),
  (10450, 10, 24.8, 20, 0.2), (10462, 13, 4.8, 1, 0), (10883, 24, 4.5, 8, 0), (10907, 75, 7.75, 14, 0);`;

/** Handwritten counterpart of content/notes/advanced-sql/date-time-functions.md (/notes/date-time-functions). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:date-time-functions",
  sourceHash: "56cc7fea0888",
  title: "Date and time functions: extract, truncate, subtract, format",
  summary: "The PostgreSQL date/time toolkit for reporting: EXTRACT for numbers, DATE_TRUNC for sortable period starts, date arithmetic with integers and intervals, AGE, TO_CHAR for display text, half-open ranges for index-friendly filters, and generate_series to fill empty months.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter correction verified in PGlite 0.5.10 (PG 18.6): `pg_typeof(date_trunc('month', date '1997-03-17'))` is `timestamp with time zone`, for a timestamp argument `timestamp without time zone`; the margin labels the printed claim and advises `::date`. Also re-run: `to_char(date '1997-03-17','YYYY-MM Dy')` = `1997-03 Mon` (annotation example), `date '1998-03-02' - interval '6 months'` = 1997-09-02 (walkthrough cut-off). Checks: side-by-side read of content/notes/advanced-sql/date-time-functions.md; all 9 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; sample employees use real Northwind birth/hire dates; gate handwrittenNotes -t note:date-time-functions passed (all PGlite outputs re-run); walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: result-type flow matches the pg_typeof run; BETWEEN timeline edge labels mark where each filter ends and match the 2 vs 3 row run; gap-fill flow follows the LEFT JOIN. Static: 0 broken/long/crowded. PDF (re-run): 21 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: four moves on time",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Date/time functions", md: "Functions and operators on `date`, `timestamp`, `timestamptz`, `time` and `interval`. In PostgreSQL the core ones are `EXTRACT`, `DATE_TRUNC`, `AGE`, `TO_CHAR`, `CURRENT_DATE`, `NOW()` and `+`/`-` with `interval`." },
        {
          type: "mindmap",
          center: "time toolkit",
          branches: [
            { label: "extract a part", tone: "definition", children: ["EXTRACT(MONTH FROM d)"] },
            { label: "truncate to a period", tone: "definition", children: ["DATE_TRUNC('month', d)"] },
            { label: "do arithmetic", tone: "definition", children: ["date - date", "d + INTERVAL '30 days'", "AGE(a, b)"] },
            { label: "format for display", tone: "definition", children: ["TO_CHAR(d, 'Mon YYYY')"] },
          ],
          caption: "Revenue per month, days to ship, customers inactive for six months: most reporting questions are about time.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "Grouping by **month or quarter** is the backbone of trend reports.",
            "Date arithmetic answers **how late, how long, how old**.",
            "Interviewers check that `date - date` gives an **integer** in PostgreSQL, and that `DATE_TRUNC` keeps a **sortable date** while `TO_CHAR` gives **text**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: what each operation returns",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One date in, five result types out",
            desc: "Starting from a date value: EXTRACT returns numeric. DATE_TRUNC on a date returns timestamp with time zone. Subtracting two dates returns an integer number of days. Adding an integer returns a date. Adding an interval returns a timestamp without time zone. Subtracting two timestamps returns an interval.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "d", label: "a date value", shape: "pill", tone: "definition" },
              { id: "num", label: "numeric", sub: "EXTRACT(...)" },
              { id: "tz", label: "timestamptz", sub: "DATE_TRUNC('month', d)", tone: "highlight" },
              { id: "int", label: "integer days", sub: "d - other_date", tone: "result" },
              { id: "dd", label: "date", sub: "d + 7" },
              { id: "ts", label: "timestamp", sub: "d + INTERVAL '1 month'", tone: "warning" },
            ],
            edges: [
              { from: "d", to: "num" },
              { from: "d", to: "tz" },
              { from: "d", to: "int" },
              { from: "d", to: "dd" },
              { from: "d", to: "ts" },
            ],
            caption: "Types from `pg_typeof` in the PGlite run below.",
          },
        },
        {
          type: "example",
          example: {
            title: "Ask PostgreSQL for the result types",
            lang: "sql",
            code: `SELECT pg_typeof(DATE_TRUNC('month', DATE '1997-03-17')) AS trunc_of_date,
       pg_typeof(DATE '1997-03-17' - DATE '1997-03-01') AS date_minus_date,
       pg_typeof(TIMESTAMP '1997-03-17 10:00' - TIMESTAMP '1997-03-01 08:00') AS ts_minus_ts,
       pg_typeof(DATE '1997-03-17' + 7) AS date_plus_int,
       pg_typeof(DATE '1997-03-17' + INTERVAL '1 month') AS date_plus_interval,
       pg_typeof(EXTRACT(MONTH FROM DATE '1997-03-17')) AS extract_type`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["trunc_of_date", "date_minus_date", "ts_minus_ts", "date_plus_int", "date_plus_interval", "extract_type"],
              rows: [["timestamp with time zone", "integer", "interval", "date", "timestamp without time zone", "numeric"]],
            },
            walkthrough: [
              { lines: [1, 1], md: "There is no `DATE_TRUNC` for `date`: the date is cast to `timestamptz`, so that is what comes back." },
              { lines: [2, 3], md: "`date - date` is an integer; `timestamp - timestamp` is an interval." },
              { lines: [4, 5], md: "`+ 7` keeps a date; `+ INTERVAL` turns it into a timestamp." },
              { lines: [6, 6], md: "`EXTRACT` returns `numeric` (PostgreSQL 14+)." },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "`EXTRACT(field FROM value)` returns a number: `YEAR`, `MONTH`, `QUARTER`, `DOW` (**0 = Sunday**), `ISODOW` (**1 = Monday**), `EPOCH`.",
            "`DATE_TRUNC('month', value)` rounds **down to the start of the period**.",
            "`AGE(a, b)` returns a **symbolic interval** like `3 years 2 mons`.",
          ],
        },
        { type: "margin", tone: "warning", md: "The source says `DATE_TRUNC` returns a `timestamp`. That holds for a `timestamp` argument; for a `date` it returns `timestamptz` (verified above), shown in the session time zone. Cast with `::date` when you want a plain month start." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: six patterns",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `EXTRACT(YEAR FROM date_col)
DATE_TRUNC('month', date_col)          -- 'day' | 'week' | 'month' | 'quarter' | 'year'
date_col + INTERVAL '30 days'
end_date - start_date                  -- integer days for DATE
AGE(later_ts, earlier_ts)
TO_CHAR(date_col, 'YYYY-MM Dy')`,
          caption: "As printed: expression fragments, not a full query.",
          annotations: [
            { line: 1, note: "A number." },
            { line: 2, note: "Start of the period: still a date/time value.", tone: "definition" },
            { line: 3, note: "Shift by an interval." },
            { line: 4, note: "Days between two `date`s." },
            { line: 5, note: "Later first, earlier second." },
            { line: 6, note: "Text for display, e.g. `1997-03 Mon`.", tone: "warning" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The arithmetic, with values",
            lang: "sql",
            code: `SELECT DATE '1997-03-17' - DATE '1997-03-01' AS date_minus_date,
       TIMESTAMP '1997-03-17 10:00' - TIMESTAMP '1997-03-01 08:00' AS ts_minus_ts,
       DATE '1997-01-31' + INTERVAL '1 month' AS date_plus_interval,
       AGE(DATE '2000-01-01', DATE '1996-10-15') AS age`,
            run: "pglite",
            output: { kind: "table", columns: ["date_minus_date", "ts_minus_ts", "date_plus_interval", "age"], rows: [["16", "16 days 02:00:00", "1997-02-28 00:00:00", "3 years 2 mons 17 days"]] },
            walkthrough: [
              { lines: [1, 1], md: "A plain count of days." },
              { lines: [2, 2], md: "An interval, with the hours kept." },
              { lines: [3, 3], md: "31 January + 1 month clamps to the **last day of February**, and the result is a timestamp." },
              { lines: [4, 4], md: "`AGE` counts whole years, months, then days." },
            ],
          },
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: per month, days to ship",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Orders per year and month",
            lang: "sql",
            setup: NW,
            code: `SELECT EXTRACT(YEAR FROM order_date)::int  AS yr,
       EXTRACT(MONTH FROM order_date)::int AS mon,
       COUNT(*) AS orders
FROM orders
GROUP BY 1, 2
ORDER BY 1, 2;`,
            run: "pglite",
            output: { kind: "table", columns: ["yr", "mon", "orders"], rows: [["1996", "7", "3"], ["1996", "9", "1"], ["1997", "3", "2"], ["1998", "2", "1"], ["1998", "3", "1"]] },
            walkthrough: [
              { lines: [1, 2], md: "Two numbers; `::int` drops the `numeric` decimals for display." },
              { lines: [5, 5], md: "Group by **both**: year and month together." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Days taken to ship each order",
            lang: "sql",
            setup: NW,
            code: `SELECT order_id, order_date, shipped_date,
       shipped_date - order_date AS days_to_ship
FROM orders
WHERE shipped_date IS NOT NULL
ORDER BY days_to_ship DESC
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "order_date", "shipped_date", "days_to_ship"],
              rows: [["10264", "1996-07-24", "1996-08-23", "30"], ["10450", "1997-03-17", "1997-04-15", "29"], ["10248", "1996-07-04", "1996-07-16", "12"], ["10883", "1998-02-12", "1998-02-20", "8"], ["10308", "1996-09-18", "1996-09-24", "6"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`date - date`: integer days, no function needed." },
              { lines: [4, 4], md: "Unshipped orders would give NULL; leave them out." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: monthly revenue, late shipments",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Monthly revenue with DATE_TRUNC",
            lang: "sql",
            setup: NW,
            code: `SELECT DATE_TRUNC('month', o.order_date)::date AS month,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
GROUP BY 1
ORDER BY 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue"], rows: [["1996-07-01", "965.40"], ["1996-09-01", "28.80"], ["1997-03-01", "401.60"], ["1998-02-01", "36.00"], ["1998-03-01", "108.50"]] },
            walkthrough: [
              { lines: [1, 1], md: "One value carries year **and** month, and `::date` gives a clean month start that sorts correctly." },
              { lines: [2, 2], md: "Line revenue after discount, summed per month." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Late shipments and how late they were",
            lang: "sql",
            setup: NW,
            code: `SELECT order_id, required_date, shipped_date,
       shipped_date - required_date AS days_late
FROM orders
WHERE shipped_date > required_date
ORDER BY days_late DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "required_date", "shipped_date", "days_late"], rows: [["10264", "1996-08-21", "1996-08-23", "2"], ["10450", "1997-04-14", "1997-04-15", "1"]] },
            walkthrough: [
              { lines: [4, 4], md: "Dates compare directly. A NULL `shipped_date` makes the test unknown, so unshipped orders drop out." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: AGE, inactivity, weekdays",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Age at hire and tenure on a fixed date",
            lang: "sql",
            setup: NW,
            code: `SELECT first_name || ' ' || last_name AS employee,
       AGE(hire_date, birth_date)                         AS age_at_hire,
       EXTRACT(YEAR FROM AGE(DATE '2000-01-01', hire_date))::int AS tenure_years
FROM employees
ORDER BY hire_date;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["employee", "age_at_hire", "tenure_years"],
              rows: [["Janet Leverling", "28 years 7 mons 2 days", "7"], ["Nancy Davolio", "43 years 4 mons 24 days", "7"], ["Andrew Fuller", "40 years 5 mons 24 days", "7"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`AGE(later, earlier)`: a symbolic interval." },
              { lines: [3, 3], md: "A **fixed reference date** instead of today, so results are stable; `EXTRACT(YEAR ...)` takes whole years." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Customers inactive for 6+ months",
            lang: "sql",
            setup: NW,
            code: `WITH ref AS (SELECT MAX(order_date) AS today FROM orders),
last_order AS (
  SELECT c.customer_id, MAX(o.order_date) AS last_date
  FROM customers c
  LEFT JOIN orders o ON o.customer_id = c.customer_id
  GROUP BY c.customer_id
)
SELECT l.customer_id, l.last_date
FROM last_order l CROSS JOIN ref
WHERE l.last_date IS NULL OR l.last_date < ref.today - INTERVAL '6 months'
ORDER BY l.last_date NULLS FIRST;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "last_date"], rows: [["FISSA", null], ["ANATR", "1996-09-18"], ["ALFKI", "1997-03-29"]] },
            walkthrough: [
              { lines: [1, 1], md: "The data's own \"today\": the latest order (1998-03-02 here), not `CURRENT_DATE`." },
              { lines: [2, 7], md: "Last order per customer; `LEFT JOIN` keeps customers who never ordered (NULL)." },
              { lines: [10, 10], md: "Never ordered, or last order before 1997-09-02. BONAP ordered in 1998, so it is active." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Orders by ISO weekday",
            lang: "sql",
            setup: NW,
            code: `SELECT EXTRACT(ISODOW FROM order_date)::int AS dow,
       TRIM(TO_CHAR(order_date, 'Day'))      AS day_name,
       COUNT(*) AS orders
FROM orders
GROUP BY 1, 2
ORDER BY 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["dow", "day_name", "orders"], rows: [["1", "Monday", "2"], ["3", "Wednesday", "2"], ["4", "Thursday", "2"], ["5", "Friday", "1"], ["6", "Saturday", "1"]] },
            walkthrough: [
              { lines: [1, 1], md: "`ISODOW`: Monday = 1 … Sunday = 7, so the sort follows the week." },
              { lines: [2, 2], md: "`'Day'` pads names to 9 characters; `TRIM` removes the padding." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "7",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "Monthly/quarterly **KPI dashboards** (`DATE_TRUNC` + `GROUP BY`).",
            "**SLA checks**: shipped within N days of order.",
            "**Cohorts**: first order month per customer, then activity per later month.",
            "**Churn**: last activity older than an interval.",
          ],
        },
        {
          type: "comparison",
          title: "Days between two dates, by engine",
          rowHeader: "Engine",
          columns: [{ title: "How" }],
          rows: [
            { label: "PostgreSQL", cells: ["`date - date` is an `integer`"] },
            { label: "SQL Server, MySQL", cells: ["`DATEDIFF`"] },
            { label: "Oracle", cells: ["subtraction returns fractional days"] },
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "`DATE_TRUNC` is PostgreSQL (also in some warehouses). SQL Server 2022 has `DATETRUNC`; MySQL has neither and uses `DATE_FORMAT` tricks.",
            "`timestamptz` stores an **absolute instant** and displays it in the session `TimeZone`. Prefer it for event times.",
            "`generate_series(start, stop, interval '1 month')` builds a calendar to fill gaps in time series.",
            "`CURRENT_DATE` and `NOW()` are **fixed for the whole transaction**.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: three ways to say \"March\"",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `order_date            DATE_TRUNC('month')   EXTRACT(MONTH)   TO_CHAR(..,'Mon YYYY')
1997-03-17      ->    1997-03-01 00:00      3                'Mar 1997'
1997-03-29      ->    1997-03-01 00:00      3                'Mar 1997'
1998-03-02      ->    1998-03-01 00:00      3                'Mar 1998'
                      (distinct per year)   (merges years!)  (text: sorts wrong)`,
          caption: "As printed.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_date"], rows: [["1997-03-17"], ["1997-03-29"], ["1998-03-02"]] }],
          op: "DATE_TRUNC / EXTRACT / TO_CHAR",
          opLang: "text",
          output: {
            type: "table",
            columns: ["trunc_month", "month", "label"],
            rows: [["1997-03-01", "3", "Mar 1997"], ["1997-03-01", "3", "Mar 1997"], ["1998-03-01", "3", "Mar 1998"]],
            highlightCols: [1],
          },
          caption: "Same three dates, from the run below. Only `trunc_month` keeps the two Marches apart **and** sorts as a date; `month` merges them; `label` is text.",
        },
        {
          type: "example",
          example: {
            title: "Reproduce the visual",
            lang: "sql",
            setup: `CREATE TABLE orders (order_date date);
INSERT INTO orders VALUES ('1997-03-17'), ('1997-03-29'), ('1998-03-02');`,
            code: `SELECT order_date,
       DATE_TRUNC('month', order_date)::date AS trunc_month,
       EXTRACT(MONTH FROM order_date) AS month,
       TO_CHAR(order_date, 'Mon YYYY') AS label
FROM orders
ORDER BY order_date;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_date", "trunc_month", "month", "label"],
              rows: [["1997-03-17", "1997-03-01", "3", "Mar 1997"], ["1997-03-29", "1997-03-01", "3", "Mar 1997"], ["1998-03-02", "1998-03-01", "3", "Mar 1998"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`::date` drops the time-zone-dependent time part that the printed `00:00` stands for." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Grouping by `EXTRACT(MONTH ...)` alone and **merging March of different years**.",
            "Sorting by `TO_CHAR` output: `'Apr' < 'Feb' < 'Jan'` alphabetically.",
            "Using `CURRENT_DATE` against **historical data** and getting zero rows.",
            "`BETWEEN '1997-01-01' AND '1997-01-31'` on a `timestamp` **misses times after midnight on the 31st**. Use `>= start AND < next_start`.",
            "Forgetting that `date + interval` returns a `timestamp`.",
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "BETWEEN stops at 31 Jan 00:00",
            desc: "Four events: 1 January 09:00, 31 January 00:00, 31 January 14:30 and 1 February 00:00. BETWEEN '1997-01-01' AND '1997-01-31' matches only the first two, because the upper bound means 31 January at midnight. The half-open range from 1 January up to but not including 1 February matches the first three.",
            provenance: "real",
            nodes: [
              { id: "a", label: "01-01 09:00", sub: "both match", tone: "result" },
              { id: "b", label: "01-31 00:00", sub: "both match", tone: "result" },
              { id: "c", label: "01-31 14:30", sub: "half-open only", tone: "warning" },
              { id: "d", label: "02-01 00:00", sub: "neither", tone: "graphite" },
            ],
            edges: [
              { from: "a", to: "b" },
              { from: "b", to: "c", label: "BETWEEN ends here", tone: "warning" },
              { from: "c", to: "d", label: "< next_start ends", tone: "result" },
            ],
            caption: "1997 timestamps from the run below.",
          },
        },
        {
          type: "example",
          example: {
            title: "BETWEEN vs half-open on timestamps",
            lang: "sql",
            setup: `CREATE TABLE events (id int, at timestamp);
INSERT INTO events VALUES (1, '1997-01-01 09:00'), (2, '1997-01-31 00:00'), (3, '1997-01-31 14:30'), (4, '1997-02-01 00:00');`,
            code: `SELECT 'BETWEEN' AS filter, COUNT(*) AS rows_matched
FROM events WHERE at BETWEEN '1997-01-01' AND '1997-01-31'
UNION ALL
SELECT 'half-open', COUNT(*)
FROM events WHERE at >= '1997-01-01' AND at < '1997-02-01';`,
            run: "pglite",
            output: { kind: "table", columns: ["filter", "rows_matched"], rows: [["BETWEEN", "2"], ["half-open", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`'1997-01-31'` becomes 31 January **00:00**: the 14:30 event is lost." },
              { lines: [5, 5], md: "Up to, not including, the next period's start: all of January." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "TO_CHAR month names sort alphabetically",
            lang: "sql",
            code: `SELECT TO_CHAR(d, 'Mon') AS mon
FROM (VALUES (DATE '1997-01-10'), (DATE '1997-02-10'), (DATE '1997-04-10')) AS t(d)
ORDER BY 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["mon"], rows: [["Apr"], ["Feb"], ["Jan"]] },
            walkthrough: [{ lines: [3, 3], md: "Sorting text: April comes first. Sort by the date (or `DATE_TRUNC`) and format only for display." }],
          },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance: ranges, not functions",
      kicker: "10",
      covers: ["Performance"],
      blocks: [
        {
          type: "compare",
          left: { title: "Hides the column from the index", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE EXTRACT(YEAR FROM order_date) = 1997" }, { type: "prose", md: "A plain index on `order_date` cannot be used." }] },
          right: { title: "Index-friendly range", tone: "result", blocks: [{ type: "code", lang: "sql", code: "order_date >= '1997-01-01' AND order_date < '1998-01-01'" }, { type: "prose", md: "Compares the raw column, so the index applies." }] },
          verdict: "Or create an **expression index** on exactly the expression you filter by.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "11",
      covers: [
        "Interview questions",
        "What does `date - date` return in PostgreSQL?",
        "DATE_TRUNC vs EXTRACT for monthly reports?",
        "How do you filter one calendar year efficiently?",
        "How do you fill months with no orders?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does date - date return in PostgreSQL?", md: "An `integer` number of days. `timestamp - timestamp` returns an `interval`; use `EXTRACT(EPOCH FROM ...)` to get seconds." },
            { title: "DATE_TRUNC vs EXTRACT for monthly reports?", md: "`DATE_TRUNC('month', d)` keeps year and month in **one sortable value**. `EXTRACT(MONTH ...)` returns only 1–12, so you must also group by year." },
            { title: "How do you filter one calendar year efficiently?", md: "A **half-open range** on the raw column: `d >= '1997-01-01' AND d < '1998-01-01'`. Index-friendly and correct for timestamps." },
            { title: "How do you fill months with no orders?", md: "Generate a calendar with `generate_series`, then `LEFT JOIN` the aggregated data and `COALESCE` the measure to 0." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Fill empty months",
            desc: "generate_series builds one row per month. The order counts per month are aggregated separately. A LEFT JOIN from the calendar keeps every month; COALESCE turns the missing counts into 0.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cal", label: "calendar", sub: "generate_series", tone: "definition" },
              { id: "agg", label: "orders per month", sub: "DATE_TRUNC + COUNT" },
              { id: "lj", label: "LEFT JOIN", sub: "calendar on the left", shape: "diamond" },
              { id: "out", label: "every month", sub: "COALESCE(n, 0)", tone: "result" },
            ],
            edges: [
              { from: "cal", to: "lj" },
              { from: "agg", to: "lj" },
              { from: "lj", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Gap-filled monthly order counts",
            lang: "sql",
            setup: NW,
            code: `WITH months AS (
  SELECT generate_series(DATE '1996-07-01', DATE '1996-10-01', INTERVAL '1 month')::date AS month
),
counts AS (
  SELECT DATE_TRUNC('month', order_date)::date AS month, COUNT(*) AS orders
  FROM orders GROUP BY 1
)
SELECT m.month, COALESCE(c.orders, 0) AS orders
FROM months m LEFT JOIN counts c ON c.month = m.month
ORDER BY m.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "orders"], rows: [["1996-07-01", "3"], ["1996-08-01", "0"], ["1996-09-01", "1"], ["1996-10-01", "0"]] },
            walkthrough: [
              { lines: [1, 3], md: "Four month starts, July to October 1996." },
              { lines: [4, 7], md: "Counts exist only for months with orders." },
              { lines: [8, 10], md: "August and October have no orders but still appear, with 0." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "`EXTRACT` gives numbers; `DATE_TRUNC` gives period starts; `TO_CHAR` gives text.",
    "`date - date` = integer days (PostgreSQL).",
    "`date + INTERVAL` = timestamp.",
    "`AGE()` gives years/months/days intervals.",
    "Use half-open ranges for date filters.",
    "Anchor \"today\" to the data or a fixed date in exercises.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
