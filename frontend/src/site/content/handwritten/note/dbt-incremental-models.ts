import { defineHandwrittenNote } from "../../../lib/dual/types";

const ORDERS_SETUP = "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(8,2));\nINSERT INTO orders VALUES\n (10601, 'ALFKI', '1998-06-20', '1998-06-24', 12.50),\n (10602, 'BONAP', '1998-06-26', '1998-07-02', 30.00),\n (10603, 'OCEAN', '1998-06-28', NULL, 18.75),\n (10604, 'ANATR', '1998-06-30', NULL, 9.10),\n (10605, 'GROSR', '1998-07-01', '1998-07-03', 44.00),\n (10606, 'FRANK', '1998-07-02', NULL, 27.30);";

/** Handwritten counterpart of content/notes/dbt/dbt-incremental-models.md (/notes/dbt-incremental-models). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-incremental-models",
  sourceHash: "7cb208a2196c",
  title: "dbt incremental models: build once, then add only new rows",
  summary: "An incremental model builds its table in full once; on later runs is_incremental() is true, a filter selects only new or changed rows, and an incremental strategy (append, merge, delete+insert, insert_overwrite) with a unique_key and a lookback window merges them into {{ this }}.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTD3 [minor] walkthrough lines 7-8 now start with 'Oldest first, at most 5 rows. In the output, ' (reviewer's exact text). Please re-check.", "[minor] examples / example 'Which rows does the 3-day lookback re-read?' walkthrough entry lines [7, 8] (dbt-incremental-models.ts:154) | wrong: \"10603 and 10604 are **re-read** (already loaded); 10605 and 10606 are **new**. The `unique_key` makes the re-read rows replace, not duplicate.\" (lines 7-8 are ORDER BY/LIMIT, the text describes output rows) | right: \"Oldest first, at most 5 rows. In the output, 10603 and 10604 are **re-read** (already loaded); 10605 and 10606 are **new**. The `unique_key` makes the re-read rows replace, not duplicate.\"", "Content otherwise passed: is_incremental decision chain, strategy grid (merge PG15+/dbt 1.6+, delete+insert PG default with unique_key) correct; delete+insert and GREATEST examples re-derived by hand (3 rows); simulation stand-in labelled in outputNote.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean.", "HX2 re-check: walkthrough lines [7, 8] text starts 'Oldest first, at most 5 rows. In the output, '; code lines 7-8 are ORDER BY order_date / LIMIT 5; 10603/10604 <= 1998-06-30 re-read, 10605/10606 new, matches output table. Rest unchanged. Vitest note:dbt-incremental-models green. Prior DOM/static/PDF JSON clean (de-note-03-fix-*.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: full build once, small batches after",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Incremental model", md: "`materialized='incremental'`. The **first run** (or `--full-refresh`) creates the table from the whole query. **Later runs**: `is_incremental()` is true, your filter limits the query to new rows, and dbt inserts or merges them into the existing table `{{ this }}`." },
        {
          type: "comparison",
          title: "Full rebuild vs incremental, every hour",
          columns: [{ title: "Full rebuild (table)" }, { title: "Incremental" }],
          rows: [
            { label: "Rows read per run", cells: ["the whole history", "new or changed rows only"], verdict: "good" },
            { label: "Cost on a billion-row fact", cells: ["slow and expensive", "small"], verdict: "good" },
            { label: "Complexity", cells: ["none", "filter, key, late data, schema changes"], verdict: "bad" },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: the cost lever that is easy to get wrong",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "The main lever for **cost and runtime** on large event and fact tables, and a top interview topic." },
        { type: "bullets", style: "cross", tone: "warning", items: ["**Late-arriving data** skipped forever.", "**Duplicates** when rows are re-read.", "**Schema changes** that old rows never get."] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the check, the temp table, the strategy",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "When is_incremental() is true",
            desc: "is_incremental() returns true only when all four hold: the target exists, it is a table, the model is materialized incremental, and --full-refresh was not passed. If any fails, the full query runs.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "ex", label: "target exists?", shape: "diamond" },
              { id: "tb", label: "it is a table?", shape: "diamond" },
              { id: "inc", label: "model incremental?", shape: "diamond" },
              { id: "fr", label: "--full-refresh?", shape: "diamond" },
              { id: "yes", label: "true: filtered batch", tone: "result" },
              { id: "no", label: "false: full query", tone: "warning" },
            ],
            edges: [
              { from: "ex", to: "tb", label: "yes" },
              { from: "tb", to: "inc", label: "yes" },
              { from: "inc", to: "fr", label: "yes" },
              { from: "fr", to: "yes", label: "not passed" },
              { from: "ex", to: "no", label: "no (first run)" },
              { from: "tb", to: "no", label: "no (a view)" },
              { from: "inc", to: "no", label: "no" },
              { from: "fr", to: "no", label: "passed" },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "1. Run the filtered query into a temp table.", md: "e.g. `fct_orders__dbt_tmp`." },
            { title: "2. Apply the incremental strategy.", md: "See the grid below.", tone: "definition" },
            { title: "3. `on_schema_change` handles changed columns.", md: "`ignore` (default), `append_new_columns`, `sync_all_columns`, `fail`." },
          ],
        },
        {
          type: "comparison",
          title: "Incremental strategies",
          columns: [{ title: "What it does" }, { title: "Key / where" }],
          rows: [
            { label: "`append`", cells: ["insert all rows", "no `unique_key`"] },
            { label: "`merge`", cells: ["match on `unique_key`, update matches, insert the rest", "default on Snowflake, BigQuery, Databricks; PostgreSQL 15+ in dbt 1.6+"] },
            { label: "`delete+insert`", cells: ["delete target rows whose key is in the batch, then insert", "default on PostgreSQL when `unique_key` is set"] },
            { label: "`insert_overwrite`", cells: ["replace whole partitions", "BigQuery, Spark"] },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: config, the is_incremental() filter, commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "{{ config(\n    materialized         = 'incremental',\n    unique_key           = 'order_id',\n    incremental_strategy = 'delete+insert',\n    on_schema_change     = 'append_new_columns'\n) }}\n\nselect\n    order_id,\n    customer_id,\n    order_date,\n    shipped_date,\n    freight\nfrom {{ ref('stg_orders') }}\n\n{% if is_incremental() %}\n  -- 3-day lookback for late-arriving rows; unique_key removes duplicates\n  where order_date >= (select max(order_date) - interval '3 days' from {{ this }})\n{% endif %}",
          annotations: [
            { line: 3, note: "Identifies a row: re-read rows **replace**, not duplicate.", tone: "definition" },
            { line: 4, note: "Delete matching keys, then insert." },
            { line: 5, note: "New columns are added to the table." },
            { line: 16, note: "Only on incremental runs: the first run has no `{{ this }}`.", tone: "warning" },
            { line: 18, note: "`{{ this }}` = the existing target. 3-day **lookback** for late rows.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "Composite key.",
          code: "models:\n  - name: fct_order_lines\n    config:\n      materialized: incremental\n      unique_key: [order_id, product_id]",
          annotations: [{ line: 5, note: "A list: the row is identified by both columns." }],
        },
        {
          type: "code", lang: "text",
          code: "dbt run --select fct_orders                 # incremental run\ndbt run --select fct_orders --full-refresh  # rebuild from scratch",
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: the filtered batch, then delete+insert",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "The printed note simulates an incremental run: a CTE `this_table` plays the existing target, holding orders up to 1998-06-30. Below, its query runs on a **6-row sample** written for this sheet." },
        {
          type: "example",
          example: {
            title: "Which rows does the 3-day lookback re-read?",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: "WITH this_table AS (\n  SELECT * FROM orders WHERE order_date <= DATE '1998-06-30'\n)\nSELECT order_id, customer_id, order_date, freight\nFROM orders\nWHERE order_date >= (SELECT MAX(order_date) - INTERVAL '3 days' FROM this_table)\nORDER BY order_date\nLIMIT 5;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "customer_id", "order_date", "freight"],
              rows: [["10603", "OCEAN", "1998-06-28", "18.75"], ["10604", "ANATR", "1998-06-30", "9.10"], ["10605", "GROSR", "1998-07-01", "44.00"], ["10606", "FRANK", "1998-07-02", "27.30"]],
            },
            walkthrough: [
              { lines: [1, 3], md: "`this_table` stands in for `{{ this }}`: the target already holds orders up to 1998-06-30." },
              { lines: [6, 6], md: "Max order_date in the target is 1998-06-30, so the batch starts at **1998-06-27**." },
              { lines: [7, 8], md: "Oldest first, at most 5 rows. In the output, 10603 and 10604 are **re-read** (already loaded); 10605 and 10606 are **new**. The `unique_key` makes the re-read rows replace, not duplicate." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Order 10602 (1998-06-26) was **shipped on 1998-07-02**, after it was loaded, but its `order_date` is before the lookback: this filter never sees that change." },
        {
          type: "code", lang: "text",
          caption: "What a `delete+insert` run then issues, roughly (as printed in the note).",
          code: "delete from analytics.fct_orders\nwhere order_id in (select order_id from fct_orders__dbt_tmp);\n\ninsert into analytics.fct_orders (order_id, customer_id, order_date, shipped_date, freight)\nselect order_id, customer_id, order_date, shipped_date, freight\nfrom fct_orders__dbt_tmp;",
          annotations: [
            { line: 2, note: "Keys in the batch are removed from the target first.", tone: "warning" },
            { line: 4, note: "Then the whole batch is inserted.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "delete+insert replaces a re-read row",
            lang: "sql",
            setup: "CREATE TABLE fct_orders (order_id int PRIMARY KEY, customer_id text, order_date date, shipped_date date, freight numeric(8,2));\nINSERT INTO fct_orders VALUES\n (10603, 'OCEAN', '1998-06-28', NULL, 18.75),\n (10604, 'ANATR', '1998-06-30', NULL, 9.10);\nCREATE TABLE fct_orders__dbt_tmp (order_id int, customer_id text, order_date date, shipped_date date, freight numeric(8,2));\nINSERT INTO fct_orders__dbt_tmp VALUES\n (10604, 'ANATR', '1998-06-30', '1998-07-03', 9.10),\n (10605, 'GROSR', '1998-07-01', '1998-07-03', 44.00);",
            code: "delete from fct_orders\nwhere order_id in (select order_id from fct_orders__dbt_tmp);\n\ninsert into fct_orders (order_id, customer_id, order_date, shipped_date, freight)\nselect order_id, customer_id, order_date, shipped_date, freight\nfrom fct_orders__dbt_tmp;\n\nselect order_id, customer_id, shipped_date, freight\nfrom fct_orders\norder by order_id;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "customer_id", "shipped_date", "freight"],
              rows: [["10603", "OCEAN", null, "18.75"], ["10604", "ANATR", "1998-07-03", "9.10"], ["10605", "GROSR", "1998-07-03", "44.00"]],
            },
            walkthrough: [
              { lines: [1, 2], md: "10604 is in the batch, so its old row (no ship date) is deleted." },
              { lines: [4, 6], md: "The batch goes in: 10604 with its new ship date, and new order 10605." },
              { lines: [8, 10], md: "Still **one row per order_id**: 10604 was replaced, not duplicated." },
            ],
            outputNote: "The printed statements without the `analytics.` schema, on tables written for this sheet; dbt itself does not run here.",
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "shipped_date"], rows: [[10603, null], [10604, null]], caption: "target before" },
            { type: "table", columns: ["order_id", "shipped_date"], rows: [[10604, "1998-07-03"], [10605, "1998-07-03"]], caption: "batch (__dbt_tmp)", tone: "definition" },
          ],
          op: "delete keys in batch, insert batch",
          opLang: "text",
          output: { type: "table", columns: ["order_id", "shipped_date"], rows: [[10603, null], [10604, "1998-07-03"], [10605, "1998-07-03"]], caption: "target after", highlightRows: [1, 2], tone: "result" },
          caption: "Values from the executed example above.",
        },
        { type: "prose", md: "When rows change after insert, filter on an `updated_at`-style column. Northwind's `shipped_date` is filled after the order, so the printed note's filter includes it:" },
        {
          type: "example",
          example: {
            title: "Filter on the latest activity date",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: "WITH this_table AS (\n  SELECT * FROM orders WHERE order_date <= DATE '1998-06-30'\n)\nSELECT COUNT(*) AS rows_to_process\nFROM orders\nWHERE GREATEST(order_date, COALESCE(shipped_date, order_date))\n      >= (SELECT MAX(GREATEST(order_date, COALESCE(shipped_date, order_date))) FROM this_table);",
            run: "pglite",
            output: { kind: "table", columns: ["rows_to_process"], rows: [["3"]] },
            walkthrough: [
              { lines: [6, 6], md: "A row's latest activity: its ship date if set, else its order date." },
              { lines: [7, 7], md: "The target's latest activity is 1998-07-02 (order 10602's ship date)." },
              { lines: [4, 4], md: "3 rows qualify: 10602 (shipped 07-02), 10605 (shipped 07-03), 10606 (ordered 07-02). The late ship of 10602 is now caught." },
            ],
            outputNote: "Same 6-row sample. In this simulation `this_table` already carries current ship dates, so the cut-off is a teaching stand-in for the real target's max.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: two paths into fct_orders",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Full build or filtered batch",
            desc: "stg_orders goes to the is_incremental check. If no, a full select creates the table fct_orders. If yes, a filtered select of new rows goes to a temp table, then merge or delete+insert on unique_key into fct_orders.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "stg", label: "stg_orders" },
              { id: "check", label: "is_incremental check", shape: "diamond" },
              { id: "full", label: "full select", sub: "creates table" },
              { id: "filt", label: "filtered select", sub: "new rows" },
              { id: "tmp", label: "temp table", shape: "db" },
              { id: "merge", label: "merge or delete+insert", sub: "on unique_key", tone: "definition" },
              { id: "target", label: "fct_orders", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "stg", to: "check" },
              { from: "check", to: "full", label: "no" },
              { from: "check", to: "filt", label: "yes" },
              { from: "filt", to: "tmp" },
              { from: "tmp", to: "merge" },
              { from: "full", to: "target" },
              { from: "merge", to: "target" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: hourly runs, weekly full refresh",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "A week of fct_orders",
            desc: "Every hour dbt build --select fct_orders runs incrementally, with a unique test on order_id. Once a week a --full-refresh (or a wider lookback) fixes any drift.",
            provenance: "conceptual",
            nodes: [
              { id: "h1", label: "hourly build", sub: "incremental batch" },
              { id: "t", label: "unique test", sub: "on order_id", tone: "definition" },
              { id: "w", label: "weekly", sub: "--full-refresh", tone: "result" },
            ],
            edges: [
              { from: "h1", to: "t", label: "every run" },
              { from: "t", to: "w", label: "drift fixed weekly" },
            ],
            caption: "If the strategy or key is wrong, the `unique` test shows **duplicates immediately**.",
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
          left: { title: "Strict filter, no key", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "where order_date > (select max(order_date) from {{ this }})" }, { type: "prose", md: "Rows arriving late, older than the max, are **skipped forever**." }] },
          right: { title: "Lookback + unique_key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "where order_date >= (select max(order_date) - interval '3 days' from {{ this }})" }, { type: "prose", md: "Re-read rows **replace**; nothing is duplicated." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "No `unique_key` with a lookback: **duplicates**.",
            "Filtering on a column that does **not change** when the row changes.",
            "Using `{{ this }}` outside `is_incremental()`: on the first run the table does not exist.",
            "Making **small tables** incremental: not worth it under a few million rows.",
            "Window functions over the whole history: the batch only sees **new rows**.",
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
            "Index or cluster the target on `unique_key` and the filter column.",
            "Prefer `merge` or `delete+insert` with a key; `append` only for **immutable events**.",
            "Keep the lookback as **small** as the data allows.",
            "Plan periodic full refreshes; protect huge tables with `full_refresh: false`.",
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
        "How does an incremental model work in dbt?",
        "What is unique_key for?",
        "How do you handle late-arriving data?",
        "When is is_incremental() false?",
        "What does on_schema_change do?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does `is_incremental()` return on the first run?", md: "**False**: the target does not exist yet, so the full query runs." },
            { title: "Rows arrive two days late; the filter is `>` max. What breaks?", md: "Late rows older than the max are skipped forever. Use a **lookback** (`>= max - interval '3 days'`) plus a `unique_key`." },
            { title: "A new column shows NULL on old rows. Why?", md: "Only new batches compute it. `append_new_columns` adds the column but does **not backfill**; `--full-refresh` fills history." },
            { title: "How does an incremental model work?", md: "Full build once; then `is_incremental()` is true, a WHERE filter picks new rows, and dbt merges or inserts them by strategy and `unique_key`." },
            { title: "What is `unique_key` for?", md: "It identifies a row so dbt updates or replaces instead of appending duplicates. It enables merge and delete+insert." },
            { title: "How do you handle late-arriving data?", md: "Reprocess a lookback window, let `unique_key` replace re-read rows, and full-refresh periodically." },
            { title: "When is `is_incremental()` false?", md: "No table yet, the relation is a view, `--full-refresh` passed, or the model is not incremental." },
            { title: "What does `on_schema_change` do?", md: "Decides what happens when columns differ: ignore, append new columns, sync all columns, or fail." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`materialized='incremental'` + `{% if is_incremental() %}` filter.",
    "`{{ this }}` = existing target table.",
    "`unique_key` for merge / delete+insert; none for append.",
    "Lookback window for late data.",
    "`--full-refresh` rebuilds; `on_schema_change` handles new columns.",
    "Test `unique` on the key.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 6, reason: "Mermaid flowchart source; redrawn natively as the full-or-batch diagram in section 6 with the same nodes and edges." }],
});
