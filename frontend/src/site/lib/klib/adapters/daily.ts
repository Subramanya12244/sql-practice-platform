/**
 * Daily Learning lessons → `day:<id>` at /daily/day/<n> (common) or /daily/<path>/day/<n> (analyst, engineer).
 * Only written days of kind "lesson", and the common-core "checkpoint" days (d045, d060, d090 teach their topics before the
 * timed check), are listed. Later checkpoints are mock interviews and presentations:
 * projects and capstones are exercises, not theory, and a day
 * without its files is "content coming" (the library never lists a page that has nothing to read).
 * Difficulty is left empty: the curriculum has no level per day.
 */
import type { DayMeta, PhaseMeta } from "../../daily";
import type { LibraryEntry } from "../types";
import { subjectOfDay } from "../subjects";
import { clip, entry, src } from "./common";

const hrefOf = (d: Pick<DayMeta, "day" | "path">) => (d.path === "common" ? `/daily/day/${d.day}` : `/daily/${d.path}/day/${d.day}`);
const PATH_LABEL = { common: "Common core", analyst: "Analyst path", engineer: "Engineer path" } as const;

export function adaptDaily(days: readonly DayMeta[], phases: readonly PhaseMeta[], authored: ReadonlySet<string>): LibraryEntry[] {
  const phaseTitle = new Map(phases.map((p) => [p.id, p.title]));
  const out: LibraryEntry[] = [];
  for (const d of days) {
    if (!(d.kind === "lesson" || (d.kind === "checkpoint" && d.path === "common")) || !authored.has(d.id)) continue;
    const subject = subjectOfDay(d.id, d.phase);
    if (!subject) continue;
    out.push(entry({
      id: `day:${d.id}`,
      kind: "concept",
      title: d.title,
      subject,
      category: `Daily: ${phaseTitle.get(d.phase) ?? d.phase}`,
      summary: clip(`Day ${d.day} (${PATH_LABEL[d.path]}). Covers ${d.topics.join(", ")}.`),
      keywords: d.topics,
      tags: ["daily lesson", d.phase],
      prerequisites: d.prerequisites.map((p) => `day:${p}`),
      estMinutes: d.minutes,
      source: src("daily", d.id, hrefOf(d)),
      progressKey: `day:${d.id}`,
    }));
  }
  return out;
}
