/**
 * B-09: "Continue where you left off", one answer for Home and the dashboard.
 *
 * The target is the most recent activity that is not finished yet, from what the app already records:
 *  - Daily Learning: the lesson opened last (`daily.days[id].lastVisit`), unless it is completed;
 *  - the attempt event log (`progress.events`, lib/learning/events.ts): SQL questions not yet solved, Python problems not yet passed,
 *    Phase 6 lab items (case tasks, debugging challenges, pipeline stages) and project tasks with no passing attempt;
 *  - older SQL progress without events: a question attempted (`startedAt`) and not solved.
 * Only when nothing is unfinished does it fall back to the last page read (`progress.recent[0]`: a note, pattern or mind map).
 * Pure: no React, no storage. Titles come from the catalogues the caller passes; an item missing from them is skipped, never guessed.
 */
import { DAY_BY_ID, dayHref } from "./daily";
import { isLabRef, labItemPath, labRefFallbackTitle } from "./lab/refs";
import type { Progress } from "./progress";

export type ContinueKind = "daily" | "sql" | "python" | "lab" | "project" | "reading";

export interface ContinueTarget {
  kind: ContinueKind;
  /** What it is, e.g. "Day 2: Variables and data types" or "Q25 Category Revenue". */
  title: string;
  href: string;
  /** ISO time of the activity. */
  at: string;
  /** Short label of the kind, e.g. "Daily lesson". */
  label: string;
}

export interface ContinueCatalogue {
  sql?: { number: number; slug: string; title: string }[];
  python?: { slug: string; title: string; code?: string }[];
  projects?: { slug: string; title: string }[];
}

const LABEL: Record<ContinueKind, string> = {
  daily: "Daily lesson", sql: "SQL question", python: "Python problem", lab: "Lab", project: "Project", reading: "Last read",
};

const GRADED = new Set(["attempt", "hint", "reveal", "check"]);

export function continueTarget(progress: Pick<Progress, "questions" | "lessons" | "events" | "recent" | "daily">, cat: ContinueCatalogue = {}): ContinueTarget | null {
  const candidates: ContinueTarget[] = [];
  const add = (kind: ContinueKind, title: string, href: string, at: string | undefined) => {
    if (at) candidates.push({ kind, title, href, at, label: LABEL[kind] });
  };

  // Daily Learning: the lesson opened last, if it is not completed.
  let lastDay: { id: string; at: string } | undefined;
  for (const [id, rec] of Object.entries(progress.daily?.days ?? {})) {
    if (rec.lastVisit && (!lastDay || rec.lastVisit > lastDay.at)) lastDay = { id, at: rec.lastVisit };
  }
  const dayMeta = lastDay && DAY_BY_ID.get(lastDay.id);
  if (lastDay && dayMeta && !progress.daily?.days[lastDay.id]?.completedAt) add("daily", `Day ${dayMeta.day}: ${dayMeta.title}`, dayHref(dayMeta), lastDay.at);

  const sqlByNumber = new Map((cat.sql ?? []).map((q) => [String(q.number), q]));
  const pyBySlug = new Map((cat.python ?? []).map((e) => [e.slug, e]));
  const projectBySlug = new Map((cat.projects ?? []).map((p) => [p.slug, p]));

  // The event log: for each item, its newest graded event; skip items that have a passing attempt (or are solved in progress).
  const events = (progress.events ?? []).filter((e) => GRADED.has(e.t));
  const passed = new Set(events.filter((e) => e.ok && (e.t === "attempt" || e.t === "check")).map((e) => e.ref));
  const newest = new Map<string, string>();
  for (const e of events) if (!newest.has(e.ref) || e.at > newest.get(e.ref)!) newest.set(e.ref, e.at);
  for (const [ref, at] of newest) {
    if (passed.has(ref)) continue;
    if (ref.startsWith("sql:")) {
      const n = ref.slice(4);
      const q = sqlByNumber.get(n);
      if (q && !progress.questions[n]?.solvedAt) add("sql", `Q${q.number} ${q.title}`, `/questions/${q.slug}`, at);
    } else if (ref.startsWith("py:")) {
      const slug = ref.slice(3);
      const ex = pyBySlug.get(slug);
      if (ex && !progress.lessons?.[ref]) add("python", ex.code ? `${ex.code} ${ex.title}` : ex.title, `/practice/python/${slug}`, at);
    } else if (ref.startsWith("cap:") || ref.startsWith("project:")) {
      const slug = ref.slice(ref.indexOf(":") + 1).split("#")[0];
      const p = projectBySlug.get(slug);
      if (p) add("project", p.title, `/projects-lab/${slug}`, at);
    } else if (isLabRef(ref)) {
      add("lab", labRefFallbackTitle(ref), labItemPath(ref), at);
    }
  }

  // Older SQL progress, before the event log: attempted and not solved.
  for (const [n, qp] of Object.entries(progress.questions)) {
    const q = sqlByNumber.get(n);
    if (q && !qp.solvedAt && qp.attempts > 0 && qp.startedAt && !newest.has(`sql:${n}`)) add("sql", `Q${q.number} ${q.title}`, `/questions/${q.slug}`, qp.startedAt);
  }

  if (candidates.length) return candidates.reduce((a, b) => (b.at > a.at ? b : a));
  const r = progress.recent?.[0];
  return r ? { kind: "reading", title: r.title, href: r.path, at: r.at, label: LABEL.reading } : null;
}
