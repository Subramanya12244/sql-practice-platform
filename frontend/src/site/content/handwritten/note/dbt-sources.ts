import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-sources.md (/notes/dbt-sources). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-sources",
  sourceHash: "4d95e6298b11",
  title: "dbt sources: declare raw tables once, select them with source()",
  summary: "Raw tables loaded by other tools are declared once in YAML as sources; source() compiles to the qualified table name and adds a DAG edge, dbt source freshness compares max(loaded_at_field) with warn_after and error_after, and only staging models should select from sources.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Compiled SQL's missing database part stated in outputNote (dbt would render \"northwind\".\"public\".\"customers\"); freshness decision flow error-before-warn matches the Python model and exercise 2 (72 h > 48 h); order_date stand-in flagged against the common-mistakes rule.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: dbt did not build these tables",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Source", md: "A **YAML declaration of an existing table**: a source name (often the loading system or schema), a database and schema, and a list of tables. `{{ source('northwind', 'orders') }}` compiles to the fully qualified table name." },
        {
          type: "comparison",
          title: "source() vs ref()",
          columns: [{ title: "`source()`" }, { title: "`ref()`" }],
          rows: [
            { label: "Points to", cells: ["a table dbt **did not build** (loaded by Fivetran, Airbyte, a Python job)", "a **dbt node**: model, seed or snapshot"] },
            { label: "Declared in", cells: ["YAML `sources:`", "the node's own file"] },
            { label: "DAG edge", cells: ["yes", "yes"] },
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
          type: "bullets", style: "check",
          items: [
            "Raw table names live in **one place**: if the loader moves the schema, change one line.",
            "Sources appear in the **DAG and docs**: lineage starts at the real origin.",
            "**Test** raw data and **check freshness** before building anything on top.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: resolve, link, check freshness",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Read `sources:` blocks", md: "From any `.yml` file under `models/`." },
            { title: "2. Resolve `source('src', 'tbl')`", md: "To `database.schema.identifier`, and add a DAG edge.", tone: "definition" },
            { title: "3. `dbt source freshness`", md: "Queries `max(loaded_at_field)` per table and compares it to `warn_after` and `error_after`." },
            { title: "4. Source tests", md: "Run with `dbt test --select source:northwind`." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How freshness decides pass, warn or error",
            desc: "dbt selects max(loaded_at_field) and computes its age. If the age is over error_after (48 hours here), the result is error. Otherwise, if it is over warn_after (24 hours), the result is warn. Otherwise it passes.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "max", label: "max(loaded_at_field)", sub: "age = now - max", tone: "definition" },
              { id: "e", label: "age > 48 h?", sub: "error_after", shape: "diamond" },
              { id: "w", label: "age > 24 h?", sub: "warn_after", shape: "diamond" },
              { id: "err", label: "error", tone: "warning" },
              { id: "warn", label: "warn", tone: "highlight" },
              { id: "pass", label: "pass", tone: "result" },
            ],
            edges: [
              { from: "max", to: "e" },
              { from: "e", to: "err", label: "yes" },
              { from: "e", to: "w", label: "no" },
              { from: "w", to: "warn", label: "yes" },
              { from: "w", to: "pass", label: "no" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The freshness rule on three ages",
            lang: "python",
            code: "from datetime import datetime, timedelta\n\nwarn_after = timedelta(hours=24)\nerror_after = timedelta(hours=48)\nnow = datetime(2024, 3, 10, 6, 0)\n\nfor table, max_loaded_at in [(\"orders\", datetime(2024, 3, 7, 6, 0)),\n                             (\"order_details\", datetime(2024, 3, 9, 2, 0)),\n                             (\"customers\", datetime(2024, 3, 10, 1, 0))]:\n    age = now - max_loaded_at\n    status = \"error\" if age > error_after else \"warn\" if age > warn_after else \"pass\"\n    print(f\"{table:<14} age={age.total_seconds() / 3600:>4.0f}h  {status}\")",
            run: "cpython",
            output: { kind: "text", text: "orders         age=  72h  error\norder_details  age=  28h  warn\ncustomers      age=   5h  pass" },
            walkthrough: [
              { lines: [3, 4], md: "The thresholds from the YAML below: warn at 24 h, error at 48 h." },
              { lines: [10, 11], md: "Age = now minus the latest load; check `error_after` first." },
              { lines: [7, 7], md: "Orders last loaded 3 days ago: 72 h > 48 h, so **error** (exercise 2)." },
            ],
            outputNote: "A Python model of the comparison with made-up load times; `dbt source freshness` itself does not run here.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: _sources.yml and the commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "`models/staging/_sources.yml`",
          code: "version: 2\n\nsources:\n  - name: northwind\n    database: northwind\n    schema: public\n    description: Raw Northwind tables loaded nightly.\n    loaded_at_field: _loaded_at\n    freshness:\n      warn_after: {count: 24, period: hour}\n      error_after: {count: 48, period: hour}\n    tables:\n      - name: orders\n        columns:\n          - name: order_id\n            data_tests: [unique, not_null]\n      - name: order_details\n      - name: customers\n        identifier: customers   # physical name, if different from name\n      - name: products\n        freshness: null         # disable freshness for this table",
          annotations: [
            { line: 4, note: "Source name: the first argument of `source()`.", tone: "definition" },
            { line: 8, note: "The **load** timestamp column freshness reads." },
            { line: 16, note: "Tests on a raw column." },
            { line: 19, note: "`identifier`: logical name to physical table." },
            { line: 21, note: "No freshness check for products." },
          ],
        },
        { type: "margin", tone: "advanced", md: "dbt 1.8+ uses `data_tests:`; `tests:` still works and is what 1.7 uses." },
        {
          type: "code", lang: "text",
          code: "dbt source freshness\ndbt source freshness --select source:northwind.orders\ndbt test --select source:northwind\ndbt build --select source:northwind+     # everything that reads the source",
          annotations: [{ line: 4, note: "`+` after: the source and everything downstream.", tone: "result" }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a staging select, compiled; a freshness query",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "select\n    customer_id,\n    company_name,\n    contact_name,\n    city,\n    country\nfrom {{ source('northwind', 'customers') }}",
          annotations: [{ line: 7, note: "Compiles to the declared table.", tone: "definition" }],
        },
        {
          type: "example",
          example: {
            title: "Compiled (as printed), run on a sample",
            lang: "sql",
            setup: "CREATE TABLE public.customers (customer_id text PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO public.customers VALUES\n ('VINET', 'Vins et alcools Chevalier', 'Paul Henriot', 'Reims', 'France'),\n ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', 'Germany'),\n ('BONAP', 'Bon app''', 'Laurence Lebihan', 'Marseille', 'France'),\n ('ANATR', 'Ana Trujillo Emparedados y helados', 'Ana Trujillo', 'México D.F.', 'Mexico'),\n ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', 'UK'),\n ('BERGS', 'Berglunds snabbköp', 'Christina Berglund', 'Luleå', 'Sweden');",
            code: "SELECT customer_id, company_name, contact_name, city, country\nFROM public.customers\nORDER BY customer_id\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "contact_name", "city", "country"],
              rows: [
                ["ALFKI", "Alfreds Futterkiste", "Maria Anders", "Berlin", "Germany"],
                ["ANATR", "Ana Trujillo Emparedados y helados", "Ana Trujillo", "México D.F.", "Mexico"],
                ["AROUT", "Around the Horn", "Thomas Hardy", "London", "UK"],
                ["BERGS", "Berglunds snabbköp", "Christina Berglund", "Luleå", "Sweden"],
                ["BONAP", "Bon app'", "Laurence Lebihan", "Marseille", "France"],
              ],
            },
            walkthrough: [
              { lines: [2, 2], md: "`source('northwind', 'customers')` became the schema-qualified table." },
              { lines: [3, 4], md: "First 5 by key." },
            ],
            outputNote: "Six Northwind customers written for this sheet. With `database: northwind` in the YAML, dbt would render the full `\"northwind\".\"public\".\"customers\"`; the printed compiled SQL leaves out the database part.",
          },
        },
        { type: "prose", md: "A freshness check is essentially this query. Northwind has no load timestamp, so `order_date` stands in:" },
        {
          type: "example",
          example: {
            title: "What dbt source freshness asks (as printed)",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, order_date date);\nINSERT INTO orders VALUES (10248, '1996-07-04'), (10249, '1996-07-05'), (10250, '1996-07-08'), (11077, '1998-05-06');",
            code: "SELECT MAX(order_date)                       AS max_loaded_at,\n       COUNT(*)                              AS row_count\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["max_loaded_at", "row_count"], rows: [["1998-05-06", "4"]] },
            walkthrough: [{ lines: [1, 3], md: "The latest value of the load column; dbt then compares its age with the thresholds." }],
            outputNote: "Four orders written for this sheet. `order_date` is a business date, used here only because Northwind has no load column (see Common mistakes).",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: loader, raw tables, sources, staging",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where sources sit",
            desc: "An EL tool loads public.orders and public.customers. public.orders is declared as source northwind.orders, which feeds stg_orders. public.customers is declared as source northwind.customers, which feeds stg_customers.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "loader", label: "EL tool", shape: "service" },
              { id: "raw", label: "public.orders", shape: "db" },
              { id: "rawc", label: "public.customers", shape: "db" },
              { id: "src", label: "source", sub: "northwind.orders", tone: "definition" },
              { id: "srcc", label: "source", sub: "northwind.customers", tone: "definition" },
              { id: "stg", label: "stg_orders", tone: "result" },
              { id: "stgc", label: "stg_customers", tone: "result" },
            ],
            edges: [
              { from: "loader", to: "raw" },
              { from: "loader", to: "rawc" },
              { from: "raw", to: "src" },
              { from: "rawc", to: "srcc" },
              { from: "src", to: "stg" },
              { from: "srcc", to: "stgc" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: only staging calls source()",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- models/staging/stg_products.sql\nselect\n    product_id,\n    product_name,\n    category_id,\n    unit_price::numeric(10, 2) as unit_price,\n    discontinued::boolean        as is_discontinued\nfrom {{ source('northwind', 'products') }}",
          annotations: [
            { line: 6, note: "Casts happen **once**, here." },
            { line: 7, note: "Renames too: `is_discontinued`." },
            { line: 8, note: "The only `source()` call for products.", tone: "definition" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One entry point per raw table",
            desc: "The products source feeds only stg_products. Every downstream model, such as dim_products and fct_order_lines, calls ref('stg_products'), never source().",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "source", sub: "northwind.products", shape: "db" },
              { id: "stg", label: "stg_products", sub: "renames, casts", tone: "definition" },
              { id: "dim", label: "dim_products", tone: "result" },
              { id: "fct", label: "fct_order_lines", tone: "result" },
            ],
            edges: [
              { from: "src", to: "stg", label: "source()" },
              { from: "stg", to: "dim", label: "ref()" },
              { from: "stg", to: "fct", label: "ref()" },
            ],
            caption: "Downstream models depend on a **stable interface**: `stg_products`.",
          },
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
            "Calling `source()` from **marts**: route everything through staging.",
            "`ref()` on a raw table: `ref()` is for dbt-built nodes only.",
            "Freshness **without** `loaded_at_field`: dbt has nothing to compare.",
            "A business date (`order_date`) as `loaded_at_field`: it measures business activity, **not load time**.",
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
            "One `_sources.yml` per source system, next to its staging models.",
            "`unique` and `not_null` on source primary keys catch loader bugs early.",
            "Run `dbt source freshness` **before** `dbt build` in scheduled jobs.",
            "Index `loaded_at_field` on large tables so freshness stays cheap.",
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
        "What is the difference between source() and ref()?",
        "How does source freshness work?",
        "Why should only staging models select from sources?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why not `from public.orders` in a model?", md: "Missing from the DAG and docs, no freshness coverage, and a schema move means editing every model." },
            { title: "Orders last loaded 3 days ago: which command fails CI?", md: "`dbt source freshness`: 72 h exceeds `error_after` 48 h, so it errors." },
            { title: "Run only models that depend on the northwind source?", md: "`dbt run --select source:northwind+`" },
            { title: "`source()` vs `ref()`?", md: "`source()`: a YAML-declared table dbt did not build. `ref()`: a dbt node. Both add DAG edges." },
            { title: "How does source freshness work?", md: "`max(loaded_at_field)` per table; its age against `warn_after` and `error_after` gives pass, warn or error." },
            { title: "Why only staging selects from sources?", md: "One controlled entry point per raw table for renames, casts and light cleaning; downstream depends on a stable interface." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Sources declare raw tables in YAML under `sources:`.",
    "`{{ source('src', 'table') }}` compiles to the qualified name.",
    "`identifier` maps a logical name to a physical table.",
    "`dbt source freshness` uses `loaded_at_field`, `warn_after`, `error_after`.",
    "Tests can sit on source columns.",
    "Only staging models call `source()`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Mermaid flowchart source; redrawn natively as the loader-to-staging diagram in section 6 with the same nodes and edges." }],
});
