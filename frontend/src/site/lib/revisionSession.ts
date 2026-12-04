/**
 * Revision sessions on /review: pure state, no storage. A session is a short queue (SESSION_SIZE items) built from the one due
 * selector (`lib/revision.ts`), or from one topic, or from one item (a retry from the notebook).
 *
 * Rules (pinned by siteReviewSession.test.ts):
 *  - Order: longest overdue first, then repeated mistakes, then harder problems (`byUrgency`). A topic session lists what is due
 *    first, then what is scheduled soonest.
 *  - The first result for an item is the scheduled review: it is the only one that changes the schedule. A retry after a miss is
 *    an attempt (the grader and the notebook count it as always) but never changes the schedule again in this session.
 *  - "Remembered" means right on the first try. A miss fixed on a retry is "fixed on retry" and, when the learner looked at the
 *    answer first, it is not counted as fixed at all.
 *  - The summary only counts what happened in the session. With nothing reviewed it claims nothing.
 */
import type { QuestionSummary } from "../types";
import type { PyExerciseMeta } from "./pyExercises";
import { DAY_BY_ID, PHASE_BY_ID, dayHref } from "./daily";
import type { DueItem } from "./learning/contract";
import { PY_CATEGORIES } from "./pyPractice";
import { byUrgency, dueItemsOn, scheduledItems, type DueInputs, type RevItem } from "./revision";

export const SESSION_SIZE = 10;

export type ItemKind = "sql" | "python" | "daily" | "day";
export const kindOf = (ref: string): ItemKind => (ref.startsWith("sql:") ? "sql" : ref.startsWith("py:") ? "python" : ref.startsWith("daily:") ? "daily" : "day");

export interface SessionItem {
  ref: string;
  kind: ItemKind;
  title: string;
  /** Where the full problem lives (also the "open it" link for Daily items). */
  path: string;
  topic: string;
  topicLabel: string;
  difficulty: string;
  reason: string;
  due: string;
  overdueDays: number;
  mistakes: number;
}

export interface SessionMeta { index: QuestionSummary[]; exercises: PyExerciseMeta[] }

const pyLabel = (slug: string | undefined) => PY_CATEGORIES.find((c) => c.slug === slug)?.short ?? slug ?? "Python";

/** Title, link and topic label for a due item, or null when the problem no longer exists. */
export function describeItem(d: DueItem, meta: SessionMeta): SessionItem | null {
  const base = { ref: d.ref, kind: kindOf(d.ref), topic: d.topic, difficulty: d.difficulty, reason: d.reason, due: d.due, overdueDays: d.overdueDays, mistakes: d.mistakes };
  if (d.ref.startsWith("sql:")) {
    const q = meta.index.find((x) => `sql:${x.number}` === d.ref);
    return q ? { ...base, title: `Q${q.number} ${q.title}`, path: `/questions/${q.slug}`, topicLabel: q.topicLabel, difficulty: q.difficulty || d.difficulty } : null;
  }
  if (d.ref.startsWith("py:")) {
    const e = meta.exercises.find((x) => `py:${x.slug}` === d.ref);
    return e ? { ...base, title: `${e.code} ${e.title}`, path: `/practice/python/${e.slug}`, topicLabel: pyLabel(e.category), difficulty: e.difficulty || d.difficulty } : null;
  }
  const isDaily = d.ref.startsWith("daily:");
  const [dayId, exId] = (isDaily ? d.ref.slice(6) : d.ref.slice(4)).split("#");
  const day = DAY_BY_ID.get(dayId);
  if (!day) return null;
  const phase = PHASE_BY_ID.get(day.phase)?.title ?? "Lesson";
  return { ...base, title: isDaily ? `Day ${day.day} ${day.title} (${exId})` : `Day ${day.day} ${day.title}`, path: dayHref(day), topicLabel: `Daily · ${phase}` };
}

/** A problem named directly (a retry from the notebook) that has no schedule yet: it still gets a one-item session. */
export function itemFromRef(ref: string, meta: SessionMeta, mistakes: number, today: string): SessionItem | null {
  const d: DueItem = { ref, topic: "", domain: ref.startsWith("py:") ? "python" : "sql", difficulty: "Medium", due: today, overdueDays: 0, reason: "retry from the notebook", mistakes };
  const item = describeItem(d, meta);
  return item ? { ...item, topic: ref.startsWith("sql:") ? `sql:${meta.index.find((q) => `sql:${q.number}` === ref)?.topic ?? ""}` : ref.startsWith("py:") ? `python:${meta.exercises.find((e) => `py:${e.slug}` === ref)?.category ?? ""}` : item.topic } : null;
}

export interface SessionScope {
  /** A topic id (`DueItem.topic`): everything scheduled in it, due first. */
  topic?: string;
  /** Limit to one kind of problem. */
  kind?: ItemKind | "all";
  /** A single problem. */
  ref?: string;
}

export interface TopicOption { topic: string; label: string; due: number; scheduled: number }

/** Topics that have scheduled problems, for the topic filter: how many are due and how many are scheduled. */
export function topicOptions(i: DueInputs, meta: SessionMeta, today: string): TopicOption[] {
  const m = new Map<string, TopicOption>();
  for (const d of scheduledItems(i, today)) {
    const it = describeItem(d, meta);
    if (!it) continue;
    const o = m.get(d.topic) ?? { topic: d.topic, label: it.topicLabel, due: 0, scheduled: 0 };
    o.scheduled++;
    if (d.due <= today) o.due++;
    m.set(d.topic, o);
  }
  return [...m.values()].sort((a, b) => b.due - a.due || a.label.localeCompare(b.label));
}

/** The items a session would contain, in order, capped at `limit`. `total` is how many matched before the cap. */
export function sessionQueue(i: DueInputs, meta: SessionMeta, today: string, scope: SessionScope = {}, limit = SESSION_SIZE): { items: SessionItem[]; total: number } {
  const kind = scope.kind && scope.kind !== "all" ? scope.kind : null;
  const pool = scope.topic ? scheduledItems(i, today).filter((d) => d.topic === scope.topic).sort((a, b) => Number(b.due <= today) - Number(a.due <= today) || (a.due <= today ? byUrgency(a, b) : a.due.localeCompare(b.due) || a.ref.localeCompare(b.ref))) : dueItemsOn(i, today);
  const inKind = (ref: string) => !kind || kindOf(ref) === kind || (kind === "daily" && kindOf(ref) === "day"); // Daily covers exercises and lessons
  const matched = pool.flatMap((d) => (inKind(d.ref) ? describeItem(d, meta) ?? [] : []));
  return { items: matched.slice(0, limit), total: matched.length };
}

// ── Session state ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type StepOutcome = "remembered" | "missed" | "skipped";
export interface SessionStep {
  attempts: number;
  outcome?: StepOutcome;
  /** A miss followed by a correct retry (without looking at the answer first). */
  retryOk?: boolean;
  answerShown?: boolean;
  understood?: boolean;
  /** The pass was a repeat of one already recorded today (R12): the schedule and the mastery events did not change. */
  unchanged?: boolean;
}
export interface RevSession { startedAt: string; scope: SessionScope; items: SessionItem[]; steps: Record<string, SessionStep>; cursor: number }

export const startSession = (items: SessionItem[], scope: SessionScope = {}, now = new Date()): RevSession => ({ startedAt: now.toISOString(), scope, items, steps: {}, cursor: 0 });

const withStep = (s: RevSession, ref: string, fn: (x: SessionStep) => SessionStep): RevSession => ({ ...s, steps: { ...s.steps, [ref]: fn(s.steps[ref] ?? { attempts: 0 }) } });

/**
 * A graded result (or "I don't remember" with `answerShown`). `first` is true when this is the scheduled outcome of the item
 * in this session: the caller changes the schedule then and only then.
 */
export function recordResult(s: RevSession, ref: string, ok: boolean, o: { answerShown?: boolean } = {}): { session: RevSession; first: boolean } {
  const prev = s.steps[ref];
  const first = !prev?.outcome;
  const session = withStep(s, ref, (x) => ({
    ...x,
    attempts: x.attempts + (o.answerShown ? 0 : 1), // looking at the answer is not a graded attempt
    answerShown: x.answerShown || o.answerShown,
    ...(first ? { outcome: ok ? ("remembered" as const) : ("missed" as const) } : {}),
    ...(!first && x.outcome === "missed" && ok && !x.answerShown && !o.answerShown ? { retryOk: true } : {}),
  }));
  return { session, first };
}

/** The learner opened the answer on an item they already tried (a miss, or a retry): it no longer counts as fixed. */
export const showAnswer = (s: RevSession, ref: string): RevSession => withStep(s, ref, (x) => ({ ...x, answerShown: true, retryOk: false }));
/** The schedule call dropped this pass (R12, same day): the session must not say the item moved further out. */
export const markUnchanged = (s: RevSession, ref: string): RevSession => withStep(s, ref, (x) => ({ ...x, unchanged: true }));
export const markUnderstood = (s: RevSession, ref: string, on = true): RevSession => withStep(s, ref, (x) => ({ ...x, understood: on }));
export const skipItem = (s: RevSession, ref: string): RevSession => withStep(s, ref, (x) => (x.outcome ? x : { ...x, outcome: "skipped" }));
export const advance = (s: RevSession): RevSession => ({ ...s, cursor: Math.min(s.items.length, s.cursor + 1) });
export const isFinished = (s: RevSession) => s.cursor >= s.items.length;
export const currentItem = (s: RevSession): SessionItem | null => s.items[s.cursor] ?? null;

export interface SessionSummary {
  total: number;
  reviewed: number;
  remembered: number;
  missed: number;
  fixedOnRetry: number;
  stillMissed: number;
  answerShown: number;
  understood: number;
  /** Remembered items whose pass repeated one already recorded today: counted as remembered in this session, no schedule change. */
  unchanged: number;
  skipped: number;
  attempts: number;
  byTopic: { topic: string; label: string; reviewed: number; remembered: number }[];
  /** Earliest next review among the items reviewed (from the saved schedule), or null. */
  nextReview: string | null;
}

/** Everything here is counted from recorded steps. `revision` (the saved schedule) only supplies the next review date. */
export function summarise(s: RevSession, revision?: Record<string, RevItem>): SessionSummary {
  const out: SessionSummary = { total: s.items.length, reviewed: 0, remembered: 0, missed: 0, fixedOnRetry: 0, stillMissed: 0, answerShown: 0, understood: 0, unchanged: 0, skipped: 0, attempts: 0, byTopic: [], nextReview: null };
  const topics = new Map<string, { topic: string; label: string; reviewed: number; remembered: number }>();
  for (const it of s.items) {
    const st = s.steps[it.ref];
    if (!st?.outcome) continue;
    out.attempts += st.attempts;
    if (st.understood) out.understood++;
    if (st.unchanged) out.unchanged++;
    if (st.answerShown) out.answerShown++;
    if (st.outcome === "skipped") { out.skipped++; continue; }
    out.reviewed++;
    const t = topics.get(it.topic) ?? { topic: it.topic, label: it.topicLabel, reviewed: 0, remembered: 0 };
    t.reviewed++;
    if (st.outcome === "remembered") { out.remembered++; t.remembered++; } else { out.missed++; if (st.retryOk) out.fixedOnRetry++; else out.stillMissed++; }
    topics.set(it.topic, t);
    const due = revision?.[it.ref]?.due;
    if (due && (!out.nextReview || due < out.nextReview)) out.nextReview = due;
  }
  out.byTopic = [...topics.values()].sort((a, b) => b.reviewed - a.reviewed || a.label.localeCompare(b.label));
  return out;
}
