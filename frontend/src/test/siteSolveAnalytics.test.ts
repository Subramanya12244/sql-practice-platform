import { describe, expect, it } from "vitest";
import { heatmap, historyFor, overall, streaks, topicRows, weeklySeconds, wasTried } from "../site/lib/solveAnalytics";
import type { SolveSession } from "../site/lib/solveSessions";
import type { Progress } from "../site/lib/progress";
import type { QuestionSummary } from "../site/types";
import type { PyExerciseMeta } from "../site/lib/pyExercises";

let n = 0;
const sess = (o: Partial<SolveSession> & { day?: string }): SolveSession => ({
  id: `s${++n}`, kind: "sql", ref: "sql:1", startedAt: `${o.day ?? "2026-11-10"}T10:00:00Z`, endedAt: `${o.day ?? "2026-11-10"}T10:05:00Z`,
  activeSec: 300, attempts: 1, executions: 2, hints: 0, status: "solved", difficulty: "Easy", topic: "joins", ...o,
});
const q = (number: number, topic: string, difficulty = "Easy"): QuestionSummary => ({
  number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: topic.toUpperCase(), difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "",
}) as QuestionSummary;
const prog = (o: Partial<Progress> = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o });

describe("overall", () => {
  it("is empty-safe", () => {
    expect(overall([])).toMatchObject({ totalActiveSec: 0, attempted: 0, completed: 0, avgSolveSec: null, fastest: null, successRate: null, avgAttemptsPerSolve: null });
  });
  it("uses the underlying records", () => {
    const s = [
      sess({ ref: "sql:1", activeSec: 120, attempts: 1 }),
      sess({ ref: "sql:2", activeSec: 600, attempts: 3 }),
      sess({ ref: "sql:3", status: "abandoned", activeSec: 90, attempts: 2 }),
      sess({ ref: "sql:4", status: "abandoned", activeSec: 5, attempts: 0, executions: 0 }), // opened and left: not "attempted"
    ];
    const o = overall(s);
    expect(o.totalActiveSec).toBe(815);
    expect(o.attempted).toBe(3);
    expect(o.completed).toBe(2);
    expect(o.successRate).toBe(67);
    expect(o.avgSolveSec).toBe(360);
    expect(o.fastest).toEqual({ ref: "sql:1", sec: 120 });
    expect(o.avgAttemptsPerSolve).toBe(2);
    expect(wasTried(s[3])).toBe(false);
  });
  it("a re-solve of the same challenge counts it once as completed", () => {
    const o = overall([sess({ ref: "sql:1" }), sess({ ref: "sql:1", activeSec: 100 })]);
    expect(o.completed).toBe(1);
    expect(o.attempted).toBe(1);
  });
});

describe("topic rows (counts and time only; the verdicts moved to the topic model in Phase 5)", () => {
  it("topicRows uses only the curriculum's own topics, with solved counts and no level", () => {
    const index = [q(1, "joins"), q(2, "joins"), q(3, "cte")];
    const p = prog({ questions: { 1: { attempts: 1, solvedAt: "2026-11-01T00:00:00Z", practiced: true } } });
    const rows = topicRows({ index, exercises: [], progress: p, pyStats: {}, sessions: [] });
    expect(rows.map((r) => r.topic)).toEqual(["joins", "cte"]);
    expect(rows.map((r) => [r.solved, r.total])).toEqual([[1, 2], [0, 1]]);
    expect(Object.keys(rows[0]).sort()).toEqual(["activeSec", "avgSolveSec", "kind", "label", "sessions", "solved", "topic", "total"]);
  });
});

describe("heatmap and streaks", () => {
  const today = "2026-11-11"; // Wednesday
  const s = [sess({ day: "2026-11-11", activeSec: 700 }), sess({ day: "2026-11-10", activeSec: 3700 }), sess({ day: "2026-11-09", activeSec: 60 }), sess({ day: "2026-11-05", activeSec: 600 }), sess({ day: "2026-11-04", activeSec: 600 })];
  it("counts consecutive practice days and keeps the best", () => {
    expect(streaks(s, today)).toEqual({ current: 3, longest: 3, activeDays: 5 });
  });
  it("a missed day ends a run but today does not break yesterday's streak", () => {
    expect(streaks([sess({ day: "2026-11-10" }), sess({ day: "2026-11-09" })], today).current).toBe(2);
    expect(streaks([sess({ day: "2026-11-08" })], today).current).toBe(0);
    expect(streaks([], today)).toEqual({ current: 0, longest: 0, activeDays: 0 });
  });
  it("heatmap is built from sessions, Monday first, no future days, levels by minutes", () => {
    const h = heatmap(s, today, 4);
    expect(h.columns).toHaveLength(4);
    const last = h.columns[3];
    expect(last[0]!.day).toBe("2026-11-09");
    expect(last[3]).toBeNull(); // Thursday is in the future
    expect(last[2]!.level).toBe(2); // 700 s ≈ 11 min
    expect(last[1]!.level).toBe(4); // 3700 s > 1 h
    expect(last[0]!.level).toBe(1);
    expect(h.total).toBe(700 + 3700 + 60 + 600 + 600);
  });
  it("weekly seconds sums Monday–Sunday buckets", () => {
    const w = weeklySeconds(s, today, 2);
    expect(w[1].sec).toBe(700 + 3700 + 60);
    expect(w[0].sec).toBe(1200);
  });
  it("page visits are not sessions: zero-second sessions add nothing", () => {
    expect(streaks([sess({ activeSec: 0, day: "2026-11-11" })], today).activeDays).toBe(0);
  });
});

// The `recommend` tests were removed in Phase 5 with the function (lib/learning/recommend.ts is the one recommender; its rules are
// tested in siteLearningRecommend*.test.ts).

describe("history", () => {
  it("lists a challenge's sessions newest first and keeps earlier successes", () => {
    const a = sess({ id: "a", ref: "sql:7", endedAt: "2026-11-01T10:00:00Z" });
    const b = sess({ id: "b", ref: "sql:7", status: "abandoned", endedAt: "2026-11-05T10:00:00Z" });
    const c = sess({ id: "c", ref: "sql:8" });
    expect(historyFor([a, b, c], "sql:7").map((x) => x.id)).toEqual(["b", "a"]);
  });
});

const _py: PyExerciseMeta[] = [];
it("types compile with python meta", () => { expect(_py).toEqual([]); });
