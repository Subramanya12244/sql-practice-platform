// Phase 5 fix round (agent FC): H-06 (first-try correctness vs "passed eventually"), M-05 (Skip double click), H-08 (loadRun validation),
// and the setup text reading ASSESS_RULES.fixedMix. Each test failed on the code the independent review read.
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AssessmentSpec, ItemRef } from "../site/lib/learning/contract";
import {
  ASSESS_RULES, assessmentHistory, assessmentTotals, nextDifficulty, recordAssessmentItem, type ScoredItem,
} from "../site/lib/learning/assess";
import { resetEventDedupe } from "../site/lib/learning/events";
import { getProgress, resetProgress } from "../site/lib/progress";
import {
  ACTIVE_KEY, SKIP_GUARD_MS, assistedHints, closeCurrent, firstTryOf, loadRun, openNext, startRun, withAttempt,
} from "../site/components/assess/assessSession";
import { AssessResults } from "../site/components/assess/AssessResults";
import { AssessSetup } from "../site/components/assess/AssessSetup";
import { catalogue, TOPICS } from "../site/lib/learning/topics";

const spec = (o: Partial<AssessmentSpec> = {}): AssessmentSpec => ({ domains: ["sql"], count: 3, minutes: null, progression: "adaptive", ...o });
const it_ = (n: number, d: ItemRef["difficulty"] = "Easy"): ItemRef => ({ ref: `sql:${n}`, domain: "sql", topic: "sql:joins", difficulty: d });
const T0 = 1_800_000_000_000;
const mk = () => startRun({ id: "as-1", seed: "s", spec: spec(), plan: [it_(1), it_(2, "Medium"), it_(3, "Hard")], target: 3, solved: [], now: T0 });
const tries = (...v: boolean[]) => v.reduce((r, p) => withAttempt(r, p), mk());

beforeEach(() => { localStorage.clear(); resetProgress(); resetEventDedupe(); });
afterEach(cleanup);

describe("H-06 first-try correctness is kept apart from passed eventually", () => {
  it("a pass on the sixth try is a pass, but not a first-try pass; a first-try pass is both", () => {
    const sixth = closeCurrent(tries(false, false, false, false, false, true), "answer", T0 + 60_000).item!;
    expect(sixth).toMatchObject({ ok: true, attempts: 6 });
    expect(firstTryOf(sixth)).toBe(false);
    const first = closeCurrent(tries(true), "answer", T0 + 60_000).item!;
    expect(firstTryOf(first)).toBe(true);
    // a pass followed by more submissions is still a first-try pass
    expect(firstTryOf(closeCurrent(tries(true, false, true), "answer", T0 + 60_000).item!)).toBe(true);
    // a miss is neither
    const miss = closeCurrent(tries(false, false), "answer", T0 + 60_000).item!;
    expect([miss.ok, firstTryOf(miss)]).toEqual([false, false]);
  });
  it("difficulty does not step up on a retried pass; it holds; a first-try pass steps up; a miss steps down", () => {
    const step = (item: Parameters<typeof assistedHints>[0]) => nextDifficulty("Medium", item.ok, assistedHints(item));
    const sixth = closeCurrent(tries(false, false, false, false, false, true), "answer", T0 + 1000).item!;
    expect(step(sixth)).toBe("Medium");
    expect(step(closeCurrent(tries(true), "answer", T0 + 1000).item!)).toBe("Hard");
    expect(step(closeCurrent(tries(false), "answer", T0 + 1000).item!)).toBe("Easy");
  });
  it("an old stored run (no first-try flag) reads the flag from attempts and ok", () => {
    expect(firstTryOf({ ok: true, attempts: 1 })).toBe(true);
    expect(firstTryOf({ ok: true, attempts: 4 })).toBe(false);
  });

  const scored = (o: Partial<ScoredItem>): ScoredItem => ({ ref: "sql:1", topic: "sql:joins", difficulty: "Easy", ok: true, sec: 10, hints: 0, explanation: null, ...o });
  it("the assess event: ok is the first-try pass, a retried pass is marked kind retry-pass, n is the attempts", () => {
    recordAssessmentItem("as-a", scored({ ref: "sql:1", ok: false, passed: true, attempts: 6 }), 6);
    recordAssessmentItem("as-a", scored({ ref: "sql:2", ok: true, passed: true, attempts: 1 }), 1);
    recordAssessmentItem("as-a", scored({ ref: "sql:3", ok: false, passed: false, attempts: 2 }), 2);
    const ev = getProgress().events ?? [];
    const by = (ref: string) => ev.find((e) => e.ref === ref)!;
    expect(by("sql:1")).toMatchObject({ t: "assess", ok: false, kind: "retry-pass", n: 6 });
    expect(by("sql:2")).toMatchObject({ ok: true, n: 1 });
    expect(by("sql:2").kind).toBeUndefined();
    expect(by("sql:3")).toMatchObject({ ok: false, n: 2 });
    expect(by("sql:3").kind).toBeUndefined();
  });
  it("a caller that only knows ok + attempts cannot store a retried pass as correct", () => {
    recordAssessmentItem("as-b", scored({ ref: "sql:9", ok: true }), 3);
    expect(getProgress().events?.find((e) => e.ref === "sql:9")).toMatchObject({ ok: false, kind: "retry-pass", n: 3 });
  });
  it("assessmentHistory and totals report first-try and passed eventually apart", () => {
    recordAssessmentItem("as-c", scored({ ref: "sql:1", ok: true, passed: true }), 1);
    recordAssessmentItem("as-c", scored({ ref: "sql:2", ok: false, passed: true }), 4);
    recordAssessmentItem("as-c", scored({ ref: "sql:3", ok: false, passed: false }), 1);
    expect(assessmentHistory(getProgress().events)[0]).toMatchObject({ total: 3, correct: 1, passed: 2 });
    const items = [scored({ ok: true, passed: true }), scored({ ref: "b", ok: false, passed: true }), scored({ ref: "c", ok: false, passed: false })];
    expect(assessmentTotals(items)).toMatchObject({ correct: 1, passed: 2, retried: 1, total: 3 });
  });

  const resultOf = (items: ScoredItem[]) => ({
    id: "as-1", at: "2026-12-04T12:00:00.000Z", spec: spec(), items, byTopic: [{ topic: "sql:joins", correct: 1, total: 3 }], next: [],
  });
  const view = (items: ScoredItem[]) => render(<MemoryRouter><AssessResults result={resultOf(items)} unreached={0} timedOut={false} meta={(r) => ({ title: r, path: "/" })} topicLabel={(t) => t} onAgain={() => {}} /></MemoryRouter>);
  it("the results page shows first try and passed eventually honestly", () => {
    view([scored({ ref: "sql:1", ok: true, passed: true, attempts: 1 }), scored({ ref: "sql:2", ok: false, passed: true, attempts: 6 }), scored({ ref: "sql:3", ok: false, passed: false, attempts: 2 })]);
    expect(screen.getByLabelText("1 of 3 correct on the first try")).toBeTruthy();
    expect(screen.getByText(/2 passed eventually/)).toBeTruthy();
    expect(screen.getByText(/Passed after 6 tries/)).toBeTruthy();
    expect(screen.getAllByText("Incorrect")).toHaveLength(1);
  });
});

describe("setup text reads the constants", () => {
  const index = [{ number: 1, topic: "left-join", difficulty: "Easy", concepts: [] }];
  const cat = catalogue(index, []);
  it("the fixed ramp mix is printed from ASSESS_RULES.fixedMix, not typed into the component", () => {
    const mix = ASSESS_RULES.fixedMix;
    const saved = { ...mix };
    try {
      mix.Easy = 0.5; mix.Medium = 0.3; mix.Hard = 0.2;
      render(<AssessSetup catalogue={cat} topics={TOPICS} models={[]} history={[]} ready onStart={() => {}} />);
      expect(screen.getByText(/50% Easy, 30% Medium, 20% Hard/)).toBeTruthy();
    } finally { Object.assign(mix, saved); }
  });
});

describe("M-05 Skip is guarded against a double click", () => {
  it("a second skip right after the first (the next item has just opened) is ignored", () => {
    const r = mk();
    const first = closeCurrent(r, "skip", T0 + 5000);
    expect(first.item).toMatchObject({ ref: "sql:1", ok: false });
    const opened = openNext(first.run, it_(2, "Medium"), T0 + 5000);
    const second = closeCurrent(opened, "skip", T0 + 5000 + SKIP_GUARD_MS - 1);
    expect(second.item).toBeNull();
    expect(second.run).toBe(opened); // untouched: the next item is still open
    // a deliberate skip after the guard still counts as a miss
    expect(closeCurrent(opened, "skip", T0 + 5000 + SKIP_GUARD_MS + 1).item).toMatchObject({ ref: "sql:2", ok: false, attempts: 0 });
  });
});

describe("H-08 loadRun validates the stored run", () => {
  const stored = (patch: Record<string, unknown>) => localStorage.setItem(ACTIVE_KEY, JSON.stringify({ ...mk(), ...patch }));
  it("a valid run loads", () => { stored({}); expect(loadRun()?.id).toBe("as-1"); });
  it("a run whose open item has no usable startedAt (NaN is stored as null) is discarded, not loaded", () => {
    stored({ current: { startedAt: null, attempts: 0, passed: false } });
    expect(loadRun()).toBeNull();
    stored({ current: { startedAt: "soon", attempts: 0, passed: false } });
    expect(loadRun()).toBeNull();
    stored({ current: { startedAt: T0, attempts: "x", passed: false } });
    expect(loadRun()).toBeNull();
  });
  it("other malformed fields are discarded too", () => {
    stored({ startedAt: null }); expect(loadRun()).toBeNull();
    stored({ results: [{ ref: "sql:1" }] }); expect(loadRun()).toBeNull();
    stored({ endsAt: "later" }); expect(loadRun()).toBeNull();
  });
  it("a finished run (no open item) still loads", () => { stored({ current: null, finishedAt: T0 + 1 }); expect(loadRun()?.finishedAt).toBe(T0 + 1); });
});
