/**
 * PY-013: the hands-on items a note points to. A Python note lists its practice problems (easiest first, at most `limit`);
 * every note lists the guided projects named in its `projects:` front matter. Spark, Airflow, dbt and cloud cannot run in a
 * browser, so for those tracks the honest practice is a project (graded SQL/Python tasks plus a checklist).
 */
export interface PracticeLink {
  kind: "Python problem" | "Project";
  title: string;
  to: string;
  /** Difficulty for a problem, level for a project. */
  meta?: string;
}

const RANK: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };

export function practiceLinks(
  note: { slug: string; projects: string[] },
  projects: { slug: string; title: string; level?: string }[],
  exercises: { slug: string; title: string; topic: string; difficulty: string }[],
  limit = 4,
): PracticeLink[] {
  const problems = exercises
    .filter((e) => e.topic === note.slug)
    .sort((a, b) => (RANK[a.difficulty] ?? 1) - (RANK[b.difficulty] ?? 1) || a.title.localeCompare(b.title))
    .slice(0, limit)
    .map((e): PracticeLink => ({ kind: "Python problem", title: e.title, to: `/practice/python/${e.slug}`, meta: e.difficulty }));
  const guided = note.projects
    .flatMap((s) => projects.find((p) => p.slug === s) ?? [])
    .map((p): PracticeLink => ({ kind: "Project", title: p.title, to: `/projects-lab/${p.slug}`, meta: p.level }));
  return [...problems, ...guided];
}
