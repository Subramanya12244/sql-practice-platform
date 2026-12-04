// Fixtures for the dashboard's learner-model view tests: four learners as `TopicMastery[]` (what the engine returns), built from the
// real taxonomy. They are inputs to the view model only; the engine's own rules are tested in the engine's suites.
import type { DueItem, MasteryState, Recommendation, TopicMastery, TopicSignals } from "../site/lib/learning/contract";
import { TOPICS } from "../site/lib/learning/topics";

export function signals(topic: string, o: Partial<TopicSignals> = {}): TopicSignals {
  return {
    topic, items: 10, attempted: 0, solved: 0,
    solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, itemsByDifficulty: { Easy: 5, Medium: 3, Hard: 2 },
    attempts: 0, incorrect: 0, independentSolves: 0, independentByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null,
    revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null, assessed: { attempts: 0, correct: 0 }, lastAt: null,
    ...o,
  };
}

export function mastery(topic: string, state: MasteryState, o: Partial<TopicSignals> = {}, reasons?: string[]): TopicMastery {
  return { topic, state, met: [], toNext: [], signals: signals(topic, o), reasons: reasons ?? (state === "not-started" ? ["No graded attempts yet."] : [`${state} because of the evidence`]) };
}

/** Every topic not started, no evidence: a learner who has just arrived. */
export const newLearner = (): TopicMastery[] => TOPICS.map((t) => mastery(t.id, "not-started"));

/** Mixed: one strong SQL topic, one failing, one with too few attempts, an improving Python topic, a Pandas topic with revisions due. */
export function midLearner(): TopicMastery[] {
  const o: Record<string, TopicMastery> = {
    "sql:aggregations": mastery("sql:aggregations", "proficient", { attempted: 6, solved: 6, attempts: 8, incorrect: 2, independentSolves: 4, recentSuccess: 0.9 }, ["Solved 6 of 10 with 4 independent."]),
    "sql:left-join": mastery("sql:left-join", "practising", { attempted: 5, solved: 2, attempts: 10, incorrect: 6, hintsUsed: 3, recentSuccess: 0.3, repeatedMistakes: [{ kind: "join", count: 4 }] }, ["2 solved; 6 of 10 attempts failed."]),
    "sql:cte": mastery("sql:cte", "learning", { attempted: 1, solved: 0, attempts: 2, incorrect: 2, recentSuccess: null }, ["2 attempts, none passed yet."]),
    "python:fundamentals": mastery("python:fundamentals", "improving", { attempted: 8, solved: 6, attempts: 12, incorrect: 4, recentSuccess: 0.8, trend: 0.3 }, ["Recent attempts pass more often than earlier ones."]),
    "pandas:cleaning": mastery("pandas:cleaning", "learning", { attempted: 3, solved: 1, attempts: 5, incorrect: 1, recentSuccess: 0.8, revision: { reviews: 1, remembered: 1, dueNow: 2, mastered: 0 } }, ["1 solved; 2 revisions due."]),
  };
  return TOPICS.map((t) => o[t.id] ?? mastery(t.id, "not-started"));
}

/** Every SQL and Python topic proficient or mastered, nothing failing. */
export function advancedLearner(): TopicMastery[] {
  return TOPICS.map((t) => (t.domain === "sql" || t.domain === "python")
    ? mastery(t.id, t.id.endsWith("aggregations") ? "mastered" : "proficient", { attempted: 9, solved: 9, attempts: 11, incorrect: 2, independentSolves: 7, recentSuccess: 0.9, trend: 0.02 }, ["Solved 9 of 10, 7 without help."])
    : mastery(t.id, "not-started"));
}

/** Saved before events existed: counters only, so no recent success and no trend. */
export function legacyLearner(): TopicMastery[] {
  return TOPICS.map((t) => t.id === "sql:aggregations"
    ? mastery(t.id, "practising", { attempted: 4, solved: 3, attempts: 5, incorrect: 2, recentSuccess: null, trend: null }, ["3 solved."])
    : mastery(t.id, "not-started"));
}

export const due = (ref: string, o: Partial<DueItem> = {}): DueItem => ({ ref, topic: "sql:left-join", domain: ref.startsWith("py:") ? "python" : "sql", difficulty: "Medium", due: "2026-12-01T00:00:00.000Z", overdueDays: 0, reason: "stage 2 review", mistakes: 0, ...o });

export const rec = (o: Partial<Recommendation> = {}): Recommendation => ({ id: "r1", kind: "revise", topic: "sql:left-join", title: "Revise LEFT JOIN", why: "6 of your 10 LEFT JOIN attempts failed; 2 reviews are due.", rule: "weak.recent-failure", to: "/topics/left-join", priority: 90, ...o });

export const INDEX = [
  { number: 1, slug: "q01-product-revenue", title: "Product Revenue" },
  { number: 12, slug: "q12-left-join-orders", title: "Orders per customer" },
];
export const EXERCISES = [{ slug: "sum-list", code: "PY-001", title: "Sum a list" }];
