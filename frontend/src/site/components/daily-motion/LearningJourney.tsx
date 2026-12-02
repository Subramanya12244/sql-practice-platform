import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, CircleDot, GitFork, PlayCircle } from "lucide-react";
import { Badge, Card, SectionHeader } from "../ui";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { useFirstView } from "../dash/useFirstView";
import type { DailyView } from "../../lib/useDaily";
import { STATUS_WORDS, journeyMilestones, segmentAfter, type Milestone, type MilestoneStatus } from "./journeyModel";
import "./journey.css";

const TONE: Record<MilestoneStatus, "success" | "accent" | "info" | "neutral"> = { completed: "success", current: "accent", started: "info", upcoming: "neutral" };

function NodeIcon({ status }: { status: MilestoneStatus }) {
  const cls = "h-5 w-5";
  if (status === "completed") return <CheckCircle2 className={`${cls} text-success`} aria-hidden />;
  if (status === "current") return <PlayCircle className={`${cls} text-accent`} aria-hidden />;
  if (status === "started") return <CircleDot className={`${cls} text-info`} aria-hidden />;
  return <Circle className={`${cls} text-ink-faint`} aria-hidden />;
}

/**
 * One curved segment from this milestone's node down to the next one. It stretches with the item (preserveAspectRatio none) so
 * no measuring is needed: the server markup is already the final picture. The faint line is the whole way; the bright line on
 * top is how far this phase is done (`pathLength` normalised to 1, so `dashoffset` is the unfinished share).
 */
function Segment({ status, share }: { status: MilestoneStatus; share: number }) {
  const state = segmentAfter(status);
  const lit = state === "done" ? 1 : state === "active" ? share : 0;
  const d = "M24 0 C 6 34, 42 66, 24 100";
  return (
    <svg className="dj-seg" data-state={state} viewBox="0 0 48 100" preserveAspectRatio="none" aria-hidden focusable="false">
      <path className="dj-seg__base" d={d} pathLength={1} />
      {lit > 0 && <path className="dj-seg__lit" d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - lit} />}
    </svg>
  );
}

function Item({ m, last }: { m: Milestone; last: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate);
  const share = m.total > 0 ? m.done / m.total : 0;
  return (
    <li ref={ref} className="dj-item" data-status={m.status} data-fv={phase} aria-current={m.status === "current" ? "step" : undefined}>
      <span className="dj-node" aria-hidden><NodeIcon status={m.status} /></span>
      {!last && <Segment status={m.status} share={share} />}
      <div className="dj-card">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-display text-base font-bold text-ink">{m.title}</h3>
          <span className="text-xs text-ink-faint">Days {m.firstDay}–{m.lastDay}</span>
        </div>
        <p className="mt-1 text-sm text-ink-muted">{m.summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <Badge tone={TONE[m.status]}>{STATUS_WORDS[m.status]}</Badge>
          <span className="tabular-nums text-ink-muted">{m.done} of {m.total} days done</span>
          <Link to={m.href} className="font-semibold text-accent hover:underline">{m.action}</Link>
        </div>
      </div>
    </li>
  );
}

/**
 * The learning journey: every phase of the programme as a milestone on one connected path. The ordered list is the whole
 * content (title, days, status in words, progress as numbers, a link); the curves between the nodes only show how far each
 * phase is done. All progress comes from `journeyMilestones`, which uses lib/dailyProgress.ts. On first view of each milestone
 * (below the fold only) the card rises in and its segment draws downward once; reduced motion shows everything as is.
 */
export function LearningJourney({ view }: { view: DailyView }) {
  const milestones = useMemo(() => journeyMilestones(view.path, view.state), [view.path, view.state]);
  return (
    <section data-help="daily-journey" aria-labelledby="journey-h">
      <SectionHeader id="journey-h" title="Your learning journey" description="Each phase of the programme is a milestone. The line between milestones fills as you finish days." />
      <Card>
        <ol className="dj-path" aria-label="Programme milestones in order">
          {milestones.map((m, i) => <Item key={m.id} m={m} last={i === milestones.length - 1 && !!view.path} />)}
          {!view.path && (
            <li className="dj-item dj-item--fork">
              <span className="dj-node" aria-hidden><GitFork className="h-5 w-5 text-secondary" /></span>
              <div className="dj-card">
                <h3 className="font-display text-base font-bold text-ink">Choose your path</h3>
                <p className="mt-1 text-sm text-ink-muted">Days 91–180 follow Data Analyst or Data Engineer. Choose in "Your path" and the milestones for that path appear here, with everything you have done kept.</p>
              </div>
            </li>
          )}
        </ol>
      </Card>
    </section>
  );
}
