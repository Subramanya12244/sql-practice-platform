// Phase 5 fix round (agent FC): H-08 (write-side guard for events, tolerant read), M-12 (a protected record still updates in-session
// stats; failed Python checks without code dedupe a double fire). Each test failed on the code the independent review read.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextEvents, resetEventDedupe, validateEvents, type AttemptEvent } from "../site/lib/learning/events";

const KEY = "sqlp.public.progress";
const T0 = Date.parse("2026-11-20T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();
const good = (i: number, over: Record<string, unknown> = {}) => ({ id: `e${i}`, at: iso(T0 + i * 1000), ref: `sql:${i}`, t: "attempt", ok: true, ...over });
const base = (extra: Record<string, unknown> = {}) => ({ version: 1, questions: { "1": { attempts: 2, solvedAt: "2026-11-01T00:00:00.000Z" } }, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"], ...extra });
async function fresh() { vi.resetModules(); return import("../site/lib/progress"); }
beforeEach(() => { localStorage.clear(); resetEventDedupe(); vi.useRealTimers(); });

describe("H-08 nextEvents sanitises what it stores", () => {
  it("a non-finite lvl, sec or n is dropped, so the stored list still validates", () => {
    const { events, event } = nextEvents([], { ref: "sql:1", t: "hint", lvl: NaN, sec: Infinity, n: -Infinity, at: iso(T0) });
    expect(event).not.toBeNull();
    expect(event).not.toHaveProperty("lvl");
    expect(event).not.toHaveProperty("sec");
    expect(event).not.toHaveProperty("n");
    expect(validateEvents(JSON.parse(JSON.stringify(events)))).not.toBeNull();
  });
  it("wrongly typed optional fields are dropped; an unusable ref or type drops the event", () => {
    const a = nextEvents([], { ref: "sql:1", t: "attempt", ok: "yes" as never, kind: 5 as never, sid: {} as never, at: iso(T0) }).event!;
    expect(a).not.toHaveProperty("ok");
    expect(a).not.toHaveProperty("kind");
    expect(a).not.toHaveProperty("sid");
    expect(nextEvents([], { ref: "", t: "attempt", at: iso(T0) }).event).toBeNull();
    expect(nextEvents([], { ref: "sql:1", t: "nope" as never, at: iso(T0) }).event).toBeNull();
  });
  it("a NaN lvl written through the progress writer does not damage the record on the next load", async () => {
    localStorage.setItem(KEY, JSON.stringify(base()));
    const p1 = await fresh();
    const { appendEventToProgress } = p1;
    expect(appendEventToProgress({ ref: "sql:1", t: "hint", lvl: NaN })).not.toBeNull();
    const p2 = await fresh(); // a new page load reads what was stored
    expect(p2.getProgress().questions["1"]).toMatchObject({ attempts: 2 });
    expect(p2.getProgress().events).toHaveLength(1);
    expect(p2.listProgressBackups()).toHaveLength(0);
  });
});

describe("H-08 a malformed event in storage is dropped, the record loads", () => {
  it("drops the bad events one by one and keeps the rest of the record and the good events", async () => {
    localStorage.setItem(KEY, JSON.stringify(base({ events: [good(1), good(2, { lvl: null }), { id: "bad" }, good(3), good(3)] })));
    const { getProgress, listProgressBackups } = await fresh();
    const p = getProgress();
    expect(p.questions["1"]).toMatchObject({ attempts: 2, solvedAt: "2026-11-01T00:00:00.000Z" });
    expect((p.events ?? []).map((e: AttemptEvent) => e.id)).toEqual(["e1", "e3"]); // e2 has lvl:null (a stored NaN), e3 is repeated
    expect(listProgressBackups().length).toBe(1); // the raw record is kept before anything is dropped
  });
  it("an events field that is not an array is dropped, not fatal", async () => {
    localStorage.setItem(KEY, JSON.stringify(base({ events: "x" })));
    const { getProgress } = await fresh();
    expect(getProgress().questions["1"]).toMatchObject({ attempts: 2 });
    expect(getProgress().events ?? []).toEqual([]);
  });
  it("a genuinely corrupt other section still rejects the record (backup, empty start)", async () => {
    localStorage.setItem(KEY, JSON.stringify(base({ questions: "broken", events: [good(1)] })));
    const { getProgress, listProgressBackups } = await fresh();
    expect(Object.keys(getProgress().questions)).toHaveLength(0);
    expect(listProgressBackups().length).toBe(1);
  });
  it("an old record without events, and a record with only good events, load unchanged and take no backup", async () => {
    localStorage.setItem(KEY, JSON.stringify(base()));
    let m = await fresh();
    expect(m.getProgress().events).toBeUndefined();
    expect(m.listProgressBackups()).toHaveLength(0);
    localStorage.setItem(KEY, JSON.stringify(base({ events: [good(1), good(2)] })));
    m = await fresh();
    expect(m.getProgress().events).toHaveLength(2);
    expect(m.listProgressBackups()).toHaveLength(0);
  });
  it("an imported file is still rejected whole when its events are damaged (strict path unchanged)", async () => {
    const { validateProgress } = await import("../site/lib/progressValidate");
    expect(validateProgress(base({ events: [{ id: 1 }] }))).toMatch(/events/);
  });
});

describe("M-12 a protected record still updates the session; a failed Python check without code dedupes a double fire", () => {
  it("a failed check reported twice with no code inside the window is one attempt", async () => {
    localStorage.setItem(KEY, JSON.stringify(base()));
    vi.resetModules();
    const { recordPyAttempt, readStats } = await import("../site/lib/pyPractice");
    const { getProgress } = await import("../site/lib/progress");
    recordPyAttempt("flatten", false);
    recordPyAttempt("flatten", false); // the double fire
    expect(readStats().flatten).toMatchObject({ attempts: 1, passes: 0 });
    expect((getProgress().events ?? []).filter((e) => e.ref === "py:flatten")).toHaveLength(1);
    recordPyAttempt("flatten", false, undefined, "other code"); // a real retry with code is still its own attempt
    expect(readStats().flatten.attempts).toBe(2);
  });
  it("on a newer (protected) record, a Python check still updates the in-session stats and schedule, and nothing reaches storage", async () => {
    const newer = JSON.stringify({ version: 2, whatever: true });
    localStorage.setItem(KEY, newer);
    vi.resetModules();
    const { recordPyAttempt, readStats } = await import("../site/lib/pyPractice");
    const { getProgress, isWriteBlocked } = await import("../site/lib/progress");
    expect(isWriteBlocked()).toBe(true);
    recordPyAttempt("flatten", true, undefined, "def f(): return 1");
    expect(readStats().flatten).toMatchObject({ attempts: 1, passes: 1, lastOk: true });
    expect(getProgress().revision?.["py:flatten"]).toBeDefined();
    expect(localStorage.getItem(KEY)).toBe(newer); // the protected record is untouched
  });
  it("on a protected record, a Daily pass is still counted for the session", async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 2 }));
    vi.resetModules();
    const { recordDailyCheck } = await import("../site/lib/dailyExercise");
    const { getProgress } = await import("../site/lib/progress");
    recordDailyCheck({ dayId: "d001", exId: "g1", kind: "sql", ok: true, code: "select 1" });
    expect(getProgress().daily?.days.d001?.passed).toContain("g1");
    expect(getProgress().lessons?.["daily:d001#g1"]).toBeTruthy();
  });
  it("a deduped double fire of a Daily check still does nothing twice on a normal record", async () => {
    localStorage.setItem(KEY, JSON.stringify(base()));
    vi.resetModules();
    const { recordDailyCheck } = await import("../site/lib/dailyExercise");
    const { getProgress } = await import("../site/lib/progress");
    recordDailyCheck({ dayId: "d001", exId: "g1", kind: "sql", ok: false, code: "select 1" });
    recordDailyCheck({ dayId: "d001", exId: "g1", kind: "sql", ok: false, code: "select 1" });
    expect(getProgress().mistakes?.["daily:d001#g1"]?.count).toBe(1);
  });
});
