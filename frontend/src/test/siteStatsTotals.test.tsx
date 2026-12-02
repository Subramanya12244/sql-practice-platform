/** DL-021 (one "due" total, labelled "solved" counts) and DL-023 (mastery loads only the exercise JSON, in parallel). */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DayExtras } from "../site/lib/daily";
import type { DailyState } from "../site/lib/dailyProgress";
import { dueStat, nextActions, revisionSummary } from "../site/lib/dashboardModel";
import { solvedLabel } from "../site/lib/learningAnalytics";

const extras = (id: string): DayExtras => ({
  id, time: { theory: 1, examples: 1, guided: 1, independent: 1, review: 1 },
  guided: [], independent: [{ id: "i1", title: "x", kind: "python", prompt: "", starter: "", solution: "", expected: "" }], checks: [],
});

const calls = { loadDay: 0, loadDayExtras: [] as string[], inFlight: 0, maxInFlight: 0 };
vi.mock("../site/lib/daily", async (orig) => {
  const real = await orig<typeof import("../site/lib/daily")>();
  return {
    ...real,
    loadDay: vi.fn(async () => { calls.loadDay++; throw new Error("the lesson text must not be loaded for mastery"); }),
    loadDayExtras: vi.fn(async (id: string) => {
      calls.loadDayExtras.push(id);
      calls.inFlight++; calls.maxInFlight = Math.max(calls.maxInFlight, calls.inFlight);
      await new Promise((r) => setTimeout(r, 5));
      calls.inFlight--;
      return extras(id);
    }),
  };
});

describe("DL-021: one due total", () => {
  const input = { dueQuestions: 7, dueCards: 4, dueLessons: ["d001"], notebook: [] };
  it("the dashboard card shows the same total as the Revise what is due action", () => {
    const action = nextActions({ resume: { target: undefined, last: undefined, lastDone: false, started: false } as never, ...input }).find((a) => a.id === "revision")!;
    expect(action.title).toBe("Revise what is due (12)");
    const stat = dueStat(revisionSummary(input));
    expect(stat.value).toBe(12);
    expect(stat.hint).toBe("7 questions · 4 flashcards · 1 lesson revision");
  });
  it("leaves out a zero part of the breakdown", () => {
    expect(dueStat(revisionSummary({ ...input, dueLessons: [] })).hint).toBe("7 questions · 4 flashcards");
  });
});

describe("DL-021: solved counts say what they include", () => {
  it("the analytics tile says it leaves out solves imported from the repo", () => {
    expect(solvedLabel(8, 150)).toEqual({ value: "8/150", hint: "practised here; solves imported from your repo are not counted" });
  });
});

describe("DL-023: mastered ids", () => {
  beforeEach(() => { calls.loadDay = 0; calls.loadDayExtras = []; calls.inFlight = 0; calls.maxInFlight = 0; });
  it("loads only each completed lesson's exercise list, in parallel, and never the lesson text", async () => {
    const { useMasteredIds } = await import("../site/lib/useDaily");
    const rec = { completedAt: "2026-11-10T10:00:00Z", check: { best: 1, last: 1, at: "x" }, revised: "x", passed: ["i1"] };
    const state: DailyState = { days: { d001: rec, d002: rec, d003: rec, d004: { startedAt: "x" } } };
    const { result } = renderHook(() => useMasteredIds(state));
    await waitFor(() => expect(result.current.size).toBe(3));
    expect(calls.loadDay).toBe(0);
    expect(calls.loadDayExtras.sort()).toEqual(["d001", "d002", "d003"]); // not-completed d004 is never loaded
    expect(calls.maxInFlight).toBeGreaterThan(1);
  });
});
