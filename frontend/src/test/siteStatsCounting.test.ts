/** DL-004: one distinct piece of work counts once toward the daily goal and the weekly chart. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeExercise, getProgress, markNoteRead, recordAttempt, resetProgress, reviewCard, scheduleDayReview, setTimezoneOffset, today, updateDay } from "../site/lib/progress";
import { recordDailyCheck } from "../site/lib/dailyExercise";
import { withCheckResult, withId } from "../site/lib/dailyProgress";

const count = () => getProgress().dayCounts?.[today()] ?? 0;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-20T10:00:00Z"));
  localStorage.clear();
  resetProgress();
  setTimezoneOffset(0);
});
afterEach(() => vi.useRealTimers());

describe("Daily exercises", () => {
  const pass = (exId = "e1") => recordDailyCheck({ dayId: "d001", exId, kind: "python", ok: true, code: "print(1)" });
  it("one pass counts once, not twice", () => {
    pass();
    expect(count()).toBe(1);
  });
  it("passing the same exercise again adds nothing", () => {
    pass();
    pass();
    pass();
    expect(count()).toBe(1);
  });
  it("a different exercise is another piece of work", () => {
    pass("e1");
    pass("e2");
    expect(count()).toBe(2);
  });
  it("a failed check adds nothing", () => {
    recordDailyCheck({ dayId: "d001", exId: "e1", kind: "python", ok: false, code: "x" });
    expect(count()).toBe(0);
  });
});

describe("knowledge check, revision task, completion", () => {
  const take = (score: number) => updateDay("d001", (r) => withCheckResult(r, score, new Date().toISOString()), true);
  it("the first check of a day counts; retakes do not", () => {
    take(0.4);
    take(0.8);
    take(1);
    expect(count()).toBe(1);
  });
  it("a retake still makes the day an active day", () => {
    take(0.4);
    expect(getProgress().activeDays).toEqual(["2026-11-20"]);
  });
  it("the revision task counts when first ticked", () => {
    updateDay("d001", (r) => ({ ...r, revised: new Date().toISOString() }), true);
    updateDay("d001", (r) => ({ ...r, revised: r.revised }), true); // a second write with the same value
    expect(count()).toBe(1);
  });
  it("completing the day counts once", () => {
    const done = () => updateDay("d001", (r) => ({ ...r, completedAt: r.completedAt ?? new Date().toISOString() }), true);
    done();
    done();
    expect(count()).toBe(1);
  });
  it("scheduling a review adds nothing", () => {
    scheduleDayReview("d001", 1);
    expect(count()).toBe(0);
  });
  it("a Daily pass written by updateDay alone (no completeExercise) still counts once", () => {
    updateDay("d001", (r) => ({ ...r, passed: withId(r.passed, "e9") }), true);
    expect(count()).toBe(1);
  });
});

describe("SQL practice", () => {
  it("the first solve counts; later correct submits of a solved question do not", () => {
    recordAttempt(1, "select 1", true);
    recordAttempt(1, "select 1", true);
    recordAttempt(1, "select 1 ", true);
    expect(count()).toBe(1);
  });
  it("a wrong submit adds nothing, the solve after it adds one", () => {
    recordAttempt(2, "bad", false);
    expect(count()).toBe(0);
    recordAttempt(2, "good", true);
    expect(count()).toBe(1);
  });
  it("a re-submit of a solved question keeps the day active", () => {
    recordAttempt(3, "select 3", true);
    vi.setSystemTime(new Date("2026-11-21T10:00:00Z"));
    recordAttempt(3, "select 3", true);
    expect(getProgress().activeDays).toEqual(["2026-11-20", "2026-11-21"]);
    expect(getProgress().dayCounts).toEqual({ "2026-11-20": 1 });
  });
});

describe("other actions", () => {
  it("reviewing the same flashcard twice in a day counts once", () => {
    reviewCard(7, true);
    reviewCard(7, true);
    reviewCard(8, true);
    expect(count()).toBe(2);
  });
  it("a note counts when first read", () => {
    markNoteRead("joins");
    markNoteRead("joins");
    expect(count()).toBe(1);
  });
  it("a path exercise counts once", () => {
    completeExercise("lesson-a#0");
    completeExercise("lesson-a#0");
    expect(count()).toBe(1);
  });
});
