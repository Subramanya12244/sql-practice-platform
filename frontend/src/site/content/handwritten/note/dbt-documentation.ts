import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-documentation.md (/notes/dbt-documentation). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-documentation",
  sourceHash: "bdef26c55989",
  title: "dbt documentation: descriptions, docs blocks and the lineage site",
  summary: "dbt keeps documentation next to the SQL: description fields and meta in YAML, reusable docs blocks in Markdown, then dbt docs generate builds manifest.json and catalog.json for a browsable site with a lineage graph, and persist_docs can write the descriptions into the database.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Definition, generate/serve flow, persist_docs and CI publish match the source; YAML-quote compare correct (unquoted {{ }} parses as a flow mapping); obj_description example labelled as COMMENT ON stand-in for persist_docs; docs generate --select 1.7+ correct.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: docs live next to the code",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "The question docs answer", md: "What does `fct_orders.order_amount` **mean**, and **where does it come from**? dbt keeps the answer next to the code and generates a browsable site with a **lineage graph**." },
        {
          type: "glossary",
          items: [
            { term: "description:", md: "A field on **models, columns, sources, seeds, snapshots and macros** in YAML.", tone: "definition" },
            { term: "docs block", md: "`{% docs name %} ... {% enddocs %}` in a `.md` file, referenced with `{{ doc('name') }}`.", tone: "definition" },
            { term: "meta:", md: "Custom key-value data, such as an **owner** or a **PII flag**." },
            { term: "generated site", md: "`dbt docs generate` writes `manifest.json` and `catalog.json`; `dbt docs serve` hosts them." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One docs block, many descriptions",
            desc: "A docs block named order_amount is defined once in docs.md. Column descriptions in schema.yml reference it with doc('order_amount'). dbt docs generate renders the referenced text in the docs site.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "blk", label: "{% docs order_amount %}", sub: "in docs.md", tone: "definition", shape: "doc" },
              { id: "ref", label: "doc('order_amount')", sub: "in schema.yml" },
              { id: "site", label: "docs site", sub: "shows the block text", tone: "result" },
            ],
            edges: [
              { from: "blk", to: "ref", label: "referenced by" },
              { from: "ref", to: "site", label: "rendered by generate" },
            ],
            caption: "Write long or shared text once; every `description` that calls `doc()` shows it.",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: reviewed with the SQL",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Docs in a wiki", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Changed separately from the SQL.", "**Go stale.**"] }] },
          right: { title: "Docs in the same pull request", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["SQL and docs **reviewed together**.", "The **lineage graph** shows impact before you change a model."] }] },
          verdict: "Keep descriptions in the project, not beside it.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: generate, then serve",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "What dbt docs generate and serve do",
            desc: "1. dbt docs generate compiles the project into target/manifest.json (nodes, descriptions, lineage). 2. It queries the warehouse information schema and writes target/catalog.json (column types, row counts). 3. dbt docs serve runs a local web server for target/index.html, which reads both files. 4. Separately, persist_docs makes dbt write descriptions as database comments.",
            provenance: "conceptual",
            lanes: [
              { id: "dbt", label: "dbt" },
              { id: "wh", label: "warehouse" },
              { id: "tgt", label: "target/" },
              { id: "web", label: "browser" },
            ],
            nodes: [
              { id: "dbt", label: "dbt", lane: "dbt", shape: "service" },
              { id: "wh", label: "warehouse", sub: "information schema", lane: "wh", shape: "db" },
              { id: "tgt", label: "target/", sub: "manifest + catalog", lane: "tgt", shape: "doc" },
              { id: "web", label: "browser", sub: "index.html", lane: "web", shape: "actor" },
            ],
            edges: [
              { id: "m1", from: "dbt", to: "tgt", label: "1 write manifest.json", kind: "message" },
              { id: "m2", from: "dbt", to: "wh", label: "2 query info schema", kind: "message" },
              { id: "m3", from: "wh", to: "dbt", label: "types, row counts", kind: "return" },
              { id: "m4", from: "dbt", to: "tgt", label: "write catalog.json", kind: "message" },
              { id: "m5", from: "tgt", to: "web", label: "3 docs serve hosts it", kind: "message", tone: "result" },
              { id: "m6", from: "dbt", to: "wh", label: "4 persist_docs comments", kind: "async", style: "dashed" },
            ],
            caption: "`manifest.json` = project structure and descriptions; `catalog.json` = warehouse metadata. `index.html` reads **both**.",
          },
        },
        { type: "margin", tone: "advanced", md: "`persist_docs` is optional: it turns descriptions into **database comments**, so SQL clients see them too." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: YAML descriptions, docs blocks, persist_docs",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "`models/marts/schema.yml`",
          code: "version: 2\n\nmodels:\n  - name: fct_orders\n    description: \"{{ doc('fct_orders') }}\"\n    meta:\n      owner: analytics-team\n      contains_pii: false\n    columns:\n      - name: order_id\n        description: Primary key. One row per order.\n        data_tests: [unique, not_null]\n      - name: order_amount\n        description: \"{{ doc('order_amount') }}\"",
          annotations: [
            { line: 5, note: "Model description from a docs block. Note the **quotes**.", tone: "definition" },
            { line: 6, note: "`meta`: owner and PII flag." },
            { line: 11, note: "Short text inline: states the **grain**.", tone: "result" },
            { line: 14, note: "Column description from a docs block." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "`models/marts/docs.md`",
          code: "{% docs fct_orders %}\nOne row per Northwind order with its net amount.\n\nBuilt from `stg_orders` and `stg_order_details`. Excludes test customers.\n{% enddocs %}\n\n{% docs order_amount %}\nSum of `unit_price * quantity * (1 - discount)` across the order's lines, before freight.\n{% enddocs %}",
          annotations: [
            { line: 1, note: "Opens the block `fct_orders`.", tone: "definition" },
            { line: 5, note: "Closes it." },
            { line: 7, note: "A second block, `order_amount`." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "Write descriptions to the database (`dbt_project.yml`).",
          code: "models:\n  northwind_analytics:\n    +persist_docs:\n      relation: true\n      columns: true",
          annotations: [
            { line: 4, note: "Table and view comments." },
            { line: 5, note: "Column comments." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "dbt docs generate\ndbt docs serve --port 8080",
          annotations: [
            { line: 1, note: "Builds `manifest.json` and `catalog.json` in `target/`." },
            { line: 2, note: "Local web server on port 8080.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: read persisted comments back",
      kicker: "5",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "With `persist_docs` on PostgreSQL, dbt runs `comment on` statements. The catalog query below (from the printed note) reads them back." },
        {
          type: "example",
          example: {
            title: "obj_description after persist_docs",
            lang: "sql",
            setup: "CREATE TABLE fct_orders (order_id int PRIMARY KEY, order_amount numeric(12,2));\nCOMMENT ON TABLE fct_orders IS 'One row per Northwind order with its net amount.';\nCOMMENT ON COLUMN fct_orders.order_id IS 'Primary key. One row per order.';\nCREATE TABLE stg_orders (order_id int, customer_id text);\nCOMMENT ON TABLE stg_orders IS 'Staged orders, one row per order.';\nCREATE TABLE scratch_load (id int);",
            code: "SELECT c.relname AS table_name,\n       COALESCE(obj_description(c.oid, 'pg_class'), '(no description)') AS description\nFROM pg_class c\nJOIN pg_namespace n ON n.oid = c.relnamespace\nWHERE n.nspname = 'public' AND c.relkind = 'r'\nORDER BY c.relname\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["table_name", "description"],
              rows: [
                ["fct_orders", "One row per Northwind order with its net amount."],
                ["scratch_load", "(no description)"],
                ["stg_orders", "Staged orders, one row per order."],
              ],
            },
            walkthrough: [
              { lines: [1, 2], md: "`obj_description(oid, 'pg_class')` returns the table comment; `COALESCE` shows `(no description)` when there is none." },
              { lines: [3, 5], md: "Ordinary tables (`relkind = 'r'`) in schema `public`." },
              { lines: [6, 7], md: "Alphabetical, at most 5 rows." },
            ],
            outputNote: "The setup's `COMMENT ON` statements stand in for what `persist_docs` would run; dbt itself does not run here. The query is the printed note's.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: from YAML to the docs site",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Two inputs, two JSON files, one site",
            desc: "schema.yml and docs.md, and the warehouse information schema, both feed dbt docs generate. It writes manifest.json and catalog.json. Both files feed the docs site with lineage.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "in", label: "inputs", tone: "definition" },
              { id: "out", label: "target/", style: "dashed" },
            ],
            nodes: [
              { id: "yml", label: "schema.yml, docs.md", group: "in", shape: "doc" },
              { id: "db", label: "warehouse", sub: "information schema", group: "in", shape: "db" },
              { id: "gen", label: "dbt docs generate", shape: "service" },
              { id: "man", label: "manifest.json", group: "out", shape: "doc" },
              { id: "cat", label: "catalog.json", group: "out", shape: "doc" },
              { id: "site", label: "docs site", sub: "with lineage", tone: "result" },
            ],
            edges: [
              { from: "yml", to: "gen" },
              { from: "db", to: "gen" },
              { from: "gen", to: "man" },
              { from: "gen", to: "cat" },
              { from: "man", to: "site" },
              { from: "cat", to: "site" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: publish docs from CI",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Docs as a CI artifact",
            desc: "In CI, dbt build runs first, then dbt docs generate. The three files index.html, manifest.json and catalog.json are published to static hosting such as S3 or GitHub Pages.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "build", label: "dbt build" },
              { id: "gen", label: "dbt docs generate" },
              { id: "files", label: "3 static files", sub: "index, manifest, catalog", shape: "doc" },
              { id: "host", label: "static hosting", sub: "S3 or GitHub Pages", tone: "result" },
            ],
            edges: [
              { from: "build", to: "gen", label: "then" },
              { from: "gen", to: "files" },
              { from: "files", to: "host", label: "publish" },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "No blank YAML", md: "`dbt-codegen`'s `generate_model_yaml` scaffolds the column list, so nobody starts from an empty file." },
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
          left: { title: "Breaks the YAML", tone: "warning", blocks: [{ type: "code", lang: "text", code: "description: {{ doc('order_amount') }}" }] },
          right: { title: "Quoted", tone: "result", blocks: [{ type: "code", lang: "text", code: "description: \"{{ doc('order_amount') }}\"" }] },
          verdict: "A value starting with `{` is a YAML mapping: always quote `\"{{ doc('x') }}\"`.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Documenting only models and **not columns**.",
            "Running `docs serve` **in production** instead of hosting static files.",
            "Descriptions that **repeat the column name** instead of explaining meaning and grain.",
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
            "Always state the **grain**: \"one row per order line\".",
            "Track **owners and PII** in `meta`.",
            "Enforce documentation in CI with `dbt-checkpoint` or `dbt_project_evaluator`.",
            "`catalog.json` can be slow on huge warehouses: limit it with `dbt docs generate --select` (dbt 1.7+).",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      layout: "wide",
      covers: ["Exercises", "Interview questions", "How do you document a dbt project?", "What is a docs block?", "What does the lineage graph show?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which two JSON files does the docs site need?", md: "`manifest.json` (project structure and descriptions) and `catalog.json` (warehouse metadata)." },
            { title: "One long `customer_id` description, five models: how not to copy it?", md: "One `{% docs customer_id %}` block, and `description: \"{{ doc('customer_id') }}\"` in each model." },
            { title: "How do you document a dbt project?", md: "`description` fields and docs blocks, `meta` for metadata, `dbt docs generate` for a site with lineage, optionally `persist_docs` to the warehouse." },
            { title: "What is a docs block?", md: "A reusable Markdown block defined with `{% docs name %}` and referenced with `{{ doc('name') }}` in any description." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What the lineage graph shows",
            desc: "The DAG runs from sources and seeds through staging and mart models to exposures. Edges come from source() and ref() calls. It is used for impact analysis before a change.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "sources", shape: "db" },
              { id: "seed", label: "seeds", shape: "doc" },
              { id: "stg", label: "staging models" },
              { id: "mart", label: "mart models", tone: "definition" },
              { id: "exp", label: "exposures", sub: "dashboards", tone: "result" },
            ],
            edges: [
              { from: "src", to: "stg", label: "source()" },
              { from: "seed", to: "stg", label: "ref()" },
              { from: "stg", to: "mart", label: "ref()" },
              { from: "mart", to: "exp", label: "depends_on" },
            ],
            caption: "Built from `ref` and `source` calls: change `stg`, and everything **downstream** is the impact.",
          },
        },
      ],
    },
  ],
  takeaways: [
    "`description:` in YAML; docs blocks for long or shared text.",
    "`meta:` for owner and PII flags.",
    "`dbt docs generate` makes manifest + catalog; `dbt docs serve` hosts locally.",
    "`persist_docs` writes comments to the database.",
    "Always describe grain and primary key.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
