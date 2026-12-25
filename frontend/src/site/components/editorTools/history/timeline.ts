/**
 * Pure helpers for the History panel: order snapshots as the panel lists them (named checkpoints pinned first, then automatic and
 * safety snapshots grouped by local day, newest first) and the plain-words labels it shows.
 */
import type { Snapshot } from "../../../lib/snapshots/store";

export interface TimelineGroup {
  id: string;
  label: string;
  items: Snapshot[];
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** "Today", "Yesterday", or a short date in the learner's locale. */
export function dayLabel(t: number, now = Date.now()): string {
  if (dayKey(t) === dayKey(now)) return "Today";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (dayKey(t) === dayKey(y.getTime())) return "Yesterday";
  return new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: new Date(t).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}

export const timeLabel = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Named checkpoints first (newest first), then one group per day. `list` is newest first (SnapshotStore.list). */
export function buildTimeline(list: Snapshot[], now = Date.now()): TimelineGroup[] {
  const groups: TimelineGroup[] = [];
  const named = list.filter((s) => s.kind === "named");
  if (named.length) groups.push({ id: "named", label: "Checkpoints", items: named });
  for (const s of list) {
    if (s.kind === "named") continue;
    const id = `day-${dayKey(s.at)}`;
    let g = groups.find((x) => x.id === id);
    if (!g) groups.push((g = { id, label: dayLabel(s.at, now), items: [] }));
    g.items.push(s);
  }
  return groups;
}

/** What a snapshot is, in plain words. */
export function kindLabel(s: Snapshot): string {
  if (s.kind === "named") return s.name ?? "Checkpoint";
  if (s.kind === "safety") return s.reason ?? "Safety copy";
  return "Automatic";
}

/** "12 lines · 340 chars". */
export function sizeLabel(text: string): string {
  const lines = text === "" ? 0 : text.split("\n").length;
  return `${lines} line${lines === 1 ? "" : "s"} · ${text.length} char${text.length === 1 ? "" : "s"}`;
}
