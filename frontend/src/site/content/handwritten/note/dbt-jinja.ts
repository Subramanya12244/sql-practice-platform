import { defineHandwrittenNote } from "../../../lib/dual/types";

const ORDERS_SETUP = "CREATE TABLE orders (order_id int PRIMARY KEY, order_date date, ship_via int, freight numeric(8,2));\nINSERT INTO orders VALUES\n (10248, '1996-07-04', 3, 32.38),\n (10249, '1996-07-05', 1, 11.61),\n (10250, '1996-07-08', 2, 65.83),\n (10251, '1996-07-08', 1, 41.34),\n (10400, '1997-01-01', 3, 83.93),\n (10401, '1997-01-01', 1, 12.51),\n (10402, '1997-01-02', 2, 67.88),\n (10808, '1998-01-01', 3, 45.53),\n (10809, '1998-01-01', 1, 4.87),\n (10810, '1998-01-01', 3, 4.33);";

/** Handwritten counterpart of content/notes/dbt/dbt-jinja.md (/notes/dbt-jinja). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-jinja",
  sourceHash: "b91879c4ba48",
  title: "Jinja in dbt: templates that render into SQL",
  summary: "dbt models are Jinja templates: {{ }} prints a value, {% %} runs logic and {# #} is a comment; dbt adds ref, source, var, env_var, target, this and run_query, renders in a parse and an execute phase, and the warehouse only ever sees the compiled SQL.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Delimiter grid, parse/execute phases, loop unroll diagram correct; env_var `--` comment risk annotated (rendered secret lands in target/compiled), code kept verbatim; pivot on labelled 10-row sample re-added (1998 shipper_3 = 49.86).", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: three delimiters, one rendered SQL",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Jinja", md: "A **Python templating language**. dbt models are Jinja templates that render into SQL: variables, loops and conditionals generate repetitive SQL and change behaviour per environment." },
        {
          type: "comparison",
          title: "The three delimiters",
          columns: [{ title: "Kind" }, { title: "In compiled SQL?" }],
          rows: [
            { label: "`{{ ... }}`", cells: ["**expression**: its value is printed", "yes, the value"] },
            { label: "`{% ... %}`", cells: ["**statement**: `if`, `for`, `set`, `macro`", "only what it wraps"] },
            { label: "`{# ... #}`", cells: ["**comment**", "no"] },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "dbt context", md: "`ref`, `source`, `config`, `var`, `env_var`, `target`, `this`, `is_incremental`, `run_query`, `log` and more.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: no more copy-paste",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Hand-written", tone: "warning", blocks: [{ type: "prose", md: "A pivot over 8 categories = **8 near-identical lines**. A dev-only filter = a second copy of the model." }] },
          right: { title: "Jinja", tone: "result", blocks: [{ type: "prose", md: "The pivot becomes a **3-line loop**. The dev filter becomes **one `if`**." }] },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: parse phase, execute phase",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each file is rendered twice",
            desc: "Phase 1, parse: dbt renders each file with execute = False to find ref, source and config calls; run_query returns None. Phase 2, execute: dbt renders again with execute = True, run_query really queries, and the final SQL is produced. dbt compile writes it to target/compiled/. Only that rendered SQL reaches the database.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "tpl", label: "model.sql", sub: "Jinja template", shape: "doc" },
              { id: "parse", label: "1 parse", sub: "execute = False", tone: "definition" },
              { id: "exec", label: "2 execute", sub: "execute = True" },
              { id: "out", label: "target/compiled/", sub: "plain SQL", shape: "doc" },
              { id: "db", label: "database", sub: "sees only SQL", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "tpl", to: "parse", label: "find ref, source" },
              { from: "parse", to: "exec", label: "DAG known" },
              { from: "exec", to: "out", label: "final SQL" },
              { from: "out", to: "db" },
            ],
            caption: "`{% if execute %}` code runs only in phase 2, which matters for `run_query`. Debug by reading `target/compiled/`.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: set, if, for, var, env_var, whitespace",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "{# variables #}\n{% set payment_methods = ['card', 'cash', 'transfer'] %}\n\n{# conditionals #}\n{% if target.name == 'dev' %}\n  where order_date >= current_date - interval '30 days'\n{% endif %}\n\n{# loops; loop.last avoids a trailing comma #}\n{% for m in payment_methods %}\n  sum(case when method = '{{ m }}' then amount else 0 end) as {{ m }}_amount{% if not loop.last %},{% endif %}\n{% endfor %}\n\n{# project variables and env vars #}\nwhere order_date >= '{{ var(\"start_date\", \"1996-01-01\") }}'\n-- password: {{ env_var('DBT_PASSWORD') }}\n\n{# whitespace control #}\n{%- if true -%} trimmed {%- endif -%}",
          annotations: [
            { line: 2, note: "`set`: a list variable." },
            { line: 5, note: "`target.name`: dev-only filter.", tone: "definition" },
            { line: 11, note: "`{{ m }}` prints each method; comma unless `loop.last`." },
            { line: 15, note: "`var()` with a default; note the SQL quotes.", tone: "result" },
            { line: 16, note: "`env_var()` reads an environment variable. A `--` comment is SQL, so the **rendered secret** would land in `target/compiled`: keep secrets for `profiles.yml`.", tone: "warning" },
            { line: 19, note: "`-` trims whitespace around the tag." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "# dbt_project.yml\nvars:\n  start_date: \"1996-01-01\"",
        },
        {
          type: "code", lang: "text",
          code: "dbt run --select fct_orders --vars '{start_date: \"1997-01-01\"}'\ndbt compile --select mart_category_pivot",
          annotations: [{ line: 1, note: "`--vars` overrides the project value for this run." }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a loop that pivots, then a dynamic list",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "Pivot freight by shipper with a loop.",
          code: "{% set shippers = [1, 2, 3] %}\n\nselect\n    date_trunc('year', order_date)::date as order_year,\n    {% for s in shippers %}\n    sum(case when ship_via = {{ s }} then freight else 0 end) as shipper_{{ s }}_freight\n    {%- if not loop.last %},{% endif %}\n    {% endfor %}\nfrom {{ ref('stg_orders') }}\ngroup by 1",
          annotations: [
            { line: 1, note: "The list drives the loop." },
            { line: 6, note: "One column per shipper.", tone: "definition" },
            { line: 7, note: "Comma after every column **except the last**.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How the loop unrolls",
            desc: "The for loop runs three times. s = 1 prints shipper_1_freight with a comma; s = 2 prints shipper_2_freight with a comma; s = 3 is loop.last, so shipper_3_freight gets no comma and the from clause follows cleanly.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s1", label: "s = 1", sub: "shipper_1_freight," },
              { id: "s2", label: "s = 2", sub: "shipper_2_freight," },
              { id: "s3", label: "s = 3: loop.last", sub: "shipper_3_freight", tone: "result" },
              { id: "from", label: "from ...", sub: "no stray comma" },
            ],
            edges: [
              { from: "s1", to: "s2", label: "next" },
              { from: "s2", to: "s3", label: "next" },
              { from: "s3", to: "from" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The compiled pivot (as printed), run on a sample",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: "SELECT date_trunc('year', order_date)::date AS order_year,\n       SUM(CASE WHEN ship_via = 1 THEN freight ELSE 0 END) AS shipper_1_freight,\n       SUM(CASE WHEN ship_via = 2 THEN freight ELSE 0 END) AS shipper_2_freight,\n       SUM(CASE WHEN ship_via = 3 THEN freight ELSE 0 END) AS shipper_3_freight\nFROM orders\nGROUP BY 1\nORDER BY 1;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_year", "shipper_1_freight", "shipper_2_freight", "shipper_3_freight"],
              rows: [["1996-01-01", "52.95", "65.83", "32.38"], ["1997-01-01", "12.51", "67.88", "83.93"], ["1998-01-01", "4.87", "0", "49.86"]],
            },
            walkthrough: [
              { lines: [1, 1], md: "`date_trunc('year', ...)` gives the first day of each year." },
              { lines: [2, 4], md: "The three lines the loop generated: one per shipper, comma on all but the last." },
              { lines: [5, 7], md: "One row per year." },
            ],
            outputNote: "The compiled SQL is the printed note's; the 10 `orders` rows are a sample written for this sheet, not the full Northwind table.",
          },
        },
        {
          type: "code", lang: "sql",
          caption: "Make the list dynamic with `run_query`.",
          code: "{% set q %}select distinct category_name from {{ source('northwind', 'categories') }} order by 1{% endset %}\n{% if execute %}\n  {% set categories = run_query(q).columns[0].values() %}\n{% else %}\n  {% set categories = [] %}\n{% endif %}",
          annotations: [
            { line: 1, note: "A block `set` captures the query text." },
            { line: 3, note: "Execute phase: really queries the warehouse.", tone: "result" },
            { line: 5, note: "Parse phase: `run_query` would return None, so use an empty list.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: template to warehouse",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From Jinja template to warehouse",
            desc: "The model.sql Jinja template is rendered by Jinja with ref, var and target into target/compiled SQL, which is wrapped in the materialization DDL and run in the warehouse.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "tpl", label: "model.sql", sub: "Jinja template", shape: "doc" },
              { id: "render", label: "Jinja render", sub: "with ref, var, target", tone: "definition" },
              { id: "compiled", label: "target/compiled SQL", shape: "doc" },
              { id: "wrap", label: "materialization DDL" },
              { id: "db", label: "warehouse", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "tpl", to: "render" },
              { from: "render", to: "compiled" },
              { from: "compiled", to: "wrap" },
              { from: "wrap", to: "db" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: recent data in dev, everything in prod",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "select *\nfrom {{ source('northwind', 'orders') }}\n{% if target.name != 'prod' %}\nwhere order_date >= date '1998-01-01'\n{% endif %}",
          annotations: [{ line: 3, note: "Every target except `prod` gets the filter.", tone: "definition" }],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One model, two renderings",
            desc: "The template checks target.name. In prod the WHERE clause is not rendered, so every row is built. In any other target, such as dev, the WHERE clause limits the build to orders from 1998-01-01.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "chk", label: "target.name != 'prod'?", shape: "diamond" },
              { id: "dev", label: "dev: WHERE rendered", sub: "orders from 1998" },
              { id: "prod", label: "prod: no WHERE", sub: "every row", tone: "result" },
            ],
            edges: [
              { from: "chk", to: "dev", label: "true" },
              { from: "chk", to: "prod", label: "false" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "How many rows a dev build keeps",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: "SELECT COUNT(*) AS dev_rows FROM orders WHERE order_date >= DATE '1998-01-01';",
            run: "pglite",
            output: { kind: "table", columns: ["dev_rows"], rows: [["3"]] },
            walkthrough: [{ lines: [1, 1], md: "The printed check query: rows the dev filter keeps (3 of the sample's 10)." }],
            outputNote: "Same 10-row sample as above.",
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
          type: "compare",
          left: { title: "Nested delimiters", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "{% if {{ var('x') }} %}" }] },
          right: { title: "Already inside Jinja", tone: "result", blocks: [{ type: "code", lang: "sql", code: "{% if var('x') %}" }] },
          verdict: "Inside `{% %}` you are already in Jinja: never nest `{{ }}`.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Forgetting quotes: `'{{ var(\"start_date\") }}'` needs SQL quotes around a string.",
            "Debugging the template instead of reading `target/compiled`.",
            "Too much logic in Jinja: if the SQL is unreadable, move it into a macro or simplify.",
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
            "Prefer **readable SQL** over clever Jinja.",
            "Use `{# #}` comments; SQL `--` comments still appear in compiled SQL.",
            "Avoid `run_query` in many models: each call is a **round trip at compile time**.",
            "Use `-` whitespace control to keep compiled SQL tidy.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: ["Exercises", "Interview questions", "What is Jinja used for in dbt?", "What is the target variable?", "What does the execute flag mean?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "`{{ }}` vs `{% %}`?", md: "`{{ }}` prints a value into the SQL; `{% %}` runs logic (if, for, set, macro) and prints nothing itself." },
            { title: "The loop produces `..., shipper_3_freight, from`. Fix it.", md: "Add the comma only when `not loop.last`." },
            { title: "Why wrap `run_query` in `{% if execute %}`?", md: "While parsing dbt runs no queries: `run_query` returns None, so reading its result would error." },
            { title: "What is Jinja used for in dbt?", md: "Templating SQL: `ref`, `source`, configuration, variables, loops, conditionals and macros. It renders to plain SQL **before execution**." },
            { title: "What is the `target` variable?", md: "The active profile target: `target.name`, `target.schema`, `target.type`... Code can behave differently in dev and prod." },
            { title: "What does the `execute` flag mean?", md: "False while dbt parses the project, True when it runs nodes. Guard database queries in Jinja with it." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`{{ }}` expression, `{% %}` statement, `{# #}` comment.",
    "dbt context: ref, source, config, var, env_var, target, this.",
    "`loop.last` for commas in loops.",
    "`var()` with defaults; override with `--vars`.",
    "`run_query` inside `{% if execute %}`.",
    "Read `target/compiled` to debug.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 6, reason: "Mermaid flowchart source; redrawn natively as the template-to-warehouse diagram in section 6 with the same nodes and edges." }],
});
