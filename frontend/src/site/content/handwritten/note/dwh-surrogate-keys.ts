import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-surrogate-keys.md (/notes/dwh-surrogate-keys). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-surrogate-keys",
  sourceHash: "12a393407929",
  title: "Surrogate keys: the warehouse's own meaningless numbers",
  summary: "Why dimensions get system-generated integer keys (history, integration, stability, join cost), identity columns and OVERRIDING SYSTEM VALUE for a reserved -1 Unknown row in PostgreSQL, the surrogate key lookup during fact loads, and why row_number() keys break on rebuild.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-surrogate-keys.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (-1:1, 1:11, 2:11, 3:11); walkthrough and annotation line refs checked against the code. Identity/OVERRIDING SYSTEM VALUE behaviour (manual -1 does not move the sequence, error text real), NULL never matching the -1 row, and row_number() key drift verified in PGlite.", "Visual passed: static 0 broken/long lines/crowded; PDF 9 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a key that means nothing on purpose",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "Northwind customers have keys like `ALFKI`. The warehouse could use them, but it usually adds **its own integer key** instead. That key is a **surrogate key**." },
        { type: "callout", tone: "definition", title: "Surrogate key", md: "A **system-generated** identifier with **no business meaning**, usually a sequential integer. It is the **primary key of a dimension** and the **foreign key stored in facts**. The source's **natural key** stays as an ordinary column." },
        {
          type: "table",
          columns: ["customer_key", "customer_id", "city"],
          rows: [[-1, "UNKNOWN", null], [1, "ALFKI", "Berlin"], [2, "ANATR", "México D.F."]],
          highlightCols: [0],
          caption: "Column 1 is owned by the warehouse; column 2 comes from the source (illustrative rows).",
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
            { term: "History", md: "SCD Type 2 needs **several rows per customer**; only a new key per version makes that possible.", tag: "SCD2" },
            { term: "Integration", md: "Two sources may both have customer `1001`; surrogate keys **keep them apart**.", tag: "sources" },
            { term: "Stability", md: "Source keys can be **reused or changed**; warehouse keys do not.", tag: "lineage" },
            { term: "Speed", md: "Small **integer joins** are faster than long text joins.", tag: "joins" },
          ],
        },
        { type: "margin", tone: "highlight", md: "The speed gain depends on the engine and data sizes; the printed note gives no figures." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "History and integration need warehouse keys",
            desc: "ALFKI in Berlin and ALFKI in Munich are two versions of one natural key; they get surrogate keys 1 and 4. Customer 1001 from the CRM and customer 1001 from the ERP collide as natural keys; they get surrogate keys 7 and 8.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "v1", label: "ALFKI, Berlin", sub: "version 1" },
              { id: "v2", label: "ALFKI, Munich", sub: "version 2" },
              { id: "c1", label: "crm: 1001", shape: "db" },
              { id: "e1", label: "erp: 1001", shape: "db" },
              { id: "k1", label: "customer_key 1", tone: "result" },
              { id: "k4", label: "customer_key 4", tone: "result" },
              { id: "k7", label: "customer_key 7", tone: "result" },
              { id: "k8", label: "customer_key 8", tone: "result" },
            ],
            edges: [
              { from: "v1", to: "k1" },
              { from: "v2", to: "k4" },
              { from: "c1", to: "k7" },
              { from: "e1", to: "k8" },
            ],
            caption: "Illustrative keys. One natural key can need **several** surrogate keys (history), and two equal natural keys can need **different** ones (integration).",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: assign, look up, fall back",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Load the dimension", md: "The database **assigns a key** to each new row." },
            { title: "Look up keys while loading facts", md: "By **natural key** (and **by date** for SCD2)." },
            { title: "Map misses to a reserved key", md: "Such as `-1` (**Unknown**)." },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: identity columns and a reserved -1",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        { type: "prose", md: "In PostgreSQL, prefer **identity columns** over `SERIAL`:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,      -- natural key
  ...
);
-- reserve -1 for Unknown
INSERT INTO dim_customer (customer_key, customer_id) OVERRIDING SYSTEM VALUE VALUES (-1, 'UNKNOWN');`,
          caption: "As printed (a sketch: `...` stands for the other attribute columns).",
          annotations: [
            { line: 2, note: "`ALWAYS`: the database owns this column.", tone: "definition" },
            { line: 3, note: "Natural key kept as an ordinary column." },
            { line: 7, note: "`OVERRIDING SYSTEM VALUE`: a **deliberate** manual key, here `-1`.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Reserved -1, then generated keys",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer;
CREATE TABLE dim_customer (customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer_id text NOT NULL);`,
            code: `INSERT INTO dim_customer (customer_key, customer_id) OVERRIDING SYSTEM VALUE VALUES (-1, 'UNKNOWN');
INSERT INTO dim_customer (customer_id) VALUES ('ALFKI'), ('ANATR');
SELECT customer_key, customer_id FROM dim_customer ORDER BY customer_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_key", "customer_id"], rows: [["-1", "UNKNOWN"], ["1", "ALFKI"], ["2", "ANATR"]] },
            walkthrough: [
              { lines: [1, 1], md: "The manual `-1` does **not** move the identity sequence." },
              { lines: [2, 2], md: "Real customers still get **1** and **2**." },
              { lines: [1, 1], md: "Without `OVERRIDING SYSTEM VALUE`, PGlite rejects line 1: `cannot insert a non-DEFAULT value into column \"customer_key\"`." },
            ],
            outputNote: "The printed insert on a minimal version of the printed table (the `...` columns left out). The error text was produced by running the insert without the override while converting this note.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: generated keys and an Unknown member",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_employee (
  employee_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id   int,
  employee_name text NOT NULL
);

INSERT INTO dim_employee (employee_key, employee_id, employee_name)
OVERRIDING SYSTEM VALUE VALUES (-1, NULL, 'Unknown');

INSERT INTO dim_employee (employee_id, employee_name)
SELECT employee_id, first_name || ' ' || last_name FROM employees ORDER BY employee_id;

SELECT * FROM dim_employee ORDER BY employee_key LIMIT 4;`,
          caption: "As printed. It reads the site's Northwind `employees`.",
          annotations: [
            { line: 8, note: "The Unknown member: key `-1`, **no** natural key.", tone: "definition" },
            { line: 11, note: "Keys follow `employee_id` order because of `ORDER BY`.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The employee dimension on three sample employees",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_employee, employees;
CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text);
INSERT INTO employees VALUES (1, 'Nancy', 'Davolio'), (2, 'Andrew', 'Fuller'), (3, 'Janet', 'Leverling');`,
            code: `CREATE TABLE dim_employee (
  employee_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id   int,
  employee_name text NOT NULL
);

INSERT INTO dim_employee (employee_key, employee_id, employee_name)
OVERRIDING SYSTEM VALUE VALUES (-1, NULL, 'Unknown');

INSERT INTO dim_employee (employee_id, employee_name)
SELECT employee_id, first_name || ' ' || last_name FROM employees ORDER BY employee_id;

SELECT * FROM dim_employee ORDER BY employee_key LIMIT 4;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_key", "employee_id", "employee_name"], rows: [["-1", null, "Unknown"], ["1", "1", "Nancy Davolio"], ["2", "2", "Andrew Fuller"], ["3", "3", "Janet Leverling"]] },
            walkthrough: [
              { lines: [7, 8], md: "`-1` first; it sorts before every generated key." },
              { lines: [10, 11], md: "Generated keys **1 to 3** happen to equal the source ids here. That is a coincidence of load order, not a rule." },
            ],
            outputNote: "The printed statements without `TEMP`. Employees are sample rows typed here.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the fact load swaps keys",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Natural key in, surrogate key out",
            desc: "The natural key orders.customer_id is looked up in dim_customer. If found, the customer_key is used; if not found, -1 Unknown is used. Either way the result is stored in fact_sales.customer_key.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders.customer_id", sub: "natural key", shape: "db" },
              { id: "lookup", label: "Lookup in dim_customer", shape: "diamond" },
              { id: "hit", label: "Found: customer_key", tone: "result" },
              { id: "miss", label: "Not found: -1 Unknown", tone: "warning" },
              { id: "fact", label: "fact_sales.customer_key", tone: "definition" },
            ],
            edges: [
              { from: "src", to: "lookup" },
              { from: "lookup", to: "hit" },
              { from: "lookup", to: "miss" },
              { from: "hit", to: "fact" },
              { from: "miss", to: "fact" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. The fact load **swaps each natural key for a surrogate key**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: lookup with an Unknown fallback",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Load a fact with a **surrogate key lookup** and an **Unknown fallback**:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_employee (
  employee_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id  int UNIQUE
);
INSERT INTO dim_employee (employee_key, employee_id) OVERRIDING SYSTEM VALUE VALUES (-1, NULL);
INSERT INTO dim_employee (employee_id) SELECT employee_id FROM employees ORDER BY employee_id;

CREATE TEMP TABLE fact_orders AS
SELECT o.order_id,
       COALESCE(d.employee_key, -1) AS employee_key,
       o.freight
FROM orders o
LEFT JOIN dim_employee d ON d.employee_id = o.employee_id;

SELECT employee_key, COUNT(*) AS orders
FROM fact_orders
GROUP BY employee_key
ORDER BY employee_key
LIMIT 4;`,
          caption: "As printed. On the site's Northwind data it returned `-1: 1, 1: 11, 2: 11, 3: 11` (run while converting this note).",
          annotations: [
            { line: 10, note: "A miss gives NULL from the `LEFT JOIN`; `COALESCE` turns it into **-1**.", tone: "result" },
            { line: 13, note: "`LEFT JOIN`: **no order is lost**, matched or not.", tone: "definition" },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "fact_orders", columns: [{ name: "order_id", type: "int" }, { name: "employee_key", type: "int", fk: { table: "dim_employee", column: "employee_key" } }, { name: "freight", type: "numeric" }] },
            { name: "dim_employee", columns: [{ name: "employee_key", type: "int", pk: true }, { name: "employee_id", type: "int" }] },
          ],
          relations: [{ from: { table: "fact_orders", column: "employee_key" }, to: { table: "dim_employee", column: "employee_key" }, label: "surrogate key" }],
          caption: "The fact keeps the **surrogate** key only; `employee_id` stays in the dimension. The printed `CREATE TABLE AS` declares no foreign key; the line shows the match.",
        },
        {
          type: "example",
          example: {
            title: "Lookup on five sample orders",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS fact_orders, dim_employee, orders, employees;
CREATE TABLE employees (employee_id int PRIMARY KEY);
INSERT INTO employees VALUES (1), (2), (3);
CREATE TABLE orders (order_id int PRIMARY KEY, employee_id int, freight numeric(10,2));
INSERT INTO orders VALUES (10248, 1, 32.38), (10249, 2, 11.61), (10250, 1, 65.83), (10251, NULL, 41.34), (10252, 3, 51.30);`,
            code: `CREATE TABLE dim_employee (
  employee_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id  int UNIQUE
);
INSERT INTO dim_employee (employee_key, employee_id) OVERRIDING SYSTEM VALUE VALUES (-1, NULL);
INSERT INTO dim_employee (employee_id) SELECT employee_id FROM employees ORDER BY employee_id;

CREATE TABLE fact_orders AS
SELECT o.order_id,
       COALESCE(d.employee_key, -1) AS employee_key,
       o.freight
FROM orders o
LEFT JOIN dim_employee d ON d.employee_id = o.employee_id;

SELECT employee_key, COUNT(*) AS orders
FROM fact_orders
GROUP BY employee_key
ORDER BY employee_key
LIMIT 4;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_key", "orders"], rows: [["-1", "1"], ["1", "2"], ["2", "1"], ["3", "1"]] },
            walkthrough: [
              { lines: [13, 13], md: "Order 10251 has a NULL employee: `NULL = NULL` is not true, so even the `-1` row (whose `employee_id` is NULL) **does not match**." },
              { lines: [10, 10], md: "`COALESCE` sends it to **-1** anyway." },
              { lines: [15, 19], md: "Every one of the five orders is counted: 1 + 2 + 1 + 1." },
            ],
            outputNote: "The printed statements without `TEMP`. Employees and orders are sample rows typed here.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      layout: "wide",
      covers: ["Exercises", "Interview questions", "What is a surrogate key?", "Surrogate vs natural key: why not just use the natural key?", "How do you handle facts whose dimension member is missing?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why does SCD Type 2 require surrogate keys?", md: "Each version is a separate row; the natural key **repeats**, so a **new unique key per version** is needed for facts to point at the right one." },
            { title: "Why GENERATED ALWAYS rather than BY DEFAULT?", md: "`ALWAYS` **blocks accidental manual values**; you must write `OVERRIDING SYSTEM VALUE` on purpose, e.g. for the -1 row." },
            { title: "Should you use row_number() to create keys on each rebuild?", md: "**No.** Keys would change when rows are added or reordered, **breaking existing facts**. Keys must be stable." },
          ],
        },
        {
          type: "example",
          example: {
            title: "row_number() keys shift when a customer arrives",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS load_1, load_2;
CREATE TABLE load_1 (customer_id text);
INSERT INTO load_1 VALUES ('ALFKI'), ('ANTON'), ('BONAP');
CREATE TABLE load_2 (customer_id text);
INSERT INTO load_2 VALUES ('ALFKI'), ('ANATR'), ('ANTON'), ('BONAP');`,
            code: `SELECT l2.customer_id,
       (SELECT k FROM (SELECT customer_id, ROW_NUMBER() OVER (ORDER BY customer_id) AS k FROM load_1) a
         WHERE a.customer_id = l2.customer_id) AS key_load_1,
       ROW_NUMBER() OVER (ORDER BY l2.customer_id) AS key_load_2
FROM load_2 l2
ORDER BY l2.customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "key_load_1", "key_load_2"], rows: [["ALFKI", "1", "1"], ["ANATR", null, "2"], ["ANTON", "2", "3"], ["BONAP", "3", "4"]] },
            walkthrough: [
              { lines: [2, 3], md: "Keys from the first rebuild: ANTON = 2, BONAP = 3." },
              { lines: [4, 4], md: "ANATR sorts in between, so the second rebuild gives ANTON **3** and BONAP **4**. Old facts holding key 2 now point at **ANATR**." },
            ],
            outputNote: "Added here to prove exercise 3; two sample loads of customer ids.",
          },
        },
        {
          type: "steps",
          items: [
            { title: "What is a surrogate key?", md: "A **warehouse-generated, meaningless** identifier (usually an integer) that is the primary key of a dimension and the foreign key in facts." },
            { title: "Surrogate vs natural key: why not just use the natural key?", md: "Natural keys can **change**, **collide across sources**, be **long text**, and **cannot represent multiple versions** for SCD2." },
            { title: "How do you handle facts whose dimension member is missing?", md: "Map them to a **reserved Unknown key (-1)**, or create an **\"inferred member\"** row to be filled in later." },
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
            "**Regenerating keys** on full rebuilds.",
            "**Exposing** surrogate keys to business users as if they meant something.",
            "**Dropping the natural key** from the dimension, losing lineage.",
            "Using **UUIDs** where integers would do, making facts wider.",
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
            "`int` is enough for most dimensions; `bigint` for very large ones.",
            "**Index the natural key** (current rows) for fast lookups during loads.",
            "**Hash keys** (`md5` of natural key) are an option when loads run in parallel across systems, as in [Data Vault](/notes/dwh-data-modelling).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Meaningless, stable, integer, warehouse-owned.",
    "GENERATED ALWAYS AS IDENTITY in PostgreSQL.",
    "Keep the natural key in the dimension.",
    "Look up keys during fact loads; misses go to -1.",
    "Required for SCD Type 2.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
