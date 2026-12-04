/**
 * The learner-model engine, loaded on demand. The dashboard and /progress call `loadEngine()` after mount, so none of the
 * engine modules (taxonomy, signals, mastery, recommendations, due selector) are in the entry chunk or in the prerendered HTML.
 * This file is the only place that imports them; `lib/learning/index.ts` (the facade) and its tests go through `Engine`, so a test
 * can replace the whole engine with a small double (vi.mock of this module).
 */
import type { DueItem, ItemRef, Recommendation, Topic, TopicMastery } from "./contract";
import type { Progress } from "../progress";
// lib/revision.ts is already in the entry chunk (progress.ts imports it), so this static import adds nothing to it. The taxonomy
// (topics.ts, about 2 KB gzip, types-only imports) is in that chunk too, because revision.ts and learningInsights.ts import it
// statically; importing it dynamically here could never split it out, so it is a static import everywhere (review M-06).
import { dueItems } from "../revision";
import { TOPICS, catalogue } from "./topics";

/** Everything the engine needs, built once per change of progress by the facade. */
export interface EngineInputs {
  /** Same shapes as `SignalInputs` (signals.ts); typed loosely here so this file does not depend on the loader types. */
  index: unknown[];
  exercises: unknown[];
  progress: Progress;
  pyStats: Record<string, unknown>;
  sessions: unknown[];
  now: Date;
}

export interface Engine {
  topics: Topic[];
  /** Every SQL question and Python exercise as an `ItemRef` (ref to topic and domain). */
  catalogue(index: unknown[], exercises: unknown[]): ItemRef[];
  masteryModel(i: EngineInputs): TopicMastery[];
  dueItems(i: EngineInputs): DueItem[];
  /** `index` and `exercises` (loader data) let a recommendation link the specific next item. */
  recommend(i: { models: TopicMastery[]; due: DueItem[]; progress: Progress; limit?: number; now?: Date; index?: unknown[]; exercises?: unknown[] }): Recommendation[];
}

let loading: Promise<Engine> | null = null;

/** Loads the two lazy engine modules (mastery and recommendations) once (one request each, cached by the module system) and returns their functions. */
export function loadEngine(): Promise<Engine> {
  loading ??= Promise.all([import("./masteryModel"), import("./recommend")]).then(([m, r]) => ({
    topics: TOPICS,
    catalogue: (index, exercises) => catalogue(index as never, exercises as never),
    masteryModel: (i) => m.masteryModel(i as never),
    dueItems: (i) => dueItems(i as never),
    recommend: (i) => r.recommend(i as never),
  }));
  // A failed load (offline chunk) must be retryable on the next mount.
  loading.catch(() => { loading = null; });
  return loading;
}
