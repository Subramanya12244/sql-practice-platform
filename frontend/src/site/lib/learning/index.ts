/**
 * The facade the pages use (Phase 5, owner: agent E). One hook, `useLearnerModel()`, returns the learner model for the whole
 * page: mastery per topic, the recommendations and the due items. It is the single place that assembles the engine inputs
 * (progress, loader data, Python stats, sessions) so no page builds its own.
 *
 * Rules:
 *  - Computed after mount only. Before that (the server render, the first client render) `ready` is false and the arrays are
 *    empty constants, so the markup is identical on server and client and nothing differs at hydration.
 *  - The engine modules are lazy (`engine.ts`): they are fetched after mount, never in the entry chunk or the prerender.
 *  - Memoised over progress, the loader data, Python stats, sessions and the local day: a re-render with the same inputs does no
 *    work, but a page left open across midnight recomputes (due dates and "days since" depend on today) once the tab is shown or
 *    focused again, or when a timer reaches the next local midnight (review M-15). `now` is never frozen across days.
 *  - A failure in the engine never breaks the page: `failed` is true, `ready` is true and the arrays are empty, and the page
 *    says it could not compute the model instead of showing numbers it does not have.
 *
 * Import this module by its full path (`lib/learning/index`): `lib/learning.ts` (notes and categories) sits beside this folder.
 */
import { useEffect, useMemo, useState } from "react";
import { usePage } from "../../SiteApp";
import { today, useProgress, type Progress } from "../progress";
import { readStats, subscribeStats, type PyStat } from "../pyPractice";
import type { DueItem, ItemRef, Recommendation, Topic, TopicMastery } from "./contract";
import { loadEngine, type Engine, type EngineInputs } from "./engine";

export interface LearnerModel {
  models: TopicMastery[];
  recommendations: Recommendation[];
  due: DueItem[];
  ready: boolean;
  /** The taxonomy (labels, domains, sources); empty until ready. An addition to the frozen shape, for display only. */
  topics: Topic[];
  /** Item refs to topic and domain (for reading `assess` events); empty until ready. */
  items: ItemRef[];
  /** The engine threw or could not be loaded. `ready` is still true; the arrays are empty. */
  failed: boolean;
}

const EMPTY_MODELS: TopicMastery[] = [];
const EMPTY_RECS: Recommendation[] = [];
const EMPTY_DUE: DueItem[] = [];
const EMPTY_TOPICS: Topic[] = [];
const EMPTY_ITEMS: ItemRef[] = [];

/** What every consumer sees until the browser has computed the model. A constant, so it is the same object every render. */
export const NOT_READY: LearnerModel = { models: EMPTY_MODELS, recommendations: EMPTY_RECS, due: EMPTY_DUE, ready: false, topics: EMPTY_TOPICS, items: EMPTY_ITEMS, failed: false };

/** How many recommendations the model computes (the dashboard shows the first few). */
export const RECOMMENDATION_LIMIT = 5;

/** The pure assembly: engine plus inputs to a model. Exported for the tests (a double engine, fixed `now`). */
export function computeLearnerModel(engine: Engine, i: EngineInputs): LearnerModel {
  try {
    const models = engine.masteryModel(i);
    const due = engine.dueItems(i);
    const recommendations = engine.recommend({ models, due, progress: i.progress, limit: RECOMMENDATION_LIMIT, now: i.now, index: i.index, exercises: i.exercises });
    return { models, recommendations, due, ready: true, topics: engine.topics, items: engine.catalogue(i.index, i.exercises), failed: false };
  } catch {
    return { models: EMPTY_MODELS, recommendations: EMPTY_RECS, due: EMPTY_DUE, ready: true, topics: engine.topics, items: EMPTY_ITEMS, failed: true };
  }
}

/** The local day (the same key every page uses), refreshed when the tab is shown or focused and at the next local midnight. */
export function useDayKey(): string {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const refresh = () => setDay(today());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const n = new Date();
      const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1).getTime();
      timer = setTimeout(() => { refresh(); arm(); }, Math.max(1000, Math.min(next - n.getTime(), 2 ** 31 - 1)));
    };
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    arm();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  return day;
}

export function useLearnerModel(): LearnerModel {
  const { data } = usePage();
  const progress: Progress = useProgress();
  const [engine, setEngine] = useState<Engine | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pyStats, setPyStats] = useState<Record<string, PyStat> | null>(null);
  // `today()` on the first render differs from the server's only in the model's inputs, which are not rendered until ready.
  const day = useDayKey();

  useEffect(() => {
    let live = true;
    loadEngine().then((e) => live && setEngine(e), () => live && setLoadFailed(true));
    setPyStats(readStats());
    const off = subscribeStats(() => setPyStats(readStats()));
    return () => { live = false; off(); };
  }, []);

  const index = data.index;
  const exercises = data.exercises;
  const sessions = progress.sessions;
  return useMemo(() => {
    if (loadFailed) return { ...NOT_READY, ready: true, failed: true };
    if (!engine || !pyStats || !index.length) return NOT_READY;
    return computeLearnerModel(engine, { index, exercises: exercises ?? [], progress, pyStats, sessions: sessions ?? [], now: new Date() });
    // `day` is a dependency on purpose: it makes `new Date()` above fresh after midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, loadFailed, pyStats, index, exercises, progress, sessions, day]);
}
