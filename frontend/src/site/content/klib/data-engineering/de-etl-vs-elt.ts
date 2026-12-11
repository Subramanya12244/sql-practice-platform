import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): visual entry note. Long-form theory: notes etl-architecture, elt-architecture; Daily e120. */
export default defineConceptNote({
  version: 1,
  id: "de-etl-vs-elt",
  subject: "data-engineering",
  category: "Pipelines",
  title: "ETL vs ELT",
  difficulty: "Beginner",
  summary: "ETL transforms data in a pipeline before loading it into the warehouse; ELT loads raw data first and transforms it inside the warehouse with SQL, keeping the raw copy for reprocessing.",
  keywords: ["etl", "elt", "extract", "transform", "load", "staging", "raw layer", "medallion", "dbt", "merge", "upsert"],
  tags: ["etl", "elt", "pipelines", "architecture"],
  estMinutes: 12,
  topics: ["de-etl-versus-elt", "de-data-transformation", "de-data-pipelines"],
  prerequisites: ["klib:de-fundamentals"],
  related: ["klib:de-batch-vs-streaming", "note:etl-architecture", "note:elt-architecture", "note:etl-transformation", "note:dbt-fundamentals", "note:etl-incremental-load"],
  status: "published",
  covers: {
    tags: ["etl", "elt", "transformation", "staging"],
    learningTopics: ["etl-architecture", "elt-architecture", "python-etl-pipelines"],
    notes: ["etl-architecture", "elt-architecture", "etl-transformation"],
  },

  learn: [
    "The order of the three steps in ETL and in ELT, and where the transformation runs.",
    "Why cheap warehouse compute and storage made ELT the default for analytics.",
    "How an ELT model turns raw text rows into typed, deduplicated tables with SQL (including MERGE).",
    "When ETL is still the right choice (privacy filtering, constrained targets, heavy non-SQL logic).",
  ],
  definition:
    "**ETL** (extract, transform, load) pulls data from sources, transforms it on a separate processing engine (a Python job, Spark, an integration tool) and loads only the finished result into the target. **ELT** (extract, load, transform) loads the extracted data into the warehouse or lakehouse almost unchanged, then transforms it there, usually with SQL models layered from raw to staging to marts.",
  why:
    "Where the transformation runs decides what you can recover and who can change it. In ETL a bug in the transform loses information before it ever reaches the warehouse, and only pipeline engineers can fix it. In ELT the raw data is kept, so a corrected SQL model can rebuild every downstream table, and analysts who know SQL can own transformations. ETL still wins when data must be filtered or masked before it is stored, or when the target cannot do the work.",
  howItWorks: [
    {
      heading: "Same steps, different order and place",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "ETL", tone: "definition" }, { title: "ELT", tone: "advanced" }],
          rows: [
            { label: "Where transforms run", cells: ["A pipeline engine outside the target (Python, Spark, integration tool).", "Inside the warehouse or lakehouse, as SQL (often managed with dbt)."] },
            { label: "What the target stores", cells: ["Only cleaned, modelled data.", "Raw copies plus staging and mart layers built from them."] },
            { label: "Fixing a transform bug", cells: ["Re-extract from the source, if the source still has the data.", "Rebuild models from the raw layer."] },
            { label: "Sensitive data", cells: ["Can be dropped or masked before it is stored.", "Lands raw first, so access control on the raw layer is essential."] },
            { label: "Who changes logic", cells: ["Pipeline engineers.", "Anyone who can write and review SQL models."] },
          ],
          note: "Most real platforms mix both: light ETL at ingestion (format conversion, PII masking, schema checks), then ELT in the warehouse.",
        },
      ],
    },
    {
      heading: "ELT layers",
      blocks: [
        { type: "steps", items: [
          { title: "raw", md: "Data as delivered, often all text, plus load metadata (`loaded_at`, source file). Append-only." },
          { title: "staging", md: "One model per source table: cast types, rename, trim, deduplicate. No business logic yet." },
          { title: "marts", md: "Business-facing facts and dimensions joined from staging models.", tone: "result" },
        ] },
        { type: "margin", md: "The lakehouse *medallion* names (bronze, silver, gold) describe the same idea." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "lanes",
        title: "ETL and ELT side by side",
        desc: "Two swimlanes. ETL lane: extract from source, transform on a pipeline server, load the finished table into the warehouse. ELT lane: extract from source, load raw rows into the warehouse, then transform inside the warehouse into staging and mart tables.",
        provenance: "conceptual",
        direction: "right",
        lanes: [
          { id: "etl", label: "ETL" },
          { id: "elt", label: "ELT" },
        ],
        nodes: [
          { id: "s1", label: "source", sub: "app DB, API, files", shape: "db", lane: "etl" },
          { id: "t1", label: "transform", sub: "pipeline server: cast, clean, join", shape: "service", lane: "etl", tone: "definition" },
          { id: "l1", label: "load", sub: "finished table only", shape: "db", lane: "etl", tone: "result" },
          { id: "s2", label: "source", sub: "app DB, API, files", shape: "db", lane: "elt" },
          { id: "l2", label: "load raw", sub: "warehouse raw layer", shape: "db", lane: "elt" },
          { id: "t2", label: "transform in SQL", sub: "staging → marts (dbt)", shape: "service", lane: "elt", tone: "advanced" },
          { id: "m2", label: "marts", sub: "rebuildable from raw", shape: "db", lane: "elt", tone: "result" },
        ],
        edges: [
          { from: "s1", to: "t1", label: "extract" },
          { from: "t1", to: "l1", label: "load" },
          { from: "s2", to: "l2", label: "extract + load" },
          { from: "l2", to: "t2", label: "SELECT" },
          { from: "t2", to: "m2", label: "CREATE / MERGE" },
        ],
        steps: [
          { label: "ETL: transform outside the warehouse, load the result", show: ["s1", "t1", "l1"] },
          { label: "ELT: load first, keep the raw copy", show: ["s2", "l2"] },
          { label: "ELT: transform inside the warehouse into marts", show: ["t2", "m2"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "de-etl-stages", caption: "Step a batch of records through extract, transform and load, and see where bad rows are caught in each design." }],
  examples: [
    {
      title: "ELT in PostgreSQL: raw text rows to a typed table with MERGE",
      lang: "sql",
      setup: `CREATE TABLE raw_orders (order_id text, customer text, amount text, loaded_at text);
INSERT INTO raw_orders VALUES
  ('1', ' asha ', '120.00', '2026-03-01 06:00'),
  ('2', 'BEN',    '40.00',  '2026-03-01 06:00'),
  ('2', 'ben',    '45.00',  '2026-03-02 06:00'),
  ('3', 'chen',   'n/a',    '2026-03-02 06:00'),
  ('4', 'dara',   '90.00',  '2026-03-02 06:00');
CREATE TABLE orders (order_id int PRIMARY KEY, customer text NOT NULL, amount numeric(10,2) NOT NULL);
INSERT INTO orders VALUES (1, 'Asha', 120.00), (2, 'Ben', 40.00);`,
      code: String.raw`WITH typed AS (
  SELECT order_id::int AS order_id, initcap(trim(customer)) AS customer,
         amount::numeric(10,2) AS amount, loaded_at::timestamp AS loaded_at
  FROM raw_orders
  WHERE amount ~ '^[0-9]+(\.[0-9]+)?$'
),
latest AS (
  SELECT DISTINCT ON (order_id) order_id, customer, amount
  FROM typed
  ORDER BY order_id, loaded_at DESC
)
MERGE INTO orders AS t
USING latest AS s ON t.order_id = s.order_id
WHEN MATCHED AND (t.customer, t.amount) IS DISTINCT FROM (s.customer, s.amount) THEN
  UPDATE SET customer = s.customer, amount = s.amount
WHEN NOT MATCHED THEN
  INSERT (order_id, customer, amount) VALUES (s.order_id, s.customer, s.amount);
SELECT order_id, customer, amount FROM orders ORDER BY order_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["order_id", "customer", "amount"], rows: [[1, "Asha", "120.00"], [2, "Ben", "45.00"], [4, "Dara", "90.00"]] },
      walkthrough: [
        { lines: [1, 6], md: "The staging step inside the warehouse: cast text to typed columns, trim and title-case names, and keep only amounts that look numeric. Order 3 (`n/a`) is filtered out, but its raw row is still in `raw_orders` for investigation." },
        { lines: [7, 11], md: "Order 2 was loaded twice; `DISTINCT ON` keeps the most recent load per `order_id`, so the corrected amount 45.00 wins." },
        { lines: [12, 17], md: "`MERGE` applies the batch idempotently: changed rows are updated (order 2), new rows are inserted (order 4), unchanged rows (order 1) are left alone. Running it again changes nothing." },
        { lines: [18, 18], md: "The target now holds typed, deduplicated rows: three orders, with order 2 at its latest amount." },
      ],
    },
    {
      title: "ETL in Python: transform with pandas, then load only clean rows",
      lang: "python",
      code: `import sqlite3
import pandas as pd

extracted = pd.DataFrame({
    "order_id": ["1", "2", "2", "3", "4"],
    "customer": [" asha ", "BEN", "ben", "chen", "dara"],
    "amount": ["120.00", "40.00", "45.00", "n/a", "90.00"],
})

# ETL: transform in the pipeline, BEFORE the warehouse sees any data
df = extracted.assign(
    order_id=extracted["order_id"].astype(int),
    customer=extracted["customer"].str.strip().str.title(),
    amount=pd.to_numeric(extracted["amount"], errors="coerce"),
)
rejected = df[df["amount"].isna()]
clean = df.dropna(subset=["amount"]).drop_duplicates("order_id", keep="last")
print("rejected before load:", rejected["order_id"].tolist())

warehouse = sqlite3.connect(":memory:")
clean.to_sql("orders", warehouse, index=False)
print(pd.read_sql("SELECT * FROM orders ORDER BY order_id", warehouse).to_string(index=False))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `rejected before load: [3]
 order_id customer  amount
        1     Asha   120.0
        2      Ben    45.0
        4     Dara    90.0`,
      },
      walkthrough: [
        { lines: [4, 8], md: "The same five extracted records, still as text." },
        { lines: [10, 15], md: "The transform runs in the pipeline process: cast ids, clean names, and turn non-numeric amounts into `NaN` with `errors=\"coerce\"`." },
        { lines: [16, 18], md: "Bad rows are split off before loading; duplicates keep the last occurrence. If you need to audit order 3 later, you must have saved `rejected` yourself." },
        { lines: [20, 22], md: "Only the finished rows reach the target (an in-memory SQLite database stands in for the warehouse). Same result as the ELT version, but the raw input is not in the warehouse." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Transforming in place without keeping raw data",
      wrong: { md: "Overwriting the loaded table with cleaned values, so the original rows are gone." },
      right: { md: "Keep an append-only raw layer and build cleaned tables from it." },
      why: "When a cleaning rule turns out to be wrong, ELT can rebuild from raw; without raw you must re-extract, and the source may no longer have the data.",
    },
    {
      title: "Loading PII raw because \"it is ELT\"",
      wrong: { md: "Copying full card numbers or health data into the raw layer that every analyst can query." },
      right: { md: "Mask, tokenise or drop restricted fields at ingestion (a small ETL step), and lock down the raw schema." },
      why: "ELT stores data before it is cleaned, so privacy rules must apply at load time, not later in a model.",
    },
    {
      title: "Non-idempotent loads",
      wrong: { lang: "sql", code: "INSERT INTO orders SELECT ... FROM raw_orders;  -- rerun = duplicates" },
      right: { lang: "sql", code: "MERGE INTO orders t USING latest s ON t.order_id = s.order_id\nWHEN MATCHED THEN UPDATE ...\nWHEN NOT MATCHED THEN INSERT ...;" },
      why: "Pipelines are retried and backfilled; a plain INSERT doubles rows on every rerun, MERGE or `INSERT ... ON CONFLICT` does not.",
    },
  ],
  whenToUse: [
    "ELT: analytics on a cloud warehouse or lakehouse, where SQL transforms are cheap and raw history is valuable.",
    "ELT: when analysts and analytics engineers maintain transformations as version-controlled SQL (dbt).",
    "ETL: when data must be filtered, masked or aggregated before it may be stored.",
    "ETL: when the target is an operational system or a constrained database that should receive only finished rows.",
  ],
  whenNotToUse: [
    "Avoid pure ELT when regulations forbid storing some raw fields at all.",
    "Avoid heavy ETL logic for transformations that are simple SQL over data already in the warehouse.",
  ],
  interview: [
    { q: "What is the difference between ETL and ELT?", a: "The order of load and transform. ETL transforms on a separate engine and loads finished data; ELT loads raw data into the warehouse and transforms it there, usually in layered SQL models.", level: "Beginner" },
    { q: "Why has ELT become popular?", a: "Cloud warehouses separate storage from compute and scale SQL cheaply, so keeping raw data and transforming in place is affordable; it makes reprocessing easy and lets SQL users own transformations with tools like dbt.", level: "Intermediate" },
    { q: "How do you make a load step idempotent?", a: "Write by key with MERGE or INSERT ... ON CONFLICT, or overwrite a whole partition, so rerunning the same batch leaves the same final state.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:etl-architecture", label: "Theory note: ETL architecture", href: "/notes/etl-architecture" },
    { entryId: "note:elt-architecture", label: "Theory note: ELT architecture", href: "/notes/elt-architecture" },
    { entryId: "day:e120", label: "Daily e120: ETL versus ELT", href: "/daily/engineer/day/120" },
    { entryId: "note:dbt-fundamentals", label: "Theory note: dbt fundamentals", href: "/notes/dbt-fundamentals" },
    { entryId: "map:etl-track", label: "Mind map: ETL track", href: "/mindmaps/etl-track" },
    { entryId: "tool:etl", label: "ETL Pipeline Playback", href: "/visual/etl" },
  ],
  practice: [
    { kind: "daily", ref: "e120", href: "/daily/engineer/day/120", label: "Day 120: ETL versus ELT" },
    { kind: "daily", ref: "e126", href: "/daily/engineer/day/126", label: "Day 126: Upserts with ON CONFLICT" },
    { kind: "python-exercise", ref: "transform-with-quarantine", href: "/practice/python/transform-with-quarantine", label: "Transform records and quarantine failures" },
    { kind: "python-exercise", ref: "composable-pipeline-stages", href: "/practice/python/composable-pipeline-stages", label: "Composable ETL stages" },
    { kind: "project", ref: "csv-to-postgres-etl", href: "/projects-lab/csv-to-postgres-etl", label: "Project: CSV to PostgreSQL ETL pipeline" },
    { kind: "lab", ref: "etl-builder", href: "/etl-builder", label: "ETL builder" },
  ],
  revision: [
    "ETL: extract → transform outside → load finished data.",
    "ELT: extract → load raw → transform in the warehouse (raw → staging → marts).",
    "ELT keeps raw history, so fixes are a rebuild; ETL can mask data before storage.",
    "Make loads idempotent: MERGE / ON CONFLICT / partition overwrite.",
  ],
  keyTerms: [
    { term: "Staging", md: "Typed, cleaned, one-to-one copies of source tables, before business logic." },
    { term: "MERGE", md: "SQL statement that inserts, updates or deletes target rows based on a join with a source." },
  ],
  references: [
    "PostgreSQL 18 documentation: MERGE",
    "dbt documentation: How we structure our dbt projects (staging, intermediate, marts)",
    "Joe Reis and Matt Housley, Fundamentals of Data Engineering (O'Reilly, 2022)",
  ],
});
