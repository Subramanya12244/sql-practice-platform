import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-fundamentals.md (/notes/dbt-fundamentals). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-fundamentals",
  sourceHash: "2ebd32c12c69",
  title: "dbt fundamentals: SELECT models, ref() and the DAG",
  summary: "dbt is the T in ELT: you write SELECT models with Jinja, ref() and source() build a DAG, and dbt compiles each model, wraps it in DDL and runs it inside the warehouse in dependency order, with connections kept in profiles.yml.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. DAG/compile/wrap flow, profiles targets, run/test/build grid match the source; compiled mart example on a labelled 9-row sample (totals re-added by hand: ERNSH 448.90, HANAR 124.00, VINET 38.39); +fct_orders selection diagram conceptual and correct.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the T in ELT, inside the warehouse",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "dbt in one line", md: "You write **`SELECT` statements**; dbt turns them into **tables and views** in the right order, **tests** them and **documents** them. Raw data is already loaded." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Where dbt sits in an ELT stack",
            desc: "An EL tool extracts and loads raw tables into the warehouse. Inside the warehouse, dbt compiles models and runs them as SQL to build clean tables and views. BI tools read those. dbt never moves data between systems.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "wh", label: "warehouse (all dbt work)", tone: "definition" }],
            nodes: [
              { id: "el", label: "EL tool", sub: "extract + load", shape: "service" },
              { id: "raw", label: "raw tables", group: "wh", shape: "db" },
              { id: "dbt", label: "dbt models", sub: "SELECT + Jinja", group: "wh", tone: "definition" },
              { id: "clean", label: "clean tables, views", group: "wh", shape: "db", tone: "result" },
              { id: "bi", label: "BI tools", shape: "actor" },
            ],
            edges: [
              { from: "el", to: "raw", label: "load raw" },
              { from: "raw", to: "dbt", label: "source()" },
              { from: "dbt", to: "clean", label: "run as SQL" },
              { from: "clean", to: "bi", label: "read" },
            ],
            caption: "dbt **never moves data between systems**: the E and L belong to another tool.",
          },
        },
        {
          type: "comparison",
          title: "Two products, one engine",
          columns: [{ title: "dbt Core" }, { title: "dbt Cloud" }],
          rows: [
            { label: "What", cells: ["open-source **command-line** tool", "**hosted** service"] },
            { label: "Adds", cells: ["the engine itself", "IDE, job scheduler, CI, hosted docs"] },
          ],
          note: "Both compile Jinja-templated SQL **models** and run them on PostgreSQL, Snowflake, BigQuery, Databricks and others.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: software practice for SQL",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before dbt", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Stored procedures, cron scripts, ad-hoc views.", "No version control, no tests, **no dependency graph**."] }] },
          right: { title: "With dbt", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Git and code review.", "Automated tests, environments, generated docs."] }] },
          verdict: "The \"analytics engineer\" job title grew out of this shift.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: parse, build the DAG, compile, wrap, run",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From model files to warehouse objects",
            desc: "1. Models are SELECT statements in models/*.sql. 2. They call ref() and source(). 3. dbt parses every file and builds a DAG from those calls. 4. dbt run compiles each model to SQL and wraps it in CREATE VIEW AS or CREATE TABLE AS, in DAG order. 5. dbt test runs assertions; dbt build runs models, tests, seeds and snapshots together in DAG order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "files", label: "models/*.sql", sub: "SELECT only", shape: "doc" },
              { id: "parse", label: "parse ref/source", sub: "build the DAG", tone: "definition" },
              { id: "compile", label: "compile Jinja", sub: "to plain SQL" },
              { id: "wrap", label: "wrap in DDL", sub: "CREATE VIEW/TABLE AS" },
              { id: "run", label: "run in DAG order", tone: "result" },
            ],
            edges: [
              { from: "files", to: "parse" },
              { from: "parse", to: "compile" },
              { from: "compile", to: "wrap" },
              { from: "wrap", to: "run" },
            ],
            caption: "`dbt run` does compile, wrap and run. `dbt build` also runs **seeds, snapshots and tests** in the same DAG order.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same code, different targets",
            desc: "The project code is the same. profiles.yml, outside the project, holds the connection. Choosing the dev target writes to schema dbt_dev; a prod target writes to the production schema.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "proj", label: "project code", sub: "in Git", shape: "doc" },
              { id: "prof", label: "profiles.yml", sub: "outside the project", tone: "definition" },
              { id: "dev", label: "target dev", sub: "schema dbt_dev", shape: "db" },
              { id: "prod", label: "target prod", sub: "production schema", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "proj", to: "prof", label: "profile: northwind" },
              { from: "prof", to: "dev", label: "target: dev" },
              { from: "prof", to: "prod", label: "--target prod" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: project layout, dbt_project.yml, profiles.yml, commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "A minimal project.",
          code: "my_project/\n  dbt_project.yml\n  models/\n    staging/\n      _sources.yml\n      stg_orders.sql\n    marts/\n      fct_orders.sql\n      schema.yml\n  seeds/\n  snapshots/\n  macros/\n  tests/",
          annotations: [
            { line: 2, note: "Project config.", tone: "definition" },
            { line: 4, note: "Thin staging models plus source declarations." },
            { line: 7, note: "Business-facing models and their tests/docs." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "`dbt_project.yml`",
          code: "name: northwind_analytics\nversion: \"1.0.0\"\nconfig-version: 2\nprofile: northwind\n\nmodel-paths: [\"models\"]\nseed-paths: [\"seeds\"]\nsnapshot-paths: [\"snapshots\"]\nmacro-paths: [\"macros\"]\ntest-paths: [\"tests\"]\n\nmodels:\n  northwind_analytics:\n    staging:\n      +materialized: view\n    marts:\n      +materialized: table",
          annotations: [
            { line: 4, note: "Which `profiles.yml` entry to connect with.", tone: "definition" },
            { line: 15, note: "Staging folder: **views**." },
            { line: 17, note: "Marts folder: **tables**.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "`~/.dbt/profiles.yml` (PostgreSQL adapter).",
          code: "northwind:\n  target: dev\n  outputs:\n    dev:\n      type: postgres\n      host: localhost\n      port: 5432\n      user: analyst\n      password: \"{{ env_var('DBT_PASSWORD') }}\"\n      dbname: northwind\n      schema: dbt_dev\n      threads: 4",
          annotations: [
            { line: 2, note: "Default target." },
            { line: 9, note: "Secret from an **environment variable**, never in Git.", tone: "warning" },
            { line: 12, note: "Up to 4 independent models at once." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "Core commands.",
          code: "pip install dbt-postgres          # installs dbt-core plus the adapter\ndbt init northwind_analytics      # scaffold a project\ndbt debug                         # check profile and connection\ndbt deps                          # install packages from packages.yml\ndbt run                           # build models\ndbt test                          # run tests\ndbt build                         # seeds + models + snapshots + tests in DAG order\ndbt compile --select fct_orders   # write compiled SQL to target/compiled",
        },
        {
          type: "comparison",
          title: "run vs test vs build",
          columns: [{ title: "Runs" }, { title: "On a failed upstream test" }],
          rows: [
            { label: "`dbt run`", cells: ["models only", "not applicable"] },
            { label: "`dbt test`", cells: ["tests only", "not applicable"] },
            { label: "`dbt build`", cells: ["seeds, models, snapshots, tests in DAG order", "**skips** downstream nodes"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a staging model, a mart, the compiled SQL",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "models/staging/stg_orders.sql",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "select\n    order_id,\n    customer_id,\n    employee_id,\n    order_date,\n    shipped_date,\n    freight\nfrom {{ source('northwind', 'orders') }}", annotations: [{ line: 8, note: "Raw table via `source()`." }] }],
          },
          right: {
            title: "A mart that depends on it",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "select\n    customer_id,\n    count(*)     as order_count,\n    sum(freight) as total_freight\nfrom {{ ref('stg_orders') }}\ngroup by customer_id", annotations: [{ line: 5, note: "`ref()` adds the DAG edge stg_orders to this mart." }] }],
          },
          verdict: "No `CREATE`, no `INSERT`, no trailing `;`: dbt writes the DDL.",
        },
        {
          type: "example",
          example: {
            title: "The compiled mart, run against the raw table",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, shipped_date date, freight numeric(8,2));\nINSERT INTO orders VALUES\n (10248, 'VINET', 5, '1996-07-04', '1996-07-16', 32.38),\n (10249, 'TOMSP', 6, '1996-07-05', '1996-07-10', 11.61),\n (10250, 'HANAR', 4, '1996-07-08', '1996-07-12', 65.83),\n (10253, 'HANAR', 3, '1996-07-10', '1996-07-16', 58.17),\n (10258, 'ERNSH', 1, '1996-07-17', '1996-07-23', 140.51),\n (10263, 'ERNSH', 9, '1996-07-23', '1996-07-31', 146.06),\n (10267, 'FRANK', 4, '1996-07-29', '1996-08-06', 208.58),\n (10274, 'VINET', 6, '1996-08-06', '1996-08-16', 6.01),\n (10351, 'ERNSH', 1, '1996-11-11', '1996-11-20', 162.33);",
            code: "SELECT customer_id,\n       COUNT(*)     AS order_count,\n       SUM(freight) AS total_freight\nFROM (\n  SELECT order_id, customer_id, employee_id, order_date, shipped_date, freight\n  FROM orders\n) AS stg_orders\nGROUP BY customer_id\nORDER BY order_count DESC, customer_id\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "order_count", "total_freight"],
              rows: [["ERNSH", "3", "448.90"], ["HANAR", "2", "124.00"], ["VINET", "2", "38.39"], ["FRANK", "1", "208.58"], ["TOMSP", "1", "11.61"]],
            },
            walkthrough: [
              { lines: [1, 3], md: "The mart's columns, in plain PostgreSQL." },
              { lines: [4, 7], md: "Where `{{ ref('stg_orders') }}` was: here the staging SELECT stands in for the relation dbt would put there." },
              { lines: [8, 10], md: "One row per customer; most orders first." },
            ],
            outputNote: "The query is the printed note's. The 9 `orders` rows are a small Northwind-style sample written for this sheet, so the totals are not the full Northwind values.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: raw tables to staging views to marts",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Raw, staging, marts, BI",
            desc: "The raw orders table feeds the stg_orders view, which feeds the fct_orders table. The raw customers table feeds the stg_customers view, which feeds the dim_customers table. Both fct_orders and dim_customers feed a BI dashboard.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "raw orders table", shape: "db" },
              { id: "raw2", label: "raw customers table", shape: "db" },
              { id: "stg", label: "stg_orders view" },
              { id: "stgc", label: "stg_customers view" },
              { id: "fct", label: "fct_orders table", tone: "definition" },
              { id: "dim", label: "dim_customers table", tone: "definition" },
              { id: "bi", label: "BI dashboard", tone: "result" },
            ],
            edges: [
              { from: "raw", to: "stg" },
              { from: "raw2", to: "stgc" },
              { from: "stg", to: "fct" },
              { from: "stgc", to: "dim" },
              { from: "fct", to: "bi" },
              { from: "dim", to: "bi" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn. Raw tables come from an EL tool; dbt reads them as **sources**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: layer the project, build with +",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "dbt build --select +fct_orders",
            desc: "Staging models stg_orders and stg_order_details feed the intermediate model int_order_lines, which feeds the mart fct_orders. The + before fct_orders selects fct_orders and everything upstream of it, and build runs their tests too. dim_customers is not upstream, so it is not selected.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "so", label: "stg_orders", sub: "staging: rename, cast" },
              { id: "sd", label: "stg_order_details", sub: "staging" },
              { id: "int", label: "int_order_lines", sub: "intermediate: joins" },
              { id: "fct", label: "fct_orders", sub: "mart", tone: "result" },
              { id: "dim", label: "dim_customers", sub: "not selected", tone: "warning" },
            ],
            edges: [
              { from: "so", to: "int" },
              { from: "sd", to: "int" },
              { from: "int", to: "fct" },
            ],
            caption: "`+` on the left = **upstream** too. Selected: `stg_orders`, `stg_order_details`, `int_order_lines`, `fct_orders`, with tests.",
          },
        },
        {
          type: "steps",
          items: [
            { title: "staging/", md: "One model per source table, renaming and casting only (`stg_orders`, `stg_customers`, `stg_order_details`)." },
            { title: "intermediate/", md: "Reusable joins (`int_order_lines`)." },
            { title: "marts/", md: "Business-facing facts and dimensions (`fct_orders`, `dim_customers`).", tone: "result" },
          ],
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
          type: "compare",
          left: { title: "Hard-coded relation", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "from analytics.stg_orders" }, { type: "prose", md: "The DAG **loses the edge**; dev and prod point at the same table." }] },
          right: { title: "ref()", tone: "result", blocks: [{ type: "code", lang: "sql", code: "from {{ ref('stg_orders') }}" }, { type: "prose", md: "Edge recorded; resolves per environment." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Writing `CREATE TABLE` or `INSERT` in a model: models are `SELECT` only.",
            "Ending a model with `;`: dbt wraps the query, and the trailing `;` can break the wrapped statement.",
            "Business logic in staging models: keep staging **thin**.",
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
            "**Views** for staging, **tables** for marts by default.",
            "`--select` to build only what changed during development.",
            "Set `threads` so independent models run **in parallel**.",
            "One source table maps to **one** staging model.",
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
        "What is dbt and where does it fit in a data stack?",
        "What does ref() do?",
        "What is the difference between dbt run, dbt test and dbt build?",
        "dbt Core vs dbt Cloud?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which file says how to connect, and why is it outside the project?", md: "`profiles.yml`, usually in `~/.dbt/`. It holds **credentials** and differs per developer and environment, so it stays out of Git." },
            { title: "What does dbt do with a model that is only a `SELECT`?", md: "Compiles the Jinja, wraps the SELECT in DDL for its materialization (`create view ... as select ...`) and runs it." },
            { title: "How does dbt know `fct_orders` runs after `stg_orders`?", md: "`fct_orders` calls `{{ ref('stg_orders') }}`; dbt adds that edge to the DAG while parsing." },
            { title: "What is dbt and where does it fit?", md: "The transformation tool of ELT: another tool loads raw data; dbt runs version-controlled `SELECT` models **inside the warehouse**. It does not extract or load." },
            { title: "What does `ref()` do?", md: "Resolves to the other model's relation (database.schema.name for the current environment) **and** records a DAG dependency." },
            { title: "run vs test vs build? Core vs Cloud?", md: "See the grids above: `build` = seeds + models + snapshots + tests, skipping downstream of a failed test. Cloud = hosted IDE, scheduler, CI and docs on the same engine." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "dbt = the T in ELT; SQL runs inside the warehouse.",
    "Models are `SELECT` statements; dbt writes the DDL.",
    "`ref()` and `source()` build the DAG.",
    "`dbt_project.yml` configures the project; `profiles.yml` holds connections.",
    "`dbt build` = seeds + models + snapshots + tests in order.",
    "Layer as staging, intermediate, marts.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 7, reason: "Mermaid flowchart source; redrawn natively as the raw-staging-marts diagram in section 6 with the same nodes and edges." }],
});
