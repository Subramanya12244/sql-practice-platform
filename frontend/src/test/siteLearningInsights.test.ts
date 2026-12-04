import { describe, expect, it } from "vitest";
import { generateInsights, MIN, PREREQUISITES, type InsightInputs } from "../site/lib/learningInsights";
import type { SolveSession } from "../site/lib/solveSessions";
import type { Progress } from "../site/lib/progress";
import type { QuestionSummary } from "../site/types";
import type { MasteryState, TopicMastery, TopicSignals } from "../site/lib/learning/contract";

let n = 0;
const sess = (o: Partial<SolveSession>): SolveSession => ({ id: `s${++n}`, kind: "sql", ref: "sql:1", startedAt: "2026-11-10T10:00:00Z", endedAt: "2026-11-10T10:05:00Z", activeSec: 300, attempts: 1, executions: 2, hints: 0, status: "solved", difficulty: "Easy", topic: "left-join", ...o });
const q = (number: number, topic: string, topicLabel: string, difficulty = "Easy"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel, difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }) as QuestionSummary;
const prog = (o: Partial<Progress> = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o });
const index = [q(1, "left-join", "LEFT JOIN"), q(2, "left-join", "LEFT JOIN"), q(3, "left-join", "LEFT JOIN"), q(4, "aggregations", "Aggregations"), q(5, "window-functions", "Window Functions"), q(6, "cte", "CTEs")];
const inputs = (o: Partial<InsightInputs> = {}): InsightInputs => ({ index, exercises: [], progress: prog(), pyStats: {}, sessions: [], today: "2026-11-11", models: [], ...o });
// Phase 5: weak, foundation and strength insights come from the learner model (`models`); these doubles carry only what the rules read.
const sigOf = (topic: string, o: Partial<TopicSignals> = {}): TopicSignals => ({
  topic, items: 10, attempted: 0, solved: 0, solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, itemsByDifficulty: { Easy: 4, Medium: 4, Hard: 2 }, independentByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, attempts: 0, incorrect: 0,
  independentSolves: 0, assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null, revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null, assessed: { attempts: 0, correct: 0 }, lastAt: null, ...o,
});
const model = (topic: string, state: MasteryState, o: Partial<TopicSignals> = {}): TopicMastery => ({ topic, state, met: [], toNext: [], signals: sigOf(topic, o), reasons: [`${state} reason`] });
const many = (k: number, o: Partial<SolveSession>) => Array.from({ length: k }, () => sess(o));

describe("insights: no data, no advice", () => {
  it("a new learner gets nothing", () => {
    expect(generateInsights(inputs())).toEqual([]);
  });
  it("too few sessions never trigger the slow or hint rules, and too few attempts never make a topic weak", () => {
    const few = many(MIN.slowSolves - 1, { status: "solved", activeSec: 4000, hints: 3 });
    expect(generateInsights(inputs({ sessions: few, models: [model("sql:aggregations", "learning", { attempts: 4, incorrect: 4, recentSuccess: 0 })] }))).toEqual([]);
  });
});

describe("insights: each rule", () => {
  it("low success rate in a topic, with its evidence", () => {
    const ins = generateInsights(inputs({ models: [model("sql:aggregations", "learning", { attempts: 6, incorrect: 5, recentSuccess: 0.2 })] }));
    const w = ins.find((x) => x.kind === "weak-topic")!;
    expect(w.text).toBe("You have a low success rate in SQL Aggregations.");
    expect(w.evidence).toMatch(/Recent success is 20% over 6 graded attempts/);
    expect(w.action!.path).toBe("/topics/aggregations");
  });
  it("slower than your own average, only with enough timed solves and a real gap", () => {
    const fast = many(6, { topic: "aggregations", activeSec: 120 });
    const slow = many(3, { topic: "left-join", activeSec: 600 });
    const ins = generateInsights(inputs({ sessions: [...fast, ...slow] }));
    const s = ins.find((x) => x.kind === "slow-topic")!;
    expect(s.text).toBe("You take longer than your average on LEFT JOIN problems.");
    expect(s.evidence).toMatch(/10 min per solve here against \d+ min overall, from 3 timed solves/);
    expect(generateInsights(inputs({ sessions: [...fast, ...many(3, { topic: "left-join", activeSec: 140 })] })).some((x) => x.kind === "slow-topic")).toBe(false);
  });
  it("hint habit in a Python category", () => {
    const py = { kind: "python" as const, topic: "dsa", ref: "py:a" };
    const exercises = [{ slug: "a", code: "PY-1", title: "A", category: "dsa", difficulty: "Easy", concepts: [] }] as never;
    const ins = generateInsights(inputs({ exercises, sessions: [...many(3, { ...py, hints: 2 }), sess({ ...py, hints: 0 })] }));
    expect(ins.find((x) => x.kind === "hint-habit")!.text).toMatch(/You often use hints for/);
    expect(generateInsights(inputs({ exercises, sessions: many(4, { ...py, hints: 0 }) })).some((x) => x.kind === "hint-habit")).toBe(false);
  });
  it("revise the foundation before the advanced topic", () => {
    const models = [model("sql:aggregations", "learning", { attempts: 6, incorrect: 5, recentSuccess: 0.2 }), model("sql:window-functions", "practising", { attempts: 3, solved: 2 })];
    const pre = generateInsights(inputs({ models })).find((x) => x.kind === "prerequisite")!;
    expect(pre.text).toBe("Revise SQL Aggregations before moving further into SQL Window Functions.");
    expect(PREREQUISITES["window-functions"]).toContain("aggregations");
  });
  it("overdue reviews need at least three", () => {
    const revision = Object.fromEntries([1, 2, 3].map((k) => [`sql:${k}`, { due: "2026-11-01", interval: 1, streak: 0, last: "2026-10-31T00:00:00Z", history: [] }]));
    expect(generateInsights(inputs({ progress: prog({ revision }) })).find((x) => x.kind === "overdue")!.text).toBe("3 reviews are overdue.");
    expect(generateInsights(inputs({ progress: prog({ revision: { "sql:1": revision["sql:1"] } }) })).some((x) => x.kind === "overdue")).toBe(false);
  });
  it("the most frequent mistake from the notebook", () => {
    const m = (ref: string) => ({ ref, kind: "sql" as const, topic: "left-join", categories: { join: 2 }, count: 2, runErrors: 0, firstAt: "2026-11-01T00:00:00Z", lastAt: "2026-11-02T00:00:00Z" });
    const ins = generateInsights(inputs({ progress: prog({ mistakes: { "sql:1": m("sql:1"), "sql:2": m("sql:2") } }) }));
    expect(ins.find((x) => x.kind === "recurring-mistake")!.text).toBe("Your most frequent mistake is JOIN (SQL).");
  });
  it("names a strength, never more than the limit, warnings first", () => {
    const ins = generateInsights(inputs({ models: [model("sql:left-join", "proficient", { solved: 5 })] }));
    expect(ins.find((x) => x.kind === "strength")!.text).toMatch(/SQL LEFT JOIN is a strength/);
    const all = generateInsights(inputs({ models: [model("sql:aggregations", "learning", { attempts: 6, incorrect: 5, recentSuccess: 0.2 }), model("sql:left-join", "proficient", { solved: 5 })] }), 1);
    expect(all).toHaveLength(1);
    expect(all[0].severity).toBe("warn");
  });
});

// The `recommendations` tests (project and mock-interview suggestions) were removed in Phase 5 with the function: recommendations are
// lib/learning/recommend.ts now (siteLearningRecommend*.test.ts), and the dashboard shows the Daily lesson and the project beside them.
