/**
 * Pure helpers for the /dashboard ledger. They only arrange numbers the app already computes: skill rows come from
 * lib/skills.ts (`skillRows`, which uses lib/dailyProgress.ts mastery), concept rows count notes read and questions solved with
 * the rule the Concept progress list has always used (`progress.read`, `progress.questions[n].solvedAt`), and the heat strip
 * reads `progress.dayCounts` (the same per-day counts the "this week" bars used). The streak, the day and the solved counts
 * are NOT computed here: they come from lib/learnerDay.ts and lib/progress.ts.
 */
import { NOTE_CATEGORIES, type NoteMeta } from "../../lib/learning";
import { shiftDay } from "../../lib/learnerDay";
import type { SkillStatus } from "../../lib/skills";

export interface ConceptRow { slug: string; label: string; group: "sql" | "de"; read: number; notes: number; solved: number; questions: number; href: string }

type ProgressLike = { read?: Record<string, unknown>; questions: Record<string | number, { solvedAt?: string } | undefined> };

export function conceptRows(notes: Pick<NoteMeta, "slug" | "category" | "questions">[], progress: ProgressLike): ConceptRow[] {
  return NOTE_CATEGORIES.map((c) => {
    const group = notes.filter((n) => n.category === c.slug);
    const qs = [...new Set(group.flatMap((n) => n.questions))];
    return {
      slug: c.slug, label: c.label, group: c.group,
      read: group.filter((n) => progress.read?.[n.slug]).length, notes: group.length,
      solved: qs.filter((q) => progress.questions[q]?.solvedAt).length, questions: qs.length,
      href: c.group === "de" ? `/data-engineering#${c.slug}` : `/notes#cat-${c.slug}`,
    };
  });
}

/** Mastery steps in order: the number of filled bars in a skill row's glyph (0 of 4 to 4 of 4). */
export const SKILL_STEPS: SkillStatus[] = ["not-assessed", "started", "practicing", "completed", "mastered"];
export const skillStep = (s: SkillStatus): number => Math.max(0, SKILL_STEPS.indexOf(s));

// ── The heat strip: 26 weeks of learning actions, one column per week, one row per weekday ─────────────────────────────

export const STRIP_WEEKS = 26;
export type CellLevel = 0 | 1 | 2 | 3 | 4;

/** Learning actions in a day to a step of the heat ramp: 0, 1, 2 to 3, 4 to 6, 7 or more. The legend prints these bounds. */
export function cellLevel(count: number): CellLevel {
  if (!Number.isFinite(count) || count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}
export const CELL_LEGEND: { level: CellLevel; text: string }[] = [
  { level: 0, text: "0" }, { level: 1, text: "1" }, { level: 2, text: "2 to 3" }, { level: 3, text: "4 to 6" }, { level: 4, text: "7 or more" },
];

/**
 * One calendar day on the strip. `count` is the learning actions recorded that day, or null when none were recorded for it:
 * progress keeps action counts for the most recent 60 days only, while `activeDays` (what the streak uses) goes back 400. A day
 * that is active but has no kept count shows as step 1 and is read out as "active".
 */
export interface StripDay { day: string; count: number | null; active: boolean; level: CellLevel; future: boolean }
export interface StripWeek { start: string; days: StripDay[] }

const monday = (day: string) => shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * The last `weeks` calendar weeks (Monday first, the same week the Learning calendar uses) ending with the week that holds
 * `today`. Days after today are `future`. `dayCounts` and `activeDays` are the two fields of the learner's progress record.
 */
export function stripWeeks(dayCounts: Record<string, number> | undefined, activeDays: readonly string[] | undefined, today: string, weeks = STRIP_WEEKS): StripWeek[] {
  const first = shiftDay(monday(today), -7 * (weeks - 1));
  const active = new Set(activeDays ?? []);
  return Array.from({ length: weeks }, (_, w) => {
    const start = shiftDay(first, 7 * w);
    return {
      start,
      days: Array.from({ length: 7 }, (_, d) => {
        const day = shiftDay(start, d);
        const future = day > today;
        const kept = future ? undefined : dayCounts?.[day];
        const count = kept !== undefined && kept > 0 ? kept : null;
        const isActive = !future && (count !== null || active.has(day));
        return { day, count, active: isActive, level: count !== null ? cellLevel(count) : isActive ? 1 : 0, future };
      }),
    };
  });
}

export interface StripSummary { total: number; activeDays: number; busiest: { day: string; count: number } | null; byWeekday: number[] }

/** `total` sums the kept counts only; `activeDays` counts every active day; `byWeekday` is the kept counts per weekday row. */
export function stripSummary(weeks: StripWeek[]): StripSummary {
  let total = 0, activeDays = 0;
  let busiest: StripSummary["busiest"] = null;
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const w of weeks) w.days.forEach((d, i) => {
    if (d.active) activeDays++;
    if (d.count === null) return;
    total += d.count; byWeekday[i] += d.count;
    if (!busiest || d.count > busiest.count) busiest = { day: d.day, count: d.count };
  });
  return { total, activeDays, busiest, byWeekday };
}

/** The words for one day, shared by the table and the cell titles: "2026-10-03: 9 actions", "2026-08-02: active", "2026-07-01: no activity". */
export function dayText(d: StripDay): string {
  if (d.future) return `${d.day}: not yet`;
  if (d.count !== null) return `${d.day}: ${d.count} ${d.count === 1 ? "action" : "actions"}`;
  return `${d.day}: ${d.active ? "active" : "no activity"}`;
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** "Jun" over the first week column that starts a new month, "" elsewhere. */
export function monthLabels(weeks: StripWeek[]): string[] {
  let prev = "";
  return weeks.map((w) => {
    const m = w.start.slice(0, 7);
    // A month starts in this column when the column's Monday is in a new month (or the first column).
    const label = m !== prev ? new Date(`${w.start}T00:00:00Z`).toLocaleDateString("en", { month: "short", timeZone: "UTC" }) : "";
    prev = m;
    return label;
  });
}
