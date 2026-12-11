# C3 stage 2 notes: Data Engineering, Pandas and NumPy concept notes

Owner: Agent C3. Files: `frontend/src/site/content/klib/data-engineering/*`, `frontend/src/site/content/klib/pandas-numpy/*`.
No commits, pushes or deploys. No edits outside the two owned folders and this file. No guest edits.

## Status: CP3 complete (all 11 notes `published`)
| Note | Executed examples | Illustrative (`run:"none"`, with outputNote) | Widget |
|---|---|---|---|
| de-fundamentals | cpython (stdlib lifecycle: csv → validate → sqlite3 → query) | none | none |
| de-kafka | cpython (labelled simulation: key partitioning, range assignment, rebalance, at-least-once replay) | confluent-kafka manual-commit consumer | de-kafka-flow |
| de-data-observability | pglite (freshness / volume / null-rate monitors), cpython (pandas schema drift + distribution shift) | none | none |
| de-data-lineage | pglite (recursive-CTE impact analysis), cpython (column lineage up/downstream) | none | none |
| de-data-governance | pglite (masked view + REVOKE/GRANT checked with has_table_privilege), pglite (policy-driven retention DELETE ... RETURNING) | none | none |
| de-file-formats | cpython (CSV/JSONL type round trip + labelled row-vs-columnar simulation) | pyarrow Parquet write + footer metadata (pyarrow is not in the runner; output derived, labelled) | none |
| de-etl-vs-elt | pglite (ELT: raw text → typed → DISTINCT ON → MERGE), cpython (ETL: pandas transform then load to sqlite3) | none | de-etl-stages |
| de-batch-vs-streaming | cpython (labelled simulation: batch vs tumbling windows + watermark + late event) | Spark Structured Streaming windowed aggregation | de-batch-vs-stream |
| pandas-groupby | cpython ×2 (agg / transform / filter; named aggregation) | none | none |
| pandas-merge | cpython ×2 (inner/left/outer + indicator; validate= MergeError) | none | none |
| numpy-broadcasting | cpython ×2 (grid, column centring, np.newaxis fix; hand rule vs np.broadcast_shapes) | none | none |

Totals: 18 executed examples (6 pglite, 12 cpython) and 3 illustrative examples.

## Design choices
- The visual entry notes (etl-vs-elt, batch-vs-streaming, groupby, merge, broadcasting) link the long-form theory in `deeperReading` instead of copying it: notes etl-architecture, elt-architecture, etl-batch-processing and etl-streaming-fundamentals, Daily e120, e123, e128, d079–d082 and d063–d066, plus vn:subject:pandas/numpy and tool:data/etl.
- Visuals: DiagramSpec `architecture` (Kafka, lifecycle, Parquet layout, observability, governance, batch vs stream), `lanes` (ETL vs ELT), `sequence` (at-least-once), `timeline` (late event), `flow` (lineage, merge decision, broadcast rule). The vnotes `transform` blocks with `dataframe`/`array` operands are used for groupby, merge and broadcasting.
- No performance or benchmark numbers. The file-formats "values touched" count is a deterministic count inside a labelled simulation, not a speed claim.
- Facts checked against a real run where possible: the pandas 2.3.3 int64 vs object merge raises ValueError (verified); the MergeError text comes from a real run.

## Verification (2026-12-11)
- `npx vitest run src/test/klibExamples.test.ts`: 209 passed, 1 skipped (all subjects; every C3 example passes).
- `npx tsc -b`: exit 0.
- `TZ=UTC npx vitest run src/test/klibRegistry.test.ts`: 20 passed, 4 failed. **None of the failures involve C3 notes.** The C3 prerequisite, related and deeperReading ids, the deeperReading hrefs and the practice links all pass.
  - The id-resolution failures are C2 links (`klib:api-headers`, `klib:api-url-path-query-params`, `klib:api-client-server`, `klib:api-request-response-lifecycle`) and C1 links (`klib:sql-locks-concurrency`), which point to notes that do not exist yet.
  - B's generated index is stale (`npm run klib:index`) and the hub summary is over its size budget (23,022 B against a 16,000 B limit). The 828 vs 829 search-entry count follows from the stale index. B owns `content/klib/generated/**`, so C3 did not regenerate it.
- Python: `<repo>/.venv-daily` (Python 3.14.6, pandas 2.3.3 pinned by content/daily/requirements.txt, numpy 2.5.5). DataFrames are printed with `to_string()`, and no output has trailing whitespace inside a line.

## Open issues
- The widgets de-kafka-flow, de-etl-stages and de-batch-vs-stream are referenced in `interactive`. If D2 does not register them, the references must be removed before QA.
- The pandas outputs depend on pandas 2.3.3 formatting (`object` dtype for strings). A pandas 3.x upgrade would change `int64 -> object` to `str` in de-data-observability.
- de-file-formats: the Parquet example output is derived, not executed (pyarrow is not available in the runner). It is labelled illustrative.
