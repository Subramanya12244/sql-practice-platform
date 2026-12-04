import type { QuestionSummary, Topic } from "../types";
import type { MasteryState, TopicMastery } from "./learning/contract";
import { isWeak } from "./learning/weak";
import type { Progress } from "./progress";
import { addDays, dueItemsOn } from "./revision";

export interface TopicScore {
  topic: string;
  label: string;
  total: number;
  solved: number;
  attempts: number;
}

/**
 * Per-topic counts for a visitor's SQL history: questions in the topic, solved, and submits. Counts only: Phase 5 removed the
 * hardcoded weakness formula that lived here (0.5 x coverage + 0.35 x effort + 0.15 x peeked). What is weak is `isWeak`
 * (lib/learning/weak.ts) and how well a topic is known is the topic model, so no screen gets a second opinion from this file.
 */
export function topicScores(index: QuestionSummary[], topics: Topic[], p: Progress): TopicScore[] {
  return topics.map((t) => {
    const qs = index.filter((q) => q.topic === t.slug);
    let solved = 0;
    let attempts = 0;
    for (const q of qs) {
      const s = p.questions[q.number];
      if (!s) continue;
      attempts += s.attempts;
      if (s.solvedAt) solved++;
    }
    return { topic: t.slug, label: t.label, total: qs.length, solved, attempts };
  });
}

/** Display order of the topics for "Practice next": weak first, then topics under way, then not started, then the solid ones. */
const PRACTICE_TIERS: readonly (readonly MasteryState[])[] = [[], ["learning", "practising", "improving"], ["not-started"], ["proficient", "mastered"]];
export function practiceOrder(models: readonly TopicMastery[]): Map<string, { tier: number; recent: number; rank: number }> {
  const out = new Map<string, { tier: number; recent: number; rank: number }>();
  for (const m of models) {
    const tier = isWeak(m.signals) ? 0 : Math.max(1, PRACTICE_TIERS.findIndex((t) => t.includes(m.state)));
    out.set(m.topic, { tier, recent: m.signals.recentSuccess ?? 1, rank: MODEL_RANK[m.state] });
  }
  return out;
}
const MODEL_RANK: Record<MasteryState, number> = { "not-started": 0, learning: 1, practising: 2, improving: 3, proficient: 4, mastered: 5 };

/**
 * Unsolved questions from the topics the learner model puts first, easiest first within each topic. The order of the topics is
 * the model's: weak topics (`isWeak`, worst recent success first), then started topics from the lowest state up, then topics not
 * started, then proficient and mastered ones; ties by label. With no model (the server render, before the model has loaded) every
 * topic ties and the order is by label.
 */
export function practiceNext(index: QuestionSummary[], topics: Topic[], p: Progress, n = 3, models: readonly TopicMastery[] = []): QuestionSummary[] {
  const rank = { Easy: 0, Medium: 1, Hard: 2 } as Record<string, number>;
  const order = practiceOrder(models);
  const neutral = { tier: 2, recent: 1, rank: 0 };
  const weak = topicScores(index, topics, p)
    .filter((s) => s.solved < s.total)
    .sort((a, b) => {
      const x = order.get(`sql:${a.topic}`) ?? neutral;
      const y = order.get(`sql:${b.topic}`) ?? neutral;
      return x.tier - y.tier || x.recent - y.recent || x.rank - y.rank || a.label.localeCompare(b.label);
    });
  const out: QuestionSummary[] = [];
  // Round-robin over the topics so one topic doesn't fill the whole list.
  const pools = weak.map((w) =>
    index
      .filter((q) => q.topic === w.topic && !p.questions[q.number]?.solvedAt)
      .sort((a, b) => (rank[a.difficulty] ?? 1) - (rank[b.difficulty] ?? 1) || a.number - b.number),
  );
  for (let round = 0; out.length < n && pools.some((pool) => pool.length > round); round++) {
    for (const pool of pools) {
      if (pool[round] && out.length < n) out.push(pool[round]);
    }
  }
  return out;
}

/** Questions due for a re-solve today, most urgent first. A view of the one due selector (`dueItemsOn`, lib/revision.ts). */
export function dueQuestions(index: QuestionSummary[], p: Progress, today: string): QuestionSummary[] {
  const byRef = new Map(index.map((q) => [`sql:${q.number}`, q]));
  return dueItemsOn({ progress: p, index, exercises: [] }, today).flatMap((d) => byRef.get(d.ref) ?? []);
}

/** The one `addDays` lives in revision.ts. */
export { addDays };
