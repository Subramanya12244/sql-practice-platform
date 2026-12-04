/** Practice assessment state machine (agent D): items, honesty rules for not-reached, timing cap, storage. */
import { beforeEach, describe, expect, it } from "vitest";
import type { AssessmentSpec, ItemRef } from "../site/lib/learning/contract";
import {
  ACTIVE_KEY, MAX_ITEM_SEC, closeCurrent, clearRunStorage, codeKey, currentItem, finishRun, formatClock, loadRun, openNext, saveRun, secondsLeft, startRun, unreachedOf, withAttempt,
} from "../site/components/assess/assessSession";

const spec = (o: Partial<AssessmentSpec> = {}): AssessmentSpec => ({ domains: ["sql"], count: 3, minutes: null, progression: "fixed", ...o });
const it_ = (n: number, d: ItemRef["difficulty"] = "Easy"): ItemRef => ({ ref: `sql:${n}`, domain: "sql", topic: "sql:joins", difficulty: d });
const T0 = 1_800_000_000_000;
const mk = (o: Partial<AssessmentSpec> = {}, plan = [it_(1), it_(2, "Medium"), it_(3, "Hard")]) => startRun({ id: "as-1", seed: "s", spec: spec(o), plan, target: 3, solved: [], now: T0 });

describe("startRun", () => {
  it("opens the first item; the countdown ends minutes after the start, or never", () => {
    const r = mk({ minutes: 30 });
    expect(currentItem(r)?.ref).toBe("sql:1");
    expect(r.endsAt).toBe(T0 + 30 * 60_000);
    expect(mk().endsAt).toBeNull();
    expect(secondsLeft(r, T0 + 29 * 60_000)).toBe(60);
    expect(secondsLeft(r, T0 + 31 * 60_000)).toBe(0);
    expect(secondsLeft(mk(), T0)).toBeNull();
  });
  it("an empty plan has no open item", () => expect(startRun({ id: "x", seed: "s", spec: spec(), plan: [], target: 0, solved: [], now: T0 }).current).toBeNull());
});

describe("closing an item", () => {
  it("a pass is correct, a tried-and-failed item is a miss, with attempts and wall time", () => {
    let r = withAttempt(withAttempt(mk(), false), true);
    const a = closeCurrent(r, "answer", T0 + 95_000);
    expect(a.item).toEqual({ ref: "sql:1", topic: "sql:joins", difficulty: "Easy", ok: true, sec: 95, hints: 0, attempts: 2, firstTry: false }); // H-06: a pass on try 2 is not a first-try pass
    r = openNext(a.run, it_(2, "Medium"), T0 + 95_000);
    const b = closeCurrent(withAttempt(r, false), "answer", T0 + 200_000);
    expect(b.item).toMatchObject({ ref: "sql:2", ok: false, attempts: 1, sec: 105 });
  });
  it("a pass stays a pass after a later failed check", () => {
    expect(closeCurrent(withAttempt(withAttempt(mk(), true), false), "answer", T0 + 1000).item?.ok).toBe(true);
  });
  it("skip is a miss even with no attempt", () => {
    expect(closeCurrent(mk(), "skip", T0 + 5000).item).toMatchObject({ ok: false, attempts: 0 });
  });
  it("stop (time up, Finish now) with no attempt is NOT REACHED: no result, nothing to record", () => {
    const c = closeCurrent(mk(), "stop", T0 + 5000);
    expect(c.item).toBeNull();
    expect(c.run.results).toEqual([]);
  });
  it("stop after a failed try is a miss", () => {
    expect(closeCurrent(withAttempt(mk(), false), "stop", T0 + 5000).item).toMatchObject({ ok: false, attempts: 1 });
  });
  it("time on one item is capped", () => {
    expect(closeCurrent(withAttempt(mk(), true), "answer", T0 + 30 * 3600_000).item?.sec).toBe(MAX_ITEM_SEC);
  });
});

describe("moving on and finishing", () => {
  it("a fixed run opens the next planned item; an adaptive run appends the chosen one", () => {
    const fixed = openNext(closeCurrent(withAttempt(mk(), true), "answer", T0 + 1000).run, it_(2, "Medium"), T0 + 1000);
    expect(fixed.plan.map((p) => p.ref)).toEqual(["sql:1", "sql:2", "sql:3"]);
    expect(currentItem(fixed)?.ref).toBe("sql:2");
    const adaptive = mk({ progression: "adaptive" }, [it_(1)]);
    const next = openNext(closeCurrent(withAttempt(adaptive, true), "answer", T0 + 1000).run, it_(9, "Medium"), T0 + 1000);
    expect(next.plan.map((p) => p.ref)).toEqual(["sql:1", "sql:9"]);
    expect(currentItem(next)?.ref).toBe("sql:9");
  });
  it("no next item finishes the run", () => {
    const r = openNext(closeCurrent(withAttempt(mk(), true), "answer", T0 + 1000).run, null, T0 + 2000);
    expect(r.finishedAt).toBe(T0 + 2000);
    expect(r.current).toBeNull();
  });
  it("finishing early counts items never reached, once", () => {
    let r = closeCurrent(withAttempt(mk(), true), "answer", T0 + 1000).run;
    r = openNext(r, it_(2, "Medium"), T0 + 1000);
    const f = finishRun(r, T0 + 9000, false);
    expect(f.item).toBeNull(); // sql:2 had no attempt
    expect(unreachedOf(f.run)).toBe(2);
    expect(f.run.finishedAt).toBe(T0 + 9000);
    expect(finishRun(f.run, T0 + 99_000, true).run).toBe(f.run); // idempotent
  });
  it("time up with a failed try on the open item records a miss and marks the run timed out", () => {
    const f = finishRun(withAttempt(mk({ minutes: 15 }), false), T0 + 15 * 60_000, true);
    expect(f.item).toMatchObject({ ok: false, attempts: 1 });
    expect(f.run.timedOut).toBe(true);
    expect(unreachedOf(f.run)).toBe(2);
  });
  it("formats the clock", () => expect([formatClock(0), formatClock(65), formatClock(3600)]).toEqual(["00:00", "01:05", "60:00"]));
});

describe("storage", () => {
  beforeEach(() => localStorage.clear());
  it("round-trips a run and refuses garbage", () => {
    const r = withAttempt(mk(), true);
    saveRun(r);
    expect(loadRun()).toEqual(r);
    localStorage.setItem(ACTIVE_KEY, "not json");
    expect(loadRun()).toBeNull();
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ v: 2, id: "x" }));
    expect(loadRun()).toBeNull();
  });
  it("clearing removes the run and the saved Python code of its items", () => {
    const r = mk({}, [it_(1), { ref: "py:abc", domain: "python", topic: "python:fundamentals", difficulty: "Easy" }]);
    localStorage.setItem(codeKey("abc"), "x = 1");
    localStorage.setItem(codeKey("other"), "keep");
    saveRun(r);
    clearRunStorage(r);
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull();
    expect(localStorage.getItem(codeKey("abc"))).toBeNull();
    expect(localStorage.getItem(codeKey("other"))).toBe("keep");
  });
});
