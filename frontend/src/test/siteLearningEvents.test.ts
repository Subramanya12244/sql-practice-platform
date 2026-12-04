// Phase 5 (agent F): the attempt event log. Append, dedupe window, caps, merge laws, validation, writers in progress.ts,
// export/import, account merge. Sync behaviour with the fake account is in siteLearningEventsSync.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEDUPE_WINDOW_MS, EVENT_CAP, EVENT_MAX_AGE_DAYS, appendEvent, eventsFor, mergeEvents, nextEvents, pruneEvents, resetEventDedupe, sanitizeEvents, validateEvents,
  type AttemptEvent,
} from "../site/lib/learning/events";
import { exportProgress, getProgress, importProgress, inspectImport, markRevealed, recordAttempt, recordHint, replaceProgress, type Progress } from "../site/lib/progress";
import { mergeProgress, progressToRows, progressToState } from "../site/lib/account";
import { validateProgress } from "../site/lib/progressValidate";
import { recordPyAttempt, readStats } from "../site/lib/pyPractice";
import { recordDailyCheck } from "../site/lib/dailyExercise";
import { openSession } from "../site/lib/solveSessions";

const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const T0 = Date.parse("2026-11-20T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();
const ev = (i: number, over: Partial<AttemptEvent> = {}): AttemptEvent => ({ id: `e${String(i).padStart(5, "0")}`, at: iso(T0 + i * 1000), ref: `sql:${i % 50}`, t: "attempt", ok: i % 2 === 0, ...over });

beforeEach(() => {
  localStorage.clear();
  resetEventDedupe();
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  replaceProgress(empty());
});
afterEach(() => { vi.useRealTimers(); });

describe("appendEvent", () => {
  it("stores one event with a deterministic id and returns it", () => {
    const e = appendEvent({ ref: "sql:1", t: "attempt", ok: false, kind: "Wrong result" });
    expect(e).toMatchObject({ ref: "sql:1", t: "attempt", ok: false, kind: "Wrong result", at: iso(T0) });
    expect(getProgress().events).toEqual([e]);
    expect(e!.id).toMatch(/^[0-9a-z]+\.[0-9a-z]+$/);
  });

  it("dedupe rule: the same fingerprint inside the window is one event (null), a retry after the window is a new event", () => {
    expect(DEDUPE_WINDOW_MS).toBe(2000);
    expect(appendEvent({ ref: "sql:1", t: "hint", lvl: 1 })).not.toBeNull();
    vi.setSystemTime(T0 + 1999);
    expect(appendEvent({ ref: "sql:1", t: "hint", lvl: 1 })).toBeNull(); // inside the window
    expect(appendEvent({ ref: "sql:1", t: "hint", lvl: 2 })).not.toBeNull(); // different payload field: another action
    vi.setSystemTime(T0 + 2000);
    expect(appendEvent({ ref: "sql:1", t: "hint", lvl: 1 })).not.toBeNull(); // exactly the window later: a real second action
    expect(getProgress().events).toHaveLength(3);
  });

  it("an explicit id is idempotent: replaying the same event adds nothing", () => {
    const a = appendEvent({ id: "x1", ref: "py:a", t: "attempt", ok: true, at: iso(T0 - 60_000) });
    const b = appendEvent({ id: "x1", ref: "py:a", t: "attempt", ok: true, at: iso(T0 - 60_000) });
    expect(a).not.toBeNull();
    expect(b).toBeNull();
    expect(getProgress().events).toHaveLength(1);
  });

  it("payload is compared (normalised) but never stored", () => {
    const first = nextEvents([], { ref: "sql:1", t: "attempt", ok: true, payload: "SELECT   1", at: iso(T0) });
    expect(first.event).not.toBeNull();
    expect(JSON.stringify(first.event)).not.toContain("select");
    const same = nextEvents(first.events, { ref: "sql:1", t: "attempt", ok: true, payload: "select 1", at: iso(T0 + 500) });
    expect(same.event).toBeNull();
    const other = nextEvents(first.events, { ref: "sql:1", t: "attempt", ok: true, payload: "select 2", at: iso(T0 + 600) });
    expect(other.event).not.toBeNull();
  });

  it("prunes on write: newest 1000 kept", () => {
    let list: AttemptEvent[] = [];
    for (let i = 0; i < EVENT_CAP + 50; i++) list = nextEvents(list, { ref: `sql:${i}`, t: "attempt", ok: true, at: iso(T0 + i * 3000) }, new Date(T0 + i * 3000)).events;
    expect(list).toHaveLength(EVENT_CAP);
    expect(list[0].ref).toBe("sql:50");
    expect(list[list.length - 1].ref).toBe(`sql:${EVENT_CAP + 49}`);
  });

  it("is refused (null) and writes nothing when the saved record is protected (newer version)", () => {
    localStorage.setItem("sqlp.public.progress", JSON.stringify({ version: 2, questions: {} }));
    // a new module instance reads the protected record
    vi.resetModules();
    return import("../site/lib/learning/events").then(async (m) => {
      const r = m.appendEvent({ ref: "sql:1", t: "hint", lvl: 1 });
      expect(r).toBeNull();
      expect(JSON.parse(localStorage.getItem("sqlp.public.progress")!).version).toBe(2);
    });
  });
});

describe("pruneEvents and mergeEvents", () => {
  const now = new Date(T0);
  it("drops events older than 120 days and keeps order", () => {
    const old = ev(1, { at: iso(T0 - (EVENT_MAX_AGE_DAYS + 1) * 86_400_000) });
    const fresh = ev(2, { at: iso(T0 - (EVENT_MAX_AGE_DAYS - 1) * 86_400_000) });
    expect(pruneEvents([fresh, old], now).map((e) => e.id)).toEqual([fresh.id]);
  });
  it("drops events with an unreadable time", () => {
    expect(pruneEvents([ev(1, { at: "not a date" }), ev(2)], now)).toHaveLength(1);
  });
  const a = [ev(1), ev(2), ev(3)];
  const b = [ev(3), ev(4)];
  const c = [ev(5), ev(1)];
  it("union by id, commutative, associative, idempotent, tolerates missing sides", () => {
    const ids = (x: AttemptEvent[]) => x.map((e) => e.id);
    expect(ids(mergeEvents(a, b, now))).toEqual(["e00001", "e00002", "e00003", "e00004"]);
    expect(mergeEvents(a, b, now)).toEqual(mergeEvents(b, a, now));
    expect(mergeEvents(mergeEvents(a, b, now), c, now)).toEqual(mergeEvents(a, mergeEvents(b, c, now), now));
    expect(mergeEvents(a, a, now)).toEqual(a);
    expect(mergeEvents(undefined, undefined, now)).toEqual([]);
    expect(mergeEvents(a, undefined, now)).toEqual(a);
  });
  it("caps the union at 1000, newest kept", () => {
    const big = Array.from({ length: 700 }, (_, i) => ev(i));
    const big2 = Array.from({ length: 700 }, (_, i) => ev(i + 500));
    const m = mergeEvents(big, big2, now);
    expect(m).toHaveLength(EVENT_CAP);
    expect(m[m.length - 1].id).toBe(ev(1199).id);
  });
  it("never overwrites: the same id keeps one record", () => {
    const x = ev(1, { ok: true }), y = ev(1, { ok: false });
    expect(mergeEvents([x], [y], now)).toHaveLength(1);
  });
});

describe("validateEvents and validateProgress", () => {
  it("accepts a well-formed array and rejects malformed ones", () => {
    expect(validateEvents([ev(1), ev(2)])).toHaveLength(2);
    expect(validateEvents("x")).toBeNull();
    expect(validateEvents([{ id: "a" }])).toBeNull();
    expect(validateEvents([ev(1, { t: "nope" as never })])).toBeNull();
    expect(validateEvents([ev(1, { at: "garbage" })])).toBeNull();
    expect(validateEvents([ev(1, { n: "3" as never })])).toBeNull();
    expect(validateEvents([ev(1), ev(1)])).toBeNull(); // repeated id
    expect(validateEvents(new Array(EVENT_CAP * 2 + 1).fill(0))).toBeNull();
  });
  it("absent events are fine; malformed events reject the record with a message; old records are not rejected", () => {
    expect(validateProgress(empty())).toBeNull();
    expect(validateProgress({ ...empty(), events: [ev(1)] })).toBeNull();
    expect(validateProgress({ ...empty(), events: [{ id: 1 }] })).toMatch(/events/);
    expect(validateProgress({ ...empty(), events: "x" })).toMatch(/events/);
  });
  it("sanitizeEvents drops bad entries individually (account data is untrusted)", () => {
    expect(sanitizeEvents([ev(1), { id: "bad" }, ev(1), ev(2)]).map((e) => e.id)).toEqual(["e00001", "e00002"]);
    expect(sanitizeEvents(undefined)).toEqual([]);
  });
});

describe("recordAttempt writes a counter and an event in one write, and dedupes a double submit", () => {
  it("records ok, kind, hint level and session", () => {
    recordHint(7, 2);
    vi.setSystemTime(T0 + 3000);
    expect(recordAttempt(7, "select 1", false, "Wrong result")).toBe(true);
    const p = getProgress();
    expect(p.questions[7].attempts).toBe(1);
    const a = eventsFor(p, "sql:7").find((e) => e.t === "attempt")!;
    expect(a).toMatchObject({ ok: false, kind: "Wrong result", lvl: 2 });
  });

  it("a double click (same query, same verdict, inside the window) is one attempt and one revision write", () => {
    expect(recordAttempt(8, "select  *  from t", false, "Wrong result")).toBe(true);
    const revAfterFirst = JSON.stringify(getProgress().revision);
    vi.setSystemTime(T0 + 400);
    expect(recordAttempt(8, "SELECT * FROM t", false, "Wrong result")).toBe(false);
    const p = getProgress();
    expect(p.questions[8].attempts).toBe(1);
    expect(eventsFor(p, "sql:8")).toHaveLength(1);
    expect(JSON.stringify(p.revision)).toBe(revAfterFirst);
  });

  it("real retries count: a different query inside the window, or the same query after it", () => {
    recordAttempt(9, "select 1", false, "Wrong result");
    vi.setSystemTime(T0 + 500);
    recordAttempt(9, "select 2", false, "Wrong result"); // different query
    vi.setSystemTime(T0 + 5000);
    recordAttempt(9, "select 2", false, "Wrong result"); // same query, later
    expect(getProgress().questions[9].attempts).toBe(3);
    expect(eventsFor(getProgress(), "sql:9")).toHaveLength(3);
  });

  it("a pass after a fail is a different verdict, so it is never deduped", () => {
    recordAttempt(10, "select 1", false, "Wrong result");
    vi.setSystemTime(T0 + 100);
    expect(recordAttempt(10, "select 1", true)).toBe(true);
    expect(getProgress().questions[10].solvedAt).toBeDefined();
  });

  it("counters keep their meaning: attempts, solvedAt, assisted unchanged by events", () => {
    recordHint(11, 3);
    vi.setSystemTime(T0 + 3000);
    recordAttempt(11, "select 1", true);
    const q = getProgress().questions[11];
    expect(q).toMatchObject({ attempts: 1, hintLevel: 3, assisted: true, practiced: true });
  });

  it("takes sid and per-event seconds from the open session (seconds sum to the session's active time)", () => {
    const s = openSession({ kind: "sql", ref: "sql:12", difficulty: "Easy", topic: "joins" }, T0);
    vi.setSystemTime(T0 + 5000);
    recordAttempt(12, "a", false, "x");
    vi.setSystemTime(T0 + 12_000);
    recordAttempt(12, "b", false, "x");
    const evs = eventsFor(getProgress(), "sql:12");
    expect(evs.every((e) => e.sid === s.id)).toBe(true);
    expect(evs.map((e) => e.sec)).toEqual([5, 7]);
  });
});

describe("recordHint and markRevealed", () => {
  it("logs a hint per new level; repeating a level logs nothing", () => {
    recordHint(20, 1);
    vi.setSystemTime(T0 + 5000);
    recordHint(20, 1);
    recordHint(20, 2, 2);
    expect(eventsFor(getProgress(), "sql:20").map((e) => [e.t, e.lvl])).toEqual([["hint", 1], ["hint", 2]]);
  });
  it("level 5 logs the hint and one reveal; markRevealed after it adds nothing", () => {
    recordHint(21, 5, 4);
    markRevealed(21);
    expect(eventsFor(getProgress(), "sql:21").map((e) => e.t)).toEqual(["hint", "reveal"]);
    expect(getProgress().questions[21]).toMatchObject({ hintLevel: 5, revealed: true });
  });
  it("markRevealed alone logs one reveal, and only the first time", () => {
    markRevealed(22);
    vi.setSystemTime(T0 + 9000);
    markRevealed(22);
    expect(eventsFor(getProgress(), "sql:22").map((e) => e.t)).toEqual(["reveal"]);
  });
});

describe("Python and Daily hooks", () => {
  it("recordPyAttempt logs an event, keeps sqlp.py.stats as before, and dedupes a double fire", () => {
    recordPyAttempt("flatten", false, undefined, "def f(): pass");
    vi.setSystemTime(T0 + 500);
    recordPyAttempt("flatten", false, undefined, "def f():  pass"); // double click: same code, same verdict
    recordPyAttempt("flatten", false, undefined, "def f(): return 1"); // quick real retry with other code
    vi.setSystemTime(T0 + 6000);
    recordPyAttempt("flatten", true, undefined, "def f(): return 2");
    recordPyAttempt("flatten", true); // the page reports a pass through two callbacks (onCheckResult, onSolved): one attempt
    expect(readStats().flatten).toMatchObject({ attempts: 3, passes: 1, lastOk: true });
    expect(eventsFor(getProgress(), "py:flatten").map((e) => e.ok)).toEqual([false, false, true]);
  });
  it("recordDailyCheck logs a check event and ignores a double fire", () => {
    recordDailyCheck({ dayId: "d001", exId: "g1", kind: "sql", ok: false, code: "select 1", sqlErrorText: "" });
    vi.setSystemTime(T0 + 300);
    recordDailyCheck({ dayId: "d001", exId: "g1", kind: "sql", ok: false, code: "select 1", sqlErrorText: "" });
    expect(eventsFor(getProgress(), "daily:d001#g1")).toHaveLength(1);
    expect(getProgress().mistakes?.["daily:d001#g1"]?.count).toBe(1);
  });
});

describe("account merge, export and import carry events", () => {
  const withEvents = (events: AttemptEvent[]): Progress => ({ ...empty(), events });
  it("progressToState includes events; mergeProgress unions them and leaves old records without events untouched", () => {
    const local = withEvents([ev(1), ev(2)]);
    expect(progressToState(local).events).toHaveLength(2);
    const merged = mergeProgress(local, [], { events: [ev(2), ev(3)] }, []);
    expect(merged.events!.map((e) => e.id)).toEqual(["e00001", "e00002", "e00003"]);
    const none = mergeProgress(empty(), [], {}, []);
    expect("events" in none).toBe(false);
  });
  it("a malformed remote event never reaches the local record (it would make it unreadable)", () => {
    const merged = mergeProgress(withEvents([ev(1)]), [], { events: [ev(2), { id: 5 } as never] }, []);
    expect(validateProgress(merged)).toBeNull();
    expect(merged.events!.map((e) => e.id)).toEqual(["e00001", "e00002"]);
  });
  it("mergeProgress with events is commutative on events", () => {
    const A = withEvents([ev(1), ev(2)]), B = withEvents([ev(2), ev(3)]);
    const ab = mergeProgress(A, progressToRows(B), progressToState(B), []);
    const ba = mergeProgress(B, progressToRows(A), progressToState(A), []);
    expect(ab.events).toEqual(ba.events);
  });
  it("export includes events; merge-import unions; replace-import swaps; a malformed file is rejected whole", () => {
    replaceProgress(withEvents([ev(1), ev(2)]));
    const file = exportProgress();
    expect(JSON.parse(file).events).toHaveLength(2);
    replaceProgress(withEvents([ev(2), ev(9)]));
    expect(inspectImport(file)).toMatchObject({ ok: true });
    expect(importProgress(file, "merge")).toMatchObject({ ok: true });
    expect(getProgress().events!.map((e) => e.id)).toEqual(["e00001", "e00002", "e00009"]);
    expect(importProgress(file, "replace")).toMatchObject({ ok: true });
    expect(getProgress().events!.map((e) => e.id)).toEqual(["e00001", "e00002"]);
    const bad = JSON.stringify({ ...empty(), events: [{ nope: true }] });
    const r = importProgress(bad);
    expect(r).toMatchObject({ ok: false });
    expect(getProgress().events!.map((e) => e.id)).toEqual(["e00001", "e00002"]);
  });
});
