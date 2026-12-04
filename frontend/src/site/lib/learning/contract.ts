/**
 * Phase 5 (Learning Intelligence): the frozen shared interface.
 *
 * Every Phase 5 module imports its types from here. Do not redefine these types elsewhere and do not
 * change a field without the coordinator. Owners and behaviour: docs/roadmap/PHASE5_CONTRACT.md.
 *
 * Source of truth, one per concern (no sibling implementations):
 *   attempt events + storage ........ lib/learning/events.ts      (agent F)
 *   topic taxonomy .................. lib/learning/topics.ts      (agent A)
 *   per-topic evidence (signals) .... lib/learning/signals.ts     (agent A)
 *   mastery states .................. lib/learning/masteryModel.ts (agent D)
 *   recommendations ................. lib/learning/recommend.ts   (agent A)
 *   hint stages ..................... lib/learning/hintStages.ts  (agent B)
 *   revision schedule + due ......... lib/revision.ts             (agent C)
 *   assessment engine ............... lib/learning/assess.ts     (agent D)
 *   facade used by pages ............ lib/learning/index.ts      (agent E assembles at integration)
 */

export type Domain = "sql" | "python" | "pandas" | "numpy";
export type Difficulty = "Easy" | "Medium" | "Hard";

/** `${domain}:${slug}` e.g. "sql:joins", "python:dictionaries", "pandas:groupby", "numpy:broadcasting". */
export type TopicId = string;

export interface Topic {
  id: TopicId;
  domain: Domain;
  /** Human label, e.g. "Joins". */
  label: string;
  /** Topics that should come first. Used for "needs foundational exercises" and "ready for advanced". */
  prerequisites: TopicId[];
  /** Existing source identifiers this topic maps to (SQL index `topic` value, Python category/stage, Daily phase ids). */
  sources: { sqlTopic?: string; pyCategory?: string; dailyPhases?: string[] };
}

/** What an item (question, exercise, daily exercise) is, independent of storage. */
export interface ItemRef {
  /** Existing refs only: "sql:<n>", "py:<slug>", "daily:<dayId>#<exId>", "project:<slug>#<taskId>". */
  ref: string;
  domain: Domain;
  topic: TopicId;
  difficulty: Difficulty;
}

// ---------------------------------------------------------------------------------------------
// Attempt events (additive: Progress.events?: AttemptEvent[]). Owner: F.
// ---------------------------------------------------------------------------------------------

export type AttemptEventType =
  | "attempt" // a graded or executed submission (ok = passed grading)
  | "hint" // a hint stage was revealed (stage in lvl)
  | "reveal" // the full solution was revealed
  | "review" // a scheduled revision attempt (ok = remembered)
  | "check" // a Daily knowledge/exercise check (n = items, ok = score >= 0.8)
  | "assess" // an attempt made inside an assessment (sid = assessment id)
  | "skip";

export interface AttemptEvent {
  /** Deterministic or UUID, unique per real action; union-by-id merge and dedupe key. */
  id: string;
  /** ISO timestamp. */
  at: string;
  ref: string;
  t: AttemptEventType;
  ok?: boolean;
  /** Error or mistake category, same vocabulary as Mistake.categories. */
  kind?: string;
  /** Hint stage (1..4) for t = "hint"; hint stage in effect for other events. */
  lvl?: number;
  /** Active seconds for this attempt when reliably known. */
  sec?: number;
  /** Count (check items, rows, tests passed). */
  n?: number;
  /** Solve session id or assessment id. */
  sid?: string;
}

export const EVENT_CAP = 1000;
export const EVENT_MAX_AGE_DAYS = 120;

// ---------------------------------------------------------------------------------------------
// Signals (evidence per topic). Owner: A. Pure, deterministic, no rendering.
// ---------------------------------------------------------------------------------------------

export interface TopicSignals {
  topic: TopicId;
  /** Distinct items in the topic (catalogue size) and how many the learner touched or solved. */
  items: number;
  attempted: number;
  solved: number;
  solvedByDifficulty: Record<Difficulty, number>;
  itemsByDifficulty: Record<Difficulty, number>;
  /** Total graded attempts and wrong attempts (from events when present, else existing counters). */
  attempts: number;
  incorrect: number;
  /** Solved with no hint and attempts <= 2 (independent solves). */
  independentSolves: number;
  /** The same independent solves split by the difficulty of the item (sums to `independentSolves`). */
  independentByDifficulty: Record<Difficulty, number>;
  /** Solves that needed hints (stage >= 2) or a revealed solution. */
  assistedSolves: number;
  hintsUsed: number;
  /** Mistake categories with count >= 3 across >= 2 items (same rule as mistakes.recurring). */
  repeatedMistakes: { kind: string; count: number }[];
  /** Median active seconds of solved items relative to the difficulty target, when >= 3 timed solves. */
  timePressure: number | null;
  /** Revision outcomes for items in this topic. */
  revision: { reviews: number; remembered: number; dueNow: number; mastered: number };
  /** Share of the last N graded attempts that passed (N <= 10), null below 3 attempts. */
  recentSuccess: number | null;
  /** Improvement: recent success minus earlier success, null if fewer than 6 attempts. */
  trend: number | null;
  /** Assessment evidence (attempts with t = "assess"). */
  assessed: { attempts: number; correct: number };
  /** Last activity ISO date, for staleness. */
  lastAt: string | null;
}

// ---------------------------------------------------------------------------------------------
// Mastery. Owner: D. Criteria are documented in docs/DATAFORGE_MASTERY_MODEL.md and tested.
// ---------------------------------------------------------------------------------------------

export type MasteryState = "not-started" | "learning" | "practising" | "improving" | "proficient" | "mastered";

export interface MasteryCriterion {
  /** Short rule, e.g. "Solved 3 items including 1 Medium without hints". */
  rule: string;
  met: boolean;
  /** The numbers behind the verdict, shown to the learner. */
  evidence: string;
}

export interface TopicMastery {
  topic: TopicId;
  state: MasteryState;
  /** Criteria for the current state and for the next one. Never empty for a state other than "mastered". */
  met: MasteryCriterion[];
  toNext: MasteryCriterion[];
  signals: TopicSignals;
  /** Plain-text reasons, ordered by importance; the same strings the UI shows. */
  reasons: string[];
}

// ---------------------------------------------------------------------------------------------
// Recommendations. Owner: A. Every recommendation carries its evidence.
// ---------------------------------------------------------------------------------------------

export type RecommendationKind =
  | "revise" // review due or weak topic with prior solves
  | "practise" // targeted practice in a weak or stale topic
  | "foundation" // easier items or prerequisite topic first
  | "advance" // topic ready for harder items or the next topic
  | "retry" // a specific unresolved mistake
  | "assess"; // learner has enough evidence for an assessment

export interface Recommendation {
  id: string;
  kind: RecommendationKind;
  topic: TopicId;
  /** One sentence the learner reads, e.g. "Revise SQL joins". */
  title: string;
  /** Why, from real numbers: "3 of your last 5 join attempts failed; 2 reviews are due". */
  why: string;
  /** Machine-readable rule id for tests and docs, e.g. "weak.recent-failure". */
  rule: string;
  /** Link target; must be an existing route. */
  to: string;
  /** Higher first. Derived from documented rule weights, never random. */
  priority: number;
  /** The specific item, when the recommendation is about one. */
  ref?: string;
}

// ---------------------------------------------------------------------------------------------
// Hints. Owner: B. Four stages, mapped onto the existing five-level ladder.
// ---------------------------------------------------------------------------------------------

export type HintStage = 1 | 2 | 3 | 4;
export const HINT_STAGE_NAMES: Record<HintStage, string> = {
  1: "Concept",
  2: "Approach",
  3: "Structure",
  4: "Solution and explanation",
};

// ---------------------------------------------------------------------------------------------
// Revision. Owner: C (extends lib/revision.ts; RevItem stays backward compatible).
// ---------------------------------------------------------------------------------------------

export interface DueItem {
  ref: string;
  topic: TopicId;
  domain: Domain;
  difficulty: Difficulty;
  /** ISO due date; overdueDays > 0 when late. */
  due: string;
  overdueDays: number;
  /** Why it is due: "wrong yesterday", "stage 2 review", "marked for revision", "repeated mistake". */
  reason: string;
  /** Mistake count for this item, for ordering. */
  mistakes: number;
}

// ---------------------------------------------------------------------------------------------
// Assessment. Owner: D.
// ---------------------------------------------------------------------------------------------

export interface AssessmentSpec {
  domains: Domain[];
  topics?: TopicId[];
  /** Target number of items. */
  count: number;
  /** Optional countdown in minutes; null = untimed. */
  minutes: number | null;
  /** "adaptive" steps difficulty after each result; "fixed" uses the mix given. */
  progression: "adaptive" | "fixed";
}

export interface AssessmentItemResult {
  ref: string;
  topic: TopicId;
  difficulty: Difficulty;
  ok: boolean;
  sec: number | null;
  hints: number;
  /** Explanation shown for an incorrect answer; comes from the item's own explanation, never invented. */
  explanation: string | null;
}

export interface AssessmentResult {
  id: string;
  at: string;
  spec: AssessmentSpec;
  items: AssessmentItemResult[];
  byTopic: { topic: TopicId; correct: number; total: number }[];
  /** Recommendations produced from this attempt only. */
  next: Recommendation[];
}
