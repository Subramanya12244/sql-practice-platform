/**
 * Explainable recommendations (Phase 5, owner: agent A). THE recommender: deterministic rules over the learner model, no model,
 * no randomness, no AI. Every recommendation names the rule that produced it and states the numbers behind it. Below a rule's
 * minimum evidence the rule says nothing, so a new learner gets an empty list, never a guess.
 *
 * Inputs are the mastery model (agent D, `TopicMastery[]`, which carries the signals), the due items (agent C) and the progress
 * record (unresolved mistakes). The catalogue (`index`, `exercises`) is optional: with it, a recommendation about practice links
 * to the specific next item and carries its `ref`; without it the link is the topic page (SQL) or the Python practice list.
 *
 * Priority = the rule's `base` plus its documented bonus, so the order is reproducible by hand (see `RULES` and the table in
 * docs/roadmap/PHASE5_A_NOTES.md). Ties break by rule order then topic id. At most one topic-level recommendation per topic
 * (the highest) and one retry per topic.
 *
 * Every number below is a constant here (`REC`). `explain(rule)` is generated from these constants, so the docs cannot drift.
 */
import type { Difficulty, DueItem, Recommendation, RecommendationKind, MasteryState, Topic, TopicId, TopicMastery } from "./contract";
import { LAB_TOPIC_PATH, TOPICS, catalogue, dependentsOf, topicById, topicOfDaily, topicTitle } from "./topics";
import { WEAK_RULE, isWeak } from "./weak";
import { SIGNAL_RULES } from "./signals";
import { isLabRef, labItem, labItemPath } from "../lab/items";
import type { Progress } from "../progress";
import type { QuestionSummary } from "../../types";
import type { PyExerciseMeta } from "../pyExercises";
import { PY_CATEGORY_LABEL, SQL_CATEGORY_LABEL } from "../mistakes";
import { DAY_BY_ID, dayHref } from "../daily";
import { dayKey } from "../learnerDay";

/** Existing routes only (routes.tsx). `assess` is where the assessment lives today; the integrator may point it at /assessment/practice. */
export const ROUTES = {
  review: "/review",
  mistakes: "/mistakes",
  pythonList: "/practice/python",
  sqlTopic: (slug: string) => `/topics/${slug}`,
  sqlQuestion: (slug: string) => `/questions/${slug}`,
  pyExercise: (slug: string) => `/practice/python/${slug}`,
  assess: { sql: "/assessment/practice", python: "/assessment/practice" },
} as const;

/** Every threshold of every rule. A rule fires only when its numbers are met; none of these appears only in prose. */
export const REC = {
  /** `weak.recent-failure`: the one definition of a weak topic (weak.ts), shared with every surface that says "weak". */
  weak: WEAK_RULE,
  repeated: {
    /** `weak.repeated-mistake`: the signals' repeated mistake (3 failures across 2 items, the Notebook rule) is current while recent success is below this. */
    minCount: SIGNAL_RULES.repeatedMinCount, minItems: SIGNAL_RULES.repeatedMinItems,
    /** Priority: 1 point per failure beyond `minCount`, at most this many. */
    bonusCap: 5,
    maxRecent: 0.7,
    /** Categories that name nothing to practise. */
    ignore: ["other"] as readonly string[],
  },
  forgetting: { minReviews: 3, maxRemembered: 0.5 },
  due: { minItems: 1, overdueBonusCap: 9 },
  easier: {
    /** `foundation.easier-items`: attempts, recent success at or below, and fewer than this many Easy items solved. */
    minAttempts: 5, maxRecent: 0.5, easySolvedBelow: 2,
  },
  prerequisite: {
    /** The advanced topic is started with this many graded attempts and not yet improving. */
    startedAttempts: 3,
    /** A prerequisite is weak with this many attempts and recent success below this. */
    weakAttempts: 3, weakRecent: 0.5,
  },
  retry: { minFails: 2, bonusCap: 5 },
  advance: {
    states: ["proficient", "mastered"] as readonly MasteryState[],
    /** `advance.ready`: the next topic has not been started or is still being learned. */
    nextStates: ["not-started", "learning"] as readonly MasteryState[],
    /** `advance.harder`. */
    minIndependent: 3, minRecent: 0.7, minSolvedAtLevel: 2,
  },
  /** `practise.stale`: priority gets 1 point per `weekDays` days beyond `days`, at most `weekBonusCap`. */
  stale: { days: 21, weekDays: 7, minSolved: 2, minAttempts: 3, weekBonusCap: 9, states: ["practising", "improving", "proficient"] as readonly MasteryState[] },
  assess: { minAttempts: 8, minSolved: 4, maxAssessed: 0 },
} as const;

type Rule = { id: string; kind: RecommendationKind; base: number; condition: string; minEvidence: string };
/** The base priority of every rule. The rule text below prints these values, so the number is written once. */
const BASE = {
  due: 82, easier: 90, weak: 85, prereqWeak: 80, forgetting: 78, repeated: 75, retry: 70, prereqUntouched: 72, ready: 60, harder: 55, stale: 40, assess: 30,
} as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The rule table, in tie-break order. `condition` and `minEvidence` are generated from `REC`. */
export const RULES: readonly Rule[] = [
  { id: "revise.due", kind: "revise", base: BASE.due,
    condition: `Scheduled reviews are due in the topic. Priority ${BASE.due} plus 1 per day the oldest is overdue (at most ${REC.due.overdueBonusCap}).`,
    minEvidence: `${plural(REC.due.minItems, "due item")} from the revision schedule.` },
  { id: "foundation.easier-items", kind: "foundation", base: BASE.easier,
    condition: `Recent success is ${pct(REC.easier.maxRecent)} or lower over at least ${REC.easier.minAttempts} graded attempts, and fewer than ${REC.easier.easySolvedBelow} Easy items are solved while Easy items remain. Priority ${BASE.easier}, above weak.recent-failure so the more specific advice wins the topic.`,
    minEvidence: `${REC.easier.minAttempts} graded attempts and ${SIGNAL_RULES.recentMin} outcomes for the recent success.` },
  { id: "weak.recent-failure", kind: "practise", base: BASE.weak,
    condition: `Recent success is ${pct(REC.weak.maxRecent)} or lower over at least ${REC.weak.minAttempts} graded attempts, and the trend is not ${Math.round(REC.weak.improvingTrend * 100)} points better than before. "Revise" when the topic has solves, else "Practise". Priority ${BASE.weak} plus 1 per ${Math.round(REC.weak.bonusStep * 100)} points below the threshold (at most ${REC.weak.bonusCap}).`,
    minEvidence: `${REC.weak.minAttempts} graded attempts.` },
  { id: "foundation.prerequisite-weak", kind: "foundation", base: BASE.prereqWeak,
    condition: `A topic is started (at least ${REC.prerequisite.startedAttempts} graded attempts, not yet improving) while a prerequisite has recent success below ${pct(REC.prerequisite.weakRecent)} over at least ${REC.prerequisite.weakAttempts} attempts. Priority ${BASE.prereqWeak}.`,
    minEvidence: `${REC.prerequisite.startedAttempts} attempts in the topic and ${REC.prerequisite.weakAttempts} in the prerequisite.` },
  { id: "revise.forgetting", kind: "revise", base: BASE.forgetting,
    condition: `At most ${pct(REC.forgetting.maxRemembered)} of the topic's scheduled reviews were remembered, from at least ${REC.forgetting.minReviews} reviews. Priority ${BASE.forgetting}.`,
    minEvidence: `${REC.forgetting.minReviews} scheduled reviews.` },
  { id: "weak.repeated-mistake", kind: "practise", base: BASE.repeated,
    condition: `One mistake category went wrong at least ${REC.repeated.minCount} times across at least ${REC.repeated.minItems} items, and recent success is below ${pct(REC.repeated.maxRecent)} or unknown. Priority ${BASE.repeated} plus 1 per failure beyond ${REC.repeated.minCount} (at most ${REC.repeated.bonusCap}).`,
    minEvidence: `${REC.repeated.minCount} failures of one category across ${REC.repeated.minItems} items (the Mistake Notebook rule).` },
  { id: "retry.unresolved", kind: "retry", base: BASE.retry,
    condition: `An item has at least ${REC.retry.minFails} failed graded attempts and has not been solved since its last failure (not marked understood). Priority ${BASE.retry} plus 1 per failure beyond ${REC.retry.minFails} (at most ${REC.retry.bonusCap}).`,
    minEvidence: `${REC.retry.minFails} failed attempts on the item.` },
  { id: "foundation.prerequisite-untouched", kind: "foundation", base: BASE.prereqUntouched,
    condition: `A topic is started (at least ${REC.prerequisite.startedAttempts} graded attempts, not yet improving) and a prerequisite has no attempt at all. Priority ${BASE.prereqUntouched}.`,
    minEvidence: `${REC.prerequisite.startedAttempts} attempts in the topic; none in the prerequisite.` },
  { id: "advance.ready", kind: "advance", base: BASE.ready,
    condition: `Every prerequisite of a topic is ${REC.advance.states.join(" or ")} and the topic is ${REC.advance.nextStates.join(" or ").replace("-", " ")}. Priority ${BASE.ready}.`,
    minEvidence: `The prerequisites' mastery states (which need their own evidence).` },
  { id: "advance.harder", kind: "advance", base: BASE.harder,
    condition: `The topic is ${REC.advance.states.join(" or ")}, with at least ${REC.advance.minIndependent} independent solves, recent success of ${pct(REC.advance.minRecent)} or more, at least ${REC.advance.minSolvedAtLevel} solves at the hardest level reached, and unsolved items one level up. Priority ${BASE.harder}.`,
    minEvidence: `${REC.advance.minIndependent} independent solves and ${SIGNAL_RULES.recentMin} graded outcomes.` },
  { id: "practise.stale", kind: "practise", base: BASE.stale,
    condition: `The topic was last practised at least ${REC.stale.days} days ago, with at least ${REC.stale.minSolved} solves and ${REC.stale.minAttempts} attempts. Priority ${BASE.stale} plus 1 per ${REC.stale.weekDays} days beyond the threshold (at most ${REC.stale.weekBonusCap}).`,
    minEvidence: `${REC.stale.minSolved} solves, ${REC.stale.minAttempts} attempts and a last-activity date.` },
  { id: "assess.enough-evidence", kind: "assess", base: BASE.assess,
    condition: `The domain's most practised topic has at least ${REC.assess.minAttempts} graded attempts and ${REC.assess.minSolved} solves and no assessment attempt yet. At most one per domain. Priority ${BASE.assess}.`,
    minEvidence: `${REC.assess.minAttempts} attempts and ${REC.assess.minSolved} solves.` },
];
const RULE_BY_ID = new Map(RULES.map((r, i) => [r.id, { ...r, order: i }]));

/** The condition behind a rule id, for the docs and the "why this?" affordance. Undefined for an unknown id. */
export const explain = (rule: string): string | undefined => RULE_BY_ID.get(rule)?.condition;
/** Rule ids in tie-break order. */
export const RULE_IDS: readonly string[] = RULES.map((r) => r.id);

// ── Inputs ───────────────────────────────────────────────────────────────
export interface RecommendInputs {
  models: TopicMastery[];
  due: DueItem[];
  progress: Progress;
  limit?: number;
  now?: Date;
  /** Optional catalogue: link to the specific next item instead of the topic. */
  index?: QuestionSummary[];
  exercises?: PyExerciseMeta[];
}

interface Ctx {
  now: Date;
  progress: Progress;
  byTopic: Map<TopicId, TopicMastery>;
  index?: QuestionSummary[];
  exercises?: PyExerciseMeta[];
  items?: ReturnType<typeof catalogue>;
  slugOf: Map<string, string>;
  titleOf: Map<string, string>;
}

const RANK: Record<Difficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };
const LEVELS: Difficulty[] = ["Easy", "Medium", "Hard"];
const topicName = (id: TopicId) => topicTitle(topicById(id), id);

/** Route of a topic's practice page when no specific item is known. */
function topicRoute(t: Topic | undefined): string {
  if (t && LAB_TOPIC_PATH[t.id]) return LAB_TOPIC_PATH[t.id]; // Phase 6 lab topics are practised in the lab
  return t?.domain === "sql" && t.sources.sqlTopic ? ROUTES.sqlTopic(t.sources.sqlTopic) : ROUTES.pythonList;
}

function solvedRef(ctx: Ctx, ref: string): boolean {
  if (ref.startsWith("sql:")) return Boolean(ctx.progress.questions[Number(ref.slice(4))]?.solvedAt);
  return Boolean(ctx.progress.lessons?.[ref]);
}

type PickMode = "step" | "easy" | { harder: Difficulty };

/**
 * The next unsolved item of a topic, when the catalogue is known. `step`: the easiest unsolved item, but never more than one level
 * above the hardest item already solved in the topic. `easy`: the easiest unsolved item. `harder`: the first unsolved item of that
 * level. Ties by item number or slug, so the pick is reproducible.
 */
function pick(ctx: Ctx, topic: TopicId, mode: PickMode): { ref: string; to: string; label: string; difficulty: Difficulty } | null {
  if (!ctx.items) return null;
  const all = ctx.items.filter((x) => x.topic === topic);
  const open = all.filter((x) => !solvedRef(ctx, x.ref));
  const hardestSolved = Math.max(-1, ...all.filter((x) => solvedRef(ctx, x.ref)).map((x) => RANK[x.difficulty]));
  const order = (a: { ref: string; difficulty: Difficulty }, b: { ref: string; difficulty: Difficulty }) =>
    RANK[a.difficulty] - RANK[b.difficulty] || a.ref.localeCompare(b.ref, undefined, { numeric: true });
  let chosen: (typeof all)[number] | undefined;
  if (typeof mode === "object") chosen = open.filter((x) => x.difficulty === mode.harder).sort(order)[0];
  else if (mode === "easy") chosen = [...open].sort(order)[0];
  else chosen = open.filter((x) => RANK[x.difficulty] <= hardestSolved + 1).sort(order)[0] ?? [...open].sort(order)[0];
  if (!chosen) return null;
  const slug = ctx.slugOf.get(chosen.ref);
  if (!slug) return null;
  const to = chosen.ref.startsWith("sql:") ? ROUTES.sqlQuestion(slug) : ROUTES.pyExercise(slug);
  return { ref: chosen.ref, to, label: ctx.titleOf.get(chosen.ref) ?? chosen.ref, difficulty: chosen.difficulty };
}

const withItem = (ctx: Ctx, topic: TopicId, mode: PickMode, base: { to: string; why: string }): { to: string; why: string; ref?: string } => {
  const p = pick(ctx, topic, mode);
  return p ? { to: p.to, ref: p.ref, why: `${base.why} Next: ${p.label} (${p.difficulty}).` } : base;
};

const rec = (rule: string, topic: TopicId, title: string, why: string, to: string, bonus = 0, ref?: string, key = topic): Recommendation & { key: string } => {
  const r = RULE_BY_ID.get(rule)!;
  return { id: `${rule}:${ref ?? topic}`, kind: r.kind, topic, title, why, rule, to, priority: r.base + bonus, ...(ref ? { ref } : {}), key };
};

// ── The rules ────────────────────────────────────────────────────────────
type R = Recommendation & { key: string };

function ruleDue(ctx: Ctx, due: DueItem[]): R[] {
  const by = new Map<TopicId, DueItem[]>();
  for (const d of due) (by.get(d.topic) ?? by.set(d.topic, []).get(d.topic)!).push(d);
  const out: R[] = [];
  for (const [topic, items] of by) {
    if (items.length < REC.due.minItems || !topicById(topic)) continue;
    const oldest = [...items].sort((a, b) => b.overdueDays - a.overdueDays || a.ref.localeCompare(b.ref, undefined, { numeric: true }))[0];
    const late = Math.max(0, oldest.overdueDays);
    const bonus = Math.min(late, REC.due.overdueBonusCap);
    const slug = ctx.slugOf.get(oldest.ref);
    const single = items.length === 1 && slug;
    const why = `${plural(items.length, "review is", "reviews are")} due in ${topicName(topic)}${late > 0 ? `, the oldest ${plural(late, "day")} late` : ""} (${oldest.reason}).`;
    out.push(rec("revise.due", topic, `Revise ${single ? ctx.titleOf.get(oldest.ref) ?? topicName(topic) : topicName(topic)}`, why,
      ROUTES.review, bonus, single ? oldest.ref : undefined, topic));
  }
  return out;
}

function ruleWeak(ctx: Ctx, m: TopicMastery): R[] {
  const s = m.signals;
  const out: R[] = [];
  if (m.state === "not-started") return out;
  const name = topicName(m.topic);
  const failing = isWeak(s);
  const failingNumbers = `Recent success in ${name} is ${pct(s.recentSuccess ?? 0)}; ${s.incorrect} of ${s.attempts} graded attempts were incorrect${s.trend !== null ? `, and the trend is ${s.trend >= 0 ? "+" : "-"}${Math.abs(Math.round(s.trend * 100))} points` : ""}.`;
  if (failing) {
    // foundation.easier-items takes the topic when the learner has not yet cleared the Easy items (same evidence, more specific advice).
    const easyLeft = s.itemsByDifficulty.Easy - s.solvedByDifficulty.Easy;
    if (s.recentSuccess! <= REC.easier.maxRecent && s.attempts >= REC.easier.minAttempts && s.solvedByDifficulty.Easy < REC.easier.easySolvedBelow && easyLeft > 0) {
      const w = withItem(ctx, m.topic, "easy", { to: topicRoute(topicById(m.topic)), why: `${failingNumbers} Only ${s.solvedByDifficulty.Easy} of ${s.itemsByDifficulty.Easy} Easy items are solved.` });
      out.push(rec("foundation.easier-items", m.topic, `Do easier ${name} exercises first`, w.why, w.to, 0, w.ref));
    }
    // Whole steps of `bonusStep` below the threshold (rounded first: 0.4 - 0.3 is 0.10000000000000003 in floating point).
    const bonus = Math.min(REC.weak.bonusCap, Math.floor(Number(((REC.weak.maxRecent - s.recentSuccess!) / REC.weak.bonusStep).toFixed(6))));
    const revise = s.solved > 0;
    const w = withItem(ctx, m.topic, "step", { to: topicRoute(topicById(m.topic)), why: failingNumbers });
    out.push(rec("weak.recent-failure", m.topic, `${revise ? "Revise" : "Practise"} ${name}`, w.why, w.to, Math.max(0, bonus), w.ref));
  }
  // Repeated mistake.
  const top = [...s.repeatedMistakes].filter((r) => !REC.repeated.ignore.includes(r.kind)).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind))[0];
  if (top && (s.recentSuccess === null || s.recentSuccess < REC.repeated.maxRecent)) {
    const labels = topicById(m.topic)?.domain === "sql" ? SQL_CATEGORY_LABEL : PY_CATEGORY_LABEL;
    const label = labels[top.kind] ?? top.kind;
    out.push(rec("weak.repeated-mistake", m.topic, `Practise ${label} in ${name}`, `${label} went wrong ${top.count} times across at least ${REC.repeated.minItems} items in ${name}.`, ROUTES.mistakes, Math.min(REC.repeated.bonusCap, top.count - REC.repeated.minCount)));
  }
  // Forgetting after review.
  const r = s.revision;
  if (r.reviews >= REC.forgetting.minReviews && r.remembered / r.reviews <= REC.forgetting.maxRemembered) {
    out.push(rec("revise.forgetting", m.topic, `Revise ${name}`, `You remembered ${r.remembered} of ${r.reviews} scheduled reviews in ${name}.`, ROUTES.review));
  }
  return out;
}

function ruleStale(ctx: Ctx, m: TopicMastery): R[] {
  const s = m.signals;
  if (!s.lastAt || !REC.stale.states.includes(m.state)) return [];
  const days = Math.floor((ctx.now.getTime() - Date.parse(s.lastAt)) / 86_400_000);
  if (!Number.isFinite(days) || days < REC.stale.days || s.solved < REC.stale.minSolved || s.attempts < REC.stale.minAttempts) return [];
  const name = topicName(m.topic);
  const w = withItem(ctx, m.topic, "step", { to: topicRoute(topicById(m.topic)), why: `Last practised ${plural(days, "day")} ago; ${s.solved} of ${s.items} items solved.` });
  return [rec("practise.stale", m.topic, `Practise ${name}`, w.why, w.to, Math.min(REC.stale.weekBonusCap, Math.floor((days - REC.stale.days) / REC.stale.weekDays)), w.ref)];
}

function rulePrerequisite(ctx: Ctx, m: TopicMastery): R[] {
  const t = topicById(m.topic);
  const s = m.signals;
  if (!t || !t.prerequisites.length) return [];
  if (s.attempts < REC.prerequisite.startedAttempts || m.state === "not-started" || m.state === "improving" || m.state === "proficient" || m.state === "mastered") return [];
  const pre = t.prerequisites.flatMap((id) => { const p = ctx.byTopic.get(id); return p ? [p] : []; });
  // Weakest prerequisite with enough evidence of weakness.
  const weak = pre.filter((p) => p.signals.attempts >= REC.prerequisite.weakAttempts && p.signals.recentSuccess !== null && p.signals.recentSuccess < REC.prerequisite.weakRecent && (p.state === "learning" || p.state === "practising"))
    .sort((a, b) => a.signals.recentSuccess! - b.signals.recentSuccess! || a.topic.localeCompare(b.topic))[0];
  if (weak) {
    const w = withItem(ctx, weak.topic, "step", { to: topicRoute(topicById(weak.topic)), why: `${topicName(weak.topic)}: recent success ${pct(weak.signals.recentSuccess!)} over ${plural(weak.signals.attempts, "attempt")}. ${topicName(m.topic)} builds on it and you have made ${plural(s.attempts, "attempt")} there.` });
    return [rec("foundation.prerequisite-weak", weak.topic, `Revise ${topicName(weak.topic)} before going deeper into ${topicName(m.topic)}`, w.why, w.to, 0, w.ref)];
  }
  const untouched = pre.filter((p) => p.signals.attempted === 0 && p.signals.attempts === 0).sort((a, b) => a.topic.localeCompare(b.topic))[0];
  if (untouched) {
    const w = withItem(ctx, untouched.topic, "easy", { to: topicRoute(topicById(untouched.topic)), why: `You have made ${plural(s.attempts, "attempt")} in ${topicName(m.topic)} and none in ${topicName(untouched.topic)}, which it builds on.` });
    return [rec("foundation.prerequisite-untouched", untouched.topic, `Start ${topicName(untouched.topic)} before going deeper into ${topicName(m.topic)}`, w.why, w.to, 0, w.ref)];
  }
  return [];
}

const levelUp = (d: Difficulty): Difficulty | null => LEVELS[RANK[d] + 1] ?? null;

function ruleAdvance(ctx: Ctx, m: TopicMastery): R[] {
  if (!REC.advance.states.includes(m.state)) return [];
  const s = m.signals;
  const out: R[] = [];
  const name = topicName(m.topic);
  // advance.ready: a topic that builds on this one, where every prerequisite is solid and the topic itself is not yet underway.
  for (const next of dependentsOf(m.topic)) {
    const nm = ctx.byTopic.get(next.id);
    if (!nm || !REC.advance.nextStates.includes(nm.state)) continue;
    const pres = next.prerequisites.map((id) => ctx.byTopic.get(id));
    if (!pres.every((p) => p && REC.advance.states.includes(p.state))) continue;
    const basis = pres.map((p) => `${topicName(p!.topic)} (${p!.signals.independentSolves} independent ${p!.signals.independentSolves === 1 ? "solve" : "solves"}${p!.signals.recentSuccess !== null ? `, recent success ${pct(p!.signals.recentSuccess)}` : ""})`).join(" and ");
    const started = nm.signals.attempts > 0 ? `${plural(nm.signals.attempts, "attempt")} so far` : "not started";
    const w = withItem(ctx, next.id, "easy", { to: topicRoute(next), why: `${basis} ${pres.length === 1 ? "is" : "are"} solid; ${topicName(next.id)} builds on ${pres.length === 1 ? "it" : "them"} and is ${started}.` });
    out.push(rec("advance.ready", next.id, `Move to ${topicName(next.id)}`, w.why, w.to, 0, w.ref));
  }
  // advance.harder: solid at the level reached, harder items remain.
  const reached = LEVELS.filter((d) => s.solvedByDifficulty[d] > 0).pop();
  const nextLevel = reached ? levelUp(reached) : null;
  if (reached && nextLevel && s.independentSolves >= REC.advance.minIndependent && s.recentSuccess !== null && s.recentSuccess >= REC.advance.minRecent
    && s.solvedByDifficulty[reached] >= REC.advance.minSolvedAtLevel && s.itemsByDifficulty[nextLevel] > s.solvedByDifficulty[nextLevel]) {
    const left = s.itemsByDifficulty[nextLevel] - s.solvedByDifficulty[nextLevel];
    const w = withItem(ctx, m.topic, { harder: nextLevel }, { to: topicRoute(topicById(m.topic)), why: `${plural(s.independentSolves, "independent solve")}, recent success ${pct(s.recentSuccess)}, ${s.solvedByDifficulty[reached]} ${reached} solved; ${plural(left, `${nextLevel} item`)} left in ${name}.` });
    out.push(rec("advance.harder", m.topic, `Attempt ${nextLevel} ${name} exercises`, w.why, w.to, 0, w.ref));
  }
  return out;
}

// retry.unresolved ─────────────────────────────────────────────────────────
function ruleRetry(ctx: Ctx): R[] {
  const p = ctx.progress;
  const out: R[] = [];
  const topicOfRef = (ref: string, kind: "sql" | "python", topic: string): TopicId | null => {
    const cat = ctx.items?.find((x) => x.ref === ref);
    if (cat) return cat.topic;
    // Phase 6 lab items (a failed debugging challenge or case task): the lab catalogue's topic, else the topic the mistake recorded.
    if (isLabRef(ref)) return labItem(ref)?.topic ?? (topicById(topic) ? topic : null);
    if (ref.startsWith("daily:")) {
      const day = DAY_BY_ID.get(ref.slice(6).split("#")[0]);
      return day ? topicOfDaily({ phase: day.phase, topicHint: day.title }) : null;
    }
    // Without the catalogue a SQL item is filed under its recorded topic; Python under its category (a Pandas or NumPy exercise needs the catalogue).
    const id = kind === "sql" ? `sql:${topic}` : `python:${topic}`;
    return topicById(id) ? id : null;
  };
  const failures = new Map<string, { fails: number; lastAt: string }>();
  for (const [ref, m] of Object.entries(p.mistakes ?? {})) {
    // Unresolved is time-aware, as in the review queue (revision.ts): a pass AFTER the last failure resolves it, a pass before it does not.
    const understood = m.understood && m.understood >= m.lastAt;
    const resolved = Boolean(m.solved && m.solved > m.lastAt);
    if (resolved || understood || m.count < REC.retry.minFails) continue;
    failures.set(ref, { fails: m.count, lastAt: m.lastAt });
  }
  // Older SQL records have counters but no Notebook entry: practised, never solved, at least the minimum attempts.
  if (ctx.items) for (const x of ctx.items) {
    if (!x.ref.startsWith("sql:") || failures.has(x.ref)) continue;
    const q = p.questions[Number(x.ref.slice(4))];
    if (q?.practiced && !q.solvedAt && q.attempts >= REC.retry.minFails && !p.mistakes?.[x.ref]) failures.set(x.ref, { fails: q.attempts, lastAt: q.startedAt ?? "" });
  }
  for (const [ref, f] of failures) {
    const m = p.mistakes?.[ref];
    const topic = topicOfRef(ref, ref.startsWith("sql:") ? "sql" : "python", m?.topic ?? "");
    if (!topic || !topicById(topic)) continue;
    let label = ctx.titleOf.get(ref);
    let to: string | undefined;
    const slug = ctx.slugOf.get(ref);
    if (slug) to = ref.startsWith("sql:") ? ROUTES.sqlQuestion(slug) : ROUTES.pyExercise(slug);
    if (ref.startsWith("daily:")) {
      const day = DAY_BY_ID.get(ref.slice(6).split("#")[0]);
      if (!day) continue;
      label = `Day ${day.day} ${day.title}`;
      to = dayHref(day);
    }
    if (isLabRef(ref)) { label = labItem(ref)?.title ?? label; to = labItemPath(ref); }
    // Without the catalogue the link is the Notebook, which lists the item.
    label ??= ref.startsWith("sql:") ? `Q${ref.slice(4)}` : ref.slice(3).replace(/-/g, " ");
    to ??= ROUTES.mistakes;
    const days = f.lastAt ? Math.max(0, Math.floor((dayMsOf(ctx.now) - dayMsOf(new Date(f.lastAt))) / 86_400_000)) : null;
    const why = `${plural(f.fails, "failed attempt")} and no pass since${days !== null && Number.isFinite(days) ? `; the last try was ${days === 0 ? "today" : `${plural(days, "day")} ago`}` : ""}.`;
    out.push(rec("retry.unresolved", topic, `Retry ${label}`, why, to, Math.min(REC.retry.bonusCap, f.fails - REC.retry.minFails), ref, `${topic}|retry`));
  }
  return out;
}
const dayMsOf = (d: Date) => Date.parse(`${dayKey(d)}T00:00:00Z`);

function ruleAssess(models: TopicMastery[]): R[] {
  const out: R[] = [];
  for (const domain of ["sql", "python", "pandas", "numpy"] as const) {
    const best = models.filter((m) => topicById(m.topic)?.domain === domain && m.signals.attempts >= REC.assess.minAttempts && m.signals.solved >= REC.assess.minSolved && m.signals.assessed.attempts <= REC.assess.maxAssessed)
      .sort((a, b) => b.signals.attempts - a.signals.attempts || a.topic.localeCompare(b.topic))[0];
    if (!best) continue;
    const name = topicName(best.topic);
    out.push(rec("assess.enough-evidence", best.topic, `Check your ${name} with an assessment`,
      `${plural(best.signals.attempts, "graded attempt")} and ${plural(best.signals.solved, "solve")} in ${name}, and no assessment taken yet.`,
      domain === "sql" ? ROUTES.assess.sql : ROUTES.assess.python));
  }
  return out;
}

// ── Entry point ──────────────────────────────────────────────────────────
const RECOMMEND_LIMIT = 5;

/** Recommendations, highest priority first. An empty list is a valid, honest answer. */
export function recommend(i: RecommendInputs): Recommendation[] {
  const now = i.now ?? new Date();
  const ctx: Ctx = { now, progress: i.progress, byTopic: new Map(i.models.map((m) => [m.topic, m])), slugOf: new Map(), titleOf: new Map() };
  if (i.index || i.exercises) {
    ctx.items = catalogue(i.index ?? [], i.exercises ?? []);
    for (const q of i.index ?? []) { ctx.slugOf.set(`sql:${q.number}`, q.slug); ctx.titleOf.set(`sql:${q.number}`, `Q${q.number} ${q.title}`); }
    for (const e of i.exercises ?? []) { ctx.slugOf.set(`py:${e.slug}`, e.slug); ctx.titleOf.set(`py:${e.slug}`, `${e.code} ${e.title}`.trim()); }
  }
  const order = new Map(TOPICS.map((t, n) => [t.id, n]));
  const all: R[] = [
    ...ruleDue(ctx, i.due),
    ...i.models.flatMap((m) => [...ruleWeak(ctx, m), ...ruleStale(ctx, m), ...rulePrerequisite(ctx, m), ...ruleAdvance(ctx, m)]),
    ...ruleRetry(ctx),
    ...ruleAssess(i.models),
  ];
  all.sort((a, b) => b.priority - a.priority || RULE_BY_ID.get(a.rule)!.order - RULE_BY_ID.get(b.rule)!.order || (order.get(a.topic) ?? 0) - (order.get(b.topic) ?? 0) || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const out: Recommendation[] = [];
  for (const { key, ...r } of all) {
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out.slice(0, i.limit ?? RECOMMEND_LIMIT);
}
