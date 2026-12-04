/**
 * What "weak" means, once. The recommender's `weak.recent-failure` rule, the dashboard, /analytics, /progress, the planner's
 * "Focus this week" and "Practice next" all ask the same question about a topic: is it failing right now? They all answer it with
 * `isWeak(signals)`, so one topic cannot be weak on one screen and fine on another (Phase 5 review H-03).
 *
 * Weak is a statement about RECENT results, not a mastery state: a topic is weak when at least `minAttempts` graded attempts exist,
 * the recent success (the last 10 graded outcomes) is `maxRecent` or lower, and the trend is not already `improvingTrend` better
 * than before. It needs evidence: with fewer attempts or no recent success the answer is "not weak" (never a guess).
 *
 * This file imports types only, so it is safe in any chunk. The numbers are the only copy; recommend.ts re-exports them as `REC.weak`
 * and generates the rule text from them.
 */
import type { TopicMastery, TopicSignals } from "./contract";

export const WEAK_RULE = {
  /** Graded attempts needed before a topic can be called weak. */
  minAttempts: 5,
  /** Recent success at or below which the topic is weak. */
  maxRecent: 0.4,
  /** A topic whose trend is at least this much better is improving, so it is not called weak. */
  improvingTrend: 0.2,
  /** Recommendation priority: 1 point per this much recent success below `maxRecent`, at most `bonusCap` points. */
  bonusStep: 0.1,
  bonusCap: 4,
} as const;

/** The condition of `weak.recent-failure`. */
export const isWeak = (s: TopicSignals): boolean =>
  s.attempts >= WEAK_RULE.minAttempts && s.recentSuccess !== null && s.recentSuccess <= WEAK_RULE.maxRecent && !(s.trend !== null && s.trend >= WEAK_RULE.improvingTrend);

/** The weak topics, worst recent success first, ties by topic id. */
export const weakTopics = (models: readonly TopicMastery[]): TopicMastery[] =>
  models.filter((m) => isWeak(m.signals)).sort((a, b) => a.signals.recentSuccess! - b.signals.recentSuccess! || a.topic.localeCompare(b.topic));
