# SQL editor: pre-run check and learner error hints

Branch `feature/editor-sqlcheck`. All changes are uncommitted. Nothing was deployed.

## What it does

1. **Pre-run check.** About 800 ms after the learner stops typing, the editor checks each statement against the page's own PGlite database. It sends `PREPARE <name> AS <statement>`, then `DEALLOCATE <name>`. PREPARE parses and analyses the statement against the real catalog but never plans or executes it. It therefore finds these errors before Run:
   - unknown columns and tables (42703, 42P01);
   - grouping errors (42803);
   - wrong function arguments (42883);
   - type mismatches (42804, 22P02 on literals);
   - ambiguous columns (42702).

   Each error becomes a marker (owner `df-prepare`) on the offending token. The marker shows the raw PostgreSQL message first and the learner hint on the next line.
2. **Learner hints.** After a failed run, the results error panel shows PostgreSQL's raw message and, under it, a plain hint with the likely fix, for example "Did you mean `product_id`?" from the live catalog. The engine marker of a run carries the same hint.

## Design

- **Pure and editor-agnostic.** `lib/sqlEditor/sqlCheck.ts` decides what to check, maps positions and dedupes. It never touches Monaco or the database. The executor and the editor glue are injected.
- **Safety. A check never runs a statement and never delays a Run.**
  - **Loaded database only.** The check uses only a database that has finished loading (`browserDb.idleDb`). It never starts or waits for one.
  - **Nothing in flight.** The check is skipped while a Run, a Submit or a visualizer batch is in progress. A per-dataset counter in `withTimeout` and `runStageBatch` tracks this.
  - **Lock never waited for.** The check takes the database lock only if it is free (`sqlRunner.tryWithTxLock`). Across tabs this uses the Web Lock with `ifAvailable: true` (decision S18). In one tab it uses a pending-count check on the in-tab queue. A busy lock means the check is skipped.
  - **One statement per PREPARE.** Each PREPARE goes through the extended protocol (`query`), which refuses more than one command. A statement that the splitter got wrong therefore cannot smuggle in a second statement. A test covers this with `SELECT 1; DROP TABLE orders`.
  - **Clean up every time.** Each statement gets a unique name (`df_chk_<tab>_<n>`). It is DEALLOCATEd at once, because prepared statements outlive ROLLBACK.
  - **Failures not about the learner's SQL are ignored.** Examples: an aborted transaction left by another tab, or a restarted worker.
- **Skip rules.**
  - Only statements whose first keyword is SELECT, WITH, INSERT, UPDATE, DELETE, VALUES or MERGE are checked.
  - These are skipped: statements with `$n` parameters, half-typed statements (an unclosed string or block comment), and statements that contain a parser syntax error.
  - Checking stops at the first DDL, SET, transaction control, DO, CALL or COPY statement, or at the first SELECT INTO. PREPARE cannot see objects that these statements would create.
  - Checking continues past EXPLAIN and SHOW.
  - At most 12 statements per pass. Nothing is checked if the text is over 40,000 characters.
- **When the check runs.**
  - It runs only after a content change: never on page load, never on every keystroke.
  - A skipped check (database starting, run in flight) is retried 3 times at 1.5 s intervals. It is also retried on the next focus, and when the live catalog arrives (`setCatalog` calls `poke`).
  - Results are dropped if the text changed in the meantime.
- **Positions.** PostgreSQL reports a 1-based position counted in characters of the `PREPARE … AS …` text. `positionInStatement` subtracts the prefix and converts code points to UTF-16 offsets. A position on whitespace marks the next token. When there is no position, the check marks the single whole-word occurrence of the quoted name, otherwise the statement's first token.
- **Dedupe.**
  - When the parser (libpg-query, owner `df-parse`) has analysed the current text, it is the authority on syntax, so no PREPARE syntax error (42601) is shown.
  - PREPARE diagnostics are dropped if they overlap a parser error or sit in a statement that has a parser error. They are re-filtered whenever the parser's markers change.
  - A pre-run marker that overlaps the last run's engine marker is dropped, so each spot shows one squiggle.
- **SQLSTATE.** The PGlite worker forwards only the error message. The hint rules therefore match PostgreSQL's (fixed, English) message and carry the SQLSTATE in `code`. An in-process `err.code` is preferred when present. The worker transport was not changed.
- **Coach.** The hints extend the classifier the Coach already used (`lib/errorHelp.ts` `explainError`). After a failed run, the hint now appears once, in the results panel. `PracticePanel` no longer passes `runError` to `<Coach>`. The Coach still explains failed submits, unchanged.

## Files

| File | Change |
|---|---|
| `frontend/src/site/lib/sqlEditor/sqlCheck.ts` | New: the pure check (split, plan, positions, diagnostics, dedupe, `checkSql`) |
| `frontend/src/site/lib/prepareCheck.ts` | New: the executor on the page database (`prepareExecutor`, `prepareEach`); loaded lazily by `attach.ts` on the first check |
| `frontend/src/site/lib/errorHelp.ts` | Hints: SQLSTATE per rule, new rules (42703 qualified and INSERT/UPDATE targets, 42883 generic, 42804 ×3, 22P02, 42601 end of input, 23505, 23502, 42712, nested aggregates), "did you mean" (catalog, aliases, functions), `sqlstateOf`, `withHint`, `nearestName` |
| `frontend/src/site/lib/sqlRunner.ts` | `tryWithTxLock` (never waits); `TxLockManager.request` accepts `ifAvailable` |
| `frontend/src/site/lib/browserDb.ts` | `idleDb(dataset)` (loaded handle, nothing in flight); in-flight count around run, submit and stage batches |
| `frontend/src/site/lib/sqlEditor/languageService.ts` | Monaco glue: `watchPrepareChecks` (owner `df-prepare`), the hint in engine markers, re-filtering against `df-parse` and `df-engine` |
| `frontend/src/site/lib/sqlEditor/attach.ts` | `checkDataset` option, `session.setCheckDataset`, `poke` on a catalog change |
| `frontend/src/components/SqlEditor.tsx` | `checkDataset` prop |
| `frontend/src/site/components/PracticePanel.tsx` | Passes `checkDataset={dataset}` and `hintCatalog={catalog}`; the Coach no longer repeats the run hint |
| `frontend/src/components/ResultsPanel.tsx` | `ErrorHint` under the raw SQL error (`data-testid="sql-error-hint"`); `hintCatalog` prop |

## API for the CodeMirror adapter

```ts
import { checkSql, dedupeAgainstParser, type CheckDiagnostic, type PrepareExecutor } from "lib/sqlEditor/sqlCheck";
// lazily: const { prepareExecutor } = await import("lib/prepareCheck");
const exec: PrepareExecutor = prepareExecutor(dataset);           // null results = skipped (DB not loaded / busy)
const diags: CheckDiagnostic[] | null = await checkSql(text, exec, {
  parser: parserSyntaxRanges,      // [{from,to}] of the parser's syntax errors in this text
  parserActive: parserAnalysedThisText,
  hint: { catalog, functions },    // errorHelp ErrorContext minus sql (functions: lower-case names)
  signal,                          // abort when the text changes
});
// null → leave the current diagnostics, retry later (focus, a catalog change, a short timer). [] → clear.
// CheckDiagnostic = { from, to, severity: "error"|"warning"|"info", message, code?, raw? }; offsets are UTF-16 [from, to).
// When the parser's diagnostics change: dedupeAgainstParser(current, parserRanges, parserActive, text).
// For a run's error message: explainError(message, { catalog, sql, functions }) and withHint(message, help) from lib/errorHelp.
```

Glue rules to copy from `languageService.ts` `watchPrepareChecks`:
- debounce 800 ms after a content change;
- drop results for stale text;
- drop diagnostics that overlap the engine error of the last run;
- clear the diagnostics on dispose.

## Tests

| File | Tests | Result |
|---|---|---|
| `src/test/sqlEditorPrepareCheck.test.ts` (pure: splitting, skip rules, positions including an emoji, token mapping, dedupe, `checkSql`) | 21 | pass |
| `src/test/sqlErrorHints.test.ts` (22 SQLSTATE/message cases, scope and alias "did you mean", generic fallbacks, `nearestName`, `withHint`) | 26 | pass |
| `src/test/sqlEditorPrepareCheckPglite.test.ts` (real PGlite: 7 SQLSTATEs marked on the right token, runtime errors not raised, no mutation, no leftover prepared statements, a smuggled second statement refused, DDL stop, skip while the lock is held, skip with no database) | 8 | pass |
| `e2e/sql-editor-precheck.spec.ts` (desktop: `df-prepare` marker on `prodct_id` before Run with "Did you mean product_id?"; after Run the raw message and the hint in the results panel; the pre-run marker yields to the engine marker) | 1 | pass |

Regression runs:

- **Related vitest files:** 13 files, all pass. The files are `siteMasterCoach`, `sitePractice`, `siteExerciseFeedback`, `siteMasterSqlFailureKind`, `siteMistakes`, `siteMistakesReview`, `siteLab6Ui`, `siteLabPipeline`, `siteSqlRunnerSerial`, `sqlEditorCatalog`, `sqlEditorCompletion`, `sqlEditorMarkersBridge` and `sqlEditorShortcutFocus`.
- **e2e, desktop:** these tests pass:
  - `smoke.spec.ts` "SQL: valid query … shows the coach";
  - `sql-editor-ide.spec.ts` "engine error is marked at PostgreSQL's position";
  - `sql-editor-ide.spec.ts` "hover".

Results of `npx tsc -b`, `npm run lint` and the bundle check are recorded in the report that accompanies these notes.

## Gaps

- **SQLSTATE from the message.** The SQLSTATE is inferred from the message text, because the worker does not forward `code`. Messages that no rule knows get no hint and no code. The marker then shows only the raw message.
- **Analysis-time errors only.** Runtime errors (22012 division by zero, 21000 subquery returns several rows, 23505, 23502) cannot be found before Run, because PREPARE does not execute. They get hints after a run only.
- **No checks after DDL.** Statements after DDL or SELECT INTO in the same editor are not checked.
- **Retries are limited.** A check skipped because a run was in flight is retried only 3 times at 1.5 s intervals, then on the next focus or catalog change. It is not tied to "run finished".
- **Mistake log titles.** Messages that matched no rule before now get a title: "No matching function", "Value doesn't fit the type", "Duplicate key", "Missing required value", "Table used twice without an alias", "Nested aggregate". `lib/mistakes.ts` files these new titles under "other". The old titles are unchanged.
- **No concept link in the results panel.** The results-panel hint has no "Read:" concept link. `ResultsPanel` is shared with the local app, which has no router context for it. The Coach keeps its link for submits.
- **Other editors.** The pre-run check is wired into `SqlEditor` on `PracticePanel` only. It covers question pages, the Playground and lessons. `CodeEditor`, used by the workspace, labs, daily lessons and the visualizer, does not pass a dataset yet. It can call `session.setCheckDataset(dataset)` through `attachSqlEditor`'s `checkDataset` option.
- **Not tested on Firefox or WebKit.** The e2e test ran only on desktop Chromium.
