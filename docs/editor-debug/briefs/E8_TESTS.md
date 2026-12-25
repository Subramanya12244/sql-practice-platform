# E8: test explorer + inline results

Read `COMMON.md` first. Owner brief §9.4 and §9.5, and §7.8 (exercise comparison surfaces).

## Owns
`frontend/src/site/components/editorTools/TestsTool.tsx` (replace stub), `InlineResults.tsx` (replace stub; keep the props interface, you may add optional props), new `components/editorTools/tests/*`, new `lib/testExplorer/*.ts`. Tests `src/test/editorTests*.test.tsx`, `src/test/editorInlineResults*.test.tsx`. E4 mounts your components: do not edit PracticePanel/PythonWorkspace; if you need data the context does not carry, describe the exact prop in your report and make the panel degrade gracefully without it.

## Test explorer
- Investigate how tests run today: Python `lib/tasks.ts` (`runPythonTask`, `checkTests`) and `lib/pyodide.worker.ts` tests phase; SQL grading `lib/sqlRunner.ts` `submit` → `SubmitResult` and `lib/resultCompare.ts`. Document what per-test granularity really exists.
- Python: if the tests are a single block of asserts, split per test only when the exercise's test source has separable `assert` statements or `def test_*` functions; run each as its own case in the same worker run (one program that executes each test in try/except and reports a JSON line per test behind a marker, like the tracer does) so one failure does not hide the rest. Show per test: name/assert line, pass/fail, failure message (expected vs actual from the AssertionError where present), duration. "Rerun failed" reruns only those. Do not reveal hidden test source when an exercise marks tests hidden (check data shape; if hidden, show "Hidden test N: passed/failed" only).
- SQL: checks from the last submit: result shape (columns), row set, ordering (only when required), hidden-row check (status only, never values), with the existing diff (missing/extra counts + bounded samples for visible data only) and a link "Debug this" that triggers the host's debug action when present (`ctx.actions.debug`).
- Panel UI: summary bar (N passed, M failed, duration), list with status icons + text (not colour alone), expandable details, Rerun all / Rerun failed (Python), empty state "Run the tests to see results here". Accessible list semantics, live region for the summary.
- Data flow: export a tiny store `lib/testExplorer/store.ts` (`publishTestResults(docKey, results)`, `useTestResults(docKey)`) so the host can publish results after its own run/submit; plus the Python rerun path which you run yourself via `runPython` (no attempt counting: reruns from the explorer must not count as graded attempts or submit progress; confirm by reading how attempts are recorded).

## Inline results
- Compact strip under the editor: row count (exact total vs preview), duration, column chips with types, first 5 rows in a small table with NULL chip styling, Copy (TSV) and Export CSV of the preview rows, "Open full results" (`onExpand`). Error state shows the first line of the error. Bounded rendering; no layout shift when results arrive (reserve height); keyboard reachable; works at 390 px (horizontal scroll inside the strip only).
- Tests: rendering states, NULL styling, copy/export content, bounded rows, hidden-test non-disclosure, Python per-test splitting on sample test sources (pure function), rerun-failed selection.
