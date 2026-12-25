import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronsRight, Circle, PlayCircle, RotateCcw } from "lucide-react";
import { Button, ButtonLink } from "../ui";
import { HeatBar, RowCount, Rule, SchemaEyebrow } from "../ledger";
import { RouteMap } from "../daily-motion/RouteMap";
import { CountUp } from "../Motion";
import { InlineMarkdown } from "../Markdown";
import {
  BRANCH_DAYS, CURRICULUM, PATHS, PHASE_BY_ID, dayHref, findDay, isAuthored, loadDay, phasesFor, prerequisitesOf, sequenceFor,
  type BranchId, type DayMeta, type PhaseMeta,
} from "../../lib/daily";
import {
  STATUS_LABEL, buildCalendar, currentDay, dayStatus, dueRevisions, hasActivity, isDone, programmeStats,
  type CalendarKind, type DayStatus,
} from "../../lib/dailyProgress";
import { STREAK_RULE, setDailyPath, streakOf } from "../../lib/progress";
import { dueItemsOn } from "../../lib/revision";
import { useMasteredIds, useToday, type DailyView } from "../../lib/useDaily";
import { HelpTooltip } from "../../help/HelpTooltip";
import "../daily-motion/hover.css";
import "../daily-motion/route.css";

const hours = (min: number) => (min >= 60 ? `${Math.round(min / 6) / 10} h` : `${min} min`);

export function StatusIcon({ status, current }: { status: DayStatus; current?: boolean }) {
  const base = "h-5 w-5 shrink-0";
  if (status === "completed") return <CheckCircle2 className={`${base} text-success`} aria-hidden />;
  if (status === "revision") return <RotateCcw className={`${base} text-warn`} aria-hidden />;
  if (status === "in-progress") return <PlayCircle className={`${base} text-ink`} aria-hidden />;
  return <Circle className={`${base} ${current ? "text-ink" : "text-ink-faint"}`} aria-hidden />;
}

/** A section of the page: a heavy rule, a heading line, an optional note. No box. */
function Part({ id, title, note, aside, help, children, className = "" }: { id: string; title: string; note?: React.ReactNode; aside?: React.ReactNode; help?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id === "your-path-h" ? "your-path" : undefined} aria-labelledby={id} data-help={help} className={className}>
      <Rule weight="heavy" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pt-3">
        <h2 id={id} className="font-display text-xl font-bold text-ink">{title}</h2>
        {aside}
      </div>
      {note && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ── Path ─────────────────────────────────────────────────────────────────
export function PathPanel({ view, preview, onPreview }: { view: DailyView; preview: BranchId | undefined; onPreview: (p: BranchId | undefined) => void }) {
  const { path, state } = view;
  const commonDone = sequenceFor(undefined).filter((d) => isDone(state, d.id)).length;
  return (
    <Part id="your-path-h" title="Your path" help="daily-path-panel"
      aside={path ? <p className="font-mono text-xs text-ink"><span aria-hidden="true">◆ </span>Following: {PATHS.find((p) => p.id === path)?.title}</p> : undefined}
      note={<>Days 1–90 are the same for everyone: Python, SQL, NumPy, pandas and statistics ({commonDone} of 90 done). From day 91 you follow one of two paths. Choose now or later; you can switch, and work you have done is kept.</>}>
      <div data-help="daily-path" className="grid gap-x-12 gap-y-8 md:grid-cols-2">
        {PATHS.map((p) => {
          const days = BRANCH_DAYS[p.id];
          const done = days.filter((d) => isDone(state, d.id)).length;
          const chosen = path === p.id;
          return (
            <div key={p.id} className="border-t border-surface-border pt-4" data-chosen={chosen ? "true" : undefined}>
              <p className="font-mono text-xs text-ink-faint">Days 91–180 · {done}/90 done</p>
              <h3 className="mt-1 font-serif text-[2rem] font-normal leading-tight text-ink">{p.title} path</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{p.summary}</p>
              <HeatBar className="mt-3" value={done} max={90} label={`${p.title} path: ${done} of 90 days completed`} />
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant={chosen ? "secondary" : "primary"} disabled={chosen} onClick={() => setDailyPath(p.id)}>{chosen ? "Your path" : path ? "Switch to this path" : "Choose this path"}</Button>
                <Button size="sm" variant="ghost" onClick={() => onPreview(preview === p.id ? undefined : p.id)}>{preview === p.id ? "Hide preview" : "Preview roadmap"}</Button>
              </div>
            </div>
          );
        })}
      </div>
    </Part>
  );
}

// ── Overview and the route map ──────────────────────────────────────────
function Reading({ figure, label, children }: { figure: React.ReactNode; label: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 lg:border-l border-surface-border lg:pl-4 lg:first:border-l-0 lg:first:pl-0">
      <dt className="font-mono text-[0.6875rem] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-mono text-xl tabular-nums text-ink">{figure}{children}</dd>
    </div>
  );
}

export function ProgrammeOverview({ view }: { view: DailyView }) {
  const { state, seq, progress } = view;
  const masteredIds = useMasteredIds(state);
  const stats = useMemo(() => programmeStats(seq, state, masteredIds), [seq, state, masteredIds]);
  const today = useToday();
  // The same streak as /dashboard, /progress and /achievements: one rule over every counted learning action.
  const streak = today ? streakOf(progress.activeDays, today, STREAK_RULE) : 0;
  const totalMin = seq.reduce((s, d) => s + d.minutes, 0);
  const authored = seq.filter((d) => isAuthored(d.id)).length;
  // Audit A-01/A-03 (decision D1): say what 180 and 270 mean, scope the hours to the days shown, and mention unwritten
  // lessons only when there are some. Same figures as lib/contentRegistry.ts DAILY_PLAN_LINE, read from the curriculum.
  const { totalDays, commonDays } = CURRICULUM.programme;
  const lessonsInAll = CURRICULUM.days.filter((d) => isAuthored(d.id)).length;
  return (
    <section data-help="daily-overview" aria-labelledby="overview">
      <Rule weight="heavy" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pt-3">
        <h2 id="overview" className="font-display text-xl font-bold text-ink">{CURRICULUM.programme.title}</h2>
        <SchemaEyebrow table="programme" column="day" type="1..180" />
      </div>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">
        {state.path
          ? `${seq.length}-day plan: the ${commonDays}-day common curriculum, then the ${PATHS.find((p) => p.id === state.path)?.title} path. About ${hours(totalMin)} of study in total, around 2 hours a day.`
          : `${totalDays}-day plan: a ${commonDays}-day common curriculum, then one ${totalDays - commonDays}-day path (Analyst or Engineer). ${lessonsInAll} lessons in all. About ${hours(totalMin)} of study for the common curriculum, around 2 hours a day.`}
        {authored < seq.length && ` ${authored} of ${seq.length} lessons on this plan are written; the rest show their topics and prerequisites.`}
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-surface-border py-4 sm:grid-cols-3 lg:grid-cols-6" aria-label="Programme readings">
        <Reading label="complete" figure={<><CountUp value={stats.percent} format={(n) => `${Math.round(n)}%`} /></>} />
        <Reading label="current day" figure={stats.current ? `Day ${stats.current.day}` : "Done"} />
        <Reading label="completed" figure={<CountUp value={stats.completed} />}><span className="text-xs text-ink-muted"> · {stats.remaining} left</span></Reading>
        <Reading label="mastered" figure={<CountUp value={stats.mastered} />} />
        <Reading label="learning streak" figure={<>{streak} {streak === 1 ? "day" : "days"}</>}><span className="ml-1 align-middle font-sans text-xs"><HelpTooltip id="streak" label="What is the learning streak?" /></span></Reading>
        <Reading label="study time left" figure={hours(stats.remainingMinutes)} />
      </dl>
      <p className="mt-2 font-mono text-xs text-ink-faint">{stats.phase ? `Phase: ${stats.phase.title} · Days ${stats.phase.firstDay}–${stats.phase.lastDay}` : "Programme finished"} · One missed day does not break the streak. Mastered: check 80%+, required exercises passed, revision done.</p>
      <div className="mt-8"><RouteMap view={view} /></div>
    </section>
  );
}

// ── Today ────────────────────────────────────────────────────────────────
/** `placed`: days the placement check placed past (lib/placement.ts). Today's lesson passes over them while any other day is left. */
export function TodayCard({ view, placed }: { view: DailyView; placed?: ReadonlySet<string> }) {
  const { state, seq } = view;
  const day = currentDay(seq, state, placed) ?? currentDay(seq, state);
  const [objectives, setObjectives] = useState<string[]>([]);
  useEffect(() => {
    setObjectives([]);
    if (!day || !isAuthored(day.id)) return;
    let live = true;
    void loadDay(day.id).then((c) => {
      if (live && c) setObjectives(c.sections["Objectives"].split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2)));
    });
    return () => { live = false; };
  }, [day?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!day) {
    return (
      <section data-help="daily-today" aria-labelledby="today">
        <Rule weight="heavy" />
        <h2 id="today" className="mt-3 font-serif text-[2.25rem] font-normal leading-tight text-ink">Programme complete</h2>
        <p className="mt-1 text-sm text-ink-muted">You have completed every day on your path. Use the revision schedule to keep the material fresh.</p>
      </section>
    );
  }
  const authored = isAuthored(day.id);
  const rec = state.days[day.id];
  const continuing = hasActivity(rec);
  const nextReady = authored ? undefined : seq.find((d) => !isDone(state, d.id) && isAuthored(d.id));
  const unmet = prerequisitesOf(day).filter((p) => !isDone(state, p.id));
  const phase = PHASE_BY_ID.get(day.phase);
  return (
    <section data-help="daily-today" aria-labelledby="today">
      <Rule weight="heavy" />
      <div className="grid gap-x-10 gap-y-4 pt-4 lg:grid-cols-[10rem_minmax(0,1fr)]">
        <div aria-hidden="true">
          <p className="font-mono text-[0.6875rem] text-ink-faint">today.day  int</p>
          <p className="font-mono text-[3.5rem] leading-none tracking-tight text-ink tabular-nums">{day.day}</p>
          <p className="mt-1 font-mono text-xs text-ink-muted">of {seq.length < 180 ? "180" : seq.length}</p>
        </div>
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink-muted">Today's learning · {phase?.title} · about {hours(day.minutes)}{day.kind !== "lesson" ? ` · ${day.kind}` : ""} · {authored ? "Lesson ready" : "Lesson in preparation"}</p>
          <h2 id="today" className="mt-2 font-serif text-[clamp(2rem,1.4rem+2.4vw,3.25rem)] font-normal leading-[1.05] tracking-tight text-ink">Day {day.day}: {day.title}</h2>
          <div className="mt-5 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="font-mono text-xs text-ink-faint">{objectives.length ? "By the end of today you can" : "Topics"}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-muted">
                {(objectives.length ? objectives : day.topics).map((t) => <li key={t}><InlineMarkdown source={t} /></li>)}
              </ul>
            </div>
            {unmet.length > 0 && (
              <div className="border-l-2 border-warn pl-4 text-sm">
                <p className="font-semibold text-ink">Not finished yet</p>
                <p className="mt-1 text-ink-muted">This day builds on: {unmet.map((p, i) => <span key={p.id}>{i ? ", " : ""}<Link className="text-ink underline underline-offset-2" to={dayHref(p)}>Day {p.day}</Link></span>)}. You can still start.</p>
              </div>
            )}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <ButtonLink to={dayHref(day)} size="lg">{continuing ? "Continue learning" : authored ? "Start learning" : "View day"} <span aria-hidden="true">→</span></ButtonLink>
            {nextReady && <ButtonLink to={dayHref(nextReady)} variant="secondary" size="lg">Next ready lesson: Day {nextReady.day}</ButtonLink>}
          </div>
          {!authored && <p className="mt-3 text-xs text-ink-faint">This lesson is not written yet. Its topics and prerequisites are shown so you can plan and revise.{nextReady ? " Jump to the next lesson that is ready, or revisit finished days." : ""}</p>}
        </div>
      </div>
    </section>
  );
}

// ── Revision ─────────────────────────────────────────────────────────────
export function RevisionPanel({ view }: { view: DailyView }) {
  const today = useToday();
  const { state, revisions } = view;
  if (!today) return null;
  // Audit C-10: the one due selector (lib/revision.ts `dueItemsOn`) for completed days (`day:`) and missed Daily exercises
  // (`daily:<day>#<exercise>`), so this list agrees with /review. Days with a weak knowledge check stay as an extra reason.
  const why = new Map<string, string[]>();
  const add = (id: string, reason: string) => why.set(id, [...new Set([...(why.get(id) ?? []), reason])]);
  for (const d of dueItemsOn({ progress: view.progress, index: [], exercises: [] }, today)) {
    if (d.ref.startsWith("day:")) add(d.ref.slice(4), "review due");
    else if (d.ref.startsWith("daily:")) { const [dayId, ex] = d.ref.slice(6).split("#"); add(dayId, `exercise ${ex} missed`); }
  }
  for (const id of dueRevisions(state, revisions, today)) add(id, "review due");
  for (const [id, r] of Object.entries(state.days)) if (r.completedAt && r.check && r.check.last < 0.6) add(id, "knowledge check below 60%");
  const ids = [...why.keys()];
  const upcoming = Object.entries(revisions).filter(([k, r]) => k.startsWith("day:") && state.days[k.slice(4)]?.completedAt && r.due > today).sort((a, b) => a[1].due.localeCompare(b[1].due)).slice(0, 3);
  const all = sequenceFor(state.path).concat(BRANCH_DAYS.analyst, BRANCH_DAYS.engineer);
  return (
    <section id="revision" data-help="daily-revision" aria-labelledby="rev-h">
      <Rule weight="heavy" />
      <h2 id="rev-h" className="pt-3 font-display text-xl font-bold text-ink">Revision schedule</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">Completed days come back at growing gaps (1, 3, 7, 14, 30 days). A clean knowledge check moves a day up a step. A missed exercise brings its day back the next day.</p>
      <div className="mt-4">
        {ids.length === 0 ? (
          <p className="text-sm text-ink-muted">{Object.values(state.days).some((r) => r.completedAt) || Object.keys(view.progress.mistakes ?? {}).some((k) => k.startsWith("daily:")) ? "Nothing is due for revision today." : "Finish a day to start its revision schedule."}</p>
        ) : (
          <ul>
            {ids.map((id) => {
              const d = all.find((x) => x.id === id);
              if (!d) return null;
              return (
                <li key={id} className="flex items-baseline justify-between gap-3 border-t border-surface-border py-2 text-sm">
                  <span><span className="font-mono text-xs text-ink-faint">Day {d.day}</span> <span className="font-medium text-ink">{d.title}</span> <span className="text-xs text-ink-muted">· {why.get(id)!.join(" · ")}</span></span>
                  <Link to={dayHref(d)} className="font-medium text-ink underline underline-offset-4">Revise <span aria-hidden="true">→</span></Link>
                </li>
              );
            })}
          </ul>
        )}
        <RowCount className="mt-2" count={ids.length} noun="day" />
        {upcoming.length > 0 && <p className="mt-3 font-mono text-xs text-ink-faint">Next reviews: {upcoming.map(([k, r]) => `Day ${all.find((d) => d.id === k.slice(4))?.day} on ${r.due}`).join(" · ")}</p>}
        <p className="mt-3 text-xs text-ink-faint">Questions and exercises you solved have their own schedule in the <Link className="text-ink underline underline-offset-2" to="/review">revision queue</Link>.</p>
      </div>
    </section>
  );
}

// ── Roadmap ──────────────────────────────────────────────────────────────
/** Roadmap label of a day the placement check placed past. It is not a DayStatus: the day is not done. */
export const PLACED_LABEL = "Placed past";
const STATUS_TEXT: Record<DayStatus, string> = { available: "text-ink-faint", "in-progress": "text-ink", completed: "text-success", revision: "text-warn" };

/**
 * One day of the roadmap. The whole row is the link, so a tap anywhere opens the lesson. It states what a learner needs to choose a
 * day: number, title, topics, planned time, whether the full lesson is written and where they stand (status text at every width).
 */
function DayRow({ day, view, today, isCurrent, placed }: { day: DayMeta; view: DailyView; today: string; isCurrent: boolean; placed?: boolean }) {
  const { state, revisions } = view;
  const status = dayStatus(state.days[day.id], revisions[`day:${day.id}`], today);
  // Placed past by the placement check: shown only while the day is untouched. Any real work shows its real status instead.
  const skipped = Boolean(placed) && status === "available";
  const ready = isAuthored(day.id);
  const unmet = prerequisitesOf(day).filter((p) => !isDone(state, p.id));
  const first = unmet[0];
  return (
    <li className="relative border-t border-surface-border first:border-t-0" data-day={day.day} data-day-id={day.id}>
      <Link to={dayHref(day)} aria-current={isCurrent ? "step" : undefined}
        className={`df-hov group grid grid-cols-[1.5rem_3rem_minmax(0,1fr)] items-baseline gap-x-3 px-2 py-2.5 ${isCurrent ? "border-l-2 border-ink" : ""}`}>
        <span className="self-start pt-0.5">{skipped ? <ChevronsRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden /> : <StatusIcon status={status} current={isCurrent} />}</span>
        <span className="font-mono text-xs text-ink-faint tabular-nums">Day {day.day}</span>
        <span className="min-w-0">
          <span className={`block text-sm ${isCurrent ? "font-bold" : "font-medium"} ${status === "completed" ? "text-ink-muted" : "text-ink"} group-hover:underline`}>{day.title}</span>
          {day.topics.length > 0 && <span className="mt-0.5 block text-xs text-ink-muted sm:truncate">{day.topics.join(" · ")}</span>}
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-ink-faint">
            <span>{hours(day.minutes)}</span>
            <span className={ready ? "text-ink-muted" : "text-warn"}>{ready ? "Full lesson ready" : "Lesson in preparation"}</span>
            {day.kind !== "lesson" && <span className="text-ink-muted">{day.kind}</span>}
            <span className={skipped ? "text-ink-muted" : STATUS_TEXT[status]}>{skipped ? PLACED_LABEL : STATUS_LABEL[status]}</span>
          </span>
          {first && status !== "completed" && !skipped && !(unmet.length === 1 && first.day === day.day - 1) && <span className="mt-1 block text-[11px] text-warn">Needs Day {first.day}{unmet.length > 1 ? ` and ${unmet.length - 1} more` : ""} first</span>}
        </span>
      </Link>
    </li>
  );
}

function PhaseRow({ phase, view, today, defaultOpen, currentId, forceOpen, placed }: { phase: PhaseMeta; view: DailyView; today: string; defaultOpen: boolean; currentId?: string; forceOpen?: { at: number; open: boolean }; placed?: ReadonlySet<string> }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (forceOpen) setOpen(forceOpen.open); }, [forceOpen]);
  const days = CURRICULUM.days.filter((d) => d.phase === phase.id);
  const done = days.filter((d) => isDone(view.state, d.id)).length;
  const ready = days.filter((d) => isAuthored(d.id)).length;
  return (
    <div id={`phase-${phase.id}`} className="scroll-mt-20 border-t border-surface-border">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="df-hov relative grid w-full gap-x-6 gap-y-1 px-2 py-4 pr-10 text-left md:grid-cols-[minmax(0,1fr)_13rem]">
        <span className="min-w-0">
          <span className="block font-semibold text-ink">{phase.title}</span>
          <span className="block font-mono text-xs text-ink-faint">Days {phase.firstDay}–{phase.lastDay} · {ready === days.length ? "all lessons ready" : `${ready} of ${days.length} lessons ready`}{days.some((d) => placed?.has(d.id)) ? " · placed past by your placement check" : ""}</span>
          <span className="mt-1 block text-sm text-ink-muted">{phase.summary}</span>
        </span>
        <span className="block self-center"><HeatBar value={done} max={days.length} label={`${phase.title} progress`} showValue valueText={`${done}/${days.length}`} /></span>
        <span aria-hidden="true" className="absolute right-3 top-4 font-mono text-ink-muted">{open ? "−" : "+"}</span>
      </button>
      <div className="collapse-grid" data-open={open ? "true" : "false"}>
        <div>
          {open && (
            <ol className="stagger px-1 pb-3">
              {days.map((d) => <DayRow key={d.id} day={d} view={view} today={today} isCurrent={d.id === currentId} placed={placed?.has(d.id)} />)}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Open day": type a day number and go straight to that lesson on the roadmap's path (the common core below 91). */
function JumpToDay({ path }: { path: BranchId | undefined }) {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const n = Number(value);
  function go(e: React.FormEvent) {
    e.preventDefault();
    const num = Math.trunc(n);
    if (!value.trim() || !Number.isFinite(n) || num !== n || num < 1 || num > 180) { setError("Enter a day from 1 to 180."); return; }
    const day = num <= 90 ? findDay("common", num) : path ? findDay(path, num) : undefined;
    if (!day) { setError("Days 91–180 depend on your path. Choose or preview a path first."); return; }
    setError("");
    navigate(dayHref(day));
  }
  return (
    <form onSubmit={go} className="flex flex-wrap items-center gap-2" aria-label="Open a day">
      <label htmlFor="jump-day" className="text-sm font-medium text-ink">Open day</label>
      <input id="jump-day" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => { setValue(e.target.value); setError(""); }} placeholder="1–180" aria-invalid={error ? true : undefined} aria-describedby={error ? "jump-day-err" : undefined}
        className="h-9 w-24 border border-[color:var(--color-border-strong)] bg-surface-raised px-3 font-mono text-sm text-ink placeholder:text-ink-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-ink" />
      <Button type="submit" size="sm" variant="secondary">Go</Button>
      {error && <span id="jump-day-err" role="alert" className="text-xs text-warn">{error}</span>}
    </form>
  );
}

const LEGEND: { status: DayStatus; text: string }[] = [
  { status: "available", text: "Available" }, { status: "in-progress", text: "In progress" },
  { status: "completed", text: "Completed" }, { status: "revision", text: "Revision required" },
];

export function Roadmap({ view, previewPath, placed }: { view: DailyView; previewPath?: BranchId; placed?: ReadonlySet<string> }) {
  const today = useToday() ?? "";
  const shown = previewPath ?? view.path;
  const phases = phasesFor(shown);
  const cur = currentDay(view.seq, view.state, placed) ?? currentDay(view.seq, view.state);
  const { search } = useLocation();
  const [force, setForce] = useState<{ at: number; open: boolean } | undefined>();
  const focusPhase = useMemo(() => new URLSearchParams(search).get("phase"), [search]);
  // Coming back from a lesson (?phase=<id>) opens that phase and brings it into view. The URL is the only input; nothing is stored.
  useEffect(() => {
    if (!focusPhase) return;
    const el = document.getElementById(`phase-${focusPhase}`);
    if (!el) return;
    setForce({ at: Date.now(), open: true });
    window.setTimeout(() => el.scrollIntoView?.({ block: "start" }), 60);
  }, [focusPhase]);
  const setAll = (open: boolean) => setForce({ at: Date.now(), open });
  return (
    <section id="roadmap" data-help="daily-roadmap" aria-labelledby="roadmap-h" className="scroll-mt-20">
      <Rule weight="heavy" />
      <h2 id="roadmap-h" className="pt-3 font-display text-xl font-bold text-ink">{previewPath ? `Preview: ${PATHS.find((p) => p.id === previewPath)?.title} roadmap` : "Day-by-day roadmap"}</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">Open any day at any time. Click anywhere on a day to open its full lesson. Days whose earlier topics are unfinished say so, and nothing is locked.</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <JumpToDay path={shown} />
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>Expand all phases</Button>
          <Button size="sm" variant="ghost" onClick={() => setAll(false)}>Collapse all</Button>
        </div>
      </div>
      <ul className="mb-3 mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-ink-muted" aria-label="Status legend">
        {LEGEND.map((l) => <li key={l.status} className="inline-flex items-center gap-1.5"><StatusIcon status={l.status} /> {l.text}</li>)}
        {placed && placed.size > 0 && <li className="inline-flex items-center gap-1.5"><ChevronsRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden /> {PLACED_LABEL} (not completed)</li>}
      </ul>
      {!shown && <p className="mb-3 border-l-2 border-surface-border pl-3 text-sm text-ink-muted">The roadmap shows the 90 common days. Choose a path above (or preview one) to see days 91–180.</p>}
      {previewPath && previewPath !== view.path && <p className="mb-3 border-l-2 border-ink pl-3 text-sm text-ink-muted" role="status">You are previewing the {PATHS.find((p) => p.id === previewPath)?.title} path. Opening a day here does not change your path or your progress.</p>}
      <div className="border-b border-surface-border">
        {phases.map((p) => (
          <PhaseRow key={`${p.id}-${previewPath ?? ""}`} phase={p} view={view} today={today} currentId={previewPath ? undefined : cur?.id} placed={placed}
            defaultOpen={previewPath ? p.firstDay === 91 : cur?.phase === p.id} forceOpen={force} />
        ))}
      </div>
      <RowCount className="mt-2" count={phases.length} noun="phase" />
    </section>
  );
}

// ── Calendar ─────────────────────────────────────────────────────────────
// Every state has a mark as well as a fill: a tick, a letter, a ring, a dot, so colour is never the only cue.
const CELL: Record<CalendarKind, string> = {
  completed: "bg-heat-3 text-on-accent",
  active: "bg-heat-2/50 text-ink",
  revision: "bg-heat-4 text-on-accent",
  today: "bg-surface-raised text-ink outline outline-2 -outline-offset-2 outline-ink",
  upcoming: "border border-dashed border-[color:var(--color-border-strong)] text-ink-muted",
  future: "border border-surface-border text-ink-faint",
  missed: "text-ink-faint",
};
const MARK: Record<CalendarKind, string> = { completed: "✓", active: "·", revision: "R", today: "▸", upcoming: "", future: "", missed: "" };
const CAL_LEGEND: { kind: CalendarKind; text: string }[] = [
  { kind: "completed", text: "Day completed" }, { kind: "active", text: "Studied" }, { kind: "today", text: "Today" },
  { kind: "revision", text: "Revision" }, { kind: "upcoming", text: "Upcoming" }, { kind: "missed", text: "No activity (no penalty)" },
];

export function LearningCalendar({ view }: { view: DailyView }) {
  const today = useToday();
  const cells = useMemo(() => (today ? buildCalendar(view.seq, view.state, view.revisions, today) : []), [today, view.seq, view.state, view.revisions]);
  if (!today) return null;
  const lead = new Date(`${cells[0].date}T00:00:00Z`).getUTCDay();
  const offset = (lead + 6) % 7; // weeks start on Monday
  return (
    <section data-help="daily-calendar" aria-labelledby="cal-h">
      <Rule weight="heavy" />
      <h2 id="cal-h" className="pt-3 font-display text-xl font-bold text-ink">Learning calendar</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">Your last four weeks and the next two. Missing a day changes nothing: your place and progress are kept, and upcoming lessons simply wait.</p>
      <div className="mt-4 max-w-lg">
        <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px] text-ink-faint" aria-hidden>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1" role="list" aria-label="Calendar">
          {Array.from({ length: offset }, (_, i) => <span key={`b${i}`} />)}
          {cells.map((c) => {
            const label = [c.date, c.kind === "missed" ? "no activity" : c.kind, c.completed.length ? `completed ${c.completed.length}` : "", c.planned ? `planned: Day ${c.planned.day} ${c.planned.title}` : "", c.revisions.length ? `${c.revisions.length} revision due` : ""].filter(Boolean).join(", ");
            return (
              <span key={c.date} role="listitem" title={label} aria-label={label}
                className={`relative flex aspect-square items-center justify-center font-mono text-xs font-semibold tabular-nums ${CELL[c.kind]}`}>
                {Number(c.date.slice(8))}
                {MARK[c.kind] && <span aria-hidden="true" className="absolute right-0.5 top-0 text-[9px] leading-none">{MARK[c.kind]}</span>}
              </span>
            );
          })}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-ink-muted">
        {CAL_LEGEND.map((l) => <li key={l.kind} className="inline-flex items-center gap-1.5"><span className={`relative inline-block h-3.5 w-3.5 ${CELL[l.kind]}`}><span aria-hidden="true" className="absolute inset-0 text-center text-[9px] leading-[14px]">{MARK[l.kind]}</span></span> {l.text}</li>)}
      </ul>
    </section>
  );
}
