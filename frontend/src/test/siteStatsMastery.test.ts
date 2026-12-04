// @vitest-environment node
/** DL-006 and DL-007: what "mastered" means for revision items and Daily lessons, and where it is documented. */
import { describe, expect, it } from "vitest";
import { LADDER, RULES, isMastered, nextRevision, revisionStats, stage, type RevItem } from "../site/lib/revision";
import { masteryOf, type DayRecord } from "../site/lib/dailyProgress";
import type { DayExtras } from "../site/lib/daily";
import { MASTERY_TERMS } from "../site/lib/mastery";

const now = new Date("2026-11-06T10:00:00Z");
const climb = (n: number) => {
  let r: RevItem | undefined;
  for (let i = 0; i < n; i++) r = nextRevision(r, { correct: true }, now);
  return r!;
};

describe("revision items: Mastered means the top of the ladder", () => {
  it("three clean answers are not mastered (the gap is 7 days, not 30)", () => {
    const r = climb(3); // gaps 1, 3, 7
    expect([r.streak, r.interval]).toEqual([3, 7]);
    expect(stage(r)).not.toBe("Mastered");
    expect(isMastered(r)).toBe(false);
  });
  it("is mastered at the 30-day gap with three correct in a row", () => {
    const r = climb(5); // gaps 1, 3, 7, 14, 30
    expect(r.interval).toBe(LADDER[LADDER.length - 1]);
    expect(isMastered(r)).toBe(true);
    expect(stage(r)).toBe("Mastered");
  });
  it("a miss at the top sends it back", () => {
    const r = nextRevision(climb(5), { correct: false }, now);
    expect(isMastered(r)).toBe(false);
    expect(stage(r)).toBe("Relearning");
  });
  it("the statistics count the same items the label calls mastered", () => {
    const st = revisionStats({ "sql:1": climb(3), "sql:2": climb(5), "sql:3": climb(1) }, "2026-11-06");
    expect(st.mastered).toBe(1);
  });
  it("the unused masteredDays constant is gone", () => {
    expect("masteredDays" in RULES).toBe(false);
  });
});

const extras: DayExtras = {
  id: "d001",
  time: { theory: 25, examples: 20, guided: 25, independent: 45, review: 15 },
  guided: [{ id: "g1", title: "a", kind: "python", prompt: "", starter: "", solution: "", expected: "1" }],
  independent: [
    { id: "i1", title: "c", kind: "python", prompt: "", starter: "", solution: "", expected: "3" },
    { id: "i2", title: "stretch", kind: "python", prompt: "", starter: "", solution: "", expected: "4", required: false },
  ],
  checks: [],
};
const T = "2026-11-12";

describe("Daily lesson mastery does not require optional exercises", () => {
  const base: DayRecord = { theory: T, passed: ["g1", "i1"], check: { best: 0.9, last: 0.9, at: T }, revised: T };
  it("is mastered without the optional stretch exercise", () => {
    const m = masteryOf(base, extras);
    expect(m.mastered).toBe(true);
    expect(m.independentPassed).toEqual({ done: 1, total: 1 });
  });
  it("counts the optional exercise as a bonus", () => {
    expect(masteryOf(base, extras).bonus).toEqual({ done: 0, total: 1 });
    expect(masteryOf({ ...base, passed: [...base.passed!, "i2"] }, extras).bonus).toEqual({ done: 1, total: 1 });
  });
  it("still needs the required independent exercise, the 80% check and the revision task", () => {
    expect(masteryOf({ ...base, passed: ["g1"] }, extras).mastered).toBe(false);
    expect(masteryOf({ ...base, check: { best: 0.7, last: 0.7, at: T } }, extras).mastered).toBe(false);
    expect(masteryOf({ ...base, revised: undefined }, extras).mastered).toBe(false);
  });
});

describe("one documented vocabulary", () => {
  it("names each mastery concept once, with the module that decides it", () => {
    expect(Object.keys(MASTERY_TERMS).sort()).toEqual(["card", "lesson", "review", "skill", "topic"]);
    // Phase 5 (agent D): the topic meaning moved from solveAnalytics.masteryFor to the six-state model.
    expect(MASTERY_TERMS.topic.decidedBy).toMatch(/masteryModel\.masteryOf/);
    expect(MASTERY_TERMS.review.rule).toMatch(/30/);
    expect(MASTERY_TERMS.lesson.rule).toMatch(/optional/i);
  });
});
