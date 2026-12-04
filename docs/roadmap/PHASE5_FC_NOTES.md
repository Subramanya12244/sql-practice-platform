# Phase 5 fix agent FC: notes

Scope: findings H-05, H-06, M-05, H-08, M-04, M-12, H-04 (revision part), H-02 (revision part) of `PHASE5_H_REVIEW.md`. Paths under `frontend/src/site/` unless stated. No git write command was run. Test files are in `frontend/src/test/`.

## Findings, fixes, tests

### H-05 mark understood (lib/revision.ts)
- Fix: `understoodRevision` caps the due date it sets at `addDays(today, RULES.understoodMaxDays)` (14) and never shortens. The schedule it replaces is stored on the item as `understoodFrom {stage, interval, due}` (optional, additive; cleared with `understoodAt` by the next outcome because `scheduleRevision` builds a fresh item). Un-marking restores exactly that, so stage 3 does not drop to 2 and a mastered item stays mastered. A mark saved before this fix (no `understoodFrom`) steps back only below stage 3 (where the mark certainly advanced it); from stage 3 up it keeps the schedule. R11 rule text now reads the constant.
- Tests (siteRevisionFC): "a mastered item (stage 4, streak 3) never gets a due date past 14 days...", "a stage 4 item whose due is already further out...", "stage 3: marking changes nothing...", "stages below 3 still step up...", "marking an item with no schedule seeds one...", "an old saved item marked before this fix...". The R11 test in siteRevisionRules now uses a stage-4, streak-3 mastered item and asserts `isMastered`, the 14-day cap and exact restore, so it can fail.

### H-06 assessment correctness (components/assess/*, lib/learning/assess.ts)
- Fix: run state keeps `firstTry` (the first graded submission passed; `current.first`). `RunItem.ok` stays "passed eventually". `toResult` reports `ok` = first-try pass plus `passed` and `attempts` (`ScoredItem`, optional fields; the frozen contract type is untouched). `assistedHints(item)` adds 1 for a retried pass so `nextDifficulty` holds instead of stepping up. Results page: headline "N of M correct on the first try", "K passed eventually (J needed more than one try)", per-item "Passed after N tries", an explicit note on what counts. Past runs: "3/5 correct on the first try, 4 passed". Setup bullet explains it. Setup text uses `fixedMixText()` (reads `ASSESS_RULES.fixedMix`).
- Event contract for FA (signals.ts `assessed`, not edited by me): `assess` event `ok` = FIRST-TRY pass, so `assessed.correct` already counts first-try passes only with no change in signals.ts; `n` = graded submissions; `kind: "retry-pass"` marks a pass that took more than one try (`ok` false). `ok` false without `kind` = not passed. `recordAssessmentItem` treats a caller that only has `ok` + attempts > 1 as retry-pass. `lib/learnerView.ts` `assessmentRuns` (agent E) derives its own run list from the same events: it should read `kind === "retry-pass"` if it wants to show "passed eventually".
- Tests (siteAssessFC): first-try flag cases, difficulty holds after a sixth-try pass, old stored run, event fields (3 cases + a caller with only ok+attempts), history/totals, results page text, setup text from the constant (mutates `ASSESS_RULES.fixedMix` and restores it).

### M-05 double Skip (assessSession.ts, PracticeAssessment.tsx)
- Fix: `closeCurrent(..., "skip")` with no attempt is ignored when the open item opened less than `SKIP_GUARD_MS` (800 ms) ago; `advance` returns when nothing was closed. A deliberate skip inside 800 ms of an item opening is also ignored (accepted trade-off).
- Test: "a second skip right after the first ... is ignored" (siteAssessFC).

### H-08 events (lib/learning/events.ts, lib/progressValidate.ts, lib/progress.ts, assessSession.ts)
- Fix: `nextEvents` runs `cleanEvent`: non-finite or wrongly typed optional fields (lvl, sec, n, ok, kind, sid) are dropped, an unusable event (bad ref, type, id, time) is not stored (`event: null`). `read()` calls `dropBadEvents`: when only `events` is malformed, bad events are dropped one by one (a non-array field is dropped), the raw text is saved with `keepBackup` first, the rest of the record loads. A genuinely corrupt other section still rejects the record. `validateProgress` stays strict (imports: a bad file is rejected whole, existing tests pin this). `loadRun` validates the whole stored run including `current.startedAt`, `startedAt`, `endsAt`, plan and results shapes; an invalid run is discarded (the page shows setup).
- Tests (siteLearningEventsFC, siteAssessFC): NaN/Infinity fields dropped; typed fields dropped; NaN lvl through the writer then a fresh load keeps the record and no backup; malformed events in storage dropped and the rest loads (and a backup is taken); non-array events; corrupt `questions` still rejects; old record and good events take no backup; import still strict; `loadRun` cases (null/NaN/string startedAt, bad attempts, bad results, finished run still loads).

### M-04 same-day guard (lib/progress.ts, lib/revisionSession.ts, components/review/SessionRunner.tsx, pages/ReviewPage.tsx)
- Fix: `reviewRefResult` returns `{item, scheduled, reason?: "same-day"}`; `reviewRef` is a wrapper returning the item; `reviewQuestion` now returns the result. The runner flags the step (`markUnchanged`, `SessionStep.unchanged`; for Python a pre-check with `advancedToday`; for Daily the result). Headline: "Remembered. Already reviewed today, so the schedule did not change." Decision: the pass still counts as remembered in the session summary (it happened), the summary says how many "had already passed today, so the schedule did not change"; no history entry and no `review` event are written (R12 as written), so mastery does not see it.
- Tests: siteRevisionFC (result object, session summary), siteReviewSessionPage "M-04: a correct review of an item that already passed today...".

### M-12 blocked record and Python dedupe (lib/pyPractice.ts, lib/dailyExercise.ts, lib/progress.ts)
- Fix: `isWriteBlocked()` exported from progress.ts. `recordPyAttempt` and `recordDailyCheck` return early on a null event only when the record is not protected, so a deduped double fire still does nothing twice and a protected record still updates in-session stats, schedule, activity and completion (nothing reaches storage). A failed Python check with no code no longer gets a unique payload, so the stored log (item, verdict, session within 2 s) dedupes a double fire. Limits: a real second failed check with no code inside 2 s counts as the same check (callers that have the code pass it); on a protected record there is no log so a double fire still counts twice.
- Tests (siteLearningEventsFC): failed check twice with no code is one attempt (and a coded retry is its own); protected record Python check; protected record Daily pass; Daily double fire unchanged.

### H-04 (revision part)
- Fix: `helpHintLevelPython` deleted; `RULES.helpHintLevel = HELPED_MIN_LEVEL` imported from lib/learning/hintStages.ts; `neededHelp` keeps its `kind` parameter for callers but one threshold serves both languages; comments and R3 text updated. R3/R4 Python behaviour changed on purpose: Python level 1 (free concept hint) no longer counts as help, so a pass after only that hint climbs.
- Tests: siteRevisionFC "Python level 1 ... is not help"; siteRevisionRules neededHelp updated (see below).

### H-02 (revision part)
- Decision: `revisionStats` `week`/`all` and `reviewsByWeek` (hence "Remembered %" and the improvement trend) count graded reviews only. Self-reported Daily/lesson reviews are in the new `RevisionStats.self` and shown on /review as a visible note ("N this week, M in total, K remembered, not counted"). The revision streak still counts any review day (it is activity, not evidence). The mastery side (`signals.ts` S9, `h.self`) is FA's: S9 must skip `h.self` too.
- Tests: siteRevisionFC (stats, weekly series), siteReviewSessionPage "H-02: self-reported Daily reviews are shown apart...".

## Existing tests changed (intended changes)
- siteRevisionRules: neededHelp Python level 1 now false (H-04); R11 test uses a mastered item and the cap/restore (H-05, review item M-16).
- siteAssessSession: `closeCurrent` item now includes `firstTry: false` for a pass on try 2.
- siteAssess: `assessmentTotals` has `passed` and `retried`.
- siteAssessPage: results label "1 of 3 correct on the first try"; past run text "3/5 correct on the first try"; history rows carry `passed`.
- siteReviewSessionPage: two tests added (no existing assertion changed).

## Docs touched
PHASE5_C_NOTES (R3, R11 rows, fix-round note), PHASE5_D_NOTES and PHASE5_F_NOTES (fix-round notes), DATAFORGE_MASTERY_MODEL.md (difficulty step, assess event fields).

## Left / not done
- signals.ts S9 (self reviews) and `assessed` consumers are FA's. learnerView `assessmentRuns` (agent E) unchanged. ReviewPage session "Skip" button has the same double-click shape as M-05 (not in my findings, not changed).
- Verification run: targeted vitest, tsc and eslint on my files (see final message). Not run: browser, Firefox/WebKit, full suite. tsc errors that remain are in files owned by FA/E (learningInsights, plannerWeek, siteFaFixes, sitePlannerWeek tests) and were in flight.
