import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/elt-architecture.md (/notes/elt-architecture). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:elt-architecture",
  sourceHash: "139c33a7b6f6",
  title: "ELT architecture: load raw first, transform inside the warehouse",
  summary: "ELT copies source data into the warehouse unchanged and then transforms it there with SQL models in layers (raw, staging, intermediate, marts) with tests, which keeps full raw history for reprocessing; ETL still wins when sensitive data must be masked before it lands.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. ETL vs ELT compare, layer architecture, staging/mart TEMP views on six real Northwind orders (HANAR 2997.40, VINET 978.60, VICTE 654.06 re-added); printed sqlite3 program run unchanged; exercises folded into the ELT/ETL grid.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the T moves into the warehouse",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "ELT (Extract, Load, Transform)", md: "Copy source data into the target **unchanged**, then run transformations **inside** the target, usually as SQL models (views or tables) on top of the raw layer." },
        {
          type: "compare",
          left: {
            title: "ETL",
            tone: "graphite",
            blocks: [{ type: "flow", direction: "right", nodes: [{ id: "s", label: "sources", shape: "db" }, { id: "t", label: "transform server" }, { id: "w", label: "warehouse", shape: "db" }], edges: [{ from: "s", to: "t", label: "extract" }, { from: "t", to: "w", label: "load clean" }] }],
          },
          right: {
            title: "ELT",
            tone: "result",
            blocks: [{ type: "flow", direction: "right", nodes: [{ id: "s", label: "sources", shape: "db" }, { id: "w", label: "warehouse raw", shape: "db" }, { id: "m", label: "SQL models", tone: "result" }], edges: [{ from: "s", to: "w", label: "extract + load" }, { from: "w", to: "m", label: "transform" }] }],
          },
          verdict: "Cloud warehouses made storage **cheap** and compute **elastic**, so teams now transform data where it lives.",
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
          type: "bullets", style: "check",
          items: [
            "**Raw history** stays in the warehouse: a new business rule can be applied to all past data.",
            "Transformations are plain SQL, **version-controlled and testable** (dbt is the common tool).",
            "Fewer moving parts: **no separate transform cluster**.",
          ],
        },
        { type: "margin", tone: "advanced", md: "Interviewers often ask when you would pick ETL over ELT, and vice versa: see the grid in section 10." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: five steps, four layers",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Only the loader is outside the warehouse",
            desc: "1. A loader (Fivetran, Airbyte, a Python job, COPY) lands source tables in a raw schema. 2. Staging models are one-to-one cleaned views over raw tables. 3. Intermediate models hold joins and business logic. 4. Marts are final facts and dimensions for BI. 5. Tests check uniqueness, not-null and relationships after each build.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "wh", label: "warehouse", tone: "definition" }],
            nodes: [
              { id: "ld", label: "1 loader", sub: "Fivetran, Airbyte, COPY", shape: "service" },
              { id: "raw", label: "raw", sub: "exact copies", group: "wh", shape: "db" },
              { id: "stg", label: "2 staging", sub: "rename, cast, dedupe", group: "wh" },
              { id: "int", label: "3 intermediate", sub: "joins, business logic", group: "wh" },
              { id: "mart", label: "4 marts", sub: "facts, dimensions", group: "wh", tone: "result" },
              { id: "test", label: "5 tests", sub: "after each build", group: "wh", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "ld", to: "raw", label: "land unchanged" },
              { from: "raw", to: "stg" },
              { from: "stg", to: "int" },
              { from: "int", to: "mart" },
              { from: "test", to: "mart", label: "check", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: layers as schemas, views and tables",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "The layering expressed as SQL objects (syntax sketch: `SELECT ...` is not runnable).",
          code: "CREATE SCHEMA raw;      -- exact copies of source tables\nCREATE SCHEMA staging;  -- cleaned, typed views\nCREATE SCHEMA marts;    -- facts and dimensions\n\nCREATE VIEW staging.stg_orders AS\nSELECT order_id, customer_id, order_date::date AS order_date, freight::numeric AS freight\nFROM raw.orders;\n\nCREATE TABLE marts.fct_orders AS\nSELECT ... FROM staging.stg_orders JOIN staging.stg_order_lines USING (order_id);",
          annotations: [
            { line: 1, note: "One schema per layer.", tone: "definition" },
            { line: 5, note: "Staging: a **view**, cast and renamed." },
            { line: 9, note: "Mart: a **table**, joined.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "sql",
          caption: "In dbt the same model is a file with Jinja references.",
          code: "-- models/marts/fct_orders.sql\nselect o.order_id, o.customer_id, sum(l.revenue) as revenue\nfrom {{ ref('stg_orders') }} o\njoin {{ ref('stg_order_lines') }} l using (order_id)\ngroup by 1, 2",
          annotations: [{ line: 3, note: "`ref()` replaces the hard-coded `staging.` names and records the dependency." }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: staging and mart views over Northwind",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Build the layers inside the database (as printed)",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text);\nINSERT INTO orders VALUES (10248, 'VINET'), (10249, 'TOMSP'), (10250, 'HANAR'), (10253, 'HANAR'), (10274, 'VINET'), (10251, 'VICTE');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n (10248, 11, 14.00, 12, 0), (10248, 42, 9.80, 10, 0), (10248, 72, 34.80, 5, 0),\n (10249, 14, 18.60, 9, 0), (10249, 51, 42.40, 40, 0),\n (10250, 41, 7.70, 10, 0), (10250, 51, 42.40, 35, 0.15), (10250, 65, 16.80, 15, 0.15),\n (10253, 31, 10.00, 20, 0), (10253, 39, 14.40, 42, 0), (10253, 49, 16.00, 40, 0),\n (10274, 71, 17.20, 20, 0), (10274, 72, 27.80, 7, 0),\n (10251, 22, 16.80, 6, 0.05), (10251, 57, 15.60, 15, 0.05), (10251, 65, 16.80, 20, 0);",
            code: "CREATE TEMP VIEW stg_order_lines AS\nSELECT order_id,\n       product_id,\n       unit_price * quantity * (1 - discount) AS revenue\nFROM order_details;\n\nCREATE TEMP VIEW mart_customer_revenue AS\nSELECT o.customer_id,\n       COUNT(DISTINCT o.order_id)        AS orders,\n       ROUND(SUM(l.revenue)::numeric, 2) AS revenue\nFROM orders o\nJOIN stg_order_lines l ON l.order_id = o.order_id\nGROUP BY o.customer_id;\n\nSELECT * FROM mart_customer_revenue ORDER BY revenue DESC LIMIT 5",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "orders", "revenue"],
              rows: [["HANAR", "2", "2997.40"], ["TOMSP", "1", "1863.40"], ["VINET", "2", "978.60"], ["VICTE", "1", "654.06"]],
            },
            walkthrough: [
              { lines: [1, 5], md: "**Staging**: one row per order line with its revenue; no joins." },
              { lines: [7, 13], md: "**Mart**: orders and revenue per customer, built on the staging view." },
              { lines: [15, 15], md: "BI reads the mart, never the raw tables." },
            ],
            outputNote: "The SQL is the printed note's. The setup holds six real Northwind orders and their lines, not the whole table.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the loader only copies",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sources to BI, logic only in SQL models",
            desc: "Sources go to the loader (EL), which writes the raw schema. Raw feeds staging models, then intermediate models, then marts, which BI tools read. Data tests point at the marts.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Sources", shape: "db" },
              { id: "loader", label: "Loader (EL)", shape: "service" },
              { id: "raw", label: "raw schema", shape: "db" },
              { id: "stg", label: "staging models" },
              { id: "int", label: "intermediate models" },
              { id: "marts", label: "marts", tone: "result" },
              { id: "bi", label: "BI tools", shape: "actor" },
              { id: "tests", label: "Data tests", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "src", to: "loader" },
              { from: "loader", to: "raw" },
              { from: "raw", to: "stg" },
              { from: "stg", to: "int" },
              { from: "int", to: "marts" },
              { from: "marts", to: "bi" },
              { from: "tests", to: "marts" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. All business logic lives **from staging to marts**; tests run against the built models.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: ELT in miniature with SQLite",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Land raw rows untouched, transform with SQL (as printed)",
            lang: "python",
            code: "import sqlite3\n\nwh = sqlite3.connect(\":memory:\")\nwh.execute(\"CREATE TABLE raw_orders(payload_order_id TEXT, payload_customer TEXT, payload_amount TEXT, _loaded_at TEXT)\")\nraw = [(\"1\", \"alfki\", \"100.5\", \"2024-01-01\"), (\"2\", \"BONAP\", \"20\", \"2024-01-01\"),\n       (\"1\", \"alfki\", \"100.5\", \"2024-01-02\")]  # duplicate delivered twice\nwh.executemany(\"INSERT INTO raw_orders VALUES (?,?,?,?)\", raw)  # Load: no changes\n\n# Transform inside the warehouse: cast, clean, deduplicate (keep latest load)\nwh.executescript(\"\"\"\nCREATE VIEW stg_orders AS\nSELECT CAST(payload_order_id AS INT) AS order_id,\n       UPPER(payload_customer)       AS customer_id,\n       CAST(payload_amount AS REAL)  AS amount\nFROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY payload_order_id ORDER BY _loaded_at DESC) AS rn\n      FROM raw_orders)\nWHERE rn = 1;\nCREATE VIEW mart_customer AS\nSELECT customer_id, COUNT(*) AS orders, SUM(amount) AS revenue FROM stg_orders GROUP BY customer_id;\n\"\"\")\nprint(wh.execute(\"SELECT * FROM mart_customer ORDER BY customer_id\").fetchall())\nassert wh.execute(\"SELECT COUNT(*) FROM raw_orders\").fetchone()[0] == 3  # raw keeps everything",
            run: "cpython",
            output: { kind: "text", text: "[('ALFKI', 1, 100.5), ('BONAP', 1, 20.0)]" },
            walkthrough: [
              { lines: [4, 7], md: "**Load**: three text rows go in unchanged, including a duplicate of order 1." },
              { lines: [11, 17], md: "**Staging view**: cast, upper-case, and keep only the latest load per order (`rn = 1`)." },
              { lines: [18, 19], md: "**Mart view**: orders and revenue per customer." },
              { lines: [21, 22], md: "The mart counts order 1 **once**; the raw table still holds all 3 rows." },
            ],
            outputNote: "The printed note's program, run unchanged here with Python's built-in `sqlite3`; the printed note does not show its output.",
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["payload_order_id", "payload_customer", "_loaded_at"], rows: [["1", "alfki", "2024-01-01"], ["2", "BONAP", "2024-01-01"], ["1", "alfki", "2024-01-02"]], caption: "raw_orders (3 rows, kept)" }],
          op: "stg_orders: cast, UPPER, keep latest load",
          opLang: "text",
          output: { type: "table", columns: ["customer_id", "orders", "revenue"], rows: [["ALFKI", 1, 100.5], ["BONAP", 1, 20]], caption: "mart_customer", tone: "result" },
          caption: "Values from the executed program above.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Business logic in the **loader**: that is ETL with none of the benefits.",
            "BI tools querying `raw` tables directly.",
            "No tests on models: **silent duplicates** reach the marts.",
            "Rebuilding every model as a full table each run when **incremental** models would do.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "9",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Raw tables **append-only** with a `_loaded_at` column.",
            "Heavy marts as tables (or incremental); light staging models as views.",
            "Partition or cluster large raw tables by **load date**.",
            "Run tests after each build and **fail the pipeline** on errors.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: [
        "Exercises",
        "Interview questions",
        "Why has ELT become popular?",
        "What are the downsides of ELT?",
        "What layers would you create in an ELT warehouse?",
        "Where does dbt fit?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "When ELT, when ETL",
          columns: [{ title: "ELT" }, { title: "ETL" }],
          rows: [
            { label: "New rule on 3 years of history", cells: ["change the SQL model, rebuild: raw is already there", "may need to **re-extract** from the source"], verdict: "good" },
            { label: "PII or card numbers", cells: ["raw sensitive data lands in the warehouse", "**mask or drop before** it lands"] },
            { label: "Target cannot run heavy transforms", cells: ["poor fit", "transform elsewhere first"] },
            { label: "Costs", cells: ["warehouse compute grows with transforms", "a separate transform server"] },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "What is the job of a staging model?", md: "A one-to-one cleaned view of a raw table: rename, cast, deduplicate. No joins or business logic." },
            { title: "Why has ELT become popular?", md: "Cloud warehouses separate cheap storage from elastic compute: loading raw and transforming with SQL is simple, scalable, and keeps full history for reprocessing." },
            { title: "Downsides of ELT?", md: "Raw, possibly sensitive data in the warehouse; compute costs grow with transforms; ungoverned SQL models sprawl." },
            { title: "Which layers?", md: "`raw` (exact copies), `staging` (one-to-one cleaned), `intermediate` (joins, logic), `marts` (facts and dimensions)." },
            { title: "Where does dbt fit?", md: "The T in ELT: compiles SQL models with dependencies, materialises them in the warehouse, runs data tests." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "ELT: load raw first, transform inside the warehouse.",
    "Layers: raw, staging, intermediate, marts.",
    "Raw history enables reprocessing with new rules.",
    "Mask sensitive data before load when policy requires it (ETL-style).",
    "dbt manages SQL transformations and tests.",
    "Views for light models, tables for heavy ones.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the sources-to-BI diagram in section 6 with the same nodes and edges." }],
});
