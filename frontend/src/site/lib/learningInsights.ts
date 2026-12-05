/**
 * Insights from the learner's own records. Deterministic rules, no model.
 * Every insight states what it is based on, and appears only when there is enough data: a new
 * learner gets nothing here rather than a guess. Used by the Analytics page. Recommendations are
 * lib/learning/recommend.ts (the one recommender).
 *
 * Which topic is weak, which is a foundation gap and which is a strength is read from the learner model, never from a score of
 * its own (Phase 5 review H-03): weak is `isWeak` (weak.ts, the recommender's weak.recent-failure), a strength is a topic the
 * model calls proficient or mastered. `models` is empty until the model has loaded after mount; then those three say nothing.
 */
import { dueSummary } from "./revision";
import { buildNotebook, recurring } from "./mistakes";
import { LAB_TOPIC_PATH, SQL_PREREQUISITES, TOPICS, topicById, topicTitle } from "./learning/topics";
import { isHelpedLevel } from "./learning/hintStages";
import { WEAK_RULE, isWeak, weakTopics } from "./learning/weak";
import type { Topic, TopicMastery } from "./learning/contract";
import { topicRows, type TopicRow } from "./solveAnalytics";
import type { Progress } from "./progress";
import type { PyExerciseMeta } from "./pyExercises";
import type { PyStat } from "./pyPractice";
import type { SolveSession } from "./solveSessions";
import type { QuestionSummary } from "../types";

export type InsightKind = "weak-topic" | "slow-topic" | "hint-habit" | "prerequisite" | "overdue" | "recurring-mistake" | "strength";
export interface Insight {
  id: string;
  kind: InsightKind;
  severity: "warn" | "suggest" | "good";
  text: string;
  /** What this is based on, in plain words. */
  evidence: string;
  action?: { label: string; path: string };
}

/** Minimum data before a rule speaks. */
export const MIN = { slowSolves: 3, slowOverallSolves: 5, slowFactor: 1.5, hintSolves: 3, hintShare: 0.6, overdue: 3, recurring: 3 } as const;

/** Topic you should be comfortable with before the topic on the left (SQL topic slugs). The one map lives in learning/topics.ts (Phase 5). */
export const PREREQUISITES: Record<string, string[]> = SQL_PREREQUISITES;

export interface InsightInputs {
  index: QuestionSummary[];
  exercises: PyExerciseMeta[];
  progress: Progress;
  pyStats: Record<string, PyStat>;
  sessions: SolveSession[];
  today: string;
  /** The learner model (`useLearnerModel().models`); empty while it loads. */
  models: TopicMastery[];
}

const min = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;
const topicPath = (r: TopicRow) => (r.kind === "sql" ? `/topics/${r.topic}` : "/practice/python");
const modelPath = (t: Topic | undefined) => (t && LAB_TOPIC_PATH[t.id]) || (t?.domain === "sql" && t.sources.sqlTopic ? `/topics/${t.sources.sqlTopic}` : "/practice/python");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const SEV = { warn: 0, suggest: 1, good: 2 } as const;

export function generateInsights(i: InsightInputs, limit = 5): Insight[] {
  const rows = topicRows(i);
  const out: Insight[] = [];
  const byTopic = new Map(i.models.map((m) => [m.topic, m]));
  const name = (id: string) => topicTitle(topicById(id), id);

  // 1. Low success: the model's weak topics (weak.recent-failure), with the numbers behind it.
  for (const m of weakTopics(i.models)) {
    const s = m.signals;
    out.push({ id: `weak:${m.topic}`, kind: "weak-topic", severity: "warn", text: `You have a low success rate in ${name(m.topic)}.`, evidence: `Recent success is ${pct(s.recentSuccess!)} over ${s.attempts} graded attempts (weak at ${pct(WEAK_RULE.maxRecent)} or lower from ${WEAK_RULE.minAttempts} attempts); ${s.incorrect} were incorrect.`, action: { label: `Practise ${name(m.topic)}`, path: modelPath(topicById(m.topic)) } });
  }

  // 2. Slower than your own average.
  const solved = i.sessions.filter((s) => s.status === "solved" && s.activeSec > 0);
  const overallAvg = solved.length >= MIN.slowOverallSolves ? solved.reduce((a, s) => a + s.activeSec, 0) / solved.length : null;
  if (overallAvg) for (const r of rows) {
    const s = solved.filter((x) => x.kind === r.kind && x.topic === r.topic);
    if (s.length < MIN.slowSolves) continue;
    const avg = s.reduce((a, x) => a + x.activeSec, 0) / s.length;
    if (avg >= overallAvg * MIN.slowFactor) out.push({ id: `slow:${r.kind}:${r.topic}`, kind: "slow-topic", severity: "suggest", text: `You take longer than your average on ${r.label} problems.`, evidence: `${min(avg)} per solve here against ${min(overallAvg)} overall, from ${s.length} timed solves.`, action: { label: `Open ${r.label}`, path: topicPath(r) } });
  }

  // 3. Hint habit.
  for (const r of rows) {
    const s = solved.filter((x) => x.kind === r.kind && x.topic === r.topic);
    if (s.length < MIN.hintSolves) continue;
    const helped = s.filter((x) => isHelpedLevel(x.hints)).length;
    if (helped / s.length >= MIN.hintShare) out.push({ id: `hints:${r.kind}:${r.topic}`, kind: "hint-habit", severity: "suggest", text: `You often use hints for ${r.label}.`, evidence: `Hints were used on ${helped} of ${s.length} timed solves. Try the problem for a few more minutes before opening the first hint.`, action: { label: `Review ${r.label} notes`, path: r.kind === "sql" ? "/notes" : "/practice/python" } });
  }

  // 4. Revise the foundation first: a started topic whose prerequisite is weak.
  for (const t of TOPICS) {
    const a = byTopic.get(t.id);
    if (!a || a.state === "not-started" || a.state === "proficient" || a.state === "mastered") continue;
    const weak = t.prerequisites.map((p) => byTopic.get(p)).find((p) => p && isWeak(p.signals));
    if (weak) out.push({ id: `pre:${weak.topic}:${t.id}`, kind: "prerequisite", severity: "suggest", text: `Revise ${name(weak.topic)} before moving further into ${name(t.id)}.`, evidence: `${name(weak.topic)}: recent success ${pct(weak.signals.recentSuccess!)} over ${weak.signals.attempts} graded attempts. ${name(t.id)} builds on it.`, action: { label: `Practise ${name(weak.topic)}`, path: modelPath(topicById(weak.topic)) } });
  }

  // 5. Revision backlog.
  const queue = dueSummary({ progress: i.progress, index: i.index, exercises: i.exercises }, i.today);
  if (queue.overdue >= MIN.overdue) out.push({ id: "overdue", kind: "overdue", severity: "warn", text: `${queue.overdue} reviews are overdue.`, evidence: "Reviews come back on a schedule; the longer they wait, the more you forget.", action: { label: "Open the review queue", path: "/review" } });

  // 6. Recurring mistake.
  const rec = recurring(buildNotebook(i), MIN.recurring)[0];
  if (rec) out.push({ id: `mistake:${rec.kind}:${rec.category}`, kind: "recurring-mistake", severity: "suggest", text: `Your most frequent mistake is ${rec.label} (${rec.kind === "sql" ? "SQL" : "Python"}).`, evidence: `${rec.count} times across ${rec.questions} challenges.`, action: { label: "Open the mistake notebook", path: "/mistakes" } });

  // 7. Something to be pleased about: topics the model calls proficient or mastered.
  const strong = i.models.filter((m) => m.state === "proficient" || m.state === "mastered");
  if (strong.length) out.push({ id: "strength", kind: "strength", severity: "good", text: `${strong.length === 1 ? `${name(strong[0].topic)} is` : `${strong.slice(0, 2).map((m) => name(m.topic)).join(" and ")}${strong.length > 2 ? ` and ${strong.length - 2} more are` : " are"}`} a strength.`, evidence: strong[0].reasons.slice(0, 2).join(" ") });

  return out.sort((a, b) => SEV[a.severity] - SEV[b.severity] || a.id.localeCompare(b.id)).slice(0, limit);
}

export type ProjectState = "Not started" | "In progress" | "Completed";

// `recommendations` moved to lib/learning/recommend.ts (Phase 5), the one recommender; the dashboard, /analytics and the planner read it through useLearnerModel().
