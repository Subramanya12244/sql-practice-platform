import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e112.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "-- running total, 3-day moving average, day-over-day change\nSELECT day, paid_cents,\n       sum(paid_cents) OVER (ORDER BY day) AS running_cents,\n       avg(paid_cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS moving_avg,\n       paid_cents - lag(paid_cents) OVER (ORDER BY day) AS change\nFROM daily;\n\n-- calendar with gaps filled\nSELECT d::date AS day, coalesce(x.cents, 0) AS cents\nFROM generate_series(date '2026-03-01', date '2026-03-07', interval '1 day') AS d\nLEFT JOIN daily_cents x ON x.day = d::date;\n\nCREATE VIEW daily_revenue AS SELECT ...;\nCREATE MATERIALIZED VIEW daily_revenue_mv AS SELECT ...;\nREFRESH MATERIALIZED VIEW daily_revenue_mv;",
  /* 1 */ "CREATE TABLE shop_orders AS\nSELECT i AS order_id, i * 7 % 25 + 1 AS customer_id, 1000 + i * 137 % 9000 AS amount_cents,\n       CASE WHEN i % 4 = 0 THEN 'USD' ELSE 'EUR' END AS currency,\n       (ARRAY['paid', 'paid', 'refunded', 'failed'])[i % 4 + 1] AS status,\n       ('2026-03-01T00:00:00Z'::timestamptz + ((i - 1) / 4) * interval '1 day'\n        + (i * 7 % 24) * interval '1 hour' + (i * 13 % 60) * interval '1 minute') AS created_at\nFROM generate_series(1, 120) AS i;\nSELECT status, currency, count(*) AS orders, sum(amount_cents) AS cents,\n       round(avg(amount_cents)::numeric, 1) AS avg_cents\nFROM shop_orders\nGROUP BY status, currency\nORDER BY status, currency;",
  /* 2 */ "status | currency | orders | cents | avg_cents\nfailed | EUR | 30 | 154710 | 5157.0\npaid | EUR | 30 | 155490 | 5183.0\npaid | USD | 30 | 158820 | 5294.0\nrefunded | EUR | 30 | 150600 | 5020.0",
  /* 3 */ "CREATE TABLE shop_orders AS\nSELECT i AS order_id, i * 7 % 25 + 1 AS customer_id, 1000 + i * 137 % 9000 AS amount_cents,\n       CASE WHEN i % 4 = 0 THEN 'USD' ELSE 'EUR' END AS currency,\n       (ARRAY['paid', 'paid', 'refunded', 'failed'])[i % 4 + 1] AS status,\n       ('2026-03-01T00:00:00Z'::timestamptz + ((i - 1) / 4) * interval '1 day'\n        + (i * 7 % 24) * interval '1 hour' + (i * 13 % 60) * interval '1 minute') AS created_at\nFROM generate_series(1, 120) AS i;\nSELECT currency, count(*) AS orders,\n       count(*) FILTER (WHERE status = 'refunded') AS refunded,\n       round(100.0 * count(*) FILTER (WHERE status = 'refunded') / count(*), 1) AS refund_pct\nFROM shop_orders\nGROUP BY currency\nORDER BY currency;",
  /* 4 */ "currency | orders | refunded | refund_pct\nEUR | 90 | 30 | 33.3\nUSD | 30 | 0 | 0.0",
  /* 5 */ "CREATE TABLE shop_orders AS\nSELECT i AS order_id, i * 7 % 25 + 1 AS customer_id, 1000 + i * 137 % 9000 AS amount_cents,\n       CASE WHEN i % 4 = 0 THEN 'USD' ELSE 'EUR' END AS currency,\n       (ARRAY['paid', 'paid', 'refunded', 'failed'])[i % 4 + 1] AS status,\n       ('2026-03-01T00:00:00Z'::timestamptz + ((i - 1) / 4) * interval '1 day'\n        + (i * 7 % 24) * interval '1 hour' + (i * 13 % 60) * interval '1 minute') AS created_at\nFROM generate_series(1, 120) AS i;\nWITH per_day AS (\n    SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS orders, sum(amount_cents) AS cents\n    FROM shop_orders\n    WHERE customer_id = 9\n    GROUP BY 1\n)\nSELECT d::date AS day, coalesce(p.orders, 0) AS orders, coalesce(p.cents, 0) AS cents\nFROM generate_series(date '2026-03-01', date '2026-03-10', interval '1 day') AS d\nLEFT JOIN per_day p ON p.day = d::date\nORDER BY day;",
  /* 6 */ "day | orders | cents\n2026-03-01 | 0 | 0\n2026-03-02 | 0 | 0\n2026-03-03 | 0 | 0\n2026-03-04 | 0 | 0\n2026-03-05 | 1 | 3603\n2026-03-06 | 0 | 0\n2026-03-07 | 0 | 0\n2026-03-08 | 0 | 0\n2026-03-09 | 0 | 0\n2026-03-10 | 0 | 0",
  /* 7 */ "CREATE TABLE shop_orders AS\nSELECT i AS order_id, i * 7 % 25 + 1 AS customer_id, 1000 + i * 137 % 9000 AS amount_cents,\n       CASE WHEN i % 4 = 0 THEN 'USD' ELSE 'EUR' END AS currency,\n       (ARRAY['paid', 'paid', 'refunded', 'failed'])[i % 4 + 1] AS status,\n       ('2026-03-01T00:00:00Z'::timestamptz + ((i - 1) / 4) * interval '1 day'\n        + (i * 7 % 24) * interval '1 hour' + (i * 13 % 60) * interval '1 minute') AS created_at\nFROM generate_series(1, 120) AS i;\nWITH daily AS (\n    SELECT (created_at AT TIME ZONE 'UTC')::date AS day, sum(amount_cents) AS paid_cents\n    FROM shop_orders\n    WHERE status = 'paid'\n    GROUP BY 1\n)\nSELECT day, paid_cents,\n       sum(paid_cents) OVER (ORDER BY day) AS running_cents,\n       round(avg(paid_cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 1) AS moving_avg_3d,\n       paid_cents - lag(paid_cents) OVER (ORDER BY day) AS change\nFROM daily\nORDER BY day\nLIMIT 7;",
  /* 8 */ "day | paid_cents | running_cents | moving_avg_3d | change\n2026-03-01 | 2685 | 2685 | 2685.0 | NULL\n2026-03-02 | 3781 | 6466 | 3233.0 | 1096\n2026-03-03 | 4877 | 11343 | 3781.0 | 1096\n2026-03-04 | 5973 | 17316 | 4877.0 | 1096\n2026-03-05 | 7069 | 24385 | 5973.0 | 1096\n2026-03-06 | 8165 | 32550 | 7069.0 | 1096\n2026-03-07 | 9261 | 41811 | 8165.0 | 1096",
  /* 9 */ "CREATE TABLE shop_orders AS\nSELECT i AS order_id, i * 7 % 25 + 1 AS customer_id, 1000 + i * 137 % 9000 AS amount_cents,\n       CASE WHEN i % 4 = 0 THEN 'USD' ELSE 'EUR' END AS currency,\n       (ARRAY['paid', 'paid', 'refunded', 'failed'])[i % 4 + 1] AS status,\n       ('2026-03-01T00:00:00Z'::timestamptz + ((i - 1) / 4) * interval '1 day'\n        + (i * 7 % 24) * interval '1 hour' + (i * 13 % 60) * interval '1 minute') AS created_at\nFROM generate_series(1, 120) AS i;\nCREATE VIEW customer_revenue AS\nSELECT customer_id, count(*) AS paid_orders, sum(amount_cents) AS paid_cents\nFROM shop_orders\nWHERE status = 'paid'\nGROUP BY customer_id;\n\nSELECT customer_id, paid_orders, paid_cents,\n       rank() OVER (ORDER BY paid_cents DESC) AS revenue_rank,\n       round(100.0 * paid_cents / sum(paid_cents) OVER (), 1) AS share_pct\nFROM customer_revenue\nORDER BY revenue_rank, customer_id\nLIMIT 5;",
  /* 10 */ "customer_id | paid_orders | paid_cents | revenue_rank | share_pct\n16 | 3 | 19345 | 1 | 6.2\n13 | 3 | 17701 | 2 | 5.6\n6 | 2 | 16385 | 3 | 5.2\n10 | 3 | 16057 | 4 | 5.1\n20 | 3 | 15962 | 5 | 5.1",
  /* 11 */ "import pandas as pd\n\nSTATUSES = [\"paid\", \"paid\", \"refunded\", \"failed\"]\nORDERS = [\n    {\"order_id\": i, \"customer_id\": i * 7 % 25 + 1, \"amount_cents\": 1000 + i * 137 % 9000,\n     \"currency\": \"EUR\" if i % 4 else \"USD\", \"status\": STATUSES[i % 4],\n     \"created_at\": f\"2026-03-{(i - 1) // 4 + 1:02d}T{i * 7 % 24:02d}:{i * 13 % 60:02d}:00Z\"}\n    for i in range(1, 121)\n]\n\ndf = pd.DataFrame(ORDERS)\ndf[\"day\"] = pd.to_datetime(df[\"created_at\"], utc=True).dt.strftime(\"%Y-%m-%d\")\ndaily = df[df[\"status\"] == \"paid\"].groupby(\"day\", as_index=False)[\"amount_cents\"].sum().rename(columns={\"amount_cents\": \"paid_cents\"})\ndaily[\"running_cents\"] = daily[\"paid_cents\"].cumsum()\ndaily[\"moving_avg_3d\"] = daily[\"paid_cents\"].rolling(3, min_periods=1).mean().round(1)\ndaily[\"change\"] = daily[\"paid_cents\"].diff()\nprint(daily.head(7).to_string(index=False))\nprint(len(daily), int(daily[\"paid_cents\"].sum()))",
  /* 12 */ "       day  paid_cents  running_cents  moving_avg_3d  change\n2026-03-01        2685           2685         2685.0     NaN\n2026-03-02        3781           6466         3233.0  1096.0\n2026-03-03        4877          11343         3781.0  1096.0\n2026-03-04        5973          17316         4877.0  1096.0\n2026-03-05        7069          24385         5973.0  1096.0\n2026-03-06        8165          32550         7069.0  1096.0\n2026-03-07        9261          41811         8165.0  1096.0\n30 314310",
];

const EX_B = "WITH filled AS (\n    SELECT d::date AS day, coalesce(x.cents, 0) AS cents\n    FROM generate_series(date '2026-03-01', date '2026-03-04', interval '1 day') AS d\n    LEFT JOIN daily_cents x ON x.day = d::date\n)\nSELECT 'holes' AS series, day::text AS day,\n       round(avg(cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 1) AS moving_avg\nFROM daily_cents\nUNION ALL\nSELECT 'calendar', day::text,\n       round(avg(cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 1)\nFROM filled\nORDER BY series DESC, day;";
const EX_B_SETUP = "CREATE TABLE daily_cents (day date, cents integer);\nINSERT INTO daily_cents VALUES ('2026-03-01', 300), ('2026-03-03', 600), ('2026-03-04', 900);";
const EX_C = "SELECT pg_typeof(sum(i)) AS sum_of_integer,\n       pg_typeof(sum(i::bigint)) AS sum_of_bigint,\n       pg_typeof(avg(i)) AS avg_of_integer,\n       round(avg(i::float8)::numeric, 1) AS rounded\nFROM generate_series(1, 4) AS i;";

/** Handwritten counterpart of content/daily/days/e112.md (Daily engineer path, day 112). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e112",
  sourceHash: "500380f979ae",
  title: "Day 112: Analytical SQL on API data",
  summary: "The validated orders table answers business questions in SQL: GROUP BY aggregates with FILTER and an explicit revenue rule, a daily time series built on the UTC day and filled with a generate_series calendar, window functions for running totals, moving averages, day-over-day change, ranks and shares, views as the agreed definition, and a pandas cross-check that gives the same numbers.",
  author: "F10r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRE", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/e112.md in full; annotations checked line by line; 5 sql run blocks on PGlite and 1 python run on .venv-daily match (dates differ only in driver formatting); the source's garbled 'sum of bigint returns numeric or bigint' is stated correctly by the pg_typeof example (integer to bigint, bigint to numeric); both PGlite examples re-run by the gate.", "Visual: passed. Preview :4500 (dist-site-rv), e2e/dual-qa-hre.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 page overflow, switcher once, no empty or clipped figure, no overlaps, no low contrast, no heading skips; PDF 15 pages, every section, nothing outside the page, no blank page (src/test/dualQaPdfHre.test.ts)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Summarise orders with `GROUP BY` aggregates and the **`FILTER`** clause; cast to `numeric` before rounding.",
          "Build a **time series** by day and fill empty days with a `generate_series` **calendar** and a `LEFT JOIN`.",
          "Use **window functions**: running total, moving average, day-over-day change with `LAG`, rank, share of the total.",
          "Package a recurring query as a **view**; say what a materialised view adds.",
          "**Cross-check** SQL with the same calculation in pandas.",
        ] },
      ],
    },
    {
      id: "loaded-to-answers",
      heading: "From a loaded table to answers",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "From a loaded table to answers"],
      blocks: [
        { type: "callout", tone: "definition", title: "Why in SQL", md: "The data is already in the database, the database aggregates many rows quickly, and a query is **shareable and repeatable** (Day 115 compares SQL and pandas)." },
        { type: "er", tables: [
          { name: "shop_orders", columns: [
            { name: "order_id", type: "integer" },
            { name: "customer_id", type: "integer" },
            { name: "amount_cents", type: "integer" },
            { name: "currency", type: "text" },
            { name: "status", type: "text" },
            { name: "created_at", type: "timestamptz" },
          ], note: "built in every example with generate_series" },
        ], relations: [], caption: "The examples' table (`CREATE TABLE shop_orders AS SELECT ... FROM generate_series(1, 120)`): the same formulas as the stand-in API, named `shop_orders` because the browser database already has Northwind's `orders`. Types as PostgreSQL infers them from the expressions." },
      ],
    },
    {
      id: "aggregation",
      heading: "Aggregation with groups and filters",
      kicker: "3",
      layout: "wide",
      covers: ["Aggregation with groups and filters"],
      blocks: [
        { type: "comparison", title: "Two details that deserve care", columns: [{ title: "Rule" }, { title: "Why" }], rows: [
          { label: "Money", cells: ["sum `amount_cents` as integers; divide by 100 at the end", "integer cents never round"] },
          { label: "Rounding", cells: ["`round(x::numeric, 1)`", "two-argument `round` exists only for `numeric`, not `real` / `double precision`"] },
          { label: "Conditional counts", cells: ["`count(*) FILTER (WHERE status = 'refunded')`", "orders, refunded and refund rate in **one pass**"] },
          { label: "Revenue", cells: ["`paid` orders only (refunded, failed excluded)", "a business rule: state it in the query name and the review"] },
        ] },
        {
          type: "example",
          example: {
            title: "Result types checked: what sum and avg return, and round after a cast",
            lang: "sql",
            code: EX_C,
            run: "pglite",
            output: { kind: "table", columns: ["sum_of_integer", "sum_of_bigint", "avg_of_integer", "rounded"], rows: [["bigint", "numeric", "numeric", "2.5"]] },
            walkthrough: [
              { lines: [1, 2], md: "`sum` of `integer` returns `bigint`; `sum` of `bigint` returns `numeric` (the result type depends on the input type)." },
              { lines: [3, 3], md: "`avg` of integers returns `numeric`, so `round(avg(...), 1)` works directly." },
              { lines: [4, 5], md: "A `double precision` value is cast with `::numeric` before the two-argument `round`." },
            ],
          },
        },
      ],
    },
    {
      id: "time-series",
      heading: "Time series",
      kicker: "4",
      layout: "wide",
      covers: ["Time series"],
      blocks: [
        { type: "callout", tone: "definition", title: "Time series", md: "A measure over time, here revenue per day. Day = `(created_at AT TIME ZONE 'UTC')::date`: the zone is part of the definition of \"day\"." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "orders", "cents"], rows: [["2026-03-05", 1, 3603]], caption: "`GROUP BY` day, customer 9: only days that exist." }],
          op: "generate_series(date '2026-03-01', date '2026-03-10', interval '1 day') LEFT JOIN per_day, coalesce(x, 0)",
          opLang: "sql",
          output: { type: "table", columns: ["day", "orders", "cents"], rows: [
            ["2026-03-01", 0, 0], ["2026-03-02", 0, 0], ["2026-03-03", 0, 0], ["2026-03-04", 0, 0], ["2026-03-05", 1, 3603],
            ["2026-03-06", 0, 0], ["2026-03-07", 0, 0], ["2026-03-08", 0, 0], ["2026-03-09", 0, 0], ["2026-03-10", 0, 0],
          ], highlightRows: [4] },
          caption: "Example 2 as printed: one row per calendar day; holes become zero.",
        },
      ],
    },
    {
      id: "window-functions",
      heading: "Window functions",
      kicker: "5",
      layout: "wide",
      covers: ["Window functions"],
      blocks: [
        { type: "callout", tone: "definition", title: "Window function", md: "A value **for each row** from a set of related rows (its window), **without collapsing** them: `function(...) OVER (PARTITION BY ... ORDER BY ... frame)`." },
        {
          type: "dataframe",
          name: "daily (paid revenue), window for 2026-03-03",
          columns: ["day", "paid_cents", "running_cents", "moving_avg_3d", "change"],
          rows: [
            ["2026-03-01", 2685, 2685, "2685.0", null],
            ["2026-03-02", 3781, 6466, "3233.0", 1096],
            ["2026-03-03", 4877, 11343, "3781.0", 1096],
            ["2026-03-04", 5973, 17316, "4877.0", 1096],
          ],
          highlight: { rows: [0, 1, 2], tone: "highlight" },
          caption: "Values from Example 3. On 03-03 the frame `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` holds rows 1-3: (2685 + 3781 + 4877) / 3 = 3781.0. The running total uses every row up to the current one (11343). `change` = 4877 − `lag` 3781. The first row has no previous row: NULL.",
        },
        { type: "table", columns: ["Window", "Gives"], rows: [
          ["`sum(x) OVER (ORDER BY day)`", "running total (default frame: first row to current)"],
          ["`avg(x) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`", "3-day moving average; the first two use fewer days"],
          ["`lag(x) OVER (ORDER BY day)`", "previous row's value: `x - lag(x)` = change"],
          ["`rank() OVER (ORDER BY x DESC)`", "position; ties share a rank, gaps after (`dense_rank()`: no gaps)"],
          ["`sum(x) OVER ()`", "total of all rows: `100.0 * x / sum(x) OVER ()` = share"],
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Windows run after GROUP BY, so a window may use an aggregate",
            desc: "The query reads FROM, filters with WHERE, groups with GROUP BY and computes aggregates, then evaluates window functions over the grouped rows (so sum(sum(amount_cents)) OVER () totals the per-group sums), then ORDER BY and LIMIT fix the output order, which is otherwise arbitrary.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM", sub: "shop_orders" },
              { id: "where", label: "WHERE", sub: "status = 'paid'" },
              { id: "grp", label: "GROUP BY + aggregates", sub: "sum(amount_cents)" },
              { id: "win", label: "window functions", sub: "sum(sum(...)) OVER ()", tone: "highlight" },
              { id: "ord", label: "ORDER BY + LIMIT", sub: "always finish with it", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "grp" },
              { from: "grp", to: "win" },
              { from: "win", to: "ord" },
            ],
          },
        },
      ],
    },
    {
      id: "views",
      heading: "Views",
      kicker: "6",
      layout: "wide",
      covers: ["Views"],
      blocks: [
        { type: "comparison", title: "View vs materialised view", columns: [{ title: "View" }, { title: "Materialised view" }], rows: [
          { label: "Syntax", cells: ["`CREATE VIEW daily_revenue AS SELECT ...`", "`CREATE MATERIALIZED VIEW ...`"] },
          { label: "Stores data", cells: ["no: selecting runs the query", "yes: the result"] },
          { label: "Freshness", cells: ["always current", "until `REFRESH MATERIALIZED VIEW`"] },
          { label: "Use", cells: ["one agreed definition (\"paid revenue per day\"); hides cleaning rules", "trades freshness for speed on large tables"] },
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception: windows on holes",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["Common misconception"],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "prose", md: "A moving average on the grouped result is fine; the chart looks right." }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "A missing day **shifts every following value** into the wrong window. Check one row per day first. Also: never sum rounded percentages; **round only at the end**." }] },
        },
        {
          type: "example",
          example: {
            title: "The same 3-row frame on a series with a hole and on a calendar",
            lang: "sql",
            setup: EX_B_SETUP,
            code: EX_B,
            run: "pglite",
            output: { kind: "table", columns: ["series", "day", "moving_avg"], rows: [
              ["holes", "2026-03-01", "300.0"], ["holes", "2026-03-03", "450.0"], ["holes", "2026-03-04", "600.0"],
              ["calendar", "2026-03-01", "300.0"], ["calendar", "2026-03-02", "150.0"], ["calendar", "2026-03-03", "300.0"], ["calendar", "2026-03-04", "500.0"],
            ] },
            walkthrough: [
              { lines: [1, 5], md: "The calendar: every day 1 to 4 March, with 0 for 2 March, which has no row." },
              { lines: [6, 8], md: "On the raw rows, the \"3-day\" frame for 4 March holds 1, 3 and 4 March: it spans four calendar days (600.0)." },
              { lines: [10, 12], md: "On the calendar, 4 March averages 2, 3 and 4 March (0, 600, 900): 500.0." },
            ],
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "8",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "Small choices, visible answers", md: "The business sees the analysis, not the pipeline. A clear revenue definition, a series without holes, windows with the right frame: all small choices in the SQL." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[0], caption: "Windows, a calendar and views (syntax template; `daily`, `daily_cents` stand for your tables).", annotations: [
          { line: 3, note: "Running total." },
          { line: 4, note: "Frame: last 3 rows." },
          { line: 5, note: "Change from the previous row." },
          { line: 10, note: "Every day: the calendar." },
          { line: 11, note: "Keep days with no data." },
          { line: 15, note: "Materialised: needs a refresh." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`count(*) FILTER (WHERE cond)`", "Count of the rows meeting a condition."],
          ["`(created_at AT TIME ZONE 'UTC')::date`", "The UTC calendar day of a `timestamptz`."],
          ["`generate_series(start, stop, step)`", "One row per step; the base of a calendar."],
          ["`sum / avg / lag / rank OVER (...)`", "Window versions: running total, moving average, previous row, rank."],
          ["`ROWS BETWEEN n PRECEDING AND CURRENT ROW`", "Frame of the last `n + 1` rows."],
          ["`100.0 * x / sum(x) OVER ()`", "Share of the total."],
          ["`CREATE VIEW name AS query`", "A named, stored query (no data stored)."],
          ["`round(x::numeric, n)`", "Rounding; cast first when `x` is not `numeric`."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: aggregates and conditional counts",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Aggregates and conditional counts"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[1], caption: "Example 1a: per status and currency.", annotations: [
          { line: 1, note: "Same formulas as the stand-in API." },
          { line: 7, note: "120 orders." },
          { line: 9, note: "Cast to `numeric` before `round`." },
          { line: 11, note: "One row per group." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson (re-run on PGlite: matches)." },
        { type: "code", lang: "sql", code: SRC[3], caption: "Example 1b: `FILTER` gives three figures per currency in one pass.", annotations: [
          { line: 9, note: "Refunded subset, same scan." },
          { line: 10, note: "Refund rate, rounded at the end." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run on PGlite: matches). Every USD order is `paid` here only because status and currency follow the ids' cycles in this made-up data." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: a time series without holes",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: A time series without holes"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[5], caption: "Example 2: customer 9, first ten days of March.", annotations: [
          { line: 9, note: "UTC calendar day." },
          { line: 11, note: "Only customer 9." },
          { line: 14, note: "Holes become 0." },
          { line: 15, note: "The calendar." },
          { line: 16, note: "Calendar first, data joined on." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run on PGlite: matches). Drawn as a transform in section 4." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: running total, moving average and change",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Running total, moving average and change"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[7], caption: "Example 3: `daily` = paid revenue per day.", annotations: [
          { line: 11, note: "Revenue = paid only." },
          { line: 15, note: "Running total." },
          { line: 16, note: "3-day moving average." },
          { line: 17, note: "Day-over-day change." },
          { line: 19, note: "Always order the output." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run on PGlite: matches). Change is NULL on the first row; the first two averages use fewer than three days." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: a view, ranks and shares",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: A view, ranks and shares"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[9], caption: "Example 4: `customer_revenue` is the agreed definition.", annotations: [
          { line: 8, note: "The view: a named query." },
          { line: 11, note: "Paid revenue only." },
          { line: 15, note: "Rank by revenue." },
          { line: 16, note: "Share of all paid revenue." },
          { line: 18, note: "Deterministic order." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run on PGlite: matches)." },
        { type: "comparison", title: "rank() vs dense_rank() on a tie", columns: [{ title: "Ranks for revenue 300, 200, 200, 100" }], rows: [
          { label: "`rank()`", cells: ["1, 2, 2, **4**: ties share a rank, a gap follows"] },
          { label: "`dense_rank()`", cells: ["1, 2, 2, **3**: no gap"] },
        ], note: "Illustrative values for the definitions in the lesson; the top five here have no ties." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: the same series in pandas, as a cross-check",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: The same series in pandas, as a cross-check"],
      blocks: [
        { type: "code", lang: "python", code: SRC[11], caption: "Example 5: pandas version of Example 3.", annotations: [
          { line: 12, note: "UTC day as text." },
          { line: 13, note: "Paid revenue per day." },
          { line: 14, note: "`cumsum` = running total." },
          { line: 15, note: "`rolling(3, min_periods=1)` = 3-day frame." },
          { line: 16, note: "`diff` = change (NaN first)." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). 30 days, 314310 paid cents." },
        { type: "comparison", title: "Two tools, one answer", columns: [{ title: "SQL (Example 3)" }, { title: "pandas (Example 5)" }], rows: [
          { label: "Running total", cells: ["`sum() OVER (ORDER BY day)`", "`cumsum()`"] },
          { label: "Moving average", cells: ["`avg() OVER (... 2 PRECEDING ...)`", "`rolling(3, min_periods=1).mean()`"] },
          { label: "Change", cells: ["`x - lag(x)`: NULL first", "`diff()`: NaN first"] },
          { label: "Day 1-7 figures", cells: ["2685 ... 41811", "identical"], verdict: "good" },
        ] },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Analytical SQL at work", columns: [{ title: "How" }], rows: [
          { label: "Daily revenue dashboard", cells: ["View `daily_revenue` is the single definition; running total and moving average smooth the noise."] },
          { label: "Refund monitoring", cells: ["The `FILTER` query tracks the refund rate per currency and flags a jump."] },
          { label: "Customer concentration", cells: ["Rank and share show whether a few customers carry the business."] },
          { label: "Reliable charts", cells: ["A calendar join: one point per day, a quiet day shows as zero."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Windows on a series with holes.",
            "`round` on a non-`numeric` value.",
            "`created_at::date` without a zone decision.",
            "Counting refunded and failed orders as revenue.",
            "No `ORDER BY` in the final query.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Join a calendar first.",
            "Cast with `::numeric`.",
            "`AT TIME ZONE 'UTC'`.",
            "Filter to `paid`; name the view after it.",
            "Sort and limit.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Groups", md: "`count(*) FILTER (WHERE ...)`, `(created_at AT TIME ZONE 'UTC')::date`" },
          { term: "Calendar", md: "`generate_series` + `LEFT JOIN` + `coalesce`" },
          { term: "Windows", md: "`sum() OVER (ORDER BY ...)`, `avg() OVER (... ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`, `lag()`, `rank()`, `sum() OVER ()`" },
          { term: "Views", md: "`CREATE VIEW`; `REFRESH MATERIALIZED VIEW`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 113 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build shop_orders", md: "With `generate_series`, from memory." },
          { title: "Ten days of paid revenue", md: "Per day, running total, 3-day moving average, with a calendar so no day is missing." },
          { title: "Check it", md: "Ten rows; the last running total equals the sum of the daily values." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 113 (visualise and explain)", md: "Pick the two numbers from today for the top of a one-page summary, and write one sentence each that a non-technical reader could act on." },
      ],
    },
  ],
  takeaways: [
    "Aggregate with `GROUP BY` and `FILTER`; define revenue explicitly (paid only).",
    "Convert `timestamptz` to a UTC date before grouping by day; fill gaps with a calendar and `LEFT JOIN`.",
    "Window functions keep every row: running total, framed moving average, `lag` for change, `rank`, share with `sum() OVER ()`.",
    "A view names an agreed query; a materialised view stores the result and needs a refresh.",
    "Cross-check key numbers with a second tool: SQL and pandas give the same series.",
  ],
});
