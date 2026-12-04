# Phase 5, agent A (adaptive learning engine): notes

Files (all under `frontend/src/site/lib/learning/` unless noted):

- `topics.ts`: taxonomy, prerequisites, mapping functions, `catalogue()`.
- `signals.ts`: `topicSignals(inputs)`.
- `recommend.ts`: `recommend(...)`, `RULES`, `REC` (all thresholds), `explain(rule)`, `ROUTES`.
- Tests (`frontend/src/test/`): `siteLearningTopics.test.ts` (13), `siteLearningSignals.test.ts` (39), `siteLearningRecommend.test.ts` (42).
- One edit outside my files: `lib/learningInsights.ts` now takes `PREREQUISITES` from `topics.ts` (`SQL_PREREQUISITES`), same values, one source. Existing tests unchanged and green.

## Taxonomy (27 topics)

| Domain | Topics | Source |
| --- | --- | --- |
| sql | 16, `sql:<slug>` | `topic` of the 150 questions (index.json) |
| python | 6, `python:<category>` (fundamentals, dsa, processing, files, etl, advanced) | `category` of the 154 non-Pandas/NumPy exercises |
| pandas | 4: `cleaning` (4 ex), `grouping` (3), `merging` (3), `timeseries` (2) | `concepts` of the 12 exercises with note topic `python-pandas`; Daily `pandas` phase by lesson title |
| numpy | 1: `numpy:arrays` (4 ex) | 4 exercises with note topic `python-numpy`; Daily `numpy` phase |

Decisions: Python stays at category grain because sessions, the Mistake Notebook and revision already file Python by category. NumPy is one topic because 4 exercises split in two would leave 2 items each. Pandas exercises are removed from the Python categories (they belong to their own domain). Prerequisites: the SQL map from `learningInsights` (moved), plus content-backed extensions: Python `dsa/processing/files/advanced <- fundamentals`, `etl <- processing, files` (stage order of `PY_STAGES`); `numpy:arrays <- python:fundamentals`; `pandas:cleaning <- python:fundamentals`; other Pandas topics `<- pandas:cleaning` (Daily order).

Mapping counts (pinned by the test): SQL 150/150 mapped, Python 170/170 mapped, Pandas 12 and NumPy 4 of those. Daily: 1,869 exercises; only six phases are classifiable (python-fundamentals, python-intermediate, sql-fundamentals, sql-advanced, numpy, pandas). Of those 580 exercises, 412 map to a topic and 168 are unmapped (null: SELECT/WHERE/INNER JOIN/indexes lessons, Pandas basics, Git/Linux); the other 1,289 are in phases with no such topic (Excel, BI, statistics, Airflow ...). `topicOfDaily` classifies on the lesson title only (`topicHint` = title), because the topic bullets over-match.

## Signals: how each field is computed

Rule ids S1 to S12 are documented at the top of `signals.ts` and pinned one by one in the test. Summary: items and solves come from the catalogue and the existing completion record only (events never solve an item; a lesson view never counts); per item, attempts and incorrect are the larger of counter and events, so nothing is counted twice (F's guidance "never add both" holds; I use max rather than "events replace counters" so a truncated event log cannot lower a count); independent = solved without help in 2 attempts or fewer; assisted = hint stage 2+ or a reveal before the solve; `assess` events feed `assessed` only; Daily work adds attempts/incorrect/hints but not items or solves; `timePressure` uses `DEFAULT_TARGET_SEC` and sessions only; `recentSuccess`/`trend` from graded events (3+ for the topic) else tried sessions; `trend` compares the recent half (at most 5) with the up to 5 before it.

## Recommendation rules

Priority = base + bonus; ties by rule order then taxonomy order; one topic-level recommendation per topic (highest) and one retry per topic. Thresholds are in `REC`; `explain(rule)` strings are generated from them.

| Rule id | Kind | Condition (numbers) | Minimum evidence | Priority | Example `why` |
| --- | --- | --- | --- | --- | --- |
| `foundation.easier-items` | foundation | recent success <= 50%, >= 5 graded attempts, < 2 Easy solved while Easy items remain | 5 attempts, 3 outcomes | 90 | "Recent success in SQL LEFT JOIN is 25%; 6 of 8 graded attempts were incorrect. Only 1 of 4 Easy items are solved." |
| `weak.recent-failure` | practise ("Revise" if the topic has solves) | recent success <= 40%, >= 5 attempts, trend not >= +20 points | 5 attempts | 85 + 1 per 10 points under 40% (max 4) | "Recent success in SQL LEFT JOIN is 25%; 6 of 8 graded attempts were incorrect." |
| `revise.due` | revise | >= 1 due item in the topic | 1 due item (schedule) | 82 + overdue days of the oldest (max 9) | "2 reviews are due in SQL LEFT JOIN, the oldest 3 days late (wrong yesterday)." |
| `foundation.prerequisite-weak` | foundation | topic has >= 3 attempts and is learning/practising; a prerequisite has >= 3 attempts, recent success < 50%, state learning/practising | 3 + 3 attempts | 80 | "SQL Aggregations: recent success 20% over 4 attempts. SQL Window Functions builds on it and you have made 4 attempts there." |
| `revise.forgetting` | revise | >= 3 scheduled reviews, <= 50% remembered | 3 reviews | 78 | "You remembered 1 of 4 scheduled reviews in SQL Common Table Expressions." |
| `weak.repeated-mistake` | practise | a category failed >= 3 times across >= 2 items, recent success < 70% or unknown; category "other" ignored | the Notebook `recurring` rule | 75 + failures beyond 3 (max 5) | "JOIN went wrong 5 times across at least 2 items in SQL LEFT JOIN." |
| `foundation.prerequisite-untouched` | foundation | topic has >= 3 attempts and is learning/practising; a prerequisite has no attempt | 3 attempts | 72 | "You have made 4 attempts in SQL Window Functions and none in SQL GROUP BY & HAVING, which it builds on." |
| `retry.unresolved` | retry | an item with >= 2 failed attempts, not solved since, not marked understood (Notebook, or older SQL counters with the catalogue) | 2 failures | 70 + failures beyond 2 (max 5) | "4 failed attempts and no pass since; the last try was 3 days ago." |
| `advance.ready` | advance | every prerequisite of a topic is proficient/mastered and the topic is not started or learning | prerequisites' states | 60 | "SQL GROUP BY & HAVING (4 independent solves, recent success 80%) and SQL Aggregations (...) are solid; SQL Window Functions builds on them and is not started." |
| `advance.harder` | advance | proficient/mastered, >= 3 independent solves, recent success >= 70%, >= 2 solves at the hardest level reached, unsolved items one level up | 3 independent solves | 55 | "3 independent solves, recent success 80%, 2 Medium solved; 1 Hard item left in Pandas Grouping and reshaping." |
| `practise.stale` | practise | last activity >= 21 days ago, >= 2 solves, >= 3 attempts, state practising/improving/proficient | dated activity | 40 + 1 per week beyond 21 days (max 9) | "Last practised 21 days ago; 3 of 7 items solved." |
| `assess.enough-evidence` | assess | domain's most practised topic: >= 8 attempts, >= 4 solves, no assessment attempt; one per domain | 8 attempts, 4 solves | 30 | "8 graded attempts and 4 solves in SQL Common Table Expressions, and no assessment taken yet." |

Not guessing: no models, not-started topics, or thin evidence return `[]` (tested). There is deliberately no cold-start rule; the new-learner experience stays with Daily "Start Day 1" and the old fallback (see below).

Routes used (all verified in `routes.tsx` by a test): `/review`, `/mistakes`, `/practice/python`, `/topics/:slug`, `/questions/:slug`, `/practice/python/:slug`, `/daily/day/:n`, `/mock-interview` and `/practice/python/assessment` (assess; `ROUTES.assess` is the one place to point it at `/assessment/practice`).

## For other agents

- Optional extra inputs `index` and `exercises` on `recommend(...)`: with them recommendations link the specific next item and carry `ref`; the facade (`index.ts`/`engine.ts`) currently does not pass them. E should pass `{ index, exercises }` from loader data. Without them: SQL topic page or the Python list; `retry.unresolved` for a Pandas/NumPy exercise is then filed under its Python category and links `/mistakes`.
- `topicSignals` returns one entry per `TOPICS` entry, in order (D relies on that). `lastAt` is a full ISO timestamp.
- D: `assess` events do not enter `attempts`, so the assessment flow must also record the graded answer as a normal attempt (as `recordAttempt` does), otherwise assessment answers affect `assessed` only.
- C: SUPERSEDED by FA (M-14): `dueNow` in signals is now the number of `dueItems` filed under the topic, so there is one due definition. `revise.due` uses the `due` input only.
- Exports usable elsewhere: `topicTitle`, `topicById`, `dependentsOf`, `catalogue`, `difficultyOf`, `signalsOf`, `RULES`, `REC`, `explain`.

## Not done, and why

- `solveAnalytics.recommend`, `learningInsights.recommendations` and `dashboardModel.nextActions` were NOT rewired to delegate to `recommend()`. They are statically imported by pages in the entry chunk (Analytics, Planner, Dashboard), so delegating would pull signals, mastery and recommend into it and break the lazy-engine rule; their output is item-level and pinned by existing tests. `dashboardModel` has no weak-topic entry (only the mistakes one, owned by E, who is moving the page to the engine). Recommended path: migrate `PerformancePage` (the only caller of the two legacy recommenders) to `useLearnerModel().recommendations`, then delete the legacy recommenders. SUPERSEDED: the legacy recommenders were deleted in Phase 5 and the weak/foundation/strength insights, the planner focus list and Practice next now read the model through `isWeak` (lib/learning/weak.ts); see PHASE5_FA_NOTES.md.
- Daily exercises are not in the catalogue (no ids, difficulty or kind without loading day files), so they never raise `items` or `solved`.
- Not measured: runtime on a maximum-size history (the old audit measured ~2 ms for the old scorers; mine is linear in items + events and was not benchmarked).
- Not verified in a browser (no UI in my scope).

## How to test

```
cd frontend
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/learning/topics.ts src/site/lib/learning/signals.ts src/site/lib/learning/recommend.ts src/test/siteLearningTopics.test.ts src/test/siteLearningSignals.test.ts src/test/siteLearningRecommend.test.ts
TZ=UTC npx vitest run src/test/siteLearningTopics.test.ts src/test/siteLearningSignals.test.ts src/test/siteLearningRecommend.test.ts src/test/siteLearningInsights.test.ts src/test/siteSolveAnalytics.test.ts --poolOptions.threads.maxThreads=2
```

Last run: tsc and eslint clean for my files; 94 tests in my three files (13 + 39 + 42); 142 across those and the existing insights, solve analytics and dashboard model suites, all passing.
