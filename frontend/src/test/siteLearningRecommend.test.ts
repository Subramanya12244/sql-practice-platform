import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REC, ROUTES, RULES, RULE_IDS, explain, recommend, type RecommendInputs } from "../site/lib/learning/recommend";
import { TOPICS, topicById } from "../site/lib/learning/topics";
import { topicSignals } from "../site/lib/learning/signals";
import { masteryModel } from "../site/lib/learning/masteryModel";
import type { Difficulty, DueItem, MasteryState, TopicMastery, TopicSignals } from "../site/lib/learning/contract";
import type { Progress } from "../site/lib/progress";
import type { Mistake } from "../site/lib/mistakes";
import type { PyExerciseMeta } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const NOW = new Date("2026-12-04T12:00:00Z");
const zeroD = () => ({ Easy: 0, Medium: 0, Hard: 0 }) as Record<Difficulty, number>;
const sig = (topic: string, o: Partial<TopicSignals> = {}): TopicSignals => ({
  topic, items: 10, attempted: 0, solved: 0, solvedByDifficulty: zeroD(), itemsByDifficulty: { Easy: 4, Medium: 4, Hard: 2 }, attempts: 0, incorrect: 0, independentSolves: 0, independentByDifficulty: zeroD(),
  assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null, revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null,
  assessed: { attempts: 0, correct: 0 }, lastAt: null, ...o,
});
/** The test double for agent D's model: the rules read the state and the signals, nothing else. */
const m = (topic: string, state: MasteryState, o: Partial<TopicSignals> = {}): TopicMastery => ({ topic, state, met: [], toNext: [], signals: sig(topic, o), reasons: [] });
const prog = (o: Partial<Progress> = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o });
const run = (models: TopicMastery[], o: Partial<RecommendInputs> = {}) => recommend({ models, due: [], progress: prog(), now: NOW, limit: 20, ...o });
const rules = (r: { rule: string }[]) => r.map((x) => x.rule);
const due = (o: Partial<DueItem> = {}): DueItem => ({ ref: "sql:1", topic: "sql:left-join", domain: "sql", difficulty: "Easy", due: "2026-12-04", overdueDays: 0, reason: "wrong yesterday", mistakes: 1, ...o });
const mistake = (ref: string, o: Partial<Mistake> = {}): Mistake => ({ ref, kind: "sql", topic: "left-join", categories: { join: 2 }, count: 2, runErrors: 0, firstAt: "2026-11-30T00:00:00Z", lastAt: "2026-12-01T00:00:00Z", ...o });

const WEAK = { attempts: 8, incorrect: 6, recentSuccess: 0.25, solved: 1, attempted: 4, solvedByDifficulty: { Easy: 1, Medium: 0, Hard: 0 } };

describe("no evidence, no advice", () => {
  it("returns nothing for no models, for untouched models and for thin evidence", () => {
    expect(run([])).toEqual([]);
    expect(run(TOPICS.map((t) => m(t.id, "not-started")))).toEqual([]);
    expect(run([m("sql:left-join", "learning", { attempts: 2, incorrect: 2, recentSuccess: null })])).toEqual([]);
  });
});

describe("weak.recent-failure", () => {
  it("fires with the numbers: Revise when the topic has solves, Practise when it has none", () => {
    const revise = run([m("sql:left-join", "learning", { ...WEAK, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 }, solved: 2 })]).find((r) => r.rule === "weak.recent-failure")!;
    expect(revise).toMatchObject({ kind: "practise", topic: "sql:left-join", title: "Revise SQL LEFT JOIN", to: "/topics/left-join" });
    expect(revise.why).toBe("Recent success in SQL LEFT JOIN is 25%; 6 of 8 graded attempts were incorrect.");
    const practise = run([m("sql:left-join", "learning", { ...WEAK, solved: 0, solvedByDifficulty: zeroD(), itemsByDifficulty: { Easy: 0, Medium: 4, Hard: 2 } })]).find((r) => r.rule === "weak.recent-failure")!;
    expect(practise.title).toBe("Practise SQL LEFT JOIN");
  });
  it("priority is 85 plus 1 per 10 points below the threshold, at most 4", () => {
    const p = (recent: number) => run([m("sql:cte", "learning", { ...WEAK, solved: 3, recentSuccess: recent, solvedByDifficulty: { Easy: 3, Medium: 0, Hard: 0 } })]).find((r) => r.rule === "weak.recent-failure")!.priority;
    expect(p(0.4)).toBe(85);
    expect(p(0.3)).toBe(86);
    expect(p(0)).toBe(89);
  });
  it("does not fire below 5 attempts, above 40% recent success, when improving, or for a not-started topic", () => {
    const w = (o: Partial<TopicSignals>, state: MasteryState = "learning") => rules(run([m("sql:cte", state, { ...WEAK, solved: 3, solvedByDifficulty: { Easy: 3, Medium: 0, Hard: 0 }, ...o })]));
    expect(w({})).toContain("weak.recent-failure");
    expect(w({ attempts: 4 })).not.toContain("weak.recent-failure");
    expect(w({ recentSuccess: 0.5 })).not.toContain("weak.recent-failure");
    expect(w({ recentSuccess: null })).not.toContain("weak.recent-failure");
    expect(w({ trend: 0.2 })).not.toContain("weak.recent-failure");
    expect(w({ trend: 0.19 })).toContain("weak.recent-failure");
    expect(w({}, "not-started")).toEqual([]);
  });
  it("mentions a negative trend", () => {
    expect(run([m("sql:cte", "learning", { ...WEAK, solved: 3, solvedByDifficulty: { Easy: 3, Medium: 0, Hard: 0 }, trend: -0.4 })]).find((r) => r.rule === "weak.recent-failure")!.why).toContain("the trend is -40 points");
  });
});

describe("foundation.easier-items", () => {
  const e = (o: Partial<TopicSignals>) => run([m("sql:cte", "learning", { ...WEAK, ...o })]);
  it("takes the topic over weak.recent-failure when fewer than 2 Easy items are solved and Easy items remain", () => {
    const r = e({});
    expect(rules(r)).toEqual(["foundation.easier-items"]);
    expect(r[0]).toMatchObject({ kind: "foundation", title: "Do easier SQL Common Table Expressions exercises first", priority: 90 });
    expect(r[0].why).toContain("Only 1 of 4 Easy items are solved.");
  });
  it("does not fire with 2 Easy solved, no Easy left, recent success above 50% or too few attempts", () => {
    expect(rules(e({ solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 }, solved: 2 }))).toEqual(["weak.recent-failure"]);
    expect(rules(e({ itemsByDifficulty: { Easy: 1, Medium: 4, Hard: 2 }, solvedByDifficulty: { Easy: 1, Medium: 0, Hard: 0 } }))).toEqual(["weak.recent-failure"]);
    expect(rules(e({ attempts: 4 }))).toEqual([]);
  });
});

describe("revise.due", () => {
  it("groups due items by topic with the oldest overdue day, priority 82 plus overdue days capped at 9", () => {
    const r = run([], { due: [due({ ref: "sql:1", overdueDays: 3 }), due({ ref: "sql:2", overdueDays: 1 })] });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ rule: "revise.due", kind: "revise", title: "Revise SQL LEFT JOIN", to: "/review", priority: 85 });
    expect(r[0].why).toBe("2 reviews are due in SQL LEFT JOIN, the oldest 3 days late (wrong yesterday).");
    expect(run([], { due: [due({ overdueDays: 40 })] })[0].priority).toBe(91);
    expect(run([], { due: [due({ overdueDays: 0 })] })[0].priority).toBe(82);
  });
  it("is silent with nothing due or an unknown topic", () => {
    expect(run([], { due: [] })).toEqual([]);
    expect(run([], { due: [due({ topic: "sql:nope" })] })).toEqual([]);
  });
  it("names the item and links the review when one item is due and the catalogue is known", () => {
    const index = [{ number: 1, slug: "q01-x", title: "Product revenue", topic: "left-join", topicLabel: "LEFT JOIN", difficulty: "Easy", concepts: [] } as unknown as QuestionSummary];
    const r = run([], { due: [due()], index });
    expect(r[0]).toMatchObject({ title: "Revise Q1 Product revenue", ref: "sql:1", to: "/review" });
  });
});

describe("revise.forgetting", () => {
  it("fires at 50% or fewer remembered from 3 reviews, not above or below", () => {
    const f = (reviews: number, remembered: number) => rules(run([m("sql:cte", "practising", { revision: { reviews, remembered, dueNow: 0, mastered: 0 } })]));
    expect(f(4, 2)).toContain("revise.forgetting");
    expect(f(3, 1)).toContain("revise.forgetting");
    expect(f(4, 3)).not.toContain("revise.forgetting");
    expect(f(2, 0)).not.toContain("revise.forgetting");
    expect(run([m("sql:cte", "practising", { revision: { reviews: 4, remembered: 1, dueNow: 0, mastered: 0 } })])[0].why).toBe("You remembered 1 of 4 scheduled reviews in SQL Common Table Expressions.");
  });
});

describe("weak.repeated-mistake", () => {
  const rm = (kind: string, count: number, recent: number | null = 0.5) => run([m("sql:left-join", "practising", { repeatedMistakes: [{ kind, count }], recentSuccess: recent, attempts: 4 })]);
  it("names the category, the count and links the Notebook; priority 75 plus failures beyond 3", () => {
    const r = rm("join", 5)[0];
    expect(r).toMatchObject({ rule: "weak.repeated-mistake", kind: "practise", title: "Practise JOIN in SQL LEFT JOIN", to: "/mistakes", priority: 77 });
    expect(r.why).toBe("JOIN went wrong 5 times across at least 2 items in SQL LEFT JOIN.");
    expect(rm("join", 3)[0].priority).toBe(75);
    expect(rm("join", 40)[0].priority).toBe(80);
  });
  it("uses Python category labels for Python topics", () => {
    const r = run([m("python:fundamentals", "practising", { repeatedMistakes: [{ kind: "dicts", count: 3 }], attempts: 4 })])[0];
    expect(r.title).toBe("Practise Dictionaries and keys in Python Fundamentals");
  });
  it("ignores the 'other' category and a mistake that recent success has outgrown", () => {
    expect(rm("other", 6)).toEqual([]);
    expect(rm("join", 4, 0.7)).toEqual([]);
    expect(rm("join", 4, 0.69)).toHaveLength(1);
    expect(rm("join", 4, null)).toHaveLength(1);
  });
});

describe("foundation.prerequisite-weak and -untouched", () => {
  const win = (o: Partial<TopicSignals> = {}, state: MasteryState = "practising") => m("sql:window-functions", state, { attempts: 4, incorrect: 2, recentSuccess: 0.5, ...o });
  it("sends the learner to a weak prerequisite of a started topic", () => {
    const r = run([win(), m("sql:aggregations", "learning", { attempts: 4, incorrect: 3, recentSuccess: 0.2 }), m("sql:group-by-having", "improving", { attempts: 5, recentSuccess: 0.9 })])
      .find((x) => x.rule === "foundation.prerequisite-weak")!;
    expect(r).toMatchObject({ kind: "foundation", topic: "sql:aggregations", title: "Revise SQL Aggregations before going deeper into SQL Window Functions", priority: 80 });
    expect(r.why).toBe("SQL Aggregations: recent success 20% over 4 attempts. SQL Window Functions builds on it and you have made 4 attempts there.");
  });
  it("picks the weakest prerequisite when two are weak", () => {
    const r = run([win(), m("sql:aggregations", "learning", { attempts: 4, recentSuccess: 0.3 }), m("sql:group-by-having", "learning", { attempts: 4, recentSuccess: 0.1 })]).find((x) => x.rule === "foundation.prerequisite-weak")!;
    expect(r.topic).toBe("sql:group-by-having");
  });
  it("does not fire when the topic is barely started, already improving, or the prerequisite is solid or thinly evidenced", () => {
    const pre = [m("sql:aggregations", "learning", { attempts: 4, recentSuccess: 0.2 }), m("sql:group-by-having", "improving", { attempts: 5, recentSuccess: 0.9 })];
    const has = (models: TopicMastery[]) => rules(run(models)).includes("foundation.prerequisite-weak");
    expect(has([win(), ...pre])).toBe(true);
    expect(has([win({ attempts: 2 }), ...pre])).toBe(false);
    expect(has([win({}, "improving"), ...pre])).toBe(false);
    expect(has([win(), m("sql:aggregations", "learning", { attempts: 2, recentSuccess: 0.2 }), m("sql:group-by-having", "improving", { attempts: 5, recentSuccess: 0.9 })])).toBe(false);
    expect(has([win(), m("sql:aggregations", "learning", { attempts: 4, recentSuccess: 0.5 }), m("sql:group-by-having", "improving", { attempts: 5, recentSuccess: 0.9 })])).toBe(false);
  });
  it("sends the learner to a prerequisite with no attempt at all", () => {
    const r = run([win(), m("sql:aggregations", "improving", { attempts: 6, recentSuccess: 0.8 }), m("sql:group-by-having", "not-started")]).find((x) => x.rule === "foundation.prerequisite-untouched")!;
    expect(r).toMatchObject({ topic: "sql:group-by-having", title: "Start SQL GROUP BY & HAVING before going deeper into SQL Window Functions", priority: 72 });
    expect(r.why).toBe("You have made 4 attempts in SQL Window Functions and none in SQL GROUP BY & HAVING, which it builds on.");
    expect(rules(run([win({ attempts: 2 }), m("sql:group-by-having", "not-started")]))).not.toContain("foundation.prerequisite-untouched");
  });
});

describe("retry.unresolved", () => {
  const retry = (mm: Record<string, Mistake>, o: Partial<RecommendInputs> = {}) => run([], { progress: prog({ mistakes: mm }), ...o }).filter((r) => r.rule === "retry.unresolved");
  it("fires for an unsolved item with 2 or more failures; priority 70 plus failures beyond 2, at most 5", () => {
    const r = retry({ "sql:7": mistake("sql:7", { count: 4 }) });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "retry", topic: "sql:left-join", ref: "sql:7", title: "Retry Q7", to: "/mistakes", priority: 72 });
    expect(r[0].why).toBe("4 failed attempts and no pass since; the last try was 3 days ago.");
    expect(retry({ "sql:7": mistake("sql:7", { count: 50 }) })[0].priority).toBe(75);
  });
  it("is silent for one failure, a solved item, or an item marked understood after its last failure", () => {
    expect(retry({ "sql:7": mistake("sql:7", { count: 1 }) })).toEqual([]);
    expect(retry({ "sql:7": mistake("sql:7", { solved: "2026-12-02T00:00:00Z" }) })).toEqual([]);
    expect(retry({ "sql:7": mistake("sql:7", { understood: "2026-12-02T00:00:00Z" }) })).toEqual([]);
    expect(retry({ "sql:7": mistake("sql:7", { understood: "2026-11-01T00:00:00Z" }) })).toHaveLength(1);
  });
  it("links the item and names it when the catalogue is known; older counters count too", () => {
    const index = [{ number: 7, slug: "q07-x", title: "Top customers", topic: "left-join", topicLabel: "LEFT JOIN", difficulty: "Easy", concepts: [] } as unknown as QuestionSummary];
    const withNotebook = retry({ "sql:7": mistake("sql:7") }, { index });
    expect(withNotebook[0]).toMatchObject({ title: "Retry Q7 Top customers", to: "/questions/q07-x" });
    const legacy = run([], { index, progress: prog({ questions: { 7: { attempts: 5, practiced: true, startedAt: "2026-12-03T00:00:00Z" } } }) }).filter((r) => r.rule === "retry.unresolved");
    expect(legacy[0]).toMatchObject({ ref: "sql:7", to: "/questions/q07-x" });
    expect(legacy[0].why).toBe("5 failed attempts and no pass since; the last try was 1 day ago.");
    expect(run([], { index, progress: prog({ questions: { 7: { attempts: 1, practiced: true } } }) })).toEqual([]);
    expect(run([], { index, progress: prog({ questions: { 7: { attempts: 5, practiced: true, solvedAt: "2026-12-01T00:00:00Z" } } }) })).toEqual([]);
  });
  it("files a Pandas exercise under its own topic only with the catalogue", () => {
    const exercises = [{ slug: "pandas-merge-validate", title: "Merge with validation", code: "PY-152", difficulty: "Medium", topic: "python-pandas", category: "etl", concepts: ["pandas merge"] } as unknown as PyExerciseMeta];
    const mm = { "py:pandas-merge-validate": mistake("py:pandas-merge-validate", { kind: "python", topic: "etl" }) };
    expect(retry(mm, { exercises })[0]).toMatchObject({ topic: "pandas:merging", title: "Retry PY-152 Merge with validation", to: "/practice/python/pandas-merge-validate" });
    expect(retry(mm)[0]).toMatchObject({ topic: "python:etl", to: "/mistakes" });
  });
  it("a Daily exercise links its lesson", () => {
    const r = retry({ "daily:d049#g1": mistake("daily:d049#g1", { topic: "sql-advanced" }) });
    expect(r[0]).toMatchObject({ topic: "sql:window-functions", to: "/daily/day/49", title: "Retry Day 49 Window functions 1: OVER and PARTITION BY" });
  });
});

describe("advance.ready", () => {
  const solid = (topic: string, state: MasteryState = "proficient") => m(topic, state, { attempts: 9, solved: 6, independentSolves: 4, recentSuccess: 0.8 });
  it("says Move to the next topic when every prerequisite is proficient and the topic is not started", () => {
    const r = run([solid("sql:aggregations"), solid("sql:group-by-having", "mastered"), m("sql:window-functions", "not-started")]).find((x) => x.rule === "advance.ready")!;
    expect(r).toMatchObject({ kind: "advance", topic: "sql:window-functions", title: "Move to SQL Window Functions", priority: 60 });
    expect(r.why).toBe("SQL GROUP BY & HAVING (4 independent solves, recent success 80%) and SQL Aggregations (4 independent solves, recent success 80%) are solid; SQL Window Functions builds on them and is not started.");
  });
  it("also fires while the next topic is still being learned, naming the attempts so far", () => {
    const r = run([solid("sql:left-join"), m("sql:self-join", "learning", { attempts: 2, recentSuccess: 0.5 })]).find((x) => x.rule === "advance.ready")!;
    expect(r.why).toContain("is 2 attempts so far");
  });
  it("does not fire when a prerequisite is not solid, or the next topic is already practising", () => {
    expect(rules(run([solid("sql:aggregations"), m("sql:group-by-having", "improving", { attempts: 9, recentSuccess: 0.8 }), m("sql:window-functions", "not-started")]))).not.toContain("advance.ready");
    expect(rules(run([solid("sql:left-join"), m("sql:self-join", "practising", { attempts: 4, recentSuccess: 0.6 })]))).not.toContain("advance.ready");
    expect(rules(run([m("sql:left-join", "improving", { attempts: 9, recentSuccess: 0.8 }), m("sql:self-join", "not-started")]))).not.toContain("advance.ready");
  });
});

describe("advance.harder", () => {
  const strong = (o: Partial<TopicSignals> = {}, state: MasteryState = "proficient") => m("pandas:grouping", state, { attempts: 8, solved: 4, independentSolves: 3, recentSuccess: 0.8, solvedByDifficulty: { Easy: 2, Medium: 2, Hard: 0 }, itemsByDifficulty: { Easy: 2, Medium: 3, Hard: 1 }, ...o });
  it("suggests the next level up with its numbers", () => {
    const r = run([strong()]).find((x) => x.rule === "advance.harder")!;
    expect(r).toMatchObject({ kind: "advance", topic: "pandas:grouping", title: "Attempt Hard Pandas Grouping and reshaping exercises", to: "/practice/python", priority: 55 });
    expect(r.why).toBe("3 independent solves, recent success 80%, 2 Medium solved; 1 Hard item left in Pandas Grouping and reshaping.");
    expect(rules(run([strong({}, "mastered")]))).toContain("advance.harder");
  });
  it("does not fire with too few independent solves, low recent success, one solve at the level, nothing harder left, or a topic that is only practising", () => {
    const has = (o: Partial<TopicSignals>, state: MasteryState = "proficient") => rules(run([strong(o, state)])).includes("advance.harder");
    expect(has({})).toBe(true);
    expect(has({ independentSolves: 2 })).toBe(false);
    expect(has({ recentSuccess: 0.69 })).toBe(false);
    expect(has({ recentSuccess: null })).toBe(false);
    expect(has({ solvedByDifficulty: { Easy: 2, Medium: 1, Hard: 0 } })).toBe(false);
    expect(has({ solvedByDifficulty: { Easy: 2, Medium: 2, Hard: 1 } })).toBe(false);
    expect(has({ itemsByDifficulty: { Easy: 2, Medium: 3, Hard: 0 } })).toBe(false);
    expect(has({}, "practising")).toBe(false);
  });
  it("steps one level at a time: from Easy to Medium", () => {
    const r = run([strong({ solvedByDifficulty: { Easy: 3, Medium: 0, Hard: 0 }, itemsByDifficulty: { Easy: 3, Medium: 2, Hard: 1 } })]).find((x) => x.rule === "advance.harder")!;
    expect(r.title).toBe("Attempt Medium Pandas Grouping and reshaping exercises");
  });
});

describe("practise.stale", () => {
  const stale = (days: number, o: Partial<TopicSignals> = {}, state: MasteryState = "practising") => run([m("sql:cte", state, { solved: 3, attempts: 6, items: 7, recentSuccess: 0.7, lastAt: new Date(NOW.getTime() - days * 86_400_000).toISOString(), ...o })]).filter((r) => r.rule === "practise.stale");
  it("fires at 21 days or more; priority 40 plus 1 per week beyond, at most 9", () => {
    expect(stale(21)[0]).toMatchObject({ kind: "practise", title: "Practise SQL Common Table Expressions", priority: 40 });
    expect(stale(21)[0].why).toBe("Last practised 21 days ago; 3 of 7 items solved.");
    expect(stale(35)[0].priority).toBe(42);
    expect(stale(400)[0].priority).toBe(49);
  });
  it("is silent below 21 days, with too few solves or attempts, no date, or a state the rule does not cover", () => {
    expect(stale(20)).toEqual([]);
    expect(stale(30, { solved: 1 })).toEqual([]);
    expect(stale(30, { attempts: 2 })).toEqual([]);
    expect(stale(30, { lastAt: null })).toEqual([]);
    expect(stale(30, {}, "learning")).toEqual([]);
    expect(stale(30, {}, "mastered")).toEqual([]);
  });
});

describe("assess.enough-evidence", () => {
  const a = (o: Partial<TopicSignals> = {}) => run([m("sql:cte", "improving", { attempts: 8, solved: 4, recentSuccess: 0.7, ...o })]).filter((r) => r.rule === "assess.enough-evidence");
  it("offers an assessment once there are 8 attempts and 4 solves and none taken", () => {
    expect(a()[0]).toMatchObject({ kind: "assess", topic: "sql:cte", title: "Check your SQL Common Table Expressions with an assessment", to: "/assessment/practice", priority: 30 });
    expect(a()[0].why).toBe("8 graded attempts and 4 solves in SQL Common Table Expressions, and no assessment taken yet.");
    const py = run([m("pandas:cleaning", "improving", { attempts: 9, solved: 5, recentSuccess: 0.7 })]).find((r) => r.rule === "assess.enough-evidence")!;
    expect(py.to).toBe("/assessment/practice");
  });
  it("is silent below the minimum evidence or once the topic was assessed; one per domain", () => {
    expect(a({ attempts: 7 })).toEqual([]);
    expect(a({ solved: 3 })).toEqual([]);
    expect(a({ assessed: { attempts: 1, correct: 1 } })).toEqual([]);
    const two = run([m("sql:cte", "improving", { attempts: 8, solved: 4 }), m("sql:aggregations", "improving", { attempts: 12, solved: 6 })]).filter((r) => r.rule === "assess.enough-evidence");
    expect(two.map((r) => r.topic)).toEqual(["sql:aggregations"]);
  });
});

describe("ordering, limits and determinism", () => {
  const models = [
    m("sql:left-join", "learning", { ...WEAK, solved: 2, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 } }),
    m("sql:cte", "practising", { solved: 3, attempts: 6, items: 7, lastAt: new Date(NOW.getTime() - 30 * 86_400_000).toISOString(), recentSuccess: 0.7 }),
  ];
  it("orders by priority and gives at most one topic-level recommendation per topic", () => {
    const r = run(models, { due: [due({ topic: "sql:left-join", overdueDays: 2 })], progress: prog({ mistakes: { "sql:3": mistake("sql:3", { count: 3 }) } }) });
    expect(r.map((x) => x.priority)).toEqual([...r.map((x) => x.priority)].sort((a, b) => b - a));
    expect(r.filter((x) => x.topic === "sql:left-join" && x.kind !== "retry")).toHaveLength(1);
    expect(r.find((x) => x.topic === "sql:left-join" && x.kind !== "retry")!.rule).toBe("weak.recent-failure"); // 85 + 3 beats revise.due 84
  });
  it("respects the limit (default 5) and is deterministic", () => {
    const many = TOPICS.slice(0, 10).map((t) => m(t.id, "learning", { ...WEAK }));
    expect(recommend({ models: many, due: [], progress: prog(), now: NOW })).toHaveLength(5);
    expect(recommend({ models: many, due: [], progress: prog(), now: NOW, limit: 2 })).toHaveLength(2);
    expect(run(many)).toEqual(run([...many].reverse()));
  });
  it("every recommendation has a title, why with a number, a known rule, a kind, a priority, an id and a route", () => {
    const r = run(models, { due: [due()], progress: prog({ mistakes: { "sql:3": mistake("sql:3", { count: 3 }) } }) });
    expect(r.length).toBeGreaterThan(2);
    for (const x of r) {
      expect(x.title.length).toBeGreaterThan(5);
      expect(x.why).toMatch(/\d/);
      expect(RULE_IDS).toContain(x.rule);
      expect(x.to.startsWith("/")).toBe(true);
      expect(x.id).toContain(x.rule);
      expect(x.priority).toBeGreaterThanOrEqual(RULES.find((q) => q.id === x.rule)!.base);
      expect(topicById(x.topic)).toBeTruthy();
    }
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });
  it("uses the next item and its ref when the catalogue is known", () => {
    const index = [1, 2, 3].map((n) => ({ number: n, slug: `q0${n}-x`, title: `T${n}`, topic: "cte", topicLabel: "CTE", difficulty: n === 1 ? "Easy" : "Medium", concepts: [] }) as unknown as QuestionSummary);
    const r = run([m("sql:cte", "learning", { ...WEAK, solved: 0, solvedByDifficulty: zeroD(), attempted: 3 })], { index, progress: prog({ questions: { 1: { attempts: 6, practiced: true } } }) });
    expect(r[0]).toMatchObject({ rule: "foundation.easier-items", ref: "sql:1", to: "/questions/q01-x" });
    expect(r[0].why).toContain("Next: Q1 T1 (Easy).");
  });
  it("never links more than one level above the hardest solved item, and skips solved items", () => {
    const index = [1, 2, 3].map((n) => ({ number: n, slug: `q0${n}-x`, title: `T${n}`, topic: "cte", topicLabel: "CTE", difficulty: ["Easy", "Medium", "Hard"][n - 1], concepts: [] }) as unknown as QuestionSummary);
    const stale = m("sql:cte", "practising", { solved: 2, attempts: 6, items: 3, lastAt: new Date(NOW.getTime() - 30 * 86_400_000).toISOString(), recentSuccess: 0.7 });
    const r = run([stale], { index, progress: prog({ questions: { 1: { attempts: 1, practiced: true, solvedAt: "2026-11-01T00:00:00Z" } } }) });
    expect(r[0].ref).toBe("sql:2");
  });
});

describe("rule table", () => {
  it("every rule has a condition generated from the constants, ids are unique and bases are distinct per intent", () => {
    expect(new Set(RULE_IDS).size).toBe(RULES.length);
    for (const r of RULES) { expect(explain(r.id)).toBe(r.condition); expect(r.condition).toMatch(/\d/); expect(r.minEvidence.length).toBeGreaterThan(5); expect(r.id).toMatch(/^[a-z]+\.[a-z-]+$/); }
    expect(explain("nope")).toBeUndefined();
    expect(RULES.map((r) => r.id).sort()).toEqual(["advance.harder", "advance.ready", "assess.enough-evidence", "foundation.easier-items", "foundation.prerequisite-untouched", "foundation.prerequisite-weak", "practise.stale", "retry.unresolved", "revise.due", "revise.forgetting", "weak.recent-failure", "weak.repeated-mistake"]);
  });
  it("the thresholds named in a condition are the constants in REC", () => {
    expect(explain("weak.recent-failure")).toContain(`${Math.round(REC.weak.maxRecent * 100)}%`);
    expect(explain("practise.stale")).toContain(`${REC.stale.days} days`);
    expect(explain("assess.enough-evidence")).toContain(`${REC.assess.minAttempts} graded attempts`);
  });
});

describe("routes are existing routes", () => {
  const routes = readFileSync(join(process.cwd(), "src/site/routes.tsx"), "utf8");
  const has = (path: string) => routes.includes(`path: "${path}"`);
  it("every target the module can produce is a route in routes.tsx", () => {
    for (const p of ["/review", "/mistakes", "/practice/python", "/assessment/practice", "/topics/:slug", "/questions/:slug", "/practice/python/:slug", "/daily/day/:n"]) expect(has(p), p).toBe(true);
    expect(ROUTES.sqlTopic("x")).toBe("/topics/x");
    expect(ROUTES.sqlQuestion("x")).toBe("/questions/x");
    expect(ROUTES.pyExercise("x")).toBe("/practice/python/x");
    expect([ROUTES.review, ROUTES.mistakes, ROUTES.pythonList, ROUTES.assess.sql, ROUTES.assess.python].every((p) => has(p))).toBe(true);
  });
});

describe("with the real mastery model (agent D) over real signals", () => {
  const index = [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, slug: `q${n}`, title: `Q${n}`, topic: "left-join", topicLabel: "LEFT JOIN", difficulty: "Easy", concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }) as QuestionSummary);
  it("a new learner gets nothing; a learner failing LEFT JOIN is told to practise it, with real numbers", () => {
    const base = { index, exercises: [], pyStats: {}, sessions: [], now: NOW };
    expect(recommend({ models: masteryModel({ ...base, progress: prog() }), due: [], progress: prog(), now: NOW })).toEqual([]);
    const events = Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, at: `2026-12-03T10:0${i}:00Z`, ref: `sql:${1 + (i % 2)}`, t: "attempt" as const, ok: false }));
    const p = { ...prog({ questions: { 1: { attempts: 3, practiced: true }, 2: { attempts: 3, practiced: true } } }), events };
    const models = masteryModel({ ...base, progress: p });
    const r = recommend({ models, due: [], progress: p, now: NOW, index });
    const top = r.find((x) => x.topic === "sql:left-join")!;
    expect(top).toBeTruthy();
    expect(["foundation.easier-items", "weak.recent-failure"]).toContain(top.rule);
    expect(top.why).toMatch(/0%; 6 of 6/);
    expect(topicSignals({ ...base, progress: p }).find((s) => s.topic === "sql:left-join")!.attempts).toBe(6);
  });
});
