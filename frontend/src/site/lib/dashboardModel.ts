/**
 * The learning dashboard's questions, answered from existing progress: what to do next, what needs revising, where the
 * projects stand. Pure functions over data the app already keeps (Daily Learning, revision, Mistake Notebook, projects).
 * No second progress system, no estimates, and no AI: each line says which fact it comes from.
 *
 * Phase 5: the bottom half of this file (`learnerView`) arranges the learner model (lib/learning) for the three questions the
 * dashboard answers: what have I learned, what am I struggling with, what should I do next. It scores nothing: mastery states,
 * recommendations and due items come from the engine; the only rules here are which rows to show and in what order, and they
 * are the constants below (`STRUGGLE`, `IMPROVE`), each with a rule id.
 */
import { CURRICULUM, dayHref, isAuthored } from "./daily";
import type { dailyResume } from "./dailyResume";
import { improvement, recurring, type NotebookRow } from "./mistakes";
import { projectStatus, type Project, type ProjectMeta, type ProjectProgress, type ProjectStatus } from "./projects";
import type { Domain, DueItem, MasteryState } from "./learning/contract";

export interface NextAction {
  id: string;
  kind: "daily" | "revision" | "mistakes" | "project" | "practice";
  title: string;
  detail: string;
  to: string;
}

export interface NextActionInput {
  resume: ReturnType<typeof dailyResume>;
  dueQuestions: number;
  dueCards: number;
  /** Daily Learning days whose revision task is due. */
  dueLessons: string[];
  notebook: NotebookRow[];
  project?: { title: string; slug: string; percent: number; pending?: string } | null;
  suggestedProject?: { title: string; slug: string; level: string } | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function nextActions(i: NextActionInput, limit = 5): NextAction[] {
  const out: NextAction[] = [];
  const t = i.resume.target;
  if (t) {
    out.push({
      id: "daily", kind: "daily",
      title: i.resume.last && !i.resume.lastDone ? `Finish today's lesson: Day ${t.day}` : i.resume.started ? `Start your next lesson: Day ${t.day}` : "Start Day 1",
      detail: t.title,
      to: isAuthored(t.id) ? dayHref(t) : "/daily",
    });
  }
  const due = i.dueQuestions + i.dueCards + i.dueLessons.length;
  if (due > 0) {
    const parts = [i.dueQuestions && plural(i.dueQuestions, "question"), i.dueCards && plural(i.dueCards, "flashcard"), i.dueLessons.length && plural(i.dueLessons.length, "lesson revision")].filter(Boolean);
    out.push({ id: "revision", kind: "revision", title: `Revise what is due (${due})`, detail: parts.join(", "), to: i.dueQuestions || i.dueCards ? "/review" : dayHref({ day: Number(i.dueLessons[0].replace(/\D/g, "")) || 1, path: i.dueLessons[0].startsWith("a") ? "analyst" : i.dueLessons[0].startsWith("e") ? "engineer" : "common" }) });
  }
  const open = i.notebook.filter((r) => r.status === "open");
  if (open.length > 0) {
    const rec = recurring(i.notebook)[0];
    out.push({
      id: "mistakes", kind: "mistakes",
      title: rec ? `Practise ${rec.label}: it keeps going wrong` : `Fix ${plural(open.length, "open mistake")}`,
      detail: rec ? `${rec.count} failed attempts across ${rec.questions} challenges. ${plural(open.length, "challenge")} still open in the Mistake Notebook.` : "Solve them again or mark them understood in the Mistake Notebook.",
      to: "/mistakes",
    });
  }
  if (i.project) {
    out.push({ id: "project", kind: "project", title: `Continue project: ${i.project.title}`, detail: `${i.project.percent}% of automated checks passed${i.project.pending ? `. Next task: ${i.project.pending}` : ""}`, to: `/projects-lab/${i.project.slug}` });
  } else if (i.suggestedProject) {
    out.push({ id: "project", kind: "project", title: `Build a project: ${i.suggestedProject.title}`, detail: `${i.suggestedProject.level} guided project, checked automatically`, to: `/projects-lab/${i.suggestedProject.slug}` });
  }
  if (out.length === 0) out.push({ id: "practice", kind: "practice", title: "Solve a SQL question", detail: "Graded on real data in your browser", to: "/questions" });
  return out.slice(0, limit);
}

// ── Revision and mistakes ────────────────────────────────────────────────
export interface RevisionSummary {
  pending: { questions: number; cards: number; lessons: number; total: number };
  repeated: ReturnType<typeof recurring>;
  weakTopics: { topic: string; label: string; open: number }[];
  corrected: NotebookRow[];
}

export function revisionSummary(i: Pick<NextActionInput, "dueQuestions" | "dueCards" | "dueLessons" | "notebook">): RevisionSummary {
  const imp = improvement(i.notebook);
  return {
    pending: { questions: i.dueQuestions, cards: i.dueCards, lessons: i.dueLessons.length, total: i.dueQuestions + i.dueCards + i.dueLessons.length },
    repeated: recurring(i.notebook).slice(0, 3),
    weakTopics: imp.topics.filter((t) => t.missed - t.fixed > 0).slice(0, 3).map((t) => ({ topic: t.topic, label: t.label, open: t.missed - t.fixed })),
    corrected: i.notebook.filter((r) => r.status !== "open").sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, 3),
  };
}

/**
 * The dashboard's "Due for review" card: the SAME total as the "Revise what is due" action (questions, flashcards and
 * lesson revisions), with the breakdown beside it. One total, never two.
 */
export function dueStat(s: RevisionSummary): { value: number; hint: string } {
  const p = s.pending;
  const parts = [p.questions && plural(p.questions, "question"), p.cards && plural(p.cards, "flashcard"), p.lessons && plural(p.lessons, "lesson revision")].filter(Boolean);
  return { value: p.total, hint: parts.join(" · ") || "Nothing due" };
}

// ── Projects ─────────────────────────────────────────────────────────────
const LEVEL_RANK: Record<string, number> = { Beginner: 0, Intermediate: 1, Advanced: 2 };
const CURRENT: ProjectStatus[] = ["In progress", "Submitted", "Under evaluation", "Changes requested"];

export interface ProjectRow { meta: ProjectMeta; status: ProjectStatus; passed: number; total: number }
export interface ProjectActivity { current: ProjectRow[]; completed: ProjectRow[]; next?: ProjectMeta; total: number }

export function projectActivity(projects: ProjectMeta[], tasks: { slug: string; tasks: Project["tasks"] }[], progressOf: (slug: string) => ProjectProgress): ProjectActivity {
  const rows: ProjectRow[] = [];
  for (const meta of projects) {
    const def = tasks.find((x) => x.slug === meta.slug);
    if (!def) continue;
    const p = progressOf(meta.slug);
    const automated = def.tasks.filter((t) => t.type !== "checklist");
    rows.push({ meta, status: projectStatus({ tasks: def.tasks }, p), passed: automated.filter((t) => p.tasks[t.id]?.passed).length, total: automated.length });
  }
  const notStarted = rows.filter((r) => r.status === "Not started").map((r) => r.meta).sort((a, b) => (LEVEL_RANK[a.level] ?? 0) - (LEVEL_RANK[b.level] ?? 0));
  return { current: rows.filter((r) => CURRENT.includes(r.status)), completed: rows.filter((r) => r.status === "Completed"), next: notStarted[0], total: rows.length };
}

/**
 * What the Projects panel shows before the browser has read the learner's progress (the server render). The project total is
 * known at build time, so only the completed count waits for the browser: the page no longer prints "0 of 0 completed".
 */
export function projectsBeforeMount(projects: ProjectMeta[], tasks: { slug: string }[]): ProjectActivity {
  return { current: [], completed: [], total: projects.filter((m) => tasks.some((x) => x.slug === m.slug)).length };
}

/**
 * Which topics the "struggling" list shows. A view rule, not a second scorer: it never changes a mastery state.
 *  struggle.failing    : `isWeak(signals)` from lib/learning/weak.ts, the one definition of weak that the recommender, /analytics,
 *                        /progress and the planner use (WEAK_RULE: recent success 40% or lower over 5 or more graded attempts,
 *                        trend not 20 points better). Any state: weak is about recent results.
 *  struggle.repeated   : a mistake category repeated (the engine's `repeatedMistakes`)
 *  struggle.revision   : revisions are due now in the topic (`dueNow`, the count of `dueItems`)
 * The last two need `minAttempts` graded attempts and a state that is not yet proficient ("not enough evidence" otherwise).
 */
export const STRUGGLE = { minAttempts: 3, limit: 5, skip: ["not-started", "proficient", "mastered"] as MasteryState[] } as const;
export type StruggleRule = "struggle.failing" | "struggle.repeated" | "struggle.revision";

/** A topic counts as improved when recent success beats earlier success by at least this share (0.15 = 15 points). */
export const IMPROVE = { minTrend: 0.15, limit: 4 } as const;

// ── Small pieces of the Phase 5 view that the entry chunk needs (the rest is lib/learnerView.ts, loaded after mount) ──
export const DOMAIN_LABEL: Record<Domain, string> = { sql: "SQL", python: "Python", pandas: "Pandas", numpy: "NumPy" };
export const STATE_LABEL: Record<MasteryState, string> = {
  "not-started": "Not started", learning: "Learning", practising: "Practising", improving: "Improving", proficient: "Proficient", mastered: "Mastered",
};

/** "11 SQL · 2 Python" for the Due reading from the engine's due items; "Nothing due" when empty. */
export function dueHint(due: Pick<DueItem, "domain">[]): string {
  if (due.length === 0) return "Nothing due";
  return (Object.keys(DOMAIN_LABEL) as Domain[]).map((d) => [d, due.filter((x) => x.domain === d).length] as const).filter(([, n]) => n > 0).map(([d, n]) => `${n} ${DOMAIN_LABEL[d]}`).join(" · ");
}

/**
 * Daily Learning and project continuation are not driven by topic evidence, so the recommendation engine does not produce them.
 * `nextActions` still does; the dashboard keeps only those two kinds from it (revision and mistakes are the Struggling section).
 */
export const pathActions = (actions: NextAction[]): NextAction[] => actions.filter((a) => a.kind === "daily" || a.kind === "project");

/**
 * The length of one Daily Learning programme (the common days plus one branch), from the curriculum that is bundled at build
 * time, so the server-rendered placeholder can name it. Null when the two branches differ (the placeholder then names no number).
 */
export function programmeLength(days: { path: string }[] = CURRICULUM.days): number | null {
  const common = days.filter((d) => d.path === "common").length;
  const lens = new Set(["analyst", "engineer"].map((p) => common + days.filter((d) => d.path === p).length));
  return lens.size === 1 ? [...lens][0] : null;
}
