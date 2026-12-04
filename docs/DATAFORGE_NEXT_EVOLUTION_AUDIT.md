# DataForge next evolution: initial audit

Scope: repository `sql-practice-platform` at `main` 7985e75 (worktree `sql-practice-platform-phase5`, branch `phase5/learning-intelligence`), 2026-12-04. Six read-only audit agents (workflow task `wczu198m4`) read the code; none ran the app. Counts come from scripts run against the repository. Statements marked "(code reading)" were not executed.

## 0. Pre-flight facts

- Phase 4 status: deployed and live-verified. Phase 4 motion `c9941e0`, Phase 4B ledger identity `e4247e2`, leftovers `508713e`, `7db26bd`, Theme Studio and Motion Studio `7985e75`. All other worktrees are clean (old 4c/4d work archived on local branches, backups outside git).
- Content: 150 SQL questions (50 Easy, 60 Medium, 40 Hard, 16 topics, 246 free-text concept tags), 170 Python exercises (6 categories, 14 stages), 270 Daily days with 1,869 exercises, 12 Projects with 92 tasks. 250 Vitest files, 33 Playwright specs.
- Stack constraints: PGlite and Pyodide in workers, optional Supabase sync (one `profiles.state` JSON plus per-question rows), Cloudflare static deploy. Entry chunk is a monolith (1.115 MB gzip); new engine code must be lazy.

## 1. What already exists (do not rebuild)

| Area | Existing capability | Where |
| --- | --- | --- |
| Progress store | `Progress` v1 in `sqlp.public.progress`: questions, sessions (cap 300), mistakes, revision, daily, mocks, cards, dayCounts (60 days), backups (newest 3) | `lib/progress.ts`, `types.ts` |
| Solve timing | Active-time sessions, heartbeat 10 s, grace 30 s, multi-tab, `SolveSession{hints, attempts, executions, status}` | `lib/solveSessions.ts` |
| Topic mastery (SQL, Python) | Score = 0.45 completion + 0.25 recent success + 0.15 attempt efficiency + 0.15 no-hint solves; levels at 70 and 40 | `lib/solveAnalytics.ts` (`masteryFor`, `topicRows`) |
| Insights | 7 rules with evidence strings, recommendations, prerequisites for 6 SQL topics | `lib/learningInsights.ts` |
| Readiness | SQL only, 5 dimensions, thresholds 75 and 50 | `lib/readiness.ts` |
| Revision | Ladder 1/3/7/14/30 days, `nextRevision`, `revisionQueue`, `revisionStats`, `isMastered` | `lib/revision.ts`, `pages/ReviewPage.tsx` |
| Mistake Notebook | Classification (13 SQL, 11 Python categories), recurring, improvement, filter, "I understand this now" | `lib/mistakes.ts`, `pages/MistakeNotebookPage.tsx` |
| Hints | 5-level ladder (workspace) plus a legacy `HintLadder`; `hintLevel`, `assisted`, `revealed` stored; rule-based `errorHelp` (13 rules) | `workspace/hints.ts`, `components/HintLadder.tsx`, `lib/errorHelp.ts` |
| Assessment | SQL mock interview (balanced/easier/harder, timer, report), Python timed assessment, server-graded assessments (needs Supabase, migration 011) | `lib/mock.ts`, `mockReport.ts`, `pyAssessment.ts`, `assessment.ts` |
| Dashboard | 12 panels incl. next actions, skill ledger, revision ledger, practice ledger, projects ledger | `pages/LearnPages.tsx`, `lib/dashboardModel.ts`, `components/dash/**` |
| Daily | Day records with best/last check score, `masteryOf` (check >= 0.8), day-level revision | `lib/dailyProgress.ts` |
| Projects | Status derived from task results, completion rule, 7 statuses | `lib/projects.ts`, `projectsLab.ts` |
| Sync safety (Phase 1) | merge before every whole-state write, validation, queue, backups | `progressSync.ts`, `syncQueue.ts`, `progressValidate.ts`, `account.ts` |

Computation cost is not a concern at current caps (measured with a synthetic maximum-size history): `topicRows` 1.5 ms, `recommend` 1.6 ms, `generateInsights` 2.0 ms, `revisionQueue` 0.14 ms. The costly part is `JSON.stringify` of the whole `Progress` on each write (not measured).

## 2. Findings that shape Phase 5

### 2.1 Duplicated scorers (the main architectural risk)

- About 12 parallel recommendation or mastery implementations exist. Six mastery-like scorers use different scales: `masteryFor` (70/40), `readiness` (75/50), `insights.topicScores` (0-1 weakness), `skills` status, `dailyProgress.masteryOf`, `revision.isMastered`. `lib/mastery.ts` (`MASTERY_TERMS`) documents five meanings of "mastered".
- Three SQL review schedules: legacy `reviewBox` Leitner (0/1/2/4/8/16), the revision ladder, flashcards. `BOX_DAYS` is copied in `progress.ts` and `career.ts`; `addDays` is defined three times.
- Three definitions of "needed help" (hint >= 1 in `learningInsights`, >= 2 in `revision`, other in `solveAnalytics`).
- Three "recommend" paths: `dashboardModel.nextActions`, `solveAnalytics.recommend` plus `learningInsights.recommendations`, `learnPaths.recommend`.
- Rule for Phase 5: one source of truth per concern, new modules delegate to and replace the old calls; none of these may gain a seventh sibling.

### 2.2 Signals recorded today versus the Phase 5 list

| Signal | State |
| --- | --- |
| Attempts | SQL: counter only (`QuestionProgress.attempts`). Python: `sqlp.py.stats` (separate key, device-local, never synced, not exported or validated). Daily: best/last score only. Projects: last result only |
| Correct / incorrect | Counters and `Mistake.categories`; no per-attempt rows, so no recency or trend |
| Hints used | SQL: max `hintLevel`, `assisted`, `revealed`. Session `hints` is a level for SQL, a count for Python page, a level for Python workspace. Daily: `recordHint` stores nothing |
| Difficulty | Present on questions and sessions |
| Time spent | Sessions (timer UI only); older solves have no duration |
| Repeated mistakes | `recurring()` for display only; not used by scheduling or queue order |
| Performance after revision | `RevItem.history` (20 entries); never feeds topic mastery |
| Topic progress | 16 SQL topics, 6 Python categories. Pandas and NumPy have no topic scorer. 246 SQL concept tags unused for scoring |

Missing everywhere: a per-attempt or per-hint event log, a persisted learner model, an adaptive difficulty step, concept-level mastery, a cross-domain taxonomy, a diagnostic flow, assessment results feeding mastery.

### 2.3 Data-integrity defects (code reading)

1. `recordAttempt` has no dedupe; each call adds one attempt.
2. After a wrong submit on `ReviewPage`, `recordAttempt(false)` and then `reviewQuestion(false)` both call `nextRevision`, so two history entries are written.
3. `revisionStats` is polluted: `nextRevision` sets `rev: true` whenever a previous item exists, so any ordinary wrong submit counts as a scheduled review ("Remembered %", "On time").
4. `schedulePython` has no same-day guard; repeated passing checks climb the ladder in one sitting. The SQL path is guarded.
5. A first correct solve after earlier failures lands on stage 1 (3 days) instead of tomorrow.
6. `reviewQuestion` pushes via `sink.question`, not `sink.state`, so `revision` may not reach the account (code reading).
7. Counters merge by max, so attempts made on two devices undercount. A stale old-bundle tab overwrites `profiles.state` whole and would drop a new key.
8. `Progress.mocks[].topics` is dropped by sync (`mockToRow`); Python assessment history (`sqlp.pyassess.history`) never syncs; server assessment results feed only one tile.
9. Three different "due" counts: `insights.dueQuestions` (SQL only), `revisionQueue` (SQL, Python, marks), dashboard total (adds cards and lesson days).
10. A new top-level `Progress` field is local-only unless added to `account.ts` (`RemoteState`, `progressToState`, `mergeProgress`); `validateProgress` rejects a record with a malformed new field unless an `optional()` check is added.

### 2.4 Hint content (computed; table in `docs/DATAFORGE_HINT_QUALITY_REPORT.md` once written)

- SQL: 150/150 have approach, why, pitfalls, solution, takeaway. Level 1 is a template. Level 3 is auto-generated from the solution and is a near-copy for 15 questions (overlap >= 0.85) and 76 (>= 0.7). Only 43 have authored enrichment. SQL pitfalls repeat 7 strings across 12 questions.
- Python: 170/170 have solution, explanation, hidden tests, 2-3 hints. Only 46 have a level 3 (Easy 6/58, Hard 26/41). Only 32 enriched, none Hard. One exact duplicate.
- Daily: 1,059 guided exercises have exactly 3 hints; 810 independent exercises have none by policy; no exercise has an explanation. 484 of 995 guided last hints quote solution code (9 cover at least 60%) and the existing `leaksSolution` check misses them. 14 exact-duplicate strings across 31 exercises.
- Projects: 92 tasks, 61 solutions, 0 hints, 0 explanations.

### 2.5 Revision

Extend `Progress.revision` and `lib/revision.ts` as the single scheduler and `Progress.mistakes` as the single incorrect-question collection. Missing: session flow, topic-scoped revision, repeated-mistake weighting, overdue-days and difficulty inputs, revision streak (derivable from `history[].at` where `rev` is true), mastery feedback, per-exercise Daily keys, "mark understood" effect on the schedule, in-session retry. Python has no inline re-solve on `/review`.

### 2.6 Assessment and dashboard

- Mock level is user-selected, not adaptive. Python assessment is a fixed 1 Easy, 1 Medium, 1 Hard. No diagnostic, no timer-optional topic assessment across domains, no explanation per incorrect answer outside the server path, no assessment-to-mastery loop. `lib/assessment.ts`, `AssessmentsPage`, `MockInterviewPage`, `PythonAssessmentPage`, `ReadinessPage` have no unit tests.
- `/dashboard` answers "what have I done" (counts, skills by Daily phase) but not topic strength or struggling topics; those live on `/progress` and `/analytics`. Next actions are priority rules (daily > revision > mistakes > project), not adaptive. `components/dashboard/DashboardPanels.tsx` is dead code. SSR placeholder text "180-day programme" exists in `DashStatDeck.tsx:57`.

### 2.7 Projects

No project signal reaches mastery or revision; task results keep only the last result (no attempt count). Out of scope for Phase 5 beyond keeping `projectStatus` consistent and adding project completion to the dashboard summary.

## 3. Missing capabilities (genuinely new)

1. Attempt-event log with merge and validation (`Progress.events`, additive).
2. Cross-domain topic taxonomy (SQL, Python, Pandas, NumPy) mapped to existing topics, categories and tags.
3. One learner model: per-topic evidence, six mastery states with documented criteria, explainable recommendations.
4. Four-stage progressive hints with recorded usage for all domains, leak and duplicate checks as tests, and a content quality report.
5. Revision sessions, topic revision, unified due selector, repeated-mistake weighting, mastery feedback.
6. Assessment mode over the learner model (selection, difficulty progression, optional timer, topic breakdown, explanations, next steps).
7. Dashboard panels for the three questions.

## 4. Reusable components and services

`solveAnalytics.masteryFor` (becomes an input, not a rival), `revision.nextRevision`, `mistakes.buildNotebook`, `progress.recordAttempt/recordHint/recordMock/schedulePython` (single write points), `solveSessions.activeTiming`, `dashboardModel.nextActions`, `mock.pickMockQuestions`, `mockReport.buildMockReport`, `dashModel.stripWeeks`, `useProgress`, `usePage` loader data, `MASTERY_TERMS`, test helpers `siteSyncFake.ts`.

## 5. Technical dependencies and constraints

- No new dependencies; no paid APIs; deterministic local rules only.
- Additive data model only: no `Progress.version` bump, no destructive migration, no change to existing keys. Optional server migration (015) is out of Phase 5 scope; events sync inside `profiles.state`.
- Engine code lazy-loaded (entry chunk budget 15 KB gzip for the phase); computations run after mount (SSR renders placeholders; date-dependent metrics only after mount).
- Node 22 in CI; local tests with `TZ=UTC` and `DAILY_PYTHON`.
- Preserve `VizViewClassic`, PGlite and Pyodide execution, routes, saved progress, Phase 1/3/4/4B behaviour.

## 6. Data model changes required (additive)

```ts
Progress.events?: AttemptEvent[]   // cap 1000 and 120 days; union-by-id merge; optional() validation
```

Event shape and the rest of the contract are in `docs/roadmap/PHASE5_CONTRACT.md`. `sqlp.py.stats` stays as is (read for back-fill); Python attempts are additionally recorded as events so they sync. No existing field changes meaning.

## 7. Risks and priorities

| Priority | Item | Risk |
| --- | --- | --- |
| P0 | Event log, dedupe, merge, validation, backward compatibility | Corrupting saved progress; stale-tab overwrite |
| P0 | Fix revision defects 2.3 (1) to (6) before building sessions | Wrong schedules and stats become the base of mastery |
| P1 | Single learner model replacing parallel scorers on touched surfaces | A seventh scorer |
| P1 | Hint stages, leak and duplicate tests, content fixes | Fabricated or leaking hints |
| P2 | Assessment mode | Fake scores if not evidence-based |
| P2 | Dashboard integration | Clutter; SSR/hydration mismatches from date-dependent data |
| P3 | Unified due count everywhere, retire legacy `reviewBox` writes (keep read fallback) | Regressions in Review/Flashcards |

## 8. Unfinished items carried from earlier phases (not Phase 5 work)

Owner-side Supabase migrations 013/014, live sync never verified against a real project, Firefox/WebKit never run, device icons still blue, `siteDaily.test.ts` heavy and not run locally, `help-tours.spec` dev-server only, Expressive motion equals Balanced.
