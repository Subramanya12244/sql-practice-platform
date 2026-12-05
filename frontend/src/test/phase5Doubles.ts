/**
 * Local doubles for agent A's modules (topics, signals, recommend), used by the mastery and assessment tests so they pin D's
 * rules, not A's taxonomy. Same signatures as docs/roadmap/PHASE5_CONTRACT.md.
 */
import type { Difficulty, ItemRef, Recommendation, Topic, TopicSignals } from "../site/lib/learning/contract";

export const TOPIC_DOUBLES: Topic[] = [
  { id: "sql:basics", domain: "sql", label: "SQL basics", prerequisites: [], sources: { sqlTopic: "basics" } },
  { id: "sql:joins", domain: "sql", label: "Joins", prerequisites: ["sql:basics"], sources: { sqlTopic: "joins" } },
  { id: "sql:aggregation", domain: "sql", label: "Aggregation", prerequisites: ["sql:basics"], sources: { sqlTopic: "aggregation" } },
  { id: "python:dictionaries", domain: "python", label: "Dictionaries", prerequisites: [], sources: { pyCategory: "dsa" } },
  { id: "pandas:groupby", domain: "pandas", label: "Pandas groupby", prerequisites: [], sources: {} },
  { id: "numpy:broadcasting", domain: "numpy", label: "NumPy broadcasting", prerequisites: [], sources: {} },
];

export const topicsDouble = {
  TOPICS: TOPIC_DOUBLES,
  topicById: (id: string) => TOPIC_DOUBLES.find((t) => t.id === id),
  topicOfSql: (i: { topic: string }) => `sql:${i.topic}`,
  topicOfPython: (e: { category?: string; tags?: string[] }) =>
    e.tags?.includes("pandas") ? "pandas:groupby" : e.tags?.includes("numpy") ? "numpy:broadcasting" : "python:dictionaries",
  topicOfDaily: () => null,
  // Phase 6 stage 5 exports (lab topics); the double has none, so lab refs never map here.
  LAB_TOPIC_IDS: [] as string[],
  LAB_TOPIC_PATH: {} as Record<string, string>,
  catalogue: (
    index: { number: number; topic: string; difficulty: string }[],
    exercises: { slug: string; difficulty: string; concepts?: string[] }[],
  ): ItemRef[] => [
    ...index.map((q) => ({ ref: `sql:${q.number}`, domain: "sql" as const, topic: `sql:${q.topic}`, difficulty: q.difficulty as Difficulty })),
    ...exercises.map((e) => {
      const topic = topicsDouble.topicOfPython({ tags: e.concepts });
      return { ref: `py:${e.slug}`, domain: topicsDouble.topicById(topic)!.domain, topic, difficulty: e.difficulty as Difficulty };
    }),
  ],
};

/** Independent solves split by difficulty, hardest first: the most favourable split, used when a fixture gives only a total. */
const spreadIndependent = (solved: Record<Difficulty, number>, n: number): Record<Difficulty, number> => {
  const out: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  let left = n;
  for (const d of ["Hard", "Medium", "Easy"] as const) { out[d] = Math.min(solved[d], left); left -= out[d]; }
  return out;
};

/** Signals for a topic: all zero unless overridden. `items` 10 as 4 Easy, 4 Medium, 2 Hard. A fixture that gives `independentSolves` but no split gets the most favourable one. */
export function sig(over: Partial<TopicSignals> = {}): TopicSignals {
  const solvedByDifficulty = over.solvedByDifficulty ?? { Easy: 0, Medium: 0, Hard: 0 };
  return {
    topic: "sql:joins", items: 10, attempted: 0, solved: 0,
    solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, itemsByDifficulty: { Easy: 4, Medium: 4, Hard: 2 },
    attempts: 0, incorrect: 0, independentSolves: 0, independentByDifficulty: spreadIndependent(solvedByDifficulty, over.independentSolves ?? 0), assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null,
    revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null,
    assessed: { attempts: 0, correct: 0 }, lastAt: null, ...over,
  };
}

export const NOW = new Date("2026-12-04T12:00:00Z");
export const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

/** The lowest evidence that reaches each state (the boundary fixtures the tests perturb one field at a time). */
export const AT: Record<"learning" | "practising" | "improving" | "proficient" | "mastered", () => TopicSignals> = {
  learning: () => sig({ attempted: 1, attempts: 1, incorrect: 1, lastAt: daysAgo(1) }),
  practising: () => sig({ attempted: 2, attempts: 3, incorrect: 1, solved: 2, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 }, assistedSolves: 2, lastAt: daysAgo(1) }),
  improving: () => sig({
    attempted: 3, attempts: 6, incorrect: 3, solved: 3, solvedByDifficulty: { Easy: 3, Medium: 0, Hard: 0 }, independentSolves: 1, assistedSolves: 2,
    recentSuccess: 0.5, trend: 0, lastAt: daysAgo(1),
  }),
  proficient: () => sig({
    attempted: 6, attempts: 9, incorrect: 3, solved: 5, solvedByDifficulty: { Easy: 3, Medium: 2, Hard: 0 }, independentSolves: 3, assistedSolves: 2,
    recentSuccess: 0.6, trend: 0.1, lastAt: daysAgo(1),
  }),
  mastered: () => sig({
    attempted: 8, attempts: 12, incorrect: 3, solved: 8, solvedByDifficulty: { Easy: 3, Medium: 3, Hard: 2 }, independentSolves: 8, assistedSolves: 0,
    recentSuccess: 0.8, trend: 0.1, revision: { reviews: 4, remembered: 3, dueNow: 0, mastered: 1 }, lastAt: daysAgo(1),
  }),
};

export const recommendationDouble = (topics: string[]): Recommendation[] =>
  topics.map((t, i) => ({ id: `r${i}`, kind: "practise", topic: t, title: `Practise ${t}`, why: "double", rule: "double.rule", to: "/questions", priority: 10 - i }));

export const D: Difficulty[] = ["Easy", "Medium", "Hard"];
