import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, Play, FlaskConical } from "lucide-react";
import { usePage } from "../SiteApp";
import { Markdown } from "../components/Markdown";
import { SampleTable } from "../components/SampleTable";
import { Button, Container, Disclosure, PageHeader, ProgressBar, Skeleton, buttonClass } from "../components/ui";
import { Icon } from "../components/Icon";
import { ProjectFilters, ResultBanner, RuledTabs, StatusChip, TaskRoadmap, ViewToggle, type ProjectsView } from "../components/projects/ProjectUi";
import { ProjectList } from "../components/projects-motion/ProjectList";
import { ProjectPlates, usePlateDrawings } from "../components/projects-motion/ProjectPlates";
import { ProjectPipeline } from "../components/projects-motion/ProjectPipeline";
import { Rule } from "../components/ledger/Rule";
import { RowCount } from "../components/ledger/RowCount";
import { LEVELS, NO_PROJECT_FILTER, filterProjects, isFinished, taskState, isProjectFiltered, libraryTotals, nextTask, projectFilterFromSearch, projectFilterToSearch, statusGroup, summarise, technologyOptions, type Level, type ProjectFilter, type ProjectProgressSummary, type ProjectTasks, type StatusGroup, type TaskRef, type TaskState } from "../lib/projectsLab";
import { useUrlFilter } from "../lib/useUrlFilter";
import { Seo, breadcrumbs, canonical } from "../lib/seo";
import { registerDataset, runQuery } from "../lib/browserDb";
import { runPython } from "../lib/pyRunner";
import { runPythonTask, runSqlTask, type DecisionTask, type Task, type TaskResult, type PythonTask } from "../lib/tasks";
import { COMPLETION_RULE, ensureProjectDataset, getProjectProgress, isRedactedTask, isRepoUrl, isSelfChecked, labDatasetSlug, loadFullProject, projectOutline, projectStatus, saveProjectProgress, withTaskResult, type Project, type ProjectProgress } from "../lib/projects";
import type { ExecuteResult } from "../../types";
import { track } from "../lib/activity";
import { projectPassAssisted, projectTaskRef, recordProjectCheck, recordProjectReveal } from "../lib/lab/record";
import { useProgress } from "../lib/progress";
import { ProjectCelebration } from "../components/ProjectCelebration";
import { PythonWorkspace } from "../components/PythonWorkspace";
import { HelpTooltip } from "../help/HelpTooltip";
import { LinkedExerciseList } from "../components/learn/WorkspacePractice";
import { exercisesForTask } from "../lib/workspaceLinks";

const CodeEditor = lazy(() => import("../components/CodeEditor"));

/** The address of the library: the filter (?q=&level=&tech=&status=) plus the layout (?view=plates; the list is the default and has no parameter). */
type LabUrl = ProjectFilter & { view: ProjectsView };
const NO_LAB_URL: LabUrl = { ...NO_PROJECT_FILTER, view: "list" };
const labFromSearch = (search: string): LabUrl => ({ ...projectFilterFromSearch(search), view: new URLSearchParams(search).get("view") === "plates" ? "plates" : "list" });
const labToSearch = (s: LabUrl): string => {
  const base = projectFilterToSearch(s);
  return s.view === "plates" ? (base ? `${base}&view=plates` : "?view=plates") : base;
};

export function ProjectsIndexPage() {
  const { data } = usePage();
  const all = data.projects ?? [];
  const lists = (data.projectTasks ?? []) as unknown as ProjectTasks[];
  const [summaries, setSummaries] = useState<Record<string, ProjectProgressSummary>>({});
  const [stateMap, setStateMap] = useState<Record<string, TaskState[]>>({});
  const [mine, setMine] = useState(false);
  const [lab, setLab] = useUrlFilter(NO_LAB_URL, labFromSearch, labToSearch);
  const filter: ProjectFilter = lab;
  const setFilter = (f: ProjectFilter) => setLab({ ...f, view: lab.view });
  const view = lab.view;
  // Progress lives in this browser, so it is read after mount: the prerendered page is the neutral library.
  useEffect(() => {
    const progressOf = Object.fromEntries(lists.map((l) => [l.slug, getProjectProgress(l.slug)]));
    setSummaries(Object.fromEntries(lists.map((l) => [l.slug, summarise(l.tasks, progressOf[l.slug], projectStatus({ tasks: l.tasks as never }, progressOf[l.slug]))])));
    setStateMap(Object.fromEntries(lists.map((l) => [l.slug, l.tasks.map((t) => taskState(t, progressOf[l.slug]))])));
  }, [data.projectTasks]); // eslint-disable-line react-hooks/exhaustive-deps
  // The plates draw each project's own diagram; its Markdown is fetched only once the plates are asked for.
  const drawings = usePlateDrawings(view === "plates");

  const groupOf = (slug: string): StatusGroup => statusGroup(summaries[slug]?.status ?? "Not started");
  const done = all.filter((p) => groupOf(p.slug) === "completed").length;
  const active = all.filter((p) => groupOf(p.slug) === "in-progress").length;
  const techs = useMemo(() => technologyOptions(all), [all]);
  const totals = useMemo(() => libraryTotals(all), [all]);
  const levelCounts = Object.fromEntries(LEVELS.map((l) => [l, all.filter((p) => p.level === l).length])) as Record<Level, number>;
  const statusCounts: Record<StatusGroup, number> = { "not-started": all.length - active - done, "in-progress": active, completed: done };
  const tasksOf = (slug: string): TaskRef[] => lists.find((l) => l.slug === slug)?.tasks ?? [];
  // A project's number is its place in the whole library (levels in order), so Plate 07 stays Plate 07 whatever the filter.
  const numbers = useMemo(() => new Map(all.map((p, i) => [p.slug, i + 1])), [all]);
  const numberOf = (slug: string) => numbers.get(slug) ?? 0;
  const pool = mine ? all.filter((p) => groupOf(p.slug) !== "not-started") : all;
  const shown = filterProjects(pool, groupOf, filter);
  const filtered = isProjectFiltered(filter);

  return (
    <Container>
      <Seo
        title="Data Engineering Projects — ETL, Warehousing, Airflow, Spark, dbt"
        description="Hands-on data engineering projects with automated checks: ETL to PostgreSQL, data cleaning, star schemas, incremental loads, validation, Airflow, PySpark and dbt."
        path="/projects-lab"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Projects lab", path: "/projects-lab" }])]}
      />
      <PageHeader
        eyebrow="Projects"
        title="Projects lab"
        intro="Build real pipelines step by step. SQL steps are checked against a real PostgreSQL database and Python steps run tests in a sandbox — a project is only Completed when its checks pass."
      />
      <section data-help="projects-stats" aria-label="Library totals" className="mb-10">
        <Rule weight="heavy" />
        <dl className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-4 pt-3 sm:gap-x-8">
          <div><dt className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">Projects</dt><dd className="mt-1 font-mono text-figure tabular-nums leading-none text-ink">{totals.projects}</dd><dd className="mt-1.5 font-mono text-xs text-ink-muted">{totals.tasks} tasks · {totals.automated} auto-checked · {totals.decisions} design decisions</dd></div>
          <div><dt className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">In progress</dt><dd className="mt-1 font-mono text-figure tabular-nums leading-none text-ink">{active}</dd><dd className="mt-1.5 text-xs text-ink-muted">Started, not yet completed</dd></div>
          <div><dt className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">Completed</dt><dd className="mt-1 font-mono text-figure tabular-nums leading-none text-ink">{done}</dd><dd className="mt-1.5 text-xs text-ink-muted">All checks passed or approved</dd></div>
        </dl>
      </section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div data-help="projects-tabs">
          <RuledTabs label="Projects view" value={mine ? "mine" : "all"} onChange={(v) => setMine(v === "mine")} tabs={[{ id: "all", label: "Project library" }, { id: "mine", label: `My projects${active + done ? ` (${active + done})` : ""}` }]} />
        </div>
        <ViewToggle view={view} setView={(v) => setLab({ ...lab, view: v })} />
      </div>
      <ProjectFilters filter={filter} setFilter={setFilter} techs={techs} levelCounts={levelCounts} statusCounts={statusCounts} shown={shown.length} total={pool.length} />
      {mine && !pool.length && (
        <div className="mb-10 border-b border-surface-border pb-6">
          <p className="font-semibold text-ink">No projects started yet</p>
          <p className="mt-1 max-w-md text-sm text-ink-muted">Start any task in a project and it shows up here with its progress.</p>
          <div className="mt-4"><Button variant="secondary" onClick={() => setMine(false)}>Browse the library</Button></div>
          <RowCount count={0} noun="project" className="mt-4" />
        </div>
      )}
      {!shown.length && pool.length > 0 && (
        <div className="mb-10 border-b border-surface-border pb-6">
          <p className="font-semibold text-ink">No projects match these filters</p>
          <p className="mt-1 max-w-md text-sm text-ink-muted">Try a shorter search, another technology or level, or remove the status filter.</p>
          <div className="mt-4"><Button variant="secondary" onClick={() => setFilter(NO_PROJECT_FILTER)}>Clear filters</Button></div>
          <RowCount count={0} noun="project" className="mt-4" />
        </div>
      )}
      {LEVELS.map((level) => {
        const group = shown.filter((p) => p.level === level);
        if (!group.length) return null;
        const common = { level, label: level, projects: group, numberOf, tasksOf, summaries, stateMap };
        return view === "plates" ? <ProjectPlates key={level} {...common} drawings={drawings} /> : <ProjectList key={level} {...common} />;
      })}
      {filtered && shown.length > 0 && <p className="sr-only">Filters are applied.</p>}
    </Container>
  );
}

function TaskPanel({ task, taskNo, project, progress, onChange, mounted, next, fullTask, loadedTask, events }: {
  task: Task;
  /** The full task (solution, hidden tests, decision answer), fetched on demand: the page data carries a redacted copy (E-01). */
  fullTask: () => Promise<Task>;
  /** The full task once the project has been fetched, or null. */
  loadedTask: Task | null;
  /** The learner's event log, to show whether a pass was assisted. */
  events: ReturnType<typeof useProgress>["events"];
  /** Position in the project, shown as 01, 02 ... and matching the task roadmap. */
  taskNo: number;
  project: Project;
  progress: ProjectProgress;
  onChange: (p: ProjectProgress) => void;
  mounted: boolean;
  /** The task to do after this one, offered on a pass. */
  next?: TaskRef | null;
}) {
  const saved = progress.tasks[task.id];
  const [code, setCode] = useState(saved?.code ?? ("starter" in task ? task.starter : ""));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TaskResult | null>(saved ? { ok: saved.passed, message: saved.message ?? (saved.passed ? "Check passed." : "") } : null);
  const [preview, setPreview] = useState<ExecuteResult | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  // A result read back from storage is shown as it was; only one that arrives while you are here animates.
  const [fresh, setFresh] = useState(false);

  const capstone = Boolean(labDatasetSlug(project.dataset));
  /** `submitted`: the code that was graded (the Python workspace passes its own solution.py; SQL uses this panel's editor). */
  const record = (r: TaskResult, submitted: string = code, kind?: string) => {
    if (r.phase) return; // Python did not start, or was stopped: not an attempt (see withTaskResult)
    setFresh(true);
    setResult(r);
    onChange(withTaskResult(progress, task.id, r, submitted, new Date().toISOString()));
    // Learner-model evidence for every project (E-07): cap:<slug>#<task> for capstones, project:<slug>#<task> for the others.
    recordProjectCheck(project.slug, task.id, { ...r, kind }, capstone);
  };

  const passedNow = Boolean(result?.ok || saved?.passed);
  // A reveal is evidence for every project (Phase 6 review I1, E-07): a later pass is assisted.
  const onReveal = () => { recordProjectReveal(project.slug, task.id, capstone); };
  const assisted = Boolean(saved?.passed) && projectPassAssisted(events, projectTaskRef(project.slug, task.id, capstone), saved?.at);
  const solutionOf = async () => { const t = await fullTask(); return "solution" in t ? t.solution : ""; };
  // A Python task needs its hidden tests to grade: fetch the full task once the panel is on screen (E-01).
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (task.type !== "python" || !isRedactedTask(task)) return;
    const el = panelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { void fullTask().catch(() => undefined); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); void fullTask().catch(() => undefined); }
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [task, fullTask]);

  // A lab dataset (Phase 6 capstones, `ds-<slug>`) is registered on first use; other datasets resolve at once.
  const sqlOn = async (sql: string) => { await ensureProjectDataset(project.dataset); return runQuery(sql, project.dataset); };
  async function check() {
    setBusy(true);
    try {
      if (task.type === "sql") record(await runSqlTask(task, code, sqlOn));
      else if (task.type === "python") {
        const r = await runPythonTask(task, code, runPython);
        if (r.phase) { setOutput(r.output ?? r.message); return; } // a start failure or Stop is never recorded as an attempt
        setOutput(r.output ?? null);
        record(r);
      }
    } finally {
      setBusy(false);
    }
  }
  async function run() {
    setBusy(true);
    try {
      if (task.type === "sql") setPreview(await sqlOn(code));
      else if (task.type === "python") {
        const r = await runPython(code);
        setOutput([r.stdout, r.error].filter(Boolean).join("\n") || "(no output)");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section ref={panelRef} className={`my-8 scroll-mt-20 border-l-[3px] pl-4 transition-colors duration-base ${result ? (result.ok ? "border-success" : "border-danger") : "border-surface-border"}`} aria-labelledby={`task-${task.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-surface-border pt-3">
        <h3 id={`task-${task.id}`} className="flex items-baseline gap-2.5 text-lg font-semibold text-ink">
          <span className="font-mono text-xs font-medium tabular-nums text-ink-faint">{String(taskNo).padStart(2, "0")}</span>
          {task.title}
          {result?.ok && <Icon icon={CheckCircle2} size="button" className="self-center text-success" label={assisted ? "Passed (assisted)" : "Passed"} />}
          {result?.ok && assisted && <span className="self-center font-mono text-[11px] font-normal uppercase tracking-wider text-ink-faint" title="Passed after the solution was shown, or after a wrong answer">assisted</span>}
        </h3>
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">{task.type === "sql" ? `SQL · ${labDatasetSlug(project.dataset) ?? project.dataset}` : task.type === "python" ? "Python" : task.type === "decision" ? "Design decision" : "Manual step"}</span>
      </div>
      <Markdown source={task.instructions} className="mt-2 text-sm" />
      {(task.type === "sql" || task.type === "python") && <LinkedExerciseList items={exercisesForTask(project.slug, task.id)} />}
      {task.type === "decision" ? (
        <DecisionBlock task={task} resolve={async () => (await fullTask()) as DecisionTask} result={result} onAnswer={(ok) => record({ ok, message: ok ? "Good choice." : "Not the best fit here: read why below." }, "", "decision")} />
      ) : task.type === "checklist" ? (
        <ul className="mt-2 space-y-1 text-sm">
          {task.items.map((item, i) => (
            <li key={i}>
              <label className="flex items-start gap-2 text-ink">
                <input type="checkbox" className="mt-1" checked={Boolean(progress.checklist[task.id]?.[i])} onChange={(e) => {
                  const ticks = [...(progress.checklist[task.id] ?? task.items.map(() => false))];
                  ticks[i] = e.target.checked;
                  onChange({ ...progress, checklist: { ...progress.checklist, [task.id]: ticks } });
                }} />
                <span><Markdown source={item} /></span>
              </label>
            </li>
          ))}
          <li className="text-xs text-ink-faint">Manual steps can't be verified in the browser. Tick every box to count them as done; a reviewer can still ask for changes.</li>
        </ul>
      ) : task.type === "python" ? (
        <div className="mt-3">
          <PythonWorkspace
            slug={`proj-${project.slug}-${task.id}`}
            title={task.title}
            task={(loadedTask ?? task) as PythonTask}
            mode="project"
            height={380}
            onCheckResult={(r, submitted) => {
              record({ ok: r.ok, message: r.message }, submitted);
              if (r.output) setOutput(r.output);
            }}
          />
          {result && <ResultBanner ok={result.ok} message={result.message} fresh={fresh} nextTitle={next?.title} nextHref={next ? `#task-${next.id}` : undefined} />}
          <SolutionReveal className="mt-2 text-xs text-ink-faint" lang="python" solution={task.solution} load={solutionOf} passed={passedNow} onReveal={onReveal} />
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {mounted ? (
            <Suspense fallback={<Skeleton className="h-[200px]" />}>
              <CodeEditor value={code} onChange={setCode} onRun={check} height={200} label={task.title} language={task.type} />
            </Suspense>
          ) : <Skeleton className="h-[200px]" />}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={run} disabled={busy}><Icon icon={Play} size="button" /> Run</Button>
            <Button size="sm" onClick={check} disabled={busy} aria-busy={busy}>
              {busy ? <Icon icon={Loader2} size="button" className="animate-spin" /> : <Icon icon={FlaskConical} size="button" />} Check
            </Button>
            <span className="hidden items-center self-center text-xs text-ink-faint sm:inline-flex">Ctrl or ⌘ + Enter checks your answer</span>
            <SolutionReveal className="basis-full text-xs text-ink-faint" lang="sql" solution={"solution" in task ? task.solution : ""} load={solutionOf} passed={passedNow} onReveal={onReveal} />
          </div>
          {result && <ResultBanner ok={result.ok} message={result.message} fresh={fresh} nextTitle={next?.title} nextHref={next ? `#task-${next.id}` : undefined} />}
          {preview && (preview.success ? <SampleTable caption={`Result of the last statement (${preview.row_count ?? preview.rows.length} rows; rolled back)`} columns={preview.columns} rows={preview.rows} /> : <p className="text-sm text-danger">{preview.message}</p>)}
          {output && <pre tabIndex={0} className="max-h-48 overflow-auto border border-surface-border bg-surface-soft p-2 font-mono text-xs text-ink">{output}</pre>}
        </div>
      )}
    </section>
  );
}

/**
 * "Show a solution" (Phase 6 review I1, E-01): the reference is not in the server HTML, the page data or the DOM until asked for.
 * The page data carries a redacted task, so the solution is fetched (`load`) when the learner opens it; a full task (tests, or a
 * client navigation) shows it at once. While the task is not passed the learner confirms first. `onReveal` runs once, when it
 * opens, and records a `reveal` event for every project, so a later pass counts as assisted.
 */
function SolutionReveal({ solution, load, lang, passed, onReveal, className }: { solution: string; load: () => Promise<string>; lang: "sql" | "python"; passed: boolean; onReveal: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(solution || null);
  const [failed, setFailed] = useState(false);
  if (!open) {
    return (
      <div className={className}>
        <button type="button" className="cursor-pointer py-1.5 underline-offset-2 hover:underline" onClick={() => {
          if (!passed && !confirm("Show the reference solution? Try the task yourself first. A pass after looking counts as assisted.")) return;
          onReveal();
          setOpen(true);
          if (!text) load().then((t) => setText(t || null), () => setFailed(true));
        }}>Show a solution</button>
      </div>
    );
  }
  return (
    <div className={className}>
      <p className="py-1.5">Reference solution</p>
      {text ? <Markdown source={"```" + lang + "-syntax\n" + text + "\n```"} />
        : failed ? <p role="alert" className="text-danger">The solution could not be loaded. Check your connection and reload the page.</p>
          : <p role="status">Loading the solution…</p>}
    </div>
  );
}

/** E-18: "What this project shows" and "Completion criteria", derived from the project's own tasks (`projectOutline`). */
function ProjectOutlineBlock({ project }: { project: Project }) {
  const o = projectOutline(project);
  const ds = labDatasetSlug(project.dataset) ?? project.dataset;
  const ticks = o.checklists.reduce((n, c) => n + c.items, 0);
  const group = (label: string, titles: string[]) => titles.length > 0 && (
    <li><span className="font-semibold text-ink">{label}:</span> {titles.join("; ")}</li>
  );
  return (
    <section className="mt-6 grid max-w-4xl gap-6 border-b border-surface-border pb-5 md:grid-cols-2" aria-label="Project outline" data-testid="project-outline">
      <div>
        <h2 className="font-display text-lg font-bold text-ink">What this project shows</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-muted">
          {o.technologies.length > 0 && <li><span className="font-semibold text-ink">Technologies:</span> {o.technologies.join(", ")}</li>}
          {group(`SQL on ${ds}`, o.sql)}
          {group("Python", o.python)}
          {group("Design choices", o.decisions)}
          {group("Hands-on steps", o.checklists.map((c) => c.title))}
        </ul>
      </div>
      <div>
        <h2 className="font-display text-lg font-bold text-ink">Completion criteria</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-muted">
          {o.sql.length > 0 && <li>Pass all {o.sql.length} SQL check{o.sql.length === 1 ? "" : "s"}: your SQL runs on the {ds} data in your browser, then a check query tests what it produced.</li>}
          {o.python.length > 0 && <li>Pass all {o.python.length} Python check{o.python.length === 1 ? "" : "s"}: your code runs against the task's tests in your browser.</li>}
          {o.decisions.length > 0 && <li>Pick the right option in all {o.decisions.length} design decision{o.decisions.length === 1 ? "" : "s"}.</li>}
          {o.checklists.length > 0 && <li>Tick all {ticks} box{ticks === 1 ? "" : "es"} in {o.checklists.length} hands-on step{o.checklists.length === 1 ? "" : "s"}. These are self-checked: nothing verifies them, and the portfolio says so.</li>}
          <li>A reviewer's decision on a submission takes precedence.</li>
        </ul>
      </div>
    </section>
  );
}

export function ProjectPage() {
  const { data } = usePage();
  const project = data.project!;
  const path = `/projects-lab/${project.slug}`;
  const [mounted, setMounted] = useState(false);
  const [progress, setProgress] = useState<ProjectProgress>({ tasks: {}, checklist: {} });
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { events } = useProgress();
  // E-01: the page data holds a redacted copy; the full project (one Markdown chunk) is fetched on the first check, answer or reveal.
  const [full, setFull] = useState<Project | null>(null);
  const fullLoad = useRef<Promise<Project> | null>(null);
  useEffect(() => { fullLoad.current = null; setFull(null); }, [project.slug]);
  const getFull = useCallback((): Promise<Project> => {
    if (!project.tasks.some(isRedactedTask)) return Promise.resolve(project);
    fullLoad.current ??= loadFullProject(project.slug).then((p) => {
      if (!p) throw new Error(`Project ${project.slug} not found`);
      setFull(p);
      return p;
    });
    fullLoad.current.catch(() => { fullLoad.current = null; }); // a failed fetch can be retried
    return fullLoad.current;
  }, [project]);
  const fullTaskOf = useCallback((id: string) => async (): Promise<Task> => {
    const p = await getFull();
    const t = p.tasks.find((x) => x.id === id);
    if (!t) throw new Error(`Task ${id} not found`);
    return t;
  }, [getFull]);

  useEffect(() => {
    if (labDatasetSlug(project.dataset)) void ensureProjectDataset(project.dataset).catch(() => undefined); // retried on Run/Check
    else if (project.dataset !== "northwind") registerDataset({ id: project.dataset, url: `/data/datasets/${project.dataset}.sql` });
    const p = getProjectProgress(project.slug);
    setProgress(p);
    setUrl(p.submission?.url ?? "");
    setNotes(p.submission?.notes ?? "");
    setMounted(true);
  }, [project.slug, project.dataset]);

  const update = (p: ProjectProgress, submitted = false) => {
    const before = projectStatus(project, progress);
    const after = projectStatus(project, p);
    if (before === "Not started" && after !== "Not started") track("project_started", project.slug);
    if (after === "Completed" && before !== "Completed") track("project_completed", project.slug);
    setProgress(p);
    saveProjectProgress(project.slug, p, submitted);
  };
  const status = projectStatus(project, progress);
  // E-06: "automated checks" are the tasks graded by running code; design decisions are counted on their own.
  const automated = project.tasks.filter((t) => t.type === "sql" || t.type === "python");
  const passed = automated.filter((t) => progress.tasks[t.id]?.passed).length;
  const decisions = project.tasks.filter((t) => t.type === "decision");
  const decided = decisions.filter((t) => progress.tasks[t.id]?.passed).length;
  const manualCount = project.tasks.filter((t) => t.type === "checklist").length;
  const parts = useMemo(() => project.body.split(/<!--task:([^>]+)-->/), [project.body]);
  const taskRefs: TaskRef[] = useMemo(() => project.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title })), [project.tasks]);
  const upNext = nextTask(taskRefs, progress);
  const finished = taskRefs.filter((t) => isFinished(taskState(t, progress))).length;
  /** The first task after this one that is not finished yet, offered when this one passes. */
  const after = (id: string): TaskRef | null => {
    const i = taskRefs.findIndex((t) => t.id === id);
    return taskRefs.slice(i + 1).find((t) => !isFinished(taskState(t, progress))) ?? null;
  };
  const prereqs = project.prerequisites.map((s) => data.notes?.find((n) => n.slug === s)).filter((x) => x !== undefined);

  function submit() {
    if (url && !isRepoUrl(url)) return setErr("Use an https link to a GitHub, GitLab or Bitbucket repository.");
    setErr(null);
    update({ ...progress, submission: { url: url || undefined, notes: notes.trim() || undefined, at: new Date().toISOString() } }, true);
  }

  return (
    <Container className="pt-6">
      <Seo
        title={`${project.title} — Data Engineering Project`}
        description={project.description}
        path={path}
        type="article"
        jsonLd={[
          breadcrumbs([{ name: "Home", path: "/" }, { name: "Projects lab", path: "/projects-lab" }, { name: project.title, path }]),
          { "@context": "https://schema.org", "@type": "LearningResource", name: project.title, description: project.description, url: canonical(path), learningResourceType: "Project", educationalLevel: project.level, teaches: project.technologies },
        ]}
      />
      <nav aria-label="Breadcrumb" className="font-mono text-xs text-ink-faint"><Link to="/projects-lab" className="underline-offset-4 transition-colors duration-fast hover:text-ink hover:underline">Projects lab</Link></nav>
      <header className="mt-4">
        <Rule weight="heavy" />
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-3 font-mono text-xs text-ink-muted">
          <span>{project.level} · about {Math.round(project.minutes / 60 * 10) / 10} h · {project.tasks.length} tasks</span>
          <StatusChip s={status} />
        </div>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h1 className="min-w-0 font-serif text-h1 text-ink">{project.title}</h1>
          {/* E-19: export this project's README and passing code (the export page pre-selects it); /study-notes stays in the nav. */}
          <Link to={`/portfolio/export?project=${project.slug}`} className={buttonClass("secondary", "sm", "shrink-0")} title="Export this project's README and your passing code" data-testid="project-export">Export this project (README)</Link>
        </div>
        <p className="mt-2 max-w-3xl text-ink-muted">{project.description}</p>
        <p className="mt-2 font-mono text-xs text-ink-muted">
          {project.technologies.join(" · ")} · dataset <Link to={labDatasetSlug(project.dataset) ? `/datasets/${labDatasetSlug(project.dataset)}` : `/playground?db=${project.dataset}`} className="text-ink underline underline-offset-2 hover:decoration-2">{labDatasetSlug(project.dataset) ?? project.dataset}</Link>
          {prereqs.length > 0 && <> · before you start: {prereqs.map((n, i) => <span key={n.slug}><Link to={`/notes/${n.slug}`} className="text-ink underline underline-offset-2 hover:decoration-2">{n.title}</Link>{i < prereqs.length - 1 ? ", " : ""}</span>)}</>}
        </p>
      </header>
      <div data-help="project-progress" className="mt-5">
        <ProgressBar value={passed} max={automated.length || 1} label={`${passed} of ${automated.length} automated checks passed`} tone={status === "Completed" ? "success" : "accent"} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-ink-muted">
          <strong className="font-mono text-ink">{passed}/{automated.length}</strong> automated checks passed <HelpTooltip id="validation-check" label="How are my answers graded automatically?" /> ·{" "}
          {decisions.length > 0 && <><strong className="font-mono text-ink">{decided}/{decisions.length}</strong> design decisions ·{" "}</>}
          <strong className="font-mono text-ink">{manualCount}</strong> manual review requirements
        </span>
        {upNext && passed > 0 && passed < automated.length && (
          <a href={`#task-${upNext.id}`} className={buttonClass("primary", "sm")}>
            Resume task: {upNext.title} <span aria-hidden="true">↓</span>
          </a>
        )}
      </div>

      <Disclosure defaultOpen className="mt-5 !border-surface-border" header={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-ink">Task roadmap</span>
          <span className="font-mono text-xs text-ink-muted tabular-nums">{finished} of {project.tasks.length} steps done{upNext ? ` · next: ${upNext.title}` : ""}</span>
        </span>
      }>
        <TaskRoadmap tasks={taskRefs} progress={progress} nextId={upNext?.id} />
      </Disclosure>

      <div data-help="project-flow" className="mt-6 border-y border-surface-border py-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">Pipeline architecture and validation flow</p>
        <p className="mt-2 font-mono text-xs text-ink">
          <span className="whitespace-nowrap">Dataset: {labDatasetSlug(project.dataset) ?? project.dataset}</span> <span className="text-ink-faint">→</span>{" "}
          <span className="whitespace-nowrap font-semibold">{project.technologies.slice(0, 2).join(" + ")} pipeline</span> <span className="text-ink-faint">→</span>{" "}
          <span className="whitespace-nowrap">{automated.length} automated checks</span> <span className="text-ink-faint">→</span>{" "}
          <span className="whitespace-nowrap">Production deliverable</span>
        </p>
      </div>

      <ProjectPipeline project={project} progress={progress} />

      <ProjectOutlineBlock project={project} />

      {mounted && (
        <ProjectCelebration
          projectSlug={project.slug}
          projectTitle={project.title}
          completed={status === "Completed"}
          passedCount={passed}
          totalCount={automated.length}
        />
      )}

      <article data-help="project-tasks" className="mt-6 max-w-4xl">
        {parts.map((part, i) =>
          i % 2 === 0 ? (
            <Markdown key={i} source={part} />
          ) : (
            (() => {
              const task = project.tasks.find((t) => t.id === part);
              // Remount once saved progress has loaded: the panel seeds its result and code from it on first render.
              return task ? <TaskPanel key={`${part}:${mounted}`} task={task} taskNo={project.tasks.indexOf(task) + 1} project={project} progress={progress} onChange={update} mounted={mounted} next={after(task.id)} fullTask={fullTaskOf(task.id)} loadedTask={full?.tasks.find((x) => x.id === task.id) ?? null} events={events} /> : null;
            })()
          ),
        )}
      </article>

      <section data-help="project-submit" className="mt-12 max-w-4xl" aria-labelledby="submit">
        <Rule weight="heavy" />
        <h2 id="submit" className="pt-3 font-serif text-3xl leading-none text-ink">Submit your project</h2>
        <p className="mt-2 text-sm text-ink-muted">
          {isSelfChecked(project, progress)
            ? "Every automated check passes and every checklist box is ticked, so this project is complete (self-checked)."
            : status === "Completed"
              ? "This project is complete."
              : "Submitting records your work."}{" "}
          {COMPLETION_RULE}
        </p>
        <label className="mt-4 block text-sm text-ink">
          Repository link (optional)
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/you/project" className="mt-1 w-full border border-[color:var(--color-border-strong)] bg-surface px-3 py-2 text-sm placeholder:text-ink-faint" />
        </label>
        <label className="mt-3 block text-sm text-ink">
          Notes (optional)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} className="mt-1 w-full border border-[color:var(--color-border-strong)] bg-surface px-3 py-2 text-sm" />
        </label>
        {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
        <Button className="mt-4" onClick={submit}>{progress.submission ? "Update submission" : "Submit"}</Button>
        {progress.submission && <p className="mt-2 font-mono text-xs text-ink-faint">Submitted {new Date(progress.submission.at).toLocaleString()}.</p>}
        {progress.submission?.review?.comment && (
          <p className="mt-2 border-l-[3px] border-[color:var(--color-border-strong)] px-3 py-2 text-sm text-ink">
            <span className="font-semibold">Reviewer ({progress.submission.review.status}):</span> {progress.submission.review.comment}
          </p>
        )}
      </section>
    </Container>
  );
}

/**
 * Pick one option; after answering, every option shows why it is or isn't the right call. The page data has no answer (E-01), so
 * the full task is fetched on the first pick. Every pick is recorded; a right answer after a wrong one is a pass marked assisted
 * (E-06), read from the event log.
 */
function DecisionBlock({ task, resolve, result, onAnswer }: { task: DecisionTask; resolve: () => Promise<DecisionTask>; result: { ok: boolean } | null | undefined; onAnswer: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [graded, setGraded] = useState<DecisionTask | null>(isRedactedTask(task) ? null : task);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const answered = picked !== null && graded !== null;
  async function pick(i: number) {
    setFailed(false);
    let full = graded;
    if (!full) {
      setBusy(true);
      try { full = await resolve(); setGraded(full); } catch { setFailed(true); return; } finally { setBusy(false); }
    }
    setPicked(i);
    onAnswer(i === full.answer);
  }
  return (
    <div className="mt-3 space-y-2">
      <fieldset className="space-y-1.5" disabled={answered || busy} aria-busy={busy}>
        <legend className="sr-only">{task.title}</legend>
        {task.options.map((o, i) => {
          const right = answered && i === graded!.answer;
          const tone = !answered ? "border-surface-border hover:border-[color:var(--color-border-strong)]" : right ? "border-success bg-success-dim" : i === picked ? "border-danger bg-danger-dim" : "border-surface-border opacity-80";
          return (
            <label key={i} className={`block border-l-[3px] p-2.5 text-sm ${tone}`}>
              <span className="flex items-start gap-2">
                <input type="radio" name={`d-${task.id}`} className="mt-1" checked={picked === i} onChange={() => { void pick(i); }} />
                <span className="text-ink"><Markdown source={o} className="inline" /></span>
              </span>
              {answered && <span className={`mt-1 block pl-6 text-xs ${right ? "text-success" : "text-ink-muted"}`}>{right ? "Best fit: " : i === picked ? "Not the best fit: " : ""}{graded!.why[i]}</span>}
            </label>
          );
        })}
      </fieldset>
      {failed && <p role="alert" className="text-xs text-danger">The answer could not be loaded. Check your connection and try again.</p>}
      {answered && <button type="button" className="text-xs text-ink-muted underline hover:text-ink" onClick={() => setPicked(null)}>Try again <span className="text-ink-faint">(a later right answer counts as assisted)</span></button>}
      {!answered && result?.ok && <p className="text-xs text-success">Answered correctly before.</p>}
    </div>
  );
}
