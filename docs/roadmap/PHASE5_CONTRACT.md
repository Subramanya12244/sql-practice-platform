# Phase 5 (Learning Intelligence): contract

Worktree `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-phase5`, branch `phase5/learning-intelligence`, base `main` 7985e75 (live). Frontend in `frontend/`, `npm ci` done. Read first: `docs/DATAFORGE_NEXT_EVOLUTION_AUDIT.md` (what exists, defects, constraints) and `frontend/src/site/lib/learning/contract.ts` (frozen shared types). The owner's brief is in the task prompt of each agent.

## Goal

DataForge understands how a learner performs and helps them decide what to learn next: explainable recommendations, progressive hints, smart revision, evidence-based mastery, assessments, a dashboard that answers "what have I learned, what am I struggling with, what next". Deterministic rules only. No paid AI, no new dependencies, no fake numbers.

## Hard rules

1. Do not commit, push, merge, deploy, or run any git write command (`add`, `commit`, `checkout`, `switch`, `reset`, `stash`, `rebase`, `merge`, `worktree`, `branch`, `clean`). The coordinator does nothing of that kind either in this phase. Never touch another worktree or repository. No `.env`, no secrets, no Supabase calls.
2. Additive data model only. `Progress.version` stays 1. No existing key changes meaning. Old saved data must load unchanged. No destructive migration. A new persisted field needs: write path, `mergeProgress`/`RemoteState` (account.ts), `validateProgress` optional check, back-compat test.
3. One source of truth per concern (table in `contract.ts`). Never create a second scorer, scheduler, recommender or attempt tracker. If you need something that belongs to another owner, call their function; if it does not exist yet, code against the signature in this contract and add a local test double. Replace old call sites on the surfaces you own; do not leave the old scorer rendering the same figure next to the new one.
4. Preserve routes, `VizViewClassic` and the SQL visualizer, PGlite and Pyodide execution, Daily, Projects, auth and sync, Phases 1 to 4B behaviour and existing tests. Update an existing test only for an intended change and say so in your notes.
5. Rendering: SSR/prerender must not change. Date-dependent or progress-dependent output renders after mount (pattern in `LearnDashboard`). Engine code is lazily loaded where it is not needed for first paint. Entry-chunk growth budget for the whole phase: 15 KB gzip. UI follows the Phase 4B ledger identity (`docs/roadmap/PHASE4B_DESIGN_SYSTEM.md`; `components/ledger/*`; no cards-in-cards, no pills, no gradients; ember accent only for earned or changed state; text cue with every colour).
6. Content (hints, explanations): never invent technical claims. Every authored hint or explanation must be consistent with the item's reference solution and verified by executing it where the domain allows (SQL on PGlite or the repo's existing verification scripts, Python via the repo's runner/tests). A hint at stage 1 to 3 must not contain the answer.
7. Tooling: `cd frontend`; `npx tsc --noEmit -p tsconfig.json` (errors in files owned by others while they work are not yours; report, do not fix); `npx eslint <your files>`; `TZ=UTC npx vitest run <files> --poolOptions.threads.maxThreads=2` (add `DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python` for Python-backed suites). Do not run the full suite; the QA agent does. Private build output only: `DF_DIST=dist-site-<letter> node scripts/build-site.mjs`, serve with `node scripts/serve-dist.mjs dist-site-<letter> --port <port>` through a background process, delete your dist dirs when done. Playwright with `channel: "chrome"`, `serviceWorkers: "block"`, `--output=<private dir>`. Never `pkill -f` a pattern that occurs in your own command line.
8. Ports: A 5601, B 5602, C 5603, D 5604, E 5605, F 5606, G 5607, H 5608, QA 5609.
9. Write files early and often. Each agent writes `docs/roadmap/PHASE5_<LETTER>_NOTES.md` (what was done, files, decisions, how to test, open issues, verification evidence) before it finishes. Report only what you ran and saw.
10. If you need a change in a file you do not own, make a minimal edit only when it is an import or a one-line hook, re-reading the file immediately before, and list it in your notes; otherwise stop and report.

## Ownership

| Agent | Owns (create or edit) | Delivers |
| --- | --- | --- |
| A engine | `lib/learning/topics.ts`, `signals.ts`, `recommend.ts`, tests `siteLearningTopics/Signals/Recommend*.test.ts` | Topic taxonomy over SQL (16 topics), Python (6 categories), Pandas, NumPy mapped to existing sources; `topicSignals(inputs)` from existing progress data plus events when present; `recommend(models, due, inputs)` with documented rule ids; replaces the rule logic currently duplicated in `learningInsights.recommendations`, `solveAnalytics.recommend`, `dashboardModel.nextActions` (they call the new module; keep their exports working) |
| B hints | `lib/learning/hintStages.ts`, `components/HintLadder.tsx`, workspace `hints.ts` and `sources/*` for hint building, `lib/errorHelp.ts` if needed, tests `siteHint*.test.ts`, `docs/DATAFORGE_HINT_QUALITY_REPORT.md` | Four stages mapped onto the existing five levels in both ladders (one stage model, the legacy `HintLadder` becomes a thin view over it), stage 4 shows solution plus explanation, hints never reveal early, usage recorded through `progress.recordHint` (and the Python and Daily paths via the same event helper from F), quality checks as unit tests (leak, duplicate, generic, missing), quality report generated from data not prose |
| C revision | `lib/revision.ts`, `lib/mistakes.ts`, `pages/ReviewPage.tsx`, `pages/MistakeNotebookPage.tsx`, revision-related parts of `progress.ts` limited to `reviewQuestion`, `schedulePython`, `scheduleDayReview`, `setMistakeUnderstood`, tests `siteRevision*.test.ts`, `siteMistakes*.test.tsx`, `siteReviewSession*.test.ts(x)` | Fix audit defects 2.3 (1) to (6) and (9) first (with regression tests), then: schedule inputs (correctness, failed attempts, hint dependency, difficulty, overdue days, subsequent performance), `dueItems(...)` returning `DueItem[]` (the one due selector; replace the three counts), revision sessions on `/review` (start, queue, retry in session, topic filter, mark understood with effect on schedule, summary, Python and Daily items), revision streak derived from real history, improvement over time, mastery feedback via events |
| D mastery and assessment | `lib/learning/masteryModel.ts`, `assess.ts`, `docs/DATAFORGE_MASTERY_MODEL.md`, `pages/AssessmentPracticePage.tsx` (new, route `/assessment/practice`) or the existing assessment pages as decided in notes, tests `siteMastery*.test.ts`, `siteAssess*.test.ts(x)` | Six states with explicit criteria computed from `TopicSignals` (viewing a lesson never counts), `masteryFor(topic)` replacing the competing scorers on touched surfaces and registering in `MASTERY_TERMS`, assessment mode (selection, difficulty progression, optional timer, summary, topic breakdown, explanations for incorrect answers from the item's own explanation, next steps from recommendations), result stored as events (`assess`) plus a compact history |
| E dashboard | `pages/LearnPages.tsx` (`LearnDashboard`), `components/dash/**`, `components/dashboard/**`, `lib/dashboardModel.ts`, `pages/ProgressPage.tsx`, `lib/learning/index.ts` (the facade: `useLearnerModel()` memoised over progress, index, pyStats, sessions), tests `siteDash*`, `e2e/learning-intelligence.spec.ts` | Three questions on one page: learned (mastery by domain), struggling (weak topics, repeated mistakes, due), next (recommendations with their reasons); SQL, Python, Pandas, NumPy profiles; revision due; recent improvement; project completion; assessment results; remove or fold the duplicate scorers on the page; uncluttered, ledger style; after-mount rendering with a stable SSR placeholder |
| F data integrity | `lib/learning/events.ts`, `progress.ts` (event append, `recordAttempt` dedupe, `recordPyAttempt` event, merge, validate), `account.ts`, `progressSync.ts`, `progressValidate.ts`, `types.ts`, `lib/pyPractice.ts` event hook, tests `siteLearningEvents*.test.ts`, `siteProgressCompat*.test.ts`, perf script under `frontend/scripts/qa/` | `Progress.events` with cap, age prune, union-by-id merge, validation, `RemoteState`/`progressToState`/`mergeProgress` support, `appendEvent()` as the only writer, dedupe of repeated identical submissions inside a window, interrupted-session handling, Python stats events (so they sync), stale-tab guard check, backward-compat tests with old fixtures, large-history performance measurement (50k events attempt, caps, JSON write cost), export/import include events |
| G1 SQL hint content | SQL hint enrichment data (the existing enrichment source for SQL, see audit 2.4) and `docs/DATAFORGE_HINT_QUALITY_REPORT.md` SQL section input file under `docs/roadmap/PHASE5_G1_NOTES.md` | Fix the 15 SQL questions whose level 3 overlaps the solution >= 0.85 and the generic level 1 template where a question has no authored enrichment, prioritising Hard then Medium; every authored line verified against the reference solution; never copy the solution |
| G2 Python hint content | Python hint data (`content/python/*.md` hint blocks or the existing enrichment source) and `docs/roadmap/PHASE5_G2_NOTES.md` | Add a stage 3 (structure) hint to the Python exercises lacking one, Hard first, then Medium; fix exact-duplicate hints; every hint verified against the exercise and its tests; do not change `check_python_blocks.py` expectations without telling the coordinator |
| H reviewer | read-only, writes `docs/roadmap/PHASE5_H_REVIEW.md` | Independent review of integrated code after wave 1: duplicates of scorers, fabricated numbers, rule documentation versus code, accessibility, SSR safety, back-compat |
| QA | owns `e2e/phase5-*.spec.ts`, `scripts/qa/phase5-*`, `docs/roadmap/PHASE5_QA_NOTES.md`, screenshots | After integration: full Vitest, tsc, eslint, build, prerender check, Playwright regressions, rendered review at 1440, 820, 390, dark and paper, reduced motion |

Integration owner (the coordinator): contract, `routes.tsx` and `navigation.ts` edits, conflict resolution, reading every agent's notes, running the suite, reviewing the rendered app, fixing integration defects, `docs/DATAFORGE_PHASE_5_IMPLEMENTATION_REPORT.md` and the Phase 6 and Phase 7 plan documents.

## Interfaces between agents (signatures; implement exactly)

```ts
// F: lib/learning/events.ts
export function appendEvent(e: Omit<AttemptEvent, "id" | "at"> & { id?: string; at?: string }): AttemptEvent | null; // null when deduped
export function eventsFor(progress: Progress, ref?: string): AttemptEvent[];
export function mergeEvents(a: AttemptEvent[] | undefined, b: AttemptEvent[] | undefined, now?: Date): AttemptEvent[];
export function pruneEvents(events: AttemptEvent[], now?: Date): AttemptEvent[];
export function validateEvents(v: unknown): AttemptEvent[] | null;

// A: lib/learning/topics.ts
export const TOPICS: Topic[];
export function topicOfSql(index: { topic: string; concepts?: string[] }): TopicId;
export function topicOfPython(ex: { category?: string; stage?: number | string; tags?: string[] }): TopicId;
export function topicOfDaily(ex: { phase?: string; topicHint?: string }): TopicId | null;
export function topicById(id: TopicId): Topic | undefined;

// A: lib/learning/signals.ts
export interface SignalInputs { index: SqlIndexItem[]; exercises: PyExercise[]; progress: Progress; pyStats: Record<string, PyStat>; sessions: SolveSession[]; now?: Date }
export function topicSignals(i: SignalInputs): TopicSignals[];

// D: lib/learning/masteryModel.ts
export function masteryOf(s: TopicSignals, topic: Topic, all: TopicSignals[]): TopicMastery;
export function masteryModel(i: SignalInputs): TopicMastery[];

// C: lib/revision.ts
export function dueItems(i: { progress: Progress; index: SqlIndexItem[]; exercises: PyExercise[]; now?: Date }): DueItem[];

// A: lib/learning/recommend.ts
export function recommend(i: { models: TopicMastery[]; due: DueItem[]; progress: Progress; limit?: number; now?: Date }): Recommendation[];

// D: lib/learning/assess.ts
export function pickAssessmentItems(spec: AssessmentSpec, models: TopicMastery[], index: SqlIndexItem[], exercises: PyExercise[], seed: string): ItemRef[];
export function nextDifficulty(prev: Difficulty, ok: boolean, hints: number): Difficulty;
export function summariseAssessment(spec: AssessmentSpec, items: AssessmentItemResult[], models: TopicMastery[]): AssessmentResult;

// B: lib/learning/hintStages.ts
export function stageOfLevel(level: number): HintStage;      // existing 1..5 ladder to 1..4
export function levelsOfStage(stage: HintStage): number[];
export function hintsFor(ref: string): { stage: HintStage; text: string; kind: "text" | "solution" }[];

// E: lib/learning/index.ts
export function useLearnerModel(): { models: TopicMastery[]; recommendations: Recommendation[]; due: DueItem[]; ready: boolean };
```

Until the real module lands, code against the signature, test with a local double, and keep the import path stable so integration is a no-op. Types that do not exist yet (`SqlIndexItem`, `PyExercise`, `PyStat`) are the existing types in the repo under those or equivalent names; use the existing ones.

## Documented rules the tests must pin

- Mastery states, recommendation rules, revision schedule inputs and hint stages are written down in code constants with a short rule id and described in docs; each rule has at least one passing and one failing test fixture. No percentage or threshold appears only in prose or only in a component.
- A lesson view never changes mastery. A hint reveal never counts as a solve. A revealed solution makes a later pass "assisted".
- Evidence below a minimum (stated per rule) yields "not enough evidence", never a guess.

## Definition of done per agent

tsc and eslint clean for owned files, unit tests for every rule, back-compat where data is touched, notes file written, no console or hydration errors in rendered pages you touched, honest list of what was not verified.
