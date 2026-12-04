# Phase 5, agent D notes: mastery model and assessment mode

Method and criteria table: `docs/DATAFORGE_MASTERY_MODEL.md`. This file: what was done, decisions, how to test, open issues.

## Files

New:

- `frontend/src/site/lib/learning/masteryModel.ts`: `masteryOf(s, topic, all, opts?)`, `masteryModel(inputs)`, `MASTERY_RULES`, `MASTERY_STATES`, `MASTERY_STATE_LABEL`, `stateRank`, `stateOf`, `masteryRuleTable()`, `topIndependentBound`, `legacyLevelOf`.
- `frontend/src/site/lib/learning/assess.ts`: `pickAssessmentItems`, `pickNextItem`, `nextDifficulty`, `startDifficulty`, `fixedPlan`, `summariseAssessment`, `explanationFor`, `recordAssessmentItem`, `assessmentHistory`, `ASSESS_RULES`.
- `frontend/src/site/pages/AssessmentPracticePage.tsx`: shell (SSR-safe placeholder, lazy loads the app after mount).
- `frontend/src/site/components/assess/`: `PracticeAssessment.tsx` (setup, run, results state), `AssessSetup.tsx`, `AssessItems.tsx` (SQL via `PracticePanel`, Python via `runPythonTask` + `CodeEditor`), `AssessResults.tsx`, `AssessClock.tsx`, `assessSession.ts` (pure state machine and storage).
- Tests: `siteMasteryModel.test.ts` (53), `siteMasteryIntegration.test.ts` (8, real A modules), `siteAssess.test.ts` (38), `siteAssessSession.test.ts` (15), `siteAssessPage.test.tsx` (14), helper `phase5Doubles.ts` (doubles for A's modules).
- `docs/DATAFORGE_MASTERY_MODEL.md`.

Edited:

- `lib/mastery.ts`: `MASTERY_TERMS.topic` now points to `masteryModel.masteryOf` with the six states; new `TOPIC_LEGACY_LEVEL`; header comment explains which old terms stay (lesson, skill, review, card) and why.
- `src/test/siteStatsMastery.test.ts`: one assertion changed on purpose (`MASTERY_TERMS.topic.decidedBy` matched `solveAnalytics.masteryFor`; it now matches `masteryModel.masteryOf`). Intended change from this phase.

## Decisions

1. **Route.** New page and route `/assessment/practice`; the existing `/mock-interview`, `/practice/python/assessment` and server-graded `/assessments` are untouched and keep working. Reason: the three existing pages are single-domain, fixed-size and (for `/assessments`) server-bound; extending any of them would have meant a rewrite plus regression risk on tested flows. The new page reuses their graders (`PracticePanel`, `runPythonTask`, `CodeEditor`, `describeCheck`).
2. **One topic meaning of "mastered".** `MASTERY_TERMS.topic` is the six-state model. `solveAnalytics.masteryFor` (70/40 score) is no longer a definition; SUPERSEDED (FA, H-03): the old scorer and `legacyLevelOf` were deleted; no screen shows Strong / Developing / Needs practice any more. lesson, skill, review and card keep "Mastered" because each describes one object, not a topic; review outcomes feed the topic model as input.
3. **Highest state with all lower criteria met**, so staleness and decline step a topic down, never up; `toNext` always contains an unmet row below Mastered.
4. **Independent solves at the top difficulty** is a proven lower bound (`independent - (solved - solvedAtTop)`), because `TopicSignals` has no per-difficulty independent count. It can understate, never overstate. If A adds `independentByDifficulty` the bound can be replaced (one function).
5. **`now` for staleness** is an option of `masteryOf` (`opts.now`); the frozen signature `masteryOf(s, topic, all)` still works (defaults to the real clock). `masteryModel` passes `inputs.now`.
6. **Persistence = events only.** One `assess` event per item (`id` = `<assessment id>:<ref>`, idempotent), through F's `appendEvent`. History is derived from events (`assessmentHistory`). The only extra storage is the in-progress run (`sqlp.assess.practice.active`) and the learner's Python code per item (`sqlp.assess.practice.code.<slug>`), both local and removed on "New assessment". No change to `Progress`, `mergeProgress` or `validateProgress`.
7. **Adaptive runs** plan only the first item; each next item is chosen after the result with `pickNextItem` (same seed and slot number give the same item, so a reload is safe). Fixed runs plan the whole 40/40/20 ramp.
8. **Not reached is not wrong.** An item with no submission when time runs out or on "Finish now" is excluded and counted as "not reached"; a skip or a failed try is a miss. This keeps the scores from containing fake misses.
9. **No hints in this mode** (as in the existing mock). `hints` is always 0 here; `nextDifficulty` and the event record still support hinted passes for any runner that offers hints.
10. **Taxonomy:** item topics come from A's `catalogue()`; `assess.ts` never maps topics.
11. **Entry chunk:** the page shell imports only `ui`, `seo`; `PracticeAssessment` (and with it `assess.ts`, `masteryModel.ts` via `useLearnerModel`, `topics.ts`, `recommend.ts`, the runners) loads after mount.

## Call sites left for the coordinator (not redirected here)

- SUPERSEDED (FA, H-03): `masteryFor`, `groupMastery`, `legacyLevelOf`, `TOPIC_LEGACY_LEVEL` and `extras.sqlMastery/pyMastery` were deleted; `topicRows` returns counts and time only.
- `readiness.ts` per-topic levels (Strong 75 / Developing 50) and `skills.skillStatus` (lesson-based statuses, "Practicing" etc.) are separate concepts (interview readiness, skill row over Daily lessons); they are not shown as topic mastery by this phase. Not changed. They must not be rendered beside a topic mastery state on the same row.
- `insights.topicScores` is counts only now; its weakness formula was removed (FA, H-03).

## Route and navigation entries for the coordinator

`routes.tsx` (import beside `MockInterviewPage`, entry beside the `/mock-interview` entry):

```tsx
import { AssessmentPracticePage } from "./pages/AssessmentPracticePage";
// ...
{
  path: "/assessment/practice",
  element: <AssessmentPracticePage />,
  load: async () => ({ ...(await base()), exercises: await loadExerciseIndex(), schema: await loadSchema() }),
  paths: one("/assessment/practice"),
},
```

`navigation.ts`, Practice group, next to `/assessments`: `{ to: "/assessment/practice", label: "Practice assessment", desc: "Topic-wise, adaptive, SQL and Python" }`. Sitemap/prerender: the route is a normal static path (`one(...)`); the prerendered HTML is the shell placeholder only.

## How to test

```
cd frontend
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/learning/masteryModel.ts src/site/lib/learning/assess.ts src/site/lib/mastery.ts src/site/components/assess src/site/pages/AssessmentPracticePage.tsx src/test/siteMastery*.ts src/test/siteAssess*.ts* src/test/phase5Doubles.ts
TZ=UTC npx vitest run src/test/siteMastery src/test/siteAssess src/test/siteStatsMastery --poolOptions.threads.maxThreads=2
```

## Coordinator items from agent A (all addressed)

1. `assess` events count only in `TopicSignals.assessed`, not in `attempts`: each graded item already writes a normal attempt event through the existing paths (SQL: `PracticePanel` -> `recordAttempt`; Python: `recordPyAttempt(slug, ok, at, code)` in `AssessItems.tsx`), and the item's `assess` event is written when it closes. Verified in the browser: every item shows an `attempt` event followed by an `assess` event.
2. `ROUTES.assess` in `recommend.ts` (A's file, not edited): the route is `/assessment/practice`.
3. No guard or double for `appendEvent`: `assess.ts` imports it from `./events` directly; `recommend` and `topics.catalogue` are imported directly too (the doubles exist only in tests).
4. NumPy has one topic (`numpy:arrays`, 4 exercises), so an adaptive NumPy assessment draws only from it; the setup shows real counts per domain (Pandas 12, NumPy 4) and the count is capped by the pool.

## Verification (what I ran and saw)

- `npx tsc --noEmit -p tsconfig.json`: clean. `npx eslint` on all my files: clean.
- `TZ=UTC npx vitest run src/test/siteMastery src/test/siteAssess src/test/siteStatsMastery`: 6 files, 138 tests pass (siteMasteryModel 53, siteMasteryIntegration 8, siteAssess 39, siteAssessSession 15, siteAssessPage 14, siteStatsMastery 9 of which 1 assertion changed intentionally).
- Rendered, in a PRIVATE build (a copy of `frontend` under the scratchpad with the route added, `DF_DIST=dist-site-d`, port 5604; I did not edit `routes.tsx`; build and dist deleted afterwards), Chrome via Playwright, service workers blocked, 1440 px dark:
  - Setup renders; prerendered HTML contains only the shell placeholder (no "Item n of", no "Start assessment").
  - Adaptive SQL run of 5 items, solved with each question's reference query (Monaco `setValue`, real PGlite grading) except one deliberately wrong query: difficulty walk `Easy:pass -> Medium:pass -> Hard:miss -> Medium:pass -> Hard:pass` (second run, after fixing topic-first selection that had ignored the target difficulty when the drawn topic lacked it; the first run started on Medium for the same reason).
  - Results: 4/5, per-topic bars with "now learning/practising" from the live model, the incorrect item shows the question's own `approach` text, 5 attempt events + 5 assess events in `Progress.events`, results survive a reload, "New assessment" returns to setup and lists "4/5 correct (1 run)" derived from the events.
  - Pandas run with a 15 minute timer: Python item and editor render (Pyodide not exercised); forcing `endsAt` to 3 s ahead and reloading ends the run and shows "No item was answered, so there is nothing to score", 0 events written.
  - 390 px light: no horizontal overflow. Reduced motion on for the dark runs. Console: no errors (only the expected "Service Worker registration blocked" warning).

## Open issues and not verified

- A Python or Pandas item was not solved end to end in the browser (Pyodide check with a reference solution); the Python path reuses the exact `runPythonTask`/`describeCheck` code of the Python assessment page but is unit-untested beyond rendering.
- SUPERSEDED (FA, H-03): the old levels are gone from every screen; see PHASE5_FA_NOTES.md.
- "Independent solves at the top difficulty" is a lower bound (see decision 4); a per-difficulty independent count in `TopicSignals` would tighten it.
- Assessment items run without hints, so the hinted-pass branch of `nextDifficulty` is covered by unit tests only.
- Accessibility was checked by reading and unit tests (labels, live-region sparsity, focus to the item heading), not with a screen reader or axe.
- Per-item time is wall-clock between open and close (capped at 2 hours), not active time.
- The existing guided-tour popup ("Welcome to DataForge") appears over the results page in a fresh browser profile; that is the shared help system, unchanged.

## Fix round (agent FC, see PHASE5_FC_NOTES.md)

- H-06: an assessment item is "correct" only when its FIRST graded submission passed; a pass after more tries is "passed eventually" (event `ok: false`, `kind: "retry-pass"`, `n` = attempts) and holds the adaptive difficulty. The results page and past-run list show both figures. Setup text reads `ASSESS_RULES.fixedMix` (`fixedMixText`). M-05: Skip is ignored within `SKIP_GUARD_MS` of an item opening. `loadRun` validates the whole stored run.
