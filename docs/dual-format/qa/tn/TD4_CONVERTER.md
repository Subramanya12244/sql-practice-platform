# TD4 converter report: de-note-04 (round TN, 2026-12-19)

Converter TD4 (resumed session). Batch de-note-04 has 14 Data Engineering theory notes. All 14 files are in
`frontend/src/site/content/handwritten/note/`. Each has `author: "TD4"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`.
No commit, push, deploy, screenshot, image, Playwright run, preview build, `klib:index`, `dual:status` or full-suite run.

## Resume
- An earlier TD4 session wrote the first 9 notes, from etl-data-validation to etl-retries. All 9 passed their gate on resume (106 tests), so they were kept.
- After the static check, two of them had label lines over 24 characters. Both were fixed:
  - etl-idempotency: the trigger node sub `schedule, retry, backfill` became `run, retry or backfill`.
  - etl-pipeline-monitoring: the collect node sub became `run and data metrics`, and the full metric list moved to the caption. The compare node sub became `SLA, thresholds, history`.
- This session converted the other 5 notes: etl-streaming-fundamentals, etl-transformation, spark-actions, spark-aggregations and spark-architecture.
- The streaming generator script was already drafted. One outputNote was wrong: it said order 10270 is dated before 10251, but 10270 is 1996-08-01 and 10251 is 1996-07-30. The note now compares 10270 with 10252, which is the correct pair.
- Generator scripts are in `/private/tmp/claude-501/s/307459877796/scratchpad/TD4/` (`n01`–`n14`, `gen.py`).

## Checks run (real output)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<14 ids>)( |$)"`: **160 passed**, 0 failed. This includes every pglite and cpython output match.
- `-t "note:(etl|dbt)"`: **274 passed**, 0 failed. My notes do not clash with TD3's dbt/ETL notes in the shared PGlite database.
- `TN_LABEL=de-note-04 TN_IDS=<14 ids> npx vitest run src/test/dualQaStaticTn.test.ts`: **15 passed**. It found 0 broken references, 0 label lines over 24 characters and 0 crowded diagrams (`qa/tn/de-note-04-static.json`).
- `npx tsc -b`: exit 0.
- The PDF check was not run. It is the reviewer's run.

## Per note
- Every note has 9 sections and keeps all source code verbatim except Mermaid.
- Each Mermaid block is redrawn natively and listed in `omittedCode`.
- "Quick revision" becomes the takeaways card and is listed in `omitted`.
- "Visual" counts diagram, flow, transform, dataframe, table, comparison and compare blocks.

| Note | Visual | Code kept | Source examples run | New examples |
|---|---|---|---|---|
| etl-data-validation | 6 | 5/6 | pglite ×2, cpython | none |
| etl-error-handling | 4 | 4/5 | pglite, cpython | none |
| etl-extraction | 5 | 5/6 | pglite, cpython | none |
| etl-full-load | 7 | 3/4 | pglite, cpython | pglite |
| etl-idempotency | 4 | 4/5 | pglite ×2, cpython | pglite |
| etl-incremental-load | 4 | 3/4 | pglite, cpython | cpython |
| etl-loading | 4 | 6/7 | pglite ×2, cpython | none |
| etl-pipeline-monitoring | 3 | 5/6 | pglite ×2, cpython | none |
| etl-retries | 4 | 4/5 | pglite, cpython | cpython |
| etl-streaming-fundamentals | 5 | 3/4 | pglite (date_bin), cpython | none; dataframe of the watermark state after each event, captured by running |
| etl-transformation | 4 | 5/6 | pglite ×2, cpython | pglite: fan-out, freight summed before and after the join |
| spark-actions | 5 | 4/5 | cpython (pandas analogy) | cpython: ToyFrame that counts source scans, uncached and cached |
| spark-aggregations | 7 | 2/3 | cpython (pandas) | cpython: partial-aggregation simulation; pglite: running total and row_number |
| spark-architecture | 6 | 3/5 | none (all PySpark or shell) | cpython: cut a plan into stages and count tasks |

## PySpark and shell
- PySpark code is shown in `code` blocks with the caption "Not executed here: no Spark in this environment".
- The spark-submit command is shown as `lang: "text"`.
- No Spark output is presented as executed.
- The toy Python simulations say they are **not Spark**.

## Source issues
- etl-transformation: `pd.read_csv` already reads `n/a` as NaN, because it is a pandas default missing-value marker. On the sample data, `to_numeric(errors="coerce")` therefore changes nothing. This is not wrong. The note explains it in the transform caption.
- No other factual errors were found in the 5 new sources.

## Points for QA
- **etl-transformation:**
  - The SQL stand-in uses 8 real Northwind orders (10248–10255).
  - It has dirt added on purpose, stated in the outputNote: HANAR country `' brazil '`, RICSU `'switzerland'`, and a NULL `employee_id` on 10253.
  - The table names `orders`, `customers` and `order_details` come from the verbatim source code, as in the other TD4 ETL notes.
  - The setup starts with `DROP TABLE IF EXISTS … CASCADE`.
- **spark-aggregations:** the new SQL example uses the note-unique table `sparkagg_orders`.
- **spark-architecture:**
  - The cluster diagram draws the worker nodes as group frames.
  - The Mermaid path cm → worker → executor becomes a single cm → executor "launch" edge.
  - The sequence diagram has a dashed "retry" edge. Check the direction of the return edges in the sequence diagrams of spark-actions and spark-architecture.
- **Practical scenarios:** the figures (40 → 6 min; hundreds of GB → MBs) are labelled "as described in the note's scenario; not measured here".
- **etl-streaming-fundamentals:** the per-event state table highlights rows 3 and 5 (0-based), the out-of-order event and the late event.
