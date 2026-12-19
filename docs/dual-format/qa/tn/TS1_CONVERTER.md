# TS1 converter report: batch sql-note-01 (round TN, 2026-12-19)

All 13 notes written to `frontend/src/site/content/handwritten/note/<ref>.ts` with `author: "TS1"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`. No screenshots, no Playwright, no preview builds, no `klib:index` or `dual:status`.

## Gates (run at the end)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "handwritten note:(<13 refs>) "`: 332 passed, 0 failed. This includes every PGlite example, all 13 notes run in one process.
- `TN_LABEL=sql-note-01 TN_IDS=<13 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 28 passed. Static: 0 broken, 0 long label lines, 0 crowded diagrams for every note. PDF: no missing headings, no missing code lines, no out-of-page text, no overlaps, no blank pages.
- `npx tsc -b`: exit 0.

## Per note
Examples are all `run: "pglite"` with self-contained setup and real output. "new" = example code not from the source.

| Note | Sections | Drawn diagrams | Visual blocks | Source code kept | Examples | Omitted |
|---|---|---|---|---|---|---|
| constraints | 13 | 5 | 8 | 9/9 | 11 (4 new) | Quick revision (takeaways) |
| database-design | 13 | 7 | 9 | 8/9 | 8 (2 new) | Quick revision; code 8 (ASCII ER sketch, redrawn as `er`) |
| date-time-functions | 11 | 5 | 7 | 9/9 | 13 (6 new) | Quick revision |
| indexes | 11 | 3 | 7 | 9/9 | 11 (4 new) | Quick revision |
| jsonb | 12 | 4 | 7 | 8/8 | 10 (4 new) | Quick revision |
| normalization | 11 | 4 | 6 | 7/7 | 7 (2 new) | Quick revision |
| primary-foreign-keys | 11 | 4 | 6 | 9/9 | 11 (5 new) | Quick revision |
| query-optimization | 12 | 3 | 6 | 10/10 | 14 (8 new) | Quick revision |
| string-functions | 11 | 3 | 6 | 9/9 | 10 (3 new) | Quick revision |
| temporary-tables | 11 | 3 | 5 | 4/4 | 6 (3 new) | Quick revision |
| transactions | 11 | 3 | 5 | 8/8 | 8 (2 new) | Quick revision |
| views | 12 | 2 | 4 | 6/6 | 8 (4 new) | Quick revision |
| avg | 10 | 2 | 3 | 8/8 | 10 (4 new) | Quick revision |

## Source issues (verified in PGlite 0.5.10 / PostgreSQL 18.6; the notes state the verified behaviour)
1. **primary-foreign-keys**, FK map and FK-index queries: `ORDER BY 1::text, 2::text` sorts by constant expressions, not by columns 1 and 2, so the rows are not sorted by name. The note keeps the printed code and explains this. It adds a correctly sorted version and a three-row proof that `ORDER BY 1::text` sorts nothing.
2. **normalization**, functional-dependency check: `HAVING COUNT(DISTINCT category_id) <= 1` on the primary key lists rows where the rule holds, which proves nothing. The note adds the violation search (`> 1`, expect zero rows) and shows the same check catching an update anomaly.
3. **date-time-functions**: "`DATE_TRUNC` returns a `timestamp`" is true for a timestamp argument only. For a `date` argument it returns `timestamptz` (verified with `pg_typeof`), displayed in the session time zone.
4. **constraints**: "`NOT VALID` (CHECK and FK only)" is outdated. PostgreSQL 18 also accepts `NOT NULL ... NOT VALID`. Also, the `contype` legend lists only p, f, c and u, but PostgreSQL 18 also lists NOT NULL constraints as `n`. Finally, the syntax template's `CHECK (price >= cost)` uses an undeclared `cost` column (the caption says so).
5. **temporary-tables**: the `ON COMMIT DROP` staging example works only inside one transaction. Run statement by statement in autocommit, the next `INSERT` fails with `relation "tmp_shippers_in" does not exist` (verified with separate `exec` calls in scratch).
6. **transactions** and **views**: `SAVEPOINT`/`ROLLBACK TO` examples need an open transaction (`SAVEPOINT can only be used in transaction blocks`). The source relies on the site wrapping examples in `BEGIN ... ROLLBACK`; the sheet's setups end with `BEGIN;` to match.
7. **database-design** and **normalization**: these examples are described as running "inside a transaction", but the printed code has no `BEGIN`. The database-design ASCII sketch also places shippers above customers; the real FK is `orders.ship_via -> shippers`.
8. **query-optimization**: the source says `NOT EXISTS` is "planned as a Hash Anti Join". On the sample data the planner chose a Nested Loop Anti Join with index probes; the note says Hash Anti Join is typical for larger inputs. The covering-index example gave a Bitmap Heap Scan, not an Index Only Scan (no `VACUUM`), which is consistent with the source's own caveat.

## Points for QA
- **Runner hazard (engine, lead only):** `runSql` drops user schemas between examples but not `pg_temp`. Temp tables therefore leak into every later example in the same vitest process, and can shadow same-named tables or appear in catalog-wide queries. Mitigations in this batch:
  - Every setup that creates temp tables, or queries the catalog across schemas, starts with `DISCARD TEMP;`.
  - New examples that create temp tables drop them at the end.
  - Verbatim source examples cannot be changed, so their temp tables still leak (distinctive names: `emails`, `promo_periods`, `dim_date`, `fact_sales`, `product_docs`, `flat`, `n_*`, `t_orders`, `t_lines`, `tmp_*`).
  - Suggestion: `DISCARD TEMP` in `runSql`.
- **jsonb display:** the runner prints jsonb as compact JSON (`18.00` shows as `18`, a jsonb string shows without quotes). The affected walkthroughs say so, and the visual example uses `::text` to show PostgreSQL's own form.
- **Plans pinned as output:** EXPLAIN outputs, including costs, are pinned to PGlite 0.5.10 / PostgreSQL 18.6 (indexes, query-optimization, views). `EXPLAIN ANALYZE` examples use `SUMMARY OFF, BUFFERS OFF` because timings change per run. The printed ANALYZE/JSON blocks stay as code with a caption saying so.
- **Unordered outputs:** some verbatim queries have no `ORDER BY` (pk "parents with no children", views "revenue = 0", string-functions "split", tmp shippers `RETURNING`). Their row order is what PGlite returned; the walkthroughs say so.
- **Diagram checks for reviewers:**
  - jsonb "Walking the document": the `tags -> t1` edge is labelled `->> 1`; the caption explains `#>> '{tags,1}'`.
  - date-time BETWEEN timeline: the edge labels mark where each filter ends.
  - query-optimization plan flow: the edges follow the rows, leaves to root.
  - transactions MVCC sequence: values are illustrative, as printed.
- **Not checkable without screenshots:** rendering of the `architecture` diagram with groups (temporary-tables), and long plan lines in output tables at 390 px. These are recorded as limitations, not failures.
