import { describe, expect, it } from "vitest";
import { SIGNAL_RULES, dailyDayOf, signalsOf, topicSignals, type SignalInputs } from "../site/lib/learning/signals";
import { TOPICS } from "../site/lib/learning/topics";
import type { AttemptEvent, TopicSignals } from "../site/lib/learning/contract";
import type { Progress } from "../site/lib/progress";
import type { Mistake } from "../site/lib/mistakes";
import type { RevItem } from "../site/lib/revision";
import type { SolveSession } from "../site/lib/solveSessions";
import type { PyExerciseMeta } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const NOW = new Date("2026-12-04T12:00:00Z");
const q = (number: number, topic: string, difficulty = "Easy"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: topic, difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }) as QuestionSummary;
const ex = (slug: string, o: Partial<PyExerciseMeta> = {}): PyExerciseMeta => ({ slug, title: slug, difficulty: "Easy", description: "", topic: "python-collections", minutes: 10, code: `PY-${slug}`, concepts: [], category: "fundamentals", skill: "", time: "", space: "", ...o }) as PyExerciseMeta;
const prog = (o: Partial<Progress> & { events?: AttemptEvent[] } = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o }) as Progress;
let n = 0;
const sess = (o: Partial<SolveSession>): SolveSession => ({ id: `s${++n}`, kind: "sql", ref: "sql:1", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:05:00Z", activeSec: 300, attempts: 1, executions: 1, hints: 0, status: "solved", difficulty: "Easy", topic: "left-join", ...o });
const ev = (o: Partial<AttemptEvent> & { ref: string; t: AttemptEvent["t"] }): AttemptEvent => ({ id: `e${++n}`, at: "2026-12-02T10:00:00Z", ...o });
const mistake = (ref: string, o: Partial<Mistake> = {}): Mistake => ({ ref, kind: "sql", topic: "left-join", categories: { join: 1 }, count: 1, runErrors: 0, firstAt: "2026-12-01T10:00:00Z", lastAt: "2026-12-01T10:00:00Z", ...o });
const rev = (o: Partial<RevItem> = {}): RevItem => ({ due: "2026-12-10", interval: 3, streak: 0, last: "2026-12-01T10:00:00Z", history: [], stage: 1, ...o });

const index = [q(1, "left-join"), q(2, "left-join", "Medium"), q(3, "left-join", "Hard"), q(4, "left-join"), q(5, "window-functions"), q(6, "aggregations")];
const exercises = [ex("p1"), ex("p2", { difficulty: "Medium" }), ex("pd1", { topic: "python-pandas", category: "etl", concepts: ["pandas merge", "left join"] }), ex("np1", { topic: "python-numpy", category: "processing", concepts: ["NumPy vectorisation"] })];
const run = (o: Partial<SignalInputs> = {}) => topicSignals({ index, exercises, progress: prog(), pyStats: {}, sessions: [], now: NOW, ...o });
const of = (all: TopicSignals[], id: string) => signalsOf(all, id)!;
const solvedQ = (extra = {}) => ({ attempts: 1, practiced: true, solvedAt: "2026-12-01T10:00:00Z", ...extra });

describe("shape", () => {
  it("returns one entry per topic in taxonomy order, all empty for a new learner", () => {
    const all = run();
    expect(all.map((s) => s.topic)).toEqual(TOPICS.map((t) => t.id));
    for (const s of all) expect(s).toMatchObject({ attempted: 0, solved: 0, attempts: 0, incorrect: 0, independentSolves: 0, assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null, recentSuccess: null, trend: null, lastAt: null, assessed: { attempts: 0, correct: 0 }, revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 } });
  });
  it("S1 counts catalogue items by topic and difficulty, Pandas and NumPy exercises under their own topic", () => {
    const all = run();
    expect(of(all, "sql:left-join")).toMatchObject({ items: 4, itemsByDifficulty: { Easy: 2, Medium: 1, Hard: 1 } });
    expect(of(all, "python:fundamentals").items).toBe(2);
    expect(of(all, "pandas:merging").items).toBe(1);
    expect(of(all, "numpy:arrays").items).toBe(1);
    expect(of(all, "python:etl").items).toBe(0);
  });
  it("is pure: the same input gives the same output and the input is not changed", () => {
    const p = prog({ questions: { 1: solvedQ() } });
    const before = JSON.stringify(p);
    expect(run({ progress: p })).toEqual(run({ progress: p }));
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe("S2 and S3: solved and attempted", () => {
  it("a solve is counted by difficulty; a lesson view or bookmark is not evidence", () => {
    const s = of(run({ progress: prog({ questions: { 1: solvedQ(), 2: { attempts: 0 } }, read: { "sql-joins": "2026-12-01T00:00:00Z" }, bookmarks: ["q:3"] }) }), "sql:left-join");
    expect(s).toMatchObject({ solved: 1, attempted: 1, solvedByDifficulty: { Easy: 1, Medium: 0, Hard: 0 } });
  });
  it("Python completion comes from lessons[py:slug]", () => {
    const all = run({ progress: prog({ lessons: { "py:p2": "2026-12-01T00:00:00Z" } }), pyStats: { p2: { attempts: 2, passes: 1, lastAt: "2026-12-01T00:00:00Z", lastOk: true } } });
    expect(of(all, "python:fundamentals")).toMatchObject({ solved: 1, solvedByDifficulty: { Medium: 1 }, attempts: 2, incorrect: 1 });
  });
  it("a solve imported from the repo is solved and attempted but never independent or assisted", () => {
    const s = of(run({ progress: prog({ questions: { 1: { attempts: 3, solvedAt: "2026-11-01T00:00:00Z", imported: true } } }) }), "sql:left-join");
    expect(s).toMatchObject({ solved: 1, attempted: 1, attempts: 0, independentSolves: 0, assistedSolves: 0 });
  });
  it("an event never makes an item solved", () => {
    const s = of(run({ progress: prog({ events: [ev({ ref: "sql:1", t: "attempt", ok: true })] }) }), "sql:left-join");
    expect(s).toMatchObject({ solved: 0, attempted: 1, attempts: 1 });
  });
});

describe("S4: attempts and incorrect", () => {
  it("SQL uses the larger of counters and events, so nothing is counted twice", () => {
    const events = [ev({ ref: "sql:1", t: "attempt", ok: false }), ev({ ref: "sql:1", t: "attempt", ok: false }), ev({ ref: "sql:1", t: "attempt", ok: true })];
    const withEvents = of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 3, errorKinds: { "Wrong result": 2 } }) }, events }) }), "sql:left-join");
    const without = of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 3, errorKinds: { "Wrong result": 2 } }) } }) }), "sql:left-join");
    expect(withEvents).toMatchObject({ attempts: 3, incorrect: 2 });
    expect(without).toMatchObject({ attempts: 3, incorrect: 2 });
  });
  it("events alone count when a counter is behind (merged accounts keep the larger side)", () => {
    const events = Array.from({ length: 5 }, () => ev({ ref: "sql:1", t: "attempt", ok: false }));
    expect(of(run({ progress: prog({ questions: { 1: { attempts: 1, practiced: true } }, events }) }), "sql:left-join")).toMatchObject({ attempts: 5, incorrect: 5 });
  });
  it("incorrect falls back to the Notebook count, then to attempts (unsolved) or attempts - 1 (solved)", () => {
    expect(of(run({ progress: prog({ questions: { 1: { attempts: 4, practiced: true } } }) }), "sql:left-join").incorrect).toBe(4);
    expect(of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 4 }) } }) }), "sql:left-join").incorrect).toBe(3);
    expect(of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 4 }) }, mistakes: { "sql:1": mistake("sql:1", { count: 2 }) } }) }), "sql:left-join").incorrect).toBe(2);
  });
  it("imports do not count as attempts (practiced is required)", () => {
    expect(of(run({ progress: prog({ questions: { 1: { attempts: 9, solvedAt: "2026-11-01T00:00:00Z" } } }) }), "sql:left-join").attempts).toBe(0);
  });
  it("assess events are counted in assessed only", () => {
    const s = of(run({ progress: prog({ events: [ev({ ref: "sql:1", t: "assess", ok: true }), ev({ ref: "sql:2", t: "assess", ok: false })] }) }), "sql:left-join");
    expect(s.assessed).toEqual({ attempts: 2, correct: 1 });
    expect(s.attempts).toBe(0);
  });
  it("Daily checks add attempts and incorrect to the lesson's topic, not to items or solves", () => {
    expect(dailyDayOf("daily:d049#g1")).toBe("d049");
    expect(dailyDayOf("day:d049")).toBe("d049");
    expect(dailyDayOf("sql:1")).toBeNull();
    const events = [ev({ ref: "daily:d049#g1", t: "check", ok: false }), ev({ ref: "daily:d049#g1", t: "check", ok: true }), ev({ ref: "daily:d049", t: "check", ok: false })];
    const s = of(run({ progress: prog({ events }) }), "sql:window-functions");
    expect(s).toMatchObject({ attempts: 3, incorrect: 2, solved: 0, attempted: 0 });
    // A day with no topic (Excel) adds to nothing.
    expect(run({ progress: prog({ events: [ev({ ref: "daily:a091#g1", t: "check", ok: false })] }) }).every((x) => x.attempts === 0)).toBe(true);
  });
  it("a Daily Notebook entry is read once even when events exist for the same ref", () => {
    const m = { "daily:d049#g1": mistake("daily:d049#g1", { kind: "sql", topic: "sql-advanced", count: 3 }) };
    expect(of(run({ progress: prog({ mistakes: m }) }), "sql:window-functions")).toMatchObject({ attempts: 3, incorrect: 3 });
    const events = [ev({ ref: "daily:d049#g1", t: "check", ok: false }), ev({ ref: "daily:d049#g1", t: "check", ok: false })];
    expect(of(run({ progress: prog({ mistakes: m, events }) }), "sql:window-functions")).toMatchObject({ attempts: 3, incorrect: 3 });
  });
});

describe("S5: independent and assisted solves", () => {
  it("no hint and 2 attempts or fewer is independent; 3 attempts is neither", () => {
    const s = of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 2 }), 2: solvedQ({ attempts: 3 }) } }) }), "sql:left-join");
    expect(s).toMatchObject({ solved: 2, independentSolves: 1, assistedSolves: 0 });
  });
  it("the assisted flag, a revealed solution, or a session with hints >= 2 make a solve assisted", () => {
    const s = of(run({
      progress: prog({ questions: { 1: solvedQ({ assisted: true }), 2: solvedQ({ revealed: true }), 3: solvedQ(), 4: solvedQ() } }),
      sessions: [sess({ ref: "sql:3", hints: 2 }), sess({ ref: "sql:4", hints: 1 })],
    }), "sql:left-join");
    expect(s).toMatchObject({ solved: 4, assistedSolves: 3, independentSolves: 1 });
  });
  it("a stage 1 hint is free; a stage 2 hint before the solve is help; a hint after the solve is not", () => {
    const solvedAt = "2026-12-01T10:00:00Z";
    const mk = (events: AttemptEvent[]) => of(run({ progress: prog({ questions: { 1: solvedQ({ solvedAt }) }, events }) }), "sql:left-join");
    expect(mk([ev({ ref: "sql:1", t: "hint", lvl: 1, at: "2026-12-01T09:00:00Z" })])).toMatchObject({ independentSolves: 1, assistedSolves: 0, hintsUsed: 1 });
    expect(mk([ev({ ref: "sql:1", t: "hint", lvl: 2, at: "2026-12-01T09:00:00Z" })])).toMatchObject({ independentSolves: 0, assistedSolves: 1 });
    expect(mk([ev({ ref: "sql:1", t: "reveal", at: "2026-12-01T09:30:00Z" })])).toMatchObject({ assistedSolves: 1 });
    expect(mk([ev({ ref: "sql:1", t: "hint", lvl: 3, at: "2026-12-03T09:00:00Z" })])).toMatchObject({ independentSolves: 1, assistedSolves: 0 });
  });
  it("attempts after the first logged pass (a revision re-solve) do not make an early solve slow", () => {
    const events = [ev({ ref: "sql:1", t: "attempt", ok: true, at: "2026-12-01T10:00:00Z" }), ev({ ref: "sql:1", t: "attempt", ok: false, at: "2026-12-02T10:00:00Z" }), ev({ ref: "sql:1", t: "attempt", ok: false, at: "2026-12-02T10:01:00Z" })];
    expect(of(run({ progress: prog({ questions: { 1: solvedQ({ attempts: 3 }) }, events }) }), "sql:left-join").independentSolves).toBe(1);
  });
  it("a Python solve with no recorded attempt on this device is solved only", () => {
    const s = of(run({ progress: prog({ lessons: { "py:p1": "2026-12-01T00:00:00Z" } }) }), "python:fundamentals");
    expect(s).toMatchObject({ solved: 1, independentSolves: 0, assistedSolves: 0 });
  });
  it("a Python solve with hints in its solved session is assisted", () => {
    const s = of(run({
      // The solved session ends at the solve time (a session that began after the solve is not help; see siteFaFixes H-01).
      progress: prog({ lessons: { "py:p1": "2026-12-01T10:05:00Z" } }), pyStats: { p1: { attempts: 1, passes: 1, lastAt: "2026-12-01T10:05:00Z", lastOk: true } },
      sessions: [sess({ kind: "python", ref: "py:p1", hints: 2, topic: "fundamentals" })],
    }), "python:fundamentals");
    expect(s).toMatchObject({ assistedSolves: 1, independentSolves: 0, hintsUsed: 2 });
  });
});

describe("S6: hints used", () => {
  it("SQL hint level maps to hint levels above the free concept, capped at 3; events add when larger", () => {
    const hint = (hintLevel: number, events: AttemptEvent[] = []) => of(run({ progress: prog({ questions: { 1: { attempts: 1, practiced: true, hintLevel } }, events }) }), "sql:left-join").hintsUsed;
    expect(hint(1)).toBe(0);
    expect(hint(2)).toBe(1);
    expect(hint(4)).toBe(3);
    expect(hint(5)).toBe(3);
    expect(hint(2, [ev({ ref: "sql:1", t: "hint", lvl: 1 }), ev({ ref: "sql:1", t: "hint", lvl: 2 }), ev({ ref: "sql:1", t: "hint", lvl: 3 }), ev({ ref: "sql:1", t: "hint", lvl: 4 })])).toBe(4);
  });
});

describe("S7: repeated mistakes", () => {
  const m = (ref: string, cats: Record<string, number>) => mistake(ref, { categories: cats, count: Object.values(cats).reduce((a, b) => a + b, 0) });
  it("a category with 3 or more failures across 2 or more items repeats", () => {
    const s = of(run({ progress: prog({ mistakes: { "sql:1": m("sql:1", { join: 2 }), "sql:2": m("sql:2", { join: 1 }) } }) }), "sql:left-join");
    expect(s.repeatedMistakes).toEqual([{ kind: "join", count: 3 }]);
  });
  it("3 failures on one item, or 2 across two items, do not", () => {
    expect(of(run({ progress: prog({ mistakes: { "sql:1": m("sql:1", { join: 5 }) } }) }), "sql:left-join").repeatedMistakes).toEqual([]);
    expect(of(run({ progress: prog({ mistakes: { "sql:1": m("sql:1", { join: 1 }), "sql:2": m("sql:2", { join: 1 }) } }) }), "sql:left-join").repeatedMistakes).toEqual([]);
  });
  it("is filed under the item's own topic, so a Pandas exercise does not count toward Python", () => {
    const mm = { "py:pd1": mistake("py:pd1", { kind: "python", topic: "etl", categories: { types: 2 }, count: 2 }), "py:np1": mistake("py:np1", { kind: "python", topic: "processing", categories: { types: 2 }, count: 2 }) };
    const all = run({ progress: prog({ mistakes: mm }) });
    expect(of(all, "pandas:merging").repeatedMistakes).toEqual([]);
    expect(of(all, "python:etl").repeatedMistakes).toEqual([]);
    const two = { ...mm, "py:p1": mistake("py:p1", { kind: "python", topic: "fundamentals", categories: { types: 2 }, count: 2 }), "py:p2": mistake("py:p2", { kind: "python", topic: "fundamentals", categories: { types: 1 }, count: 1 }) };
    expect(of(run({ progress: prog({ mistakes: two }) }), "python:fundamentals").repeatedMistakes).toEqual([{ kind: "types", count: 3 }]);
  });
});

describe("S8: time pressure", () => {
  const timed = (secs: number[], difficulty = "Easy") => {
    const idx = secs.map((_, i) => q(10 + i, "cte", difficulty));
    return of(topicSignals({
      index: idx, exercises: [], pyStats: {}, now: NOW,
      progress: prog({ questions: Object.fromEntries(idx.map((x) => [x.number, solvedQ()])) }),
      sessions: secs.map((s, i) => sess({ ref: `sql:${10 + i}`, activeSec: s, topic: "cte" })),
    }), "sql:cte").timePressure;
  };
  it("is the median of seconds over the difficulty target (Easy 300 s) with 3 or more timed solves", () => {
    expect(timed([150, 300, 600])).toBe(1);
    expect(timed([150, 150, 150])).toBe(0.5);
    expect(timed([600, 600, 900, 900], "Easy")).toBe(2.5);
  });
  it("is null with fewer than 3 timed solves, and ignores untimed solves", () => {
    expect(timed([300, 300])).toBeNull();
    expect(timed([300, 0, 300])).toBeNull();
    expect(SIGNAL_RULES.timedMin).toBe(3);
  });
  it("uses the Hard target (1500 s) for Hard items", () => {
    expect(timed([750, 750, 750], "Hard")).toBe(0.5);
  });
});

describe("S9: revision", () => {
  it("counts scheduled reviews only, remembered, mastered and due now", () => {
    const history = [{ at: "2026-11-01T00:00:00Z", ok: true }, { at: "2026-11-05T00:00:00Z", ok: true, rev: true }, { at: "2026-11-12T00:00:00Z", ok: false, rev: true }, { at: "2026-11-13T00:00:00Z", ok: true, rev: true }];
    const all = run({ progress: prog({ revision: { "sql:1": rev({ history, due: "2026-12-04" }), "sql:2": rev({ due: "2026-12-05", stage: 4, streak: 3 }), "py:p1": rev({ due: "2026-12-01" }) } }) });
    expect(of(all, "sql:left-join").revision).toEqual({ reviews: 3, remembered: 2, dueNow: 1, mastered: 1 });
    expect(of(all, "python:fundamentals").revision.dueNow).toBe(1);
  });
  it("a Daily lesson revision is filed under its topic", () => {
    // dueNow is the count of dueItems: a completed Daily day with a schedule due today (a day without completion is not due).
    const daily = { days: { d049: { completedAt: "2026-12-01T10:00:00Z" } } } as unknown as Progress["daily"];
    expect(of(run({ progress: prog({ daily, revision: { "day:d049": rev({ due: "2026-12-04" }) } }) }), "sql:window-functions").revision.dueNow).toBe(1);
    expect(of(run({ progress: prog({ revision: { "day:d049": rev({ due: "2026-12-04" }) } }) }), "sql:window-functions").revision.dueNow).toBe(0);
  });
});

describe("S10: recent success and trend", () => {
  const attempts = (ok: boolean[], ref = "sql:1") => ok.map((o, i) => ev({ ref, t: "attempt", ok: o, at: `2026-12-0${1 + Math.floor(i / 9)}T10:${String(i % 60).padStart(2, "0")}:00Z` }));
  it("is null below 3 graded outcomes and the pass share of the last 10 from 3", () => {
    expect(of(run({ progress: prog({ events: attempts([true, false]) }) }), "sql:left-join").recentSuccess).toBeNull();
    expect(of(run({ progress: prog({ events: attempts([true, false, false]) }) }), "sql:left-join").recentSuccess).toBe(0.333);
    expect(of(run({ progress: prog({ events: attempts([false, false, false, false, false, false, false, false, false, false, true, true, true, true]) }) }), "sql:left-join").recentSuccess).toBe(0.4);
  });
  it("trend needs 6 outcomes: the recent half (at most 5) minus the up to 5 before it", () => {
    expect(of(run({ progress: prog({ events: attempts([true, false, false, false, true]) }) }), "sql:left-join").trend).toBeNull();
    expect(of(run({ progress: prog({ events: attempts([false, false, false, false, false, true, true, true, true, true]) }) }), "sql:left-join").trend).toBe(1);
    expect(of(run({ progress: prog({ events: attempts([true, true, true, true, true, false, false, false, false, false]) }) }), "sql:left-join").trend).toBe(-1);
    expect(of(run({ progress: prog({ events: attempts([false, true, true, true, true, true]) }) }), "sql:left-join").trend).toBe(0.333); // 3 against 3
    expect(of(run({ progress: prog({ events: attempts([true, true, false, false, true, true, true, true, true, true, true, true]) }) }), "sql:left-join").trend).toBe(0.4); // last 5 all passed, the 5 before them: 3 of 5
  });
  it("falls back to tried sessions (solved = pass) when the topic has fewer than 3 events", () => {
    const sessions = [sess({ status: "abandoned" }), sess({ status: "abandoned" }), sess({ status: "solved" }), sess({ status: "abandoned", executions: 0, attempts: 0 })];
    expect(of(run({ sessions }), "sql:left-join").recentSuccess).toBe(0.333); // the open-and-leave session is not tried
    expect(of(run({ sessions, progress: prog({ events: attempts([true]) }) }), "sql:left-join").recentSuccess).toBe(0.333);
  });
  it("uses events once there are 3 or more, ignoring sessions", () => {
    const sessions = [sess({ status: "abandoned" }), sess({ status: "abandoned" }), sess({ status: "abandoned" })];
    expect(of(run({ sessions, progress: prog({ events: attempts([true, true, true]) }) }), "sql:left-join").recentSuccess).toBe(1);
  });
  it("outcomes of different items in one topic form one series, ordered by time", () => {
    const events = [ev({ ref: "sql:2", t: "attempt", ok: true, at: "2026-12-03T10:00:00Z" }), ev({ ref: "sql:1", t: "attempt", ok: false, at: "2026-12-01T10:00:00Z" }), ev({ ref: "sql:3", t: "attempt", ok: false, at: "2026-12-02T10:00:00Z" })];
    expect(of(run({ progress: prog({ events }) }), "sql:left-join").recentSuccess).toBe(0.333);
  });
});

describe("S11 and S12: assessed and last activity", () => {
  it("lastAt is the latest of events, sessions, checks, solves and failures", () => {
    const all = run({
      progress: prog({ questions: { 1: solvedQ({ solvedAt: "2026-11-20T00:00:00Z" }) }, events: [ev({ ref: "sql:2", t: "hint", lvl: 1, at: "2026-12-01T08:00:00Z" })], mistakes: { "sql:3": mistake("sql:3", { lastAt: "2026-11-25T00:00:00Z" }) } }),
      sessions: [sess({ ref: "sql:4", endedAt: "2026-11-30T00:00:00Z" })],
    });
    expect(of(all, "sql:left-join").lastAt).toBe("2026-12-01T08:00:00Z");
    expect(of(all, "sql:cte").lastAt).toBeNull();
  });
  it("Python check time counts", () => {
    expect(of(run({ pyStats: { p1: { attempts: 1, passes: 0, lastAt: "2026-12-03T00:00:00Z", lastOk: false } } }), "python:fundamentals").lastAt).toBe("2026-12-03T00:00:00Z");
  });
});

describe("back-compat: old records without events, sessions or mistakes", () => {
  it("a minimal old Progress computes without error and ignores the missing fields", () => {
    const old = { version: 1, questions: { 1: { attempts: 2, solvedAt: "2026-10-01T00:00:00Z", practiced: true } }, activeDays: [], cards: {} } as Progress;
    const s = of(run({ progress: old }), "sql:left-join");
    expect(s).toMatchObject({ solved: 1, attempts: 2, incorrect: 1, independentSolves: 1, recentSuccess: null, lastAt: "2026-10-01T00:00:00Z" });
  });
  it("a record with an events field present but empty equals one without", () => {
    const base = prog({ questions: { 1: solvedQ() } });
    expect(run({ progress: { ...base, events: [] } as Progress })).toEqual(run({ progress: base }));
  });
  it("ignores events of refs that map to no topic", () => {
    expect(run({ progress: prog({ events: [ev({ ref: "sql:999", t: "attempt", ok: false }), ev({ ref: "project:x#1", t: "attempt", ok: false })] }) }).every((s) => s.attempts === 0)).toBe(true);
  });
});
