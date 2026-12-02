/** DL-008: "today" is the learner's local calendar day, fixed by Progress.tzOffsetMin. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dayKey, getProgress, importProgress, exportProgress, recordAttempt, recordSession, resetProgress, reviewCard, setTimezoneOffset, today,
} from "../site/lib/progress";
import { nextRevision } from "../site/lib/revision";
import { computeLocal } from "../site/lib/gamification";

const IST = 330;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  resetProgress();
});
afterEach(() => vi.useRealTimers());

describe("dayKey", () => {
  it("shifts an instant by the learner's offset", () => {
    expect(dayKey(new Date("2026-11-20T20:30:00Z"), 0)).toBe("2026-11-20");
    expect(dayKey(new Date("2026-11-20T20:30:00Z"), IST)).toBe("2026-11-21"); // 02:00 IST on the 21st
    expect(dayKey(new Date("2026-11-21T05:00:00Z"), -480)).toBe("2026-11-20"); // 21:00 in UTC-8 the day before
    expect(dayKey("2026-11-21T20:00:00.000Z", IST)).toBe("2026-11-22");
  });
  it("leaves a stored date key unchanged", () => {
    expect(dayKey("2026-11-20", IST)).toBe("2026-11-20");
    expect(dayKey("2026-11-20", -480)).toBe("2026-11-20");
  });
});

describe("today() and every day key follow the learner's offset", () => {
  it("captures the browser offset on the first write", () => {
    expect(getProgress().tzOffsetMin).toBeUndefined();
    recordAttempt(1, "select 1", false);
    expect(getProgress().tzOffsetMin).toBe(-new Date().getTimezoneOffset());
  });
  it("rolls over at local midnight, not at 00:00 UTC", () => {
    setTimezoneOffset(IST);
    vi.setSystemTime(new Date("2026-11-20T20:30:00Z")); // 02:00 IST on the 21st
    expect(today()).toBe("2026-11-21");
    vi.setSystemTime(new Date("2026-11-20T18:00:00Z")); // 23:30 IST on the 20th
    expect(today()).toBe("2026-11-20");
  });
  it("two solves on one IST date make one active day (00:30 and 07:00 IST)", () => {
    setTimezoneOffset(IST);
    vi.setSystemTime(new Date("2026-11-20T19:00:00Z")); // 00:30 IST, 21 Nov
    recordAttempt(1, "select 1", true);
    vi.setSystemTime(new Date("2026-11-21T01:30:00Z")); // 07:00 IST, 21 Nov
    recordAttempt(2, "select 2", true);
    expect(getProgress().activeDays).toEqual(["2026-11-21"]);
    expect(getProgress().dayCounts).toEqual({ "2026-11-21": 2 });
  });
  it("keeps stored historical dates exactly as they were", () => {
    localStorage.clear();
    resetProgress();
    importProgress(JSON.stringify({ version: 1, questions: {}, activeDays: ["2026-11-01", "2026-11-02"], cards: {}, dayCounts: { "2026-11-02": 4 } }), "replace");
    setTimezoneOffset(IST);
    expect(getProgress().activeDays).toEqual(["2026-11-01", "2026-11-02"]);
    expect(getProgress().dayCounts).toEqual({ "2026-11-02": 4 });
  });
  it("is stored in the record and survives export and import", () => {
    setTimezoneOffset(IST);
    const file = exportProgress();
    expect(JSON.parse(file).tzOffsetMin).toBe(IST);
    resetProgress();
    importProgress(file, "replace");
    expect(getProgress().tzOffsetMin).toBe(IST);
  });
  it("an old saved record without the field still loads", () => {
    const r = importProgress(JSON.stringify({ version: 1, questions: { 3: { attempts: 1, solvedAt: "2026-11-03T10:00:00Z" } }, activeDays: ["2026-11-03"], cards: {} }), "replace");
    expect(r.ok).toBe(true);
    expect(getProgress().questions[3].attempts).toBe(1);
  });
  it("a solve session is filed under the local day it ended on", () => {
    setTimezoneOffset(IST);
    vi.setSystemTime(new Date("2026-11-20T20:30:00Z"));
    recordSession({ id: "s1", key: "sql:1", kind: "sql", startedAt: "2026-11-20T20:00:00.000Z", endedAt: "2026-11-20T20:30:00.000Z", activeSec: 60, attempts: 1, hints: 0, outcome: "solved" } as never);
    expect(getProgress().activeDays).toEqual(["2026-11-21"]);
  });
  it("a flashcard review is filed and scheduled by the local day", () => {
    setTimezoneOffset(IST);
    vi.setSystemTime(new Date("2026-11-20T20:30:00Z"));
    reviewCard(5, true); // box 2: due in 2 days
    expect(getProgress().reviews).toEqual({ "2026-11-21": ["5"] });
    expect(getProgress().cards[5].due).toBe("2026-11-23");
  });
});

describe("revision schedule", () => {
  it("is dated by the local day", () => {
    setTimezoneOffset(IST);
    const r = nextRevision(undefined, { correct: true }, new Date("2026-11-20T20:30:00Z")); // 21 Nov in IST
    expect(r.due).toBe("2026-11-22");
  });
});

describe("XP days and missions", () => {
  it("count a late-evening-UTC solve on the local day it happened", () => {
    setTimezoneOffset(IST);
    const r = computeLocal({ version: 1, questions: { 1: { attempts: 1, solvedAt: "2026-11-20T20:30:00.000Z", practiced: true } }, activeDays: [], cards: {}, tzOffsetMin: IST });
    expect(r.activeDays).toEqual(["2026-11-21"]);
    expect(r.missionsFor("2026-11-21").find((m) => m.id === "w-days4")?.value).toBe(1);
  });
});
