import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-historical-data.md (/notes/dwh-historical-data). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-historical-data",
  sourceHash: "49d4a4bf2d39",
  title: "Historical data: what did we know, and when?",
  summary: "How a warehouse keeps history the sources forget: SCD Type 2 dimensions, append-only facts and periodic snapshots, audit columns and retention; point-in-time joins and as-of queries in PostgreSQL; and bi-temporal data.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-historical-data.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (no Northwind figures quoted; both printed source issues (TEMP dim_customer re-create error, one-version as-of table) labelled in captions); walkthrough and annotation line refs checked against the code. Half-open point-in-time join and as-of filters verified on a two-version SCD2 table; bi-temporal table is labelled illustrative.", "Visual passed: static 0 broken/long lines/crowded; PDF 10 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: sources forget, the warehouse remembers",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "Source systems usually keep **only the current state**. The warehouse is where history lives, so it must be **captured deliberately**." },
        { type: "callout", tone: "definition", title: "Historical data management", md: "How a warehouse **records change over time** and how users **query** it." },
        {
          type: "glossary",
          items: [
            { term: "Dimension history", md: "**SCD Type 2** rows with validity ranges.", tag: "dimensions" },
            { term: "Fact history", md: "**Append-only** transaction facts and **periodic snapshots**.", tag: "facts" },
            { term: "Audit metadata", md: "**Load timestamps** and **batch ids**.", tag: "audit" },
            { term: "Retention", md: "How long each layer keeps data, and **how it is archived**.", tag: "retention" },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Without history you cannot **reproduce last quarter's report**.",
            "You cannot **analyse trends**.",
            "You cannot **audit a number**.",
          ],
        },
        { type: "margin", tone: "warning", md: "Regulations may also require **keeping, or deleting**, data for set periods." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: four techniques",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Four ways to work with history",
          rowHeader: "Technique",
          columns: [{ title: "What it does" }],
          rows: [
            { label: "Point-in-time join", cells: ["Join a fact to the **dimension version valid on the event date**."] },
            { label: "As-of query", cells: ["Filter dimension versions to those **valid on a chosen date**."] },
            { label: "Snapshots", cells: ["Store state **per period** (daily stock, monthly balances), because it **cannot be rebuilt later**."] },
            { label: "Bi-temporal", cells: ["Track business validity **and** when the warehouse learned of it (`loaded_at`)."] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Point-in-time: each order meets the version valid that day",
            desc: "ALFKI's Berlin version is valid until 1997-07-01 and the Munich version from that day on. Orders on 1997-04-25 and 1997-06-30 fall in the Berlin range. Orders on 1997-07-01 and 1998-01-15 fall in the Munich range.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "1997-04-25", sub: "order: Berlin" },
              { id: "b", label: "1997-06-30", sub: "order: Berlin" },
              { id: "c", label: "1997-07-01", sub: "move; order: Munich", tone: "highlight" },
              { id: "d", label: "1998-01-15", sub: "order: Munich", tone: "result" },
            ],
            edges: [
              { from: "a", to: "b" },
              { from: "b", to: "c" },
              { from: "c", to: "d" },
            ],
            caption: "The ranges are **half-open**: `valid_from <= date < valid_to`, so an order on the move day itself goes to Munich. Dates from the sample in section 7.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: point-in-time join and as-of filter",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `-- point-in-time join
JOIN dim_customer d
  ON d.customer_id = f.customer_id
 AND f.order_date >= d.valid_from
 AND f.order_date <  d.valid_to

-- as-of query
WHERE DATE :as_of >= valid_from AND DATE :as_of < valid_to`,
          caption: "As printed (fragments). `:as_of` is a placeholder for a date parameter, not runnable SQL on its own.",
          annotations: [
            { line: 3, note: "Match the **natural key** first." },
            { line: 4, note: "Lines 4 and 5: the event date falls **inside** the version's range.", tone: "definition" },
            { line: 5, note: "Strict `<` on `valid_to`: the boundary day belongs to the **next** version.", tone: "result" },
            { line: 8, note: "Same test, with one chosen date instead of each fact's date." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a monthly periodic snapshot",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "A monthly **periodic snapshot** of order counts per customer, with change versus the previous month:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE snap_customer_month AS
SELECT date_trunc('month', order_date)::date AS snapshot_month,
       customer_id,
       COUNT(*) AS orders
FROM orders
GROUP BY 1, 2;

SELECT customer_id, snapshot_month, orders,
       orders - LAG(orders) OVER (PARTITION BY customer_id ORDER BY snapshot_month) AS change
FROM snap_customer_month
ORDER BY customer_id, snapshot_month
LIMIT 5;`,
          caption: "As printed. It reads the site's Northwind `orders`.",
          annotations: [
            { line: 2, note: "Every date in a month collapses to its **first day**.", tone: "definition" },
            { line: 9, note: "`LAG` reads the **previous snapshot row** of the same customer.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The snapshot on eight sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS snap_customer_month, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);
INSERT INTO orders VALUES
  (1, 'ALFKI', '1997-01-10'), (2, 'ALFKI', '1997-01-25'), (3, 'ALFKI', '1997-02-03'),
  (4, 'ALFKI', '1997-03-15'), (5, 'ALFKI', '1997-03-20'), (6, 'ALFKI', '1997-03-28'),
  (7, 'BONAP', '1997-01-05'), (8, 'BONAP', '1997-03-09');`,
            code: `CREATE TABLE snap_customer_month AS
SELECT date_trunc('month', order_date)::date AS snapshot_month,
       customer_id,
       COUNT(*) AS orders
FROM orders
GROUP BY 1, 2;

SELECT customer_id, snapshot_month, orders,
       orders - LAG(orders) OVER (PARTITION BY customer_id ORDER BY snapshot_month) AS change
FROM snap_customer_month
ORDER BY customer_id, snapshot_month
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "snapshot_month", "orders", "change"], rows: [["ALFKI", "1997-01-01", "2", null], ["ALFKI", "1997-02-01", "1", "-1"], ["ALFKI", "1997-03-01", "3", "2"], ["BONAP", "1997-01-01", "1", null], ["BONAP", "1997-03-01", "1", "0"]] },
            walkthrough: [
              { lines: [2, 6], md: "One snapshot row per customer per month **with at least one order**." },
              { lines: [9, 9], md: "A customer's first month has no previous row, so `change` is NULL." },
              { lines: [9, 9], md: "BONAP has **no February row**, so March is compared with January (change 0). Months with no orders are missing, not zero." },
            ],
            outputNote: "The printed query without `TEMP`. The eight orders are sample rows typed here.",
          },
        },
        { type: "margin", tone: "warning", md: "To get a zero for an empty month, generate every month (for example from a date dimension) and `LEFT JOIN` the counts to it." },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: capture on every load",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From current-state sources to kept history",
            desc: "The source holds only the current state and feeds a daily staging snapshot. Staging feeds SCD2 dimensions and append-only facts. Facts feed periodic snapshots. Both SCD2 dimensions and facts move old partitions to an archive.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Source", sub: "current state only", shape: "db" },
              { id: "stg", label: "Daily staging snapshot" },
              { id: "scd", label: "SCD2 dimensions", tone: "definition" },
              { id: "facts", label: "Append-only facts", tone: "definition" },
              { id: "snap", label: "Periodic snapshots", tone: "result" },
              { id: "archive", label: "Archive old partitions", shape: "db", tone: "advanced" },
            ],
            edges: [
              { from: "src", to: "stg" },
              { from: "stg", to: "scd" },
              { from: "stg", to: "facts" },
              { from: "facts", to: "snap" },
              { from: "scd", to: "archive" },
              { from: "facts", to: "archive" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. Each load captures state; dimensions keep versions, facts append, and old partitions move to **cheaper storage**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: point-in-time and as-of",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Point-in-time reporting with an SCD Type 2 customer dimension. ALFKI moved to **Munich on 1997-07-01**; each order is attributed to the city valid on its date." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,
  city         text,
  valid_from   date NOT NULL,
  valid_to     date NOT NULL,
  is_current   boolean NOT NULL
);

INSERT INTO dim_customer (customer_id, city, valid_from, valid_to, is_current)
SELECT customer_id, city, DATE '1990-01-01',
       CASE WHEN customer_id = 'ALFKI' THEN DATE '1997-07-01' ELSE DATE '9999-12-31' END,
       customer_id <> 'ALFKI'
FROM customers
UNION ALL
SELECT 'ALFKI', 'Munich', DATE '1997-07-01', DATE '9999-12-31', true;

SELECT o.order_id, o.order_date, d.customer_key, d.city
FROM orders o
JOIN dim_customer d
  ON d.customer_id = o.customer_id
 AND o.order_date >= d.valid_from
 AND o.order_date <  d.valid_to
WHERE o.customer_id = 'ALFKI'
ORDER BY o.order_date;`,
          caption: "As printed. It reads the site's Northwind `customers` and `orders`.",
          annotations: [
            { line: 12, note: "ALFKI's current city row is **closed** on 1997-07-01; everyone else stays open to 9999-12-31." },
            { line: 13, note: "So ALFKI's first row is **not current**." },
            { line: 16, note: "The **new version**: Munich from 1997-07-01.", tone: "result" },
            { line: 22, note: "Lines 22 and 23: the half-open range test.", tone: "definition" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Point-in-time join on five sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer, orders, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, city text);
INSERT INTO customers VALUES ('ALFKI', 'Berlin'), ('BONAP', 'Marseille');
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);
INSERT INTO orders VALUES
  (10643, 'ALFKI', '1997-04-25'), (10692, 'ALFKI', '1997-06-30'),
  (10702, 'ALFKI', '1997-07-01'), (10835, 'ALFKI', '1998-01-15'),
  (10730, 'BONAP', '1997-11-05');`,
            code: `CREATE TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,
  city         text,
  valid_from   date NOT NULL,
  valid_to     date NOT NULL,
  is_current   boolean NOT NULL
);

INSERT INTO dim_customer (customer_id, city, valid_from, valid_to, is_current)
SELECT customer_id, city, DATE '1990-01-01',
       CASE WHEN customer_id = 'ALFKI' THEN DATE '1997-07-01' ELSE DATE '9999-12-31' END,
       customer_id <> 'ALFKI'
FROM customers
UNION ALL
SELECT 'ALFKI', 'Munich', DATE '1997-07-01', DATE '9999-12-31', true;

SELECT o.order_id, o.order_date, d.customer_key, d.city
FROM orders o
JOIN dim_customer d
  ON d.customer_id = o.customer_id
 AND o.order_date >= d.valid_from
 AND o.order_date <  d.valid_to
WHERE o.customer_id = 'ALFKI'
ORDER BY o.order_date;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "order_date", "customer_key", "city"], rows: [["10643", "1997-04-25", "1", "Berlin"], ["10692", "1997-06-30", "1", "Berlin"], ["10702", "1997-07-01", "3", "Munich"], ["10835", "1998-01-15", "3", "Munich"]] },
            walkthrough: [
              { lines: [10, 16], md: "Keys: ALFKI Berlin = **1**, BONAP = **2**, ALFKI Munich = **3**." },
              { lines: [22, 23], md: "1997-06-30 is before the move: Berlin. 1997-07-01 is **on** the move day: `>= valid_from` of Munich, `<` fails for Berlin." },
            ],
            outputNote: "The printed query without `TEMP`. Customers and orders are sample rows typed here (the order ids echo real Northwind ALFKI orders; the site's own dataset has different dates).",
          },
        },
        { type: "prose", md: "An **as-of** query: which city did each customer have on 1997-01-01?" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_customer AS
SELECT customer_id, city, DATE '1990-01-01' AS valid_from, DATE '9999-12-31' AS valid_to
FROM customers;

SELECT customer_id, city
FROM dim_customer
WHERE DATE '1997-01-01' >= valid_from AND DATE '1997-01-01' < valid_to
ORDER BY customer_id
LIMIT 3;`,
          caption: "As printed. Two caveats: this table has **one version per customer**, so the as-of filter returns every row; and run in the same session after the block above, `CREATE TEMP TABLE dim_customer` fails with `relation \"dim_customer\" already exists`.",
          annotations: [
            { line: 7, note: "The as-of test: the chosen date inside the range.", tone: "definition" },
          ],
        },
        {
          type: "example",
          example: {
            title: "As-of 1997-01-01 on a two-version dimension",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer;
CREATE TABLE dim_customer (customer_key int PRIMARY KEY, customer_id text, city text, valid_from date, valid_to date);
INSERT INTO dim_customer VALUES
  (1, 'ALFKI', 'Berlin',    '1990-01-01', '1997-07-01'),
  (2, 'BONAP', 'Marseille', '1990-01-01', '9999-12-31'),
  (3, 'ALFKI', 'Munich',    '1997-07-01', '9999-12-31');`,
            code: `SELECT customer_id, city
FROM dim_customer
WHERE DATE '1997-01-01' >= valid_from AND DATE '1997-01-01' < valid_to
ORDER BY customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city"], rows: [["ALFKI", "Berlin"], ["BONAP", "Marseille"]] },
            walkthrough: [
              { lines: [3, 3], md: "On 1997-01-01 only ALFKI's **Berlin** version is valid: one row per customer." },
            ],
            outputNote: "The printed as-of filter applied to an SCD2 table built here (three sample versions), so the date actually matters.",
          },
        },
        {
          type: "example",
          example: {
            title: "Same dimension, as of 1998-01-01",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer;
CREATE TABLE dim_customer (customer_key int PRIMARY KEY, customer_id text, city text, valid_from date, valid_to date);
INSERT INTO dim_customer VALUES
  (1, 'ALFKI', 'Berlin',    '1990-01-01', '1997-07-01'),
  (2, 'BONAP', 'Marseille', '1990-01-01', '9999-12-31'),
  (3, 'ALFKI', 'Munich',    '1997-07-01', '9999-12-31');`,
            code: `SELECT customer_id, city
FROM dim_customer
WHERE DATE '1998-01-01' >= valid_from AND DATE '1998-01-01' < valid_to
ORDER BY customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city"], rows: [["ALFKI", "Munich"], ["BONAP", "Marseille"]] },
            walkthrough: [
              { lines: [3, 3], md: "A later date picks ALFKI's **Munich** version instead." },
            ],
            outputNote: "Same sample versions; only the as-of date changed.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "How do you report last year's sales by the customer's region at that time?", "What is a periodic snapshot?", "What is bi-temporal data?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why must inventory levels be snapshotted rather than recomputed later?", md: "The source keeps **only the current stock**; past levels are overwritten. Unless you store a snapshot, the history is lost." },
            { title: "What does a point-in-time join need on the dimension?", md: "**Non-overlapping** validity ranges per natural key (`valid_from`, `valid_to`) **covering every event date**." },
            { title: "How do you apply a 3-year retention rule to a large fact?", md: "**Partition by date** and detach or drop partitions older than three years **on a schedule**." },
            { title: "How do you report last year's sales by the customer's region at that time?", md: "Use an **SCD Type 2** customer dimension and join facts to the version valid on the order date (or **store that version's surrogate key** on the fact at load time)." },
            { title: "What is a periodic snapshot?", md: "A fact table that records the **state of something at regular intervals**, such as daily stock per product. It captures history the source does not keep." },
            { title: "What is bi-temporal data?", md: "Data with **two timelines**: when a fact was true in the business (**valid time**) and when the system recorded it (**transaction time**). It lets you reproduce what a report showed on a past date." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "city", "valid_from", "loaded_at"],
          rows: [["ALFKI", "Berlin", "1990-01-01", "1996-01-02"], ["ALFKI", "Munich", "1997-07-01", "1997-07-20"]],
          caption: "Bi-temporal, illustrated: the move was **true from** 1997-07-01 (valid time) but the warehouse **learned it on** 1997-07-20 (`loaded_at`). A report run on 1997-07-10 showed Berlin; filtering on `loaded_at` reproduces it.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Joining facts to the **current dimension row only**, which rewrites history.",
            "**Overlapping** validity ranges that duplicate fact rows.",
            "**Updating facts in place** instead of appending corrections.",
            "Keeping everything forever in **hot storage**.",
          ],
        },
      ],
    },
    {
      id: "best-practices",
      heading: "Performance and best practices",
      kicker: "10",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Index `(natural_key, valid_from)` for point-in-time joins.",
            "**Store surrogate keys on facts at load time** so reports need no range join.",
            "**Partition** history by date; archive cold partitions.",
            "Record `loaded_at` and a **batch id** on every row.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "History must be captured on load; sources forget it.",
    "SCD2 for dimensions, append-only facts, snapshots for state.",
    "Point-in-time join on valid_from <= date < valid_to.",
    "Audit columns: loaded_at, batch id.",
    "Partition and archive for retention.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
