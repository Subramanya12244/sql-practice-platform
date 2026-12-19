# TD3 converter report: de-note-03 (round TN, 2026-12-19)

Converter TD3. Batch de-note-03: 14 Data Engineering theory notes. All 14 files were written in
`frontend/src/site/content/handwritten/note/`. Each has `author: "TD3"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`.
No commit, push, deploy, screenshot, image, Playwright run, preview build, `klib:index`, `dual:status` or full-suite run.

## Checks run (real output)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<14 ids>) "`: **144 passed**, 0 failed. This includes every pglite and cpython example output match.
- `TN_LABEL=de-note-03 TN_IDS=<14 ids> npx vitest run src/test/dualQaStaticTn.test.ts`: **15 passed**. Result: 0 broken references, 0 label lines over 24 characters, 0 diagrams over 12 nodes (`qa/tn/de-note-03-static.json`).
- `npx tsc -b`: exit 0, no output.
- The PDF check (`dualQaPdfTn.test.ts`) was not run. It belongs to the reviewer, per the protocol's "Your runs" list.

## Per note
Every note has 10 sections, and every source code block is kept verbatim except the Mermaid block. Each Mermaid block is redrawn natively with the same nodes and edges and listed in `omittedCode`. "Quick revision" is carried over verbatim as the takeaways card and listed in `omitted`. "Drawn" counts `diagram`/`flow`/`transform` blocks, including those nested in compares. "Visual" adds `comparison`/`compare`.

| Note | Drawn | Visual | Code kept | New examples (all executed unless noted) |
|---|---|---|---|---|
| dbt-documentation | 5 | 7 | 5/6 | pglite: `obj_description` after `COMMENT ON` (stands in for persist_docs) |
| dbt-fundamentals | 5 | 10 | 7/8 | pglite: printed compiled mart on a 9-row sample |
| dbt-incremental-models | 4 | 7 | 6/7 | pglite x3: printed lookback query, delete+insert, GREATEST filter (6-row sample) + transform |
| dbt-jinja | 4 | 7 | 8/9 | pglite x2: printed compiled pivot, printed dev_rows count |
| dbt-macros | 3 | 5 | 9/10 | cpython: generate_schema_name branches; pglite x2: compiled net_amount, md5 surrogate key |
| dbt-models | 4 | 8 | 8/9 | pglite x2: printed compiled fct_orders, printed LEFT JOIN check (FISSA/PARIS) |
| dbt-seeds | 3 | 5 | 7/8 | pglite: printed VALUES join + transform; cpython: pandas leading-zero inference |
| dbt-snapshots | 3 | 5 | 6/7 | pglite x2: hand-written SCD2 timestamp run; printed point-in-time join |
| dbt-sources | 3 | 4 | 6/7 | cpython: freshness thresholds; pglite x2: printed compiled select, freshness query |
| dbt-tests | 2 | 7 | 9/10 | pglite: the four printed test queries stacked with UNION ALL on planted defects |
| elt-architecture | 5 | 7 | 4/5 | pglite: printed staging/mart views; cpython: printed sqlite3 program + transform |
| etl-architecture | 4 | 5 | 4/5 | pglite: printed 3-stage SQL; cpython x2: printed ETL job, exercise-2 reject threshold |
| etl-batch-processing | 4 | 7 | 4/5 | pglite: printed monthly partition; cpython: printed chunked pandas job |
| etl-change-data-capture | 5 | 8 | 5/6 | pglite x2: printed trigger CDC, printed change-batch apply + transform; cpython: printed offset consumer |

dbt, Jinja, YAML, bash and JSON are shown as `code` blocks only, never as executed output. dbt cannot run here. Where a pglite/cpython example stands in for dbt behaviour, its `outputNote` says so. All sample tables are labelled as samples written for the sheet.

## Source issues (for SOURCE_ISSUES.md; the lead decides)
1. **dbt-macros, Practical example**: "In dbt 1.7+ the simpler option is the `grants` config". The `grants` config exists since **dbt 1.2**. The sheet says 1.2+. [minor]
2. **dbt-jinja, Syntax**: `-- password: {{ env_var('DBT_PASSWORD') }}` renders the secret into compiled SQL in `target/compiled`, because a `--` comment is SQL. The sheet keeps the code verbatim and annotates the risk. [minor]
3. **etl-change-data-capture, Syntax**: the slot is created with `pgoutput`, then `pg_logical_slot_get_changes('etl_slot', ...)` is shown "with the test_decoding plugin". That text call only works on a slot created with `test_decoding`; a `pgoutput` slot is read by a replication client. Annotated on line 4, code kept verbatim. [minor]
4. **dbt-sources, Examples**: the printed "compiled" SQL is `FROM public.customers`. With `database: northwind` in the YAML, dbt renders `"northwind"."public"."customers"`. Stated in the example's outputNote. [minor]
5. **dbt-incremental-models, Examples**: the simulation's `this_table` is current `orders` filtered by date, so it already carries later ship dates. The GREATEST cut-off is a teaching stand-in, and the sheet says so. On the site's Northwind practice DB, max order_date is 1999-01-04, so the 1998-06-30 cut-off does split the data. [note only]

Verified true: dbt-models "FISSA and PARIS appear with 0 orders" and dbt-tests "one order with a NULL employee". Both were run on `public/data/northwind.sql`.

## Points for QA
- **Temp objects in the shared PGlite.** `exampleRunners.runSql` reuses one PGlite per test file and drops non-`pg_*` schemas, so `pg_temp` objects survive between examples. Five examples create TEMP tables or functions verbatim from the source: etl-architecture, etl-batch-processing, and both etl-change-data-capture examples. Their `setup` starts with `DROP ... IF EXISTS pg_temp.<name>`, so they are rerun-safe. Their leftovers (`stg_order_lines`, `fact_order_revenue`, `monthly_sales`, `shippers_changes`, `replica_shippers`, `change_batch`, `latest`) could collide with a later example in another note that creates a TEMP object of the same name without a guard. TD4's ETL notes are the most likely. elt-architecture uses TEMP **views** on public tables, which the reset's CASCADE drops.
- **Example walkthroughs that describe output rows.** In incremental example 1 the walkthrough describes output rows on lines 7-8. In dbt-tests the walkthrough of the UNION ALL example was recounted after a fix: 1-10, 12-17, 19-27, 29-37.
- **Diagram choices to check.**
  - The snapshots run flow: a deleted key closes its version and does not insert a new one.
  - The seeds flow: `--full-refresh` is a user flag, not automatic.
  - The macros schema-name flow: `analytics_marts` is derived from the default rule, not executed. The caption says so.
  - dbt-models "zero-downtime swap": the rename steps are grouped in one transaction frame, per the source.
- **Provenance labels.** Two `timeline` diagrams are marked `provenance: "simulated"`: snapshots ALFKI and CDC two-pass. They carry values from executed examples. Everything else is `conceptual`.
- **No screenshot-only limits.** Long labels were kept at 24 characters or fewer. Nested `flow` blocks inside the elt-architecture compare (ETL vs ELT) are small, with 3 nodes each.

## Not converted
None. All 14 refs are done.
