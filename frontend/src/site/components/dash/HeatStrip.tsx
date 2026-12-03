import { useMemo, useRef } from "react";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { RowCount } from "../ledger";
import { useFirstView } from "./useFirstView";
import { CELL_LEGEND, STRIP_WEEKS, WEEKDAYS, dayText, monthLabels, stripSummary, type StripWeek } from "./dashModel";
import "./dash.css";

/** Before the browser knows the learner's day the strip is the same 26 empty columns the server rendered. */
const BLANK: StripWeek[] = Array.from({ length: STRIP_WEEKS }, (_, w) => ({
  start: `blank-${w}`,
  days: Array.from({ length: 7 }, (_, d) => ({ day: `blank-${w}-${d}`, count: null, active: false, level: 0 as const, future: false })),
}));

/**
 * The heat strip: 26 weeks of learning activity as seven ruled rows (Monday to Sunday), one column per week. A cell is a bar
 * that stands on its row's rule: its HEIGHT is the step (nothing, 1, 2 to 3, 4 to 6, 7 or more actions) and its colour is the
 * steel, ember, hot ramp, so the picture reads without the hue. The grid is decorative for assistive technology; a table with
 * one row per week carries every day in words, and the line below the strip says the totals. It draws in once, the first time
 * it scrolls into view (clip-path, no layout), and is simply there under reduced motion.
 */
export function HeatStrip({ weeks, today }: { weeks: StripWeek[] | null; today: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate && weeks !== null);
  const cols = weeks ?? BLANK;
  const sum = useMemo(() => (weeks ? stripSummary(weeks) : null), [weeks]);
  const months = useMemo(() => (weeks ? monthLabels(weeks) : cols.map(() => "")), [weeks, cols]);

  return (
    <div>
      <div ref={ref} className="df-strip" data-fv={phase} aria-hidden="true" data-testid="heat-strip">
        <div className="df-strip__row df-strip__months">
          <span />
          {months.map((m, i) => <span key={i} className="df-strip__month">{m}</span>)}
          <span />
        </div>
        {WEEKDAYS.map((name, r) => (
          <div key={name} className="df-strip__row" style={{ ["--df-i" as string]: r }}>
            <span className="df-strip__wd">{name}</span>
            {cols.map((w) => {
              const d = w.days[r];
              return <span key={d.day} className="df-day" data-level={d.level} data-future={d.future ? "true" : undefined} data-today={today !== null && d.day === today ? "true" : undefined} title={weeks ? dayText(d) : undefined} />;
            })}
            <span className="df-strip__sum">{sum ? sum.byWeekday[r] : ""}</span>
          </div>
        ))}
      </div>

      {weeks && (
        <div className="sr-only"><table>
          <caption>Learning actions per day over the last {STRIP_WEEKS} weeks, one row per week. A number is the actions recorded that day; "active" is a day with activity whose count is no longer kept; a dash is a day that has not happened yet.</caption>
          <thead><tr><th scope="col">Week starting</th>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.start}><th scope="row">{w.start}</th>{w.days.map((d) => <td key={d.day}>{d.future ? "-" : d.count ?? (d.active ? "active" : "0")}</td>)}</tr>
            ))}
          </tbody>
        </table></div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <ul className="df-legend" aria-label="How to read the strip: bar height and colour step by actions in a day">
          {CELL_LEGEND.map((l) => (
            <li key={l.level}><span className="df-day df-day--key" data-level={l.level} aria-hidden="true" /><span>{l.text}</span></li>
          ))}
          <li><span className="df-day df-day--key" data-level="0" data-today="true" aria-hidden="true" /><span>today</span></li>
        </ul>
        <p className="font-mono text-xs tabular-nums text-ink-muted" data-testid="strip-summary">
          {sum === null ? "Reading your activity" : sum.activeDays === 0 ? "No activity in 26 weeks" : <>{sum.activeDays} active {sum.activeDays === 1 ? "day" : "days"}{sum.total > 0 ? ` · ${sum.total} actions` : ""}{sum.busiest ? ` · busiest ${sum.busiest.day} (${sum.busiest.count})` : ""}</>}
        </p>
      </div>
      {sum && sum.activeDays === 0 && (
        <p className="mt-2 text-sm text-ink-muted">Solve a question, read a note or pass an exercise and the strip starts to fill, one bar per day.</p>
      )}
      <p className="mt-1 text-xs text-ink-faint">Action counts are kept for the last 60 days; an older active day shows as one step.</p>
      <RowCount className="mt-2" count={sum?.activeDays ?? 0} noun="active day" />
    </div>
  );
}
