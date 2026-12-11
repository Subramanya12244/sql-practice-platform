# C1 stage 2 notes: SQL and Python concept notes

Agent C1. Owns `frontend/src/site/content/klib/sql/*` (except `sql-cte.ts`) and `frontend/src/site/content/klib/python/*`.
No guest edits; no files outside these two folders were written (plus this file).

## Status: 18 notes, all `published`

| Note | Kind | Examples pglite / cpython / none | Interactive widget |
|---|---|---|---|
| sql-logical-order | visual entry (links guide sql-order-of-execution, map execution-order) | 2 / 0 / 0 | sql-logical-order |
| sql-joins | visual entry (links notes/joins/*, map joins, d041) | 5 / 0 / 0 | sql-join |
| sql-correlated-subquery | visual entry (links correlated-subqueries, exists-not-exists, in-not-in, guides, d048) | 3 / 0 / 0 | none |
| sql-window-functions | visual entry (links over, partition-by, running-totals, guides, map, d052) | 3 / 0 / 0 | sql-window-frame |
| sql-stored-procedures-functions | gap | 4 / 0 / 0 | none |
| sql-triggers | gap | 3 / 0 / 0 | none |
| sql-locks-concurrency | gap | 2 / 0 / 1 | none |
| python-type-hints | gap | 0 / 3 / 1 | none |
| python-oop-principles | gap | 0 / 2 / 0 | none |
| python-async | gap | 0 / 3 / 0 | none |
| python-memory-management | gap | 0 / 3 / 0 | none |
| python-debugging | gap | 0 / 2 / 1 | none |
| python-decorators | visual entry (links d027) | 0 / 3 / 0 | py-decorator |
| python-generators | visual entry (links d026) | 0 / 3 / 0 | py-generator |
| python-context-managers | visual entry (links d027) | 0 / 3 / 0 | none |

Totals: 22 PGlite-verified, 22 CPython-verified, 3 illustrative (`run:"none"` with outputNote).

Every note has at least one real diagram (DiagramSpec flow/sequence/conceptmap with steps, or vnotes table/transform/trace blocks
filled from real runs), 3+ mistakes or 2+ where fewer are meaningful, 4 interview Q&As (3 minimum), practice links with real slugs.

## Verification (2026-12-11, final)

- `npx vitest run src/test/klibExamples.test.ts`: 292 passed, 1 skipped (whole library, all agents' notes).
- `npx tsc -b`: exit 0.
- `npx vitest run src/test/klibRegistry.test.ts`: 24/24 passed (ids, hrefs, forward links, practice refs).
- `npm run check:klib-index`: generated index current (includes all 18 C1 notes).
- `TZ=UTC npx vitest run klibDiagrams klibSheet klibToVisualNote klibContext klibSearch`: 5 files, 55/55 passed (they glob every note).
- `npm run lint`: no findings in `content/klib/sql` or `content/klib/python`.

## Illustrative-only examples (never executed, labelled with outputNote)

1. `sql-locks-concurrency` ex. 3: two-session deadlock (PGlite has one connection). Error text and SQLSTATE 40P01 are PostgreSQL's documented behaviour.
2. `python-type-hints` ex. 4: mypy report (mypy not installed; stdlib only). Message format follows mypy's documented format.
3. `python-debugging` ex. 3: interactive pdb session via `breakpoint()` (needs a terminal). Stop position documented for 3.12 vs 3.13+.

## Decisions

- `covers.learningTopics` uses the full TopicId form of `lib/learning/topics.ts` (`sql:window-functions`, `python:advanced`), which E's resolver keys on (`topicOfSql()` gives `sql:<topic>`). The lead's `sql-cte.ts` uses the bare slug `cte`; **lead: align one way**.
- PGlite runs a multi-statement string as one implicit transaction, so a procedure that COMMITs cannot be created and called in the same `code` ("invalid transaction termination", verified). In `sql-stored-procedures-functions` ex. 4 the procedure is created in `setup` and `code` is the single `CALL`; the walkthrough says so.
- SQL error messages quoted in mistakes (`column "x" does not exist`, `aggregate functions are not allowed in WHERE`, `window functions are not allowed in WHERE`, `more than one row returned by a subquery used as an expression`, `… is a procedure`, `invalid transaction termination`, `column reference "order_id" is ambiguous`) were each reproduced in PGlite.
- Window examples use explicit tie-breakers in `OVER (ORDER BY …)` so ROW_NUMBER and ROWS frames are deterministic (an earlier draft without them showed peer order changing).
- Python examples avoid version-sensitive output: no traceback carets (frames printed via `traceback.extract_tb`), no id()/refcount numbers (refcounting shown with `weakref.finalize`, GC with `gc.disable()` + `gc.collect()`), no timings (asyncio blocking demo uses a `threading.Event` with a timeout instead of measuring time; the gather demo relies on 0.1 s gaps between sleeps for its finishing order). ABC TypeError text is checked by substring, not printed, because its wording changed across versions.
- Harness interpreter is `.venv-daily` = Python 3.14.6. Notes state 3.12+ semantics and call out 3.14 differences where they matter (lazy annotations, PEP 649/749; inlined comprehensions in tracebacks since 3.12).
- Visual entry notes are short and link the long-form theory in `deeperReading`; no text copied from notes, guides or Daily lessons.

## Could not verify

- mypy output wording (illustrative, see above).
- pdb session transcript (illustrative).
- Two-session lock behaviour (blocking, deadlock victim choice, 40001 under REPEATABLE READ): stated from PostgreSQL 18 documentation, not executed.
- Widget references (`sql-logical-order`, `sql-join`, `sql-window-frame`, `py-decorator`, `py-generator`): all five ids are present in the D2 widget registry (grep, 2026-12-11); rendering not checked by C1.
- `python-async` ex. 1 finishing order depends on asyncio timers with 0.1 s gaps; robust in practice but timing-based.
