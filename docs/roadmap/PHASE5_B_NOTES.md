# Phase 5, agent B (progressive hints): notes

Status: built; verification in the last section. The baseline section below is what G1 and G2 need.

## What was built

- `lib/learning/hintStages.ts`: the one stage model. Levels 1..5 map to stages 1,2,3,3,4 (`HINT_RULES`, `stageOfLevel`, `levelsOfStage`); `stagedHints(ex)` gives the reveal order (levels with text, then the solution with its explanation); `mayReveal`/`nextLevelAfter` are the reveal rules (next available only, never a skip); `hintsFor(ref)` (sync, from `registerHints`) and `loadHintsFor(ref)` (async, through the shared sources incl. enrichment) are the contract functions; `isHelpedLevel`/`HELPED_MIN_LEVEL = 2` is the single "helped/assisted" threshold.
- Both ladders render from it: `workspace/hints.ts` (rules, used by `useExerciseSession` and `ExplanationPanel`) and the legacy `components/HintLadder.tsx`, now a thin view: it builds `sqlQuestionToExercise(q)`, merges enrichment, and uses the same levels, labels and content as the workspace. Props (`q`, `notes`), `data-help="hint-ladder"` and the `Show level N` buttons are unchanged; the stepwise "Next hint" reveal of the approach is gone (stage 2 shows the approach as the workspace always did).
- Stage 4 = level 5 = reference solution plus "Why it works" (`solution.explanation`). For SQL that is now `why` + `Takeaway` (was only the takeaway); level 4 is now the pitfalls only (was why + pitfalls), so the reasoning is behind the solution request. Python: `task.explanation`. Daily: none exists (empty; shown as "No written explanation").
- Explicit reveal only: nothing opens by itself; the solution is not in the DOM until requested (tests assert it); the solution still asks for confirmation while unsolved.
- Recording: SQL goes through `progress.recordHint(num, level, stage)` (store keeps the level, F's code writes the hint event with the stage and the reveal event at level 5). Python and Daily call `emitHintEvent(ref, level)` (`lib/learning/hintRecord.ts`, uses `appendEvent`): workspace port (Python), `dailyPort.recordHint` (Daily, both embedded workspace and, via a one-line hook, the in-page `LessonUi` hint button), `PythonPracticePages` hint button.
- `SolveSession.hints` decision: it is the highest ladder LEVEL (1..5) for SQL and Python, same as `QuestionProgress.hintLevel`. The Python page used to pass a count; it now passes `levelOfAuthoredHint(k, n)` (the level `distributeHints` gives that bullet), so the page and the workspace agree. Events carry the stage. Helped threshold: level >= 2 everywhere (`isHelpedLevel`); applied in `solveAnalytics` (two lines).
- Quality: `lib/learning/hintQuality.ts` (rules Q.leak, Q.duplicate, Q.missing, Q.order, Q.short, Q.generic; thresholds in `QUALITY`), `src/test/hintCorpus.ts` (real corpus), `src/test/siteHintQuality.test.ts`, `src/test/siteHintStages.test.tsx`, `scripts/qa/hint-quality-report.ts` (report and baseline tool), `docs/DATAFORGE_HINT_QUALITY_REPORT.md` (generated).

## Edits to files I do not own (all small; re-read before editing)

- `workspace/panels/ExplanationPanel.tsx` (stage labels, explanation inside the stage 4 item), `workspace/progressPort.ts`, `workspace/dailyPort.ts` (hint hook), `pages/PythonPracticePages.tsx` (one line: level + event), `components/daily/LessonUi.tsx` (one line + 2 imports), `lib/solveAnalytics.ts` (two threshold lines + import), `lib/solveSessions.ts` (comment only).
- Existing test updated for an intended change: `siteWorkspaceCoreSources.test.ts` (the pinned import list of `progressPort.ts` gains `hintRecord` and `hintStages`; the SQL hint call now has the stage as third argument).
- Not changed, integration points for the coordinator: `lib/learning/signals.ts` lines ~186 and ~197 still use `s.hints >= 2` and `s.hints > 0` for the helped test; use `isHelpedLevel(s.hints)` from `hintStages.ts`. `lib/revision.ts` `RULES.helpHintLevel` is 2 and agrees.

## Baseline allowlist (content quality ratchet)

- Location: `frontend/src/test/fixtures/hint-quality-baseline.json`
- Test: `frontend/src/test/siteHintQuality.test.ts` (runs on the real data: 150 SQL questions with enrichment merged, 170 Python exercises with enrichment merged, Daily guided exercises).
- Rule: the test computes every violation from the real content. A violation whose key is in the baseline passes. A violation that is NOT in the baseline fails the test (a new problem). A baseline key that no longer occurs also fails the test ("stale entry, delete it"), so the file can only shrink as content is fixed.
- Key format: `<exercise id>@<where>`
  - `sql:<slug>@L1..L4` (ladder level the problem is in), `py:<slug>@L2`, `daily:<day>#<ex>@L4`
  - missing stage: `<id>@stage1`, `@stage2`, `@stage3`, `@stage4`, `@explanation`
- File shape:
  ```json
  { "version": 1,
    "leak":      ["sql:foo@L3"],
    "duplicate": ["py:bar@L2"],
    "missing":   ["py:bar@stage3"],
    "order":     ["sql:foo@L2"],
    "short":     ["py:bar@L2"],
    "generic":   ["sql:foo@L1"],
    "duplicateAllow": [{ "text": "<normalised hint text>", "reason": "why these items may share it" }] }
  ```
  A trailing `*` in a key is a prefix wildcard (used only for facts that are true of a whole source, such as `daily:*@explanation`).
- To fix an item: edit the content (SQL: enrichment JSON, Python: `## Hints` blocks or enrichment), then run
  `cd frontend && npx vite-node scripts/qa/hint-quality-report.ts --shrink-baseline`
  which deletes the entries that no longer occur (it never adds one) and regenerates `docs/DATAFORGE_HINT_QUALITY_REPORT.md`.
  Then run `TZ=UTC npx vitest run src/test/siteHintQuality.test.ts`.
- The rule definitions (leak = token overlap and statement containment, thresholds) are constants in `frontend/src/site/lib/learning/hintQuality.ts` and are listed in the report.
- Do not add entries to the baseline by hand to silence a failure. If a duplicate is intentional, add it to `duplicateAllow` with a reason.

## Verification

Ran: `npx tsc --noEmit -p tsconfig.json` (clean at the end), eslint on every file I touched (clean), `TZ=UTC npx vitest run` on siteHintQuality (29), siteHintStages (25), siteWorkspaceCoreSources (34), siteWorkspaceCoreUi, siteWorkspaceDailyParity, siteWorkspaceEnrichment, siteSolveAnalytics, sitePractice: 8 files, 243 passed, 25 skipped (pre-existing skips). `siteMistakes.test.tsx` failed once on MistakeNotebookPage (agent C's file, not hint related).
Rendered: private build (`DF_DIST=dist-site-b`), port 5602, Chrome, `/questions/q28-customers-with-no-orders`, Hints tab at 1440 and 390: nothing shown before the first click, one stage per click ("Stage 2 of 4 - Approach (level 2)" etc.), solution and "Why it works" only after level 5 (dialog accepted), no console or page errors, progress held `hintLevel 5` and events `hint:1, hint:2, hint:3, hint:4, reveal`. (Level 4 produced no second stage-3 event: the log dedupes it.) Screenshots read: scratchpad `b-shots/{1440,390}-{0-closed,1-level4,2-solution}.png`. dist dir deleted.
Not verified: the Python page and Daily lesson hint buttons in a browser (unit-tested at the port level only); workspace ladder rendered in a browser (covered by jsdom tests); Firefox/WebKit.

## Open issues

- Baseline today: leak 250 (27 Python deliberate fill-in-the-blank L4 skeletons, 223 Daily guided), duplicate 39 (SQL 16, Daily 23), missing 1 wildcard (`daily:*@explanation`), short 4 (Daily), generic 1100 (Python 138 template stage 1, Daily 962). SQL leak is 0 at the time of the last run (G1 content). G2's deletions were already absent because the baseline was generated from their finished content.
- Daily has no explanations and its last hints quote solution code; independent exercises have no hints (policy); Projects tasks have no hint field.
- Stage 3 holds levels 3 and 4, so a learner who opens both produces one stage-3 event (deduped).
- The Python practice page still shows a flat list of authored bullets (not the five-level ladder); it now records levels consistently.
- `signals.ts` helped threshold lines (see above).

