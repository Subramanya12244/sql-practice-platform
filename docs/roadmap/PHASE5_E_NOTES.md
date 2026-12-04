# Phase 5, agent E: learning dashboard integration

## What was done

The dashboard (`/dashboard`) is organised around three questions, each a ruled sheet in the Phase 4B ledger style (heavy rule, mono keys, `(N rows)` footers, no cards, ember only on the heat glyph):

1. **What you have learned** (`#learned`): one block per domain (SQL, Python, Pandas, NumPy) with the topic counts per mastery state as words, the started topics (all on "Show all") each with state word, glyph and the first line of `TopicMastery.reasons`. Beside it: recent improvement (from `signals.trend`), project completion, assessment results.
2. **What you are struggling with** (`#struggling`, keeps `data-help="learn-revision"`): weakest topics with their evidence, revision due (one total from C's `dueItems`, by domain, first five rows with links, flashcards counted apart), repeated mistakes.
3. **What to do next** (`#next-actions`, keeps `data-help="learn-next"`): `recommend()` output, the first as the wide line with `next.<kind>  <rule>` as the mono key and the `why`; plus the Daily lesson and the project (the only two kinds kept from `nextActions`).

Everything else (hero and goal, readings, activity strip, today's challenges, Daily skills, notes, bookmarks, achievements, missions, concept progress, modules) stays, below the three sheets. All `data-help` hooks used by the help tour still exist.

`/progress`: the topic mastery section is the same ledger (`DomainLedger all`), and the HTML report is built from the same model (pandas and numpy rows are prefixed with the domain; `extras.ts` is not mine, so its headings still say "Python category mastery"). Export, import, reset and the report are unchanged.

`/analytics` (coordinator decision 2): the strength groups and "Recommended next" now come from `useLearnerModel()`; the By-topic table takes solved counts and strength from the model. The `strength` insight is filtered out on that page (it spoke the old Strong/Developing scale).

## Facade

`lib/learning/index.ts` (`useLearnerModel()`, `computeLearnerModel`, `NOT_READY`) and `lib/learning/engine.ts` (the only importer of `topics`, `masteryModel`, `recommend`, which are loaded with dynamic `import()` after mount; `dueItems` is a static import because `lib/revision.ts` is already in the entry chunk). Returns `{models, recommendations, due, ready}` plus two additions: `topics` (labels and links) and `failed`. Not ready on server and first client render (a constant object, identical markup, fixed-height busy placeholder per sheet). Memoised over progress, loader data, py stats, sessions. An engine error gives `ready: true, failed: true` and each sheet says the model could not be computed. `index` and `exercises` are passed into `recommend()` so recommendations link a specific item.

Import it by its full path (`lib/learning/index`): `lib/learning.ts` (notes) sits beside the folder.

## View rules (`lib/learnerView.ts`; constants in `lib/dashboardModel.ts`)

No scoring here. Constants: `STRUGGLE` (min 3 graded attempts; failing at >= 40% of attempts, a repeated mistake, or revisions due; never proficient, mastered or not-started topics; ids `struggle.failing|repeated|revision`), `IMPROVE` (trend >= 0.15). The improvement line prints the engine's `trend` and `recentSuccess` as given and derives nothing from them (A's trend is last 5 against the 5 before, recentSuccess is the last 10, so "earlier = recent - trend" would be wrong). "Not enough history yet" shows when no topic has a trend.

## Honest states

New learner: "Nothing learned yet", "Nothing flagged", first steps (lesson, first SQL question, first Python exercise, plus Daily day 1 from `nextActions`) because `recommend()` returns `[]` with no evidence. No domain ledger, no bar, no zero chart. Saved data without events loads (tests with and without `events`).

Programme length placeholder: `programmeLength()` reads the bundled curriculum (common + one branch = 180) so "180-day programme" is no longer hard-coded; null (no number) if the branches differ.

## Removed

- `components/dashboard/DashboardPanels.tsx` (grep: no importers).
- `NextActions`, `RevisionLedger`, `ProjectsLedger` in `DashLedgers.tsx`, `PracticeLedger` (`insights.practiceNext`/`topicScores`) in `LearnPages.tsx`; the older dashboard reading of due counts.
- Legacy recommenders (after grep, only caller was `/analytics`): `solveAnalytics.recommend` + `Recommendation`, `learningInsights.recommendations`, and their tests. Lost on `/analytics`: the project and mock-interview suggestions (the dashboard still shows the project via `nextActions`). `dashboardModel.nextActions` has no weak-topic path; its revision/mistakes/practice branches and `revisionSummary`/`dueStat` stay (tests `siteStatsTotals`, `siteDashboardModel` use them); the dashboard passes zeros and keeps only the daily and project actions.

## Changed existing tests (intended)

- `siteDashMotionUi.test.tsx`: Due placeholder text is now "Revision items across SQL, Python and Daily" (the figure counts `dueItems`, no flashcards).
- `sitePerformancePage.test.tsx`: the Strong/Needs-practice lists and `Why:` of old recommendations became the model ledger and recommendations.
- `siteLearningInsights.test.ts`, `siteSolveAnalytics.test.ts`: the `recommendations` / `recommend` describe blocks removed with the functions.

## Tests

`siteDashLearnerModel.test.ts` (22: new, mid, advanced, legacy learner; rule boundaries), `siteDashLearnerUi.test.tsx` (14: SSR placeholder, populated and empty views, hook memoisation and failure, hydration over prerendered HTML with no recoverable error), `siteDashLearnerEngine.test.ts` (4: the real engine over saved-progress fixtures, perf), fixtures `siteDashLearnerFixtures.ts`. `e2e/learning-intelligence.spec.ts` (4 tests x desktop and mobile, 8 pass against a private build): three sections, links resolve to non-404 routes, first recommendation navigates, `/progress` state equals dashboard state, no overflow at 390, no console or hydration errors.

Perf (`useLearnerModel` compute on a cap-sized history: 150 questions, 170 exercises, 300 sessions, 400 active days, 150 revision items, 1000 events; Node, 20 reps): mastery + due + recommend 7.6 ms, view model 0.17 ms.

## Rendered review

Private build `dist-site-e` (deleted), real Chrome, `serviceWorkers: block`. Screenshots in `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/shots-e/`: `dashboard-{new,pop}-{dark,light}-{d,t,p}.png` (d 1440x900, t 820x1180, p 390x844; 12 files), `sec-*-{t,p}.png` section crops. All 12: overflow 0 px, 0 console/page errors, 0 hydration warnings. Read: pop-dark-d, new-light-p, sec-learned-p, sec-struggling-t, sec-next-actions-t. Not individually read: the other combinations (same layout, machine-checked for overflow and errors). After the lazy split I re-shot (pop, 1440/820/390, paper) with a seeded topic assessment: compact empty domains, "Show the NumPy topic" and the topic-assessment row (`2026-12-03 · SQL · weakest: LEFT JOIN (2/4)`) read in `sec-learned-p.png`; 0 overflow, 0 problems.

## Topic assessments (agent D)

Wired. No new store: `assessmentRuns(progress.events, model.items, model.topics)` groups `t: "assess"` events by `sid` (the same rule as D's `assessmentHistory`, but it also needs the topic of each item for the weakest topic, so it resolves items through the model's catalogue). `assessmentRows({mocks, python, topic})` merges them with the SQL mocks and the Python assessments, newest first. A topic row shows date, domains, correct/total and `weakest: <topic> (c/t)` (or "no topic missed"), and links to `/assessment/practice`. With no assessments the group says so and links the same route. Tests: `siteDashLearnerModel` (runs, weakest, ties, empty), `siteDashLearnerEngine` (real catalogue).

## Entry chunk: measured and lazy-loaded

Method: `origin/main` (worktree `sql-practice-platform-release`, 7985e75) built with `DF_DIST=dist-site-e-base`, this tree with `DF_DIST=dist-site-e`, same machine, quiet tree, `gzip -9` of every JS and CSS file `index.html` loads (the same two files load on `/dashboard`).

- First measurement, sheets in the entry: JS +15,157 B, CSS +216 B = **+15,373 B** (whole phase, all agents). Over the 13 KB threshold.
- Fix: the three sheets, the view rules and the ledger rows (`components/dash/LearnerSheets.tsx`, `lib/learnerView.ts`) are one lazy chunk, loaded after mount through `components/dash/LearnerLazy.tsx`. Server HTML and the first client render are the sheet heading plus the fixed-height placeholder (`Waiting`), so nothing moves when the chunk arrives. `/progress` and `/analytics` use the same wrappers (`TopicStrength`, `RecommendedCards`); the report on `/progress` imports `learnerView` when the button is pressed. Headings and notes come from `components/dash/learnerCopy.ts` (entry).
- Second measurement: JS +10,153 B, CSS +216 B = **+10,369 B** (10.1 KB) for the whole phase, under 13 KB. Re-checked: 0 hydration errors on `/`, `/dashboard`, `/analytics`, `/progress`; e2e 8/8 (desktop and mobile); 167 unit tests pass in the touched suites; tsc and eslint clean for my files.

## After the fix round (FA, FB, FC)

- Struggling uses the one weak definition: `struggle.failing` is `isWeak(signals)` (`lib/learning/weak.ts`, any state); the lifetime `failShare >= 0.4` rule is gone. Repeated-mistake and revision-due rules are unchanged (3 graded attempts, not proficient). Sorted by recent success, lowest first. Copy states both numbers from `WEAK_RULE` and `STRUGGLE`.
- `assessmentRuns` is built on `assessmentHistory` (assess.ts): same runs, totals and order. It adds domains and weakest topic, plus `passed`. Rows read "N first try" and, when different, "M passed eventually" (`kind: "retry-pass"`); the score is first-try only, and the weakest topic counts first-try passes.
- M-15: `useLearnerModel` takes a local day key (`useDayKey`, refreshed on focus, visibilitychange and at local midnight) as a memo dependency, so `now` is fresh on a new day. `catalogue()` is memoised by loader-data identity in `topics.ts`, so signals, the recommender and the facade share one build per compute.
- Help text (`help/content/learning.ts`, `library-career.ts`): six states replace Strong / Developing / Needs practice; dashboard help describes the three sheets. `ReadinessPage` has its own unrelated Strong / Developing score and is unchanged.
- Entry delta re-measured against 7985e75: +11,565 B gzip (JS +11,349, CSS +216), under 13 KB.
- Verification: tsc clean for the whole tree; e2e 8/8; touched suites pass. Whole-suite failures remaining are environmental (no python with numpy/pandas for the Daily/visual execution tests, and a git-state test on uncommitted content), none in my files.

## Open issues

- One build I ran was inconsistent (prerendered nav had "Practice assessment", the client bundle did not): 18 React #418/#425 errors on every route, caused by another agent editing `navigation.ts` during my build. A rebuild was clean. QA should build from a quiet tree.
- `/analytics` still feeds `generateInsights` (weak-topic, prerequisite insights) and the By-topic time columns from `solveAnalytics.topicRows` (old scorer). `PracticeNext` on `/progress` (ReviewPage, agent C) and `LearningAnalytics` tiles still use `insights.topicScores`. These are other owners' files.
- Help tour text in `help/content/library-career.ts` ("Four cards", "Ten skills") describes the old dashboard; anchors still resolve.
- Python topic links go to `/practice/python` (no category filter in the URL); Pandas and NumPy link to `/daily`.
- Not verified: Firefox and WebKit, screen-reader pass, Supabase-synced account.
