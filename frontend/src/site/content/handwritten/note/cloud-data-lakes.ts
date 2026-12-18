import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-data-lakes.md (/notes/cloud-data-lakes). Converter D4. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-data-lakes",
  sourceHash: "964ba268eda5",
  title: "Data lakes and lakehouses: from swamp to tables",
  summary: "A data lake is files in object storage with schema on read; medallion layers, a catalog and an open table format (Delta, Iceberg, Hudi) with an atomic transaction log turn it into a lakehouse that supports ACID commits, MERGE, deletes and time travel.",
  author: "D4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. Definitions, medallion table, atomic-commit explanation, both DDL blocks and the Delta MERGE block verbatim with correct annotations; Mermaid redrawn with the same nodes and edges; cloud mapping, GDPR delete, exercises, mistakes, best practices and interview answers match. Toy transaction log verified by the gate and labelled a teaching model; MERGE transform labelled illustrative. Cloud facts checked (Athena Iceberg DDL, OPTIMIZE, rewrite_data_files, VACUUM/expire snapshots): no error found.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: structure stops the swamp",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Data lake", md: "**Files in object storage** (S3, ADLS Gen2, GCS), any format, **schema applied on read**." },
            { term: "Catalog", md: "Metadata mapping **table names to file locations and schemas** (Glue Data Catalog, Hive metastore, Unity Catalog, BigQuery/BigLake, Dataplex, Purview)." },
            { term: "Open table format", md: "**Delta Lake, Apache Iceberg or Apache Hudi**: a **transaction log over Parquet files**, giving ACID commits, `MERGE`, schema evolution and time travel.", tone: "definition" },
            { term: "Lakehouse", md: "A lake **with a table format and catalog**, serving both BI and data science.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Lake + layers + catalog + table format",
            desc: "Files in object storage without structure become a data swamp. Adding medallion layers, a catalog and an open table format turns the lake into a lakehouse you can query like a warehouse.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "files", label: "files in object storage", shape: "doc" },
              { id: "swamp", label: "data swamp", sub: "no structure", tone: "warning" },
              { id: "add", label: "layers + catalog", sub: "+ table format", tone: "definition" },
              { id: "lh", label: "lakehouse", sub: "query like a warehouse", tone: "result" },
            ],
            edges: [
              { from: "files", to: "swamp", label: "left alone" },
              { from: "files", to: "add", label: "add" },
              { from: "add", to: "lh" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Why it matters: classic lake problems a table format removes",
          columns: [{ title: "Plain files" }, { title: "With a table format", tone: "result" }],
          rows: [
            { label: "Failed write", cells: ["**half-written outputs** visible", "readers see only **committed** snapshots"] },
            { label: "Updates and deletes", cells: ["none (but GDPR needs deletes)", "`MERGE`, `UPDATE`, `DELETE`"] },
            { label: "Schema", cells: ["no reliable schema", "enforced, with schema evolution"] },
          ],
          note: "Lakes stay **cheap and flexible** either way.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: medallion layers and atomic commits",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "The medallion layout",
          rowHeader: "Layer",
          columns: [{ title: "Content" }, { title: "Typical rules" }],
          rows: [
            { label: "Bronze (raw)", cells: ["Data as received, **append-only**", "Keep source fidelity; add ingest timestamp and source file"] },
            { label: "Silver (clean)", cells: ["Typed, deduplicated, conformed", "Enforce schema, fix keys, apply CDC merges"] },
            { label: "Gold (curated)", cells: ["Business aggregates and dimensional models", "Shaped for BI; often loaded into a warehouse"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "A table-format write never shows half a result",
            desc: "The writer engine first writes new Parquet files to storage. Then it atomically commits one log entry listing added and removed files. A reader asks the log for the latest committed snapshot and reads only the files it lists, so it never sees a partial write.",
            provenance: "conceptual",
            lanes: [{ id: "w", label: "writer" }, { id: "f", label: "Parquet files" }, { id: "l", label: "transaction log" }, { id: "r", label: "reader" }],
            nodes: [
              { id: "w1", label: "write new files", lane: "w" },
              { id: "f1", label: "new files exist", sub: "not yet visible", lane: "f", tone: "warning" },
              { id: "w2", label: "commit", lane: "w", tone: "definition" },
              { id: "l1", label: "entry: added/removed", lane: "l", tone: "result" },
              { id: "r1", label: "latest snapshot", lane: "r" },
            ],
            edges: [
              { from: "w1", to: "f1", kind: "message", label: "1. write" },
              { from: "w2", to: "l1", kind: "message", label: "2. atomic append" },
              { from: "r1", to: "l1", kind: "message", label: "3. read log" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A toy transaction log: snapshots and time travel",
            lang: "python",
            code: "log = []   # toy transaction log: one entry per commit\n\ndef commit(add=(), remove=()):\n    log.append({\"add\": set(add), \"remove\": set(remove)})\n\ndef snapshot(version):\n    files = set()\n    for entry in log[: version + 1]:\n        files = (files | entry[\"add\"]) - entry[\"remove\"]\n    return sorted(files)\n\ncommit(add=[\"part-1.parquet\", \"part-2.parquet\"])        # v0: first load\ncommit(add=[\"part-3.parquet\"])                          # v1: append\ncommit(add=[\"part-2b.parquet\"], remove=[\"part-2.parquet\"])  # v2: DELETE rewrote part-2\nprint(\"latest :\", snapshot(len(log) - 1))\nprint(\"v1     :\", snapshot(1))",
            run: "cpython",
            output: { kind: "text", text: "latest : ['part-1.parquet', 'part-2b.parquet', 'part-3.parquet']\nv1     : ['part-1.parquet', 'part-2.parquet', 'part-3.parquet']" },
            walkthrough: [
              { lines: [1, 4], md: "Each commit appends one entry listing **added** and **removed** files." },
              { lines: [6, 10], md: "A snapshot replays the log up to a version: add, then remove." },
              { lines: [14, 14], md: "A `DELETE` rewrites only the affected file: adds `part-2b`, removes `part-2`." },
              { lines: [15, 16], md: "The latest snapshot no longer lists `part-2`; version 1 (time travel) still does." },
            ],
            outputNote: "A teaching model of the idea, not Delta's or Iceberg's real log format. It shows why old files stay readable until VACUUM or snapshot expiry removes them.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: register tables over the lake",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE EXTERNAL TABLE silver.orders (\n  order_id    BIGINT,\n  customer_id STRING,\n  amount      DECIMAL(12,2)\n)\nPARTITIONED BY (order_date DATE)\nSTORED AS PARQUET\nLOCATION 's3://acme-lake/silver/orders/';",
          caption: "Register an external Parquet table over the lake (Athena / Spark SQL style), as printed.",
          annotations: [
            { line: 1, note: "**External**: the engine stores only metadata; files stay in S3.", tone: "definition" },
            { line: 6, note: "A partition column: one folder per `order_date`." },
            { line: 8, note: "Where the files live." },
          ],
        },
        {
          type: "code", lang: "sql",
          code: "CREATE TABLE silver.orders_iceberg (\n  order_id BIGINT, customer_id STRING, amount DECIMAL(12,2), order_date DATE)\nPARTITIONED BY (day(order_date))\nLOCATION 's3://acme-lake/silver/orders_iceberg/'\nTBLPROPERTIES ('table_type' = 'ICEBERG');",
          caption: "An Iceberg table in Athena, as printed.",
          annotations: [
            { line: 3, note: "**Hidden partitioning**: partition by `day(order_date)`, no extra column to filter on.", tone: "definition" },
            { line: 5, note: "This property makes it an **Iceberg** table.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: bronze to silver upsert with Delta Lake",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from delta.tables import DeltaTable\nfrom pyspark.sql import functions as F\n\nbronze = (spark.read.format(\"json\").load(\"s3://acme-lake/bronze/orders/dt=2024-06-01/\")\n          .withColumn(\"_ingested_at\", F.current_timestamp()))\nclean = (bronze.dropDuplicates([\"order_id\"])\n               .withColumn(\"amount\", F.col(\"amount\").cast(\"decimal(12,2)\")))\n\nsilver = DeltaTable.forPath(spark, \"s3://acme-lake/silver/orders/\")\n(silver.alias(\"t\")\n   .merge(clean.alias(\"s\"), \"t.order_id = s.order_id\")\n   .whenMatchedUpdateAll()\n   .whenNotMatchedInsertAll()\n   .execute())",
          caption: "PySpark with Delta Lake, as printed. Needs a Spark session with Delta and S3 access, so it is not run here.",
          annotations: [
            { line: 4, note: "Read one day of **bronze** JSON." },
            { line: 5, note: "Add an ingest timestamp." },
            { line: 6, note: "**Deduplicate** on the key before merging." },
            { line: 7, note: "Cast `amount` to a typed decimal: silver is **typed**." },
            { line: 11, note: "Match target `t` and source `s` on `order_id`.", tone: "definition" },
            { line: 12, note: "Existing order: **update** all columns." },
            { line: 13, note: "New order: **insert**.", tone: "result" },
          ],
        },
        {
          type: "transform",
          op: "MERGE ON t.order_id = s.order_id",
          opLang: "text",
          inputs: [
            { type: "table", columns: ["order_id", "amount"], rows: [[1, "10.00"], [2, "25.00"]], caption: "silver `t` before" },
            { type: "table", columns: ["order_id", "amount"], rows: [[2, "27.50"], [3, "8.00"]], caption: "clean `s` (deduplicated)" },
          ],
          output: { type: "table", columns: ["order_id", "amount"], rows: [[1, "10.00"], [2, "27.50"], [3, "8.00"]], highlightRows: [1, 2], caption: "silver after: 2 updated, 3 inserted" },
          caption: "Illustrative rows (not executed): matched keys are updated, unmatched keys are inserted, other target rows stay.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the lakehouse on any cloud",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Bronze to silver to gold, governed by the catalog",
            desc: "Databases, APIs and events land in bronze as raw files. Bronze is cleaned into silver Delta or Iceberg tables. Silver feeds gold marts and aggregates, which feed BI and the warehouse. Silver also feeds data science and ML. The catalog and governance layer covers silver and gold.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Databases, APIs, events", shape: "db" },
              { id: "bronze", label: "Bronze", sub: "raw files" },
              { id: "silver", label: "Silver", sub: "Delta/Iceberg tables", tone: "definition" },
              { id: "gold", label: "Gold", sub: "marts, aggregates", tone: "result" },
              { id: "bi", label: "BI and warehouse", shape: "pill" },
              { id: "ml", label: "Data science / ML", shape: "pill" },
              { id: "catalog", label: "Catalog", sub: "and governance", shape: "doc", tone: "advanced" },
            ],
            edges: [
              { from: "src", to: "bronze" },
              { from: "bronze", to: "silver" },
              { from: "silver", to: "gold" },
              { from: "gold", to: "bi" },
              { from: "silver", to: "ml" },
              { from: "catalog", to: "silver", style: "dashed" },
              { from: "catalog", to: "gold", style: "dashed" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
        {
          type: "comparison",
          title: "Cloud mapping",
          columns: [{ title: "AWS" }, { title: "Azure" }, { title: "Google Cloud" }],
          rows: [
            { label: "Storage", cells: ["S3", "ADLS Gen2", "GCS"] },
            { label: "Compute", cells: ["Glue/EMR", "Databricks/Synapse Spark/Fabric", "Dataproc/BigQuery"] },
            { label: "Catalog", cells: ["Glue Catalog + Lake Formation", "Unity Catalog/Purview", "Dataplex/BigLake"] },
          ],
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a GDPR delete",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Plain Parquet", tone: "warning", blocks: [{ type: "prose", md: "Rewrite **whole partitions by hand**." }] },
          right: { title: "Delta or Iceberg", tone: "result", blocks: [{ type: "code", lang: "text", code: "DELETE FROM silver.customers WHERE customer_id = 'X'" }, { type: "prose", md: "The engine rewrites **only affected files** and commits." }] },
        },
        { type: "callout", tone: "warning", title: "Deleted is not gone yet", md: "Old files remain for **time travel** until you run `VACUUM` (Delta) or **expire snapshots** (Iceberg). Plan retention to meet the **deletion deadline**." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**No catalog**: every team guesses paths and schemas.",
            "**Transforming in bronze**, losing the ability to replay.",
            "**Over-partitioning**, which creates small files.",
            "Skipping **compaction and snapshot cleanup** on table-format tables.",
            "**Bucket-level access** for everyone instead of table/column grants.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Compact small files** (`OPTIMIZE` in Delta, `rewrite_data_files` in Iceberg).",
            "**Cluster or Z-order** on frequent filter columns.",
            "Iceberg **hidden partitioning** (`day(ts)`): users need not filter on a separate partition column.",
            "**One table format per platform** where possible, to limit tooling sprawl.",
            "**Govern access through the catalog** (Lake Formation, Unity Catalog, BigLake), not raw storage permissions.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between a data lake and a data warehouse?",
        "Explain bronze, silver and gold.",
        "Delta Lake vs Iceberg?",
        "How do you avoid a data swamp?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "A cleaning bug is found. Rebuild silver from which layer?", md: "**Bronze.** It keeps raw data unchanged, which is why it is append-only." },
            { title: "What does a table format solve that partitioned Parquet alone does not?", md: "**Atomic commits and row-level changes**: readers never see partial writes; MERGE/UPDATE/DELETE work without hand-rewriting partitions." },
            { title: "Why might time travel conflict with deletion requests?", md: "Deleted rows remain in **old data files** referenced by earlier snapshots until those snapshots are **expired or vacuumed**." },
            { title: "Explain bronze, silver and gold.", md: "Bronze: raw, append-only. Silver: cleaned, typed, deduplicated. Gold: business-ready aggregates and models. **Each layer can be rebuilt from the previous one.**" },
            { title: "How do you avoid a data swamp?", md: "A **catalog with owners and descriptions**, enforced layers, schema checks at silver, data quality tests, access controls through the catalog." },
          ],
        },
        {
          type: "comparison",
          title: "Two pairs to keep apart",
          columns: [{ title: "First" }, { title: "Second" }],
          rows: [
            { label: "Lake vs warehouse", cells: ["**Lake**: files of any format in object storage, **schema-on-read**", "**Warehouse**: structured tables in a managed engine, **schema-on-write**, strong SQL performance"] },
            { label: "Delta Lake vs Iceberg", cells: ["**Delta**: native to Databricks, widely supported in Spark", "**Iceberg**: engine-neutral, hidden partitioning and partition evolution; Athena, Snowflake, BigQuery and others"] },
          ],
          note: "A **lakehouse** adds warehouse-like transactions and governance to the lake. Both formats add ACID logs over Parquet, and interoperability keeps improving.",
        },
      ],
    },
  ],
  takeaways: [
    "Lake = files in object storage + schema on read.",
    "Bronze raw, silver clean, gold business.",
    "Catalog maps tables to files.",
    "Delta / Iceberg / Hudi = ACID, MERGE, time travel.",
    "Compact small files; clean old snapshots.",
    "Govern via catalog grants, not bucket ACLs.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the lakehouse diagram in section 5 with the same nodes and edges." }],
});
