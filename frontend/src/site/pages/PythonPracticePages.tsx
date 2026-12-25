import { useEffect, useState } from "react";
import { PyExplainBox } from "../components/visual/PyExplainBox";
import { WorkspaceLink, workspaceUrl } from "../components/WorkspaceLink";
import { Link } from "react-router-dom";
import { RelatedConcepts } from "../components/klib/RelatedConcepts";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, Circle, CircleDot, Lightbulb, Search, X } from "lucide-react";
import { Icon } from "../components/Icon";
import { usePage } from "../SiteApp";
import { Markdown } from "../components/Markdown";
import { Button, ButtonLink, Card, Container, EmptyState, PageHeader, ProgressBar, SectionHeader, buttonClass } from "../components/ui";
import { SchemaEyebrow } from "../components/ledger";
import { DifficultyGlyph, SolvedStamp } from "../components/practice-motion/Glyphs";
import { Seo, breadcrumbs, canonical } from "../lib/seo";
import { completeExercise, recordMistake, recordSession, today, toggleBookmark, useProgress } from "../lib/progress";
import { revisionList } from "../lib/revisionList";
import { useUrlFilter } from "../lib/useUrlFilter";
import { topicOfPython } from "../lib/learning/topics";
import { classifyPyMistake } from "../lib/mistakes";
import { CONTENT_COUNTS } from "../lib/contentRegistry";
import { PY_CATEGORIES, PY_SKILLS, accuracy, categoryLabel, filterExercises, overview, readStats, recordPyAttempt, splitHints, statusOf, subscribeStats, type PyFilter, type PyStat } from "../lib/pyPractice";
import { exerciseNeighbours, getExerciseStage, loadExerciseTask, PY_STAGES, type PyExerciseMeta } from "../lib/pyExercises";
import type { PythonTask } from "../lib/tasks";
import { track } from "../lib/activity";
import { applyOverride, overrideKey, useContent } from "../lib/contentOverrides";
import { PythonWorkspace } from "../components/PythonWorkspace";
import { SolveTimer } from "../components/SolveTimer";
import { SessionHistory } from "../components/SessionHistory";
import { noteAttempt, noteExecution, noteHint } from "../lib/solveSessions";
import { emitHintEvent } from "../lib/learning/hintRecord";
import { levelOfAuthoredHint } from "../workspace/sources/hintMap";
import { TimerSlot } from "../components/practice-motion/TimerSlot";
import { useBecameTrue } from "../components/practice-motion/useBecameTrue";
import "../components/practice-motion/practiceMotion.css";

const key = (slug: string) => `py:${slug}`;
const HIST = (slug: string) => `sqlp.py.history.${slug}`;

interface Run { at: string; kind: "run" | "check"; ok: boolean; message: string; code?: string }
const readHist = (slug: string): Run[] => { try { return JSON.parse(localStorage.getItem(HIST(slug)) ?? "[]"); } catch { return []; } };
const writeHist = (slug: string, h: Run[]) => { try { localStorage.setItem(HIST(slug), JSON.stringify(h.slice(0, 20))); } catch { /* ignore */ } };

function useStats() {
  const [stats, setStats] = useState<Record<string, PyStat>>({});
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); setStats(readStats()); return subscribeStats(() => setStats(readStats())); }, []);
  return { stats, mounted };
}

/** Library a Python exercise practises, by the learner-model taxonomy (lib/learning/topics.ts): pandas, NumPy or plain Python. */
export const libOf = (e: Pick<PyExerciseMeta, "category" | "concepts" | "topic">): "pandas" | "numpy" | "python" => {
  const d = topicOfPython({ category: e.category, concepts: e.concepts, topic: e.topic }).split(":")[0];
  return d === "pandas" || d === "numpy" ? d : "python";
};
const LIBS = ["pandas", "numpy"] as const;
type PyListFilter = PyFilter & { lib: "" | (typeof LIBS)[number] };
const NO_PY_FILTER: PyListFilter = { q: "", difficulty: "", category: "", stage: "", skill: "", status: "", lib: "" };
/**
 * The list filter in the address (audit C-05): `?lib=pandas|numpy&category=<slug>&difficulty=easy|medium|hard&stage=<n>&q=`. The nav
 * links to `?lib=pandas` and `?lib=numpy`. Unknown values are ignored.
 */
export function pyFilterFromSearch(search: string): PyListFilter {
  const p = new URLSearchParams(search);
  const lib = (p.get("lib") ?? "").toLowerCase();
  const cat = p.get("category") ?? "";
  const d = (p.get("difficulty") ?? "").toLowerCase();
  const stage = p.get("stage") ?? "";
  return {
    ...NO_PY_FILTER,
    q: p.get("q") ?? "",
    lib: (LIBS as readonly string[]).includes(lib) ? (lib as PyListFilter["lib"]) : "",
    category: PY_CATEGORIES.some((c) => c.slug === cat) ? cat : "",
    difficulty: ["Easy", "Medium", "Hard"].find((x) => x.toLowerCase() === d) ?? "",
    stage: PY_STAGES.some((s) => String(s.stage) === stage) ? stage : "",
  };
}
export function pyFilterToSearch(f: PyListFilter): string {
  const p = new URLSearchParams();
  if (f.lib) p.set("lib", f.lib);
  if (f.category) p.set("category", f.category);
  if (f.difficulty) p.set("difficulty", f.difficulty.toLowerCase());
  if (f.stage) p.set("stage", f.stage);
  if (f.q) p.set("q", f.q);
  const s = p.toString();
  return s ? `?${s}` : "";
}

const SELECT = "max-w-full min-w-0 border border-[color:var(--color-border-strong)] bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-ink";

export function PythonPracticeIndexPage() {
  const { data } = usePage();
  const progress = useProgress();
  const content = useContent();
  // Admin overrides (migration 010) hide disabled problems and apply title/difficulty edits.
  const all = (data.exercises ?? []).flatMap((e) => applyOverride(e, content.overrides.get(overrideKey("python", e.slug))) ?? []);
  const { stats, mounted } = useStats();
  const done = mounted ? progress.lessons : undefined;
  const [f, setFilter] = useUrlFilter(NO_PY_FILTER, pyFilterFromSearch, pyFilterToSearch);
  const setF = (next: PyListFilter | ((x: PyListFilter) => PyListFilter)) => setFilter(typeof next === "function" ? next(f) : next);
  const [viewMode, setViewMode] = useState<"stages" | "categories">("stages");
  const set = (k: keyof PyListFilter) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const o = overview(all, done, stats);
  const shown = filterExercises(all, f, done, stats).filter((e) => !f.lib || libOf(e) === f.lib);
  const bookmarked = (progress.bookmarks ?? []).filter((k) => k.startsWith("py:")).map((k) => all.find((e) => key(e.slug) === k)).filter((e) => e !== undefined);
  const skills = [...new Set(all.map((e) => e.skill).filter(Boolean))].sort();
  const pyRevise = mounted ? revisionList({ progress, index: data.index, exercises: all }, today()).filter((r) => r.kind === "python").slice(0, 6) : [];
  return (
    <Container>
      <Seo
        title={`Python Practice for Data Engineers — ${CONTENT_COUNTS.pythonExercises} Problems Graded in Your Browser`}
        description={`${CONTENT_COUNTS.pythonExercises} Python problems for data engineering: parsing CSV, JSON and logs, pandas and NumPy, cleaning and validating records, deduplication, incremental loads, retries, checkpoints, generators and pipeline design. Runs and grades in your browser.`}
        path="/practice/python"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Python practice", path: "/practice/python" }])]}
      />
      <PageHeader
        eyebrow="Practice"
        title="Python for data engineering"
        intro={`${all.length} problems built on real data work: records, files, logs, APIs and pipelines. Real Python (Pyodide) runs in a sandbox in your browser, and each problem is graded by visible and hidden tests.`}
      />
      <p className="-mt-4 mb-6 text-sm"><Link to="/practice/python/assessment" className="pq-link font-semibold">Take a timed assessment</Link> <span className="text-ink-muted">· three problems against the clock ·</span> <Link to="/study-notes" className="pq-link font-semibold">Download study notes</Link></p>

      <section aria-label="Your Python progress" className="grid gap-4 lg:grid-cols-3">
        <Card pad="md" className="min-w-0 lg:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">Completed</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">{mounted ? o.solved : "—"}<span className="text-lg text-ink-faint">/{o.total}</span></p>
          <p className="text-xs text-ink-muted">{mounted ? `${o.remaining} remaining` : "Your progress loads in the browser"}</p>
          <ul className="mt-4 space-y-2">
            {o.difficulty.map((d) => (
              <li key={d.key}>
                <div className="flex justify-between text-xs"><span className="text-ink">{d.label}</span><span className="tabular-nums text-ink-muted">{mounted ? d.solved : 0}/{d.total}</span></div>
                <ProgressBar className="mt-1" value={mounted ? d.solved : 0} max={d.total} label={`${d.label} completed`} tone={d.key === "Hard" ? "secondary" : d.key === "Medium" ? "accent" : "success"} />
              </li>
            ))}
          </ul>
        </Card>
        <Card pad="md" className="min-w-0 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Curriculum Progress</span>
            <div role="group" aria-label="Curriculum view" className="flex max-w-full border border-[color:var(--color-border-strong)] p-0.5 text-xs font-medium">
              <button
                type="button"
                className={`px-2.5 py-1 transition ${viewMode === "stages" ? "bg-ink font-semibold text-surface" : "text-ink-muted hover:text-ink"}`}
                aria-pressed={viewMode === "stages"}
                onClick={() => setViewMode("stages")}
              >
                14-Stage Progression
              </button>
              <button
                type="button"
                className={`px-2.5 py-1 transition ${viewMode === "categories" ? "bg-ink font-semibold text-surface" : "text-ink-muted hover:text-ink"}`}
                aria-pressed={viewMode === "categories"}
                onClick={() => setViewMode("categories")}
              >
                Category Breakdown
              </button>
            </div>
          </div>

          {viewMode === "stages" ? (
            <div className="mt-3 max-h-64 overflow-y-auto pr-1 space-y-2">
              {PY_STAGES.map((s) => {
                const stageExercises = all.filter((e) => getExerciseStage(e) === s.stage);
                const stageSolved = stageExercises.filter((e) => done?.[key(e.slug)]).length;
                const isSelected = f.stage === String(s.stage);
                return (
                  <button
                    key={s.stage}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => set("stage")(isSelected ? "" : String(s.stage))}
                    className={`w-full border p-2 text-left text-xs transition duration-fast hover:border-[color:var(--color-border-strong)] ${
                      isSelected ? "border-ink bg-hover/10" : "border-surface-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 truncate">
                        <span className="w-5 shrink-0 text-right font-mono text-[11px] font-semibold tabular-nums text-ink-muted">{s.stage}</span>
                        <span className="font-semibold text-ink truncate">{s.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-ink-muted">
                        {mounted ? stageSolved : 0}/{stageExercises.length}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <ProgressBar
                        className="flex-1"
                        value={mounted ? stageSolved : 0}
                        max={stageExercises.length || 1}
                        label={`Stage ${s.stage} progress`}
                        tone={stageSolved === stageExercises.length && stageExercises.length > 0 ? "success" : "accent"}
                      />
                      <span className="hidden max-w-[120px] truncate text-[10px] text-ink-faint sm:inline">{s.description}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-faint"><th className="py-1 font-medium">Category</th><th className="w-1/3 py-1 font-medium">Completed</th><th className="py-1 text-right font-medium" title="Passing checks out of all checks">Accuracy</th></tr></thead>
              <tbody>
                {o.categories.map((c) => {
                  const acc = accuracy(c);
                  return (
                    <tr key={c.key} className="border-t border-surface-border">
                      <td className="py-1.5"><button type="button" className="text-left text-ink hover:underline" onClick={() => set("category")(c.key)}>{c.label}</button></td>
                      <td className="py-1.5"><div className="flex items-center gap-2"><ProgressBar className="flex-1" value={mounted ? c.solved : 0} max={c.total} label={`${c.label} completed`} /><span className="w-12 text-right text-xs tabular-nums text-ink-muted">{mounted ? c.solved : 0}/{c.total}</span></div></td>
                      <td className={`py-1.5 text-right tabular-nums ${acc === null ? "text-ink-faint" : acc < 50 ? "text-danger" : "text-ink"}`}>{mounted && acc !== null ? `${acc}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
        </Card>
      </section>

      {mounted && (o.recent.length > 0 || pyRevise.length > 0 || bookmarked.length > 0) && (
        <section aria-label="Continue" className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            { title: "Recent submissions", items: o.recent.map((r) => ({ ex: r.ex, note: `${r.stat.lastOk ? "passed" : "failed"} · ${r.stat.attempts} check${r.stat.attempts === 1 ? "" : "s"}`, ok: r.stat.lastOk })) },
            // From the one revision schedule (audit C-03), the same Python items /review lists, due first.
            { title: "Revise", items: pyRevise.flatMap((r) => { const ex = all.find((e) => key(e.slug) === r.ref); return ex ? [{ ex, note: r.dueNow ? r.reason : `${r.reason} · ${r.due}`, ok: false }] : []; }) },
            { title: "Bookmarked", items: bookmarked.slice(0, 6).map((e) => ({ ex: e, note: e.difficulty, ok: Boolean(progress.lessons?.[key(e.slug)]) })) },
          ].map((col) => (
            <Card key={col.title} pad="sm">
              <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">{col.title}</p>
              {col.items.length ? (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {col.items.map(({ ex, note, ok }) => (
                    <li key={ex.slug} className="flex items-baseline justify-between gap-2">
                      <Link to={`/practice/python/${ex.slug}`} className="truncate text-ink hover:underline">{ex.title}</Link>
                      <span className={`shrink-0 text-xs ${ok ? "text-success" : "text-ink-faint"}`}>{note}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-xs text-ink-muted">Nothing here yet.</p>}
            </Card>
          ))}
        </section>
      )}

      <section aria-label="Problems" className="mt-6">
        <SectionHeader title="Problems" description="Filter by level, category, skill or status." />
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[12rem] flex-1">
            <span className="sr-only">Search problems</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
            <input value={f.q} onChange={(e) => set("q")(e.target.value)} placeholder="Search by title, ID or concept" className={`${SELECT} w-full pl-8`} />
          </label>
          <select aria-label="Difficulty" value={f.difficulty} onChange={(e) => set("difficulty")(e.target.value)} className={SELECT}>
            <option value="">All levels</option>{["Easy", "Medium", "Hard"].map((d) => <option key={d}>{d}</option>)}
          </select>
          <select aria-label="Curriculum stage" value={f.stage ?? ""} onChange={(e) => set("stage")(e.target.value)} className={SELECT}>
            <option value="">All 14 stages</option>
            {PY_STAGES.map((s) => (
              <option key={s.stage} value={String(s.stage)}>Stage {s.stage}: {s.name}</option>
            ))}
          </select>
          <select aria-label="Library" value={f.lib} onChange={(e) => set("lib")(e.target.value)} className={SELECT}>
            <option value="">Python, pandas and NumPy</option><option value="pandas">pandas only</option><option value="numpy">NumPy only</option>
          </select>
          <select aria-label="Category" value={f.category} onChange={(e) => set("category")(e.target.value)} className={SELECT}>
            <option value="">All categories</option>{PY_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.short}</option>)}
          </select>
          <select aria-label="Data engineering skill" value={f.skill} onChange={(e) => set("skill")(e.target.value)} className={SELECT}>
            <option value="">All skills</option>{skills.map((s) => <option key={s} value={s}>{PY_SKILLS[s] ?? s}</option>)}
          </select>
          <select aria-label="Status" value={f.status} onChange={(e) => set("status")(e.target.value)} className={SELECT}>
            <option value="">Any status</option><option value="new">Not started</option><option value="attempted">Attempted</option><option value="solved">Solved</option>
          </select>
          {(f.q || f.difficulty || f.category || f.stage || f.skill || f.status || f.lib) && <Button variant="ghost" size="sm" onClick={() => setF(NO_PY_FILTER)}>Clear filters</Button>}
        </div>
        <p className="mt-2 text-xs text-ink-muted" aria-live="polite">{shown.length} of {all.length} problems</p>
        {shown.length === 0 ? (
          <div className="mt-3"><EmptyState icon={Search} title="No problems match">Try another search or clear the filters.</EmptyState></div>
        ) : (
          <ul className="mt-3 divide-y divide-surface-border border-y border-[color:var(--color-border-strong)]">
            {shown.map((e) => {
              const st = statusOf(e.slug, done, stats);
              return (
                <li key={e.slug}>
                  <Link to={`/practice/python/${e.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-overlay">
                    {st === "solved" ? <SolvedStamp className="shrink-0" /> : st === "attempted" ? <CircleDot className="h-4 w-4 shrink-0 text-ink-muted" aria-label="Attempted" /> : <Circle className="h-4 w-4 shrink-0 text-ink-faint" aria-label="Not started" />}
                    <span className="w-14 shrink-0 font-mono text-xs text-ink-faint">{e.code}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{e.title}</span>
                      <span className="block truncate text-xs text-ink-muted">{e.description}</span>
                    </span>
                    <span className="hidden shrink-0 font-mono text-[11px] text-ink-muted sm:inline">
                      Stage {getExerciseStage(e)}
                    </span>
                    <span className="hidden shrink-0 text-xs text-ink-faint md:block">{PY_CATEGORIES.find((c) => c.slug === e.category)?.short}</span>
                    <DifficultyGlyph level={e.difficulty} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Container>
  );
}

export function PythonExercisePage() {
  const { data } = usePage();
  const ex = data.exercise!;
  // A prerendered page carries the task without solution and hidden tests (PY-015); the browser fetches the full task from this
  // exercise's own chunk. Until it arrives the task is flagged `redacted`: Check is off and `runPythonTask` refuses to grade it.
  const [full, setFull] = useState<{ slug: string; task: PythonTask | null } | null>(null);
  const [checksFailed, setChecksFailed] = useState(false);
  const redacted = !!ex.task?.redacted;
  useEffect(() => {
    if (!redacted) return;
    let live = true;
    setChecksFailed(false);
    loadExerciseTask(ex.slug).then((t) => { if (live) { if (t) setFull({ slug: ex.slug, task: t }); else setChecksFailed(true); } }).catch(() => { if (live) setChecksFailed(true); });
    return () => { live = false; };
  }, [ex.slug, redacted]);
  const task = redacted && full?.slug === ex.slug && full.task ? full.task : ex.task;
  const pyOverride = useContent().overrides.get(overrideKey("python", ex.slug));
  const progress = useProgress();
  const path = `/practice/python/${ex.slug}`;
  const [mounted, setMounted] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [history, setHistory] = useState<Run[]>([]);
  const [showSolution, setShowSolution] = useState(false);
  const [lastCode, setLastCode] = useState("");
  const [restoreCode, setRestoreCode] = useState<{ name: string; content: string; ts: number } | null>(null);
  // With the Debug Studio open the workspace grows past the viewport, so the column stops being sticky (otherwise the bottom of the
  // studio stays out of reach on large screens until the page ends). Closed: the sticky layout is unchanged.
  const [debugOpen, setDebugOpen] = useState(false);

  const all = data.exercises ?? [];
  // Prev/Next follow the 14-stage order (PY-019), not the difficulty-first order of the index list.
  const { prev, next } = exerciseNeighbours(all, ex.slug);
  const { body, hints } = splitHints(ex.body);
  const bookmarked = Boolean(progress.bookmarks?.includes(key(ex.slug)));
  const { stats } = useStats();
  const stat = stats[ex.slug];
  const done = Boolean(progress.lessons?.[key(ex.slug)]);
  const justDone = useBecameTrue(done);
  const topic = data.notes?.find((n) => n.slug === ex.topic);
  const stageNum = getExerciseStage(ex);
  const stageMeta = PY_STAGES.find((s) => s.stage === stageNum);

  useEffect(() => {
    setMounted(true);
    setHistory(readHist(ex.slug));
    setShowSolution(false);
    setHintsShown(0);
    track("python_opened", key(ex.slug));
  }, [ex.slug]);

  const log = (r: Run) => {
    const h = [r, ...history];
    setHistory(h);
    writeHist(ex.slug, h);
  };

  return (
    <Container wide className="pt-6">
      <Seo
        title={`${ex.title} — Python Exercise`}
        description={ex.description}
        path={path}
        type="article"
        jsonLd={[
          breadcrumbs([{ name: "Home", path: "/" }, { name: "Python practice", path: "/practice/python" }, { name: ex.title, path }]),
          { "@context": "https://schema.org", "@type": "LearningResource", name: ex.title, description: ex.description, url: canonical(path), learningResourceType: "Practice problem", educationalLevel: ex.difficulty, programmingLanguage: "Python" },
        ]}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-ink-faint">
        <Link to="/practice/python" className="hover:text-ink">Python practice</Link>
        <span className="mx-1.5 text-ink-faint">/</span>
        <span className="text-ink">Stage {stageNum}: {stageMeta?.name ?? `Stage ${stageNum}`}</span>
      </nav>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {ex.code && <span className="font-mono text-xs text-ink-muted">{ex.code}</span>}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{ex.title}</h1>
        {pyOverride?.disabled && <p role="status" className="w-full border border-warn/40 bg-warn-dim px-3 py-2 text-sm text-ink">This problem is temporarily unavailable while it is being reviewed; checks are turned off.</p>}
        <DifficultyGlyph level={ex.difficulty} />
        <WorkspaceLink id={`py:${ex.slug}`} />
        {done && <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wide text-accent-muted"><SolvedStamp decorative /> Completed</span>}
        {!pyOverride?.disabled && <TimerSlot>{mounted && <SolveTimer meta={{ kind: "python", ref: `py:${ex.slug}`, difficulty: ex.difficulty, topic: ex.category || "other" }} />}</TimerSlot>}
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => toggleBookmark(key(ex.slug))} aria-pressed={bookmarked} aria-label={bookmarked ? "Remove bookmark" : "Bookmark this problem"}>
            {bookmarked ? <BookmarkCheck className="h-4 w-4 text-ink" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
          </Button>
          {prev ? <ButtonLink to={`/practice/python/${prev.slug}`} variant="ghost" size="sm" aria-label={`Previous: ${prev.title}`}><ArrowLeft className="h-4 w-4" aria-hidden /> Prev</ButtonLink> : null}
          {next ? <ButtonLink to={`/practice/python/${next.slug}`} variant="ghost" size="sm" aria-label={`Next: ${next.title}`}>Next <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink> : null}
        </span>
      </div>
      <p className="mt-2 font-mono text-xs text-ink-muted">
        <span>{`Stage ${stageNum}: ${stageMeta?.name ?? `Stage ${stageNum}`}`}</span>
        {ex.category && <span>{` · ${categoryLabel(ex.category)}`}</span>}
        {ex.skill && <span>{` · ${PY_SKILLS[ex.skill] ?? ex.skill}`}</span>}
        {mounted && stat && <span className="text-ink-faint">{` · ${stat.attempts} check${stat.attempts === 1 ? "" : "s"} · ${stat.passes} passed`}</span>}
      </p>
      {ex.concepts.length > 0 && (
        <p className="mt-1 font-mono text-xs text-ink-muted" aria-label="Concepts tested">{ex.concepts.join(" · ")}</p>
      )}
      <a href="#workspace" className={`${buttonClass("primary", "sm")} mt-3 lg:hidden`}>Jump to the workspace</a>
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <article className="min-w-0 space-y-4">
          <Markdown source={body} className="prose-compact text-sm" />
          {hints.length > 0 && (
            <section aria-label="Hints" className="border-y border-surface-border py-3 text-sm">
              <SchemaEyebrow as="h2">Hints</SchemaEyebrow>
              {hintsShown > 0 && <ol aria-live="polite" className="mt-2 list-decimal space-y-1 pl-5 text-ink">{hints.slice(0, hintsShown).map((h, i) => <li key={i} className="pm-arrive"><Markdown source={h} className="inline" /></li>)}</ol>}
              {hintsShown < hints.length
                ? <Button variant="ghost" size="sm" className="mt-2" onClick={() => { const level = levelOfAuthoredHint(hintsShown + 1, hints.length); noteHint(`py:${ex.slug}`, level); emitHintEvent(`py:${ex.slug}`, level); setHintsShown((n) => n + 1); }}>Show hint {hintsShown + 1} of {hints.length}</Button>
                : <p className="mt-2 text-xs text-ink-faint">That's every hint.</p>}
            </section>
          )}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {topic && <span>Theory: <Link to={`/notes/${topic.slug}`} className="pq-link">{topic.title}</Link></span>}
            <Link to={`/visual-notes/python/${ex.slug}`} className="pq-link font-medium">Visual notes</Link>
            {/* agent E (klib): related Knowledge Library concept notes (additive; nothing when none relate). */}
            <RelatedConcepts links={data.klibRelated?.page} variant="inline" />
          </p>
          {task && (
            <details className="border border-surface-border bg-surface-raised p-4 text-sm">
              <summary className="cursor-pointer font-medium text-ink">Show the tests</summary>
              <Markdown source={"```python-syntax\n" + task.tests + "\n```"} className="mt-2" />
              {(task.hidden || task.redacted) && <p className="mt-2 text-xs text-ink-faint">Checking also runs hidden tests with extra edge cases. They aren't shown on this page, so write a general solution rather than one fitted to these asserts.</p>}
            </details>
          )}
          {task && (
            <div className="border border-surface-border bg-surface-raised p-4 text-sm">
              {showSolution && !task.redacted ? <div className="pm-arrive"><Markdown source={"```python-syntax\n" + task.solution + "\n```"} /></div> : (
                <button type="button" className="text-ink-muted underline disabled:no-underline disabled:opacity-60" disabled={task.redacted} onClick={() => { if (confirm("Show the solution? Try the hints first.")) setShowSolution(true); }}>Show a solution</button>
              )}
            </div>
          )}
          {task?.explanation && (done || showSolution) && (
            <section aria-label="Solution explanation" className={`border-y border-surface-border py-3 text-sm ${showSolution || justDone ? "pm-arrive" : ""}`}>
              <SchemaEyebrow as="h2">Solution explanation</SchemaEyebrow>
              <p className="mt-1 text-ink">{task.explanation}</p>
              {(ex.time || ex.space) && <p className="mt-2 text-xs text-ink-muted">Expected complexity: {ex.time && <>time <code>{ex.time}</code></>}{ex.time && ex.space && ", "}{ex.space && <>space <code>{ex.space}</code></>}</p>}
            </section>
          )}
        </article>

        <div id="workspace" data-debug-open={debugOpen ? "true" : undefined} className={`min-w-0 scroll-mt-20 space-y-4 lg:self-start ${debugOpen ? "" : "lg:sticky lg:top-20"}`}>
          {checksFailed && <p role="status" className="border border-warn/40 bg-warn-dim px-3 py-2 text-sm text-ink">The checks for this problem could not be loaded, so Check Tests is off. Reload the page to try again.</p>}
          <PythonWorkspace
            slug={ex.slug}
            title={ex.title}
            task={task}
            shareContext={`py:${ex.slug}`}
            onDebugOpenChange={setDebugOpen}
            defaultFiles={[
              { name: "solution.py", content: task?.starter ?? "# Write your Python solution here\n" },
              { name: "main.py", content: `# Interactive testing for ${ex.title}\nfrom solution import *\n\nprint("Testing ${ex.title}...")\n` },
              { name: "helper.py", content: `# Helper utilities or sample data for ${ex.title}\n` },
            ]}
            // A pass reaches both callbacks (PythonWorkspace calls onCheckResult, then onSolved). The attempt is recorded once, in
            // onCheckResult; recording it here too stored a second attempt and pass for the same check (audit C-01).
            onSolved={() => {
              completeExercise(key(ex.slug));
            }}
            onCheckResult={(res, c) => {
              setLastCode(c);
              track("python_submitted", key(ex.slug), { passed: res.ok, hidden_failed: /fails a hidden test/.test(res.message) });
              log({ at: new Date().toISOString(), kind: "check", ok: res.ok, message: res.message, code: c.slice(0, 4000) });
              recordPyAttempt(ex.slug, res.ok, undefined, c);
              noteAttempt(`py:${ex.slug}`, res.ok, Date.now(), recordSession); // same grader verdict
              if (!res.ok) recordMistake({ ref: `py:${ex.slug}`, kind: "python", topic: ex.category || "other", category: classifyPyMistake(`${res.message}\n${res.output ?? ""}`), graded: true });
              if (res.ok) completeExercise(key(ex.slug));
            }}
            onRunResult={(r, c) => {
              setLastCode(c);
              track("python_executed", key(ex.slug), { ok: r.ok, ms: r.ms });
              noteExecution(`py:${ex.slug}`);
              if (!r.ok) recordMistake({ ref: `py:${ex.slug}`, kind: "python", topic: ex.category || "other", category: classifyPyMistake(r.error ?? ""), graded: false });
              log({ at: new Date().toISOString(), kind: "run", ok: r.ok, message: r.ok ? `ran in ${r.ms} ms` : r.error?.split("\n").pop() ?? "error", code: c.slice(0, 4000) });
            }}
            externalCode={restoreCode}
            height={600}
          />
          {/* Audit C-13: real line-by-line tracing lives in the workspace; say so next to the editor (no second tracer here). */}
          <p className="text-xs text-ink-muted">
            Want to see each line run, with variables?{" "}
            <Link to={workspaceUrl(`py:${ex.slug}`)} data-testid="py-step-through" className="font-medium text-ink underline underline-offset-2">Step through it in the workspace</Link>
          </p>

          {/* Below the editor, not above it: a Run adds a line here, and above the editor it pushed the editor down on stacked layouts. */}
          {history.length > 0 && (
            <div className="text-sm">
              <SchemaEyebrow>Execution history</SchemaEyebrow>
              <ul className="mt-1 space-y-0.5">
                {history.slice(0, 8).map((h, i) => (
                  <li key={i} className="text-xs text-ink-muted">
                    {h.code && (
                      <button
                        type="button"
                        className="pq-link mr-1.5"
                        onClick={() => {
                          if (confirm("Replace solution.py with this version?")) {
                            setRestoreCode({ name: "solution.py", content: h.code!, ts: Date.now() });
                          }
                        }}
                      >
                        Restore
                      </button>
                    )}
                    <span className={h.ok ? "text-success" : "text-danger"}>
                      {h.kind === "check" ? (h.ok ? <span className="inline-flex items-center gap-1"><Icon icon={Check} size="inline" />passed</span> : <span className="inline-flex items-center gap-1"><Icon icon={X} size="inline" />failed</span>) : h.ok ? "ran" : "error"}
                    </span>{" "}
                    · {new Date(h.at).toLocaleTimeString()} · {h.message.slice(0, 80)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {mounted && lastCode && (
            <PyExplainBox code={lastCode} topic={ex.category || ex.title} prompt={ex.title} />
          )}

          {mounted && (
            <details className="border border-surface-border bg-surface-raised p-3 text-sm">
              <summary className="cursor-pointer font-medium text-ink">Solve sessions</summary>
              <SessionHistory sessionRef={`py:${ex.slug}`} className="mt-2" />
            </details>
          )}

          {done && (
            <div className={`flex flex-wrap items-center justify-between gap-3 border-y border-surface-border py-3 ${justDone ? "pm-arrive" : ""}`}>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink"><SolvedStamp decorative className="h-5 w-5" /> Exercise complete <Link to={`/visual-notes/python/${ex.slug}`} className="pq-link ml-2 text-xs font-medium">Visual notes</Link> <Link to={`/study-notes?add=py:${ex.slug}`} className="pq-link ml-2 text-xs font-medium">Study notes (PDF)</Link></p>
              {next ? <ButtonLink to={`/practice/python/${next.slug}`} size="sm">Next: {next.title} <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink>
                : <ButtonLink to="/practice/python" size="sm" variant="secondary">All exercises</ButtonLink>}
            </div>
          )}
          <p className="flex items-start gap-1.5 text-xs text-ink-faint"><Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Sandboxed in your browser: no network or file access. Multi-file virtual filesystem supported with Pyodide WebAssembly.</p>
        </div>
      </div>
    </Container>
  );
}
