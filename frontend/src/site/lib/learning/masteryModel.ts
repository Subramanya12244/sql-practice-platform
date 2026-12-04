/**
 * Topic mastery (Phase 5, owner: agent D). THE definition of "how well do I know this topic", for SQL, Python, Pandas and
 * NumPy alike. Pure and deterministic: it reads `TopicSignals` (agent A, evidence from real attempts) and nothing else.
 * Methodology and the criteria table: docs/DATAFORGE_MASTERY_MODEL.md. Every threshold is a constant in `MASTERY_RULES`;
 * the criterion text the learner reads is generated from those constants, so the doc, the UI and the tests cannot drift.
 *
 * Six states, from the evidence only:
 *   not-started  no attempts of any kind (a lesson view, a read or a bookmark is not an attempt and never counts)
 *   learning     at least one graded attempt, fewer than `practising.solved` solves
 *   practising   a few solves, any help allowed
 *   improving    solves with some independence and recent results that hold up
 *   proficient   solid independent solving that includes Medium or harder items, low hint dependence, fresh
 *   mastered     independent solves at the top difficulty the topic has, plus remembered reviews after a delay
 *
 * A state is the HIGHEST one whose criteria (and those of every state below it) are all met. So a stale or declining topic
 * steps down, never up, and each state lists exactly what is still missing for the next one (`toNext`).
 *
 * Minimum evidence: a criterion that needs a measurement the signals do not have yet (recent success below 3 graded attempts,
 * a review rate below 3 reviews) is "not met" and says "not enough evidence". It is never guessed.
 */
import type { Difficulty, MasteryCriterion, MasteryState, Topic, TopicId, TopicMastery, TopicSignals } from "./contract";
import { SIGNAL_RULES, topicSignals, type SignalInputs } from "./signals";
import { TOPICS } from "./topics";

export const MASTERY_STATES: readonly MasteryState[] = ["not-started", "learning", "practising", "improving", "proficient", "mastered"];

export const MASTERY_STATE_LABEL: Record<MasteryState, string> = {
  "not-started": "Not started",
  learning: "Learning",
  practising: "Practising",
  improving: "Improving",
  proficient: "Proficient",
  mastered: "Mastered",
};

/** Higher is further along. Use for sorting and for "state at least X". */
export const stateRank = (s: MasteryState): number => MASTERY_STATES.indexOf(s);

/**
 * Every number the model uses. Counts are capped by what the topic has (a topic with 4 items cannot demand 5 solves).
 * Shares are fractions of 1. Changing a value here changes the model, the criterion text and the doc table (the doc test
 * reads this object).
 */
export const MASTERY_RULES = {
  practising: { solved: 2 },
  improving: {
    solved: 3,
    /** Solves with no hint stage >= 2 and <= 2 attempts (the signals' `independentSolves`). */
    independent: 1,
    /** Share of the last graded attempts (at most 10) that passed. Needs at least 3 graded attempts. */
    recentSuccess: 0.5,
    /** Recent success minus earlier success; below this the topic is declining and does not count as improving. */
    maxDecline: -0.15,
  },
  proficient: {
    solved: 5,
    independent: 3,
    /** At least this many Medium or Hard solves when the topic has such items. */
    mediumPlusSolved: 1,
    recentSuccess: 0.6,
    /** Share of solves that needed hints (stage 2+) or the revealed solution. */
    maxAssistedShare: 0.5,
    /** Assessment attempts needed before assessment accuracy is used at all. */
    assessedMin: 3,
    assessedAccuracy: 0.5,
    /** Days without any activity after which proficient and mastered no longer hold. */
    staleDays: 60,
  },
  mastered: {
    /** Share of the topic's items solved, and the minimum count (both capped by the topic size). */
    solvedShare: 0.6,
    solved: 5,
    /** Independent solves at the top difficulty the topic has (capped by the number of items at that difficulty). */
    topIndependent: 2,
    recentSuccess: 0.7,
    /** Scheduled reviews (these happen after a delay by construction of the revision ladder) answered correctly. */
    reviewsRemembered: 3,
    reviewSuccess: 0.75,
    maxAssistedShare: 0.25,
    assessedAccuracy: 0.7,
  },
  /** The trend needs this many graded attempts in the signals (null below). The signals own the number; printed here for the doc table. */
  trendMinAttempts: SIGNAL_RULES.trendMin,
  /** Recent success needs this many graded attempts (null below). The signals own the number. */
  recentMinAttempts: SIGNAL_RULES.recentMin,
} as const;

/** The Easy to Hard order used to find "the top difficulty the topic has". */
const DIFFS: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
const DAY_MS = 86_400_000;

export interface MasteryCriterionId extends MasteryCriterion {
  /** Stable rule id, e.g. "m.proficient.independent". Pinned by tests, used in the doc table. */
  id: string;
}

interface Ctx {
  s: TopicSignals;
  /** Count capped by the topic size (at least 1). */
  cap: (n: number) => number;
  assistedShare: number | null;
  topDifficulty: Difficulty | null;
  /** Independent solves at the top difficulty the topic has (`independentByDifficulty` of the signals). */
  topIndependent: number;
  daysSince: number | null;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function makeCtx(s: TopicSignals, now: Date): Ctx {
  const top = [...DIFFS].reverse().find((d) => (s.itemsByDifficulty[d] ?? 0) > 0) ?? null;
  const last = s.lastAt ? Date.parse(s.lastAt) : NaN;
  return {
    s,
    cap: (n) => Math.max(1, Math.min(n, s.items)),
    assistedShare: s.solved > 0 ? s.assistedSolves / s.solved : null,
    topDifficulty: top,
    topIndependent: top ? s.independentByDifficulty[top] ?? 0 : 0,
    daysSince: Number.isFinite(last) ? Math.max(0, Math.floor((now.getTime() - last) / DAY_MS)) : null,
  };
}

type Def = { id: string; state: MasteryState; applies?: (c: Ctx) => boolean; check: (c: Ctx) => { rule: string; met: boolean; evidence: string } };

const NOT_ENOUGH = (need: string) => `Not enough evidence yet (${need}).`;

const R = MASTERY_RULES;

/** Every criterion, in the order the learner meets them. State k holds the criteria with `state === k`. */
const DEFS: Def[] = [
  {
    id: "m.learning.attempt", state: "learning",
    check: ({ s }) => {
      const n = s.attempts + s.assessed.attempts + s.revision.reviews;
      const met = n > 0 || s.attempted > 0 || s.solved > 0;
      return { rule: "At least one graded attempt in this topic", met, evidence: met ? `${plural(Math.max(n, s.attempted, s.solved), "attempt")} recorded` : "No attempts recorded" };
    },
  },
  {
    id: "m.practising.solved", state: "practising",
    check: (c) => {
      const need = c.cap(R.practising.solved);
      return { rule: `Solve ${plural(need, "item")} (hints allowed)`, met: c.s.solved >= need, evidence: `${c.s.solved} of ${c.s.items} items solved` };
    },
  },
  {
    id: "m.improving.solved", state: "improving",
    check: (c) => {
      const need = c.cap(R.improving.solved);
      return { rule: `Solve ${plural(need, "item")}`, met: c.s.solved >= need, evidence: `${c.s.solved} of ${c.s.items} items solved` };
    },
  },
  {
    id: "m.improving.independent", state: "improving",
    check: ({ s }) => ({
      rule: `Solve at least ${plural(R.improving.independent, "item")} with no hint and at most ${plural(SIGNAL_RULES.independentMaxAttempts, "attempt")}`,
      met: s.independentSolves >= R.improving.independent,
      evidence: `${s.independentSolves} independent of ${s.solved} solves`,
    }),
  },
  {
    id: "m.improving.recent", state: "improving",
    check: ({ s }) => ({
      rule: `At least ${pct(R.improving.recentSuccess)} of recent graded attempts pass`,
      met: s.recentSuccess !== null && s.recentSuccess >= R.improving.recentSuccess,
      evidence: s.recentSuccess === null ? NOT_ENOUGH(`needs ${R.recentMinAttempts} graded attempts`) : `${pct(s.recentSuccess)} of recent attempts passed`,
    }),
  },
  {
    id: "m.improving.trend", state: "improving",
    check: ({ s }) => {
      const t = s.trend;
      return {
        rule: `Results are not declining (recent success no more than ${Math.round(Math.abs(R.improving.maxDecline) * 100)} points below earlier)`,
        met: t === null || t >= R.improving.maxDecline,
        evidence: t === null ? `Trend needs ${R.trendMinAttempts} graded attempts; not blocking` : `Recent vs earlier: ${t >= 0 ? "+" : ""}${Math.round(t * 100)} points`,
      };
    },
  },
  {
    id: "m.proficient.solved", state: "proficient",
    check: (c) => {
      const need = c.cap(R.proficient.solved);
      return { rule: `Solve ${plural(need, "item")}`, met: c.s.solved >= need, evidence: `${c.s.solved} of ${c.s.items} items solved` };
    },
  },
  {
    id: "m.proficient.independent", state: "proficient",
    check: (c) => {
      const need = c.cap(R.proficient.independent);
      return { rule: `Solve ${plural(need, "item")} independently (no hint, at most ${plural(SIGNAL_RULES.independentMaxAttempts, "attempt")})`, met: c.s.independentSolves >= need, evidence: `${c.s.independentSolves} independent of ${c.s.solved} solves` };
    },
  },
  {
    id: "m.proficient.medium", state: "proficient",
    applies: ({ s }) => s.itemsByDifficulty.Medium + s.itemsByDifficulty.Hard > 0,
    check: ({ s }) => {
      const n = s.solvedByDifficulty.Medium + s.solvedByDifficulty.Hard;
      return { rule: `Solve at least ${plural(R.proficient.mediumPlusSolved, "Medium or Hard item")}`, met: n >= R.proficient.mediumPlusSolved, evidence: `${s.solvedByDifficulty.Medium} Medium and ${s.solvedByDifficulty.Hard} Hard solved` };
    },
  },
  {
    id: "m.proficient.recent", state: "proficient",
    check: ({ s }) => ({
      rule: `At least ${pct(R.proficient.recentSuccess)} of recent graded attempts pass`,
      met: s.recentSuccess !== null && s.recentSuccess >= R.proficient.recentSuccess,
      evidence: s.recentSuccess === null ? NOT_ENOUGH(`needs ${R.recentMinAttempts} graded attempts`) : `${pct(s.recentSuccess)} of recent attempts passed`,
    }),
  },
  {
    id: "m.proficient.hints", state: "proficient",
    check: (c) => ({
      rule: `No more than ${pct(R.proficient.maxAssistedShare)} of solves needed hints or the solution`,
      met: c.assistedShare !== null && c.assistedShare <= R.proficient.maxAssistedShare,
      evidence: c.assistedShare === null ? NOT_ENOUGH("no solves yet") : `${c.s.assistedSolves} of ${c.s.solved} solves were assisted`,
    }),
  },
  {
    id: "m.proficient.assessment", state: "proficient",
    applies: ({ s }) => s.assessed.attempts >= R.proficient.assessedMin,
    check: ({ s }) => ({
      rule: `Assessment accuracy at least ${pct(R.proficient.assessedAccuracy)}`,
      met: s.assessed.correct / s.assessed.attempts >= R.proficient.assessedAccuracy,
      evidence: `${s.assessed.correct} of ${s.assessed.attempts} assessment items correct`,
    }),
  },
  {
    id: "m.proficient.fresh", state: "proficient",
    check: (c) => ({
      rule: `Practised within the last ${plural(R.proficient.staleDays, "day")}`,
      met: c.daysSince !== null && c.daysSince <= R.proficient.staleDays,
      evidence: c.daysSince === null ? "No activity date recorded" : `Last activity ${c.daysSince === 0 ? "today" : `${plural(c.daysSince, "day")} ago`}`,
    }),
  },
  {
    id: "m.mastered.coverage", state: "mastered",
    check: (c) => {
      const need = Math.min(c.s.items, Math.max(R.mastered.solved, Math.ceil(R.mastered.solvedShare * c.s.items)));
      return { rule: `Solve at least ${pct(R.mastered.solvedShare)} of the topic's items (and at least ${R.mastered.solved})`, met: c.s.items > 0 && c.s.solved >= need, evidence: `${c.s.solved} of ${c.s.items} solved, ${need} needed` };
    },
  },
  {
    id: "m.mastered.top", state: "mastered",
    check: (c) => {
      const d = c.topDifficulty;
      const need = d ? Math.min(R.mastered.topIndependent, c.s.itemsByDifficulty[d]) : R.mastered.topIndependent;
      return {
        rule: `Solve ${plural(need, `${d ?? "top-difficulty"} item`)} independently (the top difficulty the topic has)`,
        met: d !== null && c.topIndependent >= need,
        evidence: d === null ? "The topic has no items yet" : `${c.topIndependent} independent ${d} ${c.topIndependent === 1 ? "solve" : "solves"} (${c.s.solvedByDifficulty[d]} ${d} solved of ${c.s.itemsByDifficulty[d]})`,
      };
    },
  },
  {
    id: "m.mastered.recent", state: "mastered",
    check: ({ s }) => ({
      rule: `At least ${pct(R.mastered.recentSuccess)} of recent graded attempts pass`,
      met: s.recentSuccess !== null && s.recentSuccess >= R.mastered.recentSuccess,
      evidence: s.recentSuccess === null ? NOT_ENOUGH(`needs ${R.recentMinAttempts} graded attempts`) : `${pct(s.recentSuccess)} of recent attempts passed`,
    }),
  },
  {
    id: "m.mastered.reviews", state: "mastered",
    check: ({ s }) => ({
      rule: `Remember ${plural(R.mastered.reviewsRemembered, "scheduled review")} after a delay`,
      met: s.revision.remembered >= R.mastered.reviewsRemembered,
      evidence: `${s.revision.remembered} of ${s.revision.reviews} reviews remembered`,
    }),
  },
  {
    id: "m.mastered.reviewRate", state: "mastered",
    check: ({ s }) => {
      const enough = s.revision.reviews >= R.mastered.reviewsRemembered;
      return {
        rule: `At least ${pct(R.mastered.reviewSuccess)} of reviews remembered`,
        met: enough && s.revision.remembered / s.revision.reviews >= R.mastered.reviewSuccess,
        evidence: enough ? `${pct(s.revision.remembered / s.revision.reviews)} of ${s.revision.reviews} reviews remembered` : NOT_ENOUGH(`needs ${R.mastered.reviewsRemembered} reviews`),
      };
    },
  },
  {
    id: "m.mastered.hints", state: "mastered",
    check: (c) => ({
      rule: `No more than ${pct(R.mastered.maxAssistedShare)} of solves needed hints or the solution`,
      met: c.assistedShare !== null && c.assistedShare <= R.mastered.maxAssistedShare,
      evidence: c.assistedShare === null ? NOT_ENOUGH("no solves yet") : `${c.s.assistedSolves} of ${c.s.solved} solves were assisted`,
    }),
  },
  {
    id: "m.mastered.assessment", state: "mastered",
    applies: ({ s }) => s.assessed.attempts >= R.proficient.assessedMin,
    check: ({ s }) => ({
      rule: `Assessment accuracy at least ${pct(R.mastered.assessedAccuracy)}`,
      met: s.assessed.correct / s.assessed.attempts >= R.mastered.assessedAccuracy,
      evidence: `${s.assessed.correct} of ${s.assessed.attempts} assessment items correct`,
    }),
  },
];

const criteriaOf = (c: Ctx, state: MasteryState): MasteryCriterionId[] =>
  DEFS.filter((d) => d.state === state && (d.applies?.(c) ?? true)).map((d) => ({ id: d.id, ...d.check(c) }));

/** Every criterion that applies to these signals, with its rule id, in the order the learner meets them. For the tests and the doc. */
export function criteriaFor(s: TopicSignals, now: Date = new Date()): MasteryCriterionId[] {
  const c = makeCtx(s, now);
  return DEFS.filter((d) => d.applies?.(c) ?? true).map((d) => ({ id: d.id, ...d.check(c) }));
}

/** The rule table for the doc and its test: id, state and the rule text with the current constants, for a topic of any size. */
export function masteryRuleTable(): { id: string; state: MasteryState; rule: string }[] {
  // A neutral large topic with items at every difficulty, so no cap changes the printed numbers.
  const big: TopicSignals = {
    topic: "doc:table", items: 100, attempted: 0, solved: 0, solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, itemsByDifficulty: { Easy: 40, Medium: 40, Hard: 20 },
    attempts: 0, incorrect: 0, independentSolves: 0, independentByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null,
    revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null, assessed: { attempts: R.proficient.assessedMin, correct: 0 }, lastAt: null,
  };
  const c = makeCtx(big, new Date(0));
  return DEFS.filter((d) => d.applies?.(c) ?? true).map((d) => ({ id: d.id, state: d.state, rule: d.check(c).rule }));
}

/** The highest state whose criteria, and those of all states below it, are all met. */
function evaluate(s: TopicSignals, now: Date): { state: MasteryState; ctx: Ctx; byState: Map<MasteryState, MasteryCriterionId[]> } {
  const ctx = makeCtx(s, now);
  const byState = new Map<MasteryState, MasteryCriterionId[]>();
  const nothing = s.attempts === 0 && s.attempted === 0 && s.solved === 0 && s.assessed.attempts === 0 && s.revision.reviews === 0;
  let state: MasteryState = "not-started";
  if (!nothing) {
    for (const k of MASTERY_STATES.slice(1)) {
      const list = criteriaOf(ctx, k);
      byState.set(k, list);
      if (!list.every((x) => x.met)) break;
      state = k;
    }
  }
  return { state, ctx, byState };
}

/** State only (no reasons). Used for prerequisites and by tests. */
export const stateOf = (s: TopicSignals, now: Date = new Date()): MasteryState => evaluate(s, now).state;

export interface MasteryOptions {
  /** The clock for staleness. Defaults to the real time; pass it for deterministic output. */
  now?: Date;
  /** Human label for a topic id (used for prerequisite reasons); the id itself when absent. */
  label?: (id: TopicId) => string | undefined;
}

/**
 * Mastery of one topic from its signals. `all` is every topic's signals: it supplies the state of the prerequisites, which
 * only ever adds an explanatory reason ("prerequisite X is still Learning"); it never changes the state of this topic.
 */
export function masteryOf(s: TopicSignals, topic: Topic, all: TopicSignals[], opts: MasteryOptions = {}): TopicMastery {
  const now = opts.now ?? new Date();
  const { state, ctx, byState } = evaluate(s, now);
  const idx = stateRank(state);
  const next = idx < MASTERY_STATES.length - 1 ? MASTERY_STATES[idx + 1] : null;

  const met: MasteryCriterion[] =
    state === "not-started"
      ? [{ rule: "No attempts in this topic yet", met: true, evidence: "0 attempts recorded. Reading a lesson does not count." }]
      : (byState.get(state) ?? criteriaOf(ctx, state));
  const toNext: MasteryCriterion[] = next === null ? [] : (byState.get(next) ?? criteriaOf(ctx, next));

  const reasons: string[] = [];
  const label = (id: TopicId) => opts.label?.(id) ?? id;
  if (state === "not-started") {
    reasons.push(`No attempts yet in ${topic.label}. Reading a lesson does not change mastery; solve a task to start.`);
  } else {
    const d = s.solvedByDifficulty;
    reasons.push(`${MASTERY_STATE_LABEL[state]}: ${s.solved} of ${s.items} items solved (${d.Easy} Easy, ${d.Medium} Medium, ${d.Hard} Hard).`);
    if (s.solved > 0) reasons.push(`${s.independentSolves} of ${s.solved} solves were independent; ${s.assistedSolves} needed hints or the solution.`);
    if (s.attempts > 0) reasons.push(`${s.incorrect} of ${s.attempts} graded attempts were wrong${s.hintsUsed ? `; ${plural(s.hintsUsed, "hint")} used` : ""}.`);
    if (s.recentSuccess !== null) reasons.push(`${pct(s.recentSuccess)} of recent graded attempts passed.`);
    if (s.trend !== null) reasons.push(s.trend > 0 ? `Improving: recent results are ${Math.round(s.trend * 100)} points better than earlier ones.` : s.trend < 0 ? `Slipping: recent results are ${Math.round(-s.trend * 100)} points worse than earlier ones.` : "Recent results match earlier ones.");
    if (s.revision.reviews > 0 || s.revision.dueNow > 0) reasons.push(`${s.revision.remembered} of ${s.revision.reviews} reviews remembered; ${s.revision.mastered} mastered in review; ${s.revision.dueNow} due now.`);
    if (s.assessed.attempts > 0) reasons.push(`Assessments: ${s.assessed.correct} of ${s.assessed.attempts} items correct.`);
    for (const m of s.repeatedMistakes.slice(0, 2)) reasons.push(`Repeated mistake: ${m.kind} (${m.count} times).`);
    if (ctx.daysSince !== null && ctx.daysSince > R.proficient.staleDays) reasons.push(`Last activity was ${ctx.daysSince} days ago, so proficient and mastered no longer hold until you practise again.`);
  }
  for (const pre of topic.prerequisites) {
    const ps = all.find((x) => x.topic === pre);
    if (!ps) continue;
    const pst = stateOf(ps, now);
    if (stateRank(pst) < stateRank("practising")) reasons.push(`Prerequisite ${label(pre)} is ${MASTERY_STATE_LABEL[pst].toLowerCase()}.`);
  }
  const firstMissing = toNext.find((x) => !x.met);
  if (next && firstMissing) reasons.push(`To reach ${MASTERY_STATE_LABEL[next]}: ${firstMissing.rule.charAt(0).toLowerCase()}${firstMissing.rule.slice(1)} (${firstMissing.evidence.replace(/\.$/, "")}).`);

  return { topic: s.topic, state, met, toNext, signals: s, reasons };
}

/** Mastery for every topic, from the existing progress data. Lazily loaded (the engine chunk), never at first paint. */
export function masteryModel(i: SignalInputs): TopicMastery[] {
  const now = i.now ?? new Date();
  const all = topicSignals({ ...i, now });
  const byId = new Map(TOPICS.map((t) => [t.id, t]));
  const label = (id: TopicId) => byId.get(id)?.label;
  return all.flatMap((s) => {
    const topic = byId.get(s.topic);
    return topic ? [masteryOf(s, topic, all, { now, label })] : [];
  });
}
