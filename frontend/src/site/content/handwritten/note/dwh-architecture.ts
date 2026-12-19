import { defineHandwrittenNote } from "../../../lib/dual/types";

const DWA_SETUP = `DROP TABLE IF EXISTS dwa_mart_monthly_freight, dwa_core_orders, dwa_stg_orders, dwa_orders;
CREATE TABLE dwa_orders (order_id INT PRIMARY KEY, customer_id TEXT, employee_id INT,
                         order_date DATE, shipped_date DATE, freight NUMERIC(10, 2));
INSERT INTO dwa_orders VALUES
  (10248, 'VINET', 5,    '1996-07-04', '1996-07-16',  32.38),
  (10249, 'TOMSP', 6,    '1996-07-05', '1996-07-10',  11.61),
  (10250, 'HANAR', 4,    '1996-07-08', '1996-07-12',  65.83),
  (10251, 'VICTE', NULL, '1996-07-08', '1996-07-15',  41.34),
  (10252, 'SUPRD', 4,    '1996-08-09', '1996-08-11',  51.30),
  (10253, 'HANAR', 3,    '1996-08-10', '1996-08-16',  58.17),
  (10254, 'CHOPS', 5,    NULL,         NULL,          22.98),
  (10255, 'RICSU', 9,    '1996-09-12', '1996-09-15', 148.33);`;

/** Handwritten counterpart of content/notes/warehousing/dwh-architecture.md (/notes/dwh-architecture). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-architecture",
  sourceHash: "b415ef5a01dc",
  title: "Data warehouse architecture: land, clean, model, serve",
  summary: "A warehouse is a stack of layers, each with one job: staging lands raw data, core cleans and conforms it, marts model it for BI. Kimball builds bottom-up, Inmon top-down, medallion renames the same layers bronze, silver and gold; ELT does the transforms inside the warehouse. Each layer can be rerun on its own.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against dwh-architecture.md: four layers with medallion names, rebuild-from-core rationale, Kimball/Inmon/medallion, ETL vs ELT, schema template, staging example, Mermaid flow, practical 3-layer script, exercises and interview answers present. 3 of 4 printed code blocks verbatim (Mermaid redrawn same nodes/edges); annotation lines 2/7/12/15 correct. Source issue labelled: 'one transaction' has no BEGIN/COMMIT. Both PGlite examples re-run by HTD5 on fresh PGlite (8 rows 1996-07-04..1996-09-12; 151.16 / 109.47 / 148.33) and rerun on the same DB without error. Lane diagrams: edges follow bottom-up/top-down and E-T-L vs E-L-T order correctly.","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 9 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: lanes layout not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one job per layer",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data warehouse architecture", md: "The arrangement of **layers and flows** that turns source data into **trusted, queryable models**. A warehouse is not one table: one layer lands raw data, one cleans it, one models it, and users are served from the last." },
        {
          type: "comparison",
          title: "The layers and their other names",
          rowHeader: "Layer",
          columns: [{ title: "Medallion name" }, { title: "What it holds" }],
          rows: [
            { label: "Source", cells: ["(outside the warehouse)", "OLTP databases, files, APIs"] },
            { label: "Staging", cells: ["raw / **bronze**", "A copy of source data, minimal changes"] },
            { label: "Core / integration", cells: ["**silver**", "Cleaned, conformed, deduplicated data, often with history"] },
            { label: "Presentation / marts", cells: ["**gold**", "Star schemas and aggregates for BI"] },
          ],
          note: "The four layers as the note defines them.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: rebuild one layer, not everything",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "result", title: "Debug and rerun by layer", md: "If a mart is wrong, **rebuild it from core** without re-extracting from the source." },
        { type: "margin", tone: "advanced", md: "Interviewers often ask you to **sketch this flow**: section 6 is the sketch." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three ways to build the layers",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "Kimball, Inmon and medallion",
            desc: "Kimball, bottom-up: build a conformed star schema per business process; the stars together form the warehouse. Inmon, top-down: build a normalised enterprise warehouse first, then derive marts from it. Medallion, in a lakehouse: bronze, then silver, then gold, the same layered idea with different names.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "kim", label: "Kimball" },
              { id: "inm", label: "Inmon" },
              { id: "med", label: "Medallion" },
            ],
            nodes: [
              { id: "k1", label: "star per process", sub: "conformed dims", lane: "kim", tone: "definition" },
              { id: "k2", label: "the warehouse", sub: "= all the stars", lane: "kim", tone: "result" },
              { id: "i1", label: "enterprise warehouse", sub: "normalised, first", lane: "inm", tone: "definition" },
              { id: "i2", label: "marts", sub: "derived from it", lane: "inm", tone: "result" },
              { id: "m1", label: "bronze", lane: "med" },
              { id: "m2", label: "silver", lane: "med" },
              { id: "m3", label: "gold", lane: "med", tone: "result" },
            ],
            edges: [
              { from: "k1", to: "k2", label: "bottom-up" },
              { from: "i1", to: "i2", label: "top-down" },
              { from: "m1", to: "m2" },
              { from: "m2", to: "m3" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "ETL versus ELT: where the transform runs",
            desc: "ETL extracts from the source, transforms the data outside the warehouse, then loads the result. ELT extracts, loads the raw data into the warehouse first, then transforms it inside the warehouse with SQL, usually with dbt.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "etl", label: "ETL" },
              { id: "elt", label: "ELT" },
            ],
            nodes: [
              { id: "e1", label: "extract", lane: "etl" },
              { id: "e2", label: "transform", sub: "before loading", lane: "etl", tone: "warning" },
              { id: "e3", label: "load", sub: "into warehouse", lane: "etl", shape: "db" },
              { id: "l1", label: "extract", lane: "elt" },
              { id: "l2", label: "load raw", sub: "into warehouse", lane: "elt", shape: "db" },
              { id: "l3", label: "transform in SQL", sub: "inside, usually dbt", lane: "elt", tone: "result" },
            ],
            edges: [
              { from: "e1", to: "e2" },
              { from: "e2", to: "e3" },
              { from: "l1", to: "l2" },
              { from: "l2", to: "l3" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: layers as PostgreSQL schemas",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE SCHEMA staging;\nCREATE SCHEMA core;\nCREATE SCHEMA mart;\n\nCREATE TABLE staging.orders AS SELECT * FROM source_orders;      -- land\nCREATE TABLE core.orders    AS SELECT ... FROM staging.orders;   -- clean\nCREATE TABLE mart.fact_sales AS SELECT ... FROM core.orders ...; -- model",
          caption: "The printed syntax template. The `...` are placeholders, so it does not run as written.",
          annotations: [
            { line: 1, note: "One **schema per layer**.", tone: "definition" },
            { line: 5, note: "**Land**: copy the source as-is." },
            { line: 6, note: "**Clean**: reads only from staging." },
            { line: 7, note: "**Model**: reads only from core.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: staging with load metadata",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE TEMP TABLE stg_orders AS\nSELECT o.*, now() AS _loaded_at, 'northwind' AS _source\nFROM orders o;\n\nSELECT COUNT(*) AS rows_loaded, MIN(order_date), MAX(order_date)\nFROM stg_orders;",
          caption: "As printed: copy the source as-is, plus load metadata.",
          annotations: [
            { line: 2, note: "Every source column, plus **when** and **from where** it was loaded.", tone: "definition" },
            { line: 5, note: "A quick load check: row count and date range." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The staging load on eight sample orders",
            lang: "sql",
            setup: DWA_SETUP,
            code: "CREATE TEMP TABLE dwa_stg_orders AS\nSELECT o.*, now() AS _loaded_at, 'northwind' AS _source\nFROM dwa_orders o;\n\nSELECT COUNT(*) AS rows_loaded, MIN(order_date), MAX(order_date)\nFROM dwa_stg_orders;",
            run: "pglite",
            output: { kind: "table", columns: ["rows_loaded", "min", "max"], rows: [["8", "1996-07-04", "1996-09-12"]] },
            walkthrough: [
              { lines: [1, 3], md: "Staging keeps **all 8 rows**, including order 10254, which has no order date: staging does not clean." },
              { lines: [5, 6], md: "`MIN` and `MAX` skip that NULL. Unnamed aggregates come back as columns `min` and `max`." },
            ],
            outputNote: "The query is printed in the note; table names carry a `dwa_` prefix and the eight Northwind-style rows are made up here so it runs in PGlite. `_loaded_at` changes every run, so the check leaves it out.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: every arrow can be rerun",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sources to BI, one layer at a time",
            desc: "Sources (OLTP, files, APIs) feed staging (raw). Staging feeds core (clean, conformed, history). Core feeds the marts (star schemas). Marts feed BI and reports. Each arrow is a pipeline step that can be rerun on its own.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Sources", sub: "OLTP, files, APIs", shape: "db" },
              { id: "stg", label: "Staging", sub: "raw" },
              { id: "core", label: "Core", sub: "conformed + history", tone: "definition" },
              { id: "mart", label: "Marts", sub: "star schemas", tone: "result" },
              { id: "bi", label: "BI and reports", shape: "actor" },
            ],
            edges: [
              { from: "src", to: "stg" },
              { from: "stg", to: "core" },
              { from: "core", to: "mart" },
              { from: "mart", to: "bi" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. **Each arrow is a pipeline step that can be rerun on its own.**",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: three layers in one script",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE TEMP TABLE stg_orders AS\nSELECT * FROM orders;\n\nCREATE TEMP TABLE core_orders AS\nSELECT order_id,\n       customer_id,\n       COALESCE(employee_id, -1) AS employee_id,   -- unknown member\n       order_date,\n       shipped_date,\n       freight\nFROM stg_orders\nWHERE order_date IS NOT NULL;\n\nCREATE TEMP TABLE mart_monthly_freight AS\nSELECT date_trunc('month', order_date)::date AS month,\n       COUNT(*) AS orders,\n       SUM(freight) AS freight\nFROM core_orders\nGROUP BY 1;\n\nSELECT * FROM mart_monthly_freight ORDER BY month LIMIT 5;",
          caption: "As printed. The note introduces it as \"three layers in one transaction\", but the script has no `BEGIN` / `COMMIT`: it is three separate statements unless your client wraps them.",
          annotations: [
            { line: 2, note: "**Staging**: a straight copy.", tone: "definition" },
            { line: 7, note: "**Core**: a missing employee becomes the **unknown member** `-1`." },
            { line: 12, note: "**Core**: drop rows with no order date." },
            { line: 15, note: "**Mart**: one row per month.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The three layers on the same eight orders",
            lang: "sql",
            setup: DWA_SETUP,
            code: "CREATE TEMP TABLE dwa_stg_orders AS\nSELECT * FROM dwa_orders;\n\nCREATE TEMP TABLE dwa_core_orders AS\nSELECT order_id,\n       customer_id,\n       COALESCE(employee_id, -1) AS employee_id,   -- unknown member\n       order_date,\n       shipped_date,\n       freight\nFROM dwa_stg_orders\nWHERE order_date IS NOT NULL;\n\nCREATE TEMP TABLE dwa_mart_monthly_freight AS\nSELECT date_trunc('month', order_date)::date AS month,\n       COUNT(*) AS orders,\n       SUM(freight) AS freight\nFROM dwa_core_orders\nGROUP BY 1;\n\nSELECT * FROM dwa_mart_monthly_freight ORDER BY month LIMIT 5;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "orders", "freight"], rows: [["1996-07-01", "4", "151.16"], ["1996-08-01", "2", "109.47"], ["1996-09-01", "1", "148.33"]] },
            walkthrough: [
              { lines: [1, 2], md: "Staging: all 8 orders." },
              { lines: [4, 12], md: "Core: order 10251's NULL employee becomes `-1`; order 10254 (no order date) is dropped, leaving 7." },
              { lines: [14, 19], md: "Mart: July has 4 orders, 32.38 + 11.61 + 65.83 + 41.34 = **151.16** of freight." },
              { lines: [21, 21], md: "Only 3 months exist, so `LIMIT 5` returns 3 rows." },
            ],
            outputNote: "The script is printed in the note; table names carry a `dwa_` prefix and the sample rows are made up here so it runs in PGlite.",
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "order_date", "freight"], rows: [[10248, "1996-07-04", "32.38"], [10249, "1996-07-05", "11.61"], [10250, "1996-07-08", "65.83"], [10251, "1996-07-08", "41.34"], [10252, "1996-08-09", "51.30"], [10253, "1996-08-10", "58.17"], [10255, "1996-09-12", "148.33"]] }],
          op: "GROUP BY date_trunc('month', order_date)",
          opLang: "sql",
          output: { type: "table", columns: ["month", "orders", "freight"], rows: [["1996-07-01", 4, "151.16"], ["1996-08-01", 2, "109.47"], ["1996-09-01", 1, "148.33"]], tone: "result" },
          caption: "Core (7 rows: order 10254 already dropped) into the mart. Values from the PGlite run above.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "8",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Mistakes",
            tone: "warning",
            blocks: [{
              type: "bullets", style: "cross",
              items: [
                "Letting BI tools **query staging** tables directly.",
                "**Transforming in staging**, so you cannot replay raw data.",
                "No load metadata (`_loaded_at`, source, batch id): debugging gets hard.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Keep staging **append-only** and cheap to load.",
                "Make each layer **idempotent**: rerunning a load gives the same result.",
                "Build marts as **tables or materialized views**, not deep chains of views.",
              ],
            }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: ["Exercises", "Interview questions", "Kimball or Inmon?", "Why have a staging layer?", "What is ELT and why is it popular?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "A mart shows wrong totals: what first?", md: "Check **core** for the bug; if core is right, rebuild **only the mart** from core. Re-extracting from source is the last resort." },
            { title: "ETL versus ELT?", md: "ETL transforms **before** loading into the warehouse; ELT loads raw data first and transforms **inside** the warehouse." },
            { title: "Bronze, silver, gold?", md: "Bronze is **staging**, silver is **core**, gold is **marts**." },
            { title: "Kimball or Inmon?", md: "Kimball builds **dimensional marts per process** with conformed dimensions, fast to deliver. Inmon builds a **normalised enterprise model** first: more upfront work, one integrated core. Most modern teams use Kimball-style marts on a layered (medallion) platform.", tone: "result" },
            { title: "Why have a staging layer?", md: "It **decouples** extraction from transformation, keeps a **replayable raw copy**, and limits load on the source." },
            { title: "What is ELT, and why is it popular?", md: "Load raw data first, then transform in SQL inside the warehouse. Cloud warehouses have cheap compute, and tools like **dbt** make SQL transforms testable.", tone: "advanced" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Layers: source, staging, core, marts.",
    "Medallion: bronze, silver, gold.",
    "Kimball bottom-up, Inmon top-down.",
    "ELT transforms inside the warehouse.",
    "Every layer should be rerunnable.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
