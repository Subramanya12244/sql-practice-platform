/**
 * The learning journey as data: one milestone per programme phase, in order, for the path the learner follows. Pure.
 * Day completion and "current day" come from lib/dailyProgress.ts (`isDone`, `currentDay`); nothing about progress is
 * re-defined here. A milestone is "completed" when every day of the phase is done, "current" when the learner's current day
 * lies in it, "started" when some of its days are done but it is not the current one, and "upcoming" otherwise.
 */
import { CURRICULUM, dayHref, phasesFor, sequenceFor, type BranchId, type DayMeta } from "../../lib/daily";
import { currentDay, dayStatus, isDone, type DailyState, type DayStatus } from "../../lib/dailyProgress";
import type { RevItem } from "../../lib/revision";

export type MilestoneStatus = "completed" | "current" | "started" | "upcoming";

export interface Milestone {
  id: string;
  title: string;
  summary: string;
  firstDay: number;
  lastDay: number;
  total: number;
  done: number;
  status: MilestoneStatus;
  /** Where the learner goes next in this phase: its first unfinished day, or its first day when it is complete. */
  href: string;
  /** Link text, in words: "Continue Day 31", "Review Day 1", "Start Day 46". */
  action: string;
}

export const STATUS_WORDS: Record<MilestoneStatus, string> = {
  completed: "Completed", current: "In progress: you are here", started: "Started", upcoming: "Not started",
};

/** The segment that leaves a milestone toward the next one: filled when this milestone is complete, part-lit when begun. */
export type SegmentState = "done" | "active" | "future";
export const segmentAfter = (s: MilestoneStatus): SegmentState => (s === "completed" ? "done" : s === "current" || s === "started" ? "active" : "future");

const first = (days: DayMeta[]) => days.reduce<DayMeta | undefined>((a, d) => (!a || d.day < a.day ? d : a), undefined);

export function journeyMilestones(path: BranchId | undefined, state: DailyState): Milestone[] {
  const seq = sequenceFor(path);
  const cur = currentDay(seq, state);
  return phasesFor(path).map((p) => {
    const days = CURRICULUM.days.filter((d) => d.phase === p.id);
    const done = days.filter((d) => isDone(state, d.id)).length;
    const next = first(days.filter((d) => !isDone(state, d.id))) ?? first(days);
    const status: MilestoneStatus = days.length > 0 && done === days.length ? "completed" : cur?.phase === p.id ? "current" : done > 0 ? "started" : "upcoming";
    const verb = status === "completed" ? "Review" : done > 0 ? "Continue" : "Start";
    return {
      id: p.id, title: p.title, summary: p.summary, firstDay: p.firstDay, lastDay: p.lastDay, total: days.length, done, status,
      href: next ? dayHref(next) : "/daily", action: next ? `${verb} Day ${next.day}` : "Open daily learning",
    };
  });
}

/** Share of the whole journey that is finished, 0..1, from the same day counts (for the path's drawn fill). */
export function journeyShare(milestones: Pick<Milestone, "done" | "total">[]): number {
  const total = milestones.reduce((s, m) => s + m.total, 0);
  return total > 0 ? milestones.reduce((s, m) => s + m.done, 0) / total : 0;
}

// ── Route map: the days of a phase as ticks ──────────────────────────────────────────────────────────────────────────────

/** A tick's height as steps of four: nothing yet (a hairline), in progress, revision due, completed. Height is the non-colour cue. */
export const TICK_STEP: Record<DayStatus, 0 | 2 | 3 | 4> = { available: 0, "in-progress": 2, revision: 3, completed: 4 };

export interface Tick { id: string; day: number; title: string; href: string; status: DayStatus; step: 0 | 2 | 3 | 4; current: boolean }

/** One tick per day of a phase, in day order. Status comes from `dayStatus` (lib/dailyProgress.ts); the current day from `currentDay`. */
export function phaseTicks(phaseId: string, state: DailyState, revisions: Record<string, RevItem>, today: string, currentId: string | undefined): Tick[] {
  return CURRICULUM.days.filter((d) => d.phase === phaseId).sort((a, b) => a.day - b.day).map((d) => {
    const status = dayStatus(state.days[d.id], revisions[`day:${d.id}`], today);
    return { id: d.id, day: d.day, title: d.title, href: dayHref(d), status, step: TICK_STEP[status], current: d.id === currentId };
  });
}
