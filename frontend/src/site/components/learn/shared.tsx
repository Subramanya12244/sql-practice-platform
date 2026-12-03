import { useMemo } from "react";
import { usePage } from "../../SiteApp";
import { useDaily, useMasteredIds, useMounted } from "../../lib/useDaily";
import { getProjectProgress } from "../../lib/projects";
import type { LearnHubData } from "../../lib/learnLoad";
import type { PathContext } from "../../lib/learnPaths";
import { LEVELS, durationLabel, type TopicStatus } from "../../lib/learnTopics";
import { HeatGlyph } from "../ledger";
import "./learn.css";

/** A level as a four-step glyph and its word (Beginner 1 of 4 to Expert 4 of 4): the word is the primary cue, the glyph the second. */
export function LevelMark({ level, className = "" }: { level: string; className?: string }) {
  const rank = (LEVELS as readonly string[]).indexOf(level);
  return <HeatGlyph className={className} level={rank + 1} max={LEVELS.length} label={level} showLabel />;
}

const STATUS_GLYPH: Record<TopicStatus, string> = { new: "○", started: "◐", learned: "●" };

/** A topic's status in words with a glyph (open, half, filled): never colour alone. */
export function StatusMark({ status, label }: { status: TopicStatus; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-xs text-ink-muted">
      <span aria-hidden="true" className={status === "new" ? "text-ink-faint" : "text-ink"}>{STATUS_GLYPH[status]}</span>
      <span>{label}</span>
    </span>
  );
}

export function TopicDuration({ minutes }: { minutes: number }) {
  return <span className="ln-mono text-xs text-ink-faint">{durationLabel(minutes)}</span>;
}

/** "2 days ago". Only called after mount, so the prerendered HTML never contains a time that depends on when it was built. */
export function ago(iso: string, now = Date.now()): string {
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "recently";
  const min = Math.floor(ms / 60000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  if (d < 31) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const NO_PROJECT_PROGRESS = () => ({ tasks: {}, checklist: {} });

/**
 * Everything the hub pages derive progress from, in one place: the page's compact hub data plus the learner's existing
 * progress. Server render and first client render see an empty record, so hydration matches; the real values follow.
 */
export function useLearnModel(): { hub: LearnHubData | undefined; ctx: PathContext | null; view: ReturnType<typeof useDaily>; mounted: boolean } {
  const { data } = usePage();
  const hub = data.learnHub;
  const view = useDaily();
  const masteredIds = useMasteredIds(view.state);
  const mounted = useMounted();
  const ctx = useMemo<PathContext | null>(() => hub ? {
    daily: view.state, masteredIds, progress: view.progress, topics: hub.topics, lessons: hub.lessons, projects: hub.projects, projectTasks: hub.projectTasks,
    projectProgress: mounted ? getProjectProgress : NO_PROJECT_PROGRESS,
    practiceTotals: { sql: data.index.length, python: hub.counts.exercises },
  } : null, [hub, data.index.length, view.state, view.progress, masteredIds, mounted]);
  return { hub, ctx, view, mounted };
}

/** A section of the index: a heavy rule, then a margin column with the schema eyebrow and the title in the body column. */
export { SectionShell } from "./SectionShell";
