// B-09 / B-05 / B-08: one "Continue" answer for Home and the dashboard, and one first step per goal.
import { beforeEach, describe, expect, it } from "vitest";
import { continueTarget } from "../site/lib/continueTarget";
import { COMMON_DAYS, dayHref } from "../site/lib/daily";
import { GOAL_KEY, firstStep, readGoal, saveGoal } from "../site/lib/learnerGoal";

const cat = {
  sql: [{ number: 1, slug: "q01-a", title: "A" }, { number: 2, slug: "q02-b", title: "B" }],
  python: [{ slug: "chunk-generator", title: "Chunk generator", code: "PY1" }],
  projects: [{ slug: "retail", title: "Retail project" }],
};
const ev = (ref: string, at: string, ok = false, t = "attempt") => ({ ref, t, ok, at }) as never;
const base = { questions: {}, lessons: {}, events: [], recent: [], daily: { days: {} } } as never;
const with_ = (p: object) => ({ ...(base as object), ...p }) as never;

describe("continueTarget", () => {
  it("is null for a new learner", () => {
    expect(continueTarget(base, cat)).toBeNull();
  });

  it("picks the newest unfinished item across SQL, Python and projects", () => {
    const p = with_({ events: [ev("sql:1", "2026-12-01T10:00:00Z"), ev("py:chunk-generator", "2026-12-02T10:00:00Z"), ev("cap:retail#t1", "2026-12-03T10:00:00Z")] });
    expect(continueTarget(p, cat)).toMatchObject({ kind: "project", href: "/projects-lab/retail", title: "Retail project" });
  });

  it("skips items with a passing attempt and solved questions", () => {
    const p = with_({
      events: [ev("sql:1", "2026-12-01T10:00:00Z"), ev("sql:2", "2026-12-02T10:00:00Z"), ev("sql:2", "2026-12-02T11:00:00Z", true)],
    });
    expect(continueTarget(p, cat)).toMatchObject({ kind: "sql", href: "/questions/q01-a", title: "Q1 A" });
    const solved = with_({ events: [ev("sql:1", "2026-12-01T10:00:00Z")], questions: { 1: { attempts: 1, solvedAt: "2026-12-01T11:00:00Z" } } });
    expect(continueTarget(solved, cat)).toBeNull();
  });

  it("uses the last opened Daily lesson unless it is completed", () => {
    const d = COMMON_DAYS[1];
    const open = with_({ daily: { days: { [d.id]: { lastVisit: "2026-12-05T10:00:00Z" } } }, events: [ev("sql:1", "2026-12-01T10:00:00Z")] });
    expect(continueTarget(open, cat)).toMatchObject({ kind: "daily", href: dayHref(d) });
    const done = with_({ daily: { days: { [d.id]: { lastVisit: "2026-12-05T10:00:00Z", completedAt: "2026-12-05T11:00:00Z" } } } });
    expect(continueTarget(done, cat)).toBeNull();
  });

  it("never guesses a title: unknown catalogue items are skipped; falls back to the last page read", () => {
    const p = with_({ events: [ev("sql:99", "2026-12-01T10:00:00Z")], recent: [{ path: "/notes/joins", title: "Joins", at: "2026-11-30T10:00:00Z" }] });
    expect(continueTarget(p, cat)).toMatchObject({ kind: "reading", href: "/notes/joins" });
  });
});

describe("learner goal", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to Daily Day 1 and maps the SQL goal to the SQL course", () => {
    expect(firstStep(null).href).toBe(dayHref(COMMON_DAYS[0]));
    expect(firstStep("sql").href).toBe("/learn/select-basics");
  });

  it("stores one additive key and ignores unknown values", () => {
    expect(readGoal()).toBeNull();
    saveGoal("engineer");
    expect(localStorage.getItem(GOAL_KEY)).toBe("engineer");
    expect(readGoal()).toBe("engineer");
    localStorage.setItem(GOAL_KEY, "astronaut");
    expect(readGoal()).toBeNull();
  });
});
