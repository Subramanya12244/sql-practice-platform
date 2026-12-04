# Phase 5 fix agent FA: notes

Findings from `docs/roadmap/PHASE5_H_REVIEW.md` assigned to FA. Tests are in `frontend/src/test/siteFaFixes.test.ts` (written first and run against the old code: 46 of 59 failed; all pass now). Paths relative to `frontend/src/site/`.

## Fixes

| Finding | Fix | Tests (siteFaFixes) |
| --- | --- | --- |
| H-01 signals side | `signals.ts`: SQL helped = `q.assisted` (fixed at first solve by `recordAttempt`); only a record without the flag falls back to `revealed` and to sessions that began at or before the solve (`helpedBefore`). Python: a `solved` session that started at or before the solve time with a helped level. The same bug in the old `solveAnalytics.sqlItems/pyItems` went away with the old scorer. | `H-01: ...` (4 tests: SQL reveal after clean solve, SQL assisted before, legacy record, Python session before and after) |
| H-02 | `signals.ts` S9 skips `h.self`. `revisionStats` already excludes them (FC fixed it: `stats.self` is counted apart), so the Review page "Remembered %" needs nothing from me. | `H-02: ...` (3 tests incl. `revise.forgetting`) |
| H-03 | Removed the old scorer: `solveAnalytics.masteryFor`, `groupMastery`, `MasteryLevel`, `MASTERY_LABEL`, `Item`, `sqlItems`, `pyItems`; `TopicRow` has no `level/score/reasons` (`topicRows` returns counts and time). Deleted `legacyLevelOf`, `TOPIC_LEGACY_LEVEL`, `extras.sqlMastery/pyMastery` (test-only after this). New `lib/learning/weak.ts` (types-only imports, safe in any chunk): `WEAK_RULE`, `isWeak(signals)`, `weakTopics(models)`; `REC.weak` is `WEAK_RULE` and `ruleWeak` calls `isWeak`, so the recommender and every surface share one definition. Surfaces: `/planner` `focusSchedule(models, topics, today)` and `PlannerWeek.tsx` (via `useLearnerModel`); `generateInsights` takes `models` (weak, prerequisite and strength insights from the model: weak = `isWeak`, strength = proficient or mastered; prerequisite rule now covers every domain through `TOPICS`); `LearningAnalytics.tsx` weakest line = `weakTopics`; `/progress` and `/review` `PracticeNext` + `insights.practiceNext(index, topics, p, n, models)` order topics by the model (weak first, then started topics from the lowest state, then not started, then proficient and mastered; no weights); `insights.topicScores` is counts only. `lib/mastery.ts` and doc section 4 no longer claim a redirect. | `H-03: ...` (9 tests) |
| H-04 | FC already merged `RULES.helpHintLevel` into `HELPED_MIN_LEVEL` and removed `helpHintLevelPython` in `revision.ts` (verified). Mine: `SIGNAL_RULES.helpStage` removed, signals use `isHelpedLevel` for sessions and for hint events; insights hint-habit uses `isHelpedLevel` instead of `neededHelp`; S5 header rewritten. | `H-04: ...` (2 tests) |
| H-10 | `TopicSignals.independentByDifficulty: Record<Difficulty, number>` (required, `contract.ts`), filled in `signals.ts`; `m.mastered.top` reads it; evidence string is exact ("2 independent Hard solves"); `topIndependentBound` removed. All builders updated: `masteryRuleTable`, `phase5Doubles.sig` (derives a favourable split from `independentSolves` when a fixture gives none), `siteDashLearnerFixtures.ts`, `siteLearningRecommend.test.ts`. | `H-10: ...` (4 tests incl. the review example: 5 Easy with 1 needing 3 attempts + 2 independent Hard) |
| M-01 | Attempts needed by the first solve: events are used only when a graded pass at or before the solve time (`+ SIGNAL_RULES.solveToleranceSec`) is still logged; otherwise `counterFailures + 1` (failures the counters recorded), `0` when there is no attempt evidence at all. An assisted solve stays assisted via `q.assisted`. | `M-01: ...` (4 tests) |
| M-03 | `retry.unresolved`: resolved only when `m.solved > m.lastAt` (same test as `revision.ts` for Daily items), not "ever solved". | `M-03: ...` (2 tests) |
| M-06 | `topics.ts` measured: 5.3 KB minified, **2.2 KB gzip** (`esbuild --bundle --minify | gzip -9`), types-only imports. Static import everywhere. `engine.ts` no longer imports it dynamically (one-line edit, `TOPICS` and `catalogue` imported statically). `learningInsights.ts` was already static. `revision.ts` still uses `import.meta.glob("./learning/topics.ts", { eager: true })`: see "For FC". No build was run, so the Vite warning is not confirmed gone. | `M-06: ...` (2 tests; the `revision.ts` glob is not asserted because FC owns that file) |
| M-07 | New constants: `REC.weak.bonusStep/bonusCap` (in `WEAK_RULE`), `REC.repeated.minCount/minItems` (= `SIGNAL_RULES.repeatedMinCount/MinItems`, which `signals.ts` also passes to `recurring`), `REC.repeated.bonusCap`, `REC.stale.weekDays`, `BASE` table (every rule prints its own `Priority N`). `condition` and `minEvidence` are generated from them (also `SIGNAL_RULES.recentMin`). `masteryModel` prints `SIGNAL_RULES.independentMaxAttempts` instead of "at most 2 attempts" and `MASTERY_RULES.trendMinAttempts/recentMinAttempts` are `SIGNAL_RULES.trendMin/recentMin`. | `M-07: ...` (3 tests: text contains each constant, priorities follow the constants, no literal "at most 2 attempts" in the model) |
| M-08 | Nothing to edit in my files. `assess.ts` `assessmentHistory` is the one derivation; `lib/learnerView.ts` `assessmentRuns` must call it (see "For the coordinator"). Assessment evidence expiring with events is stated in the mastery doc. | none |
| M-13 | `progress.ts` `sqlOutcome`: `sec = t?.sec ?? 0` (active time only); the `solveSec` parameter and the one call-site argument were removed. | `M-13: ...` (store-level test with fake `Date`) |
| M-14 | `signals.revision.dueNow` = count of `dueItems` per topic (legacy-unscheduled solved SQL included; removed items and `day:` entries without completion excluded). One due definition. | `M-14: ...` (3 tests incl. a Daily lesson with and without completion) |
| M-16 | Table-driven pass and fail fixture for each of the 20 mastery criterion ids (`criteriaFor`, new export of `masteryModel.ts`; a test fails if a rule id has no fixture). The recommender already had one passing and one silent fixture per rule in `siteLearningRecommend.test.ts`; I only added a rule-count guard. | `M-16: ...` (22 tests) |

## Existing tests changed (intended)

- `siteSolveAnalytics.test.ts`: the `masteryFor`/`groupMastery` block replaced by a `topicRows` shape test (counts, no level).
- `siteExtras.test.ts`: removed the two `sqlMastery/pyMastery` tests and their imports.
- `siteMasteryModel.test.ts`: `topIndependentBound` test replaced by per-difficulty fixtures (H-10); `legacyLevelOf`/`TOPIC_LEGACY_LEVEL` tests removed; the `signals` mock keeps the real `SIGNAL_RULES`; "no Hard solved" fixture passes a consistent `independentByDifficulty`.
- `siteAssess.test.ts`: same `signals` mock change (the model now prints `SIGNAL_RULES`).
- `siteLearningSignals.test.ts`: Python solved-session fixture ends at the solve time (a session that began after the solve is not help); the Daily lesson `dueNow` test now needs a completed day (`dueItems` rule) and asserts the not-completed case is 0.
- `siteLearningInsights.test.ts`: inputs carry `models`; weak, prerequisite and strength cases built from model doubles; `MIN.weakTried` removed (the weak rule's own minimum is `WEAK_RULE.minAttempts`).
- `sitePlannerWeek.test.tsx`: `focusSchedule` fixtures are models.
- `sitePractice.test.ts`: no weakness assertion; counts instead.
- `phase5Doubles.ts`, `siteDashLearnerFixtures.ts` (E's file, one field added), `siteLearningRecommend.test.ts`: `independentByDifficulty` added.

## Other files touched outside my list (minimal)

`lib/learning/engine.ts` (static topics import), `lib/learning/contract.ts` (`independentByDifficulty`, additive), `lib/progress.ts` (`sqlOutcome` only), `lib/extras.ts` (deleted test-only exports and now-unused imports), `pages/PerformancePage.tsx` (moved `useLearnerModel()` above `calc`, passes `models` to `generateInsights`, removed the `strength` filter that existed only because of the old scorer).

## For FC

- `revision.ts` line ~353: replace the eager glob and the `TopicsModule` type with `import { topicOfSql, topicOfPython, topicOfDaily } from "./learning/topics"` and call them directly (drop the `?.` and the `?? \`sql:...\`` fallbacks). topics.ts is already in the entry chunk through this glob, so the entry size does not change.
- `recommend.ts` `ruleRetry` copies the time-aware "unresolved" test (`m.solved > m.lastAt`). If you export one helper from `mistakes.ts` (`isUnresolved(m)`), both `revision.ts` and `recommend.ts` should call it.
- `AssessSetup.tsx` prints "40% Easy, 40% Medium, 20% Hard"; read `ASSESS_RULES.fixedMix`. Check `help/content/learning.ts` lines 397 and 453, which still describe topic strength as "Strong, Developing, Needs practice" (not mine).

## For the coordinator

- `lib/learnerView.ts` `weakTopics` ("struggling"): replace `failShare >= 0.4` over lifetime counts with `isWeak(m.signals)` from `lib/learning/weak.ts` for the "failing" rule (recent success 40% or lower over 5 or more graded attempts, trend not 20 points better), keep the repeated-mistake rule (it is the signals' `repeatedMistakes`, same as `weak.repeated-mistake`) and the revision-due rule (`dueNow` is now `dueItems`), sort by recent success ascending. Then a topic is "struggling" on the dashboard exactly when the recommender would say Practise or Revise. `lib/mastery.ts` says the dashboard list still differs; update that sentence when you change it.
- `learnerView.assessmentRuns` must be replaced by `assess.assessmentHistory` (M-08).
- `lib/learning/index.ts` `useLearnerModel` freezes `now` inside `useMemo` (M-15, E's file). The facade also passes `now` into `dueItems`, so a dashboard left open across midnight keeps yesterday's due list.
- `PerformancePage.tsx` insights and the planner now depend on `useLearnerModel()`; both show nothing for weak/foundation/strength until the engine chunk has loaded after mount (server render unchanged: models are empty there).

## Verification (run and seen)

- `npx tsc --noEmit -p tsconfig.json`: clean for the whole tree at the time of the run.
- `npx eslint` on every file I edited (lib, components, pages, tests): clean.
- `TZ=UTC npx vitest run` on siteFaFixes, siteLearningSignals, siteMasteryModel, siteMasteryIntegration, siteLearningRecommend, siteLearningTopics, siteSolveAnalytics, siteLearningInsights, sitePlannerWeek, sitePractice, siteExtras, siteReadiness, sitePerformancePage, siteStatsMastery, siteLearningAnalytics, siteDashLearnerEngine/Model/Ui, siteDashboard, siteDashboardModel, siteDashMotionLogic, siteRevision, siteRevisionDefects, siteRevisionRules, siteLearningEvents, siteAssess, siteAssessPage, siteAssessSession, siteHintFixFB: all pass.

Not verified: a production build (entry chunk size, Vite warning), rendered pages (planner, /progress, /review, /analytics), `PracticeNext` and `LearningAnalytics` in a browser (no component test pins the new copy; the pure pieces `weakTopics`, `practiceNext`, `focusSchedule`, `generateInsights` are tested).
