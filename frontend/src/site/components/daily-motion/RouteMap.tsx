import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { currentDay } from "../../lib/dailyProgress";
import { useFirstView } from "../dash/useFirstView";
import { useToday, type DailyView } from "../../lib/useDaily";
import { STATUS_WORDS, journeyMilestones, phaseTicks, type Milestone, type MilestoneStatus } from "./journeyModel";
import "./route.css";

const GLYPH: Record<MilestoneStatus, string> = { completed: "●", current: "◆", started: "◐", upcoming: "○" };
const TICK_WORD: Record<number, string> = { 0: "not started", 2: "in progress", 3: "revision due", 4: "completed" };

/**
 * One station on the route: a node on the track, the phase name in the serif, what it covers, and its days as ticks. A tick is a
 * bar standing on a baseline: height is its state (a hairline for not started, half for in progress, three quarters for revision
 * due, full for completed) and the colour warms from steel to ember as the day is done. The ticks are a picture for the
 * pointer (click or tap one to open that day); the list under "Day-by-day roadmap" and the station's own link are the keyboard
 * and screen reader path, so the ticks are skipped by both. The lit part of the rail is how far the phase is done.
 */
function Station({ m, today, currentId, view, last }: { m: Milestone; today: string; currentId: string | undefined; view: DailyView; last: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate);
  const ticks = useMemo(() => phaseTicks(m.id, view.state, view.revisions, today, currentId), [m.id, view.state, view.revisions, today, currentId]);
  const share = m.total > 0 ? m.done / m.total : 0;
  const here = ticks.find((t) => t.current);
  return (
    <li ref={ref} className="rm-station" data-status={m.status} data-last={last ? "true" : undefined} data-fv={phase} aria-current={m.status === "current" ? "step" : undefined} style={{ ["--rm-share" as string]: m.status === "completed" ? 1 : share }}>
      <span className="rm-rail" aria-hidden="true"><span className="rm-rail__lit" /></span>
      <span className="rm-node chamfer chamfer-sm" aria-hidden="true" />
      <div className="rm-body">
        <div className="rm-head">
          <h3 className="rm-name">{m.title}</h3>
          <p className="rm-meta"><span aria-hidden="true">{GLYPH[m.status]} </span>{STATUS_WORDS[m.status]} · Days {m.firstDay} to {m.lastDay} · <span className="tabular-nums">{m.done} of {m.total} days done</span></p>
        </div>
        <p className="rm-summary">{m.summary}</p>
        <div className="rm-ticks" aria-hidden="true">
          {ticks.map((t) => (
            <Link key={t.id} to={t.href} tabIndex={-1} className="rm-tick" data-step={t.step} data-current={t.current ? "true" : undefined}
              title={`Day ${t.day}: ${t.title} (${TICK_WORD[t.step]})`}><span className="rm-tick__bar" /></Link>
          ))}
        </div>
        {here && <p className="rm-here"><span aria-hidden="true">▲ </span>You are here: Day {here.day}</p>}
        <p className="mt-3"><Link to={m.href} className="rm-go">{m.action} <span aria-hidden="true">→</span></Link></p>
      </div>
    </li>
  );
}

/**
 * The programme as a route map: one continuous track down the page, a station per phase, a tick per day. The track draws once
 * on first view (each station's lit rail scales from its top, only below the fold; transform only). The ordered list is the
 * whole content (name, days, status in words, progress as numbers, a link); every number comes from `journeyMilestones` and
 * `phaseTicks`, which use lib/dailyProgress.ts.
 */
export function RouteMap({ view }: { view: DailyView }) {
  const today = useToday() ?? "";
  const milestones = useMemo(() => journeyMilestones(view.path, view.state), [view.path, view.state]);
  const cur = useMemo(() => currentDay(view.seq, view.state)?.id, [view.seq, view.state]);
  return (
    <div data-help="daily-journey" className="rm">
      <ol className="rm-track" aria-label="Programme stations in order">
        {milestones.map((m, i) => <Station key={m.id} m={m} today={today} currentId={cur} view={view} last={i === milestones.length - 1 && !!view.path} />)}
        {!view.path && (
          <li className="rm-station rm-station--fork" data-last="true">
            <span className="rm-rail" aria-hidden="true" />
            <span className="rm-node chamfer chamfer-sm" aria-hidden="true" />
            <div className="rm-body">
              <h3 className="rm-name">Choose your path</h3>
              <p className="rm-meta">Days 91 to 180 · two branches</p>
              <p className="rm-summary">Days 91 to 180 follow Data Analyst or Data Engineer. Choose in "Your path" and the stations for that path appear here, with everything you have done kept.</p>
              <p className="mt-3"><a href="#your-path" className="rm-go">Choose a path <span aria-hidden="true">↓</span></a></p>
            </div>
          </li>
        )}
      </ol>
      <ul className="rm-legend" aria-label="How to read the ticks: height and colour step with the state of the day">
        <li><span className="rm-tick rm-tick--key" data-step="0" aria-hidden="true"><span className="rm-tick__bar" /></span>not started</li>
        <li><span className="rm-tick rm-tick--key" data-step="2" aria-hidden="true"><span className="rm-tick__bar" /></span>in progress</li>
        <li><span className="rm-tick rm-tick--key" data-step="3" aria-hidden="true"><span className="rm-tick__bar" /></span>revision due</li>
        <li><span className="rm-tick rm-tick--key" data-step="4" aria-hidden="true"><span className="rm-tick__bar" /></span>completed</li>
        <li><span aria-hidden="true">▲</span>today's day</li>
      </ul>
    </div>
  );
}
