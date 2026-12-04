/**
 * Assessment engine (Phase 5, owner: agent D). Picks items, steps difficulty, summarises a finished run. Pure and
 * deterministic: the same inputs and seed always give the same items. It runs nothing and grades nothing; the SQL and Python
 * runners that already exist do that, and report back an `AssessmentItemResult`.
 *
 * The item catalogue (ref, domain, topic, difficulty) is agent A's `catalogue()` in topics.ts; this file never maps topics itself.
 *
 * Selection (documented in docs/DATAFORGE_MASTERY_MODEL.md, constants in `ASSESS_RULES`):
 *  - Pool: items of the chosen domains (and topics, when given). SQL, Python, Pandas and NumPy items mix freely.
 *  - Topic spread: each slot draws a topic by weight, and a topic already used k times counts less (weight / (1 + k)^2), so a
 *    run spreads over topics without forbidding a repeat when the pool is small. Adaptive runs weight weak topics higher (from the mastery state); fixed runs weight all topics equally.
 *  - Item: unsolved items first (when the caller passes the solved set), then the items closest to the slot's difficulty
 *    anywhere in the pool (so the difficulty asked for is honoured whenever some topic has it), then the weighted topic draw
 *    among those, then the seeded draw.
 *  - Fixed runs plan a ramp, Easy to Hard, by `fixedMix`. Adaptive runs start at `startDifficulty` and step after each
 *    result with `nextDifficulty` (first-try pass up, a pass that needed hints or more tries holds, miss down); the item for the next slot is chosen then,
 *    with `pickNextItem`, from what the topics actually have (the difficulty is bounded by the catalogue, never invented).
 *  - A topic or difficulty with no items is skipped, never filled with fake items.
 *
 * Results are stored as `assess` events (`recordAssessmentItem`, through agent F's `appendEvent`): no second store. The list
 * of past runs is derived from those events (`assessmentHistory`).
 */
import type {
  AssessmentItemResult, AssessmentResult, AssessmentSpec, AttemptEvent, Difficulty, DueItem, ItemRef, Recommendation, TopicId, TopicMastery,
} from "./contract";
import type { Progress } from "../progress";
import type { PyExerciseMeta } from "../pyExercises";
import type { QuestionSummary } from "../../types";
import { appendEvent } from "./events";
import { recommend } from "./recommend";
import { catalogue } from "./topics";

export const DIFFICULTIES: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
const rankOf = (d: Difficulty) => DIFFICULTIES.indexOf(d);

export const ASSESS_RULES = {
  minCount: 3,
  maxCount: 20,
  /** Counts offered in the setup. */
  counts: [5, 8, 10, 15] as readonly number[],
  /** Optional countdown choices in minutes; untimed is always allowed. */
  minutes: [15, 30, 45, 60] as readonly number[],
  /** Shares of the count for a fixed run, Easy to Hard (largest remainder rounding). */
  fixedMix: { Easy: 0.4, Medium: 0.4, Hard: 0.2 } as Record<Difficulty, number>,
  /** Topic weight for an adaptive run, by mastery state: weak topics are drawn more often. */
  weakWeight: { "not-started": 1, learning: 4, practising: 3, improving: 2, proficient: 1, mastered: 1 } as Record<string, number>,
  /** Weight of a topic with no model (unknown state). */
  defaultWeight: 2,
  /** A topic already used k times is divided by (1 + k) ** repeatPenaltyExp for the next draw. */
  repeatPenaltyExp: 2,
  /** Adaptive start: median state at or below `learning` starts Easy, at or above `proficient` starts Hard, else Medium. */
  startEasyMaxState: "learning",
  startHardMinState: "proficient",
  /** Recommendations kept after an assessment. */
  nextLimit: 4,
  /** Past runs listed on the setup screen. */
  historyShown: 6,
  /** Seconds left at which the polite live region announces (untimed runs announce nothing). */
  announceAtSec: [300, 60, 0] as readonly number[],
} as const;

const STATE_ORDER = ["not-started", "learning", "practising", "improving", "proficient", "mastered"];

// ---------------------------------------------------------------------------------------------
// Catalogue and seed
// ---------------------------------------------------------------------------------------------

/** FNV-1a, same function as `extras.hash`: a stable number from a string. */
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}
/** mulberry32: a small seeded generator. Deterministic, not for security. */
function rngFrom(seed: string): () => number {
  let a = fnv(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type IndexLike = Parameters<typeof catalogue>[0][number];
type ExerciseLike = Parameters<typeof catalogue>[1][number];

/** The items a spec may draw from. */
export function poolFor(spec: AssessmentSpec, catalogue: ItemRef[]): ItemRef[] {
  const topics = spec.topics?.length ? new Set(spec.topics) : null;
  return catalogue.filter((it) => spec.domains.includes(it.domain) && (!topics || topics.has(it.topic)));
}

export const clampCount = (n: number, available: number = ASSESS_RULES.maxCount) =>
  Math.max(1, Math.min(Math.floor(Number.isFinite(n) ? n : ASSESS_RULES.minCount), ASSESS_RULES.maxCount, available));

// ---------------------------------------------------------------------------------------------
// Difficulty progression
// ---------------------------------------------------------------------------------------------

/**
 * One step: a clean pass (correct, no hint) goes up one level; a pass that needed hints holds the level; a miss goes down
 * one level. The runner passes `assistedHints(item)`, which counts a pass after more than one try as assisted (it holds). Bounded by Easy and Hard. (The catalogue bound is applied when the next item is chosen.)
 */
export function nextDifficulty(prev: Difficulty, ok: boolean, hints: number): Difficulty {
  const i = rankOf(prev);
  const j = !ok ? i - 1 : hints > 0 ? i : i + 1;
  return DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, j))];
}

/** Where an adaptive run begins: from the median mastery state of the topics in scope. No models (or no evidence) starts Easy. */
export function startDifficulty(models: TopicMastery[], topics: TopicId[]): Difficulty {
  const scope = new Set(topics);
  const ranks = models.filter((m) => scope.has(m.topic)).map((m) => STATE_ORDER.indexOf(m.state)).sort((a, b) => a - b);
  if (!ranks.length) return "Easy";
  const median = ranks[Math.floor((ranks.length - 1) / 2)];
  if (median <= STATE_ORDER.indexOf(ASSESS_RULES.startEasyMaxState)) return "Easy";
  if (median >= STATE_ORDER.indexOf(ASSESS_RULES.startHardMinState)) return "Hard";
  return "Medium";
}

/** Slot difficulties of a fixed run: `fixedMix` shares by largest remainder, Easy first. A level the pool lacks gives its slots to the nearest level it has. */
export function fixedPlan(count: number, available: Record<Difficulty, number>): Difficulty[] {
  const mix = ASSESS_RULES.fixedMix;
  const raw = DIFFICULTIES.map((d) => ({ d, n: count * mix[d] }));
  const base = raw.map((r) => ({ ...r, k: Math.floor(r.n), frac: r.n - Math.floor(r.n) }));
  let left = count - base.reduce((t, r) => t + r.k, 0);
  for (const r of [...base].sort((a, b) => b.frac - a.frac || rankOf(b.d) - rankOf(a.d))) { if (left <= 0) break; r.k += 1; left -= 1; }
  const want = Object.fromEntries(base.map((r) => [r.d, r.k])) as Record<Difficulty, number>;
  const have = DIFFICULTIES.filter((d) => available[d] > 0);
  if (!have.length) return [];
  for (const d of DIFFICULTIES) {
    if (available[d] > 0 || want[d] === 0) continue;
    const to = [...have].sort((a, b) => Math.abs(rankOf(a) - rankOf(d)) - Math.abs(rankOf(b) - rankOf(d)) || rankOf(a) - rankOf(b))[0];
    want[to] += want[d];
    want[d] = 0;
  }
  return DIFFICULTIES.flatMap((d) => Array<Difficulty>(want[d]).fill(d));
}

// ---------------------------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------------------------

export interface PickOptions {
  /** Refs the learner has already solved; unsolved items are preferred. */
  solved?: ReadonlySet<string>;
}

const weightOf = (spec: AssessmentSpec, models: Map<TopicId, TopicMastery>, topic: TopicId) =>
  spec.progression === "adaptive" ? (models.has(topic) ? ASSESS_RULES.weakWeight[models.get(topic)!.state] ?? ASSESS_RULES.defaultWeight : ASSESS_RULES.defaultWeight) : 1;

/**
 * The item for the next slot, at `target` difficulty, or the nearest the pool has. `used` are the refs already in the run (in
 * order), so the slot number, and with it the seeded draw, is `used.length`: the same call always gives the same item, which
 * makes a reload in the middle of a run safe. Returns null when the pool is exhausted.
 */
export function pickNextItem(
  spec: AssessmentSpec, models: TopicMastery[], pool: ItemRef[], used: readonly string[], target: Difficulty, seed: string, opts: PickOptions = {},
): ItemRef | null {
  const taken = new Set(used);
  const free = pool.filter((it) => !taken.has(it.ref));
  if (!free.length) return null;
  const byModel = new Map(models.map((m) => [m.topic, m]));
  const usedBy = new Map<TopicId, number>();
  for (const it of pool) if (taken.has(it.ref)) usedBy.set(it.topic, (usedBy.get(it.topic) ?? 0) + 1);

  const rng = rngFrom(`${seed}#${used.length}`);
  // Unsolved items first (all items when none is unsolved), then the items nearest the target difficulty anywhere in the pool,
  // so the difficulty the progression asked for is honoured whenever some topic has it; then a weighted draw of the topic.
  const unsolved = free.filter((it) => !opts.solved?.has(it.ref));
  const from = unsolved.length ? unsolved : free;
  const dist = (it: ItemRef) => Math.abs(rankOf(it.difficulty) - rankOf(target));
  const best = Math.min(...from.map(dist));
  const tier = from.filter((it) => dist(it) === best);
  const topics = [...new Set(tier.map((it) => it.topic))].sort();
  const weights = topics.map((t) => weightOf(spec, byModel, t) / (1 + (usedBy.get(t) ?? 0)) ** ASSESS_RULES.repeatPenaltyExp);
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let topic = topics[topics.length - 1];
  for (let i = 0; i < topics.length; i++) { roll -= weights[i]; if (roll < 0) { topic = topics[i]; break; } }
  const tied = tier.filter((it) => it.topic === topic).sort((a, b) => (a.ref < b.ref ? -1 : 1));
  return tied[Math.floor(rng() * tied.length)];
}

/**
 * The planned items of a run. Fixed: the whole ramp. Adaptive: a first item at `startDifficulty` and the rest provisional at the
 * same level; the runner replaces each next slot with `pickNextItem` after the result, so only the first item is binding.
 * `models` may be empty (no evidence yet). `catalogue` can be passed to skip rebuilding it.
 */
export function pickAssessmentItems(
  spec: AssessmentSpec, models: TopicMastery[], index: IndexLike[], exercises: ExerciseLike[], seed: string, opts: PickOptions & { catalogue?: ItemRef[] } = {},
): ItemRef[] {
  const pool = poolFor(spec, opts.catalogue ?? catalogue(index, exercises));
  if (!pool.length) return [];
  const count = clampCount(spec.count, pool.length);
  let slots: Difficulty[];
  if (spec.progression === "adaptive") {
    slots = Array<Difficulty>(count).fill(startDifficulty(models, [...new Set(pool.map((p) => p.topic))]));
  } else {
    const have: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
    for (const p of pool) have[p.difficulty] += 1;
    slots = fixedPlan(count, have);
  }
  const out: ItemRef[] = [];
  for (const target of slots) {
    const it = pickNextItem(spec, models, pool, out.map((o) => o.ref), target, seed, opts);
    if (it) out.push(it);
  }
  // A fixed run reads as a ramp: Easy first, like a real interview warm-up. Adaptive keeps the draw order.
  return spec.progression === "fixed" ? out.map((it, i) => ({ it, i })).sort((a, b) => rankOf(a.it.difficulty) - rankOf(b.it.difficulty) || a.i - b.i).map((x) => x.it) : out;
}

// ---------------------------------------------------------------------------------------------
// Explanations
// ---------------------------------------------------------------------------------------------

/**
 * The explanation shown for an incorrect item: the item's own `explanation` (Python task), else its `approach` (SQL), else its
 * `why`. Null when the item has none: nothing is invented or generated.
 */
export function explanationFor(src: { explanation?: string | null; approach?: string | null; why?: string | null } | null | undefined): string | null {
  for (const v of [src?.explanation, src?.approach, src?.why]) {
    const t = typeof v === "string" ? v.trim() : "";
    if (t) return t;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------------------------

export interface SummariseContext {
  /** Assessment id (also the event `sid`). Defaults to a deterministic id from the items. */
  id?: string;
  at?: string;
  /** Needed for recommendations; without them `next` is empty (nothing is guessed). */
  progress?: Progress;
  due?: DueItem[];
  now?: Date;
  /** Optional catalogue so a recommendation can link to a specific item instead of the topic. */
  index?: QuestionSummary[];
  exercises?: PyExerciseMeta[];
}

/**
 * An assessment item as the runner reports it. `ok` is the FIRST-TRY pass (the only thing accuracy and mastery count: H-06);
 * `passed` is "passed on any try" (when absent, `ok`), `attempts` the graded submissions. The frozen contract type has no field
 * for the difference, so it is carried here, optional and additive.
 */
export type ScoredItem = AssessmentItemResult & { passed?: boolean; attempts?: number };
/** Passed on any try (a first-try pass is also passed). */
export const passedOf = (i: Pick<ScoredItem, "ok" | "passed">): boolean => i.passed ?? i.ok;
/** The mix shown on the setup screen, read from the rule so text and plan cannot drift apart. */
export const fixedMixText = (): string => DIFFICULTIES.map((d) => `${Math.round(ASSESS_RULES.fixedMix[d] * 100)}% ${d}`).join(", ");

/** `correct` = first-try passes; `passed` = passed on any try; `retried` = passed only after more than one try. */
export function assessmentTotals(items: Pick<ScoredItem, "ok" | "hints" | "passed">[]) {
  const correct = items.filter((i) => i.ok).length;
  const passed = items.filter(passedOf).length;
  return { correct, passed, retried: passed - correct, total: items.length, clean: items.filter((i) => i.ok && i.hints === 0).length, assisted: items.filter((i) => i.ok && i.hints > 0).length };
}

/**
 * The result of a finished run: per-topic correct and total (weakest first), the items with their explanations, and next steps
 * from the one recommender (`recommend.ts`), restricted to the topics this run covered. `models` are the learner's models
 * AFTER the results were stored, so the recommendations see this attempt.
 */
export function summariseAssessment(spec: AssessmentSpec, items: AssessmentItemResult[], models: TopicMastery[], ctx: SummariseContext = {}): AssessmentResult {
  const at = ctx.at ?? (ctx.now ?? new Date()).toISOString();
  const acc = new Map<TopicId, { correct: number; total: number }>();
  for (const it of items) {
    const a = acc.get(it.topic) ?? { correct: 0, total: 0 };
    a.total += 1;
    if (it.ok) a.correct += 1;
    acc.set(it.topic, a);
  }
  const byTopic = [...acc.entries()]
    .map(([topic, v]) => ({ topic, ...v }))
    .sort((a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total || (a.topic < b.topic ? -1 : 1));

  let next: Recommendation[] = [];
  if (ctx.progress && items.length) {
    const covered = new Set(acc.keys());
    next = recommend({ models: models.filter((m) => covered.has(m.topic)), due: (ctx.due ?? []).filter((d) => covered.has(d.topic)), progress: ctx.progress, limit: ASSESS_RULES.nextLimit, now: ctx.now, index: ctx.index, exercises: ctx.exercises })
      .filter((r) => covered.has(r.topic))
      .slice(0, ASSESS_RULES.nextLimit);
  }
  return { id: ctx.id ?? `as-${fnv(items.map((i) => i.ref).join("|") + at).toString(36)}`, at, spec, items, byTopic, next };
}

// ---------------------------------------------------------------------------------------------
// Persistence: events only
// ---------------------------------------------------------------------------------------------

/** New assessment id: `as-` and the start time in base 36 (sortable, unique per start). */
export const newAssessmentId = (startedAt: number) => `as-${startedAt.toString(36)}`;

/**
 * Store one item's result as an `assess` event (agent F's `appendEvent`, the only writer). The id is `${sid}:${ref}`, so storing
 * the same item twice, for example after a reload on the results screen, is one event. `attempts` is the number of graded
 * submissions made on the item; `hints` the hint stage reached (0 = none).
 *
 * Event fields (H-06, the contract for signals.ts `assessed`): `ok` is the FIRST-TRY pass, so `assessed.correct` never counts a
 * retried pass; `n` is the graded submissions; `kind: "retry-pass"` marks an item that passed only after more than one try (`ok`
 * false, passed eventually). An item with `ok` false and no `kind` was not passed at all. `item.ok` is the first-try verdict when
 * the item carries `passed`; a caller that only has `ok` and `attempts` is treated as first-try only when attempts <= 1.
 */
export function recordAssessmentItem(sid: string, item: ScoredItem, attempts?: number, at?: string): AttemptEvent | null {
  const n = attempts ?? item.attempts;
  const firstTry = item.passed === undefined ? item.ok && (n ?? 1) <= 1 : item.ok;
  const retried = passedOf(item) && !firstTry;
  return appendEvent({
    id: `${sid}:${item.ref}`, t: "assess", ref: item.ref, ok: firstTry, sid,
    ...(retried ? { kind: "retry-pass" } : {}),
    ...(item.hints > 0 ? { lvl: Math.min(4, item.hints) } : {}),
    ...(item.sec !== null ? { sec: Math.max(0, Math.round(item.sec)) } : {}),
    ...(n !== undefined ? { n } : {}),
    ...(at ? { at } : {}),
  });
}

/** `correct` counts first-try passes (what mastery sees); `passed` counts passes on any try. */
export interface AssessmentHistoryRow { sid: string; at: string; total: number; correct: number; passed: number; refs: string[] }

/** Past runs, newest first, derived from the events (no second store). A run is the `assess` events that share a `sid`. */
export function assessmentHistory(events: readonly AttemptEvent[] | undefined, limit: number = ASSESS_RULES.historyShown): AssessmentHistoryRow[] {
  const by = new Map<string, AssessmentHistoryRow>();
  for (const e of events ?? []) {
    if (e.t !== "assess" || !e.sid) continue;
    const r = by.get(e.sid) ?? { sid: e.sid, at: e.at, total: 0, correct: 0, passed: 0, refs: [] };
    r.total += 1;
    if (e.ok) r.correct += 1;
    if (e.ok || e.kind === "retry-pass") r.passed += 1;
    if (e.at > r.at) r.at = e.at;
    r.refs.push(e.ref);
    by.set(e.sid, r);
  }
  return [...by.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, limit);
}
