import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-fact-tables.md (/notes/dwh-fact-tables). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-fact-tables",
  sourceHash: "89b51b72cd83",
  title: "Fact tables: the numbers, at a declared grain",
  summary: "What a fact table holds (dimension keys plus measures), additive, semi-additive and non-additive measures, the transaction, periodic and accumulating snapshot types, an order-line sales fact in PostgreSQL, and how mixing grains double counts freight.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-fact-tables.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (freight 9851.61 vs 23554.40); walkthrough and annotation line refs checked against the code. Grain, additive/semi-additive/non-additive and the three fact types are correct and engine-neutral; the freight allocation's lost cent (32.37) is stated on purpose.", "Visual passed: static 0 broken/long lines/crowded; PDF 11 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: dimensions describe, facts measure",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "Every report question has numbers in it: revenue, quantity, freight, days to ship. Those numbers live in **fact tables**." },
        { type: "callout", tone: "definition", title: "Fact table", md: "One row per **business event** (or per period) at a declared **grain**. It holds **foreign keys** to dimensions (date, customer, product) and **measures**: numeric values you aggregate." },
        {
          type: "comparison",
          title: "Three kinds of measure",
          rowHeader: "Measure",
          columns: [{ title: "Sum across" }, { title: "Example" }],
          rows: [
            { label: "Additive", cells: ["**All** dimensions", "Revenue"], verdict: "good" },
            { label: "Semi-additive", cells: ["**Some** dimensions, not time", "Stock balance: across products, not across days"], verdict: "neutral" },
            { label: "Non-additive", cells: ["**None**", "Ratios, unit price"], verdict: "bad" },
          ],
          note: "For a non-additive value, store its **additive parts** (a sum and a count) and divide at query time.",
        },
        {
          type: "table",
          columns: ["snapshot_day", "product", "units_in_stock"],
          rows: [["Mon", "Chai", 10], ["Mon", "Chang", 5], ["Tue", "Chai", 8], ["Tue", "Chang", 5]],
          caption: "Semi-additive, illustrated: Monday's stock across products is 10 + 5 = **15** (valid). Chai across days, 10 + 8 = 18, is **meaningless**; take the latest (8) or the average (9).",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "The grain decides what the table can answer", md: "Getting it wrong causes **double counting**, the most common warehouse bug and a frequent interview topic." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three fact table types",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Fact table types",
          rowHeader: "Type",
          columns: [{ title: "Grain" }, { title: "Northwind example" }],
          rows: [
            { label: "Transaction", cells: ["One row per **event**", "One row per order line"] },
            { label: "Periodic snapshot", cells: ["One row per **entity per period**", "Stock per product per month"] },
            { label: "Accumulating snapshot", cells: ["One row per **process instance**, updated at milestones", "One row per order: ordered, shipped, days to ship"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "An accumulating snapshot row fills in over time",
            desc: "One fact row per order. At order time it holds the order date. At shipping the same row is updated with the ship date, days to ship and is_shipped true.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "t1", label: "Ordered", sub: "order_date set" },
              { id: "t2", label: "Shipped", sub: "shipped_date set" },
              { id: "t3", label: "Row complete", sub: "days_to_ship known", tone: "result" },
            ],
            edges: [
              { from: "t1", to: "t2", label: "UPDATE" },
              { from: "t2", to: "t3" },
            ],
            caption: "**The same row** is updated at each milestone; a transaction fact would add a new row instead.",
          },
        },
        { type: "margin", tone: "highlight", md: "A **factless fact** records events with **no measure**, such as \"customer visited\"." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: keys, measures and the grain",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE fact_sales (
  date_key     int     NOT NULL REFERENCES dim_date(date_key),
  customer_key int     NOT NULL REFERENCES dim_customer(customer_key),
  product_key  int     NOT NULL REFERENCES dim_product(product_key),
  order_id     int     NOT NULL,          -- degenerate dimension
  quantity     int     NOT NULL,
  revenue      numeric(12,2) NOT NULL,
  PRIMARY KEY (order_id, product_key)     -- enforces the grain
);`,
          caption: "As printed (a syntax sketch).",
          annotations: [
            { line: 2, note: "Lines 2 to 4: one **foreign key per dimension**, never NULL.", tone: "definition" },
            { line: 5, note: "**Degenerate dimension**: a key with no dimension table of its own." },
            { line: 6, note: "Lines 6 and 7: the **measures**." },
            { line: 8, note: "One row per order per product: the key **is** the grain.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a transaction fact and an accumulating snapshot",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "A **transaction** fact at **order-line** grain:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_sales AS
SELECT to_char(o.order_date, 'YYYYMMDD')::int AS date_key,
       o.customer_id,
       od.product_id,
       o.order_id,                                   -- degenerate dimension
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id;

SELECT COUNT(*) AS fact_rows, SUM(quantity) AS units, SUM(revenue) AS revenue
FROM fact_sales;`,
          caption: "As printed. It reads the site's Northwind `orders` and `order_details`.",
          annotations: [
            { line: 2, note: "Order date becomes an integer **date key**." },
            { line: 7, note: "Revenue per line, after discount: an **additive** measure.", tone: "result" },
            { line: 9, note: "Joining to the lines sets the grain to **one row per order line**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The sales fact on three sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_sales, order_details, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, 'VINET', '1996-07-04', '1996-07-16', 32.38),
  (10249, 'TOMSP', '1996-07-05', '1996-07-10', 11.61),
  (10250, 'HANAR', '1996-07-08', NULL,          65.83);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2), PRIMARY KEY (order_id, product_id));
INSERT INTO order_details VALUES
  (10248, 11, 14.00, 12, 0),    (10248, 42, 9.80, 10, 0),  (10248, 72, 34.80, 5, 0),
  (10249, 14, 18.60, 9, 0),     (10249, 51, 42.40, 40, 0),
  (10250, 41, 7.70, 10, 0),     (10250, 51, 42.40, 35, 0.15), (10250, 65, 16.80, 15, 0.15);`,
            code: `CREATE TABLE fact_sales AS
SELECT to_char(o.order_date, 'YYYYMMDD')::int AS date_key,
       o.customer_id,
       od.product_id,
       o.order_id,                                   -- degenerate dimension
       od.quantity,
       (od.unit_price * od.quantity * (1 - od.discount))::numeric(12,2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id;

SELECT COUNT(*) AS fact_rows, SUM(quantity) AS units, SUM(revenue) AS revenue
FROM fact_sales;`,
            run: "pglite",
            output: { kind: "table", columns: ["fact_rows", "units", "revenue"], rows: [["8", "136", "3856.00"]] },
            walkthrough: [
              { lines: [9, 9], md: "3 orders with 3, 2 and 3 lines give **8 fact rows**." },
              { lines: [7, 7], md: "Order 10250's lines carry a 15% discount: 42.40 × 35 × 0.85 = **1261.40**." },
              { lines: [11, 12], md: "Quantity and revenue are additive, so plain `SUM` is right at this grain." },
            ],
            outputNote: "The printed query without `TEMP`. The three orders and eight lines are sample rows typed here, modelled on Northwind orders 10248 to 10250.",
          },
        },
        { type: "prose", md: "An **accumulating snapshot** at **order** grain:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_order_fulfilment AS
SELECT order_id,
       order_date,
       shipped_date,
       shipped_date - order_date AS days_to_ship,
       (shipped_date IS NOT NULL) AS is_shipped
FROM orders;

SELECT is_shipped, COUNT(*) AS orders, ROUND(AVG(days_to_ship), 1) AS avg_days
FROM fact_order_fulfilment
GROUP BY is_shipped;`,
          caption: "As printed.",
          annotations: [
            { line: 5, note: "A milestone measure: NULL until the order ships." },
            { line: 6, note: "A flag that flips to true at the shipping milestone.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The accumulating snapshot on the same three orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_order_fulfilment, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, 'VINET', '1996-07-04', '1996-07-16', 32.38),
  (10249, 'TOMSP', '1996-07-05', '1996-07-10', 11.61),
  (10250, 'HANAR', '1996-07-08', NULL,          65.83);`,
            code: `CREATE TABLE fact_order_fulfilment AS
SELECT order_id,
       order_date,
       shipped_date,
       shipped_date - order_date AS days_to_ship,
       (shipped_date IS NOT NULL) AS is_shipped
FROM orders;

SELECT is_shipped, COUNT(*) AS orders, ROUND(AVG(days_to_ship), 1) AS avg_days
FROM fact_order_fulfilment
GROUP BY is_shipped
ORDER BY is_shipped;`,
            run: "pglite",
            output: { kind: "table", columns: ["is_shipped", "orders", "avg_days"], rows: [["false", "1", null], ["true", "2", "8.5"]] },
            walkthrough: [
              { lines: [5, 5], md: "Shipped orders take **12** and **5** days; order 10250 has NULL." },
              { lines: [9, 9], md: "`AVG` skips NULL, so the unshipped group's average is NULL; shipped: (12 + 5) / 2 = **8.5**." },
              { lines: [12, 12], md: "`ORDER BY` added here so the row order is fixed." },
            ],
            outputNote: "The printed query without `TEMP`, plus `ORDER BY is_shipped`. Sample rows typed here.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the fact in the middle",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each dimension contributes one key to the fact",
            desc: "order_details is the source of fact_sales, whose grain is one row per order line. dim_date, dim_customer and dim_product each feed one foreign key into fact_sales.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "order_details", sub: "source", shape: "db" },
              { id: "dd", label: "dim_date" },
              { id: "dc", label: "dim_customer" },
              { id: "dp", label: "dim_product" },
              { id: "f", label: "fact_sales", sub: "one row per order line", tone: "result" },
            ],
            edges: [
              { from: "od", to: "f", label: "rows" },
              { from: "dd", to: "f", label: "date_key" },
              { from: "dc", to: "f", label: "customer_key" },
              { from: "dp", to: "f", label: "product_key" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges (edge labels added). The fact sits in the middle.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: mixed grain double counts freight",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Freight is stored **per order**, but `fact_sales` is **per order line**. Summing freight at line grain double counts it." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One order's freight copied onto three lines",
            desc: "Order 10248 has freight 32.38 and three order lines. After the join each line carries 32.38, so summing the lines gives 97.14, three times the real freight.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "order 10248", sub: "freight 32.38", shape: "db" },
              { id: "l1", label: "line: product 11", sub: "freight 32.38" },
              { id: "l2", label: "line: product 42", sub: "freight 32.38" },
              { id: "l3", label: "line: product 72", sub: "freight 32.38" },
              { id: "s", label: "SUM = 97.14", sub: "3 x the real 32.38", tone: "warning" },
            ],
            edges: [
              { from: "o", to: "l1", label: "join" },
              { from: "o", to: "l2", label: "join" },
              { from: "o", to: "l3", label: "join" },
              { from: "l1", to: "s" },
              { from: "l2", to: "s" },
              { from: "l3", to: "s" },
            ],
            caption: "Values from the sample orders below.",
          },
        },
        {
          type: "code", lang: "sql",
          code: `WITH lines AS (
  SELECT o.order_id, o.freight, od.product_id
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
)
SELECT (SELECT SUM(freight) FROM orders) AS correct_freight,
       SUM(freight)                      AS double_counted
FROM lines;`,
          caption: "As printed.",
          annotations: [
            { line: 4, note: "The join repeats each order's freight **once per line**.", tone: "warning" },
            { line: 6, note: "Correct: sum at **order** grain." },
            { line: 7, note: "Wrong: sum at **line** grain.", tone: "warning" },
          ],
        },
        {
          type: "table",
          columns: ["correct_freight", "double_counted"],
          rows: [["9851.61", "23554.40"]],
          caption: "The printed query run on the site's Northwind data while converting this note (not re-run by the test): the line-grain sum is about **2.4 times** too high.",
        },
        {
          type: "example",
          example: {
            title: "Double counting on three sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS order_details, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, 'VINET', '1996-07-04', '1996-07-16', 32.38),
  (10249, 'TOMSP', '1996-07-05', '1996-07-10', 11.61),
  (10250, 'HANAR', '1996-07-08', NULL,          65.83);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2), PRIMARY KEY (order_id, product_id));
INSERT INTO order_details VALUES
  (10248, 11, 14.00, 12, 0),    (10248, 42, 9.80, 10, 0),  (10248, 72, 34.80, 5, 0),
  (10249, 14, 18.60, 9, 0),     (10249, 51, 42.40, 40, 0),
  (10250, 41, 7.70, 10, 0),     (10250, 51, 42.40, 35, 0.15), (10250, 65, 16.80, 15, 0.15);`,
            code: `WITH lines AS (
  SELECT o.order_id, o.freight, od.product_id
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
)
SELECT (SELECT SUM(freight) FROM orders) AS correct_freight,
       SUM(freight)                      AS double_counted
FROM lines;`,
            run: "pglite",
            output: { kind: "table", columns: ["correct_freight", "double_counted"], rows: [["109.82", "317.85"]] },
            walkthrough: [
              { lines: [6, 6], md: "32.38 + 11.61 + 65.83 = **109.82**." },
              { lines: [7, 7], md: "32.38 × 3 + 11.61 × 2 + 65.83 × 3 = **317.85**." },
            ],
            outputNote: "The printed query, unchanged, on sample rows typed here.",
          },
        },
        { type: "prose", md: "Fix it by keeping freight in an **order-grain fact**, or by **allocating** it across lines (for example by revenue share):" },
        {
          type: "example",
          example: {
            title: "Allocate freight by revenue share",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS order_details, orders;
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(10,2));
INSERT INTO orders VALUES
  (10248, 'VINET', '1996-07-04', '1996-07-16', 32.38),
  (10249, 'TOMSP', '1996-07-05', '1996-07-10', 11.61),
  (10250, 'HANAR', '1996-07-08', NULL,          65.83);
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount numeric(4,2), PRIMARY KEY (order_id, product_id));
INSERT INTO order_details VALUES
  (10248, 11, 14.00, 12, 0),    (10248, 42, 9.80, 10, 0),  (10248, 72, 34.80, 5, 0),
  (10249, 14, 18.60, 9, 0),     (10249, 51, 42.40, 40, 0),
  (10250, 41, 7.70, 10, 0),     (10250, 51, 42.40, 35, 0.15), (10250, 65, 16.80, 15, 0.15);`,
            code: `WITH lines AS (
  SELECT o.order_id, o.freight, od.product_id,
         od.unit_price * od.quantity * (1 - od.discount) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
)
SELECT order_id, product_id,
       ROUND(freight * revenue / SUM(revenue) OVER (PARTITION BY order_id), 2) AS freight_share
FROM lines
ORDER BY order_id, product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "product_id", "freight_share"], rows: [["10248", "11", "12.36"], ["10248", "42", "7.21"], ["10248", "72", "12.80"], ["10249", "14", "1.04"], ["10249", "51", "10.57"], ["10250", "41", "3.26"], ["10250", "51", "53.48"], ["10250", "65", "9.08"]] },
            walkthrough: [
              { lines: [8, 8], md: "Each line gets freight × (its revenue ÷ the order's revenue)." },
              { lines: [8, 8], md: "Rounding shows a catch: order 10248's shares add to **32.37**, not 32.38. Keep unrounded shares, or put the leftover cent on one line." },
            ],
            outputNote: "An example added here for the printed fix \"allocate by revenue share\"; same sample rows, real output.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is the grain of a fact table?", "Additive vs semi-additive vs non-additive?", "What is a factless fact table?", "What is a degenerate dimension?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is the grain of order_details?", md: "One row per order per product (**order line**). Its key is `(order_id, product_id)`." },
            { title: "Is units_in_stock additive?", md: "**Semi-additive**: you can sum it across products on one day, but not across days. Use the latest or average value over time." },
            { title: "Where does order_id go in a sales fact?", md: "In the fact as a **degenerate dimension**: a key with no dimension table of its own." },
            { title: "What is the grain of a fact table?", md: "The exact meaning of one row, e.g. \"one row per order line\". **Declare it first**; every column must be true at that grain." },
            { title: "Additive vs semi-additive vs non-additive?", md: "Additive sums across all dimensions (revenue). Semi-additive sums across some but **not time** (balances). Non-additive never sums (ratios, prices); **store the components** instead." },
            { title: "What is a factless fact table?", md: "A fact with **only foreign keys**, recording that an event happened (attendance, promotion coverage). You **count its rows**." },
            { title: "What is a degenerate dimension?", md: "A dimension key stored in the fact **with no dimension table**, such as an order or invoice number." },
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
            "Not **declaring the grain** before choosing columns.",
            "**Mixing grains**: order-level freight on line-level rows.",
            "Storing **averages or ratios** instead of their additive parts (sum and count).",
            "**NULL foreign keys** instead of pointing to an \"Unknown\" dimension row.",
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
            "Keep facts **narrow**: integer keys plus numeric measures.",
            "**Partition** large facts by date and **index the foreign keys** you filter on.",
            "Load facts **append-only** where possible; accumulating snapshots need updates.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Facts = foreign keys + numeric measures.",
    "Declare the grain first.",
    "Transaction, periodic snapshot, accumulating snapshot.",
    "Additive, semi-additive, non-additive measures.",
    "Mixed grain causes double counting.",
    "Order numbers are degenerate dimensions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
