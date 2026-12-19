import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-partitioning.md (/notes/dwh-partitioning). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-partitioning",
  sourceHash: "803f92b9f4d8",
  title: "Partitioning: let the database skip what you did not ask for",
  summary: "PostgreSQL declarative partitioning by RANGE, LIST and HASH; inclusive FROM and exclusive TO bounds, routing and the DEFAULT partition; pruning shown in real query plans; rolling off a year with DETACH PARTITION; and the rules that keep pruning working.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-partitioning.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (85/82/83 routed lines; detach result 1997-02-02, 66); walkthrough and annotation line refs checked against the code. PostgreSQL claims verified: FROM inclusive/TO exclusive routing, DEFAULT partition, pruning on the raw key (1 partition) vs EXTRACT (3 partitions) in real plans, DETACH keeps the table, PK must include the partition key (error text real).", "Visual passed: static 0 broken/long lines/crowded; PDF 10 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one logical table, many physical pieces",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "A fact table grows by millions of rows a month, but most queries ask about **the last few months**. Partitioning lets the database **skip everything else**." },
        { type: "callout", tone: "definition", title: "Partitioning", md: "Splits **one logical table** into physical pieces (**partitions**) by a key. PostgreSQL supports **declarative** partitioning." },
        {
          type: "comparison",
          title: "Three partitioning methods",
          rowHeader: "Method",
          columns: [{ title: "Splits by" }, { title: "Typical key" }],
          rows: [
            { label: "RANGE", cells: ["Value **ranges**", "Dates"] },
            { label: "LIST", cells: ["**Discrete** values", "Country, region"] },
            { label: "HASH", cells: ["Hash **modulus**, to spread rows evenly", "A key with no natural range"] },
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
          type: "glossary",
          items: [
            { term: "Pruning", md: "Queries filtered on the key **read only matching partitions**.", tag: "reads" },
            { term: "Maintenance", md: "**Drop or detach** an old month instantly instead of a huge `DELETE`.", tag: "lifecycle" },
            { term: "Loads", md: "Load into a **new partition** and **attach** it.", tag: "writes" },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: bounds, routing and pruning",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "The **parent** table holds **no data**.",
            "Each partition has bounds: `FROM` is **inclusive**, `TO` is **exclusive**.",
            "Rows are **routed on insert**.",
            "A `DEFAULT` partition catches rows that **fit no range**.",
            "The planner **removes partitions** that cannot match the `WHERE` clause.",
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where boundary dates are routed",
            desc: "A row dated 1996-12-31 goes to the 1996 partition. A row dated 1997-01-01 goes to the 1997 partition, because FROM is inclusive. A row dated 1998-01-01 goes to the 1998 partition, because the 1997 partition's TO is exclusive. A row dated 1999-03-01 goes to the DEFAULT partition when one exists.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d1", label: "1996-12-31" },
              { id: "d2", label: "1997-01-01", tone: "highlight" },
              { id: "d3", label: "1998-01-01", tone: "highlight" },
              { id: "d4", label: "1999-03-01", tone: "warning" },
              { id: "p96", label: "_1996", sub: "1996-01-01 to 1997-01-01", shape: "db" },
              { id: "p97", label: "_1997", sub: "1997-01-01 to 1998-01-01", shape: "db" },
              { id: "p98", label: "_1998", sub: "1998-01-01 to 1999-01-01", shape: "db" },
              { id: "pd", label: "DEFAULT", sub: "fits no range", shape: "db", tone: "warning" },
            ],
            edges: [
              { from: "d1", to: "p96" },
              { from: "d2", to: "p97", label: "FROM inclusive" },
              { from: "d3", to: "p98", label: "TO exclusive" },
              { from: "d4", to: "pd" },
            ],
            caption: "Without a `DEFAULT` partition the last insert fails: `no partition of relation \"f\" found for row` (PGlite error, run while converting this note on a one-partition table named `f`).",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: parent, partition, detach",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE fact_sales (
  order_date date NOT NULL,
  order_id   int,
  revenue    numeric(12,2)
) PARTITION BY RANGE (order_date);

CREATE TABLE fact_sales_1997 PARTITION OF fact_sales
  FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');

ALTER TABLE fact_sales DETACH PARTITION fact_sales_1996;   -- archive`,
          caption: "As printed (a sketch: `fact_sales_1996` is assumed to exist).",
          annotations: [
            { line: 5, note: "The **parent**: declares the key, stores no rows.", tone: "definition" },
            { line: 8, note: "One year: `1997-01-01` **in**, `1998-01-01` **out**.", tone: "result" },
            { line: 10, note: "Detach: the year becomes a **standalone table**, instantly." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a yearly range-partitioned sales fact",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_sales (
  order_date date NOT NULL,
  order_id   int  NOT NULL,
  product_id int  NOT NULL,
  revenue    numeric(12,2)
) PARTITION BY RANGE (order_date);

CREATE TEMP TABLE fact_sales_1996 PARTITION OF fact_sales FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TEMP TABLE fact_sales_1997 PARTITION OF fact_sales FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TEMP TABLE fact_sales_1998 PARTITION OF fact_sales FOR VALUES FROM ('1998-01-01') TO ('1999-01-01');

INSERT INTO fact_sales
SELECT o.order_date, o.order_id, od.product_id,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2)
FROM orders o JOIN order_details od ON od.order_id = o.order_id;

SELECT tableoid::regclass AS partition, COUNT(*) AS rows
FROM fact_sales
GROUP BY 1
ORDER BY 1;`,
          caption: "As printed. On the site's Northwind data it routed **85 / 82 / 83** lines to 1996 / 1997 / 1998 (run while converting this note).",
          annotations: [
            { line: 12, note: "One `INSERT` into the **parent**; each row is routed by its date.", tone: "result" },
            { line: 17, note: "`tableoid::regclass` names the **partition** each row lives in.", tone: "definition" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Routing eight sample lines",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, order_details, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, '1996-07-04', 32.38), (10300, '1996-09-09', 17.68),
  (10400, '1997-01-01', 83.93), (10500, '1997-04-09', 42.68), (10700, '1997-10-10', 65.10),
  (10808, '1998-01-01', 45.53), (11077, '1998-05-06', 8.53);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2));
INSERT INTO order_details VALUES
  (10248, 11, 14.00, 12, 0), (10248, 42, 9.80, 10, 0),
  (10300, 66, 13.60, 30, 0),
  (10400, 29, 99.00, 21, 0), (10500, 15, 15.50, 12, 0.05), (10700, 1, 18.00, 5, 0.2),
  (10808, 56, 38.00, 20, 0.15), (11077, 2, 19.00, 24, 0.2);`,
            code: `CREATE TABLE fact_sales (
  order_date date NOT NULL,
  order_id   int  NOT NULL,
  product_id int  NOT NULL,
  revenue    numeric(12,2)
) PARTITION BY RANGE (order_date);

CREATE TABLE fact_sales_1996 PARTITION OF fact_sales FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TABLE fact_sales_1997 PARTITION OF fact_sales FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TABLE fact_sales_1998 PARTITION OF fact_sales FOR VALUES FROM ('1998-01-01') TO ('1999-01-01');

INSERT INTO fact_sales
SELECT o.order_date, o.order_id, od.product_id,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2)
FROM orders o JOIN order_details od ON od.order_id = o.order_id;

SELECT tableoid::regclass AS partition, COUNT(*) AS rows
FROM fact_sales
GROUP BY 1
ORDER BY 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["partition", "rows"], rows: [["fact_sales_1996", "3"], ["fact_sales_1997", "3"], ["fact_sales_1998", "2"]] },
            walkthrough: [
              { lines: [9, 9], md: "Order 10400 is dated **1997-01-01**: `FROM` is inclusive, so it lands in 1997." },
              { lines: [10, 10], md: "Order 10808 is dated **1998-01-01**: excluded by 1997's `TO`, so it lands in 1998." },
              { lines: [17, 20], md: "1996 holds order 10248's two lines plus 10300: **3** rows." },
            ],
            outputNote: "The printed query without `TEMP`. Orders and lines are sample rows typed here, with two dates placed on partition boundaries.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: route on insert, prune on read",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A date filter reaches only the matching child",
            desc: "The fact_sales parent holds no data and has three children: fact_sales_1996, fact_sales_1997 and fact_sales_1998. A query with WHERE order_date >= 1998-01-01 reads only fact_sales_1998.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "parent", label: "fact_sales", sub: "parent, no data", tone: "definition" },
              { id: "p96", label: "fact_sales_1996", shape: "db" },
              { id: "p97", label: "fact_sales_1997", shape: "db" },
              { id: "p98", label: "fact_sales_1998", shape: "db", tone: "result" },
              { id: "query", label: "WHERE order_date", sub: ">= 1998-01-01", shape: "note", tone: "highlight" },
            ],
            edges: [
              { from: "parent", to: "p96" },
              { from: "parent", to: "p97" },
              { from: "parent", to: "p98" },
              { from: "query", to: "p98", label: "reads only" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. Inserts are routed to the matching child; a date filter reads only the partitions that can match.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: see pruning, then roll off a year",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "See **pruning** in the plan, and **roll off** the oldest year by detaching it:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_orders (order_date date NOT NULL, order_id int, freight numeric)
  PARTITION BY RANGE (order_date);
CREATE TEMP TABLE fact_orders_1996 PARTITION OF fact_orders FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TEMP TABLE fact_orders_1997 PARTITION OF fact_orders FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TEMP TABLE fact_orders_rest PARTITION OF fact_orders DEFAULT;

INSERT INTO fact_orders SELECT order_date, order_id, freight FROM orders;

EXPLAIN (COSTS OFF)
SELECT SUM(freight) FROM fact_orders WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01';

ALTER TABLE fact_orders DETACH PARTITION fact_orders_1996;

SELECT MIN(order_date) AS oldest_remaining, COUNT(*) AS rows FROM fact_orders;`,
          caption: "As printed. On the site's Northwind data the final query returned `1997-02-02, 66` (run while converting this note).",
          annotations: [
            { line: 5, note: "`DEFAULT` takes 1998 and anything else outside the two ranges." },
            { line: 9, note: "Lines 9 and 10: show the plan **without running** the query.", tone: "definition" },
            { line: 12, note: "1996 leaves the parent but **survives** as a standalone table.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The plan scans one partition",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_orders, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, '1996-07-04', 32.38), (10300, '1996-09-09', 17.68),
  (10400, '1997-01-01', 83.93), (10500, '1997-04-09', 42.68), (10700, '1997-10-10', 65.10),
  (10808, '1998-01-01', 45.53), (11077, '1998-05-06', 8.53);
CREATE TABLE fact_orders (order_date date NOT NULL, order_id int, freight numeric)
  PARTITION BY RANGE (order_date);
CREATE TABLE fact_orders_1996 PARTITION OF fact_orders FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TABLE fact_orders_1997 PARTITION OF fact_orders FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TABLE fact_orders_rest PARTITION OF fact_orders DEFAULT;
INSERT INTO fact_orders SELECT order_date, order_id, freight FROM orders;`,
            code: `EXPLAIN (COSTS OFF)
SELECT SUM(freight) FROM fact_orders WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Aggregate"], ["  ->  Seq Scan on fact_orders_1997 fact_orders"], ["        Filter: ((order_date >= '1997-01-01'::date) AND (order_date < '1998-01-01'::date))"]] },
            walkthrough: [
              { lines: [2, 2], md: "The filter is on the **raw key**, so the planner keeps only `fact_orders_1997`: 1996 and the default partition are **pruned**." },
            ],
            outputNote: "The printed EXPLAIN on the printed partitions (without `TEMP`), loaded with sample orders typed here. The plan is real PGlite output.",
          },
        },
        {
          type: "example",
          example: {
            title: "Wrap the key in a function and pruning stops",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_orders;
CREATE TABLE fact_orders (order_date date NOT NULL, order_id int, freight numeric)
  PARTITION BY RANGE (order_date);
CREATE TABLE fact_orders_1996 PARTITION OF fact_orders FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TABLE fact_orders_1997 PARTITION OF fact_orders FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TABLE fact_orders_rest PARTITION OF fact_orders DEFAULT;`,
            code: `EXPLAIN (COSTS OFF)
SELECT SUM(freight) FROM fact_orders WHERE EXTRACT(YEAR FROM order_date) = 1997;`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Aggregate"], ["  ->  Append"], ["        ->  Seq Scan on fact_orders_1996 fact_orders_1"], ["              Filter: (EXTRACT(year FROM order_date) = '1997'::numeric)"], ["        ->  Seq Scan on fact_orders_1997 fact_orders_2"], ["              Filter: (EXTRACT(year FROM order_date) = '1997'::numeric)"], ["        ->  Seq Scan on fact_orders_rest fact_orders_3"], ["              Filter: (EXTRACT(year FROM order_date) = '1997'::numeric)"]] },
            walkthrough: [
              { lines: [2, 2], md: "Same question, but the planner cannot compare `EXTRACT(...)` with partition bounds: **all three** partitions are scanned." },
            ],
            outputNote: "Added here to show the printed mistake \"wrapping the key in a function can prevent pruning\". Real PGlite plan on empty partitions.",
          },
        },
        {
          type: "example",
          example: {
            title: "Detach 1996: gone from the parent, kept on its own",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_orders, fact_orders_1996, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, order_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, '1996-07-04', 32.38), (10300, '1996-09-09', 17.68),
  (10400, '1997-01-01', 83.93), (10500, '1997-04-09', 42.68), (10700, '1997-10-10', 65.10),
  (10808, '1998-01-01', 45.53), (11077, '1998-05-06', 8.53);
CREATE TABLE fact_orders (order_date date NOT NULL, order_id int, freight numeric)
  PARTITION BY RANGE (order_date);
CREATE TABLE fact_orders_1996 PARTITION OF fact_orders FOR VALUES FROM ('1996-01-01') TO ('1997-01-01');
CREATE TABLE fact_orders_1997 PARTITION OF fact_orders FOR VALUES FROM ('1997-01-01') TO ('1998-01-01');
CREATE TABLE fact_orders_rest PARTITION OF fact_orders DEFAULT;
INSERT INTO fact_orders SELECT order_date, order_id, freight FROM orders;`,
            code: `ALTER TABLE fact_orders DETACH PARTITION fact_orders_1996;

SELECT 'fact_orders' AS source, MIN(order_date) AS oldest, COUNT(*) AS rows FROM fact_orders
UNION ALL
SELECT 'fact_orders_1996', MIN(order_date), COUNT(*) FROM fact_orders_1996;`,
            run: "pglite",
            output: { kind: "table", columns: ["source", "oldest", "rows"], rows: [["fact_orders", "1997-01-01", "5"], ["fact_orders_1996", "1996-07-04", "2"]] },
            walkthrough: [
              { lines: [1, 1], md: "No rows are deleted: the partition is **unhooked**." },
              { lines: [3, 5], md: "The parent now starts at **1997-01-01** with 5 rows; the two 1996 rows live on in `fact_orders_1996`." },
            ],
            outputNote: "The printed detach, plus a second query added here to count the detached table. Sample orders typed here.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is partition pruning?", "RANGE vs LIST vs HASH?", "How do you delete old data from a partitioned fact?", "Partitioning vs indexing?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Is the upper bound of FOR VALUES FROM ('1997-01-01') TO ('1998-01-01') included?", md: "**No.** `TO` is exclusive, so `1998-01-01` goes to the next partition." },
            { title: "A query filters on customer_id only. Does date partitioning help?", md: "**No.** Without a filter on the partition key, every partition is scanned." },
            { title: "Why keep a DEFAULT partition?", md: "So rows outside the defined ranges **do not fail the load**. Monitor it and split it when it fills." },
            { title: "What is partition pruning?", md: "The planner (and executor, for parameters) **skips partitions** whose bounds cannot match the query's filter on the partition key." },
            { title: "RANGE vs LIST vs HASH?", md: "**RANGE** for continuous keys like dates; **LIST** for known categories like region; **HASH** for even spreading when there is no natural range." },
            { title: "How do you delete old data from a partitioned fact?", md: "`DETACH PARTITION` then archive or `DROP TABLE` the partition. It is instant and **avoids a huge `DELETE` and vacuum**." },
            { title: "Partitioning vs indexing?", md: "Indexes **find rows inside a table**; partitioning **removes whole chunks** from consideration and makes lifecycle operations cheap. Large facts often use **both**." },
          ],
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
            "**Too many tiny partitions** (daily for small data), which slows planning.",
            "**Wrapping the key in a function** (`WHERE EXTRACT(YEAR FROM order_date) = 1997`), which can prevent pruning (see the plan in section 7).",
            "Forgetting that **primary keys and unique constraints must include the partition key**.",
            "**No partition for future dates**, so inserts fail.",
          ],
        },
        { type: "margin", tone: "warning", md: "`PRIMARY KEY (order_id)` on a table partitioned by `order_date` fails in PGlite with: `unique constraint on partitioned table must include all partitioning columns`." },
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
            "Partition by the **column most queries filter on**, usually date.",
            "Aim for partitions in the **millions** of rows, not thousands.",
            "**Create future partitions ahead of time** (cron or `pg_partman`).",
            "**BRIN** indexes suit large, date-ordered partitions.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "PARTITION BY RANGE (order_date) for facts.",
    "FROM inclusive, TO exclusive.",
    "Filter on the raw key to get pruning.",
    "Detach or drop partitions to archive.",
    "Keys must include the partition column.",
    "Do not over-partition.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
