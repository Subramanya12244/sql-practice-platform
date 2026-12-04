/**
 * The learner model arranged for the three dashboard questions (Phase 5), plus the pieces /progress and /analytics share. Loaded after
 * mount with the sheets (components/dash/LearnerSheets.tsx), not in the entry chunk. It scores nothing: mastery states, recommendations
 * and due items come from the engine (lib/learning); the only rules here are which rows to show and in what order, the constants
 * `STRUGGLE` and `IMPROVE`, each with a rule id. Small pieces the entry needs (`STATE_LABEL`, `dueHint`, `pathActions`) stay in
 * lib/dashboardModel.ts.
 */
import { DAY_BY_ID, dayHref } from "./daily";
import { assessmentHistory } from "./learning/assess";
import { isWeak } from "./learning/weak";
import { DOMAIN_LABEL, IMPROVE, STATE_LABEL, STRUGGLE, type StruggleRule } from "./dashboardModel";
import { PY_CATEGORY_LABEL, SQL_CATEGORY_LABEL } from "./mistakes";
import type { AttemptEvent, Domain, DueItem, ItemRef, MasteryState, Recommendation, Topic, TopicMastery } from "./learning/contract";

export { IMPROVE, STATE_LABEL, STRUGGLE };
export type { StruggleRule };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── The learner model, arranged for the dashboard (Phase 5) ──────────────
export const DOMAINS: { id: Domain; label: string }[] = (Object.keys(DOMAIN_LABEL) as Domain[]).map((id) => ({ id, label: DOMAIN_LABEL[id] }));

/** Mastery states in the order of the ladder; the glyph fills one more bar per step. */
export const STATE_ORDER: MasteryState[] = ["not-started", "learning", "practising", "improving", "proficient", "mastered"];
export const stateStep = (s: MasteryState): number => Math.max(0, STATE_ORDER.indexOf(s));


const pct = (share: number) => `${Math.round(share * 100)}%`;

export interface TopicLine {
  topic: string;
  label: string;
  domain: Domain;
  state: MasteryState;
  /** The first line of `TopicMastery.reasons`, the same string the other pages show. */
  reason: string;
  to: string;
  solved: number;
  items: number;
  attempts: number;
}

export interface DomainBlock {
  domain: Domain;
  label: string;
  /** Number of topics per state, always all six keys. */
  counts: Record<MasteryState, number>;
  total: number;
  started: number;
  /** All topics, the started ones first (highest state first), then the ones not started, each in taxonomy order. */
  lines: TopicLine[];
}

const emptyCounts = (): Record<MasteryState, number> => ({ "not-started": 0, learning: 0, practising: 0, improving: 0, proficient: 0, mastered: 0 });

/** Where a topic's row links: the SQL topic page, the Python practice list, the Daily Learning map, else the learning hub. */
export function topicHref(t: Pick<Topic, "sources" | "domain"> | undefined): string {
  if (t?.sources.sqlTopic) return `/topics/${t.sources.sqlTopic}`;
  if (t?.sources.pyCategory) return "/practice/python";
  if (t?.sources.dailyPhases?.length) return "/daily";
  return "/learn";
}

const humanise = (id: string) => (id.split(":")[1] ?? id).replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Labels, domain and link for a topic id, with a readable fallback for an id the taxonomy does not list. */
export function topicInfo(topics: Topic[], id: string): { label: string; domain: Domain; to: string } {
  const t = topics.find((x) => x.id === id);
  const domain = (t?.domain ?? (id.split(":")[0] as Domain)) as Domain;
  return { label: t?.label ?? humanise(id), domain, to: topicHref(t) };
}

export function reasonOf(m: TopicMastery): string {
  return m.reasons[0] ?? (m.state === "not-started" ? "No graded attempts yet." : "No reason recorded.");
}

/** One block per domain, in the fixed order SQL, Python, Pandas, NumPy. A domain with no topics in the model is left out. */
export function domainBlocks(models: TopicMastery[], topics: Topic[]): DomainBlock[] {
  const blocks: DomainBlock[] = [];
  for (const d of DOMAINS) {
    const own = models.map((m) => ({ m, info: topicInfo(topics, m.topic) })).filter((x) => x.info.domain === d.id);
    if (!own.length) continue;
    const counts = emptyCounts();
    const lines: (TopicLine & { pos: number })[] = own.map(({ m, info }, pos) => {
      counts[m.state] += 1;
      return { topic: m.topic, label: info.label, domain: d.id, state: m.state, reason: reasonOf(m), to: info.to, solved: m.signals.solved, items: m.signals.items, attempts: m.signals.attempts, pos };
    });
    lines.sort((a, b) => stateStep(b.state) - stateStep(a.state) || a.pos - b.pos);
    blocks.push({ domain: d.id, label: d.label, counts, total: own.length, started: own.length - counts["not-started"], lines: lines.map(({ pos: _pos, ...l }) => l) });
  }
  return blocks;
}

/** The state counts as one line of text: "2 proficient · 3 practising · 11 not started" (only the states that occur). */
export function countsLine(c: Record<MasteryState, number>): string {
  return [...STATE_ORDER].reverse().filter((s) => c[s] > 0).map((s) => `${c[s]} ${STATE_LABEL[s].toLowerCase()}`).join(" · ");
}

/** True when no topic has a single graded attempt or solve: the learner has nothing to show yet. */
export const hasNoEvidence = (models: TopicMastery[]): boolean => models.every((m) => m.signals.attempted === 0 && m.signals.solved === 0 && m.signals.attempts === 0);

// ── Struggling ──
export interface WeakRow { topic: string; label: string; to: string; state: MasteryState; rules: StruggleRule[]; evidence: string[]; recent: number | null }

export function weakTopics(models: TopicMastery[], topics: Topic[], limit: number = STRUGGLE.limit): WeakRow[] {
  const rows: (WeakRow & { rep: number; due: number })[] = [];
  for (const m of models) {
    const s = m.signals;
    const failing = isWeak(s);
    const open = !STRUGGLE.skip.includes(m.state) && s.attempts >= STRUGGLE.minAttempts;
    const rules: StruggleRule[] = [];
    const evidence: string[] = [];
    if (failing) { rules.push("struggle.failing"); evidence.push(`${pct(s.recentSuccess!)} of recent attempts passed (${plural(s.attempts, "graded attempt")})`); }
    const rep = open ? s.repeatedMistakes.reduce((t, r) => t + r.count, 0) : 0;
    if (rep > 0) { rules.push("struggle.repeated"); evidence.push(`repeated: ${s.repeatedMistakes.map((r) => `${mistakeLabel(topicInfo(topics, m.topic).domain, r.kind)} ×${r.count}`).join(", ")}`); }
    const due = open ? s.revision.dueNow : 0;
    if (due > 0) { rules.push("struggle.revision"); evidence.push(`${plural(due, "revision")} due`); }
    if (!rules.length) continue;
    if (!failing && s.recentSuccess !== null) evidence.push(`${pct(s.recentSuccess)} of recent attempts passed`);
    if (s.hintsUsed > 0) evidence.push(`${plural(s.hintsUsed, "hint")} used`);
    const info = topicInfo(topics, m.topic);
    rows.push({ topic: m.topic, label: info.label, to: info.to, state: m.state, rules, evidence, recent: s.recentSuccess, rep, due });
  }
  // Worst recent success first (weakTopics of lib/learning/weak.ts), then repeated mistakes, then due revisions.
  rows.sort((a, b) => (a.recent ?? 2) - (b.recent ?? 2) || b.rep - a.rep || b.due - a.due || a.label.localeCompare(b.label));
  return rows.slice(0, limit).map(({ rep: _r, due: _d, ...r }) => r);
}

const mistakeLabel = (domain: Domain, kind: string): string => (domain === "sql" ? SQL_CATEGORY_LABEL : PY_CATEGORY_LABEL)[kind] ?? kind;

export interface MistakeRow { key: string; label: string; count: number; topics: string[] }

/** Repeated mistake categories across topics, biggest first. The engine decides what "repeated" means; this only adds them up. */
export function repeatedMistakes(models: TopicMastery[], topics: Topic[], limit = 4): MistakeRow[] {
  const by = new Map<string, MistakeRow>();
  for (const m of models) {
    const { domain, label } = topicInfo(topics, m.topic);
    for (const r of m.signals.repeatedMistakes) {
      const key = `${domain === "sql" ? "sql" : "py"}:${r.kind}`;
      const row = by.get(key) ?? { key, label: mistakeLabel(domain, r.kind), count: 0, topics: [] };
      row.count += r.count;
      row.topics.push(label);
      by.set(key, row);
    }
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit);
}

// ── Recent improvement ──
/** `points` is the engine's trend (recent pass share minus the share before it) in points; `recent` is its recentSuccess. Nothing is derived from the two. */
export interface ImprovementRow { topic: string; label: string; to: string; recent: number; points: number }
export interface Improvement { rows: ImprovementRow[]; /** Topics that have enough attempts to compare recent with earlier. */ comparable: number }

export function improvements(models: TopicMastery[], topics: Topic[], limit: number = IMPROVE.limit): Improvement {
  const withTrend = models.filter((m) => m.signals.trend !== null && m.signals.recentSuccess !== null);
  const rows = withTrend
    .filter((m) => (m.signals.trend as number) >= IMPROVE.minTrend)
    .sort((a, b) => (b.signals.trend as number) - (a.signals.trend as number))
    .slice(0, limit)
    .map((m) => {
      const info = topicInfo(topics, m.topic);
      const recent = m.signals.recentSuccess as number;
      const trend = m.signals.trend as number;
      return { topic: m.topic, label: info.label, to: info.to, recent, points: Math.round(trend * 100) };
    });
  return { rows, comparable: withTrend.length };
}

// ── Revision due ──
export interface RefTarget { title: string; to: string }

type IndexLike = { number: number; slug: string; title: string }[];
type ExerciseLike = { slug: string; code?: string; title: string }[];

/** A stored ref ("sql:12", "py:slug", "daily:d042#ex1", "day:d042") to a title and an existing route. */
export function refTarget(ref: string, index: IndexLike, exercises: ExerciseLike): RefTarget {
  const [kind, rest = ""] = ref.split(":");
  if (kind === "sql") {
    const q = index.find((x) => String(x.number) === rest);
    return q ? { title: `Q${q.number} ${q.title}`, to: `/questions/${q.slug}` } : { title: `Question ${rest}`, to: "/questions" };
  }
  if (kind === "py") {
    const e = exercises.find((x) => x.slug === rest);
    return e ? { title: `${e.code ? `${e.code} ` : ""}${e.title}`, to: `/practice/python/${e.slug}` } : { title: rest, to: "/practice/python" };
  }
  if (kind === "daily" || kind === "day") {
    const id = rest.split("#")[0];
    const meta = DAY_BY_ID.get(id);
    if (meta) return { title: `Day ${meta.day}: ${meta.title}`, to: dayHref(meta) };
    const m = /^([a-z])(\d+)/.exec(id);
    if (m) {
      const day = Number(m[2]);
      return { title: `Daily Learning, day ${day}`, to: dayHref({ day, path: m[1] === "a" ? "analyst" : m[1] === "e" ? "engineer" : "common" }) };
    }
    return { title: "Daily Learning", to: "/daily" };
  }
  if (kind === "project") return { title: "Project task", to: `/projects-lab/${rest.split("#")[0]}` };
  return { title: ref, to: "/review" };
}

export interface DueRow extends RefTarget { ref: string; reason: string; overdueDays: number; topic: string; difficulty: string }
export interface DueView { total: number; overdue: number; byDomain: { domain: Domain; label: string; count: number }[]; rows: DueRow[] }

/** The one "due" figure of the dashboard: the engine's due items (C's `dueItems`), counted by domain, the first few as rows. */
export function dueView(due: DueItem[], index: IndexLike, exercises: ExerciseLike, limit = 5): DueView {
  const byDomain = DOMAINS.map((d) => ({ domain: d.id, label: d.label, count: due.filter((x) => x.domain === d.id).length })).filter((d) => d.count > 0);
  return {
    total: due.length,
    overdue: due.filter((x) => x.overdueDays > 0).length,
    byDomain,
    rows: due.slice(0, limit).map((x) => ({ ...refTarget(x.ref, index, exercises), ref: x.ref, reason: x.reason, overdueDays: x.overdueDays, topic: x.topic, difficulty: x.difficulty })),
  };
}


// ── Recommendations ──
/** The first recommendation is the wide line; the rest are ruled rows. The kind and rule are printed as the mono key. */
export const recKey = (r: Pick<Recommendation, "kind" | "rule">): string => `next.${r.kind}  ${r.rule}`;


// ── Assessment results ──
export interface AssessmentRow { key: string; at: string; label: string; score: string; detail: string; to: string }

type MockLike = { date: string; solved: number; total: number; usedSec: number; durationMin: number }[];
type PyAssessLike = { at: string; solved: number; total: number; usedSec: number; durationMin: number }[];
/**
 * One topic assessment run, derived from `assess` events (no second store). `correct` is first-try passes (what mastery sees),
 * `passed` is passes on any try, so `passed - correct` items passed only after more than one try.
 */
export interface AssessRun { sid: string; at: string; correct: number; passed: number; total: number; domains: Domain[]; weakest: { label: string; correct: number; total: number } | null }

/**
 * Topic assessment runs. The list, the totals and the order are `assessmentHistory` of lib/learning/assess.ts (the one derivation
 * of history from events); this adds, per run, the domains and the weakest topic, which need the topic of each item. `items` maps
 * a ref to its topic (the engine's catalogue); an item not in it still counts in the totals but not in the domains or the weakest
 * topic. An `assess` event's `ok` is the first-try pass and `kind: "retry-pass"` a pass after more than one try, so the weakest
 * topic is the one with the lowest share of first-try passes among topics with at least one item not passed first try (ties: more
 * of those, then label); null when every item was a first-try pass.
 */
export function assessmentRuns(events: readonly AttemptEvent[] | undefined, items: ItemRef[], topics: Topic[], limit = 5): AssessRun[] {
  const topicOf = new Map(items.map((i) => [i.ref, i]));
  const ok = new Map<string, boolean>();
  for (const e of events ?? []) if (e.t === "assess" && e.sid) ok.set(`${e.sid}\n${e.ref}`, !!e.ok);
  return assessmentHistory(events, limit).map((h) => {
    const per = new Map<string, { correct: number; total: number; domain: Domain }>();
    for (const ref of h.refs) {
      const it = topicOf.get(ref);
      if (!it) continue;
      const t = per.get(it.topic) ?? { correct: 0, total: 0, domain: it.domain };
      t.total += 1;
      if (ok.get(`${h.sid}\n${ref}`)) t.correct += 1;
      per.set(it.topic, t);
    }
    const missed = [...per.entries()].filter(([, t]) => t.correct < t.total)
      .map(([topic, t]) => ({ label: topicInfo(topics, topic).label, correct: t.correct, total: t.total }))
      .sort((a, b) => a.correct / a.total - b.correct / b.total || (b.total - b.correct) - (a.total - a.correct) || a.label.localeCompare(b.label));
    const domains = DOMAINS.map((d) => d.id).filter((d) => [...per.values()].some((t) => t.domain === d));
    return { sid: h.sid, at: h.at, correct: h.correct, passed: h.passed, total: h.total, domains, weakest: missed[0] ?? null };
  });
}

const minutes = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;

/**
 * Assessment results from the three places they are stored: SQL mock interviews (`Progress.mocks`), Python timed assessments
 * (device-local history) and topic assessments (derived from `assess` events by `assessmentRuns`). Newest first.
 */
export function assessmentRows(i: { mocks?: MockLike; python?: PyAssessLike; topic?: AssessRun[] }, limit = 5): AssessmentRow[] {
  const rows: AssessmentRow[] = [
    ...(i.mocks ?? []).map((m) => ({ key: `mock:${m.date}`, at: m.date, label: "SQL mock interview", score: `${m.solved}/${m.total}`, detail: `${minutes(m.usedSec)} of ${m.durationMin} min`, to: "/mock-interview" })),
    ...(i.python ?? []).map((m) => ({ key: `py:${m.at}`, at: m.at, label: "Python timed assessment", score: `${m.solved}/${m.total}`, detail: `${minutes(m.usedSec)} of ${m.durationMin} min`, to: "/practice/python/assessment" })),
    ...(i.topic ?? []).map((a) => {
      const names = a.domains.map((d) => DOMAINS.find((x) => x.id === d)?.label ?? d).join(", ");
      // Honest counts: the score is first-try passes; passes after a retry are named, never folded into it.
      const tries = a.passed > a.correct ? `${a.correct} first try · ${a.passed} passed eventually` : `${a.correct} first try`;
      const weak = a.weakest ? `weakest: ${a.weakest.label} (${a.weakest.correct}/${a.weakest.total} first try)` : "no topic missed";
      return { key: `topic:${a.sid}`, at: a.at, label: "Topic assessment", score: `${a.correct}/${a.total}`, detail: [names, tries, weak].filter(Boolean).join(" · "), to: "/assessment/practice" };
    }),
  ];
  return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Where the Python timed assessment keeps its device-local history (written by pages/PythonAssessmentPage.tsx). */
export const PY_ASSESS_HISTORY_KEY = "sqlp.pyassess.history";

/** The Python assessment history from this browser; empty when none, when storage is blocked or when the value is malformed. */
export function readPyAssessHistory(): { at: string; solved: number; total: number; usedSec: number; durationMin: number }[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PY_ASSESS_HISTORY_KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((h): h is { at: string; solved: number; total: number; usedSec: number; durationMin: number } =>
      !!h && typeof h.at === "string" && Number.isFinite(h.solved) && Number.isFinite(h.total) && Number.isFinite(h.usedSec) && Number.isFinite(h.durationMin));
  } catch { return []; }
}

