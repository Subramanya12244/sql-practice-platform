# Phase 5 independent review (agent H)

Scope: read-only review of the integrated Phase 5 tree (worktree `sql-practice-platform-phase5`, `git status` and `git diff origin/main` as of 2026-12-04, about 17:30 local). Agent E was still editing the dashboard (`LearnerLazy.tsx`, `learnerView.ts`, `LearnerSheets.tsx` changed while I read), so I make no line claims about those three beyond `learnerView.ts` `weakTopics`. Paths below are relative to `frontend/src/site/` unless stated.

Counts: 0 blockers, 10 important, 16 minor.

## Verification I ran

- `TZ=UTC npx vitest run` on siteLearningEvents, siteRevisionRules, siteMasteryModel, siteLearningSignals, siteLearningRecommend: 5 files, 186 tests pass. This only shows the suites are green; several findings below are cases the suites do not cover.
- Two throwaway `vite-node` scripts (in the scratchpad, not in the repo) against the real modules:
  - `understoodRevision` on a mastered item (stage 4, streak 3): mark understood keeps it mastered but moves `due` from 2026-12-10 to 2027-01-03 (30 days); un-marking then gives stage 3, `isMastered` false, 14 days. On a stage 3 item: mark gives stage 3, un-mark gives stage 2.
  - `topicSignals` with SQL Q1 solved on the first attempt with no hint, then a later `reveal` event and `revealed: true`: `independentSolves 0, assistedSolves 1`. With three history entries `{rev: true, self: true}` on `sql:1`: `revision {reviews: 3, remembered: 3}`.
- Code reading of every file named in the brief plus `QuestionPage.tsx`, `PracticePanel.tsx`, `useExerciseSession.ts`, `pyPractice.ts`, `plannerWeek.ts`, `insights.ts`, `solveAnalytics.ts`.

## Important

### H-01 A solution or hint opened AFTER a clean solve turns the solve into "assisted" (mastery and the page disagree)
- `lib/learning/signals.ts:187` `counterHelped = q.assisted || q.revealed || sess.some(isHelpedLevel(s.hints))`; `:198` Python `sess.some(isHelpedLevel && solved)`.
- `q.assisted` is already fixed at the first solve (`lib/progress.ts` `recordAttempt`, firstSolve branch). `q.revealed` is set whenever level 5 opens, at any time. The event path (`signals.ts:224`) correctly compares event time with `solvedAt`; the counter path does not. SQL `sess.some(...)` has no `status === "solved"` and no time condition at all.
- Reachable: `pages/QuestionPage.tsx:384-388` (Solution tab `<details>` `onToggle` calls `markRevealed` + `recordHint(q.number, 5)` with no solved guard) and `components/HintLadder.tsx:58-62` (`open` records with no solved guard). The workspace panel does guard (`workspace/useExerciseSession.ts:229`, "help after a pass changes nothing that was earned"), so the three ladders behave differently.
- Failing scenario: learner solves Q5 first try with no hint, opens the Solution tab to compare. `HintLadder` still prints "You solved this independently" (`HintLadder.tsx:63`, reads `saved.assisted`), while mastery counts 0 independent and 1 assisted. That feeds `m.improving.independent`, `m.proficient.independent`, `m.proficient.hints`, `m.mastered.hints`, `advance.harder`. Verified with the script above.
- Fix: in signals, ignore `revealed` and session hints after `solvedAt` (use `q.assisted` for SQL, or compare session `endedAt`/`startedAt` with `solvedAt`); in `recordHint`/`markRevealed` do nothing for the "earned" flags when `solvedAt` is set; align the `confirm` text.

### H-02 Self-reported Daily reviews are counted as mastery evidence, against the stated rule
- `lib/learning/signals.ts:319` counts every history entry with `h.rev`, without checking `h.self`.
- `lib/progress.ts` `reviewRef` writes `{rev: true, self: true}` for Daily exercises and lessons; `components/review/SessionRunner.tsx` `DailyItem` tells the learner "it is not counted as evidence of mastery"; PHASE5_C_NOTES says the same ("deliberately not logged as events").
- Failing scenario: a learner clicks "I remembered it" on three Daily items that map to one topic (`topicOfDaily`, 412 mapped exercises). `s.revision` becomes `{reviews: 3, remembered: 3}` (verified), which satisfies `m.mastered.reviews` and `m.mastered.reviewRate` (`masteryModel.ts`), and changes `revise.forgetting` (`recommend.ts:245`). `revisionStats` and the Review page "Remembered %" also include them.
- Fix: skip `h.self` in S9 (and in `revisionStats` if the page should show graded reviews only), add a test with `self: true`.

### H-03 The old scorers still render different verdicts for the same topic; the "redirect" in the docs does not exist
Remaining duplicates a user can see, with the figure each shows:

| Surface | Source | What it says |
| --- | --- | --- |
| `/analytics` insights ("You have a low success rate in X", prerequisite, hint-habit) | `PerformancePage.tsx:84` -> `learningInsights.ts:48` -> `solveAnalytics.topicRows/masteryFor` (`solveAnalytics.ts:127-190`: weights 0.45/0.25/0.15/0.15, levels 70/40) | old needs-practice/developing/strong, on the same page as the six-state ledger |
| `/planner` "Focus this week" | `PlannerWeek.tsx:39` -> `plannerWeek.ts:69` (`level === "needs-practice"`, sorted by old score) | picks topics by the old scorer; Pandas and NumPy are inside Python categories there |
| `/progress` and `/review` (empty queue) "Practice next" | `ReviewPage.tsx:20-26` -> `insights.ts:23-40` weakness `0.5*(1-coverage)+0.35*effort+0.15*peeked` (hardcoded, not a documented constant) | a second "what next" recommender next to `recommend()` |
| `/progress` "weakest" tile | `components/LearningAnalytics.tsx:46` (accuracy, `submits >= 3`) | third weakness definition |
| Dashboard "struggling" | `lib/learnerView.ts:110` (`failShare = incorrect/attempts >= 0.4` over lifetime counts, min 3 attempts) | fourth definition |
| Recommender | `recommend.ts:222` `weak.recent-failure` (recent success <= 40%, >= 5 attempts, trend not +20) | fifth |

- Failing scenario for the last two: a topic with 5 early failures then 5 passes (10 attempts). Dashboard lists it under "What you are struggling with" (50% lifetime failure), the model says Improving (recent 50%), the recommender says nothing.
- `lib/mastery.ts:16-19` and `docs/DATAFORGE_MASTERY_MODEL.md` section 4 say screens that still show the old level "are redirected to `legacyLevelOf(state)`... so the old and the new vocabulary cannot disagree". `grep` finds no production caller of `legacyLevelOf` or `TOPIC_LEGACY_LEVEL`, only tests. The claim is false for `topicRows`.
- D and A noted this as "left for the coordinator", but `mastery.ts` presents it as done. Either wire `topicRows` to the model or correct the comments and docs; at minimum remove the "cannot disagree" sentence.

### H-04 "Needed help" for Python differs between the schedule and the mastery model
- `lib/revision.ts:31` `helpHintLevelPython: 1` (any hint) and `neededHelp` (`:125-128`) vs `isHelpedLevel` (level >= 2) in `signals.ts:198`, `solveAnalytics.ts:115`, `hintStages.ts`.
- B changed `SolveSession.hints` to a ladder LEVEL for Python too (`progressPort.ts`, `PythonPracticePages.tsx` via `levelOfAuthoredHint`), so the comment at `revision.ts:30` ("Python hints are numbered 1..n as they are revealed") is stale. In the workspace, Python level 1 is the generic concept hint (138 exercises have only the converter template there, per G2), which is free for mastery but counts as help for the schedule.
- Failing scenario: learner opens the level 1 concept hint on a Python review and passes. R3-help fires (no climb, `helps` +1, a second such review triggers R4 and steps back) while the topic model counts the solve as independent.
- `RULES.helpHintLevel = 2` (`revision.ts:29`) is also a second copy of `HELPED_MIN_LEVEL`. Import the constant and delete `helpHintLevelPython` (or document why Python differs).

### H-05 "Mark understood" can un-master and shorten a schedule; "up to 14 days" is not true at stage 4
- `lib/revision.ts:196-212`. Verified: stage 4 item, mark gives `due` +30 days from today (docs and R11 say never past 14); un-mark then drops to stage 3 and `isMastered` becomes false; stage 3 mark is a no-op but the un-mark steps back to stage 2. The toggle is not reversible above stage 1 and the "never marks mastered" guarantee does not cover the reverse.
- The test that pins the rule (`test/siteRevisionRules.test.ts:101`) uses `streak: 1`, so "never mastered" is asserted on an item that is not mastered anyway; it cannot fail on this bug. No fixture covers un-marking a stage >= 3 item.
- Fix: store the pre-understood stage (or only step back when the mark actually advanced), cap `due` at `addDays(day, 14)` for `before >= 3`, add the missing fixtures.

### H-06 Assessment "correct" means "eventually passed"; unlimited retries inflate accuracy and drive the difficulty step
- `components/assess/assessSession.ts:52,65`: `passed` stays true once any attempt passed; `ok = current.passed`, `hints: 0`. `components/assess/PracticeAssessment.tsx:87` `nextDifficulty(difficulty, ok, hints)` with `hints` always 0, so a pass on the sixth try is a "clean pass" and steps up.
- `n` (attempts) is stored on the `assess` event (`assess.ts` `recordAssessmentItem`) but nothing reads it. Mastery reads `assessed.correct/attempts` (`signals.ts:276`; `masteryModel.ts` `m.proficient.assessment`, `m.mastered.assessment`), so an untimed assessment retried until green counts as 100% accuracy.
- The setup page promises "No hints" and a timed option, but the default is untimed with unlimited tries. Either count only a first-try pass as correct for accuracy (keeping "eventually passed" as a separate figure), or treat `attempts > 1` as "assisted" in `nextDifficulty`. This is a fabricated-evidence risk for the assessment-to-mastery loop.

### H-07 The full solution (and approach, "why") is in the DOM and in the prerendered HTML on every `/questions/<slug>` page
- `pages/QuestionPage.tsx:45-50` (`Panel` only sets `hidden`), `:376-396` (`<Markdown source={q.solution}>`, `q.why`, `q.approach` rendered inside closed `<details>`).
- PHASE5_B_NOTES says "the solution is not in the DOM until requested (tests assert it)". True for `HintLadder` and `ExplanationPanel`, false on the Solution tab, which is the page most learners use. It is pre-existing, but Phase 5's contract (hints must not reveal early) and B's claim are about exactly this. The same toggle also writes the reveal (see H-01) with `recordHint(q.number, 5)` without a stage, so that hint event has `lvl: 5` while every other hint event has a stage 1..4 (see M-09).
- Fix: render the solution only after the toggle (or after solving), as `ExplanationPanel` does.

### H-08 Event validation is all-or-nothing on read but there is no write-side guard
- `lib/progressValidate.ts:59` rejects the WHOLE progress record if any event fails `eventOk` (`lib/learning/events.ts:99-107`), duplicated ids or > 2000 events. `read()` (`progress.ts`) then treats the record as damaged: backup, start empty (writes blocked only if the backup fails).
- `nextEvents` (`events.ts:144`) never validates what it stores. `JSON.stringify({lvl: NaN})` gives `"lvl":null`, and `optNum(null)` is false, so one non-finite `lvl`, `sec` or `n` makes the next page load show an empty record. F's protection ("a bad remote record cannot make the local record unreadable") covers only remote events (`sanitizeEvents`).
- I found no reachable producer of NaN today (`sessionFacts` and `recordAssessmentItem` clamp), only paths that depend on a corrupt `sqlp.assess.practice.active` (`loadRun` does not validate `current.startedAt`, so `sec` could be NaN). Treat as latent, but the blast radius is the whole learner record. Fix: run `eventOk` (or drop non-finite numbers) in `nextEvents`, and make `read()` drop bad events instead of rejecting the record.

### H-09 Contract rule 6 ("a hint at stage 1 to 3 must not contain the answer") is violated for 250 hints and allowlisted
- `test/fixtures/hint-quality-baseline.json`: `leak` 250 (27 Python level 4, which is stage 3, plus 223 Daily guided last hints), `generic` 1100, `duplicate` 39, `short` 4, `missing` 1 (`daily:*@explanation`). B and G2 disclose this; the gate is honest (new violations fail, stale entries fail, only shrinks). It is still a documented breach of the contract, and 1100 `generic` entries make the generic check close to a no-op today. The coordinator should record it as accepted debt, not as "quality gate passes".

### H-10 "Independent solves at the top difficulty" is a lower bound that makes Mastered unreachable in ordinary histories
- `lib/learning/masteryModel.ts:116-119`. Example: 5 Easy solved (4 independent, 1 needed 3 attempts) plus 2 Hard solved, both independent. `independent = 6`, `solved = 7`, `below = 5`, bound = `min(2, 6 - 5) = 1 < 2`, so `m.mastered.top` fails and says "At least 1 independent Hard solves" although both Hard solves were independent.
- `signals.ts` already walks each item with `a.difficulty` and the independent decision (`signals.ts:233-239`); adding `independentByDifficulty` is a few lines. D flagged it as a known limit; the effect is larger than "can understate": any non-independent lower solve blocks the top state, and the evidence string is misleading.

## Minor

- M-01 Independence decays with event pruning. `signals.ts:227-238`: for SQL, `toSolve` falls back to the counter (which includes re-submits after the solve) when the first pass event is pruned (120 days or the 1000 cap; about 8 events/day fills it in 120 days). Old independent solves become "solved only" and a topic can step down with no staleness. Not tested.
- M-02 `hintsUsed` counts events, not distinct hints (`signals.ts:217,255`): stage 3 holds levels 3 and 4, so two clicks more than 2 s apart write two `lvl: 3` events (full SQL ladder gives 5 hint events for 4 stages). Python page and `LessonUi` have no "already opened" guard (`PythonPracticePages.tsx:360`, `LessonUi.tsx:282`): opening the same hint on each visit appends another event (also eats the 1000 cap).
- M-03 `retry.unresolved` says "no pass since" but tests "never solved": `recommend.ts:330` `if (m.solved ...) continue`; `mistakes.ts:116` `solved: prev.solved ?? now` is never cleared. A question solved once and failed three times later is never retried. `revision.ts:384` uses the time-aware test (`m.solved > m.lastAt`); the two disagree.
- M-04 The R12 same-day guard drops a correct review silently, but the session says "Remembered. It moves further out." (`progress.ts:454` `reviewRef`, `:728` `schedulePython`; `SessionRunner.tsx` HEADLINE). No history entry and no `review` event, so the summary counts it and mastery does not. Reachable with `/review?item=` on an item solved today.
- M-05 `Skip` in the assessment is never disabled and `advance` has no guard (`PracticeAssessment.tsx:78-90`): a double click closes the next item as a miss without it being read. "Next item" is protected by `disabled` after re-render, `Skip` is not.
- M-06 Bundle: `revision.ts:326` `import.meta.glob("./learning/topics.ts", {eager: true})` and `learningInsights.ts:9` import `topics.ts` statically, so `engine.ts`'s dynamic `import("./topics")` cannot split it (small file, but it contradicts "engine is lazy" and Vite will warn). `revision.ts` grew by about 350 lines and `ReviewPage` statically imports `SessionRunner` and `revisionSession`. E's last measurement was +14.7 KB gzip of a 15 KB budget before it moved the sheets behind `LearnerLazy`; I did not build, so the current figure is unknown.
- M-07 Constants that sit only in code or prose, against the contract's "no threshold only in prose or only in a component": `recommend.ts:231` (4 and 10), `:241` (5 and 3), `:258` (7); `RULES[*].condition` strings repeat priorities (82, 90, 85, ...) and "3 failures across 2 items" as literals; `masteryModel.ts:167,202` print "at most 2 attempts" while the value is `SIGNAL_RULES.independentMaxAttempts`; `AssessSetup.tsx` prints "40% Easy, 40% Medium, 20% Hard" instead of reading `ASSESS_RULES.fixedMix`; `signals.ts` header S5 says "Python: hints > 0" but the code uses level >= 2.
- M-08 Two derivations of assessment history from the same events: `assess.ts` `assessmentHistory` and `lib/learnerView.ts` `assessmentRuns`. Both are lost when events age out (120 days or 1000 events); the contract said "events plus a compact history" and D chose no history store, so `m.proficient.assessment` and `m.mastered.assessment` can flip when old `assess` events expire.
- M-09 Field `lvl` has two vocabularies: hint events carry stage 1..4 (except `QuestionPage.tsx:388`, level 5), `attempt` events carry the ladder level 1..5 (`progress.ts` `recordAttempt`, `lvl: prev.hintLevel`). Contract says stage. No consumer reads `lvl` on attempts today.
- M-10 Old saved Python `SolveSession.hints` are counts (page) and new ones are levels: `isHelpedLevel(1)` is now "free", so historical one-hint Python solves turn independent. No migration.
- M-11 Accessibility: staged reveals in `HintLadder.tsx` and `ExplanationPanel.tsx` are in plain `<ol>`s with no live region (the Python page list has `aria-live`), so a screen reader gets no announcement of the new hint; the legacy ladder uses `window.confirm`, and its text "This question will count as solved with assistance" is shown even when the question is already solved. Not tested with a screen reader or axe by anyone.
- M-12 When `appendEvent` returns null for `writeBlocked` (newer or unreadable record), `recordPyAttempt` (`pyPractice.ts:45`) and `recordDailyCheck` (`dailyExercise.ts:62`) return before updating stats, activity and completion, so a protected record also loses in-session Python stats and Daily passes. Python failures without code are never deduped (`progressPort.ts:58`, `SessionRunner.tsx:176`, `PythonAssessmentPage.tsx:172`): a double fire counts twice.
- M-13 `sqlOutcome` (`progress.ts:311-312`) falls back to wall-clock `solveSec` (time since the question was first opened) to decide "slow"; `signals.ts` states wall-clock is never used. Only affects the `helps` counter, not the first stage. C's note that difficulty, mistakes and failed attempts are not passed to the first-solve schedule still holds.
- M-14 `signals.dueNow` (`signals.ts:321`, counts every `Progress.revision` entry with `due <= today`) is a second "due" figure: the dashboard weak-topic rows and the mastery reasons ("N due now") use it, while the due total, Review page and recommender use `dueItems`. They differ for legacy-unscheduled solved SQL (in `dueItems` only), `day:` entries without completion and removed items (in `dueNow` only). `dailyProgress.dueRevisions` (Daily page) is a third path for lesson days. Flashcards are counted apart by design.
- M-15 `useLearnerModel` freezes `now` inside `useMemo` (`lib/learning/index.ts`): a dashboard left open across midnight keeps yesterday's due items until progress changes. `catalogue()` is built three times per compute (facade, signals, recommend).
- M-16 Test quality: the R11 test cannot catch H-05 (above). R11 and R12 each have one combined fixture; the contract asks for a passing and a failing fixture per rule. `siteDashLearnerUi.test.tsx` replaces the engine with a double (fine for UI, but the real engine is only covered by `siteDashLearnerEngine.test.ts`). No test pins H-01 or H-02.

## Checked and found sound

- Additive model: `events`, `stage`, `helps`, `understoodAt`, `mockTopics` are optional everywhere; old records load (`read()` uses `{...EMPTY, ...p}`), `validateProgress` ignores absent `events`, `mergeProgress` leaves a record without events untouched, `importProgress` "replace" is the only path that drops local events.
- Event dedupe: SQL double click (same normalised query and verdict within 2 s) is one attempt and skips counters, schedule, mistake and session (`PracticePanel.tsx` uses the boolean); a different query or a retry after 2 s is kept; ids are time plus fingerprint hash, explicit ids idempotent; merge is a union by id then pruned; sort/prune use string ISO order (fine for `toISOString` output). Hints are written once per level for SQL (`recordHint` returns early when `hintLevel >= level`).
- Workspace and legacy ladder never render the solution before the explicit request (`ExplanationPanel.tsx`, `HintLadder.tsx`, `shown = ladder.filter(level <= opened)`), legacy test ids (`Show level N`, `data-help="hint-ladder"`) kept.
- Mastery: highest state with all lower criteria met, step down when stale (`m.proficient.fresh`), `cap()` handles small topics, one-difficulty topics skip `m.proficient.medium`, no evidence gives `not-started`, a lesson view cannot change any signal (SQL solved is `solvedAt`, Python is `lessons["py:<slug>"]` set only by a passing check), unmapped Daily refs are ignored. Doc table in `DATAFORGE_MASTERY_MODEL.md` matches `MASTERY_RULES` (checked row by row). Recommendation table in PHASE5_A_NOTES matches `RULES` bases and `REC` values. Revision table R1-R12 in PHASE5_C_NOTES matches `SCHEDULE_RULES` and `scheduleRevision`.
- Assessment: runners are the real `PracticePanel` (PGlite) and `runPythonTask` (Pyodide); no simulated pass; "not reached" excluded from scores; the item order is reproducible from the stored seed; reload resumes the run and an expired timer closes it; empty pools disable Start; hydration: page shell renders the same placeholder on server and first client render and the engine loads after mount.
- Quota: F's worst case (4.9 MB) needs 2000 revision items, 2000 mistakes and 2000 Daily days with full drafts. A learner who completes the 180-day programme plus most of the 320 SQL/Python items should sit near 1 to 2 MB (my estimate, not measured). On `QuotaExceededError` `write()` keeps the in-memory record and shows the existing storage notice; nothing is retried or trimmed. Each state push now carries about 144 KB of events at the cap.

## What I could not verify

- A build: entry-chunk size, whether Vite warns about `topics.ts` being both static and dynamic, prerender output (no `dist` exists; I did not build).
- Any rendered page, dark/paper theme contrast, reduced motion, screen reader or axe behaviour, Firefox and WebKit.
- `tsc` and `eslint` for the whole tree (E and others were still editing); the dashboard files may have changed after I read them.
- Real Supabase sync, stale-bundle overwrite and two-tab races (F's own gaps; I only read the code).
- Python assessment items end to end (Pyodide), and the SQL draft behaviour of `PracticePanel fresh` on reload mid-run.
- The 1,100 `generic` and 250 `leak` hint violations were not re-derived; I read the baseline file and the gate test only.
