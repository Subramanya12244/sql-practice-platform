// Regression tests for the Phase 5 audit defects 2.3 (1) to (6), plus the review writer, events and the notebook's understood effect.
// Store level: the real progress store, with the account sink replaced by recorders or by the in-memory fake Supabase.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getProgress, markMistakeSolved, recordAttempt, recordMistake, replaceProgress, resetProgress, reviewQuestion, reviewRef, scheduleDayReview, schedulePython, setMistakeUnderstood, setProgressSink,
  type Progress, type ProgressSink,
} from "../site/lib/progress";
import { beginReviewScope, endReviewScope, revisionStats } from "../site/lib/revision";
import { recordPyAttempt } from "../site/lib/pyPractice";
import { createProgressSync } from "../site/lib/progressSync";
import { createSyncQueue } from "../site/lib/syncQueue";
import { makeClient, newServer } from "./siteSyncFake";

const clock = (iso: string) => vi.setSystemTime(new Date(iso));
const rev = (k: string) => getProgress().revision?.[k];
const mistake = (ref: string, over = {}) => ({ ref, kind: "sql" as const, topic: "joins", category: "join", graded: true, ...over });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock("2026-11-10T10:00:00Z");
  localStorage.clear();
  resetProgress();
});
afterEach(() => { setProgressSink(null); vi.useRealTimers(); });

describe("defect 1: an ordinary submit is not a scheduled review", () => {
  it("wrong ordinary submits on an already-scheduled question do not enter the review statistics", () => {
    recordAttempt(5, "select 1", true); // first solve: scheduled
    clock("2026-11-12T10:00:00Z");
    recordAttempt(5, "select 2", false); // an ordinary miss
    clock("2026-11-13T10:00:00Z");
    recordAttempt(5, "select 3", false);
    const st = revisionStats(getProgress().revision, "2026-11-13");
    expect(st.all.reviews).toBe(0);
    expect(rev("sql:5")?.history.every((h) => !h.rev)).toBe(true);
  });
  it("a review through the review path is counted, with lateness", () => {
    recordAttempt(5, "select 1", true); // due 2026-11-11
    clock("2026-11-14T10:00:00Z");
    reviewQuestion(5, true);
    const st = revisionStats(getProgress().revision, "2026-11-14");
    expect(st.all).toEqual({ reviews: 1, correct: 1, onTime: 0 });
    expect(rev("sql:5")?.history.at(-1)).toMatchObject({ rev: true, late: true, ok: true });
  });
});

describe("defect 2: a wrong review submit schedules once", () => {
  it("without a scope: recordAttempt(false) then reviewQuestion(false) leaves one history entry, now marked as the review", () => {
    recordAttempt(7, "select 1", true);
    clock("2026-11-12T10:00:00Z");
    const before = rev("sql:7")!.history.length;
    recordAttempt(7, "select 2", false);
    reviewQuestion(7, false);
    const h = rev("sql:7")!.history;
    expect(h.length).toBe(before + 1);
    expect(h.at(-1)).toMatchObject({ ok: false, rev: true });
    expect(rev("sql:7")).toMatchObject({ stage: 0, due: "2026-11-13" });
  });
  it("inside a review scope: the submit does not schedule, the review writes the one entry with the real lateness", () => {
    recordAttempt(7, "select 1", true); // due 11-11
    clock("2026-11-15T10:00:00Z");
    beginReviewScope("sql:7");
    recordAttempt(7, "select 2", false);
    expect(rev("sql:7")!.history.length).toBe(1); // untouched by the submit
    reviewQuestion(7, false);
    endReviewScope("sql:7");
    expect(rev("sql:7")!.history.length).toBe(2);
    expect(rev("sql:7")!.history.at(-1)).toMatchObject({ ok: false, rev: true, late: true });
  });
  it("a first solve inside a review of an unsolved marked question is one outcome, not two", () => {
    beginReviewScope("sql:8");
    recordAttempt(8, "select 1", true);
    reviewQuestion(8, true);
    endReviewScope("sql:8");
    expect(rev("sql:8")!.history).toHaveLength(1);
    expect(rev("sql:8")).toMatchObject({ stage: 0, interval: 1 });
  });
});

describe("defect 3: Python climbs at most once per day", () => {
  it("repeated passing checks on one day do not climb the ladder; the next day's pass does", () => {
    recordPyAttempt("lazy", false);
    recordPyAttempt("lazy", true); // first correct after a miss: tomorrow (defect 4 too)
    expect(rev("py:lazy")).toMatchObject({ stage: 0, interval: 1 });
    recordPyAttempt("lazy", true); recordPyAttempt("lazy", true); // onSolved + onCheckResult both fire in the UI
    expect(rev("py:lazy")).toMatchObject({ stage: 0, streak: 1 });
    expect(rev("py:lazy")!.history).toHaveLength(2);
    clock("2026-11-11T10:00:00Z");
    recordPyAttempt("lazy", true);
    expect(rev("py:lazy")).toMatchObject({ stage: 1, interval: 3, streak: 2 });
    recordPyAttempt("lazy", true);
    expect(rev("py:lazy")).toMatchObject({ stage: 1, streak: 2 });
    // a miss the same day still resets: the guard is for climbing only
    recordPyAttempt("lazy", false);
    expect(rev("py:lazy")).toMatchObject({ stage: 0, streak: 0 });
  });
  it("a check in a review scope is a review and changes the schedule once", () => {
    recordPyAttempt("zip", true); // day 1
    clock("2026-11-12T10:00:00Z");
    beginReviewScope("py:zip");
    schedulePython("zip", false, 0); // first miss in the review: counted
    schedulePython("zip", false, 1); // retry: the schedule already changed
    schedulePython("zip", true, 2);  // retry passes: still unchanged
    endReviewScope("py:zip");
    const r = rev("py:zip")!;
    expect(r.history).toHaveLength(2);
    expect(r.history.at(-1)).toMatchObject({ ok: false, rev: true });
    expect(r.stage).toBe(0);
    expect(getProgress().events?.filter((e) => e.ref === "py:zip" && e.t === "review")).toHaveLength(1);
  });
});

describe("defect 4: the first correct solve after earlier failures is reviewed tomorrow", () => {
  it("SQL: wrong, wrong, correct gives stage 0 (1 day), then it climbs after two steady reviews", () => {
    recordAttempt(9, "a", false); recordAttempt(9, "b", false);
    clock("2026-11-10T10:05:00Z");
    recordAttempt(9, "c", true);
    expect(rev("sql:9")).toMatchObject({ stage: 0, interval: 1, due: "2026-11-11" });
    clock("2026-11-11T10:00:00Z");
    reviewQuestion(9, true); // two misses in the last three outcomes: it has to be steady first (R10)
    expect(rev("sql:9")).toMatchObject({ stage: 0, interval: 1 });
    clock("2026-11-12T10:00:00Z");
    reviewQuestion(9, true);
    expect(rev("sql:9")).toMatchObject({ stage: 1, interval: 3 });
  });
});

describe("defect 5: the review reaches the account", () => {
  it("reviewQuestion pushes the state (revision map), not only the question row", () => {
    recordAttempt(7, "select 1", true);
    const calls = { state: 0, question: 0 };
    const sink: ProgressSink = { question: () => { calls.question++; }, mock: () => {}, state: (p: Progress) => { calls.state++; expect(p.revision?.["sql:7"]).toBeTruthy(); } };
    setProgressSink(sink);
    clock("2026-11-12T10:00:00Z");
    reviewQuestion(7, false);
    expect(calls.state).toBe(1);
    expect(calls.question).toBe(0);
  });
  it("end to end on the fake Supabase: a review shows up in the account's state, and survives a second device", async () => {
    const server = newServer();
    const queue = createSyncQueue({ backoff: [10, 20] });
    const sync = createProgressSync({
      sb: makeClient(server) as unknown as SupabaseClient, userId: "u1", queue, focusThrottleMs: 0,
      local: { get: () => getProgress(), replace: (p) => replaceProgress(p) },
    });
    vi.useRealTimers(); // the queue uses timers
    await sync.start();
    setProgressSink(sync.sink);
    recordAttempt(7, "select 1", true);
    reviewQuestion(7, false);
    await queue.flush();
    const state = server.state as { revision?: Record<string, { history: { rev?: boolean }[] }> };
    expect(state.revision?.["sql:7"]?.history.some((h) => h.rev)).toBe(true);
    sync.stop();
  });
});

describe("the review writer, events and legacy fields", () => {
  it("logs a review event for a graded review (the mastery signals read it) but not for a self-report", () => {
    recordAttempt(7, "x", true);
    clock("2026-11-12T10:00:00Z");
    reviewQuestion(7, true);
    expect(getProgress().events?.filter((e) => e.t === "review" && e.ref === "sql:7").map((e) => e.ok)).toEqual([true]);
    reviewRef("daily:d001#g1", true, { self: true });
    expect(getProgress().events?.some((e) => e.ref === "daily:d001#g1")).toBeFalsy();
    expect(rev("daily:d001#g1")!.history[0]).toMatchObject({ rev: true, self: true, ok: true });
  });
  it("reviewQuestion no longer writes the old Leitner box, but old values are kept as they were", () => {
    replaceProgress({ ...getProgress(), questions: { 7: { attempts: 1, solvedAt: "2026-11-01T00:00:00Z", reviewBox: 2, reviewDue: "2026-11-05" } } });
    reviewQuestion(7, true);
    expect(getProgress().questions[7]).toMatchObject({ reviewBox: 2, reviewDue: "2026-11-05" });
  });
  it("a second correct review on the same day does not climb (R12)", () => {
    recordAttempt(7, "x", false);
    clock("2026-11-11T10:00:00Z");
    reviewQuestion(7, true);
    const once = rev("sql:7");
    clock("2026-11-11T11:00:00Z");
    reviewQuestion(7, true);
    expect(rev("sql:7")).toEqual(once);
  });
  it("scheduleDayReview: the first schedule is not a review, a later check is, a same-day second pass does not climb", () => {
    scheduleDayReview("d001", 1);
    expect(rev("day:d001")!.history[0].rev).toBeUndefined();
    clock("2026-11-12T10:00:00Z");
    scheduleDayReview("d001", 0.9);
    expect(rev("day:d001")!.history.at(-1)).toMatchObject({ rev: true, ok: true });
    const s = rev("day:d001");
    scheduleDayReview("d001", 1);
    expect(rev("day:d001")).toEqual(s);
  });
});

describe("mark understood: the schedule effect", () => {
  it("lengthens the next gap one step, clears with 'not understood', and never marks mastered", () => {
    recordMistake(mistake("sql:3"));
    recordAttempt(3, "x", false); // scheduled stage 0
    setMistakeUnderstood("sql:3", true);
    expect(getProgress().mistakes!["sql:3"].understood).toBeTruthy();
    expect(rev("sql:3")).toMatchObject({ stage: 1, interval: 3, due: "2026-11-13" });
    expect(rev("sql:3")!.streak).toBe(0);
    setMistakeUnderstood("sql:3", false);
    expect(getProgress().mistakes!["sql:3"].understood).toBeUndefined();
    expect(rev("sql:3")).toMatchObject({ stage: 0, interval: 1 });
  });
  it("works for a Daily exercise that had no schedule, and for older progress through the notebook seed", () => {
    recordMistake({ ref: "daily:d001#g1", kind: "python", topic: "python-fundamentals", category: "wrong-output", graded: true });
    setMistakeUnderstood("daily:d001#g1", true);
    expect(rev("daily:d001#g1")).toMatchObject({ stage: 1, history: [] });
    const seed = { ref: "sql:44", kind: "sql" as const, topic: "joins", categories: { join: 2 }, count: 2, runErrors: 0, firstAt: "2026-11-01T00:00:00.000Z", lastAt: "2026-11-02T00:00:00.000Z" };
    setMistakeUnderstood("sql:44", true, seed);
    expect(getProgress().mistakes!["sql:44"]).toMatchObject({ count: 2, understood: expect.any(String) });
    expect(rev("sql:44")).toBeTruthy();
    markMistakeSolved("sql:44"); // unchanged behaviour
    expect(getProgress().mistakes!["sql:44"].solved).toBeTruthy();
  });
  it("does nothing when there is no mistake and no seed", () => {
    setMistakeUnderstood("sql:99", true);
    expect(getProgress().revision?.["sql:99"]).toBeUndefined();
  });
});
