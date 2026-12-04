// Phase 5 (agent F): backward compatibility. A progress record saved before Phase 5 (no `events`) must load, accept new writes,
// sync, export and import without losing a single existing key; a newer record is still protected.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mergeProgress, mockToRow, progressToRows, progressToState } from "../site/lib/account";
import { validateProgress } from "../site/lib/progressValidate";
import { GRACE_MS, STALE_MS, getActive, noteAttempt, openSession, sweepStale, type SolveSession } from "../site/lib/solveSessions";

const KEY = "sqlp.public.progress";

/** What a Phase 4 browser saved: questions, sessions, mistakes, revision, daily, mocks with topics. No `events`. */
const OLD = {
  version: 1,
  questions: {
    "1": { attempts: 3, solvedAt: "2026-10-01T09:00:00.000Z", lastSql: "select 1", practiced: true, hintLevel: 2, assisted: true, startedAt: "2026-10-01T08:50:00.000Z", solveSec: 600, errorKinds: { "Wrong result": 2 }, reviewBox: 2, reviewDue: "2026-10-05" },
    "2": { attempts: 1, lastSql: "select 2", practiced: true },
    "30": { attempts: 0, revealed: true },
  },
  activeDays: ["2026-10-01", "2026-10-02", "2026-11-10"],
  cards: { "1": { box: 3, due: "2026-11-20" } },
  mocks: [{ date: "2026-10-03T10:00:00.000Z", solved: 2, total: 3, usedSec: 900, durationMin: 20, topics: [{ topic: "joins", label: "Joins", solved: 1, total: 2 }] }],
  lessons: { "py:flatten": "2026-10-04T10:00:00.000Z", "daily:d001#g1": "2026-10-05T10:00:00.000Z" },
  bookmarks: ["q:1"],
  recent: [{ key: "q:1", title: "Q1", path: "/q/1", at: "2026-11-10T10:00:00.000Z" }],
  read: { "left-join": "2026-10-06T10:00:00.000Z" },
  dailyGoal: 3,
  dayCounts: { "2026-11-10": 2 },
  tutor: { maxLevel: 4, confirmSolution: true },
  migrations: ["q98-142-to-q147-191"],
  revision: { "sql:1": { due: "2026-11-12", interval: 3, streak: 1, stage: 1, last: "2026-11-09", history: [{ at: "2026-11-09", ok: true }] } },
  revisionMarks: ["joins"],
  sessions: [{ id: "s1", kind: "sql", ref: "sql:1", startedAt: "2026-10-01T08:50:00.000Z", endedAt: "2026-10-01T09:00:00.000Z", activeSec: 580, attempts: 3, executions: 5, hints: 2, status: "solved", difficulty: "Easy", topic: "joins" }],
  mistakes: { "sql:1": { categories: { "Wrong result": 2 }, count: 2, runErrors: 0, firstAt: "2026-10-01T08:55:00.000Z", lastAt: "2026-10-01T08:58:00.000Z", solved: true } },
  daily: { path: "data-engineering", startedOn: "2026-10-05", days: { d001: { theory: true, attempted: ["g1"], passed: ["g1"], check: { best: 1, last: 1, at: "2026-10-05T11:00:00.000Z" }, startedAt: "2026-10-05T10:00:00.000Z" } } },
  tzOffsetMin: 330,
};
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const without = <T extends object>(o: T, ...keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

async function fresh() {
  vi.resetModules();
  return import("../site/lib/progress");
}

beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe("a pre-Phase-5 record", () => {
  it("validates, loads unchanged, and has no events", async () => {
    expect(validateProgress(OLD)).toBeNull();
    localStorage.setItem(KEY, JSON.stringify(OLD));
    const { getProgress } = await fresh();
    const p = getProgress();
    expect(p.events).toBeUndefined();
    for (const [k, v] of Object.entries(OLD)) expect(p[k as keyof typeof p], k).toEqual(v);
  });

  it("a new write keeps every existing key; only the written parts change", async () => {
    localStorage.setItem(KEY, JSON.stringify(OLD));
    const { getProgress, recordAttempt, recordHint } = await fresh();
    recordHint(2, 1);
    recordAttempt(2, "select 22", false, "Wrong result");
    const p = getProgress();
    // everything outside the touched question, revision and events is byte-identical
    const touched = ["questions", "revision", "events", "mistakes", "activeDays", "dayCounts"];
    expect(without(p, ...touched)).toEqual(without(OLD, ...touched));
    expect(p.questions["1"]).toEqual(OLD.questions["1"]);
    expect(p.questions["30"]).toEqual(OLD.questions["30"]);
    expect(p.questions["2"]).toMatchObject({ attempts: 2, hintLevel: 1, lastSql: "select 22" });
    expect(p.revision?.["sql:1"]).toEqual(OLD.revision["sql:1"]);
    expect(p.events).toHaveLength(2);
    // and what reached disk reads back the same
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(clone(p));
    expect(validateProgress(JSON.parse(localStorage.getItem(KEY)!))).toBeNull();
  });

  it("export then merge-import and replace-import lose nothing", async () => {
    localStorage.setItem(KEY, JSON.stringify(OLD));
    const { exportProgress, importProgress, getProgress, resetProgress } = await fresh();
    const file = exportProgress();
    expect(JSON.parse(file)).toEqual(OLD);
    resetProgress();
    expect(importProgress(file, "replace")).toMatchObject({ ok: true });
    expect(getProgress()).toEqual(OLD);
    expect(importProgress(file, "merge")).toMatchObject({ ok: true });
    const merged = getProgress();
    expect(merged.questions).toEqual(OLD.questions);
    expect(merged.sessions).toEqual(OLD.sessions);
    expect(merged.mistakes).toEqual(OLD.mistakes);
    expect(merged.revision).toEqual(OLD.revision);
    expect(clone(merged.daily)).toMatchObject(OLD.daily); // mergeDaily normalises (adds empty drafts/examples); nothing is lost
    expect(merged.mocks).toEqual(OLD.mocks);
    expect("events" in merged && merged.events?.length).toBeFalsy();
  });

  it("sync: merging an old record with an account that has no events adds none, and pushing state keeps all old sections", () => {
    const state = progressToState(OLD as never);
    expect(state.events).toBeUndefined();
    const merged = mergeProgress(OLD as never, progressToRows(OLD as never), state, (OLD.mocks).map(mockToRow));
    expect("events" in merged).toBe(false);
    for (const k of ["sessions", "mistakes", "revision", "lessons", "read", "cards", "activeDays", "dayCounts", "bookmarks"] as const) expect(merged[k], k).toEqual(OLD[k]);
    expect(clone(merged.daily)).toMatchObject(OLD.daily);
  });

  it("an old device's state blob (no events, no mockTopics) merges into a new local record without loss", () => {
    const local = { ...clone(OLD), events: [{ id: "a", at: new Date().toISOString(), ref: "sql:1", t: "hint", lvl: 1 }] };
    const oldBlob = without(progressToState(OLD as never), "events", "mockTopics");
    const merged = mergeProgress(local as never, [], oldBlob, []);
    expect(merged.events).toHaveLength(1);
    expect(merged.sessions).toEqual(OLD.sessions);
  });
});

describe("a newer record is still protected", () => {
  it("version 2 is never overwritten by any event or counter write", async () => {
    const newer = JSON.stringify({ version: 2, questions: {}, future: true });
    localStorage.setItem(KEY, newer);
    const { recordAttempt, recordHint, markRevealed } = await fresh();
    const { appendEvent } = await import("../site/lib/learning/events");
    recordAttempt(1, "select 1", false, "x");
    recordHint(1, 3);
    markRevealed(1);
    expect(appendEvent({ ref: "sql:1", t: "hint", lvl: 1 })).toBeNull();
    expect(localStorage.getItem(KEY)).toBe(newer);
  });
});

describe("mock topic breakdown survives the account", () => {
  it("mock_sessions rows carry no topics; mockTopics in the state restores them on another device", () => {
    const state = progressToState(OLD as never);
    expect(state.mockTopics).toEqual({ "2026-10-03T10:00": OLD.mocks[0].topics });
    const other = { ...clone(OLD), mocks: [] };
    const merged = mergeProgress(other as never, [], state, OLD.mocks.map(mockToRow));
    expect(merged.mocks).toHaveLength(1);
    expect(merged.mocks![0].topics).toEqual(OLD.mocks[0].topics);
  });
  it("a local mock keeps its own topics; an account without mockTopics (old blob) still merges", () => {
    const merged = mergeProgress(OLD as never, [], {}, OLD.mocks.map(mockToRow));
    expect(merged.mocks).toHaveLength(1);
    expect(merged.mocks![0].topics).toEqual(OLD.mocks[0].topics);
    const bare = mergeProgress({ ...clone(OLD), mocks: [] } as never, [], {}, OLD.mocks.map(mockToRow));
    expect(bare.mocks![0].topics).toBeUndefined();
  });
});

describe("interrupted sessions", () => {
  const T0 = Date.parse("2026-11-20T10:00:00Z");
  const META = { kind: "sql" as const, ref: "sql:77", difficulty: "Easy", topic: "joins" };

  it("resuming after a reload reuses the one session, counts nothing for the gap, and continues from now", () => {
    const first = openSession(META, T0);
    // The tab is killed at T0+1h with the last heartbeat at T0+20s. A reload happens at T0+1h.
    localStorage.setItem("sqlp.solve.active", JSON.stringify({ [META.ref]: { ...first, beat: T0 + 20_000 } }));
    const again = openSession(META, T0 + 3_600_000);
    expect(again.id).toBe(first.id);
    expect(getActive(META.ref)!.accMs).toBe(20_000); // only up to the last heartbeat, never the hour in between
    expect(Object.keys(JSON.parse(localStorage.getItem("sqlp.solve.active")!))).toHaveLength(1);
  });

  it("a sleep without heartbeats counts at most the grace period", () => {
    const s = openSession({ ...META, ref: "sql:78" }, T0);
    localStorage.setItem("sqlp.solve.active", JSON.stringify({ "sql:78": { ...s, beat: T0 } }));
    const again = openSession({ ...META, ref: "sql:78" }, T0 + 5 * 3_600_000);
    expect(again.accMs).toBeLessThanOrEqual(GRACE_MS);
  });

  it("an abandoned session is closed once by the sweep, and replaying the commit cannot duplicate it", async () => {
    localStorage.clear();
    const { recordSession, getProgress, replaceProgress } = await fresh();
    replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
    const s = openSession({ ...META, ref: "sql:79" }, T0);
    noteAttempt("sql:79", false, T0 + 1000);
    const got: SolveSession[] = [];
    sweepStale((x) => { got.push(x); recordSession(x); }, T0 + STALE_MS + 60_000);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ id: s.id, status: "abandoned", attempts: 1 });
    recordSession(got[0]); // sync replay or double commit
    expect(getProgress().sessions!.filter((x) => x.id === s.id)).toHaveLength(1);
    // a second sweep finds nothing left to close
    sweepStale((x) => got.push(x), T0 + STALE_MS + 120_000);
    expect(got).toHaveLength(1);
  });

  it("attempt events recorded across a reload keep the same session id", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    localStorage.clear();
    const { recordAttempt, getProgress, replaceProgress } = await fresh();
    replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
    const s = openSession({ ...META, ref: "sql:80" }, T0);
    vi.setSystemTime(T0 + 8000);
    recordAttempt(80, "a", false, "x");
    // reload: the progress module is read again from disk, the session is resumed
    const again = await fresh();
    vi.setSystemTime(T0 + 3_600_000);
    openSession({ ...META, ref: "sql:80" }, Date.now());
    again.recordAttempt(80, "b", false, "x");
    const evs = again.getProgress().events!.filter((e) => e.ref === "sql:80");
    expect(evs).toHaveLength(2);
    expect(new Set(evs.map((e) => e.sid))).toEqual(new Set([s.id]));
    expect(getProgress).toBeDefined();
  });
});
