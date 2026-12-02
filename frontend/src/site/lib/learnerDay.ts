/**
 * The learner's calendar day and the single streak rule. Re-exported from progress.ts, which is where other modules import
 * them from; this leaf module exists so revision.ts, dailyProgress.ts and gamification.ts can use them without a cycle.
 *
 * Day: a "day" is the learner's LOCAL calendar day. `Progress.tzOffsetMin` (minutes east of UTC, captured on the first
 * write and editable in Settings) fixes it, so a learner in UTC+5:30 does not see the day roll over at 05:30. Stored
 * historical date keys are left exactly as they were written. Server XP, the weekly leaderboard and the server-side
 * streak achievement still use UTC days; that is a known, documented difference (see gamification.ts).
 *
 * Streak: one definition for every page. Input is `Progress.activeDays` (every counted learning action). One missed day
 * between two active days does not break it (the grace day); two missed days in a row do.
 */

let offsetMin: number | null = null;

/** Minutes east of UTC for this browser right now (IST = 330). */
export const browserOffsetMin = () => -new Date().getTimezoneOffset();

/** Used by progress.ts when a record is loaded or its offset changes. null falls back to the browser's offset. */
export function setDayOffset(min: number | null) {
  offsetMin = min !== null && Number.isFinite(min) ? Math.round(min) : null;
}

export const dayOffset = () => offsetMin ?? browserOffsetMin();

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * YYYY-MM-DD of an instant in the learner's day. A date-only string is already a day key and is returned unchanged;
 * an unreadable value falls back to its first ten characters (as the old `.slice(0, 10)` did) rather than throwing.
 */
export function dayKey(date: Date | number | string = new Date(), offset: number = dayOffset()): string {
  if (typeof date === "string" && DATE_ONLY.test(date)) return date;
  const t = date instanceof Date ? date.getTime() : typeof date === "number" ? date : Date.parse(date);
  if (!Number.isFinite(t)) return typeof date === "string" ? date.slice(0, 10) : "";
  return new Date(t + offset * 60_000).toISOString().slice(0, 10);
}

/** The instant (ISO) at `time` o'clock on local day `day`: the inverse of `dayKey` for synthetic timestamps. */
export function atLocalDay(day: string, time = "12:00:00.000", offset: number = dayOffset()): string {
  return new Date(Date.parse(`${day}T${time}Z`) - offset * 60_000).toISOString();
}

/** Calendar arithmetic on day keys (no time zone involved). */
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface StreakRule { grace: boolean }

/** The rule every page uses: one missed day does not break a streak. */
export const STREAK_RULE: StreakRule = { grace: true };

/**
 * Consecutive active days ending today. Today need not be done yet: the streak is alive through tonight (and, with the
 * grace day, through tomorrow night). The number counts active days, not the calendar span.
 */
export function streakOf(days: readonly string[], today: string, { grace }: StreakRule = STREAK_RULE): number {
  const set = new Set(days);
  const maxGap = grace ? 1 : 0;
  let cursor = set.has(today) ? today : shiftDay(today, -1);
  let n = 0;
  let gap = 0;
  for (let i = 0; i < 800; i++) {
    if (set.has(cursor)) { n++; gap = 0; } else if (++gap > maxGap) break;
    cursor = shiftDay(cursor, -1);
  }
  return n;
}

/** The run length (in active days) reached on each active day, oldest first. */
export function runsOf(days: readonly string[], { grace }: StreakRule = STREAK_RULE): { day: string; run: number }[] {
  const sorted = [...new Set(days)].sort();
  const reach = grace ? 2 : 1;
  const out: { day: string; run: number }[] = [];
  let prev = "";
  let run = 0;
  for (const d of sorted) {
    run = prev && Date.parse(`${d}T00:00:00Z`) - Date.parse(`${prev}T00:00:00Z`) <= reach * 86_400_000 ? run + 1 : 1;
    out.push({ day: d, run });
    prev = d;
  }
  return out;
}

/** Longest run of active days under the same rule as `streakOf`. */
export function longestStreakOf(days: readonly string[], rule: StreakRule = STREAK_RULE): number {
  return runsOf(days, rule).reduce((best, r) => Math.max(best, r.run), 0);
}

/** "UTC+05:30", "UTC-08:00", "UTC" for the Settings control. */
export function formatOffset(min: number): string {
  if (min === 0) return "UTC";
  const a = Math.abs(min);
  return `UTC${min < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

/** Offsets offered in Settings: every half hour from UTC-12:00 to UTC+14:00 (this covers every real timezone, including the :45 ones when chosen from the browser). */
export const OFFSET_CHOICES: number[] = Array.from({ length: 53 }, (_, i) => -720 + i * 30);
