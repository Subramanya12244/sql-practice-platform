import { useEffect, useMemo } from "react";
import { HeatBar, RowCount, Rule } from "../ledger";
import { sequenceFor, type BranchId } from "../../lib/daily";
import { branchLabel, studyAnalytics, studySec } from "../../lib/dailyStudy";
import { sweepDailyStudy } from "../../lib/dailyStudyStore";
import { formatDuration } from "../../lib/solveSessions";
import { useToday, type DailyView } from "../../lib/useDaily";
import { HelpTooltip } from "../../help/HelpTooltip";

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * Active study time per lesson, week and phase. Time is a record of presence (visible tab, recent activity), never a score:
 * it does not affect completion, mastery or the streak. Analyst and Engineer time are kept apart.
 */
export function StudyTimePanel({ view }: { view: DailyView }) {
  const today = useToday();
  const { state, seq } = view;
  // Commit timers left behind by a closed tab, so the numbers below are current.
  useEffect(() => { sweepDailyStudy(); }, []);
  const a = useMemo(() => (today ? studyAnalytics(state, seq, today) : null), [state, seq, today]);
  const branches = useMemo(() => {
    if (!today) return [];
    return (["analyst", "engineer"] as BranchId[]).map((b) => {
      const days = sequenceFor(b).filter((d) => d.path === b);
      const ids = new Set(days.map((d) => d.id));
      const sec = Object.entries(state.days).filter(([id]) => ids.has(id)).reduce((n, [, r]) => n + studySec(r), 0);
      return { id: b, sec };
    }).filter((b) => b.sec > 0);
  }, [state, today]);
  if (!a) return null;
  const empty = a.totalSec === 0;
  const maxWeek = Math.max(1, ...a.weeks.map((w) => w.sec));
  const maxPhase = Math.max(1, ...a.byPhase.map((p) => p.sec));
  const fig = (label: string, value: string, hint: string) => (
    <div className="min-w-0 lg:border-l border-surface-border lg:pl-4 lg:first:border-l-0 lg:first:pl-0">
      <dt className="font-mono text-[0.6875rem] text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-mono text-xl tabular-nums text-ink">{value}</dd>
      <dd className="mt-0.5 text-xs text-ink-muted">{hint}</dd>
    </div>
  );
  return (
    <section data-help="daily-study-time" aria-labelledby="study-time">
      <Rule weight="heavy" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pt-3">
        <h2 id="study-time" className="font-display text-xl font-bold text-ink">Study time</h2>
        <HelpTooltip id="study-timer" label="What counts as study time?" />
      </div>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">Active time on lessons: only while a lesson tab is open and you are there. It never affects completion or your streak.</p>
      {empty ? (
        <p className="mt-4 text-sm text-ink-muted">Open a lesson and the timer starts by itself. Your time per lesson, week and phase appears here.</p>
      ) : (
        <div className="mt-4 space-y-8">
          <dl data-help="study-time-stats" className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-surface-border py-4 lg:grid-cols-4">
            {fig("Today", formatDuration(a.todaySec), "Active study time")}
            {fig("This week", formatDuration(a.thisWeekSec), "Last 7 days")}
            {fig("Total", formatDuration(a.totalSec), `${a.daysStudied} lessons · ${a.sessions} sessions`)}
            {fig("Per completed lesson", a.avgPerCompletedSec ? formatDuration(a.avgPerCompletedSec) : "No data",
              a.vsBudget.lessons ? `Plan ${a.vsBudget.plannedMin} min · actual ${a.vsBudget.actualMin} min (${a.vsBudget.lessons} lessons)` : "After your first completed lesson")}
          </dl>
          <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
            <div>
              <h3 className="font-display text-base font-bold text-ink">Last 8 weeks</h3>
              <ul data-help="study-time-weeks" className="mt-2" aria-label="Study time by week">
                {a.weeks.map((w) => (
                  <li key={w.start} className="flex items-center gap-3 border-t border-surface-border py-1.5 text-xs">
                    <span className="w-28 shrink-0 font-mono text-ink-faint">{shortDate(w.start)}–{shortDate(w.end)}</span>
                    <HeatBar className="flex-1" value={w.sec} max={maxWeek} label={`${shortDate(w.start)} to ${shortDate(w.end)}`} />
                    <span className="w-16 shrink-0 text-right font-mono tabular-nums text-ink-muted">{w.sec ? formatDuration(w.sec) : "–"}</span>
                  </li>
                ))}
              </ul>
              <RowCount className="mt-1" count={a.weeks.length} noun="week" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink">By phase</h3>
              <ul data-help="study-time-phases" className="mt-2" aria-label="Study time by phase">
                {a.byPhase.map((p) => (
                  <li key={p.phase} className="flex items-center gap-3 border-t border-surface-border py-1.5 text-xs">
                    <span className="w-40 shrink-0 truncate text-ink-muted" title={p.title}>{p.title}</span>
                    <HeatBar className="flex-1" value={p.sec} max={maxPhase} label={p.title} />
                    <span className="w-16 shrink-0 text-right font-mono tabular-nums text-ink-muted">{formatDuration(p.sec)}</span>
                  </li>
                ))}
              </ul>
              <RowCount className="mt-1" count={a.byPhase.length} noun="phase" />
              {branches.length > 0 && (
                <p className="mt-3 font-mono text-xs text-ink-muted">
                  {branches.map((b) => `${branchLabel(b.id)}: ${formatDuration(b.sec)}`).join(" · ")}
                </p>
              )}
            </div>
          </div>
          {a.awaySec > 0 && <p className="text-xs text-ink-faint">{formatDuration(a.awaySec)} away from lessons (paused, hidden tab or idle) is not counted.</p>}
        </div>
      )}
    </section>
  );
}
