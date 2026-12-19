import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-snapshots.md (/notes/dbt-snapshots). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-snapshots",
  sourceHash: "c732cbeefea1",
  title: "dbt snapshots: keep the history a source overwrites",
  summary: "A dbt snapshot records changes to a mutable table as a type 2 slowly changing dimension: each run compares rows by unique_key using the timestamp or check strategy, closes the changed version with dbt_valid_to and inserts the new one, so you can query the version valid on any date.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Run flow: deleted key closes its version with no new row (invalidate_hard_deletes), changed key closes + inserts; ALFKI timeline marked simulated and carries the executed hand-written run's values; point-in-time join on labelled sample (18.900 = 0.9 x 21.00).", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one row per version",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Snapshot", md: "Captures changes to a mutable table as a **type 2 slowly changing dimension**. Each version gets `dbt_valid_from` and `dbt_valid_to`; the **current** version has `dbt_valid_to` NULL. dbt also adds `dbt_scd_id` and `dbt_updated_at`." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "A customer moves from Berlin to Munich",
            desc: "The source overwrites the city. The snapshot keeps two versions of ALFKI: Berlin, valid from 1996-01-01 to 1997-03-01 09:00, and Munich, valid from 1997-03-01 09:00 with dbt_valid_to NULL because it is current.",
            provenance: "simulated",
            nodes: [
              { id: "v1", label: "1996-01-01", sub: "version 1: Berlin" },
              { id: "v2", label: "1997-03-01 09:00", sub: "version 2: Munich", tone: "result" },
              { id: "now", label: "now", sub: "dbt_valid_to NULL" },
            ],
            edges: [
              { from: "v1", to: "v2", label: "Berlin valid" },
              { from: "v2", to: "now", label: "Munich valid" },
            ],
            caption: "Dates from the executed snapshot-run example in section 3. Now you can answer: *where was this customer when the order was placed?*",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: missed changes are gone",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "Start early, run regularly", md: "Once a source overwrites a value, the history is gone. Snapshots must run **from the start**; missed changes **cannot be recreated** later." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: compare, close, insert",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One dbt snapshot run",
            desc: "First run: dbt creates the snapshot table with every row, dbt_valid_from set to now or updated_at, dbt_valid_to NULL. Later runs compare the source with the current snapshot rows by unique_key. If the strategy says a row changed, the current version gets dbt_valid_to set and a new version is inserted. With invalidate_hard_deletes, rows missing from the source are closed too.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "exists", label: "snapshot exists?", shape: "diamond" },
              { id: "create", label: "create with all rows", sub: "dbt_valid_to NULL" },
              { id: "cmp", label: "compare by unique_key", sub: "with current versions", tone: "definition" },
              { id: "chg", label: "changed?", sub: "per strategy", shape: "diamond" },
              { id: "close", label: "close current version", sub: "set dbt_valid_to" },
              { id: "ins", label: "insert new version", sub: "dbt_valid_to NULL", tone: "result" },
              { id: "del", label: "close it, no new row", sub: "invalidate_hard_deletes", tone: "warning" },
            ],
            edges: [
              { from: "exists", to: "create", label: "no: first run" },
              { from: "exists", to: "cmp", label: "yes" },
              { from: "cmp", to: "chg" },
              { from: "chg", to: "close", label: "yes" },
              { from: "close", to: "ins" },
              { from: "cmp", to: "del", label: "key gone from source" },
            ],
          },
        },
        {
          type: "comparison",
          title: "What \"changed\" means: the two strategies",
          columns: [{ title: "timestamp" }, { title: "check" }],
          rows: [
            { label: "Changed when", cells: ["`updated_at` is newer than the stored one", "any column in `check_cols` (or `all`) differs"] },
            { label: "Cost", cells: ["cheap", "higher: compares columns"] },
            { label: "Use when", cells: ["there is a **trustworthy timestamp**", "there is no trustworthy timestamp"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "A timestamp-strategy run, by hand",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, city text, updated_at timestamp);\nINSERT INTO customers VALUES ('ALFKI', 'Munich', '1997-03-01 09:00'), ('BLAUS', 'Mannheim', '1996-01-01 00:00');\nCREATE TABLE customers_snapshot (customer_id text, city text, dbt_updated_at timestamp, dbt_valid_from timestamp, dbt_valid_to timestamp);\nINSERT INTO customers_snapshot VALUES\n ('ALFKI', 'Berlin', '1996-01-01 00:00', '1996-01-01 00:00', NULL),\n ('BLAUS', 'Mannheim', '1996-01-01 00:00', '1996-01-01 00:00', NULL);",
            code: "-- 1. close the current version of rows whose updated_at is newer\nUPDATE customers_snapshot s\nSET dbt_valid_to = c.updated_at\nFROM customers c\nWHERE s.customer_id = c.customer_id\n  AND s.dbt_valid_to IS NULL\n  AND c.updated_at > s.dbt_updated_at;\n\n-- 2. insert the new version as current\nINSERT INTO customers_snapshot\nSELECT c.customer_id, c.city, c.updated_at, c.updated_at, NULL\nFROM customers c\nJOIN customers_snapshot s\n  ON s.customer_id = c.customer_id AND s.dbt_valid_to = c.updated_at;\n\nSELECT customer_id, city, dbt_valid_from, dbt_valid_to\nFROM customers_snapshot\nORDER BY customer_id, dbt_valid_from;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "city", "dbt_valid_from", "dbt_valid_to"],
              rows: [
                ["ALFKI", "Berlin", "1996-01-01 00:00:00", "1997-03-01 09:00:00"],
                ["ALFKI", "Munich", "1997-03-01 09:00:00", null],
                ["BLAUS", "Mannheim", "1996-01-01 00:00:00", null],
              ],
            },
            walkthrough: [
              { lines: [2, 7], md: "ALFKI's `updated_at` (1997-03-01) is newer than the stored one: its Berlin version is **closed**." },
              { lines: [10, 14], md: "The new Munich version goes in with `dbt_valid_to` NULL." },
              { lines: [16, 18], md: "BLAUS did not change: still one current version." },
            ],
            outputNote: "A hand-written imitation of the timestamp strategy on a 2-row sample, written for this sheet. dbt generates its own (merge-based) SQL and also fills `dbt_scd_id`; dbt itself does not run here.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: timestamp, check, YAML, commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "dbt 1.7 style, `snapshots/customers_snapshot.sql`.",
          code: "{% snapshot customers_snapshot %}\n\n{{ config(\n    target_schema = 'snapshots',\n    unique_key    = 'customer_id',\n    strategy      = 'timestamp',\n    updated_at    = 'updated_at',\n    invalidate_hard_deletes = True\n) }}\n\nselect * from {{ source('crm', 'customers') }}\n\n{% endsnapshot %}",
          annotations: [
            { line: 5, note: "Which row is which." },
            { line: 6, note: "Changed = newer `updated_at`.", tone: "definition" },
            { line: 8, note: "Close rows deleted in the source.", tone: "warning" },
            { line: 11, note: "Snapshot raw data: no heavy transforms here." },
          ],
        },
        {
          type: "code", lang: "sql",
          caption: "Check strategy.",
          code: "{% snapshot products_snapshot %}\n\n{{ config(\n    target_schema = 'snapshots',\n    unique_key    = 'product_id',\n    strategy      = 'check',\n    check_cols    = ['unit_price', 'discontinued']\n) }}\n\nselect product_id, product_name, unit_price, discontinued\nfrom {{ source('northwind', 'products') }}\n\n{% endsnapshot %}",
          annotations: [{ line: 7, note: "Only these columns count as a change.", tone: "definition" }],
        },
        {
          type: "code", lang: "text",
          caption: "dbt 1.9+ also accepts YAML snapshot definitions.",
          code: "snapshots:\n  - name: products_snapshot\n    relation: source('northwind', 'products')\n    config:\n      schema: snapshots\n      unique_key: product_id\n      strategy: check\n      check_cols: [unit_price, discontinued]",
          annotations: [{ line: 3, note: "`relation:` replaces the SELECT." }],
        },
        {
          type: "code", lang: "text",
          code: "dbt snapshot\ndbt snapshot --select products_snapshot\ndbt build          # includes snapshots in DAG order",
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: the price valid when the order was placed",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Point-in-time join on a snapshot (as printed)",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES (11, 'Queso Cabrales', 21.00), (42, 'Singaporean Hokkien Fried Mee', 14.00), (72, 'Mozzarella di Giovanni', 34.80);\nCREATE TABLE orders (order_id int PRIMARY KEY, order_date date);\nINSERT INTO orders VALUES (10248, '1996-07-04'), (10249, '1996-07-05'), (10900, '1998-03-02'), (10901, '1998-03-03');\nCREATE TABLE order_details (order_id int, product_id int, quantity int);\nINSERT INTO order_details VALUES (10248, 11, 12), (10249, 42, 10), (10900, 72, 3), (10901, 11, 30);",
            code: "WITH products_snapshot AS (\n  SELECT product_id, product_name, unit_price * 0.9 AS unit_price,\n         TIMESTAMP '1996-01-01' AS dbt_valid_from,\n         TIMESTAMP '1997-06-01' AS dbt_valid_to\n  FROM products\n  UNION ALL\n  SELECT product_id, product_name, unit_price,\n         TIMESTAMP '1997-06-01', NULL\n  FROM products\n)\nSELECT o.order_id, o.order_date, d.product_id, s.unit_price AS list_price_then\nFROM orders o\nJOIN order_details d ON d.order_id = o.order_id\nJOIN products_snapshot s\n  ON s.product_id = d.product_id\n AND o.order_date >= s.dbt_valid_from\n AND (o.order_date < s.dbt_valid_to OR s.dbt_valid_to IS NULL)\nORDER BY o.order_date\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "order_date", "product_id", "list_price_then"],
              rows: [["10248", "1996-07-04", "11", "18.900"], ["10249", "1996-07-05", "42", "12.600"], ["10900", "1998-03-02", "72", "34.80"], ["10901", "1998-03-03", "11", "21.00"]],
            },
            walkthrough: [
              { lines: [2, 5], md: "Old version: 90% of today's price, valid 1996-01-01 to 1997-06-01." },
              { lines: [7, 8], md: "Current version: today's price, `dbt_valid_to` NULL." },
              { lines: [16, 17], md: "Pick the version whose interval contains the order date." },
            ],
            outputNote: "The query is the printed note's: the CTE fakes a snapshot after a price change. Products, orders and lines are a small sample written for this sheet. Product 11 shows 18.900 in 1996 and 21.00 in 1998.",
          },
        },
        {
          type: "code", lang: "sql",
          caption: "Current rows only.",
          code: "select * from {{ ref('products_snapshot') }} where dbt_valid_to is null",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: snapshot between source and dimension",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From current state to price history",
            desc: "The source products table holds current state and feeds products_snapshot, an SCD2 table, which feeds dim_products. fct_order_lines and dim_products both feed mart_price_history.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "source products", sub: "current state", shape: "db" },
              { id: "snap", label: "products_snapshot", sub: "SCD2", tone: "definition" },
              { id: "dim", label: "dim_products" },
              { id: "fct", label: "fct_order_lines" },
              { id: "mart", label: "mart_price_history", tone: "result" },
            ],
            edges: [
              { from: "src", to: "snap" },
              { from: "snap", to: "dim" },
              { from: "fct", to: "mart" },
              { from: "dim", to: "mart" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: snapshot hourly, build daily",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Build `dim_products` from the snapshot", md: "Clean validity columns, then join facts on the **date range**." },
            { title: "Schedule `dbt snapshot` separately", md: "At least as often as the source changes, for example **hourly**, apart from the daily `dbt build`.", tone: "result" },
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
          type: "bullets", style: "cross",
          items: [
            "Transforming heavily **inside** the snapshot: snapshot raw data, transform downstream.",
            "A **non-unique** `unique_key`: duplicate versions. Add a `unique` test on the source key.",
            "`check_cols='all'` on wide tables with noisy columns like `last_seen_at`: a new version every run.",
            "Running snapshots in a **dev** schema and expecting history in prod.",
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
            "Prefer the `timestamp` strategy.",
            "Dedicated schema, **never dropped**: snapshots cannot be rebuilt.",
            "Select only the columns you need to track.",
            "`invalidate_hard_deletes` (or `hard_deletes: invalidate` in 1.9+) if deletes matter.",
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
        "What does a dbt snapshot produce?",
        "Timestamp vs check strategy?",
        "Why can't a snapshot be rebuilt like a model?",
        "How do you handle deleted source rows?",
      ],
      blocks: [
        {
          type: "compare",
          left: { title: "Model", tone: "definition", blocks: [{ type: "prose", md: "A **pure function of current data**: drop it and rebuild any time." }] },
          right: { title: "Snapshot", tone: "warning", blocks: [{ type: "prose", md: "Stores history **observed over time**: drop it and the history is gone." }] },
          verdict: "That is why a snapshot cannot be rebuilt like a model.",
        },
        {
          type: "steps",
          items: [
            { title: "Source has a reliable `last_modified`. Which strategy?", md: "`timestamp` with `updated_at='last_modified'`: cheaper and more accurate than comparing columns." },
            { title: "Current version of each row?", md: "`where dbt_valid_to is null`." },
            { title: "The job was off for a month. Recover the changes?", md: "**No.** Snapshots only see the state at run time; changes in between are lost unless the source keeps history." },
            { title: "What does a snapshot produce?", md: "A type 2 SCD table: one row per version, with `dbt_valid_from`, `dbt_valid_to`, `dbt_scd_id`, `dbt_updated_at`." },
            { title: "Timestamp vs check?", md: "Timestamp compares `updated_at`, cheap. Check compares listed columns, works without a timestamp, costs more, and can miss changes that revert between runs." },
            { title: "Deleted source rows?", md: "`invalidate_hard_deletes` sets `dbt_valid_to` on rows missing from the source." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Snapshot = SCD type 2 history of a mutable table.",
    "`unique_key` + `strategy` (`timestamp` with `updated_at`, or `check` with `check_cols`).",
    "Current rows: `dbt_valid_to is null`.",
    "Run `dbt snapshot` regularly; missed changes are lost.",
    "Snapshot raw data; transform downstream.",
    "Never drop the snapshot schema.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 6, reason: "Mermaid flowchart source; redrawn natively as the source-to-mart diagram in section 6 with the same nodes and edges." }],
});
