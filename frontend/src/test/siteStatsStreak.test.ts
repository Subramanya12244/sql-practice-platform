/** DL-005: one streak definition, one input (Progress.activeDays), one stated rule for a missed day. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STREAK_RULE, longestStreakOf, streakOf, type Progress } from "../site/lib/progress";
import { learningStreak } from "../site/lib/dailyProgress";
import { ACHIEVEMENTS, computeLocal, currentStreak, longestStreak } from "../site/lib/gamification";
import { streaks } from "../site/lib/solveAnalytics";
import { getOverallProgressSummary } from "../site/lib/dashboard";

const TODAY = "2026-11-20";
// The audit's case: 16, 17, 19 and 20 Nov active, the 18th missed.
const AUDIT = ["2026-11-16", "2026-11-17", "2026-11-19", "2026-11-20"];

describe("streakOf", () => {
  it("counts active days ending today; today need not be done yet", () => {
    expect(streakOf([], TODAY, STREAK_RULE)).toBe(0);
    expect(streakOf(["2026-11-18", "2026-11-19", "2026-11-20"], TODAY, STREAK_RULE)).toBe(3);
    expect(streakOf(["2026-11-18", "2026-11-19"], TODAY, STREAK_RULE)).toBe(2);
  });
  it("one missed day does not break it, two do (grace)", () => {
    expect(streakOf(AUDIT, TODAY, { grace: true })).toBe(4);
    expect(streakOf(["2026-11-20", "2026-11-17"], TODAY, { grace: true })).toBe(1); // two days off
    expect(streakOf(["2026-11-18", "2026-11-17"], TODAY, { grace: true })).toBe(2); // yesterday and today both empty is one day off so far
    expect(streakOf(["2026-11-17"], TODAY, { grace: true })).toBe(0);
  });
  it("is strict without grace", () => {
    expect(streakOf(AUDIT, TODAY, { grace: false })).toBe(2);
    expect(streakOf(["2026-11-18"], TODAY, { grace: false })).toBe(0);
  });
  it("longest run follows the same rule", () => {
    expect(longestStreakOf(AUDIT, { grace: true })).toBe(4);
    expect(longestStreakOf(AUDIT, { grace: false })).toBe(2);
    expect(longestStreakOf([], STREAK_RULE)).toBe(0);
  });
});

describe("every page's streak is the same number for the same learner", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-20T10:00:00Z")); });
  afterEach(() => vi.useRealTimers());
  const progress: Progress = { version: 1, questions: {}, activeDays: AUDIT, cards: {} };
  it("gives 4 on the dashboard, home, achievements, Daily and analytics inputs", () => {
    const expected = streakOf(progress.activeDays, TODAY, STREAK_RULE);
    expect(expected).toBe(4);
    expect(currentStreak(progress.activeDays, TODAY)).toBe(expected); // /achievements
    expect(learningStreak(AUDIT, TODAY)).toBe(expected); // /daily
    expect(streaks(AUDIT.map((day) => ({ id: day, endedAt: `${day}T10:00:00Z`, activeSec: 60 }) as never), TODAY).current).toBe(expected); // /analytics
    expect(longestStreak(progress.activeDays)).toBe(longestStreakOf(progress.activeDays, STREAK_RULE)); // "Longest" hint
    expect(getOverallProgressSummary(progress, 10, 10, 1).streakDays).toBe(expected); // /dashboard, home
  });
});

describe("streak achievements use the same rule and the same days", () => {
  const sevenDays = Array.from({ length: 7 }, (_, i) => `2026-11-${String(10 + i).padStart(2, "0")}`);
  it("unlock when activeDays holds a 7-day streak, even with no XP-earning event (only knowledge checks)", () => {
    const r = computeLocal({ version: 1, questions: {}, activeDays: sevenDays, cards: {} });
    expect(r.counters.longestStreak).toBe(7);
    expect(r.achievements.find((a) => a.id === "streak-7")).toMatchObject({ unlocked: true, value: 7 });
    expect(r.achievements.find((a) => a.id === "streak-7")?.unlockedAt).toBe("2026-11-16T23:59:59.000Z");
  });
  it("a 7-day streak with one day off still counts as 7 active days in a row under the grace rule", () => {
    const withGap = ["2026-11-10", "2026-11-11", "2026-11-12", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17"];
    expect(computeLocal({ version: 1, questions: {}, activeDays: withGap, cards: {} }).counters.longestStreak).toBe(7);
  });
  it("the achievement copy states the missed-day rule", () => {
    expect(ACHIEVEMENTS.find((a) => a.id === "streak-7")?.description).toMatch(/one missed day/i);
  });
});
