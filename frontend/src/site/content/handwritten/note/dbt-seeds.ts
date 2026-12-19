import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-seeds.md (/notes/dbt-seeds). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-seeds",
  sourceHash: "736191fd0063",
  title: "dbt seeds: small reference CSVs, versioned in Git",
  summary: "A seed is a CSV in seeds/ that dbt seed loads into a table of the same name; models ref() it like a model, column_types avoids type-inference surprises, --full-refresh handles column changes, and seeds are only for small, human-maintained reference data.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Seed run flow: --full-refresh shown as a user-passed flag, not automatic; VALUES join on labelled 9-customer sample (EMEA 4, Americas 3, Unmapped 2); NOT IN/NULL margin is a correct addition; pandas leading-zero demo labelled as stand-in for dbt's loader.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: reference data that no source system sends",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Seed", md: "A **CSV file in `seeds/`**. `dbt seed` creates a table with the file's name and loads the rows. Models use `{{ ref('seed_name') }}`, exactly like a model." },
        { type: "bullets", style: "arrow", items: ["Country-to-region mapping.", "A list of test accounts.", "A category-to-department lookup."] },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: the mapping becomes code",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Without seeds", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Long hard-coded `CASE` expressions.", "Spreadsheets someone loads **by hand**."] }] },
          right: { title: "With a seed", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Code-reviewed and **versioned**.", "**Testable** like a model."] }] },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: infer, create, truncate and reload",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What dbt seed does on each run",
            desc: "dbt infers column types from the CSV unless column_types is set. On the first run it creates the table and inserts rows. On later runs it truncates and reloads. If the columns changed, you run dbt seed --full-refresh, which drops and recreates the table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "csv", label: "seeds/*.csv", shape: "doc" },
              { id: "types", label: "column types", sub: "inferred or column_types", tone: "definition" },
              { id: "first", label: "table exists?", shape: "diamond" },
              { id: "create", label: "create + insert", sub: "first run" },
              { id: "reload", label: "truncate + reload", sub: "later runs", tone: "result" },
              { id: "fr", label: "drop + recreate", sub: "after column changes", tone: "warning" },
            ],
            edges: [
              { from: "csv", to: "types" },
              { from: "types", to: "first" },
              { from: "first", to: "create", label: "no" },
              { from: "first", to: "reload", label: "yes" },
              { from: "first", to: "fr", label: "--full-refresh passed" },
            ],
            caption: "Seeds are **DAG nodes**: `dbt build` loads them before the models that `ref` them.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the CSV, its config, its tests, the commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "`seeds/country_regions.csv`",
          code: "country,sales_region\nGermany,EMEA\nFrance,EMEA\nUK,EMEA\nUSA,Americas\nBrazil,Americas\nMexico,Americas",
          annotations: [{ line: 1, note: "Header row = column names.", tone: "definition" }],
        },
        {
          type: "code", lang: "text",
          caption: "`dbt_project.yml`",
          code: "seeds:\n  northwind_analytics:\n    +schema: reference\n    country_regions:\n      +column_types:\n        country: varchar(40)\n        sales_region: varchar(20)",
          annotations: [
            { line: 3, note: "Seeds in their own schema." },
            { line: 5, note: "Explicit types: no inference.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "`seeds/schema.yml`",
          code: "version: 2\n\nseeds:\n  - name: country_regions\n    description: Maps customer country to sales region.\n    columns:\n      - name: country\n        data_tests: [unique, not_null]\n      - name: sales_region\n        data_tests:\n          - accepted_values:\n              values: [\"EMEA\", \"Americas\", \"APAC\"]",
          annotations: [
            { line: 8, note: "The key: one row per country." },
            { line: 11, note: "Only known region codes." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "dbt seed\ndbt seed --select country_regions\ndbt seed --full-refresh",
          annotations: [
            { line: 2, note: "One seed only." },
            { line: 3, note: "Drop and recreate, after column changes.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: map countries to regions",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "select\n    c.customer_id,\n    c.country,\n    coalesce(r.sales_region, 'Unmapped') as sales_region\nfrom {{ ref('stg_customers') }} as c\nleft join {{ ref('country_regions') }} as r using (country)",
          annotations: [
            { line: 4, note: "Countries missing from the seed become `Unmapped`.", tone: "result" },
            { line: 6, note: "The seed is `ref`'d like any model; LEFT JOIN keeps every customer.", tone: "definition" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Compiled, with the seed as a VALUES list (as printed)",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, country text);\nINSERT INTO customers VALUES\n ('ALFKI', 'Germany'), ('BLAUS', 'Germany'), ('BONAP', 'France'), ('AROUT', 'UK'),\n ('GREAL', 'USA'), ('HUNGC', 'USA'), ('HANAR', 'Brazil'),\n ('BOLID', 'Spain'), ('CHOPS', 'Switzerland');",
            code: "WITH country_regions(country, sales_region) AS (\n  VALUES ('Germany', 'EMEA'), ('France', 'EMEA'), ('UK', 'EMEA'),\n         ('USA', 'Americas'), ('Brazil', 'Americas'), ('Mexico', 'Americas')\n)\nSELECT COALESCE(r.sales_region, 'Unmapped') AS sales_region,\n       COUNT(*)                             AS customers\nFROM customers c\nLEFT JOIN country_regions r USING (country)\nGROUP BY 1\nORDER BY customers DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["sales_region", "customers"], rows: [["EMEA", "4"], ["Americas", "3"], ["Unmapped", "2"]] },
            walkthrough: [
              { lines: [1, 4], md: "The seed's six rows, inlined as `VALUES`." },
              { lines: [5, 6], md: "Region per customer, `Unmapped` when the country is not in the seed." },
              { lines: [7, 10], md: "Count customers per region, most first." },
            ],
            outputNote: "The query is the printed note's; the 9 `customers` rows are a sample written for this sheet. Spain and Switzerland are not in the seed, so they count as `Unmapped`.",
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "country"], rows: [["ALFKI", "Germany"], ["GREAL", "USA"], ["BOLID", "Spain"]], caption: "customers (3 of 9)" },
            { type: "table", columns: ["country", "sales_region"], rows: [["Germany", "EMEA"], ["USA", "Americas"]], caption: "country_regions seed (2 of 6)", tone: "definition" },
          ],
          op: "LEFT JOIN USING (country), COALESCE",
          opLang: "text",
          output: { type: "table", columns: ["customer_id", "sales_region"], rows: [["ALFKI", "EMEA"], ["GREAL", "Americas"], ["BOLID", "Unmapped"]], highlightRows: [2], tone: "result" },
          caption: "Rows from the sample above: Spain has no seed row, so BOLID is kept as `Unmapped`.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: CSV in Git to a dimension",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A seed joins the DAG like a model",
            desc: "country_regions.csv in Git becomes the country_regions table. stg_customers feeds dim_customers, and the seed table also feeds dim_customers.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "csv", label: "country_regions.csv", sub: "in Git", shape: "doc" },
              { id: "seed", label: "country_regions table", shape: "db", tone: "definition" },
              { id: "stg", label: "stg_customers" },
              { id: "dim", label: "dim_customers", tone: "result" },
            ],
            edges: [
              { from: "csv", to: "seed", label: "dbt seed" },
              { from: "stg", to: "dim" },
              { from: "seed", to: "dim" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: exclude test customers everywhere",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "select o.*\nfrom {{ ref('stg_orders') }} as o\nwhere o.customer_id not in (select customer_id from {{ ref('test_customers') }})",
          annotations: [{ line: 3, note: "The exclusion list is a seed, `test_customers.csv`.", tone: "definition" }],
        },
        { type: "callout", tone: "tip", title: "One-line change", md: "Adding a test account = **one CSV line** in a pull request, applied to every mart." },
        { type: "margin", tone: "warning", md: "`NOT IN` returns no rows if the subquery yields a NULL: keep `customer_id` in the seed `not_null`." },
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
          type: "example",
          example: {
            title: "Type inference drops leading zeros",
            lang: "python",
            code: "import io\nimport pandas as pd\n\ncsv = \"product_code,department\\n00123,Beverages\\n04510,Dairy\\n\"\ninferred = pd.read_csv(io.StringIO(csv))\ntyped = pd.read_csv(io.StringIO(csv), dtype={\"product_code\": str})\nprint(inferred[\"product_code\"].tolist(), inferred[\"product_code\"].dtype)\nprint(typed[\"product_code\"].tolist(), typed[\"product_code\"].dtype)",
            run: "cpython",
            output: { kind: "text", text: "[123, 4510] int64\n['00123', '04510'] object" },
            walkthrough: [
              { lines: [5, 5], md: "Inferred: the codes look numeric, so they become integers and **lose their zeros**." },
              { lines: [6, 6], md: "Declared as text, the codes survive: the same idea as a seed's `column_types`." },
            ],
            outputNote: "pandas stands in for dbt's CSV loader here (dbt does not run in this sheet); both infer number types from the text unless told otherwise.",
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Seeds for **raw data**, secrets or **PII**: the data sits in Git.",
            "Relying on type inference for codes such as `00123`: set `column_types`.",
            "Forgetting the `LEFT JOIN` and `COALESCE`, so unmapped rows disappear.",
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
            "At most **a few thousand rows** per seed.",
            "Test seeds like models: `unique` on the key, `accepted_values` on codes.",
            "Own schema with `+schema`.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: ["Exercises", "Interview questions", "What are dbt seeds for?", "How do you reference a seed in a model?", "Why not load raw source data with seeds?"],
      blocks: [
        {
          type: "comparison",
          title: "Seed or source?",
          columns: [{ title: "Seed" }, { title: "Source (loaded by an EL tool)" }],
          rows: [
            { label: "Size", cells: ["small: up to a few thousand rows", "any size"] },
            { label: "Changes", cells: ["slowly, edited by people", "frequently, by systems"] },
            { label: "Lives in", cells: ["Git, **fully reloaded** each run", "the warehouse"] },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "Load a 2 GB daily export through a seed?", md: "No. Seeds are for small, slowly changing reference data; load big or frequent data with an EL tool and declare it as a **source**." },
            { title: "You added a column to a seed CSV and `dbt seed` fails.", md: "`dbt seed --full-refresh --select <seed>` drops and recreates the table." },
            { title: "What are seeds for?", md: "Small, static, human-maintained reference data: mappings, lookups, exclusion lists." },
            { title: "How do you reference a seed?", md: "`{{ ref('seed_name') }}`, the same as a model." },
            { title: "Why not load raw data with seeds?", md: "Slow for large files, fully reloaded each time, stored in Git, not built for frequently changing data." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "CSV in `seeds/`, loaded by `dbt seed`.",
    "Referenced with `ref()`.",
    "Set `column_types` to avoid inference surprises.",
    "`--full-refresh` after column changes.",
    "Small reference data only; never PII or raw loads.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 6, reason: "Mermaid flowchart source; redrawn natively as the seed-to-dimension diagram in section 6 with the same nodes and edges." }],
});
