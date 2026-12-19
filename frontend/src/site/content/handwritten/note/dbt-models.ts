import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-models.md (/notes/dbt-models). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-models",
  sourceHash: "13bbf6d2afac",
  title: "dbt models and materializations: one SELECT, one relation",
  summary: "A dbt model is one SELECT in one file; the file name becomes the relation name and the materialization (view, table, incremental, ephemeral, materialized_view) decides what dbt builds, with config precedence, selectors, safe table swaps and CTE inlining for ephemeral models.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTD3 [minor visual] 390 px overflow: compare side titles are now 'Staging view' and 'Mart table'; the file paths moved to each code block's caption in backticks (reviewer's fix). Please re-check the static/PDF JSON and the lead's DOM re-scan.", "Content: passed. Materialization grid, config precedence, swap-in-a-transaction diagram, selector diagram correct; compiled fct_orders on Northwind's first 3 orders; 'FISSA and PARIS appear with 0 orders' re-run by HTD3 on the full public/data/northwind.sql: true.", "[minor visual] DOM scan: 2px horizontal page overflow at 390 px, light and dark. Content cause (most likely; not screenshot-confirmed): section examples / compare left title \"models/staging/stg_order_details.sql\" is a 36-char unbreakable token in .vn-side-title (handwriting font 1.25rem, no overflow-wrap; dbt-fundamentals' 29-char title fits). Fix: examples / compare left | title: \"models/staging/stg_order_details.sql\" | title: \"Staging view\", and add caption \"`models/staging/stg_order_details.sql`\" to its code block (inline code wraps anywhere); examples / compare right | title: \"models/marts/fct_orders.sql\" | title: \"Mart table\", caption \"`models/marts/fct_orders.sql`\". Engine note: .vn-side-title could also get overflow-wrap: anywhere.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: only that overflow; desktop clean.", "HX2 re-check: compare side titles now 'Staging view' / 'Mart table'; paths in code captions (`models/staging/stg_order_details.sql`, `models/marts/fct_orders.sql`). qa/tn/de-note-03-fix-visual-mobile.json and -desktop.json: bad [], overflow 0 light+dark for both notes (mobile 2px overflow gone); de-note-03-fix-static.json: broken/longLines/crowded []; de-note-03-fix-pdf.json: missing/codeMissing/outOfPage/overlaps/blank []. Vitest note:dbt-models green. No screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the materialization decides what gets built",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Model", md: "A `SELECT` statement in `models/`, **one per file**. The **file name** becomes the relation name; the **materialization** decides whether it is a view, a table or something else." },
        {
          type: "comparison",
          title: "Materializations",
          columns: [{ title: "What dbt builds" }, { title: "Rebuild cost" }],
          rows: [
            { label: "`view` (default)", cells: ["`CREATE VIEW`", "none; computed at query time"] },
            { label: "`table`", cells: ["`CREATE TABLE AS`", "full rebuild each run"] },
            { label: "`incremental`", cells: ["table, then insert/merge new rows", "only new or changed rows"] },
            { label: "`ephemeral`", cells: ["nothing; inlined as a CTE downstream", "none"] },
            { label: "`materialized_view`", cells: ["`CREATE MATERIALIZED VIEW` (adapter support, dbt 1.6+)", "database refresh"] },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: cost versus freshness",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "View", tone: "definition", blocks: [{ type: "bullets", style: "dot", items: ["**Always fresh**.", "Recomputes on **every query**."] }] },
          right: { title: "Table", tone: "result", blocks: [{ type: "bullets", style: "dot", items: ["**Fast to read**.", "**Stale** until the next run."] }] },
          verdict: "Choosing the materialization is a cost and freshness trade-off, and a favourite interview question.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: config, render, wrap, swap",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which config wins",
            desc: "Config can be set in dbt_project.yml, in a schema.yml config block, or in the model's config() call. The most specific wins: config() overrides schema.yml, which overrides dbt_project.yml.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "proj", label: "dbt_project.yml", sub: "folder level" },
              { id: "yml", label: "schema.yml config:", sub: "per model" },
              { id: "cfg", label: "config() in the file", sub: "most specific", tone: "result" },
            ],
            edges: [
              { from: "proj", to: "yml", label: "overridden by" },
              { from: "yml", to: "cfg", label: "overridden by" },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "1. Read the model and its config.", md: "The most specific source wins." },
            { title: "2. Render Jinja.", md: "`ref()` becomes a relation such as `\"northwind\".\"dbt_dev\".\"stg_orders\"`." },
            { title: "3. The materialization macro wraps the SELECT.", md: "For `table`: build a temp relation, then swap it in.", tone: "definition" },
            { title: "4. Ephemeral models are never built.", md: "Their SQL is injected as a CTE named `__dbt__cte__<model>`." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rebuilding a table without downtime",
            desc: "dbt builds the new table under a temporary name. Inside a transaction it renames the old table away and the new one into place, then drops the old one. Readers never see a half-built table.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "tx", label: "one transaction", tone: "definition", style: "dashed" }],
            nodes: [
              { id: "tmp", label: "build new table", sub: "temporary name" },
              { id: "old", label: "rename old away", group: "tx" },
              { id: "new", label: "rename new into place", group: "tx", tone: "result" },
              { id: "drop", label: "drop the old one" },
            ],
            edges: [
              { from: "tmp", to: "old" },
              { from: "old", to: "new" },
              { from: "new", to: "drop" },
            ],
            caption: "Readers see either the old table or the new one, **never a half-built one**.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: in-file config, folder config, selectors",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "In-file config.",
          code: "{{ config(\n    materialized = 'table',\n    schema       = 'marts',\n    alias        = 'fct_orders',\n    tags         = ['daily'],\n    post_hook    = \"analyze {{ this }}\"\n) }}\n\nselect ...\nfrom {{ ref('stg_orders') }}",
          annotations: [
            { line: 3, note: "Custom schema: appended to the target schema by default.", tone: "warning" },
            { line: 4, note: "`alias`: relation name other than the file name." },
            { line: 5, note: "Select with `tag:daily`." },
            { line: 6, note: "SQL run after the build." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "Folder-level config in `dbt_project.yml`.",
          code: "models:\n  northwind_analytics:\n    staging:\n      +materialized: view\n    intermediate:\n      +materialized: ephemeral\n    marts:\n      +materialized: table\n      +schema: marts",
          annotations: [{ line: 9, note: "Default result: `<target_schema>_marts`, e.g. `dbt_dev_marts`. Override `generate_schema_name` to change it.", tone: "warning" }],
        },
        {
          type: "code", lang: "text",
          caption: "Select and run models.",
          code: "dbt run --select stg_orders          # one model\ndbt run --select +fct_orders         # model and all parents\ndbt run --select stg_orders+         # model and all children\ndbt run --select staging             # a folder\ndbt run --select tag:daily           # by tag\ndbt run --full-refresh --select fct_orders",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "+ on the left = parents, on the right = children",
            desc: "stg_orders feeds fct_orders, which feeds dim_customers. +fct_orders selects stg_orders and fct_orders. fct_orders+ selects fct_orders and dim_customers.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "stg_orders", sub: "parent: in +fct_orders" },
              { id: "m", label: "fct_orders", sub: "in both", tone: "definition" },
              { id: "c", label: "dim_customers", sub: "child: in fct_orders+", tone: "result" },
            ],
            edges: [
              { from: "p", to: "m", label: "ref" },
              { from: "m", to: "c", label: "ref" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a staging view and a mart table",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Staging view",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "select\n    order_id,\n    product_id,\n    unit_price,\n    quantity,\n    discount,\n    unit_price * quantity * (1 - discount) as line_amount\nfrom {{ source('northwind', 'order_details') }}", caption: "`models/staging/stg_order_details.sql`", annotations: [{ line: 7, note: "Derived line amount." }] }],
          },
          right: {
            title: "Mart table",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "{{ config(materialized='table') }}\n\nwith lines as (\n    select order_id, sum(line_amount) as order_amount\n    from {{ ref('stg_order_details') }}\n    group by order_id\n)\n\nselect\n    o.order_id,\n    o.customer_id,\n    o.order_date,\n    lines.order_amount\nfrom {{ ref('stg_orders') }} as o\njoin lines using (order_id)", caption: "`models/marts/fct_orders.sql`", annotations: [{ line: 1, note: "This model is a table." }, { line: 4, note: "One amount per order." }] }],
          },
        },
        {
          type: "example",
          example: {
            title: "Compiled (as printed), run on three orders",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);\nINSERT INTO orders VALUES (10248, 'VINET', '1996-07-04'), (10249, 'TOMSP', '1996-07-05'), (10250, 'HANAR', '1996-07-08');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n (10248, 11, 14.00, 12, 0), (10248, 42, 9.80, 10, 0), (10248, 72, 34.80, 5, 0),\n (10249, 14, 18.60, 9, 0), (10249, 51, 42.40, 40, 0),\n (10250, 41, 7.70, 10, 0), (10250, 51, 42.40, 35, 0.15), (10250, 65, 16.80, 15, 0.15);",
            code: "WITH stg_order_details AS (\n  SELECT order_id, product_id,\n         unit_price * quantity * (1 - discount) AS line_amount\n  FROM order_details\n), lines AS (\n  SELECT order_id, SUM(line_amount) AS order_amount\n  FROM stg_order_details\n  GROUP BY order_id\n)\nSELECT o.order_id, o.customer_id, o.order_date,\n       ROUND(lines.order_amount::numeric, 2) AS order_amount\nFROM orders AS o\nJOIN lines USING (order_id)\nORDER BY o.order_date\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "customer_id", "order_date", "order_amount"],
              rows: [["10248", "VINET", "1996-07-04", "440.00"], ["10249", "TOMSP", "1996-07-05", "1863.40"], ["10250", "HANAR", "1996-07-08", "1552.60"]],
            },
            walkthrough: [
              { lines: [1, 4], md: "The staging model, inlined as a CTE." },
              { lines: [5, 9], md: "`lines`: one summed amount per order." },
              { lines: [10, 15], md: "Join to orders, round, oldest first." },
            ],
            outputNote: "The query is the printed note's. The setup holds Northwind's first three orders and their order lines only.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: what exists in the database",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Ephemeral is inlined; views and tables exist",
            desc: "stg_orders view and stg_order_details view feed int_order_lines, which is ephemeral, which feeds the fct_orders table. stg_customers view feeds dim_customers table, and fct_orders also feeds dim_customers. Only the staging views and the mart tables exist in the database; int_order_lines is inlined.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "db", label: "built in the database", tone: "definition" },
              { id: "eph", label: "inlined as a CTE", tone: "warning", style: "dashed" },
            ],
            nodes: [
              { id: "so", label: "stg_orders view", group: "db" },
              { id: "sd", label: "stg_order_details view", group: "db" },
              { id: "sc", label: "stg_customers view", group: "db" },
              { id: "ol", label: "int_order_lines", sub: "ephemeral", group: "eph" },
              { id: "fct", label: "fct_orders table", group: "db", tone: "result" },
              { id: "dim", label: "dim_customers table", group: "db", tone: "result" },
            ],
            edges: [
              { from: "so", to: "ol" },
              { from: "sd", to: "ol" },
              { from: "ol", to: "fct" },
              { from: "sc", to: "dim" },
              { from: "fct", to: "dim" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges; the frames mark what is built.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: dim_customers keeps customers with no orders",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "select\n    c.customer_id,\n    c.company_name,\n    c.country,\n    count(f.order_id)                 as lifetime_orders,\n    coalesce(sum(f.order_amount), 0)  as lifetime_value,\n    min(f.order_date)                 as first_order_date\nfrom {{ ref('stg_customers') }} as c\nleft join {{ ref('fct_orders') }} as f using (customer_id)\ngroup by 1, 2, 3",
          annotations: [
            { line: 5, note: "`count(f.order_id)` counts 0 for no match.", tone: "definition" },
            { line: 6, note: "`coalesce` turns a NULL sum into 0." },
            { line: 9, note: "**LEFT JOIN** keeps every customer.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The printed check query on four customers",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n ('ALFKI', 'Alfreds Futterkiste', 'Germany'),\n ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n ('PARIS', 'Paris spécialités', 'France'),\n ('VINET', 'Vins et alcools Chevalier', 'France');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);\nINSERT INTO orders VALUES (10248, 'VINET', '1996-07-04'), (10643, 'ALFKI', '1997-08-25'), (10692, 'ALFKI', '1997-10-03');",
            code: "SELECT c.customer_id, c.company_name, c.country,\n       COUNT(o.order_id) AS lifetime_orders,\n       MIN(o.order_date) AS first_order_date\nFROM customers c\nLEFT JOIN orders o USING (customer_id)\nGROUP BY 1, 2, 3\nORDER BY lifetime_orders, c.customer_id\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "country", "lifetime_orders", "first_order_date"],
              rows: [
                ["FISSA", "FISSA Fabrica Inter. Salchichas", "Spain", "0", null],
                ["PARIS", "Paris spécialités", "France", "0", null],
                ["VINET", "Vins et alcools Chevalier", "France", "1", "1996-07-04"],
                ["ALFKI", "Alfreds Futterkiste", "Germany", "2", "1997-08-25"],
              ],
            },
            walkthrough: [
              { lines: [2, 3], md: "No matching order: `COUNT` gives 0, `MIN` gives NULL." },
              { lines: [5, 5], md: "The LEFT JOIN keeps FISSA and PARIS." },
              { lines: [7, 8], md: "Fewest orders first." },
            ],
            outputNote: "A 4-customer sample written for this sheet. On the site's full Northwind practice database the same query also lists FISSA and PARIS with 0 orders, as the printed note says.",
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
            "Making everything a table \"for speed\": build time and storage grow, and data is only as fresh as the last run.",
            "Overusing ephemeral: it **cannot be queried**, debugging is hard, deep chains make huge compiled SQL.",
            "Two models with the **same file name** in different folders: names must be unique in a project.",
            "Forgetting that `+schema` is **appended** to the target schema, not used as-is.",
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
          type: "comparison",
          title: "Default materialization per layer",
          columns: [{ title: "Materialization" }],
          rows: [
            { label: "Staging", cells: ["view"] },
            { label: "Marts", cells: ["table"] },
            { label: "Large append-only facts", cells: ["incremental"] },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Do joins and heavy aggregations **once, in a table**, not in a view read by many dashboards.",
            "`post_hook` for indexes or `analyze` on PostgreSQL, or the adapter's `indexes` config.",
            "Prefix by layer: `stg_`, `int_`, `fct_`, `dim_`.",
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
        "What materializations does dbt support?",
        "When would you choose ephemeral?",
        "How does dbt avoid downtime when rebuilding a table model?",
        "Where can model config be set, and which wins?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Staging model read by ten marts every hour: view or table?", md: "Usually a **view**: a thin rename layer that marts read only when they rebuild. A table only if it is expensive and read often." },
            { title: "What happens to an ephemeral model on `dbt run`?", md: "Nothing is created; its SQL is inlined as a CTE into every model that refs it." },
            { title: "Build `fct_orders` and everything downstream.", md: "`dbt run --select fct_orders+`" },
            { title: "What materializations does dbt support?", md: "View, table, incremental, ephemeral, and materialized view on supporting adapters; custom ones as macros." },
            { title: "When would you choose ephemeral?", md: "Small reusable logic feeding a few models that nobody queries directly." },
            { title: "No downtime on a table rebuild?", md: "Build under a temporary name, rename old away and new into place in a transaction, drop the old one." },
            { title: "Where is config set, and which wins?", md: "`dbt_project.yml`, a `schema.yml` `config:` block, or `config()`: the in-file `config()` wins." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Model = one SELECT in one file; file name = relation name.",
    "Materializations: view, table, incremental, ephemeral, materialized_view.",
    "Config precedence: `config()` > `schema.yml` > `dbt_project.yml`.",
    "`+model`, `model+` select parents and children.",
    "Staging views, mart tables, large facts incremental.",
    "No DDL and no trailing semicolons in models.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 6, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
