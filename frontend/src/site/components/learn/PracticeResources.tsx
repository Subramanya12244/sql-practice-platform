import { useMemo } from "react";
import { Link } from "react-router-dom";
import { HeatBar, RowCount } from "../ledger";
import { LevelMark } from "./shared";
import { projectStatus, type ProjectMeta, type ProjectProgress, type ProjectStatus } from "../../lib/projects";
import type { LearnHubData } from "../../lib/learnLoad";
import type { Progress } from "../../lib/progress";
import type { QuestionSummary } from "../../types";
import { SectionShell } from "./SectionShell";
import "./learn.css";

const LEVEL_RANK: Record<string, number> = { Beginner: 0, Intermediate: 1, Advanced: 2 };
const STATUS_WORD: Partial<Record<ProjectStatus, string>> = { "In progress": "In progress", Submitted: "Submitted", "Under evaluation": "Under evaluation", Completed: "Completed ✓", "Changes requested": "Changes requested", Rejected: "Rejected" };

function PracticeRow({ to, title, meta, children }: { to: string; title: string; meta: string; children?: React.ReactNode }) {
  return (
    <li className="ln-row">
      <Link to={to} className="md:!grid-cols-[minmax(0,1fr)_14rem]">
        <span className="min-w-0"><span className="ln-row__title block">{title}</span><span className="ln-row__sub mt-0.5 block">{meta}</span></span>
        {children ? <span className="block min-w-0 self-center">{children}</span> : <span aria-hidden="true" className="hidden self-center text-right font-mono text-ink-faint md:block">→</span>}
      </Link>
    </li>
  );
}

/** Practice you can do now, with real counts; projects in progress first, then the easiest ones to start. */
export function PracticeProjects({ hub, progress, index, mounted, projectProgress }: {
  hub: LearnHubData; progress: Pick<Progress, "questions" | "lessons">; index: QuestionSummary[]; mounted: boolean; projectProgress: (slug: string) => ProjectProgress;
}) {
  const sqlSolved = index.filter((q) => progress.questions[q.number]?.solvedAt).length;
  const pyPassed = Object.keys(progress.lessons ?? {}).filter((k) => k.startsWith("py:")).length;
  const rows = useMemo(() => hub.projects.map((p) => {
    const tasks = hub.projectTasks.find((t) => t.slug === p.slug)?.tasks ?? [];
    const status = mounted ? projectStatus({ tasks }, projectProgress(p.slug)) : "Not started";
    return { p, status };
  }), [hub.projects, hub.projectTasks, mounted, projectProgress]);
  const active = rows.filter((r) => r.status === "In progress" || r.status === "Submitted" || r.status === "Under evaluation");
  const suggested = rows.filter((r) => r.status === "Not started").sort((a, b) => (LEVEL_RANK[a.p.level] ?? 1) - (LEVEL_RANK[b.p.level] ?? 1) || a.p.minutes - b.p.minutes);
  const featured = [...active, ...suggested].slice(0, 3);
  const completed = rows.filter((r) => r.status === "Completed").length;

  return (
    <SectionShell id="practice-heading" title="Hands-on practice and projects" help="hub-practice" eyebrow={{ table: "practice", column: "solved", type: "int" }}
      note="Everything here runs in your browser and is checked automatically."
      aside={<Link to="/projects-lab" className="text-sm font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">All {hub.counts.projects} projects <span aria-hidden="true">→</span></Link>}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div>
          <ul className="ln-rows">
            <PracticeRow to="/questions" title="SQL practice" meta={`${index.length} graded questions on a real PostgreSQL database`}>
              <HeatBar value={mounted ? sqlSolved : 0} max={index.length || 1} label={`SQL questions solved: ${sqlSolved} of ${index.length}`} />
              <span className="mt-1 block font-mono text-xs text-ink-muted">{mounted ? `${sqlSolved} of ${index.length} solved` : "Your solved count appears here"}</span>
            </PracticeRow>
            <PracticeRow to="/practice/python" title="Python practice" meta={`${hub.counts.exercises} problems checked in your browser`}>
              <HeatBar value={mounted ? pyPassed : 0} max={hub.counts.exercises || 1} label={`Python problems passed: ${pyPassed} of ${hub.counts.exercises}`} />
              <span className="mt-1 block font-mono text-xs text-ink-muted">{mounted ? `${pyPassed} of ${hub.counts.exercises} passed` : "Your passed count appears here"}</span>
            </PracticeRow>
            <PracticeRow to="/scenarios" title="Business scenarios" meta={`${hub.counts.scenarios} realistic problems: write the query, read the answer like an analyst`} />
            <PracticeRow to="/etl-builder" title="Data engineering labs" meta="ETL builder, DAG simulator, schema designer and data quality exercises" />
          </ul>
          <RowCount className="mt-2" count={4} noun="practice area" />
        </div>
        <section aria-labelledby="featured-projects">
          <h3 id="featured-projects" className="font-display text-base font-bold text-ink">Guided projects</h3>
          <p className="mt-0.5 font-mono text-xs text-ink-muted">{mounted ? `${active.length} in progress · ${completed} completed · ${hub.counts.projects} in total` : `${hub.counts.projects} projects, from beginner to advanced`}</p>
          <ul className="ln-rows mt-3">
            {featured.map(({ p, status }) => (
              <li key={p.slug} className="ln-row">
                <Link to={`/projects-lab/${p.slug}`}>
                  <span className="flex items-baseline justify-between gap-3"><span className="ln-row__title min-w-0">{p.title}</span>{mounted && status !== "Not started" && <span className="shrink-0 font-mono text-xs text-ink-muted">{STATUS_WORD[status]}</span>}</span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1"><LevelMark level={p.level} /><span className="ln-row__meta">{p.minutes} min</span><span className="ln-row__meta truncate">{(p as ProjectMeta).technologies.slice(0, 3).join(", ")}</span></span>
                </Link>
              </li>
            ))}
          </ul>
          <RowCount className="mt-2" count={featured.length} noun="project" />
        </section>
      </div>
    </SectionShell>
  );
}

const SHELF: { to: string; label: string; desc: string; count?: (h: LearnHubData) => number }[] = [
  { to: "/notes", label: "Theory notes", desc: "Definitions, examples, common mistakes and interview questions", count: (h) => h.counts.notes },
  { to: "/patterns", label: "Patterns", desc: "Reusable shapes for recurring SQL problems", count: (h) => h.counts.patterns },
  { to: "/mindmaps", label: "Mind maps", desc: "See how concepts connect", count: (h) => h.counts.maps },
  { to: "/concepts", label: "Concept guides", desc: "Short, example-first explanations", count: (h) => h.counts.guides },
  { to: "/cheatsheet", label: "Cheat sheet", desc: "One printable page of SQL syntax" },
  { to: "/shortcuts", label: "Syntax reference", desc: "Searchable, with runnable examples" },
  { to: "/flashcards", label: "Flashcards", desc: "Spaced repetition on what you solved" },
  { to: "/study-notes", label: "Study notes", desc: "Turn solved problems into a PDF guide" },
];

/**
 * Bookmarks the Learn hub counts as "saved" (notes, patterns, maps, problems). Visual Notes favourites share the bookmark list as
 * `vn:<note id>` but are listed on /visual-notes, so they are left out of this count.
 */
export const learnSavedCount = (bookmarks: readonly string[] | undefined): number => (bookmarks ?? []).filter((k) => !k.startsWith("vn:")).length;

export function ResourceShelf({ hub, progress, mounted }: { hub: LearnHubData; progress: Pick<Progress, "read" | "bookmarks">; mounted: boolean }) {
  const read = Object.keys(progress.read ?? {}).length;
  const saved = learnSavedCount(progress.bookmarks);
  return (
    <SectionShell id="resources-heading" title="Learning resources" help="hub-resources" eyebrow={{ table: "resources", column: "count", type: "int" }}
      note="Reference material to read, revise and look things up."
      aside={mounted && (read > 0 || saved > 0) ? <p className="font-mono text-xs text-ink-muted">{read} notes read · {saved} saved</p> : undefined}>
      <ul className="ln-rows grid gap-x-12 md:grid-cols-2">
        {SHELF.map(({ to, label, desc, count }) => (
          <li key={to} className="ln-row">
            <Link to={to}>
              <span className="flex items-baseline justify-between gap-3"><span className="ln-row__title">{label}</span>{count && <span className="ln-fig">{count(hub)}</span>}</span>
              <span className="ln-row__sub">{desc}</span>
            </Link>
          </li>
        ))}
      </ul>
      <RowCount className="mt-2" count={SHELF.length} noun="resource" />
    </SectionShell>
  );
}
