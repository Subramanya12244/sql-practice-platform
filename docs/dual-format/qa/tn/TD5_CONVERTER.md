# TD5 converter report: batch de-note-05 (round TN, 2026-12-19)

Converter TD5 (resumed session). 14 DE theory notes, all `author: "TD5"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`. No commit, push or deploy. No screenshots, Playwright, preview builds, `klib:index` or `dual:status`.

## Resume
An earlier TD5 session wrote the first 10 notes (spark-caching to spark-shuffling) and ended without a report. All 10 passed their gate on resume, so they were kept unchanged. This session converted the 4 missing notes: spark-sql, spark-transformations, dwh-architecture and dwh-data-marts.

## Gates (run 2026-12-19)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(…14 refs…)"`: **102 passed**, 0 failed. Every note was hit (6 to 12 tests each), and every pglite and cpython example executed and matched its stated output.
- Static check `TN_LABEL=de-note-05 TN_IDS=note/… npx vitest run src/test/dualQaStaticTn.test.ts`: 15 passed. `qa/tn/de-note-05-static.json` has 0 broken references, 0 long label lines and 0 crowded diagrams for all 14 notes.
- `npx tsc -b`: exit 0, no errors.
- Not run, as the protocol says: the PDF check (`dualQaPdfTn`), the DOM scan (done by the lead) and the full suite.

## Per note
"Diagrams" counts drawn diagrams. "Visual" counts all visual blocks. "Code" is printed fenced blocks reproduced verbatim out of the total. Every note omits `Quick revision` (it becomes the takeaways card) and lists its Mermaid block(s) in `omittedCode` (redrawn natively).

| Note | Sections | Diagrams | Visual | Code | New examples | Session |
|---|---|---|---|---|---|---|
| spark-caching | 9 | 3 | 7 | 2/3 | none | earlier |
| spark-dataframes | 9 | 3 | 7 | 3/4 | none | earlier |
| spark-distributed-computing | 9 | 3 | 5 | 2/3 | 1 cpython | earlier |
| spark-driver-executors | 9 | 2 | 5 | 3/4 | none | earlier |
| spark-joins | 9 | 5 | 9 | 3/5 | none (2 Mermaid omitted) | earlier |
| spark-lazy-evaluation | 9 | 4 | 7 | 2/3 | none | earlier |
| spark-partitioning | 9 | 4 | 8 | 3/4 | none | earlier |
| spark-performance | 8 | 4 | 6 | 3/4 | none | earlier |
| spark-rdd | 9 | 5 | 8 | 4/5 | none | earlier |
| spark-shuffling | 9 | 5 | 7 | 2/3 | none | earlier |
| spark-sql | 9 | 4 | 7 | 3/4 | 2 pglite | this |
| spark-transformations | 9 | 6 | 9 | 2/3 | 1 cpython (the printed pandas block) | this |
| dwh-architecture | 9 | 4 | 6 | 3/4 | 2 pglite | this |
| dwh-data-marts | 9 | 4 | 5 | 3/4 | 3 pglite | this |

Source hashes: spark-sql `46e1c6d3f471`, spark-transformations `705e8879c684`, dwh-architecture `b415ef5a01dc`, dwh-data-marts `16d4512df107`.

## Execution and provenance (the 4 new notes)
- No PySpark here. Every Spark block is a `code` block whose caption says it was not run. No Spark output or plan is presented as executed.
- spark-transformations: the printed pandas block is a `cpython` example, run with `.venv-daily/bin/python -I`. It is labelled a pandas analogue. The transform block's values come from that run.
- PGlite examples use prefixed tables (`ssql_`, `dwa_`, `dm_`), and every setup starts with `DROP … IF EXISTS` for every table, temp table and materialized view it creates. Each setup was rerun twice on one database in scratch to confirm it can be repeated. The printed SQL is kept verbatim as `code` blocks; the examples change only table names, and each `outputNote` says so and marks the sample rows as made up.
- spark-sql example 2 imitates Spark 3.5's non-ANSI cast in PostgreSQL with `pg_input_is_valid` (PostgreSQL 16 and later), labelled as an imitation.
- dwh-data-marts example 1 (stale MV, then `REFRESH … CONCURRENTLY`) is new code written for this sheet, labelled as such. The printed `GRANT` line is not run, because it needs a role.

## Source issues (labelled in the notes, printed Markdown untouched)
1. **spark-sql, How it works:** the note lists "string comparison is case-sensitive" and "`QUALIFY` is not supported in 3.5" as differences from PostgreSQL. PostgreSQL also compares strings case-sensitively (default collations) and has no `QUALIFY`. The comparison grid marks both as shared and says why.
2. **spark-sql:** the defaults are those of Spark 3.5, as printed. The grid note adds that Spark 4.0 turned ANSI mode on by default, with "check your version".
3. **spark-sql, Syntax:** the DataFrame "equivalent" keeps every column of both inputs, while the SQL selects 3 columns. The caption says so.
4. **spark-transformations, Definition and interview:** narrow is defined as "each output partition depends on one input partition", but `coalesce` is listed as narrow and merges several inputs. The note states the precise rule (each input partition feeds at most one output partition) and draws a coalesce diagram for it.
5. **dwh-architecture, Practical example:** it is introduced as "three layers in one transaction", but the script has no `BEGIN`/`COMMIT`. The caption says so.

## Points for QA
- spark-sql: the claims added beyond the printed note. With no `PARTITION BY`, `RANK() OVER` moves all rows to one partition and Spark logs a warning. In Spark, ascending sorts put NULLs first; in PostgreSQL, last. Spark 4.0 turned ANSI mode on by default. The view-scope diagram has no edge from session B to A's temp view; that gap is intended.
- spark-transformations: the margin's `withColumns` (Spark 3.3+) hint. The architecture caption notes the partial aggregate in stage 1, matching exercise 2.
- dwh-data-marts: the margin says `CONCURRENTLY` refuses a never-populated MV. The walkthrough counts order 7 (not shipped, NULL) as not late.
- Diagrams to check for edge direction: spark-sql "Who can see which name" (query to view, "reads"); dwh-data-marts "One customer, two marts" (fact to dimension); the lanes diagrams in dwh-architecture and dwh-data-marts.
- The first 10 notes come from the earlier session. They pass the gate and the static check, but this session did not re-read their content. That session left no list of source issues, and none are labelled in those files.

## Not converted
None. All 14 refs exist and pass their gates.
