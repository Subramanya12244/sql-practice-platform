import { useMemo, useState, type ReactNode } from "react";
import { usePage } from "../SiteApp";
import { Link } from "react-router-dom";
import { ButtonLink, Container, ErrorState, SegmentedProgress } from "../components/ui";
import { HeatBar, RowCount, RowGutter, Rule, SchemaEyebrow } from "../components/ledger";
import { BookmarkButton } from "../components/LearnUi";
import { LearnHero } from "../components/learn/LearnHero";
import { PathCards, pathProgressLabel } from "../components/learn/PathCards";
import { TopicLibrary, useTopicFilter } from "../components/learn/TopicLibrary";
import { CurriculumRoadmap } from "../components/learn/CurriculumRoadmap";
import { PathWorkspaceStep, WorkspacePracticeBlock } from "../components/learn/WorkspacePractice";
import { PracticeProjects, ResourceShelf } from "../components/learn/PracticeResources";
import { LevelMark, SectionShell, StatusMark, TopicDuration, useLearnModel } from "../components/learn/shared";
import "../components/learn/learn.css";
import { Seo, breadcrumbs, canonical } from "../lib/seo";
import { LEARN_PATHS, hoursLabel, pathById, pathModel, type PathModel } from "../lib/learnPaths";
import { NO_FILTER, SUBJECT_LABEL, topicEyebrow, topicProgress, type Subject, type TopicBundle, type TopicFilter } from "../lib/learnTopics";
import { NOTE_CATEGORIES } from "../lib/learning";
import { dayHref } from "../lib/daily";
import { isDone } from "../lib/dailyProgress";
import { NotFoundPage } from "./NotFoundPage";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const plainLink = "text-ink underline underline-offset-4 hover:text-ink-muted";

// ── /learn ───────────────────────────────────────────────────────────────
export function LearnHubPage() {
  const { hub, ctx, view, mounted } = useLearnModel();
  const { data } = usePage();
  const [filter, setFilter] = useTopicFilter();

  const search = (q: string) => {
    const next: TopicFilter = { ...NO_FILTER, q };
    setFilter(next);
    const el = document.getElementById("topics");
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };

  const jsonLd = [
    breadcrumbs([{ name: "Home", path: "/" }, { name: "Learn", path: "/learn" }]),
    {
      "@context": "https://schema.org", "@type": "ItemList", name: "DataForge learning paths",
      itemListElement: LEARN_PATHS.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.title, url: canonical(`/learn/path/${p.id}`) })),
    },
  ];

  return (
    <Container className="pb-24 pt-8 sm:pt-12">
      <Seo
        title="Learn SQL, Python, Data Analytics and Data Engineering"
        description="Four free learning paths with real lessons and exercises, a searchable topic library, a 180-day curriculum and guided projects. Everything runs in your browser."
        path="/learn"
        jsonLd={jsonLd}
      />
      {!hub || !ctx ? (
        <ErrorState title="The learning hub could not be loaded" onRetry={() => window.location.reload()}>Check your connection and try again. Your progress is not affected.</ErrorState>
      ) : (
        <div>
          <LearnHero hub={hub} view={view} mounted={mounted} onSearch={search} />
          <PathCards ctx={ctx} />
          <TopicLibrary topics={hub.topics} filter={filter} setFilter={setFilter} progress={view.progress} daily={view.state} />
          <CurriculumRoadmap daily={view.state} />
          <PracticeProjects hub={hub} progress={view.progress} index={data.index} mounted={mounted} projectProgress={ctx.projectProgress} />
          <ResourceShelf hub={hub} progress={view.progress} mounted={mounted} />
        </div>
      )}
    </Container>
  );
}

// ── /learn/path/:id ──────────────────────────────────────────────────────
function NextBlock({ m }: { m: PathModel }) {
  const n = m.next;
  if (!n) return null;
  // The button follows the reason text: "You started this lesson..." means Continue, whatever else the learner has done.
  const label = n.kind === "project" ? "Start the final project" : n.resume ? "Continue" : "Start";
  return (
    <div aria-label="Recommended next lesson" role="group" data-help="path-next">
      <Rule weight="heavy" />
      <p className="ln-key mt-3">{n.kind === "project" ? "Next: final project" : "Recommended next lesson"}</p>
      <p className="mt-1 text-xs text-ink-faint">{n.detail}</p>
      <h2 className="ln-serif mt-1 text-[1.75rem] leading-tight text-ink">{n.title}</h2>
      <p className="mt-2 text-xs text-ink-muted">{n.reason}</p>
      <ButtonLink to={n.to} className="mt-4">{label}</ButtonLink>
    </div>
  );
}

function CourseLesson({ l, passed }: { l: { slug: string; title: string; order: number; description: string; exercises: number }; passed: Record<string, string> | undefined }) {
  let done = 0;
  for (let i = 0; i < l.exercises; i++) if (passed?.[`${l.slug}#${i}`]) done++;
  const complete = l.exercises > 0 && done === l.exercises;
  return (
    <li className="ln-row">
      <Link to={`/learn/${l.slug}`} className="md:!grid-cols-[4.5rem_minmax(0,1fr)_11rem]">
        <span className="ln-fig">Lesson {l.order}</span>
        <span className="min-w-0"><span className="ln-row__title block">{l.title}</span><span className="ln-row__sub mt-0.5 block">{l.description}</span></span>
        <span className="block min-w-0">
          <span className={`ln-fig block ${complete ? "!text-success" : ""}`}>{complete && <span aria-hidden="true">✓ </span>}{done}/{l.exercises} exercises</span>
          {l.exercises > 0 && <SegmentedProgress className="mt-1" done={done} total={l.exercises} label={`${l.title}: ${done} of ${l.exercises} exercises passed`} />}
        </span>
      </Link>
    </li>
  );
}

function CourseSection({ m, passed }: { m: PathModel; passed: Record<string, string> | undefined }) {
  const c = m.course;
  if (!c) return null;
  const levels = ["Beginner", "Intermediate", "Advanced"];
  return (
    <SectionShell id="course-heading" title="Quick start: the free SQL course" help="learn-roadmap" eyebrow={{ table: "lessons", column: "exercises", type: "int" }}
      note={<>{plural(c.lessons.length, "lesson")} with {plural(c.totalEx, "graded exercise")}, in order. It starts from SELECT and needs nothing else. {c.doneEx > 0 && `You have passed ${c.doneEx} of ${c.totalEx}.`}</>}>
      {c.doneEx > 0 && <HeatBar value={c.doneEx} max={c.totalEx || 1} label="SQL course exercises passed" className="mb-4 max-w-md" />}
      {levels.map((level) => {
        const group = c.lessons.filter((l) => l.level === level);
        if (!group.length) return null;
        return (
          <div key={level} className="mt-6 first:mt-0">
            <h3 className="mb-2 flex items-baseline gap-3 font-display text-base font-bold text-ink">{level}<span className="ln-fig font-normal">{plural(group.length, "lesson")}</span></h3>
            <ol className="ln-rows">{group.map((l) => <CourseLesson key={l.slug} l={l} passed={passed} />)}</ol>
          </div>
        );
      })}
    </SectionShell>
  );
}

/** One module: a button row that opens its lessons. The day range is the real key. */
function ModuleRow({ s, state }: { s: PathModel["stages"][number]; state: Parameters<typeof isDone>[0] }) {
  const [open, setOpen] = useState(false);
  const first = s.days[0]?.day;
  const last = s.days[s.days.length - 1]?.day;
  const panel = `module-${s.id}`;
  return (
    <li className="border-t border-surface-border">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen((v) => !v)}
        className="grid w-full gap-x-6 gap-y-1 py-4 pr-8 text-left md:grid-cols-[8rem_minmax(0,1fr)_14rem] relative">
        <span className="ln-fig">{first !== undefined ? `Days ${first} to ${last}` : ""}</span>
        <span className="min-w-0"><span className="ln-row__title block">{s.title}</span><span className="ln-row__sub mt-0.5 block">{s.summary}</span></span>
        <span className="flex items-center gap-3"><HeatBar className="flex-1" value={s.done} max={s.days.length} label={`${s.title}: ${s.done} of ${s.days.length} lessons completed`} showValue valueText={`${s.done}/${s.days.length}`} /></span>
        <span aria-hidden="true" className="absolute right-0 top-4 font-mono text-ink-muted">{open ? "−" : "+"}</span>
      </button>
      <div id={panel} hidden={!open}>
        <ol className="pb-3 md:pl-[9.5rem]">
          {s.days.map((d) => {
            const done = isDone(state, d.id);
            return (
              <li key={d.id}>
                <Link to={dayHref(d)} className="flex items-baseline gap-4 border-t border-surface-border py-2 text-sm hover:underline">
                  <RowGutter value={d.day} label="Day" width={3} />
                  <span className="min-w-0 flex-1 truncate text-ink">{d.title}</span>
                  <span className="shrink-0 font-mono text-xs text-ink-faint">{d.minutes} min</span>
                  <span className={`shrink-0 font-mono text-xs ${done ? "text-success" : "text-ink-faint"}`}><span aria-hidden="true">{done ? "✓ " : "○ "}</span>{done ? <><span className="sr-only">Completed</span><span aria-hidden="true">done</span></> : <><span className="sr-only">Not completed</span><span aria-hidden="true">open</span></>}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </li>
  );
}

export function LearnPathPage() {
  const { params, data } = usePage();
  const { hub, ctx, view, mounted } = useLearnModel();
  const def = pathById(params.id ?? "");
  const m = useMemo(() => (def && ctx ? pathModel(def, ctx) : null), [def, ctx]);
  if (!def || !hub || !ctx || !m) return <NotFoundPage />;

  const sqlSolved = data.index.filter((q) => view.progress.questions[q.number]?.solvedAt).length;
  const pyPassed = Object.keys(view.progress.lessons ?? {}).filter((k) => k.startsWith("py:")).length;
  const path = `/learn/path/${def.id}`;
  const jsonLd = [
    breadcrumbs([{ name: "Home", path: "/" }, { name: "Learn", path: "/learn" }, { name: def.title, path }]),
    {
      "@context": "https://schema.org", "@type": "Course", name: def.id === "sql-developer" ? "Learn SQL from scratch" : `${def.title} learning path`,
      description: def.tagline, url: canonical(path), isAccessibleForFree: true,
      provider: { "@type": "Organization", name: "DataForge", sameAs: canonical("/") },
      ...(def.id === "sql-developer" ? { hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "PT10H" }, syllabusSections: hub.lessons.map((l) => ({ "@type": "Syllabus", name: l.title, url: canonical(`/learn/${l.slug}`) })) } : {}),
    },
  ];
  const seoTitle = def.id === "sql-developer" ? "Learn SQL: Free Interactive SQL Course and Path with Exercises" : `${def.title} Learning Path: Lessons, Practice and Final Project`;

  return (
    <Container className="pb-24 pt-8 sm:pt-12">
      <Seo title={seoTitle} description={`${def.tagline} ${m.lessons} lessons, about ${hoursLabel(m.minutes)} planned, notes, practice and a final project.`} path={path} jsonLd={jsonLd} />
      <Link to="/learn" className="font-mono text-xs text-ink-muted underline underline-offset-4 hover:text-ink"><span aria-hidden="true">← </span>All learning paths</Link>

      <header className="ln-hero mt-6">
        <div>
          <SchemaEyebrow table="path" column={def.subject} type={m.levelLabel ? m.levelLabel.toLowerCase() : "path"} />
          <h1 className="ln-title mt-5">{def.title}</h1>
          <p className="mt-6 max-w-2xl text-lead text-ink-muted">{def.tagline}</p>
          <ul className="ln-counts mt-8" aria-label="Path size">
            <li><strong>{m.lessons}</strong> {m.lessons === 1 ? "lesson" : "lessons"}</li>
            <li><strong>{hoursLabel(m.minutes)}</strong> planned{m.done > 0 && `, ${hoursLabel(m.remainingMinutes)} left`}</li>
            {m.levelLabel && <li>{m.levelLabel}</li>}
          </ul>
          <div className="mt-6 max-w-xl">
            <div className="mb-1 flex justify-between font-mono text-xs text-ink-muted"><span>{pathProgressLabel(m)}</span><span className="tabular-nums">{m.percent}%</span></div>
            <HeatBar value={m.done} max={m.lessons || 1} label={`${def.title}: ${pathProgressLabel(m)}`} />
            {m.mastered > 0 && <p className="mt-1.5 text-xs text-ink-muted">{plural(m.mastered, "lesson")} mastered: knowledge check 80% or more, independent exercises passed, revision done.</p>}
          </div>
        </div>
        <NextBlock m={m} />
      </header>

      <SectionShell id="objectives-heading" title="What you will learn" help="path-objectives" eyebrow={{ table: "objectives", column: "text", type: "text" }}>
        <ul className="ln-rows">
          {def.objectives.map((o) => <li key={o} className="ln-row"><p className="py-3 text-[0.9375rem] text-ink-muted"><span aria-hidden="true" className="mr-3 font-mono text-ink">✓</span>{o}</p></li>)}
        </ul>
        <RowCount className="mt-2" count={def.objectives.length} noun="objective" />
      </SectionShell>

      <SectionShell id="prereq-heading" title="Before you start" eyebrow={{ table: "prerequisites", column: "text", type: "text" }}>
        <ul className="ln-rows">
          {def.prerequisites.map((o) => <li key={o} className="ln-row"><p className="py-3 text-[0.9375rem] text-ink-muted">{o}</p></li>)}
        </ul>
        <RowCount className="mt-2" count={def.prerequisites.length} noun="prerequisite" />
        {m.core && (
          <div className="mt-6 max-w-xl">
            <div className="mb-1 flex justify-between font-mono text-xs text-ink-muted"><span>Common core</span><span className="tabular-nums">{m.core.done} of {m.core.total} lessons completed</span></div>
            <HeatBar value={m.core.done} max={m.core.total || 1} label={`Common core: ${m.core.done} of ${m.core.total} lessons completed`} />
            <Link to="/daily/day/1" className={`mt-2 inline-block text-sm font-semibold ${plainLink}`}>Open the common core <span aria-hidden="true">→</span></Link>
          </div>
        )}
      </SectionShell>

      <SectionShell id="modules-heading" title="Modules and lessons" help="path-modules" eyebrow={{ table: "modules", column: "days", type: "int[]" }}
        note={`${plural(m.stages.length, "module")}, in order. Open a module to see its lessons. A lesson counts when you complete it, not when you open it.`}>
        <ol className="border-b border-surface-border">
          {m.stages.map((s) => <ModuleRow key={s.id} s={s} state={view.state} />)}
        </ol>
        <RowCount className="mt-2" count={m.stages.length} noun="module" />
      </SectionShell>

      <CourseSection m={m} passed={view.progress.lessons} />

      <SectionShell id="notes-heading" title="Notes for this path" help="path-notes" eyebrow={{ table: "notes", column: "read", type: "int" }}
        note="Theory you can read alongside the lessons. Marked as read by you.">
        <ul className="ln-rows">
          {m.notes.map((n) => {
            const cat = NOTE_CATEGORIES.find((c) => c.slug === n.category);
            return (
              <li key={n.category} className="ln-row">
                <Link to={cat?.group === "de" ? `/data-engineering#${n.category}` : `/notes#cat-${n.category}`} className="md:!grid-cols-[minmax(0,1fr)_14rem] md:items-center">
                  <span className="ln-row__title">{n.label}</span>
                  <span className="block">
                    <HeatBar value={n.read} max={n.total} label={`${n.label} notes read: ${n.read} of ${n.total}`} />
                    <span className="mt-1 block font-mono text-xs tabular-nums text-ink-muted">{n.read}/{n.total} read</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <RowCount className="mt-2" count={m.notes.length} noun="area" />
        <Link to={`/learn?subject=${def.subject}#topics`} className={`mt-4 inline-block text-sm font-semibold ${plainLink}`}>Browse all {SUBJECT_LABEL[def.subject]} topics <span aria-hidden="true">→</span></Link>
      </SectionShell>

      <SectionShell id="practice-heading" title="Practical exercises" help="path-practice" eyebrow={{ table: "practice", column: "solved", type: "int" }} note="Practice that goes with this path.">
        <div className="mb-4"><PathWorkspaceStep days={m.stages.flatMap((s) => s.days)} daily={view.state} /></div>
        <ul className="ln-rows">
          {def.practice.map((p) => (
            <li key={p.to} className="ln-row">
              <Link to={p.to} className="md:!grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <span className="min-w-0"><span className="ln-row__title block">{p.label}</span><span className="ln-row__sub block">{p.desc}</span></span>
                <span className="ln-fig">
                  {p.to === "/questions" ? (mounted ? `${sqlSolved} of ${data.index.length} solved` : `${data.index.length} questions`) : p.to === "/practice/python" ? (mounted ? `${pyPassed} of ${hub.counts.exercises} passed` : `${hub.counts.exercises} problems`) : p.to === "/scenarios" ? `${hub.counts.scenarios} scenarios` : <span aria-hidden="true">→</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <RowCount className="mt-2" count={def.practice.length} noun="practice area" />
      </SectionShell>

      {m.project && (
        <SectionShell id="project-heading" title="Final project" help="path-project" eyebrow={{ table: "projects", column: "tasks", type: "int" }} note="Apply the whole path to one guided project. Its tasks are checked automatically.">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0 max-w-2xl">
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1"><LevelMark level={m.project.meta.level} /><span className="ln-fig">{m.project.meta.minutes} min</span>{mounted && m.project.status !== "Not started" && <span className="font-mono text-xs text-ink">{m.project.status === "Completed" ? "✓ " : ""}{m.project.status}</span>}</p>
              <h3 className="ln-serif mt-3 text-[1.875rem] leading-tight text-ink">{m.project.meta.title}</h3>
              <p className="mt-2 text-sm text-ink-muted">{m.project.meta.description}</p>
              <p className="mt-2 font-mono text-xs text-ink-faint">{m.project.meta.technologies.join(" · ")}</p>
            </div>
            <ButtonLink to={`/projects-lab/${m.project.meta.slug}`} variant="secondary">Open project <span aria-hidden="true">→</span></ButtonLink>
          </div>
        </SectionShell>
      )}
    </Container>
  );
}

// ── /learn/topic/:slug ───────────────────────────────────────────────────
/** A block of the topic page: a heavy rule, the heading, ruled rows. */
function Block({ id, title, children, help, className = "" }: { id: string; title: string; children: ReactNode; help?: string; className?: string }) {
  return (
    <section aria-labelledby={id} data-help={help} className={className}>
      <Rule weight="heavy" />
      <h2 id={id} className="mt-3 font-display text-xl font-bold text-ink">{title}</h2>
      <div className="mt-3 space-y-5">{children}</div>
    </section>
  );
}

/** A short labelled list of links in two columns, so a topic with many patterns or maps does not become a long scroll. */
function ResourceGroup({ title, items }: { title: string; items: { key: string; to: string; label: string; note?: string }[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="ln-key mb-1">{title} <span className="tabular-nums">({items.length})</span></p>
      {/* minmax(0, 1fr) tracks: a plain 1fr track grows to the truncated title's full width (nowrap), which pushed the page 76 px sideways at 390 px. */}
      <ul className="ln-rows grid grid-cols-[minmax(0,1fr)] gap-x-8 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        {items.map((i) => (
          <li key={i.key} className="ln-row min-w-0">
            <Link to={i.to} className="grid-cols-[minmax(0,1fr)]">
              <span className="flex items-baseline justify-between gap-2"><span className="ln-row__title min-w-0 truncate">{i.label}</span>{i.note && <span className="shrink-0 font-mono text-[11px] text-ink-faint">{i.note}</span>}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowLink({ to, title, sub, aside }: { to: string; title: ReactNode; sub?: ReactNode; aside?: ReactNode }) {
  return (
    <li className="ln-row">
      <Link to={to}>
        <span className="flex items-baseline justify-between gap-3"><span className="ln-row__title min-w-0">{title}</span>{aside ?? <span aria-hidden="true" className="font-mono text-ink-faint">→</span>}</span>
        {sub && <span className="ln-row__sub">{sub}</span>}
      </Link>
    </li>
  );
}

/**
 * The Visual Notes subject overview for a Learn topic. SQL and Data Engineering map one to one; Python topics map to the
 * Pandas or NumPy overview when the topic is that library's note, else to Python. Data Analytics has no subject note.
 */
export function visualSubjectFor(subject: Subject, topicId: string): { id: string; label: string } | null {
  if (subject === "sql") return { id: "sql", label: "SQL" };
  if (subject === "engineering") return { id: "data-engineering", label: "Data Engineering" };
  if (subject !== "python") return null;
  if (/(^|-)pandas($|-)/.test(topicId)) return { id: "pandas", label: "Pandas" };
  if (/(^|-)numpy($|-)/.test(topicId)) return { id: "numpy", label: "NumPy" };
  return { id: "python", label: "Python" };
}

/** Visual notes for a topic: the subject overview plus one problem note per practice problem the topic already lists. */
function VisualNotesBlock({ bundle: b }: { bundle: TopicBundle }) {
  const vs = visualSubjectFor(b.topic.subject, b.topic.id);
  const problems = [
    ...b.questions.map((q) => ({ key: `sql:${q.slug}`, to: `/visual-notes/sql/${q.slug}`, label: `Q${q.number} ${q.title}` })),
    ...b.exercises.map((e) => ({ key: `py:${e.slug}`, to: `/visual-notes/python/${e.slug}`, label: `${e.code} ${e.title}` })),
  ];
  if (!vs && problems.length === 0) return null;
  return (
    <Block id="vnotes-heading" title="Visual notes">
      {vs && <ul className="ln-rows"><RowLink to={`/visual-notes/subject/${vs.id}`} title={`${vs.label} at a glance`} sub="Animated sketchnote of the subject: topics, practice counts and a learning order" /></ul>}
      <ResourceGroup title="Problem notes" items={problems} />
    </Block>
  );
}

export function LearnTopicPage() {
  const { data } = usePage();
  const { view, mounted } = useLearnModel();
  const b = data.learnTopic;
  if (!b) return <NotFoundPage />;
  const t = b.topic;
  const { progress } = view;
  const st = topicProgress({ id: t.id, kind: t.kind, questions: t.questions, days: b.daily.flatMap((d) => d.days) }, progress, view.state);
  const solved = b.questions.filter((q) => progress.questions[q.number]?.solvedAt).length;
  const passed = b.exercises.filter((e) => progress.lessons?.[`py:${e.slug}`]).length;
  const path = `/learn/topic/${t.id}`;
  const parts = [t.kind === "note" ? "the note" : `${plural(b.daily.reduce((s, d) => s + d.lessons, 0), "Daily lesson")}`, b.questions.length + b.exercises.length > 0 && plural(b.questions.length + b.exercises.length, "practice problem"), b.patterns.length > 0 && plural(b.patterns.length, "pattern"), b.maps.length > 0 && plural(b.maps.length, "mind map"), b.projects.length > 0 && plural(b.projects.length, "project")].filter(Boolean);
  const hasLearn = t.kind === "note" || b.guides.length + b.maps.length + b.patterns.length > 0;
  const practiceEmpty = b.questions.length + b.exercises.length === 0;
  const startTo = t.kind === "note" ? `/notes/${t.id}` : b.daily[0]?.href ?? "/daily";

  return (
    <Container className="pb-24 pt-8 sm:pt-12">
      <Seo
        title={`${t.title}: notes, practice and projects`}
        description={`Everything DataForge has on ${t.title} in one place: ${parts.join(", ")}.`}
        path={path}
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Learn", path: "/learn" }, { name: t.title, path }])]}
      />
      <Link to={`/learn?subject=${t.subject}#topics`} className="font-mono text-xs text-ink-muted underline underline-offset-4 hover:text-ink"><span aria-hidden="true">← </span>All {SUBJECT_LABEL[t.subject]} topics</Link>

      <header className="mt-6 max-w-4xl">
        <SchemaEyebrow className="!normal-case">{topicEyebrow(t.subject, t.categoryLabel)}</SchemaEyebrow>
        <h1 className="ln-title mt-4 !text-[clamp(2.25rem,1.4rem+3.4vw,3.75rem)]">{t.title}</h1>
        <p className="mt-4 max-w-2xl text-lead text-ink-muted">{t.description}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <LevelMark level={t.level} /><TopicDuration minutes={t.minutes} />
          {mounted ? <span className="inline-flex items-center gap-3"><StatusMark status={st.status} label={st.label} /><span className="text-xs text-ink-muted">{st.detail}</span></span> : <span className="text-xs text-ink-faint">Progress loads in your browser</span>}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <ButtonLink to={startTo}>{t.kind === "note" ? "Read the note" : "Start the first lesson"}</ButtonLink>
          {t.kind === "note" && <BookmarkButton itemKey={`note:${t.id}`} label="note" />}
        </div>
      </header>

      <div className="mt-16 grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-start">
        <div className="space-y-12">
          {hasLearn && (
            <Block id="learn-heading" title="Learn" help="topic-learn">
              {t.kind === "note" && <ul className="ln-rows"><RowLink to={`/notes/${t.id}`} title={`Theory note: ${t.title}`} sub="Definition, how it works, examples, common mistakes and a quick revision" /></ul>}
              <ResourceGroup title="Concept guides" items={b.guides.map((g) => ({ key: g.slug, to: `/concepts/${g.slug}`, label: g.title }))} />
              <ResourceGroup title="Patterns" items={b.patterns.map((p) => ({ key: p.slug, to: `/patterns/${p.slug}`, label: p.title, note: p.difficulty }))} />
              <ResourceGroup title="Mind maps" items={b.maps.map((mm) => ({ key: mm.slug, to: `/mindmaps/${mm.slug}`, label: mm.title }))} />
            </Block>
          )}

          {t.visual.length > 0 && (
            <Block id="see-heading" title="See it run" help="topic-visual">
              <ul className="ln-rows">{t.visual.map((v) => <RowLink key={v.to} to={v.to} title={v.label} />)}</ul>
              <RowCount count={t.visual.length} noun="visual" />
            </Block>
          )}

          <Block id="practice-heading" title="Practice" help="topic-practice">
            {practiceEmpty ? (
              <div>
                <p className="font-semibold text-ink">No graded practice is linked to this topic yet</p>
                <p className="mt-1 text-sm text-ink-muted">{t.subject === "sql" ? <>Try the <Link to="/questions" className={plainLink}>SQL practice set</Link> or a related topic.</> : t.subject === "python" ? <>Try the <Link to="/practice/python" className={plainLink}>Python practice set</Link> or a related topic.</> : <>The Daily lessons for this topic include exercises, and the <Link to="/projects-lab" className={plainLink}>guided projects</Link> apply it.</>}</p>
                <RowCount className="mt-2" count={0} />
              </div>
            ) : (
              <>
                {b.questions.length > 0 && (
                  <div>
                    <p className="mb-1 flex justify-between font-mono text-xs text-ink-muted"><span className="ln-key">SQL questions</span><span className="tabular-nums">{mounted ? `${solved} of ${b.questions.length} solved` : plural(b.questions.length, "question")}</span></p>
                    <ul className="ln-rows">
                      {b.questions.map((q) => (
                        <RowLink key={q.number} to={`/questions/${q.slug}`} title={<><span className="mr-3 font-mono text-xs font-normal text-ink-faint">Q{q.number}</span>{q.title}</>}
                          aside={<span className="shrink-0 font-mono text-xs text-ink-muted">{progress.questions[q.number]?.solvedAt ? <><span aria-hidden="true">✓ </span><span className="sr-only">Solved, </span></> : <span className="sr-only">Not solved, </span>}{q.difficulty}</span>} />
                      ))}
                    </ul>
                    <RowCount className="mt-1" count={b.questions.length} noun="question" />
                  </div>
                )}
                {b.exercises.length > 0 && (
                  <div>
                    <p className="mb-1 flex justify-between font-mono text-xs text-ink-muted"><span className="ln-key">Python problems</span><span className="tabular-nums">{mounted ? `${passed} of ${b.exercises.length} passed` : plural(b.exercises.length, "problem")}</span></p>
                    <ul className="ln-rows">
                      {b.exercises.map((e) => (
                        <RowLink key={e.slug} to={`/practice/python/${e.slug}`} title={<><span className="mr-3 font-mono text-xs font-normal text-ink-faint">{e.code}</span>{e.title}</>}
                          aside={<span className="shrink-0 font-mono text-xs text-ink-muted">{progress.lessons?.[`py:${e.slug}`] ? <><span aria-hidden="true">✓ </span><span className="sr-only">Passed, </span></> : <span className="sr-only">Not passed, </span>}{e.difficulty}</span>} />
                      ))}
                    </ul>
                    <RowCount className="mt-1" count={b.exercises.length} noun="problem" />
                  </div>
                )}
              </>
            )}
          </Block>

          <VisualNotesBlock bundle={b} />

          <WorkspacePracticeBlock items={b.workspace ?? []} />

          {b.interview && (
            <Block id="interview-heading" title="Interview questions" help="topic-interview">
              <ul className="ln-rows">
                <RowLink to={b.interview.href} title={b.interview.label} />
                {b.interview.sets.map((s) => <RowLink key={s.slug} to={`/interview/${s.slug}`} title={s.title} sub={`${plural(s.shared, "question")} on this topic`} />)}
              </ul>
            </Block>
          )}

          {b.projects.length > 0 && (
            <Block id="projects-heading" title="Projects that use it" help="topic-projects">
              <ul className="ln-rows">{b.projects.map((p) => <RowLink key={p.slug} to={`/projects-lab/${p.slug}`} title={p.title} sub={`${p.level} · ${p.minutes} min`} />)}</ul>
              <RowCount count={b.projects.length} noun="project" />
            </Block>
          )}
        </div>

        <aside className="space-y-12" aria-label="Learning order">
          {(b.prerequisites.length > 0 || b.unlocks.length > 0 || b.related.length > 0) && (
            <Block id="order-heading" title="Learning order" help="topic-order">
              {([["Read first", b.prerequisites], ["Leads to", b.unlocks], ["Related", b.related]] as const).map(([label, refs]) => refs.length > 0 && (
                <div key={label}>
                  <p className="ln-key mb-1">{label}</p>
                  <ul className="ln-rows">
                    {refs.map((r) => (
                      <RowLink key={r.id} to={`/learn/topic/${r.id}`} title={<span className="font-medium"><span aria-hidden="true" className="mr-2 font-mono text-ink-muted">{r.kind === "note" && progress.read?.[r.id] ? "●" : "○"}</span><span className="sr-only">{r.kind === "note" && progress.read?.[r.id] ? "Read: " : "Not read: "}</span>{r.title}</span>} sub={r.level} aside={<span />} />
                    ))}
                  </ul>
                </div>
              ))}
            </Block>
          )}
          {b.daily.length > 0 && (
            <Block id="daily-heading" title="In Daily Learning" help="topic-daily">
              <p className="-mt-1 text-xs text-ink-muted">Phases of the 180-day plan that teach this topic.</p>
              <ul className="ln-rows">
                {b.daily.map((d) => {
                  const done = d.days.filter((id) => isDone(view.state, id)).length;
                  return (
                    <li key={d.id} className="ln-row">
                      <Link to={d.href}>
                        <span className="ln-row__title block">{d.title}</span>
                        <span className="ln-row__meta block">Days {d.firstDay} to {d.lastDay} · {plural(d.lessons, "lesson")} · {hoursLabel(d.minutes)}</span>
                        <HeatBar className="my-1" value={done} max={d.lessons} label={`${d.title}: ${done} of ${d.lessons} lessons completed`} />
                        <span className="ln-row__meta block">{done} of {d.lessons} completed</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <RowCount count={b.daily.length} noun="phase" />
            </Block>
          )}
        </aside>
      </div>
    </Container>
  );
}
