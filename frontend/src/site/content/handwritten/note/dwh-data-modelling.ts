import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-data-modelling.md (/notes/dwh-data-modelling). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-data-modelling",
  sourceHash: "0fdb3350afc9",
  title: "Data modelling: from business words to tables",
  summary: "Conceptual, logical and physical models; the four warehouse modelling styles (Kimball dimensional, Inmon 3NF, Data Vault, One Big Table); the four dimensional design steps and the bus matrix; and a Data Vault hub and satellite built in PostgreSQL.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-data-modelling.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 2 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (md5 hash_diff values for ALFKI/ANATR/ANTON); walkthrough and annotation line refs checked against the code.", "Visual passed: static 0 broken/long lines/crowded; PDF 9 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: decide the shape before the tables",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data modelling", md: "Designing the structure of data **before** any `CREATE TABLE`: what the business cares about and how it fits together. It happens at **three levels**." },
        {
          type: "comparison",
          title: "Three levels of one model",
          rowHeader: "Level",
          columns: [{ title: "What it holds" }, { title: "Depends on the database?" }],
          rows: [
            { label: "Conceptual", cells: ["**Entities and relationships** in business terms: *customer places order*", "No"] },
            { label: "Logical", cells: ["**Attributes, keys and cardinalities**", "No"] },
            { label: "Physical", cells: ["**Tables, types, indexes and partitions**", "Yes: one specific database"] },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "Dimensional (Kimball)", md: "Facts and dimensions in **star schemas**.", tag: "style" },
            { term: "3NF (Inmon)", md: "A **normalised enterprise** model.", tag: "style" },
            { term: "Data Vault", md: "**Hubs** (business keys), **links** (relationships) and **satellites** (attributes with history).", tag: "style" },
            { term: "One Big Table", md: "A **single wide denormalised table** per use case.", tag: "style" },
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
          type: "bullets", style: "arrow",
          items: [
            "The model decides **how easy queries are**.",
            "It decides **how history is kept**.",
            "It decides **how painful changes become**.",
          ],
        },
        { type: "margin", tone: "highlight", md: "Interviewers often hand you a **business case** and ask you to model it." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: four steps and a bus matrix",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Choose the business process", md: "Sales, shipments, inventory." },
            { title: "Declare the grain", md: "What exactly one fact row means." },
            { title: "Identify dimensions", md: "The \"by\" words: date, customer, product." },
            { title: "Identify measures", md: "The numbers you aggregate." },
          ],
        },
        {
          type: "table",
          columns: ["Process", "Date", "Customer", "Product", "Employee", "Shipper"],
          rows: [
            ["Sales", "x", "x", "x", "x", ""],
            ["Shipments", "x", "x", "", "", "x"],
            ["Inventory", "x", "", "x", "", ""],
          ],
          caption: "The printed **bus matrix**: processes as rows, dimensions as columns. A tick means that process's fact uses that conformed dimension.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The bus matrix as shared dimensions",
            desc: "Each business process on the left points at the conformed dimensions its fact uses, exactly as ticked in the bus matrix. Sales uses date, customer, product and employee. Shipments uses date, customer and shipper. Inventory uses date and product. Date is shared by all three.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sales", label: "Sales", shape: "pill", tone: "definition" },
              { id: "ship", label: "Shipments", shape: "pill", tone: "definition" },
              { id: "inv", label: "Inventory", shape: "pill", tone: "definition" },
              { id: "date", label: "Date", tone: "result", sub: "used by all three" },
              { id: "cust", label: "Customer" },
              { id: "prod", label: "Product" },
              { id: "emp", label: "Employee" },
              { id: "shp", label: "Shipper" },
            ],
            edges: [
              { from: "sales", to: "date" },
              { from: "sales", to: "cust" },
              { from: "sales", to: "prod" },
              { from: "sales", to: "emp" },
              { from: "ship", to: "date" },
              { from: "ship", to: "cust" },
              { from: "ship", to: "shp" },
              { from: "inv", to: "date" },
              { from: "inv", to: "prod" },
            ],
            caption: "One edge per tick. A dimension with several arrows is **conformed**: one definition shared by several facts.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a Data Vault sketch",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE hub_customer (customer_hk char(32) PRIMARY KEY, customer_id text, load_ts timestamptz, source text);
CREATE TABLE sat_customer (customer_hk char(32), load_ts timestamptz, city text, country text, hash_diff char(32),
                           PRIMARY KEY (customer_hk, load_ts));
CREATE TABLE link_order_customer (link_hk char(32) PRIMARY KEY, order_hk char(32), customer_hk char(32), load_ts timestamptz);`,
          caption: "As printed (a syntax sketch).",
          annotations: [
            { line: 1, note: "**Hub**: one row per business key (`customer_id`), keyed by a 32-character hash.", tone: "definition" },
            { line: 2, note: "**Satellite**: descriptive attributes plus `hash_diff` to spot changes." },
            { line: 3, note: "Key `(customer_hk, load_ts)`: **a new row per load that changes**, so history is kept.", tone: "result" },
            { line: 4, note: "**Link**: a relationship between two hubs (order and customer)." },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "hub_customer", columns: [{ name: "customer_hk", type: "char(32)", pk: true }, { name: "customer_id", type: "text" }, { name: "load_ts", type: "timestamptz" }, { name: "source", type: "text" }] },
            { name: "sat_customer", columns: [{ name: "customer_hk", type: "char(32)", pk: true, fk: { table: "hub_customer", column: "customer_hk" } }, { name: "load_ts", type: "timestamptz", pk: true }, { name: "city", type: "text" }, { name: "country", type: "text" }, { name: "hash_diff", type: "char(32)" }] },
            { name: "link_order_customer", columns: [{ name: "link_hk", type: "char(32)", pk: true }, { name: "order_hk", type: "char(32)" }, { name: "customer_hk", type: "char(32)", fk: { table: "hub_customer", column: "customer_hk" } }, { name: "load_ts", type: "timestamptz" }] },
          ],
          relations: [
            { from: { table: "sat_customer", column: "customer_hk" }, to: { table: "hub_customer", column: "customer_hk" }, label: "describes" },
            { from: { table: "link_order_customer", column: "customer_hk" }, to: { table: "hub_customer", column: "customer_hk" }, label: "relates" },
          ],
          focus: ["hub_customer"],
          caption: "The printed sketch declares **no foreign keys**; the arrows show which hash key each table carries. The order hub behind `order_hk` is not in the sketch.",
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a physical model for shipments",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "A physical model choice: an **order-grain** shipments fact that uses the **shipper** dimension from the bus matrix." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE fact_shipments AS
SELECT o.order_id,
       to_char(o.shipped_date, 'YYYYMMDD')::int AS ship_date_key,
       o.customer_id,
       o.ship_via AS shipper_key,
       o.freight,
       o.shipped_date - o.order_date AS days_to_ship
FROM orders o
WHERE o.shipped_date IS NOT NULL;

SELECT s.company_name, COUNT(*) AS shipments, ROUND(AVG(f.days_to_ship), 1) AS avg_days
FROM fact_shipments f
JOIN shippers s ON s.shipper_id = f.shipper_key
GROUP BY s.company_name
ORDER BY shipments DESC;`,
          caption: "As printed. It reads the site's Northwind `orders` and `shippers`.",
          annotations: [
            { line: 3, note: "Integer date key such as `19970106`." },
            { line: 7, note: "`date - date` in PostgreSQL gives **whole days** (an integer).", tone: "definition" },
            { line: 9, note: "Unshipped orders have no ship date, so they are **not shipments**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The same model on seven sample orders",
            lang: "sql",
            setup: `CREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text);
INSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, ship_via int, freight numeric(10,2));
INSERT INTO orders VALUES
  (1, 'ALFKI', '1997-01-02', '1997-01-06', 1, 12.50),
  (2, 'BONAP', '1997-01-03', '1997-01-10', 2, 30.00),
  (3, 'ALFKI', '1997-01-05', '1997-01-08', 1, 8.25),
  (4, 'QUICK', '1997-01-06', NULL,         3, 15.00),
  (5, 'QUICK', '1997-01-07', '1997-01-13', 3, 22.40),
  (6, 'BONAP', '1997-01-08', '1997-01-12', 2, 9.10),
  (7, 'ERNSH', '1997-01-09', '1997-01-11', 1, 40.00);`,
            code: `CREATE TABLE fact_shipments AS
SELECT o.order_id,
       to_char(o.shipped_date, 'YYYYMMDD')::int AS ship_date_key,
       o.customer_id,
       o.ship_via AS shipper_key,
       o.freight,
       o.shipped_date - o.order_date AS days_to_ship
FROM orders o
WHERE o.shipped_date IS NOT NULL;

SELECT s.company_name, COUNT(*) AS shipments, ROUND(AVG(f.days_to_ship), 1) AS avg_days
FROM fact_shipments f
JOIN shippers s ON s.shipper_id = f.shipper_key
GROUP BY s.company_name
ORDER BY shipments DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["company_name", "shipments", "avg_days"], rows: [["Speedy Express", "3", "3.0"], ["United Package", "2", "5.5"], ["Federal Shipping", "1", "6.0"]] },
            walkthrough: [
              { lines: [7, 7], md: "Days to ship per order: Speedy Express orders take **4, 3 and 2** days." },
              { lines: [9, 9], md: "Order 4 has no ship date, so Federal Shipping keeps **one** shipment." },
              { lines: [11, 15], md: "Group the fact by shipper and average: (4 + 3 + 2) / 3 = **3.0**." },
            ],
            outputNote: "The query is printed in the note. The seven sample rows are made up here, and `TEMP` is dropped so the test runner can reset the database between examples.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one concept, two implementations",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Conceptual to physical, then vault or marts",
            desc: "The conceptual model of business entities is refined into a logical model of attributes and keys, then into a physical model of tables, types and indexes. The physical model can be implemented both as a Data Vault core and as dimensional marts.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "concept", label: "Conceptual", sub: "business entities", shape: "pill" },
              { id: "logical", label: "Logical", sub: "attributes and keys" },
              { id: "physical", label: "Physical", sub: "tables, types, indexes", tone: "definition" },
              { id: "dim", label: "Dimensional marts", tone: "result" },
              { id: "vault", label: "Data Vault core", tone: "result" },
            ],
            edges: [
              { from: "concept", to: "logical" },
              { from: "logical", to: "physical" },
              { from: "physical", to: "dim" },
              { from: "physical", to: "vault" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. A common pattern: **Data Vault in the core, dimensional marts on top**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a tiny Data Vault",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "A hub and a satellite from Northwind customers, using `md5` **hash keys**." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE hub_customer AS
SELECT md5(customer_id) AS customer_hk, customer_id, now() AS load_ts, 'northwind' AS source
FROM customers;

CREATE TEMP TABLE sat_customer AS
SELECT md5(customer_id) AS customer_hk, now() AS load_ts, city, country,
       md5(concat_ws('|', city, country)) AS hash_diff
FROM customers;

SELECT h.customer_id, s.city, s.country, s.hash_diff
FROM hub_customer h
JOIN sat_customer s ON s.customer_hk = h.customer_hk
ORDER BY h.customer_id
LIMIT 3;`,
          caption: "As printed.",
          annotations: [
            { line: 2, note: "Hash of the **business key**: any loader computes the same key with no lookup.", tone: "definition" },
            { line: 7, note: "`hash_diff`: one hash of the tracked attributes. A changed hash means a **new satellite row**." },
            { line: 12, note: "Hub and satellite join on the hash key." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Hub and satellite on four sample customers",
            lang: "sql",
            setup: `CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, city text, country text);
INSERT INTO customers VALUES
  ('ALFKI', 'Alfreds Futterkiste', 'Berlin', 'Germany'),
  ('ANATR', 'Ana Trujillo Emparedados', 'México D.F.', 'Mexico'),
  ('ANTON', 'Antonio Moreno Taquería', 'México D.F.', 'Mexico'),
  ('BONAP', 'Bon app''', 'Marseille', 'France');`,
            code: `CREATE TABLE hub_customer AS
SELECT md5(customer_id) AS customer_hk, customer_id, now() AS load_ts, 'northwind' AS source
FROM customers;

CREATE TABLE sat_customer AS
SELECT md5(customer_id) AS customer_hk, now() AS load_ts, city, country,
       md5(concat_ws('|', city, country)) AS hash_diff
FROM customers;

SELECT h.customer_id, s.city, s.country, s.hash_diff
FROM hub_customer h
JOIN sat_customer s ON s.customer_hk = h.customer_hk
ORDER BY h.customer_id
LIMIT 3;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city", "country", "hash_diff"], rows: [["ALFKI", "Berlin", "Germany", "b28f651ea336ed67c74c1feb2be710b0"], ["ANATR", "México D.F.", "Mexico", "6b00e918db67d17c2a442f42e6f0eaa2"], ["ANTON", "México D.F.", "Mexico", "6b00e918db67d17c2a442f42e6f0eaa2"]] },
            walkthrough: [
              { lines: [1, 3], md: "One hub row per customer key." },
              { lines: [7, 7], md: "ANATR and ANTON have the **same city and country**, so their `hash_diff` is identical: it fingerprints attributes, not identity." },
              { lines: [13, 14], md: "Sorted by key; `LIMIT 3` cuts BONAP." },
            ],
            outputNote: "The query is printed in the note; the four customers are sample rows typed here (`TEMP` dropped for the test runner). The md5 values are real and match the site's Northwind rows for these customers.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What are conceptual, logical and physical models?", "Dimensional modelling vs 3NF for a warehouse?", "What is Data Vault?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Model a \"product returns\" process.", md: "**Grain:** one row per returned order line. **Dimensions:** date, customer, product, reason. **Measures:** quantity returned, refund amount." },
            { title: "What does a bus matrix show?", md: "Which **conformed dimensions** each business process (fact) uses, so marts can be built consistently." },
            { title: "When would you choose Data Vault?", md: "**Many changing sources** and strong **auditability** needs. Flexible to load, but it needs marts on top for querying." },
            { title: "What are conceptual, logical and physical models?", md: "Conceptual: business entities and relationships. Logical: adds attributes, keys and cardinality. Physical: tables, data types, indexes and partitions in **one specific database**." },
            { title: "What is Data Vault?", md: "Hubs (business keys), links (relationships) and satellites (descriptive history). It is **insert-only and auditable**." },
          ],
        },
        {
          type: "compare",
          left: { title: "Dimensional", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Optimised for **querying and understanding**.", "Used for **marts** that people query."] }] },
          right: { title: "3NF", tone: "definition", blocks: [{ type: "bullets", style: "check", items: ["Optimised for **integration**, avoids redundancy.", "Used (or Data Vault) in the **core**."] }] },
          verdict: "Many warehouses use **3NF or Data Vault in the core** and **dimensional marts** for users.",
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
            "Modelling the **source system's tables** instead of the business process.",
            "**Skipping the grain** decision.",
            "Different definitions of the same dimension in different marts (**no conformance**).",
            "Using **Data Vault directly for BI** queries.",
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
            "Start from the **questions the business asks**, then the grain.",
            "**Conform dimensions early**; it is hard to fix later.",
            "**Denormalise for reads** in marts; normalise or vault for **integration** in the core.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Conceptual, logical, physical.",
    "Kimball dimensional, Inmon 3NF, Data Vault, One Big Table.",
    "Process, grain, dimensions, measures.",
    "Bus matrix shows conformed dimensions.",
    "Vault for integration, stars for consumption.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
