import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e144.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 sql-syntax */ "SELECT p.category, d.year, d.month,\n       sum(f.amount_cents) AS amount_cents,\n       sum(f.quantity)     AS units\nFROM fact_sales f\nJOIN dim_product p ON p.product_key = f.product_key\nJOIN dim_date    d ON d.date_key    = f.date_key\nGROUP BY p.category, d.year, d.month\nORDER BY p.category, d.year, d.month;",
  /* 1 text */ "dim_date (date_key PK, full_date, year, month)\n        |\n        | 1:N\ndim_customer (customer_key PK, customer_id, customer_name, country, ...) --1:N-- fact_sales\n        (sale_id PK, date_key FK, customer_key FK, product_key FK, quantity, amount_cents)\ndim_product (product_key PK, product_id, product_name, category) --1:N--/",
  /* 2 sql run */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nSELECT (SELECT count(*) FROM fact_sales) AS rows, (SELECT count(DISTINCT sale_id) FROM fact_sales) AS distinct_sales,\n       (SELECT count(*) FROM dim_customer) AS customers, (SELECT count(*) FROM dim_product) AS products,\n       (SELECT count(*) FROM dim_date) AS days;",
  /* 3 output */ "rows | distinct_sales | customers | products | days\n60 | 60 | 12 | 8 | 59",
  /* 4 sql run */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nSELECT sale_id, date_key, customer_key, product_key, quantity, amount_cents\nFROM fact_sales ORDER BY sale_id LIMIT 5;",
  /* 5 output */ "sale_id | date_key | customer_key | product_key | quantity | amount_cents\n1 | 20260104 | 6 | 4 | 2 | 3000\n2 | 20260107 | 11 | 7 | 3 | 6750\n3 | 20260110 | 4 | 2 | 4 | 4000\n4 | 20260113 | 9 | 5 | 1 | 1750\n5 | 20260116 | 2 | 8 | 2 | 5000",
  /* 6 sql run */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nSELECT d.month, sum(f.quantity) AS units, sum(f.amount_cents) AS amount_cents,\n       round(sum(f.amount_cents)::numeric / sum(f.quantity), 1) AS price_correct,\n       round(avg(f.amount_cents::numeric / f.quantity), 1) AS price_avg_of_rows\nFROM fact_sales f JOIN dim_date d ON d.date_key = f.date_key\nGROUP BY d.month ORDER BY d.month;",
  /* 7 output */ "month | units | amount_cents | price_correct | price_avg_of_rows\n1 | 76 | 125000 | 1644.7 | 1625.0\n2 | 74 | 121500 | 1641.9 | 1625.0",
  /* 8 sql run */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nSELECT d.year, d.month, p.category, count(*) AS lines, sum(f.amount_cents) AS amount_cents\nFROM fact_sales f\nJOIN dim_product p ON p.product_key = f.product_key\nJOIN dim_date d ON d.date_key = f.date_key\nGROUP BY d.year, d.month, p.category\nORDER BY d.year, d.month, p.category;",
  /* 9 output */ "year | month | category | lines | amount_cents\n2026 | 1 | Books | 9 | 11750\n2026 | 1 | Stationery | 9 | 35000\n2026 | 1 | Tools | 7 | 40000\n2026 | 1 | Toys | 7 | 38250\n2026 | 2 | Books | 6 | 7500\n2026 | 2 | Stationery | 6 | 24000\n2026 | 2 | Tools | 8 | 48000\n2026 | 2 | Toys | 8 | 42000",
  /* 10 sql run */ "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nCREATE TABLE promo (product_key integer, promo_name text);\nINSERT INTO promo VALUES (1, 'spring'), (1, 'clearance'), (2, 'spring');\nSELECT (SELECT sum(amount_cents) FROM fact_sales WHERE product_key = 1) AS true_total,\n       (SELECT sum(f.amount_cents) FROM fact_sales f JOIN promo r ON r.product_key = f.product_key WHERE f.product_key = 1) AS inflated_total,\n       (SELECT count(*) FROM fact_sales WHERE product_key = 1) AS lines,\n       (SELECT count(*) FROM fact_sales f JOIN promo r ON r.product_key = f.product_key WHERE f.product_key = 1) AS joined_rows;",
  /* 11 output */ "true_total | inflated_total | lines | joined_rows\n5250 | 10500 | 7 | 14",
];

const EX_STAR = "CREATE TABLE dim_date (date_key integer PRIMARY KEY, full_date date NOT NULL, year integer NOT NULL, month integer NOT NULL);\nCREATE TABLE dim_customer (customer_key integer PRIMARY KEY, customer_id text NOT NULL, customer_name text NOT NULL, country text NOT NULL,\n    valid_from date NOT NULL, valid_to date, is_current boolean NOT NULL);\nCREATE TABLE dim_product (product_key integer PRIMARY KEY, product_id text NOT NULL, product_name text NOT NULL, category text NOT NULL);\nCREATE TABLE fact_sales (sale_id integer PRIMARY KEY, date_key integer NOT NULL REFERENCES dim_date, customer_key integer NOT NULL REFERENCES dim_customer,\n    product_key integer NOT NULL REFERENCES dim_product, quantity integer NOT NULL, amount_cents integer NOT NULL);\nINSERT INTO dim_date SELECT to_char(d, 'YYYYMMDD')::int, d::date, extract(year FROM d)::int, extract(month FROM d)::int\nFROM generate_series(date '2026-01-01', date '2026-02-28', interval '1 day') AS d;\nINSERT INTO dim_customer SELECT i, 'C' || lpad(i::text, 3, '0'), 'Customer ' || lpad(i::text, 2, '0'),\n    (ARRAY['PT', 'ES', 'FR', 'DE'])[i % 4 + 1], date '2026-01-01', NULL, true FROM generate_series(1, 12) AS i;\nINSERT INTO dim_product SELECT i, 'P' || lpad(i::text, 3, '0'), 'Product ' || i,\n    (ARRAY['Stationery', 'Books', 'Tools', 'Toys'])[i % 4 + 1] FROM generate_series(1, 8) AS i;\nINSERT INTO fact_sales SELECT i, to_char(date '2026-01-01' + i * 3 % 59, 'YYYYMMDD')::int, i * 5 % 12 + 1, i * 3 % 8 + 1, i % 4 + 1,\n    (i % 4 + 1) * (500 + (i * 3 % 8 + 1) * 250) FROM generate_series(1, 60) AS i;\nCREATE TABLE promo (product_key integer, promo_name text);\nINSERT INTO promo VALUES (1, 'spring'), (1, 'clearance'), (2, 'spring');";
const EX_FIX = "SELECT (SELECT sum(f.amount_cents)\n        FROM fact_sales f\n        JOIN (SELECT product_key, count(*) AS promos FROM promo GROUP BY product_key) r\n          ON r.product_key = f.product_key\n        WHERE f.product_key = 1) AS total_after_fix,\n       (SELECT count(*) FROM promo WHERE product_key = 1) AS promos_for_product_1;";
const EX_PSETUP = "CREATE TABLE lines (line_id int, quantity int, amount_cents int);\nINSERT INTO lines VALUES (1, 1, 100), (2, 9, 1800);";
const EX_PRICE = "SELECT sum(amount_cents) AS amount_cents, sum(quantity) AS units,\n       round(sum(amount_cents)::numeric / sum(quantity), 1) AS price_correct,\n       round(avg(amount_cents::numeric / quantity), 1) AS price_avg_of_rows\nFROM lines;";

/** Handwritten counterpart of content/daily/days/e144.md (Daily engineer path, day 144). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e144",
  sourceHash: "a17b2c7bd6d0",
  title: "Day 144: Dimensional modelling: facts, dimensions, grain",
  summary: "Dimensional modelling organises a warehouse for reading: fact tables of events with additive measures and surrogate keys, surrounded by descriptive dimensions; declare the grain first, compute ratios from additive parts, slice measures with a star join, and watch for joins that change the grain and inflate sums.",
  author: "TE06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE06", notes: ["Content: passed. SRC verbatim vs source fences; all source python/sql/pytest/git outputs re-run (match); new examples re-run (match); annotations and walkthrough ranges checked; static 0 broken/long/crowded; PDF 0 missing/out-of-page/blank. ASCII ER (fence 1) in omittedCode; the er block matches the DDL. Example 3 summed table (32/28 lines, 125000/121500) checked against the printed rows and Example 2. Ratio and promo-fix examples reproduce.", "Visual: passed from text evidence (static check 0 broken/long/crowded; PDF 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank pages; diagram specs read for edge direction, labels, tones and node count). Limitation: the lead's DOM JSON (daily-engineer-06-visual-{desktop,mobile}.json) was not available when this review ended, so overflow, contrast and console errors at 390/1280 px are unchecked."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "A **fact table** against a **dimension table**, and the question each answers.",
          "State the **grain** in one sentence, and why it comes before any column.",
          "Classify measures as **additive, semi-additive, non-additive**; compute an average price correctly from additive parts.",
          "Run a **star join**, and recognise a join that changes the grain and **inflates a sum**.",
          "The four design steps: business process, grain, dimensions, facts.",
        ] },
      ],
    },
    {
      id: "why-second-model",
      heading: "Why a second kind of model",
      kicker: "2",
      covers: ["Understand", "Why a second kind of model"],
      blocks: [
        { type: "compare",
          left: { title: "Normalised (Days 142, 143)", tone: "definition", blocks: [{ type: "prose", md: "Each fact once; suits small frequent writes. Analysts must join many small tables, along a **different path each time**." }] },
          right: { title: "Dimensional", tone: "advanced", blocks: [{ type: "prose", md: "A few large **event** tables surrounded by small **descriptive** tables, joined in **one standard pattern**. A design for reading: accepts some redundancy." }] },
          verdict: "Questions like revenue by country and month, units by category, top ten customers of a quarter become easy and fast.",
        },
      ],
    },
    {
      id: "facts-dimensions",
      heading: "Facts and dimensions",
      kicker: "3",
      layout: "wide",
      covers: ["Facts and dimensions"],
      blocks: [
        { type: "comparison", title: "Fact table against dimension table", columns: [{ title: "Fact table", tone: "result" }, { title: "Dimension table", tone: "definition" }], rows: [
          { label: "Holds", cells: ["events or measurements: a sale, a click, a shipment, a payment", "descriptive context: who, what, where, when"] },
          { label: "Columns", cells: ["**measures** (numbers to sum or average) + **keys** to dimensions", "labels: name, country, category, year, month"] },
          { label: "Answers", cells: ["how much, how many", "by what, for whom"] },
          { label: "Shape", cells: ["millions of rows, about 6 columns", "a few thousand rows, about 20 columns"] },
        ] },
        { type: "er", tables: [
          { name: "dim_date", columns: [{ name: "date_key", type: "integer", pk: true }, { name: "full_date", type: "date", notNull: true }, { name: "year", type: "integer", notNull: true }, { name: "month", type: "integer", notNull: true }] },
          { name: "dim_customer", columns: [{ name: "customer_key", type: "integer", pk: true }, { name: "customer_id", type: "text", notNull: true }, { name: "customer_name", type: "text", notNull: true }, { name: "country", type: "text", notNull: true }], note: "+ valid_from, valid_to, is_current" },
          { name: "fact_sales", columns: [{ name: "sale_id", type: "integer", pk: true }, { name: "date_key", type: "integer", notNull: true, fk: { table: "dim_date", column: "date_key" } }, { name: "customer_key", type: "integer", notNull: true, fk: { table: "dim_customer", column: "customer_key" } }, { name: "product_key", type: "integer", notNull: true, fk: { table: "dim_product", column: "product_key" } }, { name: "quantity", type: "integer", notNull: true }, { name: "amount_cents", type: "integer", notNull: true }], note: "grain: one row per order line" },
          { name: "dim_product", columns: [{ name: "product_key", type: "integer", pk: true }, { name: "product_id", type: "text", notNull: true }, { name: "product_name", type: "text", notNull: true }, { name: "category", type: "text", notNull: true }] },
        ], relations: [
          { from: { table: "fact_sales", column: "date_key" }, to: { table: "dim_date", column: "date_key" }, label: "N : 1" },
          { from: { table: "fact_sales", column: "customer_key" }, to: { table: "dim_customer", column: "customer_key" }, label: "N : 1" },
          { from: { table: "fact_sales", column: "product_key" }, to: { table: "dim_product", column: "product_key" }, label: "N : 1" },
        ], focus: ["fact_sales"], caption: "The sample warehouse (the lesson's text ER sketch redrawn): `fact_sales` in the middle, three dimensions around it." },
      ],
    },
    {
      id: "grain",
      heading: "The grain comes first",
      kicker: "4",
      layout: "wide",
      covers: ["The grain comes first"],
      blocks: [
        { type: "callout", tone: "definition", title: "Grain", md: "The meaning of **one row**, in a sentence. `fact_sales`: **one row per order line**: one product, bought by one customer, on one date, in one quantity." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every decision follows from the grain",
            desc: "Once the grain is declared, it decides which dimensions apply (an order line has a product, an order header does not), which measures make sense (this line's quantity and amount) and how rows can be counted.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "g", label: "grain sentence", sub: "one row per order line", tone: "definition" },
              { id: "d", label: "which dimensions", sub: "a line has a product" },
              { id: "m", label: "which measures", sub: "this line's qty, amount" },
              { id: "c", label: "how rows count", sub: "never twice" },
            ],
            edges: [
              { from: "g", to: "d", label: "decides" },
              { from: "g", to: "m", label: "decides" },
              { from: "g", to: "c", label: "decides" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Grain errors", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Mixed grains in one table: an order's shipping cost repeated on each line, then summed.", "A vague grain: nobody knows whether a row can appear twice."] }] },
          right: { title: "Atomic grain", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["The lowest level the source provides.", "Summarises to any higher level (day, month); a monthly table can never be broken down by day."] }] },
        },
      ],
    },
    {
      id: "measures",
      heading: "Measures: additive, semi-additive, non-additive",
      kicker: "5",
      layout: "wide",
      covers: ["Measures: additive, semi-additive and non-additive"],
      blocks: [
        { type: "comparison", title: "How a measure may be aggregated", rowHeader: "Kind", columns: [{ title: "Sum across" }, { title: "Example" }, { title: "Instead" }], rows: [
          { label: "Additive", cells: ["every dimension", "`quantity`, `amount_cents`", "just sum"], verdict: "good" },
          { label: "Semi-additive", cells: ["some dimensions, **not time**", "account balance: add across customers on one day", "average, or the last value, over days"], verdict: "neutral" },
          { label: "Non-additive", cells: ["nothing", "unit price, percentage, ratio", "store the additive parts; compute the ratio at query time"], verdict: "bad" },
        ], note: "Average unit price = `sum(amount_cents) / sum(quantity)`, not the average of per-row prices. Store `amount_cents` as an integer (Day 101) so sums are exact." },
        {
          type: "example",
          example: {
            title: "Why the average of row prices is wrong",
            lang: "sql",
            setup: EX_PSETUP,
            code: EX_PRICE,
            run: "pglite",
            output: { kind: "table", columns: ["amount_cents", "units", "price_correct", "price_avg_of_rows"], rows: [["1900", "10", "190.0", "150.0"]] },
            walkthrough: [
              { lines: [1, 1], md: "Two lines: 1 unit at 100 cents, 9 units at 200 cents each. Additive parts: 1900 cents, 10 units." },
              { lines: [2, 2], md: "Ratio of sums: **190.0**, the real price per unit sold." },
              { lines: [3, 4], md: "Average of the two row prices (100, 200): **150.0**. The 1-unit line weighs as much as the 9-unit line." },
            ],
          },
        },
      ],
    },
    {
      id: "dimension-attributes",
      heading: "Dimension attributes",
      kicker: "6",
      covers: ["Dimension attributes"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "What analysts **group and filter by**: country, category, month. Usually text.",
          "Labels people actually use, spelled consistently, including derived ones (`year`, `month` in `dim_date`) so queries need not compute them.",
        ] },
        { type: "compare",
          left: { title: "Surrogate key", tone: "definition", blocks: [{ type: "prose", md: "`customer_key`: a meaningless integer the **warehouse** assigns." }] },
          right: { title: "Business key", tone: "graphite", blocks: [{ type: "prose", md: "`customer_id`: comes from the **source**." }] },
          verdict: "Each dimension row has both. Day 145 explains why.",
        },
      ],
    },
    {
      id: "design-steps",
      heading: "The four design steps",
      kicker: "7",
      covers: ["The four design steps"],
      blocks: [
        { type: "steps", items: [
          { title: "1. Choose the business process", md: "sales, shipments, support tickets." },
          { title: "2. Declare the grain", tone: "definition" },
          { title: "3. Identify the dimensions", md: "that describe each row at that grain." },
          { title: "4. Identify the facts", md: "the measures at that grain.", tone: "result" },
        ] },
        { type: "callout", tone: "warning", title: "A dimension that does not fit", md: "A \"supplier\" for a fact whose rows do not involve one supplier: the grain or the dimension is wrong." },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconceptions",
      kicker: "8",
      tone: "warning",
      covers: ["Common misconception"],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["The star shape is only about speed.", "Joining more tables only adds columns."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["First benefit: **consistent meaning**. Revenue by category = one fact table + one product dimension, no ambiguity about which rows count.", "A table with several rows per key **multiplies** fact rows and inflates every sum: the total becomes a multiple of the true one. Check totals before and after each join."] }] },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "The model decides which questions are easy, slow or **wrong**. A clear grain and additive measures prevent the most expensive reporting error: **totals that are quietly doubled**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[0], caption: "The standard star-join shape.", annotations: [
          { line: 2, note: "Measures aggregated." },
          { line: 4, note: "Fact in the middle." },
          { line: 5, note: "Dimensions by surrogate key." },
          { line: 7, note: "Descriptive columns grouped." },
        ] },
        { type: "table", columns: ["Item", "What it means"], rows: [
          ["Grain", "One row per order line in `fact_sales`."],
          ["Measure", "`quantity`, `amount_cents` (additive)."],
          ["Dimension key", "`date_key`, `customer_key`, `product_key` (surrogate integers)."],
          ["Business key", "`customer_id`, `product_id` from the source."],
          ["Average price", "`sum(amount_cents) / sum(quantity)`, not `avg` of a per-row price."],
          ["Star join", "Fact joined to dimensions on surrogate keys."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: look at the grain",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Look at the grain"],
      blocks: [
        { type: "callout", tone: "definition", title: "The sample warehouse", md: "Every SQL block builds it in PGlite (lines 1 to 14): 12 customers, 8 products, 59 days (1 January to 28 February 2026) and 60 generated sales." },
        { type: "code", lang: "sql", code: SRC[2], caption: "Example 1a: row counts; `sale_id` identifies a row.", annotations: [
          { line: 7, note: "One row per day: key 20260101..." },
          { line: 13, note: "60 generated order lines." },
          { line: 15, note: "Rows = distinct sale_id: one part of checking the grain." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: "Output shown in the lesson (re-run in PGlite: matches)." },
        { type: "code", lang: "sql", code: SRC[4], caption: "Example 1b: five rows of `fact_sales`.", annotations: [
          { line: 15, note: "Keys and measures only." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (re-run in PGlite: matches)." },
        { type: "dataframe", name: "fact_sales (first 5, printed)", columns: ["sale_id", "date_key", "customer_key", "product_key", "quantity", "amount_cents"], rows: [[1, 20260104, 6, 4, 2, 3000], [2, 20260107, 11, 7, 3, 6750], [3, 20260110, 4, 2, 4, 4000], [4, 20260113, 9, 5, 1, 1750], [5, 20260116, 2, 8, 2, 5000]], highlight: { cols: [4, 5], tone: "result" }, caption: "Each row is one order line: three dimension keys, two additive measures (highlighted)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: additive and non-additive measures",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 2: Additive and non-additive measures"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[6], caption: "Example 2: both prices cast to `numeric` before rounding.", annotations: [
          { line: 15, note: "Additive: summed freely." },
          { line: 16, note: "Correct: ratio of sums." },
          { line: 17, note: "Wrong: each line counts equally." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (re-run in PGlite: matches). 1644.7 vs 1625.0 in January: the average of rows ignores quantity." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: a star-join query",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 3: A star-join query"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[8], caption: "Example 3: revenue by category and month; January and February are the only months in `dim_date`.", annotations: [
          { line: 17, note: "Product dimension: category." },
          { line: 18, note: "Date dimension: year, month." },
          { line: 19, note: "Descriptive columns grouped." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (re-run in PGlite: matches)." },
        { type: "table", columns: ["month", "lines", "amount_cents"], rows: [[1, 32, 125000], [2, 28, 121500]], caption: "Summed from the printed rows: 32 + 28 = 60 lines, and the amounts equal Example 2's monthly `amount_cents`. A star join keeps the grain." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: a join that changes the grain",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 4: A join that changes the grain"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[10], caption: "Example 4: product 1 has two promotions.", annotations: [
          { line: 16, note: "Product 1 twice." },
          { line: 17, note: "True total." },
          { line: 18, note: "Each sale repeated per promo." },
          { line: 20, note: "Row count after the join." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: "Output shown in the lesson (re-run in PGlite: matches)." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["fact_sales, product 1", "value"], rows: [["lines", 7], ["sum(amount_cents)", 5250]] },
            { type: "table", columns: ["product_key", "promo_name"], rows: [[1, "spring"], [1, "clearance"], [2, "spring"]], highlightRows: [0, 1], tone: "warning" },
          ],
          op: "JOIN promo ON product_key",
          opLang: "sql",
          output: { type: "table", columns: ["after the join", "value"], rows: [["rows", 14], ["sum(amount_cents)", 10500]], tone: "warning" },
          caption: "Printed numbers: two promotions per key double the rows and the sum. The grain silently became \"order line × promotion\".",
        },
        {
          type: "example",
          example: {
            title: "The fix: aggregate promotions to the fact's grain first",
            lang: "sql",
            setup: EX_STAR,
            code: EX_FIX,
            run: "pglite",
            output: { kind: "table", columns: ["total_after_fix", "promos_for_product_1"], rows: [["5250", "2"]] },
            walkthrough: [
              { lines: [1, 5], md: "Setup = Example 4's warehouse and `promo`. Collapse `promo` to **one row per product_key** before joining: the total is the true 5250 again." },
              { lines: [6, 6], md: "The promotion count is still available, as a column at the right grain." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Dimensional models at work", columns: [{ title: "How" }], rows: [
          { label: "Retail reporting", cells: ["Sales by store, product and day: one order-line fact table and conformed dimensions shared by finance, marketing and operations."] },
          { label: "Self-service BI", cells: ["Analysts drag `category` and `month` into a tool; the star gives one obvious join path and consistent results."] },
          { label: "Auditable totals", cells: ["The stated grain lets a reviewer check a number is a sum of order lines and nothing else."] },
          { label: "Pipeline design", cells: ["Integer cents and additive parts of ratios decide which aggregates can be precomputed later (Day 150)."] },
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
            "Vague grain: mixed levels double count.",
            "Averaging a ratio: `avg(price)`.",
            "Totals multiplied by a join.",
            "Descriptions in the fact table.",
            "Money as floats.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Write the grain sentence.",
            "`sum(amount) / sum(quantity)`.",
            "Compare the total before and after each join.",
            "Keep country text in the dimension.",
            "Integer cents.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Four steps", md: "process, grain, dimensions, facts" },
          { term: "Measures", md: "additive, semi-additive (not across time), non-additive" },
          { term: "Keys", md: "business key vs surrogate key" },
          { term: "Habit", md: "check totals around every join" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 145 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Design", md: "Grain sentence for an invoicing process; its dimensions and measures, each marked additive or not." },
          { title: "Build", md: "A six-row fact table in PGlite or SQLite." },
          { title: "Check yourself", md: "The average price as a ratio differs from the average of row prices.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 145 (star schema design)", md: "Look at `dim_customer`: what should happen to a fact row if a customer's country changes next year?" },
      ],
    },
  ],
  takeaways: [
    "Facts record events with measures and keys; dimensions describe who, what, where, when.",
    "Declare the grain in one sentence before choosing columns; prefer the atomic grain.",
    "Additive measures sum everywhere; ratios are computed from additive parts.",
    "A star join uses surrogate keys and groups by dimension attributes.",
    "A join to a many-per-key table changes the grain and inflates sums.",
  ],
  omittedCode: [
    { index: 1, reason: "Text sketch of the sample warehouse's tables and 1:N links; redrawn natively as the ER diagram in section 3." },
  ],
});
