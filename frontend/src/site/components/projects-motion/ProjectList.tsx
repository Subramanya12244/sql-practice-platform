import { Link } from "react-router-dom";
import { ProgressBar } from "../ui";
import { StatusChip } from "../projects/ProjectUi";
import { Rule } from "../ledger/Rule";
import { RowCount } from "../ledger/RowCount";
import { RowGutter } from "../ledger/RowGutter";
import type { ProjectMeta } from "../../lib/projects";
import type { ProjectProgressSummary, TaskRef, TaskState } from "../../lib/projectsLab";
import { MINI_SHAPE, taskMix } from "./pipelineModel";
import "./projects-motion.css";

/** What every row and plate prints for the time: "90 min" or "1.5 h". */
export const timeLabel = (minutes: number) => (minutes >= 60 ? `${Math.round((minutes / 60) * 10) / 10} h` : `${minutes} min`);

/** What the project offers next, in the words the library has always used: "Start with:", "Next:", or the completed line. */
export function NextLine({ status, summary }: { status: string; summary?: ProjectProgressSummary }) {
  const next = summary?.next;
  const started = !!summary && (summary.passed > 0 || summary.failed > 0 || status !== "Not started");
  return (
    <p className="flex min-h-[1.25rem] items-baseline gap-1.5 text-xs text-ink-muted">
      {summary && status === "Completed" ? <span className="font-medium text-ink">All checks passed</span>
        : summary && next ? <><span className="shrink-0 text-ink-faint">{started ? "Next:" : "Start with:"}</span><span className="min-w-0 truncate font-medium text-ink">{next.title}</span></>
        : null}
    </p>
  );
}

/**
 * One mark per task, in order, on a rule: the task flow of the project at a glance. The shape is the task type (circle SQL, square
 * Python, diamond decision, dashed ring manual step) and a filled mark means passed or done, so colour is never the only cue.
 * Decorative: the same facts are in the text line under it and on the project page.
 */
export function MiniFlow({ tasks, states }: { tasks: TaskRef[]; states?: TaskState[] }) {
  const n = tasks.length;
  const W = 280, H = 22, pad = 8;
  const x = (i: number) => (n === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (n - 1));
  return (
    <svg className="pl-mini" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden="true" focusable="false" preserveAspectRatio="xMinYMid meet">
      <line className="pl-mini__line" x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} />
      {tasks.map((t, i) => {
        const st = states?.[i];
        const filled = st === "passed" || st === "done";
        const cx = x(i), cy = H / 2;
        const cls = `pl-mini__mark${filled ? " is-done" : ""}${st === "failed" ? " is-failed" : ""}`;
        const shape = MINI_SHAPE[t.type];
        return shape === "square" ? <rect key={t.id} className={cls} data-type={t.type} x={cx - 4.5} y={cy - 4.5} width={9} height={9} />
          : shape === "diamond" ? <rect key={t.id} className={cls} data-type={t.type} x={cx - 4} y={cy - 4} width={8} height={8} transform={`rotate(45 ${cx} ${cy})`} />
          : <circle key={t.id} className={`${cls}${shape === "ring" ? " is-ring" : ""}`} data-type={t.type} cx={cx} cy={cy} r={shape === "ring" ? 4 : 4.5} />;
      })}
    </svg>
  );
}

export interface LevelListProps {
  level: string;
  label: string;
  projects: ProjectMeta[];
  /** Library number of each project (its Plate number too), stable while filters change. */
  numberOf: (slug: string) => number;
  tasksOf: (slug: string) => TaskRef[];
  summaries: Record<string, ProjectProgressSummary>;
  stateMap: Record<string, TaskState[]>;
}

/**
 * One project as a ruled row: its library number in the margin, the title (the link, stretched over the whole row), level and time,
 * the description, the technologies as a line of mono text, the task rail, the status as a glyph and a word, the real progress and
 * what to do next. A hairline between rows; no box, no icon. On hover or keyboard focus the row's content moves 4 px right and
 * the title is underlined; touch and reduced motion get the underline only.
 */
export function ProjectRow({ p, n, tasks, summary, states }: { p: ProjectMeta; n: number; tasks: TaskRef[]; summary?: ProjectProgressSummary; states?: TaskState[] }) {
  const status = summary?.status ?? "Not started";
  const passed = summary?.passed ?? 0;
  const techs = p.technologies.slice(0, 4);
  const more = p.technologies.length - techs.length;
  return (
    <li className="pl-row border-b border-surface-border">
      <article data-project={p.slug} className="pl-row__body relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 md:grid-cols-[3.25rem_minmax(0,1.6fr)_minmax(0,1fr)_12.5rem] md:gap-x-6">
        <RowGutter value={String(n).padStart(2, "0")} label="Project" className="pt-1" />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold leading-snug text-ink">
            <Link to={`/projects-lab/${p.slug}`} className="pl-row__link after:absolute after:inset-0">{p.title}</Link>
          </h3>
          <p className="mt-0.5 font-mono text-xs text-ink-faint">{p.level} · {timeLabel(p.minutes)}</p>
          <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{p.description}</p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-ink-muted" aria-label="Technologies">
            {techs.map((t) => <li key={t}>{t}</li>)}
            {more > 0 && <li className="text-ink-faint">+{more}</li>}
          </ul>
        </div>
        <div className="col-start-2 min-w-0 md:col-start-auto">
          <div className="max-w-[17.5rem]"><MiniFlow tasks={tasks} states={states} /></div>
          <p className="mt-1 font-mono text-[11px] text-ink-faint">{taskMix(tasks)}</p>
        </div>
        <div className="col-start-2 min-w-0 md:col-start-auto">
          <StatusChip s={status} />
          <div className="mt-2 flex justify-between font-mono text-[11px] text-ink-faint">
            <span>{p.automated} auto{p.decisions ? ` · ${p.decisions} decisions` : ""} · {p.manual} manual</span>
            <span className="tabular-nums">{passed}/{p.automated} passed</span>
          </div>
          <ProgressBar className="mt-1" value={passed} max={p.automated || 1} label={`${p.title}: ${passed} of ${p.automated} checks passed`} tone={status === "Completed" ? "success" : "accent"} />
          <div className="mt-2"><NextLine status={status} summary={summary} /></div>
        </div>
      </article>
    </li>
  );
}

/** The ruled list of one level: a 3 px rule, the level as a serif heading, the rows, and the psql footer. */
export function ProjectList({ level, label, projects, numberOf, tasksOf, summaries, stateMap }: LevelListProps) {
  const id = `lvl-${level}`;
  return (
    <section data-help="projects-level" className="mb-14" aria-labelledby={id}>
      <Rule weight="heavy" />
      <h2 id={id} className="pb-3 pt-3 font-serif text-3xl leading-none text-ink">{label}</h2>
      <ul className="border-t border-surface-border">
        {projects.map((p) => <ProjectRow key={p.slug} p={p} n={numberOf(p.slug)} tasks={tasksOf(p.slug)} summary={summaries[p.slug]} states={stateMap[p.slug]} />)}
      </ul>
      <RowCount count={projects.length} noun="project" className="mt-2" />
    </section>
  );
}

