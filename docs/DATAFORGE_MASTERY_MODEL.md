# DataForge mastery model and assessment mode (Phase 5)

Owner: agent D. Code: `frontend/src/site/lib/learning/masteryModel.ts`, `assess.ts`, page `pages/AssessmentPracticePage.tsx` (route `/assessment/practice`). Tests: `siteMasteryModel.test.ts`, `siteMasteryIntegration.test.ts`, `siteAssess.test.ts`, `siteAssessPage.test.tsx`.

Every threshold below is a constant (`MASTERY_RULES`, `ASSESS_RULES`). The criterion text the learner reads is generated from those constants, and `siteMasteryModel.test.ts` fails if this table and the code disagree.

## 1. What mastery is

One model for SQL, Python, Pandas and NumPy topics (the taxonomy is `topics.ts`, agent A). Input: `TopicSignals` (agent A, built from real attempts: graded attempts, hints, revealed solutions, reviews, assessment answers). The model computes no raw signal of its own.

Principles:

- **Evidence only.** Reading a lesson, opening a question or a bookmark never changes mastery. No attempts at all means Not started.
- **Highest state whose criteria, and those of every state below it, are all met.** A stale or declining topic steps down; nothing is added by luck.
- **Minimum evidence.** A criterion that needs a measurement the signals do not have yet (recent success below 3 graded attempts, a review rate below 3 reviews) is not met and says "Not enough evidence". It is never guessed.
- **Caps by topic size.** Counts never exceed what the topic has (a 2-item topic cannot demand 5 solves).
- **Hints.** A solve that needed a hint of stage 2 or more, or a revealed solution, is assisted. An assisted solve counts toward "solved" but not toward "independent", and the share of assisted solves is capped for Proficient and Mastered.
- **No speed, no random, no score.** There is no 0 to 100 number. The state and its criteria are the output.

## 2. States and criteria

| State | Meaning in one line |
| --- | --- |
| Not started | No attempts of any kind |
| Learning | At least one graded attempt, fewer than 2 solves |
| Practising | A few solves, help allowed |
| Improving | Solves with some independence, recent results hold up and are not declining |
| Proficient | Solid independent solving including Medium or Hard items, low hint dependence, practised within 60 days |
| Mastered | Independent solves at the top difficulty the topic has, a share of the topic solved, and scheduled reviews remembered after a delay |

Criteria (all must be met, together with those of the states above):

| State | Rule id | Criterion |
| --- | --- | --- |
| learning | `m.learning.attempt` | At least one graded attempt in this topic |
| practising | `m.practising.solved` | Solve 2 items (hints allowed) |
| improving | `m.improving.solved` | Solve 3 items |
| improving | `m.improving.independent` | Solve at least 1 item with no hint and at most 2 attempts |
| improving | `m.improving.recent` | At least 50% of recent graded attempts pass |
| improving | `m.improving.trend` | Results are not declining (recent success no more than 15 points below earlier) |
| proficient | `m.proficient.solved` | Solve 5 items |
| proficient | `m.proficient.independent` | Solve 3 items independently (no hint, at most 2 attempts) |
| proficient | `m.proficient.medium` | Solve at least 1 Medium or Hard item |
| proficient | `m.proficient.recent` | At least 60% of recent graded attempts pass |
| proficient | `m.proficient.hints` | No more than 50% of solves needed hints or the solution |
| proficient | `m.proficient.assessment` | Assessment accuracy at least 50% |
| proficient | `m.proficient.fresh` | Practised within the last 60 days |
| mastered | `m.mastered.coverage` | Solve at least 60% of the topic's items (and at least 5) |
| mastered | `m.mastered.top` | Solve 2 Hard items independently (the top difficulty the topic has) |
| mastered | `m.mastered.recent` | At least 70% of recent graded attempts pass |
| mastered | `m.mastered.reviews` | Remember 3 scheduled reviews after a delay |
| mastered | `m.mastered.reviewRate` | At least 75% of reviews remembered |
| mastered | `m.mastered.hints` | No more than 25% of solves needed hints or the solution |
| mastered | `m.mastered.assessment` | Assessment accuracy at least 70% |

Notes on individual rules:

- `m.proficient.medium` applies only when the topic has a Medium or Hard item. `m.proficient.assessment` and `m.mastered.assessment` apply only from 3 assessed items; below that, assessment is not evidence either way.
- "Recent" is the signals' `recentSuccess` (share of the last up to 10 graded attempts that passed; needs 3 attempts). The trend needs 6 graded attempts; below that it does not block (stated in the evidence text).
- "Top difficulty the topic has" is the highest of Easy, Medium, Hard with at least one item. Counts shown are capped by the items at that level (a topic with 1 Hard item needs 1).
- **Independent solves at the top difficulty** is the signals' `independentByDifficulty` of the top level: an independent solve is counted at the difficulty of its own item, so one lower solve that needed three attempts never hides two independent Hard solves (it was a lower bound in the first version; Phase 5 review H-10).
- "At most 2 attempts" in the independence criteria is `SIGNAL_RULES.independentMaxAttempts`; the criterion text prints the constant, and a test fails when the two differ. A hint or the solution opened AFTER a solve never turns that solve into an assisted one (`q.assisted` is fixed at the first solve), and a self-reported Daily review (`self: true`) is not a review.
- Assessment evidence (`assessed`) and the recent window come from `Progress.events`, which keeps 120 days and 1000 events, so `m.proficient.assessment` and `m.mastered.assessment` can change when old `assess` events expire. The compact history on the assessment page is derived from the same events (`assessmentHistory`, one derivation).
- "Scheduled reviews" are revision-ladder attempts (1, 3, 7, 14, 30 day gaps), so they happen after a delay by construction. `revision.mastered` (revision item at the top of the ladder with 3 correct in a row) is shown in the reasons but is not a separate gate.
- Staleness: after 60 days without activity Proficient and Mastered do not hold and the topic reads Improving, with the reason "Last activity was N days ago". Practising again restores it; nothing is lost.

## 3. What a `TopicMastery` returns

- `state`
- `met`: the criteria of the current state, each with the numbers (`evidence`). For Not started, one row saying there are no attempts.
- `toNext`: the criteria of the next state, each with `met` true or false and the evidence. Never empty below Mastered and always has at least one unmet row (otherwise the topic would already be in the next state).
- `reasons`: plain sentences with the real numbers, in order: solved by difficulty, independent versus assisted, wrong attempts and hints, recent success, trend, reviews, assessments, repeated mistakes, staleness, weak prerequisites, and "To reach X: ...". The UI shows these strings as they are.
- Prerequisites (from the taxonomy) only add a reason ("Prerequisite SQL basics is learning"); they never change the state.

## 4. Relation to the older scorers

| Older thing | Status |
| --- | --- |
| `solveAnalytics.masteryFor` (Strong / Developing / Needs practice, 70/40) | Removed. No screen shows it and no code computes it (`solveAnalytics.topicRows` returns counts and time only). "Weak" on every surface is `isWeak` (`lib/learning/weak.ts`, the recommender's `weak.recent-failure`: at least 5 graded attempts, recent success 40% or lower, trend not 20 points better): the planner's "Focus this week", the `/analytics` insights, `/progress` and `/review` "Practice next" and the weakest-topics line all read it from the model. |
| `MASTERY_TERMS.topic` | Points to `masteryModel.masteryOf`. |
| lesson / skill / review / card "Mastered" (`dailyProgress.masteryOf`, `skills.skillStatus`, `revision.isMastered`, Leitner box 5) | Stay, because each describes one object (a Daily lesson, a skill row, a revision item, a flashcard), not a topic. Revision items feed the topic model (reviews remembered); they are not a second topic verdict. |
| `readiness.ts` | Interview readiness on its own scale. Not shown beside a topic state. |
| `insights.topicScores` | Counts per SQL topic only (solved, total, submits). Its hardcoded weakness formula was removed; "Practice next" orders topics by the model (weak first, then started topics from the lowest state up). |

## 5. Assessment mode (`/assessment/practice`)

Purpose: measure what a learner can do now, on real tasks, graded by the same runners as practice (PGlite for SQL, Pyodide for Python, Pandas and NumPy). Nothing is faked or simulated.

Setup: domains (SQL, Python, Pandas, NumPy; mixing allowed), topics (optional), item count (5, 8, 10, 15, capped by what the pool has), optional timer (15, 30, 45, 60 minutes or untimed), progression (adaptive or fixed).

Selection (`pickAssessmentItems`, `pickNextItem`; deterministic per seed):

- The catalogue is agent A's `catalogue()`; this module never maps topics itself.
- Per slot: take the unsolved items (all items when none is unsolved), keep those nearest the slot's difficulty anywhere in the pool, then draw the topic among them with a weight, then a seeded draw of the item. So the difficulty the progression asks for is used whenever some topic has it.
- Topic weights: Fixed runs weight all topics 1. Adaptive runs weight by mastery state: learning 4, practising 3, improving 2, proficient 1, mastered 1, not started 1 (`ASSESS_RULES.weakWeight`). A topic already used k times is divided by (1 + k) squared, so a run spreads over topics without forbidding a repeat when the pool is small.
- The seed is stored with the run, so a reload mid-run shows the same items.
- Fixed runs plan a ramp Easy to Hard in the shares 40% Easy, 40% Medium, 20% Hard (largest remainder; a level the pool lacks gives its slots to the nearest level it has).
- A topic or difficulty with no items is skipped. Nothing is invented to fill a slot.

Difficulty progression (adaptive; `nextDifficulty`): a first-try pass with no hint steps up one level; a pass that needed hints, or more than one try, holds; a miss steps down. Bounded by Easy and Hard, and by what the topics have (nearest available level). Start level (`startDifficulty`): the median mastery state of the topics in scope: Learning or lower starts Easy, Proficient or higher starts Hard, otherwise Medium; no evidence starts Easy. Only the first item of an adaptive run is fixed in advance; each next item is chosen after the result.

Hints: assessment items run without hints or solutions (as the existing mock interview does), so `hints` is 0 in this page. A pass after more than one try is not a clean pass: `assistedHints` counts it as assisted, so the level holds. `nextDifficulty` and the event record support hinted passes for any runner that offers them.

Timer (optional): a visible clock, one polite live-region announcement at 5 minutes, 1 minute and time up (`announceAtSec`), nothing every second. When time runs out the item in progress is closed as it stands (a miss if not yet passed) and items not reached are not counted as misses: they are listed as "not reached".

Results (`summariseAssessment`): correct and total, per-topic breakdown (weakest first), each item with its time and result, an explanation for every incorrect item, and next steps. The explanation is the item's own text: the Python task's `explanation`, else the SQL question's `approach`, else its `why`; when the item has none, it says so (never generated). Next steps are the recommender's output (agent A) for the topics covered; there is no second recommender here.

Persistence: one `assess` event per item through agent F's `appendEvent` (`id` = `<assessment id>:<ref>`, so storing twice is one event; `ok` = the FIRST-TRY pass (a pass after more tries is `ok: false` with `kind: "retry-pass"`, so `TopicSignals.assessed.correct` never counts it), `sec`, `lvl` = hint stage if any, `n` = graded submissions, `sid` = assessment id). Those events feed `TopicSignals.assessed` and so the mastery model. The list of past runs is derived from the events (`assessmentHistory`); there is no second store. The in-progress run (items, results so far, start time, seed) is kept in `localStorage` key `sqlp.assess.practice.active` only so a reload does not lose it; it is removed at the end.

What this does not do: it does not change the server-graded `/assessments` (Supabase) or the mock interview; those keep working and are not rewritten. It does not give a percentage score of "skill".
