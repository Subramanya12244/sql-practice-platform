# Phase 5 fix agent FB: notes

Scope: findings H-01 (UI and recording side), H-07, M-09, M-02, M-11, H-09/M-10 documentation, from `PHASE5_H_REVIEW.md`. FA owns the signals side of H-01.

## Findings, fixes, tests

All tests are in `frontend/src/test/siteHintFixFB.test.tsx` (14 + 1). Each was written first and failed on the old code (8 failed, plus the weaker M-02 test, which I tightened so it cannot pass inside the 2 s dedupe window).

| Finding | Fix | Tests |
| --- | --- | --- |
| H-01 | `progress.recordHint` and `markRevealed` return before touching anything when `solvedAt` is set (no flags, no session note, no events). `HintLadder`: the confirm text mentions assistance only when unsolved; when solved the intro line says looking changes nothing earned; "You solved this independently" stays. Viewing still works on all three ladders (workspace already guarded). | `FB H-01 ...`: store calls leave flags and events alone; unsolved still records; HintLadder walk to level 5 after a clean solve keeps flags and text; confirm text unsolved vs solved; Solution tab after a clean solve |
| H-07 | `QuestionPage` Solution tab: approach, solution and why render only after the learner opens the matching `<details>` (state set in `onToggle`, reset on question change, `key` per question). Native `details/summary`, same labels, still keyboard reachable. Reveal recording unchanged for unsolved. | `FB H-07 ...`: SSR `renderToString` has none of the three texts; client shows nothing before toggle, each after its toggle; details/summary markup and labels kept |
| M-09 | Solution tab calls `recordHint(n, SOLUTION_LEVEL, stageOfLevel(...))`; `recordHint` also derives the stage when the caller gives none, so `lvl` on a hint event is always 1..4. | `FB M-09`: Solution tab reveal writes lvl 4 |
| M-02 | New rule HINT.event-once (`hintStageLogged` in `lib/learning/hintStages.ts`): one hint event per item per STAGE. Applied in `emitHintEvent` (Python page, `LessonUi`, workspace Python and Daily ports all go through it, so no page edit was needed) and in `recordHint` (level 4 after level 3 adds no event; `hintLevel` still stores 4). F's 2 s dedupe window is untouched. Scope is the stored log (capped 1000 events, 120 days), so a pruned event could be written again. | `FB M-02`: Python and Daily reopen a day later adds nothing; stage 3 levels 3 and 4 10 s apart = one event (SQL and Python); different stages and items stay separate |
| M-11 | `HintLadder` and workspace `ExplanationPanel` have an always-present sr-only `role=status aria-live=polite` element (`data-testid="hint-announcer"`), empty on mount, set on reveal to "Stage N of 4, Name: <hint text>" (solution: a short sentence, not the code). New helpers `stageSpoken`, `spokenText` in `hintStages.ts` (the spoken label has no middle dot so the existing stage-label queries still match once). | `FB M-11`: empty on mount, filled on reveal in both ladders; `spokenText` keeps underscores and blanks |
| H-09, M-10 | `hint-quality-report.ts` now writes section 12 "Accepted debt": baseline entries per rule and domain (leak 250: Python 27, Daily 223; generic 1100: Python 138, Daily 962; duplicate 39: SQL 16, Daily 23; short 4; missing 1), plan to shrink, and the "gate passes means no violation outside the baseline, not that rule 6 is met" qualifier, plus the old-Python-session-counts note (no migration, by decision). Report regenerated. | `npx vite-node scripts/qa/hint-quality-report.ts` -> 0 outside baseline, 0 stale |

Existing tests changed: none. Files edited: `pages/QuestionPage.tsx`, `components/HintLadder.tsx`, `workspace/panels/ExplanationPanel.tsx`, `lib/learning/hintStages.ts`, `lib/learning/hintRecord.ts`, `lib/progress.ts` (only `recordHint`, `markRevealed`, one import), `scripts/qa/hint-quality-report.ts`, `docs/DATAFORGE_HINT_QUALITY_REPORT.md` (generated). `PythonPracticePages.tsx` and `LessonUi.tsx` needed no edit.

## SEO check (H-07)

The search index (`lib/searchIndex.ts`), JSON-LD (`LearningResource` uses `objective`/`problem`; FAQ uses followups), and the meta description do not use the solution, approach or why text. Nothing relied on it. No existing test relied on it either.

## Not fixed, report to coordinator

1. The prerendered HTML still carries the full question (solution, approach, why, mySolution, referenceQuery) in the `<script id="__PAGE__">` hydration JSON written by `scripts/build-site.mjs`, and `public/data/q/<slug>.json` is public. So "no solution in the HTML bytes" is false even though the rendered DOM and `renderToString` output are clean (checked in Chrome with scripts removed from `page.content()`: nothing before the toggle). Fixing it means stripping those fields in `build-site.mjs` and loading them on demand in `entry-client`, `QuestionPage`, `HintLadder` (`sqlQuestionToExercise` needs `solution`) and `PracticePanel`. Not in my files; needs a decision.
2. Legacy ladder still uses `window.confirm` (siteHintStages tests spy on it and count calls). Left; an inline confirmation would change those tests.
3. Question page also renders `q.takeaway`, `myMistakes` and interview follow-up answers in closed panels; these can hint at the pattern (the takeaway names it). Not changed.
4. `recordAttempt` writes `lvl: prev.hintLevel` (a level) on attempt events (M-09 second half; F's file).

## Verification

- Targeted vitest (siteHint*, siteQuestion*, siteWorkspace*, siteLessonWorkspace, siteSqlHintContent, sitePyPractice*, siteDailyA11yStates, siteLearningEvents*, siteSqlPractice*, sitePractice, siteProgress*, siteMistake*, siteRevision*): 52 of 53 files pass. The one failure, `sitePractice.test.ts` "insights ... ranks a struggled-with topic weakest", is FA's area (`weakness` removed from `TopicScore`, tsc says the same).
- tsc: no errors in my files; remaining errors are in FA/E files and tests (`siteFaFixes`, `PlannerWeek`, `PerformancePage`, `siteLearningInsights`, `sitePlannerWeek`, `sitePractice`).
- eslint clean on my files (`scripts/` is in the ignore list).
- Rendered check: private build `dist-site-fb`, port 5612, Chrome, 1440x900 and 390x844, screenshots read. `/questions/q28-customers-with-no-orders`: Hints tab gives 1,2,3,4 list items one per click; announcer text is "Stage 3 of 4, Structure: SELECT ... ___ ..."; solution, approach and why not in the DOM (scripts excluded) before the toggle; after "Reveal the solution" the solution and why appear; 0 console errors at both widths. The first-run Welcome tour overlay covers the lower right (pre-existing). Build dir deleted, server stopped.
- Not verified: a real screen reader or axe run; Firefox and WebKit.
