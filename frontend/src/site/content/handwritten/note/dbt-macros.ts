import { defineHandwrittenNote } from "../../../lib/dual/types";

const DETAILS_SETUP = "CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n (10248, 11, 14.00, 12, 0),\n (10248, 42, 9.80, 10, 0),\n (10249, 51, 42.40, 40, 0),\n (10250, 51, 42.40, 35, 0.15),\n (10250, 65, 16.80, 15, 0.15),\n (10251, 22, 16.80, 6, 0.05),\n (10252, 20, 64.80, 40, 0.05);";

/** Handwritten counterpart of content/notes/dbt/dbt-macros.md (/notes/dbt-macros). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-macros",
  sourceHash: "50c31ee8c9d4",
  title: "dbt macros: reusable Jinja functions that return SQL",
  summary: "A dbt macro is a named Jinja block in macros/ that renders to SQL (or returns values); models call it like a function, packages such as dbt_utils share macros, run-operation runs one on its own, and overriding generate_schema_name changes how schemas are named.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Source's 'grants config dbt 1.7+' corrected to 1.2+ (grants shipped in dbt v1.2), correct; generate_schema_name Python mirror labelled; analytics_marts in the override diagram is stated as derived from the default rule, provenance conceptual, not presented as executed; surrogate-key output from PGlite md5.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: macros are dbt's functions",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Macro", md: "A named Jinja block, `{% macro name(args) %} ... {% endmacro %}`, in a `.sql` file under `macros/`. Calling `{{ name(args) }}` inserts its **rendered SQL**." },
        { type: "prose", md: "Use one when the same fragment repeats across models: a currency conversion, a cents-to-dollars cast, a surrogate key." },
        { type: "margin", tone: "advanced", md: "Generic tests, materializations and dbt internals such as `generate_schema_name` are **macros too**." },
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
            "**One definition, many uses**: a fix lands everywhere.",
            "**Packages** share macros across teams (`dbt_utils`, `dbt_expectations`, `codegen`).",
            "You can **override** dbt's built-in behaviour, for example schema naming.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: load, call, render, insert",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What happens at {{ net_amount(...) }}",
            desc: "1. Before rendering models, dbt loads every macro from the project and installed packages. 2. A model calls a macro; dbt renders the macro body with the arguments. 3. The result is a string of SQL inserted at the call site in the compiled model.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "load", label: "load all macros", sub: "project + packages", tone: "definition" },
              { id: "call", label: "model calls macro", sub: "with arguments" },
              { id: "render", label: "render macro body", sub: "args substituted" },
              { id: "sql", label: "SQL string inserted", sub: "in compiled model", tone: "result" },
            ],
            edges: [
              { from: "load", to: "call", label: "before models" },
              { from: "call", to: "render" },
              { from: "render", to: "sql", label: "returns" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "calls inside", md: "Macros can call other macros, `ref`, `run_query`, and `return()` values such as lists." },
            { term: "run-operation", md: "`dbt run-operation macro_name --args '{...}'` runs one macro on its own, for admin tasks like grants.", tone: "definition" },
            { term: "adapter.dispatch", md: "Per-database implementations of one macro.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: define, install packages, override",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "`macros/net_amount.sql`",
          code: "{% macro net_amount(price, qty, discount, scale=2) %}\n    round(({{ price }} * {{ qty }} * (1 - {{ discount }}))::numeric, {{ scale }})\n{% endmacro %}",
          annotations: [
            { line: 1, note: "Arguments; `scale` defaults to 2.", tone: "definition" },
            { line: 2, note: "The body: each `{{ arg }}` is replaced by what the caller passed." },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "`packages.yml`",
          code: "packages:\n  - package: dbt-labs/dbt_utils\n    version: [\">=1.1.0\", \"<2.0.0\"]",
          annotations: [{ line: 3, note: "**Pin** a version range.", tone: "result" }],
        },
        {
          type: "code", lang: "text",
          code: "dbt deps\ndbt run-operation grant_select --args '{role: reporter}'",
          annotations: [
            { line: 1, note: "Install the packages." },
            { line: 2, note: "Run one macro with arguments." },
          ],
        },
        {
          type: "code", lang: "sql",
          caption: "Override schema naming so `+schema: marts` produces `marts` in prod.",
          code: "{% macro generate_schema_name(custom_schema_name, node) -%}\n    {%- if target.name == 'prod' and custom_schema_name is not none -%}\n        {{ custom_schema_name | trim }}\n    {%- elif custom_schema_name is not none -%}\n        {{ target.schema }}_{{ custom_schema_name | trim }}\n    {%- else -%}\n        {{ target.schema }}\n    {%- endif -%}\n{%- endmacro %}",
          annotations: [
            { line: 3, note: "Prod: the clean custom name.", tone: "result" },
            { line: 5, note: "Elsewhere: `<target schema>_<custom>`, isolated per developer." },
            { line: 7, note: "No custom schema: the target schema." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The override's three branches, in Python",
            lang: "python",
            code: "def generate_schema_name(custom_schema_name, target_name, target_schema):\n    if target_name == \"prod\" and custom_schema_name is not None:\n        return custom_schema_name.strip()\n    elif custom_schema_name is not None:\n        return f\"{target_schema}_{custom_schema_name.strip()}\"\n    else:\n        return target_schema\n\nfor target_name, target_schema in [(\"dev\", \"dbt_alice\"), (\"prod\", \"analytics\")]:\n    for custom in [\"marts\", None]:\n        print(f\"{target_name:<4} +schema={str(custom):<5} -> {generate_schema_name(custom, target_name, target_schema)}\")",
            run: "cpython",
            output: { kind: "text", text: "dev  +schema=marts -> dbt_alice_marts\ndev  +schema=None  -> dbt_alice\nprod +schema=marts -> marts\nprod +schema=None  -> analytics" },
            walkthrough: [
              { lines: [2, 3], md: "Prod with a custom schema: the name unchanged." },
              { lines: [4, 5], md: "Any other target: prefixed with the target schema (the default behaviour)." },
              { lines: [9, 11], md: "Two targets, with and without `+schema: marts`." },
            ],
            outputNote: "A Python mirror of the Jinja macro's branches, written for this sheet; the schema names `dbt_alice` and `analytics` are made up.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: call a macro, use dbt_utils",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "Use the macro in a model.",
          code: "select\n    order_id,\n    product_id,\n    {{ net_amount('unit_price', 'quantity', 'discount') }} as net_amount\nfrom {{ source('northwind', 'order_details') }}",
          annotations: [{ line: 4, note: "Column names passed **as strings**; `scale` uses its default.", tone: "definition" }],
        },
        {
          type: "example",
          example: {
            title: "Compiled (as printed), run on a sample",
            lang: "sql",
            setup: DETAILS_SETUP,
            code: "SELECT order_id, product_id,\n       ROUND((unit_price * quantity * (1 - discount))::numeric, 2) AS net_amount\nFROM order_details\nORDER BY net_amount DESC\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "product_id", "net_amount"],
              rows: [["10252", "20", "2462.40"], ["10249", "51", "1696.00"], ["10250", "51", "1261.40"], ["10250", "65", "214.20"], ["10248", "11", "168.00"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "The macro body with `price`, `qty`, `discount` and `scale` filled in." },
              { lines: [4, 5], md: "Top 5 lines by net amount." },
            ],
            outputNote: "The 7 `order_details` rows are a sample written for this sheet, not the full Northwind table.",
          },
        },
        {
          type: "code", lang: "sql",
          caption: "`dbt_utils.generate_surrogate_key` hashes columns into one key.",
          code: "select\n    {{ dbt_utils.generate_surrogate_key(['order_id', 'product_id']) }} as order_line_key,\n    *\nfrom {{ ref('stg_order_details') }}",
        },
        {
          type: "example",
          example: {
            title: "Its PostgreSQL output, roughly (as printed)",
            lang: "sql",
            setup: DETAILS_SETUP,
            code: "SELECT md5(COALESCE(CAST(order_id AS text), '_dbt_utils_surrogate_key_null_')\n           || '-' ||\n           COALESCE(CAST(product_id AS text), '_dbt_utils_surrogate_key_null_')) AS order_line_key,\n       order_id, product_id\nFROM order_details\nLIMIT 3;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_line_key", "order_id", "product_id"],
              rows: [["8c07f317a20b972b5224016d45f5ac7f", "10248", "11"], ["50b71662431db9ba522780ff57fd0cc0", "10248", "42"], ["5f52bd32f4b59e58f8f14a0e9d8aedaf", "10249", "51"]],
            },
            walkthrough: [
              { lines: [1, 3], md: "Each column cast to text, NULL replaced by a marker, joined with `-`, then hashed with `md5`." },
              { lines: [4, 6], md: "One 32-character hex key per order line." },
            ],
            outputNote: "Same 7-row sample. Without `ORDER BY`, which 3 rows come back is not guaranteed in general.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: where macros come from and go",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Macros feed models and run-operation",
            desc: "The dbt_utils package and the project file macros/net_amount.sql both provide macros. Those macros are used by the models stg_order_details and fct_order_lines and by dbt run-operation.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pkg", label: "dbt_utils package", shape: "doc" },
              { id: "own", label: "macros/net_amount.sql", shape: "doc" },
              { id: "macros", label: "macros", tone: "definition" },
              { id: "m1", label: "stg_order_details" },
              { id: "m2", label: "fct_order_lines" },
              { id: "op", label: "dbt run-operation", tone: "result" },
            ],
            edges: [
              { from: "pkg", to: "macros" },
              { from: "own", to: "macros" },
              { from: "macros", to: "m1" },
              { from: "macros", to: "m2" },
              { from: "macros", to: "op" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a grant macro after every deploy",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "{% macro grant_select(role) %}\n  {% set sql %}\n    grant usage on schema {{ target.schema }} to {{ role }};\n    grant select on all tables in schema {{ target.schema }} to {{ role }};\n  {% endset %}\n  {% do run_query(sql) %}\n  {{ log(\"Granted select on \" ~ target.schema ~ \" to \" ~ role, info=True) }}\n{% endmacro %}",
          annotations: [
            { line: 2, note: "Capture the two GRANT statements as text." },
            { line: 6, note: "`do run_query`: execute, discard the result.", tone: "definition" },
            { line: 7, note: "`~` joins strings; `info=True` prints to the console." },
          ],
        },
        {
          type: "compare",
          left: { title: "Hand-written macro", tone: "warning", blocks: [{ type: "prose", md: "`dbt run-operation grant_select --args '{role: reporter}'` after each deploy." }] },
          right: { title: "Built-in config", tone: "result", blocks: [{ type: "code", lang: "text", code: "+grants: {select: ['reporter']}" }] },
          verdict: "The `grants` config (dbt 1.2+) is the simpler option.",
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
          left: { title: "Unquoted names", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "{{ net_amount(unit_price, quantity, discount) }}" }, { type: "prose", md: "Undefined **Jinja variables**, not columns." }] },
          right: { title: "Strings", tone: "result", blocks: [{ type: "code", lang: "sql", code: "{{ net_amount('unit_price', 'quantity', 'discount') }}" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Hiding core business logic in macros so models become unreadable.",
            "Not **pinning** package versions in `packages.yml`.",
            "Forgetting `dbt deps` in CI.",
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
            "Keep macros small and documented in a `macros/schema.yml`.",
            "`adapter.dispatch` for cross-database macros.",
            "Prefer built-in config (`grants`, `indexes`, hooks) over hand-written admin macros.",
            "Check **compiled SQL** after changing a widely used macro.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      layout: "wide",
      covers: ["Exercises", "Interview questions", "What is a macro in dbt?", "What is dbt_utils?", "What is run-operation?", "Why override generate_schema_name?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Where do macros live and how do you call one?", md: "`.sql` files under `macros/`; call with `{{ macro_name(args) }}`." },
            { title: "A macro should return a list, not SQL text. How?", md: "`{{ return(my_list) }}` inside the macro." },
            { title: "How does `+schema: marts` become exactly `marts` in production?", md: "Override `generate_schema_name` to return the custom schema unchanged when `target.name == 'prod'`." },
            { title: "What is a macro in dbt?", md: "A reusable Jinja function returning SQL (or values), defined with `{% macro %}` in `macros/`, called from models, tests, hooks or `run-operation`." },
            { title: "What is dbt_utils?", md: "The most popular dbt package: `generate_surrogate_key`, `star`, `date_spine`, `pivot` and extra generic tests." },
            { title: "What is run-operation?", md: "Runs a single macro outside any model, for maintenance such as grants or dropping old schemas." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why override generate_schema_name",
            desc: "With +schema: marts, the default macro always appends the custom schema to the target schema, for example dbt_alice_marts in dev and analytics_marts in prod. The override keeps dev isolated as dbt_alice_marts but gives prod the clean name marts.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cfg", label: "+schema: marts", shape: "pill" },
              { id: "def", label: "default macro", sub: "prod: analytics_marts", tone: "warning" },
              { id: "ovr", label: "overridden macro", sub: "prod: marts", tone: "result" },
              { id: "dev", label: "dev (both)", sub: "dbt_alice_marts" },
            ],
            edges: [
              { from: "cfg", to: "def" },
              { from: "cfg", to: "ovr" },
              { from: "def", to: "dev", label: "dev target" },
              { from: "ovr", to: "dev", label: "dev target" },
            ],
            caption: "Dev stays isolated per developer; only prod changes. `dbt_alice_marts` and `marts` come from the Python mirror above; `analytics_marts` follows the default rule `<target schema>_<custom>`.",
          },
        },
      ],
    },
  ],
  takeaways: [
    "`{% macro name(args) %}...{% endmacro %}` in `macros/`.",
    "Call with `{{ name('col') }}`; pass column names as strings.",
    "`return()` for non-SQL values.",
    "Packages via `packages.yml` + `dbt deps`.",
    "`dbt run-operation` for admin tasks.",
    "`generate_schema_name` controls schema naming.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 8, reason: "Mermaid flowchart source; redrawn natively as the macros diagram in section 6 with the same nodes and edges." }],
});
