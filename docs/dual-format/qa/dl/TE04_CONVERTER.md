# TE04 converter report: daily-engineer-04 (round DL)

Converter: TE04. Batch: `daily-engineer-04`, 8 data-engineering days. Reviewer: HTE04.
Files written: `frontend/src/site/content/handwritten/day/{e118,e120,e121,e122,e123,e124,e125,e126}.ts` (no files existed at start; nothing resumed).
Every day: `author: "TE04"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`, `sourceId: "day:<ref>"`, sourceHash = sha1(source)[0:12].

## Gates (real output)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e1(18|2[0-6])"`: 74 passed.
- `TN_LABEL=daily-engineer-04 TN_IDS=day/e118,...,day/e126 npx vitest run src/test/dualQaStaticTn.test.ts`: passed. `qa/tn/daily-engineer-04-static.json`: 0 broken, 0 long lines, 0 crowded for all 8 days (5 long labels in e118, 2 in e121, 1 in e122 and 1 in e125 were shortened).
- `npx tsc -b`: exit 0, no errors. The first run flagged `shape: "doc"` on 3 plain `flow` nodes (e123 x1, e124 x2; `FlowNode` has no `doc` shape) and changed them to `note`. The same run also showed 2 errors in other agents' files (`d069.ts`, `d070.ts`: `highlight` on a `TableBlock`); they were gone by the second run.
- Not run (per brief): PDF check, klib:index, dual:status, builds, Playwright, full suite.

## Per day

| Day | Title | Sections | Drawn (static) | Visual blocks | Source code kept | New examples | Omitted |
|---|---|---|---|---|---|---|---|
| e118 | Charts for pipeline reporting | 17 | 7 | 11 | 11/11 | 1 cpython (text vs numeric sort of run numbers) | none |
| e120 | ETL versus ELT | 14 | 6 | 10 | 11/11 | 1 cpython (SQLite `CAST` never fails), 1 pglite (`NULLIF` per amount) | none |
| e121 | Modular extract and transform code | 17 | 5 | 10 | 12/12 | 1 cpython (`rows.sort()` mutates the caller's list) | none |
| e122 | Configuration and secrets | 17 | 6 | 12 | 13/13 | 2 cpython (int default vs text value; a mask for log lines) | none |
| e123 | Batch processing | 16 | 6 | 12 | 12/12 | 1 pglite (half-open vs `BETWEEN` per day) | none |
| e124 | Full loads and idempotency | 16 | 4 | 11 | 12/12 | 1 pglite (`TRUNCATE` rolled back), 1 cpython (primary key makes a rerun fail) | none |
| e125 | Incremental loading and watermarks | 16 | 5 | 10 | 12/12 | 2 cpython (id watermark misses an update; strict vs inclusive tie) | none |
| e126 | Upserts with ON CONFLICT | 15 | 5 | 11 | 11/11 | 2 pglite (`COALESCE` + `DO NOTHING`; the same guarded merge with `MERGE`) | none |

Section counts include the opening objectives section. Every `##`/`###` heading is covered by a section. "Key takeaways" became the takeaways card and is also covered by the Daily review section, as in the reference days e098 and e114. All source code blocks are reproduced verbatim (100 percent).

## Verification of source code
- Every `python run` / `python local` block was run with `./.venv-daily/bin/python -I` and compared with its printed output: all match (e118: 5 blocks incl. 4 Matplotlib `python local`; e120: 4; e121: 5; e122: 5; e123: 5; e124: 4; e125: 4; e126: 3). Captions say "Output shown in the lesson (re-run with `.venv-daily`: matches)".
- Every `sql run` block was run on PGlite (PostgreSQL 18) and matches: e120 Example 3, e124 Example 4, e125 Example 5, e126 Examples 4 and 5. Captions say "re-run on PGlite: matches".
- Syntax templates that cannot run alone are captioned as templates (e118, e121, e122, e123, e124, e125, e126 syntax blocks; e122 `psycopg` block: text only, not run, no server or `psycopg` installed). The e120 `CREATE TABLE ... AS SELECT DISTINCT ON` template and the e124 swap template were also run on PGlite with the example's data (results stated in the captions).
- Claims checked by running: SQLite `CAST('abc' AS REAL)` = 0.0 and PostgreSQL `''::numeric` raises (e120); `TRUNCATE` is transactional on PGlite (e124); the PostgreSQL errors "ON CONFLICT DO UPDATE command cannot affect row a second time" and "there is no unique or exclusion constraint matching the ON CONFLICT specification" (e126); PGlite accepts `MERGE` (e126).

## Source issues (for SOURCE_ISSUES.md, round DL)
1. **e122 Example 4 intro**: "The mask function shows the last two characters at most", but the example code has no mask function (only the `Secret` wrapper). The sheet says so in the output caption and adds a runnable `mask` example in the Secrets section. [minor]
2. **e126 Example 3 intro**: "The incoming batch has two versions of order 5"; the code has three (paid 03-02, refunded 03-03, created 03-01). The "older one last" part is right. The sheet's caption states three versions. [minor]
3. **e122 Example 3 intro**: "then any `ETL_` environment variable, which wins"; the code handles only `ETL_BATCH_SIZE`. The sheet annotates "only `ETL_BATCH_SIZE` here". [minor, wording]
4. **e123 Example 5 intro**: "After each batch it commits and records progress"; progress is only the `done` counter returned at the end, nothing is logged per batch. Annotated as "Progress: rows done so far". [minor, wording]
5. **e121 Example 1**: not wrong but worth noting: the tangled function prints `tangled loaded 6` while its table holds 5 rows (order 3 is inserted twice with `INSERT OR REPLACE`). The sheet explains this in a comparison grid; the lesson does not comment on it.

## Points for QA
- e118 Example 3 caption: "in this output the legend lists the line before the bars" (as printed: `['expected volume', 'loaded', 'rejected']` although `axhline` is drawn last). Stated from the printed output only.
- e118 `array` block: the 20 patch heights are computed from `run_history()` (not printed by the lesson except `patches[0]` = 104 and `patches[10]` = 3); the caption says so. Same for the run-history table in section 2 (computed by running the lesson's function).
- e120 diagram 1 and e121 "dependencies-in" use `kind: "lanes"`; e126 uses `kind: "sequence"` for the check-then-insert race; e123 and e125 use `kind: "timeline"`. Check rendering at 390 px (text evidence only).
- e124 pglite example "TRUNCATE inside a transaction rolls back": only the last result (`after_rollback = 3`) is checked by the gate; the walkthrough states the `inside` count was 0 on PGlite (observed while authoring, not shown as output).
- e126 `MERGE` example has `run: "pglite"` plus an `outputNote` (context only; the output is executed and verified).
- e122 cpython example removes `ETL_RETRIES` from the environment before reading it, so the gate's output does not depend on the caller's environment.
- e125 `er` block has no relations (etl_state is unrelated to orders_clean by design).

## Not converted
Nothing. All 8 days are converted and gate-green.
