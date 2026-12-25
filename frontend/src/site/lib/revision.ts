/**
 * The ONE revision scheduler (Phase 5). Rule-based, no model: every outcome moves a problem to a fixed gap from LADDER, and the
 * documented rules below decide which step. Each rule has an id (SCHEDULE_RULES), is shown to learners on /review and is pinned by
 * a test in siteRevision*.test.ts. `Progress.revision` is the only store; `lib/mistakes.ts` is the only incorrect-question list.
 *
 * Also here: `dueItems` (the one due selector), the review-scope guard for paths that submit through a component the review page
 * does not own, the revision streak and the per-week improvement series (both derived from history, never stored).
 */
import type { QuestionSummary } from "../types";
import type { PyExerciseMeta } from "./pyExercises";
import { STREAK_RULE, dayKey, shiftDay, streakOf } from "./learnerDay";
import type { Difficulty, Domain, DueItem, TopicId } from "./learning/contract";
import type { Mistake } from "./mistakes";
import type { Progress } from "./progress";
import { DAY_BY_ID, PHASE_BY_ID } from "./daily";
import { HELPED_MIN_LEVEL } from "./learning/hintStages";
import { topicOfDaily, topicOfPython, topicOfSql } from "./learning/topics";

/** Days until the next review, by stage. A clean review moves up one stage; trouble moves it back. */
export const LADDER = [1, 3, 7, 14, 30] as const;

export const RULES = {
  ladder: LADDER,
  /** Wrong submit or failed check: back to the first stage. */
  incorrectDays: 1,
  /** Correct, but the answer needed help: same gap again. Help means any of these: */
  slowMinutes: 15,
  /** Python: correct only after at least this many failed checks counts as slow. */
  slowFailedChecks: 3,
  /**
   * Hint level at which an answer counts as helped, the same constant the mastery signals use (hintStages.ts HELPED_MIN_LEVEL): ladder
   * level 2 is the first hint that helps; level 1 is a free concept nudge. Since Phase 5 `SolveSession.hints` is a ladder LEVEL for
   * Python too, so one threshold serves both languages (there is no separate Python value any more).
   */
  helpHintLevel: HELPED_MIN_LEVEL,
  /** "Mark understood" never moves a due date past this many days from today (R11). */
  understoodMaxDays: 14,
  /** This many attempts before the pass counts as helped. */
  manyAttempts: 3,
  /** Fast = done within this share of the goal time. A fast, clean answer after two clean ones skips a stage. */
  fastShare: 0.5,
  skipAfterClean: 2,
  /** Easy problems need only one clean answer before a fast pass skips a stage. */
  skipAfterCleanEasy: 1,
  /**
   * "Mastered" for a review item (see lib/mastery.ts): it has reached the top of the ladder (the 30 day gap) and the learner
   * has answered this many times in a row correctly. Three clean answers alone only reach the 7 day gap.
   */
  masteredAfter: 3,
  /** A problem with this many recorded mistakes is a repeated mistake: it gets no skip-ahead bonus. */
  repeatMistakes: 3,
  /** The last `shakyWindow` outcomes with `shakyFails` or more misses: a clean pass holds the stage instead of climbing. */
  shakyWindow: 3,
  shakyFails: 2,
  /** A clean recall this many days (and at least one gap) after it was due earns one extra step. Help after such a gap drops a step. */
  lateRecallDays: 3,
} as const;

/** One row per rule, in the order they are applied. The ids are what tests and docs refer to. */
export const SCHEDULE_RULES = [
  { id: "R1-miss", text: `A wrong submit, failed check or "I don't remember" goes back to the first gap (${RULES.incorrectDays} day).` },
  { id: "R2-first", text: "The first correct answer after only misses (or the first ever) is reviewed tomorrow, not in three days." },
  { id: "R3-help", text: `A correct answer that needed help (a hint from level ${RULES.helpHintLevel} up in SQL or Python, ${RULES.manyAttempts}+ attempts, or slow: SQL over ${RULES.slowMinutes} minutes, Python ${RULES.slowFailedChecks}+ failed checks) keeps the same gap.` },
  { id: "R4-dependent", text: "Help needed twice in a row on the same problem moves it back one step: the hints are doing the remembering." },
  { id: "R5-climb", text: "A clean correct answer moves up one step of the ladder." },
  { id: "R6-fast", text: `A fast clean answer (within ${RULES.fastShare * 100}% of the goal time) after ${RULES.skipAfterClean} clean answers in a row (1 on Easy problems) skips a step.` },
  { id: "R7-recall", text: `A clean answer ${RULES.lateRecallDays}+ days after it was due, and at least one whole gap late, earns one extra step: you remembered after a long wait.` },
  { id: "R8-lapse", text: "A correct answer that needed help after the same long wait moves back one step: it had faded." },
  { id: "R9-repeat", text: `A problem with ${RULES.repeatMistakes}+ recorded mistakes, and any Hard problem, never earns the skip bonuses (R6, R7).` },
  { id: "R10-shaky", text: `With ${RULES.shakyFails} or more misses in the last ${RULES.shakyWindow} outcomes, a clean answer holds the gap: it has to be steady first.` },
  { id: "R11-understood", text: `Marking a mistake understood lengthens the next gap by one step (up to ${RULES.understoodMaxDays} days from today, and never shortens it). It never marks the problem mastered, and un-marking restores the earlier schedule exactly: only a later correct review can.` },
  { id: "R12-day", text: "At most one step up per problem per day: repeated passes on the same day do not climb the ladder (Python checks, repeated re-solves)." },
] as const;
export type RuleId = (typeof SCHEDULE_RULES)[number]["id"];

export interface RevOutcome {
  at: string; ok: boolean;
  /** A scheduled re-solve made through a review path (a review session or the review queue), not an ordinary submit. */
  rev?: boolean;
  /** Done after the due day. */
  late?: boolean;
  /** The learner said it, no grader checked it (Daily exercises and lessons reviewed by self-report). */
  self?: boolean;
}
/**
 * `stage` is an index into LADDER (the gap just scheduled); older items without it are read from `interval`.
 * `helps` (optional, newer items) counts outcomes in a row that needed help; `understoodAt` is set by "I understand this now"
 * (R11) and cleared by the next outcome, `understoodFrom` is the schedule it replaced. All three are absent on saved items from before Phase 5, which load and schedule unchanged.
 */
export interface RevItem {
  due: string; interval: number; streak: number; last: string; history: RevOutcome[]; stage?: number; helps?: number; understoodAt?: string;
  /** The schedule before the "understood" mark (set with `understoodAt`, cleared with it): un-marking restores exactly this. */
  understoodFrom?: { stage: number; interval: number; due: string };
}
export type RevKey = `sql:${number}` | `py:${string}`;

/** The one calendar-day addition (day keys, no time zone involved). */
export const addDays = shiftDay;
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

/** Stage of an item scheduled before the ladder existed: the nearest step at or below its interval. */
export const stageFromInterval = (interval: number) => Math.max(0, LADDER.reduce((best, d, i) => (d <= interval ? i : best), 0));
export const stageOf = (r?: RevItem) => (r ? r.stage ?? stageFromInterval(r.interval) : -1);

export type HelpKind = "sql" | "python";

export interface Outcome {
  correct: boolean;
  /** Took longer than the slow limit. */
  slow?: boolean;
  /** Highest hint ladder level opened before this answer (SQL and Python). */
  hints?: number;
  /** Graded attempts up to and including this one. */
  attempts?: number;
  /** Graded attempts that failed before this one. */
  failedAttempts?: number;
  /** Finished within RULES.fastShare of the goal time. */
  fast?: boolean;
  /** "Easy" | "Medium" | "Hard" (R6, R9). Unknown is treated as Medium. */
  difficulty?: string;
  /** Mistakes recorded in the notebook for this problem (R9). */
  mistakes?: number;
  /** SQL or Python (kept for callers; the help threshold is the same for both). Default sql. */
  kind?: HelpKind;
  /** This outcome came through a review path: it is a scheduled review and counts in the review statistics. */
  review?: boolean;
  /** Self-reported, not graded. */
  self?: boolean;
}

/**
 * The ONE "needed help" definition: slow, a hint at or above the help level (ladder level 2, for SQL and Python alike), many
 * attempts, or many failed attempts. `learningInsights` uses it too, so a hint-habit insight, the schedule and the mastery signals
 * agree. `kind` stays in the signature for the callers that pass it; it no longer changes the threshold.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function neededHelp(o: Pick<Outcome, "slow" | "hints" | "attempts" | "failedAttempts">, _kind: HelpKind = "sql"): boolean {
  return Boolean(o.slow || (o.hints ?? 0) >= RULES.helpHintLevel || (o.attempts ?? 0) >= RULES.manyAttempts || (o.failedAttempts ?? 0) >= RULES.slowFailedChecks);
}

/** True when the last recorded outcome was a pass on `now`'s day: another pass today must not climb again (R12). */
export function advancedToday(prev: RevItem | undefined, now = new Date()): boolean {
  const last = prev?.history[prev.history.length - 1];
  return Boolean(last?.ok && dayKey(last.at) === dayKey(now));
}

export interface Scheduled { item: RevItem; rules: RuleId[] }

/** The next schedule after an outcome, with the ids of the rules that decided it. */
export function scheduleRevision(prev: RevItem | undefined, outcome: Outcome, now = new Date()): Scheduled {
  const day = dayKey(now); // the learner's local day
  const before = stageOf(prev);
  const top = LADDER.length - 1;
  const kind = outcome.kind ?? "sql";
  const rules: RuleId[] = [];
  const streak = outcome.correct ? (prev?.streak ?? 0) + 1 : 0;
  const assisted = neededHelp(outcome, kind);
  const hadCorrect = Boolean(prev && (prev.streak > 0 || prev.history.some((h) => h.ok)));
  const overdue = prev ? Math.max(0, diffDays(day, prev.due)) : 0;
  const hard = outcome.difficulty === "Hard";
  const repeated = (outcome.mistakes ?? 0) >= RULES.repeatMistakes;
  let stage: number;
  if (!outcome.correct) { stage = 0; rules.push("R1-miss"); }
  else if (!prev || !hadCorrect) { stage = 0; rules.push("R2-first"); } // first correct answer: look again tomorrow
  else {
    const recent = prev.history.slice(-RULES.shakyWindow);
    const shaky = recent.filter((h) => !h.ok).length >= RULES.shakyFails;
    const longWait = overdue >= Math.max(RULES.lateRecallDays, prev.interval);
    if (assisted) {
      stage = before; rules.push("R3-help");
      if ((prev.helps ?? 0) >= 1) { stage = Math.max(0, before - 1); rules.push("R4-dependent"); }
      else if (longWait) { stage = Math.max(0, before - 1); rules.push("R8-lapse"); }
    } else if (shaky) { stage = before; rules.push("R10-shaky"); }
    else {
      let step = 1; rules.push("R5-climb");
      if (hard || repeated) rules.push("R9-repeat");
      else {
        const need = outcome.difficulty === "Easy" ? RULES.skipAfterCleanEasy : RULES.skipAfterClean;
        if (outcome.fast && prev.streak >= need) { step = 2; rules.push("R6-fast"); }
        else if (longWait) { step = 2; rules.push("R7-recall"); }
      }
      stage = Math.min(top, before + step);
    }
  }
  const interval = LADDER[stage];
  const entry: RevOutcome = {
    at: now.toISOString(), ok: outcome.correct,
    ...(outcome.review ? { rev: true, ...(prev ? { late: day > prev.due } : {}) } : {}),
    ...(outcome.self ? { self: true } : {}),
  };
  const item: RevItem = {
    due: addDays(day, interval), interval, streak, stage, last: now.toISOString(),
    history: [...(prev?.history ?? []), entry].slice(-20),
    ...(assisted ? { helps: (prev?.helps ?? 0) + 1 } : {}),
  };
  return { item, rules };
}

/** The next schedule after an outcome (see SCHEDULE_RULES; every rule is also shown to the learner). */
export const nextRevision = (prev: RevItem | undefined, outcome: Outcome, now = new Date()): RevItem => scheduleRevision(prev, outcome, now).item;

/**
 * R11: "I understand this now" lengthens the next gap by one step, never past `RULES.understoodMaxDays` days from today and never
 * shortens it. It does not touch `streak`, so it cannot make the problem mastered; the first later outcome replaces it.
 * `on = false` restores exactly the schedule the mark replaced (stored in `understoodFrom`), so the toggle is reversible at every
 * stage and never un-masters an item. A mark saved before `understoodFrom` existed steps back only below stage 3, where the mark
 * certainly advanced it; from stage 3 up it keeps the schedule (the mark may not have changed anything there).
 * An item with no schedule yet (a Daily mistake) gets one: first review tomorrow, then lengthened.
 */
export function understoodRevision(prev: RevItem | undefined, on: boolean, now = new Date()): RevItem {
  const day = dayKey(now);
  const iso = now.toISOString();
  const seed = (): RevItem => ({ due: addDays(day, 1), interval: 1, stage: 0, streak: 0, last: iso, history: [] });
  if (!on) {
    if (!prev?.understoodAt) return prev ?? seed();
    const { understoodAt: _gone, understoodFrom: from, ...rest } = prev;
    void _gone;
    if (from) return { ...rest, stage: from.stage, interval: from.interval, due: from.due };
    const before = stageOf(prev);
    if (before >= LADDER.length - 2) return rest; // cannot tell whether the mark advanced it: keep the schedule
    const stage = Math.max(0, before - 1);
    return { ...rest, stage, interval: LADDER[stage], due: prev.due < addDays(day, LADDER[stage]) ? prev.due : addDays(day, LADDER[stage]) };
  }
  const base: RevItem = prev ?? seed();
  if (base.understoodAt && base.understoodAt >= base.last) return base; // already applied since the last outcome
  const before = stageOf(base);
  const stage = before >= LADDER.length - 2 ? before : before + 1;
  const due = addDays(day, Math.min(LADDER[stage], RULES.understoodMaxDays));
  return { ...base, stage, interval: LADDER[stage], due: base.due > due ? base.due : due, understoodAt: iso, understoodFrom: { stage: before, interval: base.interval, due: base.due } };
}

/** Mastered: scheduled at the longest gap on the ladder and correct `masteredAfter` times in a row. */
export const isMastered = (r: RevItem) => stageOf(r) >= LADDER.length - 1 && r.streak >= RULES.masteredAfter;

export const stage = (r: RevItem) => (isMastered(r) ? "Mastered" : r.streak === 0 ? "Relearning" : "Learning");

/** Improvement: the share of correct outcomes after the first miss, or null if never missed. */
export function improvement(r: RevItem): { firstMiss: string; after: number; correctAfter: number } | null {
  const i = r.history.findIndex((h) => !h.ok);
  if (i < 0) return null;
  const after = r.history.slice(i + 1);
  return { firstMiss: r.history[i].at, after: after.length, correctAfter: after.filter((h) => h.ok).length };
}

// ── Review scope: a path that submits through a component this module does not own ──────────────────────────────────────
const scopes = new Map<string, { scheduled: boolean }>();
/** The review page opens a scope for the item on screen. Checks made inside it are reviews, and change the schedule once. */
export function beginReviewScope(ref: string) { scopes.set(ref, { scheduled: false }); }
export function endReviewScope(ref: string) { scopes.delete(ref); }
export const inReviewScope = (ref: string) => scopes.has(ref);
/** True the first time per scope: the schedule changes once per item per session. Outside a scope it is always false. */
export function claimReviewSchedule(ref: string): boolean {
  const s = scopes.get(ref);
  if (!s || s.scheduled) return false;
  s.scheduled = true;
  return true;
}

export interface QueueItem {
  key: RevKey; kind: "sql" | "python"; title: string; path: string; difficulty: string; concepts: string[]; due: string; item?: RevItem; manual?: boolean;
  ref: QuestionSummary | PyExerciseMeta;
}

/**
 * Every scheduled problem. SQL questions solved before this schedule existed keep their old
 * review date (or 3 days after solving) until their next outcome.
 */
export function revisionQueue(index: QuestionSummary[], exercises: PyExerciseMeta[], p: QueueInputs, today: string): QueueItem[] {
  return queueOf(index, exercises, p, today);
}
interface QueueInputs { questions: Record<string, { solvedAt?: string; reviewDue?: string }>; revision?: Record<string, RevItem>; revisionMarks?: string[] }
function queueOf(index: QuestionSummary[], exercises: PyExerciseMeta[], p: QueueInputs, today: string): QueueItem[] {
  const rev = p.revision ?? {};
  const marks = new Set((p.revisionMarks ?? []).map((m) => m.toLowerCase()));
  const marked = (concepts: string[], topic: string) => [topic, ...concepts].some((c) => marks.has(c.toLowerCase()));
  const out: QueueItem[] = [];
  for (const q of index) {
    const r = rev[`sql:${q.number}`];
    const s = p.questions[q.number];
    const manual = marked(q.concepts, q.topicLabel);
    if (!r && !s?.solvedAt && !manual) continue;
    const due = r?.due ?? (s?.solvedAt ? s.reviewDue ?? addDays(dayKey(s.solvedAt), 3) : today);
    out.push({ key: `sql:${q.number}`, kind: "sql", title: `Q${q.number} ${q.title}`, path: `/questions/${q.slug}`, difficulty: q.difficulty, concepts: q.concepts, due: manual && due > today ? today : due, item: r, manual, ref: q });
  }
  for (const e of exercises) {
    const r = rev[`py:${e.slug}`];
    const manual = marked(e.concepts, e.category);
    if (!r && !manual) continue;
    const due = r?.due ?? today;
    out.push({ key: `py:${e.slug}`, kind: "python", title: `${e.code} ${e.title}`, path: `/practice/python/${e.slug}`, difficulty: e.difficulty, concepts: e.concepts, due: manual && due > today ? today : due, item: r, manual, ref: e });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}

export function splitQueue(items: QueueItem[], today: string) {
  return { overdue: items.filter((i) => i.due < today), today: items.filter((i) => i.due === today), upcoming: items.filter((i) => i.due > today) };
}

/** Account merge: keep the entry with the latest outcome for each key (a tie goes to the later "understood" mark). */
export function mergeRevision(a: Record<string, RevItem> = {}, b: Record<string, RevItem> = {}): Record<string, RevItem> {
  const out = { ...b };
  for (const [k, v] of Object.entries(a)) {
    const o = out[k];
    if (!o || v.last > o.last || (v.last === o.last && (v.understoodAt ?? "") > (o.understoodAt ?? ""))) out[k] = v;
  }
  return out;
}

export interface RevisionStats {
  week: { reviews: number; correct: number; onTime: number };
  all: { reviews: number; correct: number; onTime: number };
  /**
   * Self-reported reviews (Daily exercises and lessons: the learner said it, nothing graded it). They are NOT in `week` / `all`, so
   * "Remembered %" is graded reviews only; the page shows this count beside it. (Decision H-02, PHASE5_FC_NOTES.md.)
   */
  self: { week: { reviews: number; correct: number }; all: { reviews: number; correct: number } };
  /** Items per stage (index = LADDER index), plus how many are mastered. */
  byStage: number[];
  mastered: number;
}

/** Completion statistics from the review history. Only graded scheduled re-solves count as reviews; self-reported ones are counted apart. */
export function revisionStats(revision: Record<string, RevItem> | undefined, today: string): RevisionStats {
  const from = addDays(today, -6);
  const out: RevisionStats = { week: { reviews: 0, correct: 0, onTime: 0 }, all: { reviews: 0, correct: 0, onTime: 0 }, byStage: LADDER.map(() => 0), mastered: 0, self: { week: { reviews: 0, correct: 0 }, all: { reviews: 0, correct: 0 } } };
  for (const r of Object.values(revision ?? {})) {
    out.byStage[Math.min(LADDER.length - 1, stageOf(r))]++;
    if (isMastered(r)) out.mastered++;
    for (const h of r.history) {
      if (!h.rev) continue;
      const hDay = dayKey(h.at);
      const inWeek = hDay >= from && hDay <= today;
      if (h.self) {
        for (const b of inWeek ? [out.self.week, out.self.all] : [out.self.all]) { b.reviews++; if (h.ok) b.correct++; }
        continue;
      }
      const bucket = inWeek ? [out.week, out.all] : [out.all];
      for (const b of bucket) { b.reviews++; if (h.ok) b.correct++; if (!h.late) b.onTime++; }
    }
  }
  return out;
}

// ── The one due selector ─────────────────────────────────────────────────────────────────────────────────────────────────
const DOMAINS: readonly string[] = ["sql", "python", "pandas", "numpy"];
const normDifficulty = (d: string | undefined): Difficulty => (d === "Easy" || d === "Hard" ? d : d === "Expert" ? "Hard" : "Medium");
const DIFF_RANK: Record<Difficulty, number> = { Hard: 0, Medium: 1, Easy: 2 };

export const sqlTopicId = (q: { topic: string; concepts?: string[] }): TopicId => topicOfSql(q);
export const pyTopicId = (e: { category?: string; concepts?: string[] }): TopicId => topicOfPython({ category: e.category, tags: e.concepts });
const dailyTopicId = (phase: string, hint: string): TopicId => topicOfDaily({ phase, topicHint: hint }) ?? `daily:${phase}`;
const domainOf = (topic: TopicId, fallback: Domain): Domain => (DOMAINS.includes(topic.split(":")[0]) ? (topic.split(":")[0] as Domain) : fallback);

/** A Daily day has no single language: python when its phase or topics say so, else sql. Ordering/reporting only. */
const dayDomain = (phaseTitle: string, topics: string[]): Domain => (/python|pandas|numpy/i.test(`${phaseTitle} ${topics.join(" ")}`) ? "python" : "sql");

export interface DueInputs {
  progress: Pick<Progress, "questions" | "revision" | "revisionMarks" | "mistakes" | "daily">;
  index: QuestionSummary[];
  exercises: PyExerciseMeta[];
  now?: Date;
}

const mistakeCount = (p: DueInputs["progress"], ref: string, legacy = 0) => p.mistakes?.[ref]?.count ?? legacy;

function reasonOf(r: RevItem | undefined, manual: boolean, mistakes: number, legacy: boolean): string {
  const last = r?.history[r.history.length - 1];
  if (last && !last.ok) return "missed last time";
  if (mistakes >= RULES.repeatMistakes) return "repeated mistake";
  if (manual && !r) return "marked for revision";
  // Audit C-10: a Daily exercise missed in the lesson has a mistake and no schedule yet; nothing was marked.
  if (!r && !legacy && mistakes > 0) return "missed in the lesson";
  if (r) return `stage ${stageOf(r) + 1} review`;
  return legacy ? "solved earlier, first review pending" : "marked for revision";
}

/**
 * Every problem with a schedule or a recorded mistake, due or not (`due` may be in the future, then `overdueDays` is 0):
 * SQL and Python (an item's own schedule, the old 3-day rule for solves from before the ladder, or a marked concept), Daily
 * exercises that have a notebook entry (`daily:<dayId>#<exId>`) and completed Daily days (`day:<id>`).
 */
export function scheduledItems(i: DueInputs, today: string): DueItem[] {
  const p = i.progress;
  const rev = p.revision ?? {};
  const out: DueItem[] = [];
  const push = (d: Omit<DueItem, "overdueDays" | "domain"> & { domain: Domain }) => out.push({ ...d, overdueDays: Math.max(0, diffDays(today, d.due)) });
  for (const q of queueOf(i.index, i.exercises, p, today)) {
    const isSql = q.kind === "sql";
    const topic = isSql ? sqlTopicId(q.ref as QuestionSummary) : pyTopicId(q.ref as PyExerciseMeta);
    const legacy = isSql ? Object.values((p.questions[(q.ref as QuestionSummary).number]?.errorKinds as Record<string, number> | undefined) ?? {}).reduce((a, b) => a + b, 0) : 0;
    const mistakes = mistakeCount(p, q.key, legacy);
    push({ ref: q.key, topic, domain: domainOf(topic, isSql ? "sql" : "python"), difficulty: normDifficulty(q.difficulty), due: q.due, reason: reasonOf(q.item, Boolean(q.manual), mistakes, !q.item && !q.manual), mistakes });
  }
  for (const m of Object.values(p.mistakes ?? {}) as Mistake[]) {
    if (!m.ref.startsWith("daily:") || m.count + m.runErrors === 0) continue;
    const [dayId] = m.ref.slice(6).split("#");
    const day = DAY_BY_ID.get(dayId);
    if (!day) continue;
    const r = rev[m.ref];
    const understood = Boolean(m.understood && m.understood >= m.lastAt);
    if (!r && understood) continue;
    // No schedule yet: a missed Daily exercise is looked at again the day after the last miss (first review tomorrow, R2).
    const due = r?.due ?? addDays(dayKey(m.solved && m.solved > m.lastAt ? m.solved : m.lastAt), 1);
    const topic = dailyTopicId(day.phase, day.topics.join(" "));
    push({ ref: m.ref, topic, domain: m.kind === "python" ? "python" : "sql", difficulty: "Medium", due, reason: reasonOf(r, false, m.count, false), mistakes: m.count });
  }
  for (const [key, r] of Object.entries(rev)) {
    if (!key.startsWith("day:")) continue;
    const id = key.slice(4);
    const day = DAY_BY_ID.get(id);
    if (!day || !p.daily?.days[id]?.completedAt) continue;
    const phase = PHASE_BY_ID.get(day.phase);
    const topic = dailyTopicId(day.phase, day.topics.join(" "));
    push({ ref: key, topic, domain: dayDomain(phase?.title ?? "", day.topics), difficulty: "Medium", due: r.due, reason: reasonOf(r, false, 0, false), mistakes: 0 });
  }
  return out;
}

/** Order: longest overdue first, then repeated mistakes, then harder problems, then ref (stable). */
export const byUrgency = (a: DueItem, b: DueItem) =>
  b.overdueDays - a.overdueDays || b.mistakes - a.mistakes || DIFF_RANK[a.difficulty] - DIFF_RANK[b.difficulty] || a.ref.localeCompare(b.ref);

/** The ONE due selector: what is due on `today` (a day key). Everything that shows "N due" calls this (see PHASE5_C_NOTES.md). */
export function dueItemsOn(i: DueInputs, today: string): DueItem[] {
  return scheduledItems(i, today).filter((d) => d.due <= today).sort(byUrgency);
}

/** `dueItems` per the Phase 5 contract (lib/learning/contract.ts `DueItem`). */
export function dueItems(i: DueInputs): DueItem[] {
  return dueItemsOn(i, dayKey(i.now ?? new Date()));
}

/** The counts every surface shows, from the one selector: due now (overdue + today) and what is still to come. */
export function dueSummary(i: DueInputs, today: string) {
  const all = scheduledItems(i, today);
  const due = all.filter((d) => d.due <= today);
  const overdue = due.filter((d) => d.overdueDays > 0).length;
  return { due: due.length, overdue, today: due.length - overdue, upcoming: all.length - due.length };
}

/** Due problems other than lesson days, for places that count questions and lessons separately. */
export const dueProblems = (due: DueItem[]) => due.filter((d) => !d.ref.startsWith("day:"));
export const dueDays = (due: DueItem[]) => due.filter((d) => d.ref.startsWith("day:")).map((d) => d.ref.slice(4));

/**
 * The dashboard's review card and the daily-goal nudge, from the due items of the one selector (`dueItems` / `dueItemsOn`):
 * `questions` are SQL questions, Python problems and Daily exercises; `lessons` are Daily days whose review is due.
 */
export function reviewDueCounts(due: readonly DueItem[]): { questions: number; lessons: number; overdue: number; total: number } {
  const questions = dueProblems([...due]).length;
  return { questions, lessons: due.length - questions, overdue: due.filter((d) => d.overdueDays > 0).length, total: due.length };
}

// ── Streak and improvement, from history ─────────────────────────────────────────────────────────────────────────────────
/** Days (day keys) with at least one scheduled review, from `history[].at` where `rev` is true. Only the last 20 outcomes per item are kept. */
export function reviewDays(revision: Record<string, RevItem> | undefined): string[] {
  const days = new Set<string>();
  for (const r of Object.values(revision ?? {})) for (const h of r.history) if (h.rev) days.add(dayKey(h.at));
  return [...days].sort();
}

/** Revision streak: the one site streak rule (learnerDay.STREAK_RULE: one missed day does not break it) over `reviewDays`. */
export function revisionStreak(revision: Record<string, RevItem> | undefined, today: string): { current: number; days: number } {
  const days = reviewDays(revision);
  return { current: streakOf(days, today, STREAK_RULE), days: days.length };
}

const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

export interface WeekPoint { start: string; reviews: number; remembered: number }
/** Graded reviews remembered per week (Monday start), oldest first, for the last `weeks` weeks. Self-reported reviews are not counted. */
export function reviewsByWeek(revision: Record<string, RevItem> | undefined, today: string, weeks = 8): WeekPoint[] {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const out: WeekPoint[] = Array.from({ length: weeks }, (_, i) => ({ start: addDays(first, 7 * i), reviews: 0, remembered: 0 }));
  for (const r of Object.values(revision ?? {})) for (const h of r.history) {
    if (!h.rev || h.self) continue;
    const w = out.find((x) => dayKey(h.at) >= x.start && dayKey(h.at) <= addDays(x.start, 6));
    if (w) { w.reviews++; if (h.ok) w.remembered++; }
  }
  return out;
}

/** Minimum weeks with reviews before a trend is shown. Below it the page says the history is too short. */
export const IMPROVEMENT_MIN_WEEKS = 2;
export function improvementOverTime(revision: Record<string, RevItem> | undefined, today: string, weeks = 8) {
  const points = reviewsByWeek(revision, today, weeks);
  const active = points.filter((w) => w.reviews > 0);
  const share = (w: WeekPoint) => w.remembered / w.reviews;
  const enough = active.length >= IMPROVEMENT_MIN_WEEKS;
  return { points, enough, change: enough ? Math.round((share(active[active.length - 1]) - share(active[0])) * 100) : null, weeksWithReviews: active.length };
}
