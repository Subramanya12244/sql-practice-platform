# TD6 converter report: batch de-note-06 (round TN)

Converter: TD6, resumed session, 2026-12-19. Reviewer: HTD6. All 11 notes: `author: "TD6"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`. No commit, push or deploy. No screenshots, Playwright, preview builds, `klib:index`, `dual:status` or full suite.

## Gates (run at the end)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:dwh-(…11 refs…) "`: 148 passed, 0 failed.
- Static check (`TN_LABEL=de-note-06`, 11 ids): 12/12 passed; every note `broken: []`, `longLines: []`, `crowded: []`. Output: `qa/tn/de-note-06-static.json`.
- `npx tsc -b`: clean, no output.
- The PDF check (`dualQaPdfTn.test.ts`) was not run by the converter.

## Per note

| Note (`note:<ref>`) | Sections | Drawn (static) | Code kept / fenced | pglite examples | Omitted |
|---|---|---|---|---|---|
| dwh-data-modelling (earlier session; gate green, kept as is) | 10 | 3 | 3 / 4 | 2 | Quick revision (takeaways); Mermaid #2 |
| dwh-dimension-tables | 10 | 5 | 4 / 5 | 5 | Quick revision; Mermaid #3 |
| dwh-fact-tables | 10 | 3 | 4 / 5 | 4 | Quick revision; Mermaid #3 |
| dwh-historical-data | 10 | 2 | 4 / 5 | 4 | Quick revision; Mermaid #2 |
| dwh-natural-keys | 10 | 2 | 4 / 5 | 4 | Quick revision; Mermaid #3 |
| dwh-oltp-vs-olap | 10 | 3 | 4 / 5 | 3 | Quick revision; Mermaid #3 |
| dwh-partitioning | 10 | 2 | 3 / 4 | 4 | Quick revision; Mermaid #2 |
| dwh-slowly-changing-dimensions | 10 | 2 | 3 / 4 | 4 | Quick revision; Mermaid #2 |
| dwh-snowflake-schema | 10 | 5 | 3 / 4 | 3 | Quick revision; Mermaid #2 |
| dwh-star-schema | 10 | 3 | 3 / 4 | 4 | Quick revision; Mermaid #2 |
| dwh-surrogate-keys | 10 | 3 | 3 / 4 | 4 | Quick revision; Mermaid #2 |

Every printed Mermaid flowchart is redrawn natively with the same nodes and edges and listed in `omittedCode`. All printed SQL is carried verbatim in `code` blocks with "As printed" captions. Each runnable printed query is then executed as a `pglite` example on small, labelled sample rows typed into `setup`.

## Example conventions
- Example setups start with `DROP TABLE/VIEW IF EXISTS` for every table they and their code create.
- Examples never use `TEMP` objects, because the gate's schema reset does not clear `pg_temp`. Each outputNote says "without `TEMP`".
- Table names follow the printed SQL (`orders`, `dim_customer`, …) rather than note-unique names, because the examples are teaching copies of the printed queries. Two things make collisions impossible: the gate drops every user schema before each example, and the site runs `setup` "in a fresh database" (`toVisualNote.ts`). QA: flag this if the lead wants renamed tables anyway.
- Some captions state Northwind results ("On the site's Northwind data it returned …"). These come from running the printed queries against `public/data/northwind.sql` in PGlite during conversion. They are real, but the gate does not re-run them, and each caption says so.
- Some error messages are quoted, for example `cannot insert a non-DEFAULT value into column "customer_key"`, `duplicate key value violates unique constraint "ux_dim_customer_current"`, `no partition of relation "f" found for row`, `unique constraint on partitioned table must include all partitioning columns` and `relation "dim_customer" already exists`. All were produced by real PGlite runs in scratch (`/private/tmp/claude-501/s/368201077008/scratchpad/TD6/`).
- Vendor-only syntax: none in this batch. Every printed block is PostgreSQL. Fragments with placeholders (`:as_of`, `:id`, `:load_date`, `...`) are labelled in their captions as not runnable.

## Source issues (printed Markdown, not edited)
1. **dwh-historical-data**: the practical block and the as-of block both run `CREATE TEMP TABLE dim_customer`. Run in one session, the second fails with `relation "dim_customer" already exists` (verified). Also, the as-of block's table has one version per customer, so the as-of filter returns every row and does not show an as-of lookup. Both are labelled in the caption. The sheet adds a two-version SCD2 example queried as of 1997-01-01 and as of 1998-01-01.
2. **dwh-star-schema**: the printed star creates tables with `CREATE TABLE AS` and identity tables without `REFERENCES`, so it declares no foreign keys, and `dim_date` has no primary key. The ER caption says so. On Northwind the validation shows 138319.80 against 138319.70, which matches the printed "few cents" remark.
3. **dwh-fact-tables**: the printed accumulating-snapshot query has no `ORDER BY`. The example adds one so its output is stable (noted).
4. **dwh-natural-keys**: the printed composite-key query orders only by `n DESC`, so ties have no fixed order. The example adds tie-breakers (noted).
5. **dwh-slowly-changing-dimensions**: no error. The one-statement CTE example notes that inside a single statement the printed `LEFT JOIN … is_current` test would still see the old current row (same snapshot). That is why the example routes changed keys through `RETURNING`.

## Points for QA
- **dwh-fact-tables** has an added freight allocation by revenue share. Rounded shares lose a cent: 10248 gives 32.37, not 32.38. The walkthrough states this on purpose.
- **dwh-historical-data** has a timeline diagram of the ALFKI move on half-open ranges, plus an illustrative bi-temporal table (labelled illustrative).
- **dwh-partitioning** shows two real EXPLAIN plans. With the raw key, only `fact_orders_1997` is scanned. With `EXTRACT(YEAR …)`, all three partitions are scanned. The sheet keeps the printed hedge "can prevent pruning". In the boundary-routing diagram, partition nodes are labelled `_1996`, `_1997` and `_1998` (suffixes) to keep labels at 24 characters or fewer.
- **dwh-oltp-vs-olap**: the row-store versus column-store diagram uses `kind: "architecture"` because it has groups. Product names and categories in the flatten example's sample are illustrative (stated).
- **dwh-star-schema** and **dwh-surrogate-keys**: the performance claims ("star join", "integer joins are faster") carry a margin saying the print gives no figures.
- **dwh-star-schema** architecture: the print uses undirected `---` links. They are drawn as fact-to-dimension `relates` edges, and the caption says so.
- **dwh-surrogate-keys**: the history and integration diagram uses illustrative keys 1, 4, 7 and 8 (caption says illustrative).
- **Visual limitation:** diagram layout at 390 px, ER rendering and `transform` rendering (SCD note) were checked only from the specs and the static JSON. Per protocol, there are no screenshots.

## Not converted
None. All 11 refs exist and pass their gates.
