// Practice motion (Phase 4, agent P): the pure logic. Newly-solved detection, verdicts, fills, heavy-work bracketing, got rows.
import { beforeEach, describe, expect, it } from "vitest";
import { fillFraction, newlySolved, parseSeen, staggerDelay, verdictOf, visibleFailures, withHeavyWork } from "../site/components/practice-motion/logic";
import { passTotals } from "../site/components/practice-motion/PyResult";
import { isHeavyWorkBusy, resetHeavyWork } from "../site/lib/anim/heavyWork";

beforeEach(() => resetHeavyWork());

describe("newlySolved", () => {
  it("nothing is celebrated on the first visit or with unreadable storage", () => {
    expect(newlySolved(null, [1, 2, 3])).toEqual([]);
  });
  it("lists only questions solved since the last time, sorted, without duplicates", () => {
    expect(newlySolved([1, 2], [9, 2, 1, 5, 5])).toEqual([5, 9]);
  });
  it("a question that was already seen never comes back", () => {
    expect(newlySolved([1, 2, 3], [1, 2, 3])).toEqual([]);
    expect(newlySolved([1, 2, 3], [])).toEqual([]);
  });
});

describe("parseSeen", () => {
  it("reads a list of numbers and rejects anything else", () => {
    expect(parseSeen("[1,2,3]")).toEqual([1, 2, 3]);
    expect(parseSeen('[1,"x",null,4]')).toEqual([1, 4]);
    expect(parseSeen("{}")).toBeNull();
    expect(parseSeen("not json")).toBeNull();
    expect(parseSeen(null)).toBeNull();
  });
});

describe("verdictOf", () => {
  it("maps a submit to ok or bad, a failed run to bad, and nothing to none", () => {
    expect(verdictOf({ correct: true })).toBe("ok");
    expect(verdictOf({ correct: false })).toBe("bad");
    expect(verdictOf(null, true)).toBe("bad");
    expect(verdictOf(null)).toBe("none");
    expect(verdictOf({ correct: true }, true)).toBe("ok");
  });
});

describe("fillFraction and staggerDelay", () => {
  it("is finite and inside 0..1 for any input", () => {
    expect(fillFraction(3, 12)).toBe(0.25);
    expect(fillFraction(5, 0)).toBe(0);
    expect(fillFraction(-2, 10)).toBe(0);
    expect(fillFraction(99, 10)).toBe(1);
    expect(fillFraction(Number.NaN, 10)).toBe(0);
  });
  it("caps the stagger so the last row is never far behind", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBe(120);
    expect(staggerDelay(50)).toBe(240);
    expect(staggerDelay(-4)).toBe(0);
  });
});

describe("withHeavyWork", () => {
  it("raises the flag for the run and clears it afterwards", async () => {
    let during = false;
    const out = await withHeavyWork("t-run", async () => { during = isHeavyWorkBusy(); return 7; });
    expect(during).toBe(true);
    expect(out).toBe(7);
    expect(isHeavyWorkBusy()).toBe(false);
  });
  it("clears the flag when the run throws, and passes the error on", async () => {
    await expect(withHeavyWork("t-run", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(isHeavyWorkBusy()).toBe(false);
  });
  it("two overlapping runs keep the flag until both are done", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const slow = withHeavyWork("a", () => gate);
    await withHeavyWork("b", async () => 1);
    expect(isHeavyWorkBusy()).toBe(true);
    release();
    await slow;
    expect(isHeavyWorkBusy()).toBe(false);
  });
});

describe("python got rows", () => {
  const counts = {
    visible: { passed: 1, total: 3, failures: [
      { test: "assert add(1, 2) == 3\n", error: "AssertionError: got 4", got: "4" },
      { test: "assert add(0, 0) == 0", error: "AssertionError" },
      { test: "", error: "AssertionError" },
    ] },
    hidden: { passed: 0, total: 2, failures: [{ test: "", error: "AssertionError" }] },
  };
  it("lists visible failures only (hidden ones carry no test text) and keeps the got value", () => {
    const rows = visibleFailures(counts);
    expect(rows).toHaveLength(2);
    expect(rows[0].got).toBe("4");
    expect(rows[1].got).toBeUndefined();
  });
  it("shows at most three rows", () => {
    const many = { visible: { passed: 0, total: 5, failures: Array.from({ length: 5 }, (_, i) => ({ test: `assert f(${i}) == 1`, error: "e", got: String(i) })) } };
    expect(visibleFailures(many)).toHaveLength(3);
    expect(visibleFailures(undefined)).toEqual([]);
  });
  it("totals every group that ran", () => {
    expect(passTotals(counts)).toEqual({ passed: 1, total: 5 });
    expect(passTotals(undefined)).toEqual({ passed: 0, total: 0 });
  });
});
