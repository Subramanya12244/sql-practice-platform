# HTD4 review report: de-note-04 (round TN, 2026-12-19)

Reviewer HTD4. Batch de-note-04, author TD4, 14 Data Engineering theory notes. No screenshots, images, browser, Playwright, preview build, `klib:index`, `dual:status` or full suite. No commit, push or deploy. Only the `review` and `status` fields of the 14 notes were written (quoted-key style kept).

**Result: 11 published, 3 changes-requested ([minor] content only, visual passed, status stays `review`).**

## Checks run (real output)
- `TN_LABEL=de-note-04 TN_IDS=<14 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 2 files, **30 passed**.
  - `qa/tn/de-note-04-static.json`: 0 broken references, 0 label lines over 24 characters, 0 crowded diagrams (2-5 diagrams per note).
  - `qa/tn/de-note-04-pdf.json`: 8-11 pages per note, 11 sections each. No missing headings, no missing code lines, no out-of-page text, no overlaps, no blank pages.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<14 ids>)( |$)"`: **160 passed**, both before and after the verdicts were written. `npx tsc -b`: exit 0.
- DOM JSON from the lead's run (`de-note-04-visual-{desktop,mobile}.json`), 28 entries each. A script scanned every entry for status, overflow, switcher, empty SVGs, clipping, overlaps, heading skips, h1 count, contrast and console errors: **0 issues** on both.
- Verbatim check by script: every fenced block in each printed source appears character for character in the note. The only exceptions are the Mermaid blocks, and each `omittedCode` index matches a Mermaid fence. Each redraw was compared edge by edge with its Mermaid source. All match, except the documented spark-architecture worker frames (acceptable).
- Walkthrough and annotation line numbers were checked against the code for every example.
- Outputs re-derived by hand where cheap:
  - streaming `date_bin` bins: 109.82, 229.18, 17.68, 22.94;
  - streaming per-event watermark table;
  - transformation fan-out: 431.94 vs 1432.54;
  - transformation revenues: they match Northwind (3597.90, 2490.50, …);
  - monitoring: 239 days behind;
  - retries: 62.55.
- PGlite version claim in etl-loading verified: `select version()` = PostgreSQL 18.6 (PGlite 0.5.10).
- Python 3.14.6 `sqlite3` DDL test (see etl-full-load below).

## Per note
| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| etl-data-validation | passed | passed | published | none |
| etl-error-handling | passed | passed | published | none |
| etl-extraction | passed | passed | published | none |
| etl-full-load | changes-requested | passed | review | [minor] false atomicity claim, below |
| etl-idempotency | changes-requested | passed | review | [minor] misleading walkthrough, below |
| etl-incremental-load | passed | passed | published | none |
| etl-loading | passed | passed | published | PG18 claim verified |
| etl-pipeline-monitoring | passed | passed | published | none |
| etl-retries | passed | passed | published | none |
| etl-streaming-fundamentals | passed | passed | published | none |
| etl-transformation | passed | passed | published | converter QA points all hold |
| spark-actions | passed | passed | published | sequence return edges correct |
| spark-aggregations | passed | passed | published | none |
| spark-architecture | changes-requested | passed | review | [minor] Mesos status, below |

## Defects (section / block | wrong | right)
1. **etl-full-load** [minor]
   - Where: practical / example "Full load with a validation gate, pandas and SQLite", walkthrough step 4 (code lines 14-16), `etl-full-load.ts:482`.
   - Wrong: "`with conn:` commits the drop and rename together, or rolls both back."
   - Right: "Swap: drop the old target, then rename the new copy into place. Caution: Python's `sqlite3` does not open a transaction before DDL, so `with conn:` does **not** make these two statements atomic here; in PostgreSQL wrap them in `BEGIN ... COMMIT`, as in Option 2."
   - Evidence: on `.venv-daily` Python 3.14.6, `conn.in_transaction` is False after `DROP TABLE` inside `with conn:`. An exception raised before the rename leaves the old table dropped.
2. **etl-idempotency** [minor]
   - Where: examples / example "A processed-batch ledger", walkthrough step 2 (code lines 4-5), `etl-idempotency.ts:352`.
   - Wrong: "Before working, the job asks: is this batch already in the ledger? `true` means skip."
   - Right: "This check runs **after** the claim on line 2, so it returns `true` even on the first run: here it only confirms the batch is recorded. To decide whether to skip, check **before** claiming, or use the `RETURNING` row count as in 'Claiming the same batch twice' above (0 rows = skip)."
3. **spark-architecture** [minor]
   - Where: big-idea / glossary "Cluster manager", `spark-architecture.ts:36`.
   - Wrong: "(Mesos is deprecated)"
   - Right: "(Mesos was deprecated in Spark 3.2 and removed in Spark 4.0)"

## Source issues for SOURCE_ISSUES.md (lead)
- `notes/etl/etl-full-load.md:92` calls the Python example an "atomic swap". With `sqlite3` legacy transaction control, DDL is not atomic under `with conn:`.
- `notes/etl/etl-idempotency.md:84` says "the second claim of the same batch returns no row". The printed SQL claims only once and then checks `EXISTS`, which is always true.
- `notes/spark/spark-architecture.md:25` says "Mesos is deprecated". Mesos support was removed in Spark 4.0.
- Converter's etl-transformation note (`n/a` is already NaN in `read_csv`): confirmed. The note explains it correctly.

## Converter points checked
- PySpark and shell:
  - all Spark and `spark-submit` blocks are code-only with "Not executed here" captions, and none shows output;
  - toy simulations (ToyFrame, partial aggregation, stage cut) are labelled "not Spark";
  - the scenario figures (40 to 6 min; hundreds of GB to MBs) are labelled "not measured here".
- No block in the batch uses `run: "none"`; non-runnable code is shown as plain `code` blocks, which meets the same rule.
- spark-actions and spark-architecture sequence diagrams: return edges run executors to driver/TaskScheduler; the dashed retry runs TaskScheduler to executors. Both directions are correct.
- spark-aggregations: the new SQL uses the note-unique table `sparkagg_orders`.
- etl-streaming-fundamentals:
  - highlight rows 3 and 5 are the out-of-order event (8) and the late event (4);
  - the 10270/10252 dates are correct.

## Limitations
- No screenshot review (round rule). Rendering is judged only from the static, PDF and DOM JSON. Not confirmed by eye:
  - the 9-node lanes diagram (etl-streaming-fundamentals);
  - the worker group frames (spark-architecture);
  - the sequence diagrams at 390 px.
- The shared runner leaks temp tables between notes. This is a known lead item; the gate still passes.
