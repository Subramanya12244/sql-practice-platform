import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e151.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "SELECT d.month, p.category,\n       sum(f.amount_cents) AS cents,\n       round(100.0 * sum(f.amount_cents) / sum(sum(f.amount_cents)) OVER (PARTITION BY d.month), 1) AS share_pct,\n       rank() OVER (PARTITION BY d.month ORDER BY sum(f.amount_cents) DESC) AS month_rank,\n       sum(f.amount_cents) - lag(sum(f.amount_cents)) OVER (PARTITION BY p.category ORDER BY d.month) AS change\nFROM fact_sales f\nJOIN dim_date d ON d.date_key = f.date_key\nJOIN dim_product p ON p.product_key = f.product_key\nGROUP BY d.month, p.category;",
  /* 1 */ "CREATE VIEW rpt_monthly_category AS\nSELECT d.year, d.month, p.category, count(*) AS lines, sum(f.quantity) AS units, sum(f.amount_cents) AS cents\nFROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key JOIN dim_product p ON p.product_key = f.product_key\nGROUP BY d.year, d.month, p.category;",
  /* 2 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nSELECT d.month, p.category, c.country, count(*) AS lines, sum(f.amount_cents) AS cents\nFROM fact_sales f\nJOIN dim_date d ON d.date_key = f.date_key\nJOIN dim_product p ON p.product_key = f.product_key\nJOIN dim_customer c ON c.customer_key = f.customer_key\nWHERE d.month = 1\nGROUP BY d.month, p.category, c.country\nORDER BY cents DESC, p.category, c.country\nLIMIT 6;",
  /* 3 */ "month | category | country | lines | cents\n1 | Tools | PT | 7 | 40000\n1 | Toys | DE | 7 | 38250\n1 | Stationery | FR | 9 | 35000\n1 | Books | ES | 9 | 11750",
  /* 4 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nWITH grouped AS (\n    SELECT sum(f.amount_cents) AS cents\n    FROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key\n    JOIN dim_product p ON p.product_key = f.product_key JOIN dim_customer c ON c.customer_key = f.customer_key\n    WHERE d.month = 1 GROUP BY p.category, c.country\n)\nSELECT (SELECT sum(cents) FROM grouped) AS from_groups,\n       (SELECT sum(f.amount_cents) FROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key WHERE d.month = 1) AS from_fact;",
  /* 5 */ "from_groups | from_fact\n125000 | 125000",
  /* 6 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nWITH m AS (\n    SELECT d.month, p.category, sum(f.amount_cents) AS cents\n    FROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key JOIN dim_product p ON p.product_key = f.product_key\n    GROUP BY d.month, p.category\n)\nSELECT month, category, cents,\n       round(100.0 * cents / sum(cents) OVER (PARTITION BY month), 1) AS share_pct,\n       rank() OVER (PARTITION BY month ORDER BY cents DESC) AS month_rank\nFROM m ORDER BY month, month_rank, category;",
  /* 7 */ "month | category | cents | share_pct | month_rank\n1 | Tools | 40000 | 32.0 | 1\n1 | Toys | 38250 | 30.6 | 2\n1 | Stationery | 35000 | 28.0 | 3\n1 | Books | 11750 | 9.4 | 4\n2 | Tools | 48000 | 39.5 | 1\n2 | Toys | 42000 | 34.6 | 2\n2 | Stationery | 24000 | 19.8 | 3\n2 | Books | 7500 | 6.2 | 4",
  /* 8 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nWITH m AS (\n    SELECT d.month, p.category, sum(f.amount_cents) AS cents\n    FROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key JOIN dim_product p ON p.product_key = f.product_key\n    GROUP BY d.month, p.category\n), c AS (\n    SELECT month, category, cents, lag(cents) OVER (PARTITION BY category ORDER BY month) AS previous FROM m\n)\nSELECT category, previous, cents, cents - previous AS change,\n       round(100.0 * (cents - previous) / NULLIF(previous, 0), 1) AS change_pct\nFROM c WHERE month = 2 ORDER BY category;",
  /* 9 */ "category | previous | cents | change | change_pct\nBooks | 11750 | 7500 | -4250 | -36.2\nStationery | 35000 | 24000 | -11000 | -31.4\nTools | 40000 | 48000 | 8000 | 20.0\nToys | 38250 | 42000 | 3750 | 9.8",
  /* 10 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nUPDATE dim_customer SET valid_to = date '2026-02-01', is_current = false WHERE customer_key = 3;\nINSERT INTO dim_customer VALUES (13, 'C003', 'Customer 03', 'ES', date '2026-02-01', NULL, true);\nINSERT INTO fact_sales VALUES (61, 20260210, 13, 1, 1, 750), (62, 20260215, 13, 2, 2, 2000);\nSELECT c.country AS country_as_was, cur.country AS country_as_is, count(*) AS lines, sum(f.amount_cents) AS cents\nFROM fact_sales f\nJOIN dim_customer c ON c.customer_key = f.customer_key\nJOIN dim_customer cur ON cur.customer_id = c.customer_id AND cur.is_current\nWHERE c.customer_id = 'C003'\nGROUP BY c.country, cur.country ORDER BY c.country;",
  /* 11 */ "country_as_was | country_as_is | lines | cents\nDE | ES | 5 | 27750\nES | ES | 2 | 2750",
  /* 12 */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nCREATE VIEW rpt_monthly_category AS\nSELECT d.year, d.month, p.category, count(*) AS lines, sum(f.quantity) AS units, sum(f.amount_cents) AS cents\nFROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key JOIN dim_product p ON p.product_key = f.product_key\nGROUP BY d.year, d.month, p.category;\nSELECT year, month, category, cents FROM (\n    SELECT *, rank() OVER (PARTITION BY year, month ORDER BY cents DESC) AS rk FROM rpt_monthly_category\n) t WHERE rk = 1 ORDER BY year, month;",
  /* 13 */ "year | month | category | cents\n2026 | 1 | Tools | 40000\n2026 | 2 | Tools | 48000",
];

/** Handwritten counterpart of content/daily/days/e151.md (Daily engineer path, day 151). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e151",
  sourceHash: "4ab1d4cd949b",
  title: "Day 151: Analytical queries on the warehouse",
  summary: "Use the star: write star-join queries and check their totals against the fact table, put window functions on grouped results for share, rank, previous-period change and running totals, report a type 2 dimension as-was or as-is, package business definitions in reporting views, and avoid fan-out, mixed grains, division by zero and unordered output.",
  author: "TE07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: [
    "lead: fixed four-layers diagram (failure label moved to the check node sub, edge then verify) and example-2 caption (about 100, rounding) per HTE07 [minor].",
    "HX3 re-check (dl-fix-5): diff vs pre-fix copy = chk node sub, w to chk edge label, caption and this review block only; edge into chk now says then verify (no failure label), chk sub else rows lost/doubled is 22 chars, longest node sub still 24; re-ran Example 2 in PGlite: month 1 shares sum 100, month 2 sum 100.1 so about 100 (rounding) is right; handwritten gate day:e151 12 passed, static JSON 4 drawn 0 broken 0 longLines 0 crowded, PDF JSON clean. DOM JSON dl-fix-5-visual-desktop/mobile (light and dark): bad is empty in both; e151 has overflow 0, 5 svgs, 0 empty, no clipped or overlapping svg text, no contrast or console errors, so the changed node renders without clipping at 1280 and 390 px; no screenshot taken.",
    "Content: changes-requested [minor] x2 (HTE07, 2026-12-24). read side by side with daily/days/e151.md in full; source fences verbatim (gate, and SRC markers matched by script); every ##/### heading in covers and taught; new examples executed by the gate (pglite/cpython, outputs match); walkthrough and annotation line numbers checked line by line against the code (no overlap, no blank edge, last statement covered). Example 1 (LIMIT 6 returns 4 rows) re-run on PGlite: identical, and the caption explains it",
    "payoff / diagram 'Read a star-join query in four layers', edge w to chk and node chk | edge '{ from: \"w\", to: \"chk\", label: \"else rows lost/doubled\" }', node '{ id: \"chk\", label: \"check: groups = fact\", tone: \"result\" }' | edge '{ from: \"w\", to: \"chk\", label: \"then verify\" }', node '{ id: \"chk\", label: \"check: groups = fact\", sub: \"else rows lost/doubled\", tone: \"result\" }' [minor]. A failure label on the edge into the passing check contradicts the edge.",
    "example-2 / dataframe 'share_pct by month' caption | 'each column sums to 100;' | 'each column sums to about 100 (rounding);' [minor]. Month 2: 39.5 + 34.6 + 19.8 + 6.2 = 100.1.",
    "Visual: passed. Static JSON 0 broken, 0 crowded, 4 drawn; PDF JSON 17 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-07-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 5 SVGs none empty/clipped/overlapping, one h1, no heading skips, no contrast flags, 0 console errors. Diagram specs read: edge directions, labels and tones checked. Limitation: no screenshots (owner rule).",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives", "Understand"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write **star-join** queries over several dimensions, with the totals **checked against the fact table**.",
          "Use **window functions on grouped results**: share of a month, rank in a group, change with `LAG`, running totals.",
          "Report history on a type 2 dimension: country **at the time of the sale** (as-was) vs the **current** country (as-is).",
          "Package business definitions as a **reporting view** so every dashboard computes revenue the same way.",
          "Avoid fan-out joins, mixed grains and division by zero in ratios.",
        ] },
      ],
    },
    {
      id: "payoff",
      heading: "The payoff of the model",
      kicker: "2",
      layout: "wide",
      covers: ["The payoff of the model", "Reading a star-join query"],
      blocks: [
        { type: "callout", tone: "definition", title: "Star join", md: "Fact table at the centre, each needed dimension joined on its **surrogate key**, group by the descriptive attributes, aggregate the **additive** measures. Revenue by country, category and month: three joins and no thought about how tables relate; the next question changes only the `SELECT` and `GROUP BY` lists." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Read a star-join query in four layers",
            desc: "The GROUP BY sets the grain of the result, one row per month, category and country. The measures are aggregates of fact columns. The dimension attributes in SELECT and GROUP BY come from the joined dimensions. The WHERE filters restrict facts, and filters on dimension attributes are as cheap to write as filters on the fact. Finally the result's measure summed over all groups must equal the fact table's sum for the same filters.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "g", label: "1. grain: GROUP BY", sub: "month, category, country" },
              { id: "m", label: "2. measures", sub: "sum(), count(*)" },
              { id: "a", label: "3. dimension attributes", sub: "month, category, country" },
              { id: "w", label: "4. filters: WHERE", sub: "date range, category" },
              { id: "chk", label: "check: groups = fact", sub: "else rows lost/doubled", tone: "result" },
            ],
            edges: [
              { from: "g", to: "m" },
              { from: "m", to: "a" },
              { from: "a", to: "w" },
              { from: "w", to: "chk", label: "then verify" },
            ],
          },
        },
      ],
    },
    {
      id: "windows",
      heading: "Windows on top of aggregates",
      kicker: "3",
      layout: "wide",
      covers: ["Windows on top of aggregates"],
      blocks: [
        { type: "comparison", title: "Each group in context (window functions, Day 112)", columns: [{ title: "Expression" }, { title: "Gives" }], rows: [
          { label: "Share", cells: ["`100.0 * cents / sum(cents) OVER (PARTITION BY month)`", "% of the month"] },
          { label: "Rank", cells: ["`rank() OVER (PARTITION BY month ORDER BY cents DESC)`", "position; `rank = 1` = top group per month"] },
          { label: "Change", cells: ["`cents - lag(cents) OVER (PARTITION BY category ORDER BY month)`", "vs previous period; % change divided by `NULLIF(previous, 0)`"] },
          { label: "Running total", cells: ["`sum(cents) OVER (PARTITION BY year ORDER BY month)`", "year to date"] },
        ], note: "Windows run **after** `GROUP BY`, so they can use its aggregates; `PARTITION BY` restarts the calculation for each parent group." },
        {
          type: "example",
          example: {
            title: "A running total that restarts each year",
            lang: "sql",
            setup: "CREATE TABLE monthly (year integer, month integer, cents integer);\nINSERT INTO monthly VALUES (2025, 11, 300), (2025, 12, 500), (2026, 1, 125000), (2026, 2, 121500);",
            code: "SELECT year, month, cents,\n       sum(cents) OVER (PARTITION BY year ORDER BY month) AS year_to_date\nFROM monthly ORDER BY year, month;",
            run: "pglite",
            output: { kind: "table", columns: ["year", "month", "cents", "year_to_date"], rows: [["2025", "11", "300", "300"], ["2025", "12", "500", "800"], ["2026", "1", "125000", "125000"], ["2026", "2", "121500", "246500"]] },
            walkthrough: [
              { lines: [1, 3], md: "`ORDER BY month` inside the window accumulates; `PARTITION BY year` resets at January 2026 (2026 values are the sample star's monthly totals)." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Holes in a series", md: "`LAG` compares with the previous **existing** row, not the previous calendar month. When that matters, build the full grid first (cross join of months and categories)." },
        {
          type: "example",
          example: {
            title: "LAG over a gap vs over a full grid",
            lang: "sql",
            setup: "CREATE TABLE monthly (month integer, category text, cents integer);\nINSERT INTO monthly VALUES (1, 'Books', 100), (3, 'Books', 160), (1, 'Toys', 200), (2, 'Toys', 250), (3, 'Toys', 300);",
            code: "WITH raw AS (\n    SELECT month, category, lag(cents) OVER (PARTITION BY category ORDER BY month) AS lag_raw\n    FROM monthly\n), grid AS (\n    SELECT m.month, c.category, coalesce(x.cents, 0) AS cents\n    FROM (SELECT DISTINCT month FROM monthly) m\n    CROSS JOIN (SELECT DISTINCT category FROM monthly) c\n    LEFT JOIN monthly x ON x.month = m.month AND x.category = c.category\n)\nSELECT g.month, g.cents, r.lag_raw,\n       lag(g.cents) OVER (PARTITION BY g.category ORDER BY g.month) AS lag_grid\nFROM grid g LEFT JOIN raw r USING (month, category)\nWHERE g.category = 'Books' ORDER BY g.month;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "cents", "lag_raw", "lag_grid"], rows: [["1", "100", null, null], ["2", "0", null, "100"], ["3", "160", "100", "0"]] },
            walkthrough: [
              { lines: [1, 3], md: "Books has no sales in month 2: on the raw rows, month 3's previous value is month **1** (100)." },
              { lines: [4, 9], md: "The grid: every month × every category, 0 where there were no sales." },
              { lines: [10, 13], md: "On the grid, month 3 is compared with month 2 (0), the true previous month." },
            ],
          },
        },
      ],
    },
    {
      id: "history",
      heading: "History in reports",
      kicker: "4",
      layout: "wide",
      covers: ["History in reports"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "As-was vs as-is on a type 2 customer",
            desc: "Joining the fact to dim_customer on the fact's customer_key gives the version valid at the time of the sale: the country as-was. Joining that row onward to the current row of the same business key (cur.customer_id = c.customer_id AND cur.is_current) gives the country as-is. A January sale of C003 points at key 3 (DE); its current row is key 13 (ES).",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "f", label: "January sale of C003", sub: "customer_key = 3", shape: "doc" },
              { id: "c", label: "c: key 3, DE", sub: "as-was", tone: "definition" },
              { id: "cur", label: "cur: key 13, ES", sub: "as-is (is_current)", tone: "result" },
            ],
            edges: [
              { from: "f", to: "c", label: "fact's customer_key" },
              { from: "c", to: "cur", label: "same id, is_current" },
            ],
            caption: "Keys from Example 4. Neither answer is wrong: they are different questions, and a report must say which it uses.",
          },
        },
        { type: "callout", tone: "warning", title: "Counting customers", md: "`count(DISTINCT customer_id)`, never `count(DISTINCT customer_key)`: one customer can have several keys." },
        {
          type: "example",
          example: {
            title: "Lines, keys and customers on a versioned dimension",
            lang: "sql",
            setup: "CREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text, country text, is_current boolean);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, customer_key integer REFERENCES dim_customer);\nINSERT INTO dim_customer VALUES (1, 'C001', 'PT', true), (3, 'C003', 'DE', false), (13, 'C003', 'ES', true);\nINSERT INTO fact_sales VALUES (1, 1), (2, 3), (3, 13), (4, 13);",
            code: "SELECT count(*) AS order_lines,\n       count(DISTINCT f.customer_key) AS distinct_keys,\n       count(DISTINCT c.customer_id) AS customers\nFROM fact_sales f JOIN dim_customer c ON c.customer_key = f.customer_key;",
            run: "pglite",
            output: { kind: "table", columns: ["order_lines", "distinct_keys", "customers"], rows: [["4", "3", "2"]] },
            walkthrough: [
              { lines: [1, 4], md: "4 order lines; 3 distinct keys because C003 has two versions; **2** customers by business key." },
            ],
          },
        },
      ],
    },
    {
      id: "reporting-views",
      heading: "Reporting views",
      kicker: "5",
      covers: ["Reporting views"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One definition, many dashboards",
            desc: "Dashboards select from the reporting view rpt_monthly_category and never repeat the joins. The view holds the business definition of revenue over the star. When the definition changes, for example returns are subtracted, it changes in one place. A view stores no data; for expensive definitions a materialised view or aggregate table sits behind it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d1", label: "dashboard A" },
              { id: "d2", label: "dashboard B" },
              { id: "v", label: "rpt_monthly_category", sub: "business definition", tone: "definition" },
              { id: "s", label: "star or MV / aggregate", sub: "Day 150", shape: "db" },
            ],
            edges: [
              { from: "d1", to: "v", label: "SELECT" },
              { from: "d2", to: "v", label: "SELECT" },
              { from: "v", to: "s", label: "joins live here" },
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "Name it for the grain and audience (`rpt_` prefix).",
          "Expose business column names; document it.",
          "Treat it as a **contract**.",
        ] },
      ],
    },
    {
      id: "errors",
      heading: "Common errors in analytical SQL",
      kicker: "6",
      covers: ["Common errors in analytical SQL"],
      blocks: [
        { type: "comparison", title: "Six reporting errors", columns: [{ title: "What goes wrong" }, { title: "Guard" }], rows: [
          { label: "Fan-out", cells: ["joining a table with several rows per key multiplies facts", "join only dimensions of this fact; check the total"], verdict: "bad" },
          { label: "Mixed grains", cells: ["an order-level measure summed over order lines repeats it", "sum at the measure's grain"], verdict: "bad" },
          { label: "Division by zero", cells: ["a ratio over an empty group errors", "`NULLIF(denominator, 0)`"], verdict: "bad" },
          { label: "Percent of percent", cells: ["a share of a share is not a share", "ratios from sums"], verdict: "bad" },
          { label: "Unordered output", cells: ["row order undefined", "`ORDER BY` in every report and test"], verdict: "bad" },
          { label: "Rows as customers", cells: ["`count(*)` counts order lines", "`count(DISTINCT customer_id)`"], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception and why it matters",
      kicker: "7",
      tone: "warning",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "prose", md: "The more tables a query joins, the more likely it is wrong." }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "Joins on surrogate keys to dimensions with **one row per key** neither drop nor multiply facts. The risk: tables that are not dimensions of that fact, and inner joins with missing keys. Verify with a total." }] },
        },
        { type: "callout", tone: "warning", title: "People act on reports", md: "A report with a wrong denominator or a doubled total is worse than no report." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[0], caption: "A star join with share, rank and change in one query.", annotations: [
          { line: 3, note: "Window over an aggregate: `sum(sum(...)) OVER`." },
          { line: 4, note: "Rank within the month." },
          { line: 5, note: "Change from the previous month per category." },
          { line: 9, note: "Grain: month × category." },
        ] },
        { type: "code", lang: "sql", code: SRC[1], caption: "A reporting view with the business definition.", annotations: [
          { line: 2, note: "Additive measures with business names." },
        ] },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["Star join", "Fact joined to dimensions on surrogate keys, grouped by attributes."],
          ["`sum(x) OVER (PARTITION BY g)`", "Total per parent group, for shares."],
          ["`rank() OVER (PARTITION BY g ORDER BY x DESC)`", "Position within the group."],
          ["`lag(x) OVER (PARTITION BY g ORDER BY t)`", "Previous period's value."],
          ["`NULLIF(x, 0)`", "NULL instead of zero, to avoid division errors."],
          ["As-was vs as-is", "Join on the fact's `customer_key` vs on the current row of the business key."],
          ["`count(DISTINCT customer_id)`", "Customers, not versions."],
          ["`CREATE VIEW rpt_...`", "Reporting view with the business definition."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: a three-dimension star join, checked against the fact",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A three-dimension star join, checked against the fact"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[2], caption: "Example 1a: lines 1-14 are the course star (repeated in every example); January revenue by category and country.", annotations: [
          { line: 15, note: "Attributes + measures." },
          { line: 17, note: "Three joins on surrogate keys." },
          { line: 20, note: "Filter on a dimension attribute." },
          { line: 21, note: "The grain." },
          { line: 22, note: "Sorted: order is otherwise undefined." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: "Output shown in the lesson (re-run in PGlite during conversion: identical). `LIMIT 6` returns 4 rows: in this seeded January each category's sales come from one country." },
        { type: "code", lang: "sql", code: SRC[4], caption: "Example 1b: do the groups add up to the fact total?", annotations: [
          { line: 15, note: "Group sums through all three joins." },
          { line: 21, note: "Sum of the groups." },
          { line: 22, note: "The fact alone, same filter." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (re-run in PGlite: identical): no join dropped or multiplied rows." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: share, rank and top group per month",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Share, rank and top group per month"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[6], caption: "Example 2: windows on the grouped CTE.", annotations: [
          { line: 15, note: "Group first: month × category." },
          { line: 21, note: "Share of the month, from sums." },
          { line: 22, note: "Rank in the month." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (re-run in PGlite: identical)." },
        { type: "dataframe", name: "share_pct by month", columns: ["category", "month 1", "month 2"], rows: [["Tools", 32.0, 39.5], ["Toys", 30.6, 34.6], ["Stationery", 28.0, 19.8], ["Books", 9.4, 6.2]], highlight: { rows: [0], tone: "result" }, caption: "Printed shares pivoted: each column sums to about 100 (rounding); Tools ranks 1 in both months (`rank = 1` in an outer query picks it)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: change from the previous month",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Change from the previous month"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[8], caption: "Example 3: `lag` per category; percentage guarded by `NULLIF`.", annotations: [
          { line: 20, note: "Previous month's revenue per category." },
          { line: 23, note: "NULL instead of a division error." },
          { line: 24, note: "Only February (January has no previous: NULL)." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (re-run in PGlite: identical)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: as-was and as-is countries on a type 2 dimension",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: As-was and as-is countries on a type 2 dimension"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[10], caption: "Example 4: C003 moves on 1 February; two February sales use key 13.", annotations: [
          { line: 15, note: "Close key 3." },
          { line: 16, note: "New version, key 13 (ES)." },
          { line: 20, note: "As-was: the fact's key." },
          { line: 21, note: "As-is: the current row of the same business key." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: "Output shown in the lesson (re-run in PGlite: identical). Sales before the move: DE as-was, ES as-is." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: a reporting view and a query on it",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: A reporting view and a query on it"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[12], caption: "Example 5: the definition in a view; the dashboard query repeats no join.", annotations: [
          { line: 15, note: "The business definition." },
          { line: 20, note: "Rank inside the view's result." },
          { line: 21, note: "Best category per month." },
        ] },
        { type: "code", lang: "text", code: SRC[13], caption: "Output shown in the lesson (re-run in PGlite: identical). The view can later become a materialised view without changing this query." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Analytical SQL at work", columns: [{ title: "How" }], rows: [
          { label: "Monthly business review", cells: ["Revenue by category and country with share of month and change from last month: one star join, two windows."] },
          { label: "Regional targets", cells: ["As-was country: each sale stays in the region that applied then."] },
          { label: "Self-service reporting", cells: ["A reporting view per subject area: joins and definitions already written."] },
          { label: "Reconciliation", cells: ["Group sums vs fact total: a standing test on every report query."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Mistake", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Joining a non-dimension table: fact rows multiply.",
            "Dividing by a possibly zero value: the query errors.",
            "`count(DISTINCT customer_key)` for customers: versions inflate it.",
            "Share of a share.",
            "No `ORDER BY`: row order is undefined.",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Verify with a total.",
            "`NULLIF(denominator, 0)`.",
            "Use `customer_id`.",
            "Compute ratios from sums.",
            "Sort every report query.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Pattern", md: "star join and the total check" },
          { term: "Windows", md: "`sum() OVER (PARTITION BY ...)`, `rank()`, `lag()`, `NULLIF`" },
          { term: "History", md: "as-was vs as-is joins on the type 2 customer" },
          { term: "Definitions", md: "`CREATE VIEW rpt_...`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 152 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query", md: "On a later day, without the lesson: per month and category, revenue, share of the month and month-over-month change; wrap it in a view." },
          { title: "Check", md: "Revenue over all rows = fact total; shares per month add up to about 100; the first month's change is NULL.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 152 (the warehouse project)", md: "Design, load, query and document a star end to end. Pick a small process (library loans, deliveries, bookings) and write its grain, two dimensions and two measures in one paragraph." },
      ],
    },
  ],
  takeaways: [
    "A star-join query: fact in the centre, dimensions on surrogate keys, group by attributes, aggregate additive measures.",
    "Always check group totals against the fact total.",
    "Windows on grouped results give share, rank, change from the previous period and running totals.",
    "Join on the fact's key for as-was, to the current row of the business key for as-is; count customers by business key.",
    "Put business definitions in reporting views; guard ratios with `NULLIF`.",
  ],
  omitted: [
    { heading: "Key takeaways", reason: "Carried over as the takeaways (quick revision) card." },
  ],
});
