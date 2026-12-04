# Phase 5, agent C: Smart Revision System

Scope: extend the existing revision scheduler (`Progress.revision`, `lib/revision.ts`) and the Mistake Notebook (`Progress.mistakes`, `lib/mistakes.ts`). No second scheduler, no second collection. `Progress.version` stays 1; every new field is optional.

## What was done

Defects from audit 2.3 (each has a regression test in `src/test/siteRevisionDefects.test.ts`):

1. `revisionStats` pollution. `rev: true` is now written only for outcomes made through a review path (`Outcome.review`). An ordinary wrong submit is no longer counted. Old saved history keeps whatever `rev` flags it had (cannot be told apart from real reviews).
2. Double `nextRevision` on a wrong review submit. Inside a review session a review scope is open for the item (`beginReviewScope`), so `recordAttempt` does not schedule and `reviewQuestion` writes the one entry (with the real lateness). Outside a scope (old callers) `reviewQuestion` detects that the same submit wrote the entry in the last 5 seconds and upgrades it to a review instead of writing a second one (lateness is not known in that case and is left unset).
3. `schedulePython` same-day climb. A pass on a day that already has a pass does not climb (rule R12, `advancedToday`). The same guard covers `scheduleDayReview` and `reviewRef`. The UI fires `onSolved` and `onCheckResult` both, which used to climb twice.
4. First correct solve after earlier failures: stage 0, due tomorrow (rule R2). Applies to SQL, Python and Daily.
5. Sync of review data: `reviewQuestion` pushed only `sink.question` (the question row), so `revision` never reached the account. It now calls `sink.state`. Tested against `siteSyncFake` (the review appears in the account's state blob).
6. One `addDays` (`revision.addDays = learnerDay.shiftDay`; `insights.addDays` re-exports it) and one `neededHelp(outcome, kind)` in `revision.ts`, used by `learningInsights` (hint-habit). Python hints now count as help from hint 1 (the old schedule used level 2 for both, the insight used 1 for Python; one rule now: SQL level 2, Python any hint).
7. `dueItems` (contract signature) is the one due selector. `insights.dueQuestions` is a view over it, `learningInsights` overdue, `LearningAnalytics`, `PlannerWeek` and the review page use `dueSummary` / `dueItemsOn`. The dashboard (agent E) reads the engine's due items.

New, on top of the fixes:

- Schedule inputs: difficulty, overdue days, failed-attempt count, hint dependency (`RevItem.helps`), mistake count and subsequent performance. See the rule table.
- Revision sessions on `/review` (start from the due queue or one topic or one item; SQL and Python re-solved inline with `PracticePanel` and `PythonWorkspace`; Daily exercises and lessons by self-report with a link; in-session retry; mark understood; skip; summary; revision streak; improvement per week).
- Notebook: Retry opens a revision session (`/review?item=<ref>`), repeated mistakes named, next review shown, "Revise this topic", and "I understand this now" now also works for rows rebuilt from older progress (it uses the row's `seed`).
- Legacy `reviewBox` / `reviewDue`: writes retired in `reviewQuestion` (still read as the fallback for solves from before the ladder; still synced as they were because the account row has the columns). `cards` (flashcards) and `answers` are separate Leitner systems and untouched.

## Schedule rules (code: `SCHEDULE_RULES` and `RULES` in `lib/revision.ts`; shown on `/review`)

Ladder `LADDER = [1, 3, 7, 14, 30]` days. Rules are applied in this order, the first matching branch decides the stage.

| Id | Rule | Constants |
| --- | --- | --- |
| R1-miss | Wrong answer: stage 0 (1 day), streak 0 | `incorrectDays` 1 |
| R2-first | First correct after only misses (or the first ever): stage 0 (tomorrow) | |
| R3-help | Correct but needed help: same stage. Help = slow, hint level >= 2 (SQL and Python alike: `HELPED_MIN_LEVEL` from `hintStages.ts`; level 1 is a free concept hint), >= 3 attempts, >= 3 failed attempts | `helpHintLevel` (= `HELPED_MIN_LEVEL`), `manyAttempts` 3, `slowMinutes` 15, `slowFailedChecks` 3 |
| R4-dependent | Help needed twice in a row (`helps >= 1` before): one stage back | |
| R5-climb | Clean correct: +1 stage (capped at the top) | |
| R6-fast | Fast clean answer after 2 clean in a row (1 on Easy): +2 stages | `fastShare` 0.5, `skipAfterClean` 2, `skipAfterCleanEasy` 1 |
| R7-recall | Clean answer overdue by >= max(3 days, one whole gap): +2 stages (one extra) | `lateRecallDays` 3 |
| R8-lapse | Correct with help after that long wait: one stage back | `lateRecallDays` 3 |
| R9-repeat | Hard problems and problems with >= 3 recorded mistakes: no R6 or R7 bonus | `repeatMistakes` 3 |
| R10-shaky | >= 2 misses in the last 3 outcomes: a clean answer holds the stage | `shakyWindow` 3, `shakyFails` 2 |
| R11-understood | "I understand this now": next gap one stage longer, due never moved past `understoodMaxDays` (14) from today, never shortened, `streak` untouched (cannot become mastered); cleared by the next outcome; "not understood" restores exactly the schedule the mark replaced (`understoodFrom`) | `understoodMaxDays` 14 |
| R12-day | One step up per item per day (callers use `advancedToday`) | |

Mastered (review status, unchanged): top stage and `masteredAfter` (3) correct in a row. Opening a lesson or a problem never schedules or masters anything.

Fixtures: each rule has a passing and a failing case in `siteRevisionRules.test.ts`.

## `dueItems` (the one due selector)

`dueItems({ progress, index, exercises, now })` returns contract `DueItem[]`; `dueItemsOn(inputs, today)` takes a day key; `scheduledItems` returns everything scheduled (due or not, for topic sessions); `dueSummary` gives `{ due, overdue, today, upcoming }`.

Contents: SQL and Python with a schedule, SQL solved before the ladder (3 days after solving, or `reviewDue`), marked concepts (due today), Daily exercises with a notebook entry (`daily:<dayId>#<exId>`: its own `RevItem` if it has one, else due the day after the last miss; skipped when understood and unscheduled), completed Daily days (`day:<id>`). Ordered: overdue days (desc), mistakes (desc), difficulty (Hard first), ref.

Notes: Daily items carry no difficulty (`Medium` is used for ordering only). A Daily day's domain is a heuristic (python when its phase title or topics say so). Topic ids use agent A's `topics.ts` when the file exists (picked up with `import.meta.glob`, so this module does not break while it is absent) and `<domain>:<existing slug>` otherwise.

## Sessions (`lib/revisionSession.ts`, `components/review/SessionRunner.tsx`, `pages/ReviewPage.tsx`)

- Queue: `SESSION_SIZE` 10 items; due queue, or one topic (due first, then soonest), kind filter, or one item (`?item=<ref>`).
- The first result for an item is the scheduled review (`reviewQuestion` / `reviewRef` / `schedulePython` in a review scope); retries are attempts only (the grader and the notebook count them as always) and never change the schedule again in this session.
- "I don't remember: show the answer" is a miss with no graded attempt; a later pass after seeing the answer is not credited as fixed.
- Mark understood: `setMistakeUnderstood(ref, true, seed)`, rule R11.
- Summary counts only recorded steps (remembered on first try, missed, fixed on retry, still to work on, understood, skipped, next review from the saved schedule). With nothing reviewed it claims nothing.
- Revision streak: `revisionStreak` = days with at least one scheduled review (`history[].at` where `rev`), under `learnerDay.STREAK_RULE` (one missed day allowed). Only the last 20 outcomes per item are kept, so very old days can be missing.
- Improvement over time: `improvementOverTime`, reviews remembered per Monday-start week for 8 weeks; needs reviews in >= 2 weeks (`IMPROVEMENT_MIN_WEEKS`), else the page says the history is too short.
- Mastery feedback: a graded review writes `appendEvent`-compatible `{ t: "review", ref, ok }` through `nextEvents` inside the same `write()` (so one action is one write). Self-reported Daily outcomes are deliberately not logged as events (not evidence).

## Files

Owned and edited: `lib/revision.ts`, `lib/revisionSession.ts` (new), `lib/mistakes.ts`, `pages/ReviewPage.tsx`, `pages/MistakeNotebookPage.tsx`, `components/review/SessionRunner.tsx` (new).
`lib/progress.ts`, only: `reviewQuestion`, `schedulePython`, `scheduleDayReview`, `setMistakeUnderstood`, new `reviewRef` (generic review writer), new `ReviewOpts`, helper `reviewEvents`, plus one hook in `recordAttempt` (F's function): `&& !inReviewScope(...)` so a submit inside a review scope does not schedule (the review writes the one outcome).
Minimal edits outside my files (re-read before editing, listed here as the contract asks): `lib/solveSessions.ts` (`activeTiming` also returns `difficulty`, one line), `lib/insights.ts` (`dueQuestions` is a view over `dueItemsOn`, `addDays` re-exported), `lib/learningInsights.ts` (uses `neededHelp` and `dueSummary`), `components/LearningAnalytics.tsx` and `components/PlannerWeek.tsx` (use `dueSummary`).

## Existing tests updated (intended changes)

- `siteRevision.test.ts`: the `rev`/`late` test now passes `review: true` (an ordinary outcome no longer counts); the store flow test expects a same-day re-solve not to climb (R12).
- `siteMistakes.test.tsx`: the notebook Retry link is `/review?item=sql%3A1` (was the plain question page).

## Tests

`siteRevisionRules.test.ts` (rules, old data, due selector, streak, improvement), `siteRevisionDefects.test.ts` (defects 1 to 5, review writer, events, understood effect), `siteReviewSession.test.ts` (session logic), `siteReviewSessionPage.test.tsx` (the page: prerender shell, due counts, session, retry, topic filter, understood, Python, Daily, `?item=`, improvement), `siteMistakesReview.test.tsx` (notebook). Run: `cd frontend; TZ=UTC npx vitest run src/test/siteRevision src/test/siteReview src/test/siteMistakes --poolOptions.threads.maxThreads=2`.

## Open issues

- Not verified in a browser: the rendered /review page (1440/820/390, dark and paper, reduced motion) and the real `PracticePanel` / `PythonWorkspace` inside a session (tests use stubs that make the same store calls). The QA agent should drive `/review` and `/mistakes?` with Playwright.
- `sqlOutcome` (in `recordAttempt`, F's) does not pass difficulty, mistake count or failed attempts, so R6/R7/R9 difficulty and repeat inputs apply on the review and Python paths, not on a first-solve schedule.
- `Progress.sessions` and the review page: sessions in `/review` do not start the solve timer, so `fast`/`slow` are unknown for review re-solves (only hints and failed attempts feed the rules there).
- Daily exercises and lessons are self-reported in a session (the lesson page is the graded retry). They move the schedule; they are not logged as mastery events.
- Old `rev` flags written by the previous code stay as saved (reviews count may include ordinary misses made before this change).
- `reviewBox`/`reviewDue` are still read (fallback) and still present on old records; removing the fallback needs a data migration that was not done.
- Account merge of `understoodAt`: ties on `last` go to the later `understoodAt`; a later `last` on the other device wins whole (the same latest-outcome rule as before). Mistakes still merge by max count.
- Python stats live outside Progress (`sqlp.py.stats`), unchanged.

## Fix round (agent FC, see PHASE5_FC_NOTES.md)

- R3 help threshold is one constant for both languages (H-04). R11 is capped and exactly reversible (H-05). `revisionStats` and the weekly series count graded reviews only; self-reported Daily reviews are reported apart (H-02). A correct review dropped by R12 is reported as such (`reviewRefResult`, M-04).
