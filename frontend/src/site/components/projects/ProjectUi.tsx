import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Building2, CheckCircle2, CircleDashed, CircleDot, Eraser, FileSpreadsheet, FolderGit2, Globe, Layers, RefreshCw, Rocket,
  Search, ShieldCheck, Star, TrendingUp, Workflow, X, XCircle, Zap, ChevronRight, ShoppingCart, Users, PieChart, Receipt, Warehouse, Landmark,
  type LucideIcon,
} from "lucide-react";
import { Button, ProgressBar } from "../ui";
import { useSettled } from "../Motion";
import { Icon } from "../Icon";
import { chamferClass } from "../ledger/ChamferBox";
import type { ProjectMeta, ProjectStatus } from "../../lib/projects";
import {
  LEVELS, STATUS_GROUP_LABEL, isProjectFiltered, NO_PROJECT_FILTER, taskState,
  type Level, type ProjectFilter, type ProjectProgressSummary, type StatusGroup, type TaskRef, type TaskState,
} from "../../lib/projectsLab";
import type { ProjectProgress } from "../../lib/projects";

// ── Visuals ──────────────────────────────────────────────────────────────
/**
 * The icon each project had in the old card grid. The Project Lab no longer draws a project as an icon (the list is ruled text and
 * the plates draw the project's own pipeline), so nothing renders these; the map and `projectIcon` stay exported because a test pins
 * that every project has an entry and other pages may still ask for one.
 */
export const PROJECT_ICON: Record<string, LucideIcon> = {
  "csv-to-postgres-etl": FileSpreadsheet,
  "python-data-cleaning": Eraser,
  "hr-analytics-warehouse": Building2,
  "sales-analytics-pipeline": TrendingUp,
  "incremental-loading": RefreshCw,
  "star-schema-warehouse": Star,
  "rest-api-to-postgres": Globe,
  "data-validation-pipeline": ShieldCheck,
  "airflow-etl-pipeline": Workflow,
  "pyspark-transformation": Zap,
  "dbt-analytics-project": Layers,
  "end-to-end-pipeline": Rocket,
  // Phase 6 capstones (content/projects/capstone-*.md)
  "capstone-retail-analytics": ShoppingCart,
  "capstone-hr-workforce": Users,
  "capstone-customer-segmentation": PieChart,
  "capstone-ecommerce-reporting": Receipt,
  "capstone-inventory-monitoring": Warehouse,
  "capstone-finance-transactions": Landmark,
};
export const projectIcon = (slug: string): LucideIcon => PROJECT_ICON[slug] ?? FolderGit2;

/** Level is a word, never a colour: Beginner, Intermediate and Advanced are written out wherever they appear. */
export const LEVEL_TONE: Record<Level, "success" | "info" | "secondary"> = { Beginner: "success", Intermediate: "info", Advanced: "secondary" };

/**
 * Status as plain text with a glyph whose shape differs for every status, so colour is never the only cue. The glyph is a 12 px
 * square (the row, in the ledger's own unit): empty, half filled, a dot, a bar, filled with a tick, an exclamation, a cross.
 */
const STATUS_TEXT: Record<ProjectStatus, string> = {
  "Not started": "text-ink-faint",
  "In progress": "text-ink",
  Submitted: "text-ink",
  "Under evaluation": "text-warn",
  Completed: "text-success",
  "Changes requested": "text-warn",
  Rejected: "text-danger",
};

function StatusGlyph({ s }: { s: ProjectStatus }) {
  return (
    <svg className="pl-status__glyph" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" data-glyph={s.toLowerCase().replace(/\s+/g, "-")}>
      <rect x="0.75" y="0.75" width="10.5" height="10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {s === "In progress" && <rect x="0.75" y="0.75" width="5.25" height="10.5" fill="currentColor" />}
      {s === "Submitted" && <rect x="4" y="4" width="4" height="4" fill="currentColor" />}
      {s === "Under evaluation" && <rect x="2.5" y="5.25" width="7" height="1.5" fill="currentColor" />}
      {s === "Completed" && (<><rect x="0.75" y="0.75" width="10.5" height="10.5" fill="currentColor" /><path d="M3 6.2 5.1 8.3 9 3.8" fill="none" stroke="rgb(var(--color-surface))" strokeWidth="1.6" /></>)}
      {s === "Changes requested" && (<><rect x="5.25" y="2.5" width="1.5" height="4.5" fill="currentColor" /><rect x="5.25" y="8.25" width="1.5" height="1.5" fill="currentColor" /></>)}
      {s === "Rejected" && <path d="M3 3 9 9M9 3 3 9" stroke="currentColor" strokeWidth="1.5" fill="none" />}
    </svg>
  );
}

export function StatusChip({ s }: { s: ProjectStatus }) {
  return <span className={`pl-status inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-xs font-semibold ${STATUS_TEXT[s]}`} data-status={s}><StatusGlyph s={s} />{s}</span>;
}

// ── Card (kept for the pages that still list a project as one block; the Project Lab itself uses ProjectRow and Plate) ───────────
/**
 * One project as a flat ruled block: title as the link (stretched over the block), level and time in mono, a line of technologies,
 * the real progress and the next task. `summary` is the learner's real progress and is only known in the browser, so before that
 * the block shows the project's own counts.
 */
export function ProjectCard({ p, summary }: { p: ProjectMeta; summary?: ProjectProgressSummary }) {
  const status = summary?.status ?? "Not started";
  const passed = summary?.passed ?? 0;
  const techs = p.technologies.slice(0, 3);
  const more = p.technologies.length - techs.length;
  const next = summary?.next;
  const started = !!summary && (summary.passed > 0 || summary.failed > 0 || status !== "Not started");
  return (
    <article data-project={p.slug} className="group relative flex h-full flex-col border-t border-surface-border py-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold leading-snug text-ink">
          <Link to={`/projects-lab/${p.slug}`} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline focus-visible:outline-offset-4">{p.title}</Link>
        </h3>
        <StatusChip s={status} />
      </div>
      <p className="mt-0.5 font-mono text-xs text-ink-faint">{p.level} · {p.minutes >= 60 ? `${Math.round((p.minutes / 60) * 10) / 10} h` : `${p.minutes} min`}</p>
      <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{p.description}</p>
      <ul className="mt-2 flex flex-wrap gap-x-3 font-mono text-xs text-ink-muted" aria-label="Technologies">
        {techs.map((t) => <li key={t}>{t}</li>)}
        {more > 0 && <li>+{more}</li>}
      </ul>
      <div className="mt-auto pt-3">
        <div className="mb-1 flex justify-between font-mono text-[11px] text-ink-faint">
          <span>{p.automated} auto-checked{p.decisions ? ` · ${p.decisions} decisions` : ""} · {p.manual} manual</span>
          <span className="tabular-nums">{passed}/{p.automated} passed</span>
        </div>
        <ProgressBar value={passed} max={p.automated || 1} label={`${p.title}: ${passed} of ${p.automated} checks passed`} tone={status === "Completed" ? "success" : "accent"} />
        <p className="mt-2 flex min-h-[1.25rem] items-center gap-1 text-xs text-ink-muted">
          {summary && status === "Completed" ? <>All checks passed</>
            : summary && next ? <><span className="shrink-0 text-ink-faint">{started ? "Next:" : "Start with:"}</span><span className="min-w-0 truncate font-medium text-ink">{next.title}</span></>
            : null}
        </p>
      </div>
    </article>
  );
}

// ── View controls ────────────────────────────────────────────────────────
/**
 * Two or three words on a rule, the selected one underlined by a 2 px marker that slides to it (transform and width only; the
 * first placement is instant so nothing animates on load). Arrow keys move the selection, as in any tab list. Until the browser
 * has measured the tabs, and with no JavaScript, the selected tab carries its own underline, so nothing is ever unmarked.
 */
export function RuledTabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (id: T) => void; label: string }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ x: number; w: number } | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const place = () => {
      const el = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (el) setMark((m) => (m && m.x === el.offsetLeft && m.w === el.offsetWidth ? m : { x: el.offsetLeft, w: el.offsetWidth }));
    };
    place();
    const id = window.requestAnimationFrame(() => setAnimate(true));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(list);
    return () => { window.cancelAnimationFrame(id); ro?.disconnect(); };
  }, [value, tabs.length]);
  return (
    <div ref={listRef} role="tablist" aria-label={label} className="relative inline-flex max-w-full gap-6 overflow-x-auto border-b border-surface-border"
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.id === value);
        const next = e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
        if (next) { e.preventDefault(); onChange(next.id); }
      }}>
      {mark && <span aria-hidden="true" className={`pointer-events-none absolute bottom-0 left-0 h-[2px] bg-ink ${animate ? "transition-[transform,width] duration-base ease-out" : ""}`} style={{ width: mark.w, transform: `translateX(${mark.x}px)` }} />}
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} onClick={() => onChange(t.id)}
          className={`relative min-h-[40px] whitespace-nowrap border-b-2 pb-2 pt-1.5 text-sm font-medium transition-colors duration-fast ease-out ${t.id === value ? `text-ink ${mark ? "border-transparent" : "border-ink"}` : "border-transparent text-ink-muted hover:text-ink"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export type ProjectsView = "list" | "plates";

/** List or Plates. Two buttons in one chamfered frame; the pressed one is filled bone (the primary-button treatment), and says so in words. */
export function ViewToggle({ view, setView }: { view: ProjectsView; setView: (v: ProjectsView) => void }) {
  const options: [ProjectsView, string][] = [["list", "List"], ["plates", "Plates"]];
  return (
    <div role="group" aria-label="Layout" data-help="projects-view" className={`${chamferClass("tr", "sm", true)} inline-flex border border-[color:var(--color-border-strong)] [--edge:var(--color-border-strong)]`}>
      {options.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
          className={`min-h-[36px] px-3.5 font-mono text-xs font-semibold transition-colors duration-fast ease-out ${view === id ? "bg-ink text-surface" : "text-ink-muted hover:text-ink"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

// ── Filters ──────────────────────────────────────────────────────────────
const control = "min-h-[40px] w-full border border-[color:var(--color-border-strong)] bg-surface px-2.5 py-1.5 text-sm text-ink transition-colors duration-fast placeholder:text-ink-faint";

/** A plain ruled toolbar: search, two selects, the level as underlined words with their counts, the live count and Clear. */
export function ProjectFilters({ filter, setFilter, techs, levelCounts, statusCounts, shown, total }: {
  filter: ProjectFilter; setFilter: (f: ProjectFilter) => void;
  techs: { tech: string; count: number }[]; levelCounts: Record<Level, number>; statusCounts: Record<StatusGroup, number>;
  shown: number; total: number;
}) {
  const set = (patch: Partial<ProjectFilter>) => setFilter({ ...filter, ...patch });
  const active = isProjectFiltered(filter);
  return (
    <div data-help="projects-filters" className="mb-8 space-y-3 border-y border-surface-border py-4">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_11rem]">
        <label className="relative block">
          <span className="sr-only">Search projects</span>
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-ink-faint" aria-hidden />
          <input type="search" value={filter.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search by name, technology or topic" className={`${control} pl-9`} />
        </label>
        <label className="block">
          <span className="sr-only">Technology</span>
          <select value={filter.tech} onChange={(e) => set({ tech: e.target.value })} className={control}>
            <option value="all">Any technology</option>
            {techs.map((t) => <option key={t.tech} value={t.tech}>{t.tech} ({t.count})</option>)}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Status</span>
          <select value={filter.status} onChange={(e) => set({ status: e.target.value as ProjectFilter["status"] })} className={control}>
            <option value="all">Any status</option>
            {(Object.keys(STATUS_GROUP_LABEL) as StatusGroup[]).map((g) => <option key={g} value={g}>{STATUS_GROUP_LABEL[g]} ({statusCounts[g]})</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div role="group" aria-label="Difficulty" className="flex flex-wrap gap-x-5">
          {([["all", "All levels", total] as const, ...LEVELS.map((l) => [l, l, levelCounts[l]] as const)]).map(([id, label, count]) => (
            <button key={id} type="button" aria-pressed={filter.level === id} onClick={() => set({ level: id as ProjectFilter["level"] })}
              className={`inline-flex min-h-[36px] items-center gap-1.5 border-b-2 text-sm font-medium transition-[color,border-color] duration-fast ease-out ${filter.level === id ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}>
              {label}<span className="font-mono text-xs tabular-nums text-ink-faint">{count}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <p role="status" aria-live="polite" className="font-mono text-sm text-ink-muted tabular-nums">{shown === 0 ? "No projects found" : `${shown} of ${total} project${total === 1 ? "" : "s"}`}</p>
          {active && <Button variant="ghost" size="sm" onClick={() => setFilter(NO_PROJECT_FILTER)}><Icon icon={X} size="button" /> Clear filters</Button>}
        </div>
      </div>
    </div>
  );
}

// ── Task roadmap and results (project page) ──────────────────────────────
const TASK_STATE_UI: Record<TaskState, { icon: LucideIcon; cls: string; label: string }> = {
  passed: { icon: CheckCircle2, cls: "text-success", label: "Passed" },
  done: { icon: CheckCircle2, cls: "text-success", label: "Done" },
  failed: { icon: XCircle, cls: "text-danger", label: "Not passing yet" },
  partial: { icon: CircleDot, cls: "text-ink", label: "Some steps ticked" },
  pending: { icon: CircleDashed, cls: "text-ink-faint", label: "Not run yet" },
  todo: { icon: CircleDashed, cls: "text-ink-faint", label: "Not started" },
};
const TASK_TYPE_LABEL: Record<TaskRef["type"], string> = { sql: "SQL", python: "Python", decision: "Decision", checklist: "Manual" };

/** Every task of the project in order, each with its real state (glyph and words). The next task is marked by a 2 px rule and the word, and every row jumps to its panel. */
export function TaskRoadmap({ tasks, progress, nextId }: { tasks: TaskRef[]; progress: ProjectProgress; nextId?: string }) {
  // A tick pops only when a task changes state while you are on the page, never when the page first fills in from storage.
  const settled = useSettled();
  return (
    <ol aria-label="Task roadmap" className="divide-y divide-surface-border">
      {tasks.map((t, i) => {
        const st = taskState(t, progress);
        const ui = TASK_STATE_UI[st];
        const isNext = t.id === nextId;
        return (
          <li key={t.id}>
            <a href={`#task-${t.id}`} aria-current={isNext ? "step" : undefined}
              className={`flex items-center gap-3 px-4 py-2 text-sm transition-colors duration-fast hover:bg-hover/5 ${isNext ? "bg-surface-soft shadow-[inset_2px_0_0_0_rgb(var(--color-ink))]" : ""}`}>
              <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
              <span key={st} className={`inline-flex shrink-0 ${settled && (st === "passed" || st === "done") ? "animate-pop" : ""}`}><Icon icon={ui.icon} size="button" className={ui.cls} label={ui.label} /></span>
              <span className={`min-w-0 flex-1 truncate ${st === "passed" || st === "done" ? "text-ink-muted" : "text-ink"} ${isNext ? "font-semibold" : ""}`}>{t.title}</span>
              {isNext && <span className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">Next</span>}
              <span className="hidden shrink-0 font-mono text-[11px] uppercase tracking-wider text-ink-faint sm:inline">{TASK_TYPE_LABEL[t.type]}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The outcome of a check, in words and a glyph (never colour alone). It is announced to screen readers, and on a pass the glyph
 * pops once when the result is new. The message is exactly what the check returned. A heavy rule on the left carries the verdict
 * colour; the words and the glyph carry the verdict itself.
 */
export function ResultBanner({ ok, message, fresh = false, nextTitle, nextHref }: { ok: boolean; message: string; /** The result just arrived (not read back from storage): animate it. */ fresh?: boolean; nextTitle?: string; nextHref?: string }) {
  return (
    <div role="status" className={`mt-3 border-l-[3px] px-3 py-2 text-sm ${fresh ? "animate-fade-in" : ""} ${ok ? "border-success bg-success-dim" : "border-danger bg-danger-dim"}`}>
      <p className={`flex items-center gap-2 font-semibold ${ok ? "text-success" : "text-danger"}`}>
        <span className={fresh && ok ? "inline-flex animate-pop" : "inline-flex"}><Icon icon={ok ? CheckCircle2 : XCircle} size="button" /></span>
        {ok ? "Check passed" : "Check did not pass"}
      </p>
      {message && <p className="mt-1 whitespace-pre-wrap break-words text-ink">{message}</p>}
      {ok && nextTitle && nextHref && (
        <a href={nextHref} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-ink underline underline-offset-2">Next task: {nextTitle} <Icon icon={ChevronRight} size="inline" /></a>
      )}
    </div>
  );
}
