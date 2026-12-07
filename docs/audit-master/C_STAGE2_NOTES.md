# C stage 2 notes: learning-loop fixes

Agent C. Worktree `sql-practice-platform-master`, branch `master/product-polish`. Rules: `docs/roadmap/MASTER_CONTRACT.md` and the stage-2 plan in `docs/DATAFORGE_MASTER_PRODUCT_AUDIT.md`. Nothing committed, nothing stashed.

## Log

(entries added as work lands)

### C-01: one Python pass recorded once (done)

- `pages/PythonPracticePages.tsx`: `onSolved` only calls `completeExercise`. `onCheckResult` already records the attempt. `PythonWorkspace.tsx:451-453` calls both on a pass.
- New test `src/test/siteMasterPyPassOnce.test.tsx` (2 tests): one pass gives `attempts 1, passes 1`, one attempt event and one revision entry; a fail then a pass gives `[false, true]`.
- Proof the test catches the bug: with `recordPyAttempt(ex.slug, true)` put back in `onSolved`, it fails with `expected { attempts: 2, passes: 2, …(3) }`. File restored afterwards (`grep -c` gives 0).
- `src/test/siteRuntimeResiliencePython.test.tsx`: intended change. The Retry test said "The page records a pass twice ... existing behaviour". It now asserts `{ attempts: 1, passes: 1 }`.

### C-02: failure kind and category, Coach panel (done)

- `lib/mistakes.ts`: new `SQL_KIND`, `sqlFailureKind(result)` (from the grader result) and `sqlFailureKindFromText(text)` (from the workspace failure text). New additive categories `columns` ("Output columns") and `edge-cases` ("Hidden edge cases"), mapped from the kinds "Wrong columns" and "Hidden test failed". Old stored kinds keep their meaning.
- `components/PracticePanel.tsx`:
  - line 223 now uses `sqlFailureKind(result)`;
  - `Coach` shows the grader's reasons for wrong columns or a hidden-test failure, so it is never empty after a failed submit;
  - `Coach` is exported for tests.
  - No visualizer code was touched.
- `workspace/progressPort.ts`: SQL question failures use `sqlFailureKindFromText`. Before, every workspace failure was "SQL error", because the failure text is never empty. The Daily branch is unchanged: it keeps parity with the in-page Daily runner (`lib/dailyExercise.ts`).
- New tests:
  - `src/test/siteMasterSqlFailureKind.test.ts` (12 tests, real PGlite): fewer columns, renamed columns, missing rows, raised errors, a hard-coded copy failing the hidden test, a pass, workspace text and the port.
  - `src/test/siteMasterCoach.test.tsx` (4 tests).

### C-03: /history uses the one revision schedule (done)

- New `lib/revisionList.ts`: `revisionList(inputs, today)` = `scheduledItems` (lib/revision.ts) plus `describeItem` titles, due first. It is a separate module so the home page, which imports `lib/extras.ts`, does not load the engine.
- `lib/extras.ts`:
  - `sqlRevision` (the second rule) removed;
  - `submissionHistory` builds SQL rows from `Progress.events` (one row per graded submit), falling back to the old one-row-per-question when a question has no events.
- `pages/HistoryPage.tsx`: the "To revise" tab now shows "Due now" and "Coming up" from `revisionList`, each item with a Revise link to `/review?item=`. Footnote updated. Submissions, saved solutions and filters are unchanged.
- `pages/PythonPracticePages.tsx` (index): the "Revise" card comes from `revisionList` (Python items), not `overview().revise`.
- **Guest edit:** `pages/ProgressPage.tsx`, one block (the report's `revise:` line plus the import). The report's "To revise" now comes from `revisionList`.
- Tests:
  - `src/test/siteExtras.test.ts`: intended change, the `sqlRevision` assertion removed;
  - new `src/test/siteMasterHistoryParity.test.tsx` (3 tests): the list equals `scheduledItems`, the tab shows "To revise (1 due)" with Due now and Coming up, and submissions come from events.

### C-05: filters in the address (done)

- `pages/QuestionsPage.tsx`: `?topic=<slug>&difficulty=easy|medium|hard&q=`, read with `lib/useUrlFilter.ts` (applied after mount, `replaceState`). A topic that is not in the index is ignored; a "Topic: X · Clear" chip shows the active topic. Exported `questionFilterFromSearch` and `questionFilterToSearch`.
- `pages/PythonPracticePages.tsx`: `?lib=pandas|numpy&category=<slug>&difficulty=&stage=&q=` (B's nav links use `?lib=pandas` and `?lib=numpy`). New "Library" select. `libOf(e)` uses the learner-model taxonomy (`topicOfPython`), so it never disagrees with the assessment domains. Unknown values are ignored.
- `components/assess/AssessSetup.tsx`: `?topics=sql:cte,pandas:groupby` (or `?topic=`) and `?domains=` (or `?domain=`). The seed pre-fills the form after mount and opens "Narrow to topics"; nothing starts on its own. Topics with no domains given imply their own domains.
- New test `src/test/siteMasterUrlFilters.test.ts` (8 tests).

### C-06: question rows show "Tried" and "Review due" (done)

- `pages/QuestionsPage.tsx`: new "Tried, not solved" filter; rows get `tried` and `due` (revision due on or before today).
- **Guest edit:** `components/practice-motion/QuestionListMotion.tsx` (unowned), one block in `PracticeQuestionRow`: optional `tried` and `due` props, a "Review due" label (`data-status="due"`) and a "Tried" stamp (`data-status="tried"`). Rows that pass neither prop look the same as before.

### C-04: the topic page joins the loop (done)

- `pages/TopicPage.tsx`: a "Topic progress" panel with:
  - the learner's mastery state (learner model, after mount);
  - prerequisites from `SQL_PREREQUISITES`, each with its state;
  - links: "Review this topic" (`/review?topic=sql:<slug>`, which ReviewPage already reads), "Assess this topic" (`/assessment/practice?topics=sql:<slug>`), "Filter the question list" (`/questions?topic=<slug>`) and "Visual notes".
  - Rows show "Review due" / "Tried" and a "Visual note" link from `visualNoteHref`.
- `components/Figure.tsx`: additive optional props `status` and `noteHref` on `QuestionRows`. Other callers are unchanged.
- New `lib/visualNoteHref.ts`: `visualNoteHref` moved here and re-exported from `lib/mistakes.ts` (same function, same import path still works). The topic page would otherwise pull the notebook and the Daily curriculum into its chunk. The mastery labels are imported lazily (the chunk the learner model loads anyway).
- New test `src/test/siteMasterTopicLoop.test.tsx` (2 tests).

### C-08: Python assessment failures reach the notebook (done)

- `components/assess/AssessItems.tsx` (`PyItem`) and `pages/PythonAssessmentPage.tsx`: a failed graded check calls `recordMistake` with the same arguments as the practice page (`kind: "python"`, topic = category, `classifyPyMistake`, `graded: true`). Runtime failures (`r.phase`) and empty code record nothing. SQL items already record through `PracticePanel`.
- Test `src/test/siteMasterAssessLoop.test.tsx`. Proof it catches the bug: with the call disabled, it fails with `expected undefined to match object { kind: 'python', …(2) }`. File restored (`grep -c` gives 1).

### C-09 (D6): three assessment flows labelled and cross-linked (done, no merge)

- New `components/assess/AssessFlows.tsx`: a collapsed "Which assessment is this? (3 kinds)" with one sentence per flow. The current flow is named, the other two are linked.
- Shown under the header of `/assessment/practice` (`PracticeAssessment.tsx`), `/practice/python/assessment` and `/assessments`. Copy and links only; storage, grading and histories are unchanged. Nav labels are B's and were not touched.
- Feeding `/assessments` (account) results into events stays an owner decision.

### A's request: Python practice page count (done)

- `pages/PythonPracticePages.tsx`: the index `Seo` title and description use `CONTENT_COUNTS.pythonExercises` (lib/contentRegistry.ts, A's API) instead of a hard-coded 170. Text is unchanged while the count is 170.

### C-07: run errors are not missed challenges (done)

- `lib/mistakes.ts`:
  - `applyMistake`: an ungraded run no longer clears `understood`. While the mark stands, `lastAt` is not moved, so `mergeMistakes` keeps the mark. A graded failure still clears it.
  - New `isRunOnly(row)`.
  - `improvement()` ignores run-only rows (this feeds the notebook headline and `dashboardModel`).
  - `buildNotebook` is unchanged, so the learner-model signals and stored data are unchanged.
- `pages/MistakeNotebookPage.tsx`: "Still open" leaves out run-only rows. Run-only rows move out of the topic groups into a "Run errors while exploring (N)" section with one line of explanation.
- New test `src/test/siteMasterNotebookRunOnly.test.ts` (3 tests).

### C-10: Daily revision list uses the one due selector (done)

- `components/daily/DailyDashboard.tsx`, `RevisionPanel` only (re-read first; A's guest block is elsewhere in the file):
  - the list comes from `dueItemsOn` (lib/revision.ts) for `day:` and `daily:<day>#<exercise>` refs, so a missed Daily exercise shows on /daily as on /review;
  - `dueRevisions` and the weak-check days (check below 60%) are kept as extra reasons;
  - each row names its reasons ("review due", "exercise g1 missed", "knowledge check below 60%").
  - One sentence added to the panel intro.
- `lib/revision.ts` `reasonOf`: new branch "missed in the lesson" for an item with mistakes, no schedule, not marked and not legacy. Before, this fell through to "marked for revision". Only Daily notebook refs reach this branch.
- New test `src/test/siteMasterDailyRevision.test.tsx` (2 tests).

### C-11: Daily lessons link Visual Notes (done)

- `pages/DailyPages.tsx` `Resources`: a "Visual note" link under each related SQL question or Python exercise, from `visualNoteHref` (now in `lib/visualNoteHref.ts`, re-exported by `lib/mistakes.ts`). Notes, projects, mind maps and patterns get none. `Resources` is exported for tests.
- Test: the third case in `src/test/siteMasterDailyRevision.test.tsx`.

### C-12: Daily passes and mastery (not changed, by design)

- This needs a catalogue extension with a mapping test, and it belongs to A (Phase 5 contract). No ad hoc change was made.

### C-13: Python practice page (done)

- `lib/pyodide.worker.ts`: `loadPackagesFromImports(s, LOADER_QUIET)`. The loader's progress lines no longer reach the learner's stdout. Loader errors go to `console.warn`, and a failed load still rejects as a "load" failure. Execution, timeouts and tracing are unchanged.
- `pages/PythonPracticePages.tsx`: "Step through it in the workspace" under the editor (`workspaceUrl("py:<slug>")`). No new tracer.
- Test: the third case in `src/test/siteMasterPyPassOnce.test.tsx`. The worker change is checked in real Pyodide by the e2e spec (below).

### C-14: failed checks read as failed (done)

- **Guest edit:** `workspace/panels/ResultsPanel.tsx` (unowned), one line in the check list. A failed check starts with "Failed · ", and its detail sits on its own line instead of after ": ". Passed checks are unchanged apart from the detail line break.
- New test `src/test/siteMasterCheckCopy.test.tsx` (2 tests). The existing `siteWorkspaceCoreUi.test.tsx` (34) still passes.

### C-16: loop tests (done)

New unit tests (all `src/test/`): `siteMasterPyPassOnce` (3), `siteMasterSqlFailureKind` (12, PGlite), `siteMasterCoach` (4), `siteMasterHistoryParity` (3), `siteMasterUrlFilters` (8), `siteMasterTopicLoop` (2), `siteMasterAssessLoop` (3), `siteMasterNotebookRunOnly` (3), `siteMasterDailyRevision` (3), `siteMasterCheckCopy` (2).

New e2e: `e2e/master-loop-python.spec.ts`, real Pyodide on `/practice/python/cart-line-total`:
- a numpy Run prints only the learner's output (C-13);
- a wrong Check Tests gives one graded mistake, one `attempt false` event and a revision entry;
- a correct answer then gives events `[false, true]` and the mistake count stays 1;
- `/mistakes` and `/review` both list "Cart Line Total".
- Limit: the loader-line check was not run against the old worker, so it is not proven to fail without the fix. The stage-1 live log is the evidence of the old output.

Intended test change: `src/test/siteRuntimeResiliencePython.test.tsx` `beforeEach` now calls `resetProgress()`. F-03 keeps Python counters in the in-memory record, so the Retry test's pass leaked into "a genuine failed check" (`expected { attempts: 2, passes: 1 } to match { attempts: 1, passes: 0 }` in the combined run; it passed alone).

## Commands and results (final run, 2026-12-06)

- `DF_DIST=dist-site-mC node scripts/build-site.mjs`: exit 0, "Prerendered 1563 pages (1536 in sitemap) → dist-site-mC/".
- `node scripts/serve-dist.mjs dist-site-mC --port 5731`, then `E2E_BASE_URL=http://localhost:5731 npx playwright test e2e/master-loop-python.spec.ts --project=desktop --workers=1`: **1 passed (12.5s)**. Server stopped; `dist-site-mC` deleted (`ls` gives "No such file or directory").
- `npx tsc --noEmit -p tsconfig.json`: exit 0, no errors.
- `npx eslint` on all 25 changed source files plus the new and changed tests: exit 0, 0 errors. The only warning is that `e2e/` is in eslint's ignore list.
- `TZ=UTC DAILY_PYTHON=<venv313 python> npx vitest run` on 41 files (every siteMaster* test plus siteAssess, siteAssessFC, siteAssessPage, siteAssessSession, siteDailyPage, siteDailyA11yStates, siteDailyPhase2Ui, siteExtras, siteMistakes, siteMistakesReview, sitePractice, sitePracticeLedger, sitePracticeMotionLogic, sitePracticeMotionUi, sitePyAssessment, sitePyPractice, siteReviewSession, siteReviewSessionPage, siteRevision, siteRevisionDefects, siteRevisionFC, siteRevisionRules, siteRuntimeResiliencePython, siteWorkspaceCoreUi, siteWorkspaceDailyAdapters, siteWorkspaceDailyParity, siteWorkspacePythonAdapter, siteWorkspaceSqlAdapter, siteLearnTopicAudit): **41 files, 561 tests passed**.
- Earlier, during the work: siteDailyDaywiseAudit (3) passed; siteMasterAssessLoop with the fix disabled failed as expected.

## Guest edits (one block each)

- `pages/ProgressPage.tsx`: the report's `revise:` line (C-03), plus its import line.
- `components/practice-motion/QuestionListMotion.tsx`: `PracticeQuestionRow` `tried`/`due` (C-06).
- `workspace/panels/ResultsPanel.tsx`: the check-list line (C-14).
- `components/daily/DailyDashboard.tsx` is C's (`components/daily/*`). Only `RevisionPanel` and one import changed; A's block was left alone.

## Left / not done

- C-12: by design (A, catalogue extension).
- C-15: B (onboarding position).
- C-09: feeding `/assessments` account results into events is an owner decision.
- `pages/DailyPages.tsx:95` still says "Day {day.day} of 180". This is D1 wording (A's); it was left as is.
- The e2e ran on the desktop project only, as instructed. Mobile, Firefox and WebKit were not run.
