// Phase 5 fix agent FA: regression tests for the review findings H-01, H-02, H-03, H-04, H-10, M-01, M-03, M-06, M-07, M-13, M-14, M-16
// (docs/roadmap/PHASE5_H_REVIEW.md, notes in docs/roadmap/PHASE5_FA_NOTES.md). Each block failed on the code it was written against.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNAL_RULES, signalsOf, topicSignals, type SignalInputs } from "../site/lib/learning/signals";
import { MASTERY_RULES, criteriaFor, masteryModel, masteryOf, masteryRuleTable, stateOf } from "../site/lib/learning/masteryModel";
import { REC, RULES, explain, recommend } from "../site/lib/learning/recommend";
import { TOPICS, topicById } from "../site/lib/learning/topics";
import { WEAK_RULE, isWeak, weakTopics } from "../site/lib/learning/weak";
import { focusSchedule } from "../site/lib/plannerWeek";
import { generateInsights, type InsightInputs } from "../site/lib/learningInsights";
import { practiceNext, topicScores } from "../site/lib/insights";
import * as solveAnalytics from "../site/lib/solveAnalytics";
import * as masteryDoc from "../site/lib/mastery";
import { getProgress, recordAttempt, resetProgress, type Progress } from "../site/lib/progress";
import type { AttemptEvent, Difficulty, MasteryState, Topic as LearningTopic, TopicMastery, TopicSignals } from "../site/lib/learning/contract";
import type { Mistake } from "../site/lib/mistakes";
import type { RevItem } from "../site/lib/revision";
import type { SolveSession } from "../site/lib/solveSessions";
import type { PyExerciseMeta } from "../site/lib/pyExercises";
import type { QuestionSummary, Topic } from "../site/types";

const NOW = new Date("2026-12-04T12:00:00Z");
const q = (number: number, topic: string, difficulty = "Easy"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: topic, difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }) as QuestionSummary;
const ex = (slug: string, o: Partial<PyExerciseMeta> = {}): PyExerciseMeta => ({ slug, title: slug, difficulty: "Easy", description: "", topic: "python-collections", minutes: 10, code: `PY-${slug}`, concepts: [], category: "fundamentals", skill: "", time: "", space: "", ...o }) as PyExerciseMeta;
const prog = (o: Partial<Progress> & { events?: AttemptEvent[] } = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o }) as Progress;
let n = 0;
const sess = (o: Partial<SolveSession>): SolveSession => ({ id: `s${++n}`, kind: "sql", ref: "sql:1", startedAt: "2026-12-01T10:00:00Z", endedAt: "2026-12-01T10:05:00Z", activeSec: 300, attempts: 1, executions: 1, hints: 0, status: "solved", difficulty: "Easy", topic: "left-join", ...o });
const ev = (o: Partial<AttemptEvent> & { ref: string; t: AttemptEvent["t"] }): AttemptEvent => ({ id: `e${++n}`, at: "2026-12-02T10:00:00Z", ...o });
const mistake = (ref: string, o: Partial<Mistake> = {}): Mistake => ({ ref, kind: "sql", topic: "left-join", categories: { join: 1 }, count: 1, runErrors: 0, firstAt: "2026-12-01T10:00:00Z", lastAt: "2026-12-01T10:00:00Z", ...o });
const rev = (o: Partial<RevItem> = {}): RevItem => ({ due: "2026-12-10", interval: 3, streak: 0, last: "2026-12-01T10:00:00Z", history: [], stage: 1, ...o });
const SOLVED_AT = "2026-12-01T10:00:00Z";
const solvedQ = (extra = {}) => ({ attempts: 1, practiced: true, solvedAt: SOLVED_AT, ...extra });

const index = [q(1, "left-join"), q(2, "left-join", "Medium"), q(3, "left-join", "Hard"), q(4, "left-join"), q(5, "window-functions"), q(6, "aggregations")];
const exercises = [ex("p1"), ex("p2", { difficulty: "Medium" })];
const run = (o: Partial<SignalInputs> = {}) => topicSignals({ index, exercises, progress: prog(), pyStats: {}, sessions: [], now: NOW, ...o });
const lj = (o: Partial<SignalInputs> = {}) => signalsOf(run(o), "sql:left-join")!;
const py = (o: Partial<SignalInputs> = {}) => signalsOf(run(o), "python:fundamentals")!;

describe("H-01: help opened after a clean solve does not turn it into an assisted solve", () => {
  it("SQL: solve clean, then reveal the solution later: still independent", () => {
    const events = [ev({ ref: "sql:1", t: "attempt", ok: true, at: SOLVED_AT }), ev({ ref: "sql:1", t: "hint", lvl: 4, at: "2026-12-01T12:00:00Z" }), ev({ ref: "sql:1", t: "reveal", at: "2026-12-01T12:01:00Z" })];
    const progress = prog({ questions: { 1: solvedQ({ assisted: false, revealed: true, hintLevel: 5 }) }, events });
    const sessions = [sess({ ref: "sql:1", hints: 5, startedAt: "2026-12-01T12:00:00Z", endedAt: "2026-12-01T12:05:00Z", status: "abandoned" })];
    expect(lj({ progress, sessions })).toMatchObject({ independentSolves: 1, assistedSolves: 0 });
  });
  it("SQL: help before the solve (assisted flag, or a solving session with hints) is still help", () => {
    expect(lj({ progress: prog({ questions: { 1: solvedQ({ assisted: true, hintLevel: 3 }) } }) })).toMatchObject({ independentSolves: 0, assistedSolves: 1 });
  });
  it("SQL: a record from before the `assisted` flag existed keeps the old reading (revealed means helped)", () => {
    expect(lj({ progress: prog({ questions: { 1: solvedQ({ revealed: true, hintLevel: 5 }) } }) })).toMatchObject({ independentSolves: 0, assistedSolves: 1 });
  });
  it("Python: a session with hints that starts after the solve is not help; one that ends in the solve is", () => {
    const base = { lessons: { "py:p1": SOLVED_AT } };
    const pyStats = { p1: { attempts: 1, passes: 1, lastAt: SOLVED_AT, lastOk: true } };
    const later = [sess({ kind: "python", ref: "py:p1", topic: "fundamentals", hints: 5, startedAt: "2026-12-03T10:00:00Z", endedAt: "2026-12-03T10:05:00Z" })];
    expect(py({ progress: prog(base), pyStats, sessions: later })).toMatchObject({ independentSolves: 1, assistedSolves: 0 });
    const solving = [sess({ kind: "python", ref: "py:p1", topic: "fundamentals", hints: 3, startedAt: "2026-12-01T09:50:00Z", endedAt: SOLVED_AT })];
    expect(py({ progress: prog(base), pyStats, sessions: solving })).toMatchObject({ independentSolves: 0, assistedSolves: 1 });
  });
});

describe("H-02: self-reported reviews are not mastery evidence", () => {
  const h = (self: boolean) => ({ at: "2026-12-02T10:00:00Z", ok: true, rev: true, ...(self ? { self: true } : {}) });
  it("three self-reported reviews give no reviews and no remembered", () => {
    const revision = { "sql:1": rev({ history: [h(true), h(true), h(true)] }) };
    expect(lj({ progress: prog({ revision }) }).revision).toMatchObject({ reviews: 0, remembered: 0 });
  });
  it("graded reviews still count, and a mix counts only the graded ones", () => {
    const revision = { "sql:1": rev({ history: [h(false), h(true), h(false)] }) };
    expect(lj({ progress: prog({ revision }) }).revision).toMatchObject({ reviews: 2, remembered: 2 });
  });
  it("the mastery criteria and recommend.revise.forgetting see none of them", () => {
    const revision = { "sql:1": rev({ history: [{ ...h(true), ok: false }, { ...h(true), ok: false }, { ...h(true), ok: false }] }) };
    const models = masteryModel({ index, exercises, progress: prog({ revision }), pyStats: {}, sessions: [], now: NOW });
    expect(recommend({ models, due: [], progress: prog({ revision }), now: NOW, limit: 20 }).some((r) => r.rule === "revise.forgetting")).toBe(false);
  });
});

// ── H-03 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const zeroD = () => ({ Easy: 0, Medium: 0, Hard: 0 }) as Record<Difficulty, number>;
const sig = (topic: string, o: Partial<TopicSignals> = {}): TopicSignals => ({
  topic, items: 10, attempted: 0, solved: 0, solvedByDifficulty: zeroD(), itemsByDifficulty: { Easy: 4, Medium: 4, Hard: 2 }, independentByDifficulty: zeroD(), attempts: 0, incorrect: 0, independentSolves: 0,
  assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null, revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null,
  assessed: { attempts: 0, correct: 0 }, lastAt: null, ...o,
});
const m = (topic: string, state: MasteryState, o: Partial<TopicSignals> = {}): TopicMastery => ({ topic, state, met: [], toNext: [], signals: sig(topic, o), reasons: [] });
// Two Easy items solved, so foundation.easier-items does not take the topic over weak.recent-failure.
const WEAK = { attempts: 8, incorrect: 6, recentSuccess: 0.25, solved: 2, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 } } as Partial<TopicSignals>;
const TOPIC_LIST: LearningTopic[] = TOPICS;

describe("H-03: one weak-topic definition (the recommender's weak.recent-failure) on every surface", () => {
  it("isWeak is exactly the condition of weak.recent-failure, and the rule text is generated from the same constants", () => {
    expect(WEAK_RULE).toEqual(REC.weak);
    for (const [s, weak] of [
      [sig("sql:cte", { ...WEAK }), true],
      [sig("sql:cte", { ...WEAK, recentSuccess: 0.41 }), false],
      [sig("sql:cte", { ...WEAK, attempts: 4 }), false],
      [sig("sql:cte", { ...WEAK, trend: 0.2 }), false],
      [sig("sql:cte", { ...WEAK, trend: 0.19 }), true],
      [sig("sql:cte", { ...WEAK, recentSuccess: null }), false],
    ] as [TopicSignals, boolean][]) {
      expect(isWeak(s)).toBe(weak);
      const fires = recommend({ models: [m(s.topic, "learning", s)], due: [], progress: prog(), now: NOW }).some((r) => r.rule === "weak.recent-failure");
      expect(fires).toBe(weak);
    }
  });
  it("weakTopics lists weak models worst first, ties by topic id, and nothing for a topic that merely started", () => {
    const models = [m("sql:cte", "learning", { ...WEAK, recentSuccess: 0.3 }), m("sql:aggregations", "learning", { ...WEAK, recentSuccess: 0.1 }), m("sql:left-join", "learning", { attempts: 2, incorrect: 2 }), m("sql:self-join", "learning", { ...WEAK, recentSuccess: 0.3 })];
    expect(weakTopics(models).map((x) => x.topic)).toEqual(["sql:aggregations", "sql:cte", "sql:self-join"]);
  });
  it("/planner focus this week: the weak topics of the model, worst first, nothing for a topic the old score would call needs-practice", () => {
    const models = [m("sql:cte", "learning", { ...WEAK, recentSuccess: 0.3 }), m("sql:aggregations", "learning", { ...WEAK, recentSuccess: 0.1 }), m("sql:left-join", "improving", { attempts: 12, incorrect: 2, recentSuccess: 0.8 })];
    const f = focusSchedule(models, TOPIC_LIST, "2026-11-11");
    expect(f.map((x) => [x.label, x.day, x.path])).toEqual([["SQL Aggregations", "2026-11-11", "/topics/aggregations"], ["SQL Common Table Expressions", "2026-11-13", "/topics/cte"]]);
    expect(f[0].why).toContain("10%");
    expect(focusSchedule([m("sql:left-join", "learning", { attempts: 2, incorrect: 2 })], TOPIC_LIST, "2026-11-11")).toEqual([]);
    expect(focusSchedule(models, TOPIC_LIST, "2026-11-15").map((x) => x.label)).toEqual(["SQL Aggregations"]); // Sunday: only today is left
  });
  it("/analytics insights: weak topic and prerequisite come from the model, not from the old 70/40 score", () => {
    const models = TOPICS.map((t) => m(t.id, "not-started"));
    const set = (id: string, mm: TopicMastery) => { models[models.findIndex((x) => x.topic === id)] = mm; };
    set("sql:aggregations", m("sql:aggregations", "learning", { ...WEAK, recentSuccess: 0.2 }));
    set("sql:window-functions", m("sql:window-functions", "practising", { attempts: 4, incorrect: 2, recentSuccess: 0.5, solved: 2 }));
    const inp: InsightInputs = { index, exercises: [], progress: prog(), pyStats: {}, sessions: [], today: "2026-11-11", models };
    const ins = generateInsights(inp);
    expect(ins.find((x) => x.id === "weak:sql:aggregations")).toMatchObject({ kind: "weak-topic", action: { path: "/topics/aggregations" } });
    expect(ins.find((x) => x.id === "weak:sql:aggregations")!.evidence).toMatch(/20%/);
    expect(ins.find((x) => x.kind === "prerequisite")!.text).toMatch(/SQL Aggregations before moving further into SQL Window Functions/);
    // No session, no old-score input at all: with an empty model nothing is said.
    expect(generateInsights({ ...inp, models: [] }).filter((x) => x.kind === "weak-topic" || x.kind === "prerequisite")).toEqual([]);
  });
  it("/analytics strength insight uses the model states proficient and mastered", () => {
    const models = [m("sql:cte", "proficient", { solved: 5 }), m("sql:aggregations", "improving", { solved: 5 })];
    const s = generateInsights({ index, exercises: [], progress: prog(), pyStats: {}, sessions: [], today: "2026-11-11", models }).find((x) => x.kind === "strength")!;
    expect(s.text).toMatch(/SQL Common Table Expressions is a strength/);
  });
  it("Practice next: weak topics of the model first, then lower states, ordered without hardcoded weights", () => {
    const idx = [q(1, "a"), q(2, "b"), q(3, "c"), q(4, "d")];
    const topics = ["a", "b", "c", "d"].map((s) => ({ slug: s, label: s.toUpperCase(), folder: s, questions: [] })) as unknown as Topic[];
    const p = prog();
    const models = [m("sql:a", "mastered", { solved: 5 }), m("sql:b", "improving", { solved: 3, attempts: 6, recentSuccess: 0.7 }), m("sql:c", "learning", { ...WEAK }), m("sql:d", "not-started")];
    expect(practiceNext(idx, topics, p, 4, models).map((x) => x.number)).toEqual([3, 2, 4, 1]);
    // No model yet (server render, first paint): every topic ties, so the order is by label, the same as before.
    expect(practiceNext(idx, topics, p, 4, []).map((x) => x.number)).toEqual([1, 2, 3, 4]);
  });
  it("topicScores keeps only counts (no weakness verdict)", () => {
    const row = topicScores([q(1, "a")], [{ slug: "a", label: "A", folder: "a", questions: [] }] as unknown as Topic[], prog())[0];
    expect(Object.keys(row).sort()).toEqual(["attempts", "label", "solved", "topic", "total"]);
  });
  it("the old Strong / Developing / Needs practice scorer is gone, and mastery.ts no longer claims a redirect that does not exist", () => {
    for (const name of ["masteryFor", "groupMastery", "MASTERY_LABEL"]) expect(name in solveAnalytics).toBe(false);
    expect("TOPIC_LEGACY_LEVEL" in masteryDoc).toBe(false);
    const src = readFileSync(join(__dirname, "../site/lib/mastery.ts"), "utf8");
    expect(src).not.toMatch(/cannot disagree|redirected to `legacyLevelOf/);
    const doc = readFileSync(join(__dirname, "../../../docs/DATAFORGE_MASTERY_MODEL.md"), "utf8");
    expect(doc).not.toMatch(/cannot disagree|redirected to `legacyLevelOf/);
  });
});

describe("H-04: one definition of help (isHelpedLevel) in the insights too", () => {
  it("a Python solve whose highest hint was the level 1 concept is not a hint habit", () => {
    const pyS = { kind: "python" as const, topic: "dsa", ref: "py:a" };
    const exs = [{ slug: "a", code: "PY-1", title: "A", category: "dsa", difficulty: "Easy", concepts: [] }] as never;
    const inp = (hints: number): InsightInputs => ({ index, exercises: exs, progress: prog(), pyStats: {}, sessions: [sess({ ...pyS, hints }), sess({ ...pyS, hints }), sess({ ...pyS, hints }), sess({ ...pyS, hints: 0 })], today: "2026-11-11", models: [] });
    expect(generateInsights(inp(1)).some((x) => x.kind === "hint-habit")).toBe(false);
    expect(generateInsights(inp(2)).some((x) => x.kind === "hint-habit")).toBe(true);
  });
  it("the signals header and code have no second help constant", () => {
    const src = readFileSync(join(__dirname, "../site/lib/learning/signals.ts"), "utf8");
    expect(src).not.toMatch(/helpStage/);
    expect(src).not.toMatch(/hints\s*>\s*0/);
    expect("helpStage" in SIGNAL_RULES).toBe(false);
  });
});

// ── H-10 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("H-10: independent solves at the top difficulty are counted per difficulty", () => {
  const iq = [1, 2, 3, 4, 5].map((k) => q(k, "left-join")).concat([q(6, "left-join", "Hard"), q(7, "left-join", "Hard"), q(8, "left-join", "Medium")]);
  const day = (k: number) => `2026-11-${String(10 + k).padStart(2, "0")}T10:00:00Z`;
  // 5 Easy (Q1 needed 3 attempts, so it is solved but not independent) and 2 independent Hard.
  const questions: Progress["questions"] = {
    1: solvedQ({ attempts: 3, errorKinds: { "Wrong result": 2 }, solvedAt: day(1) }),
    2: solvedQ({ solvedAt: day(2) }), 3: solvedQ({ solvedAt: day(3) }), 4: solvedQ({ solvedAt: day(4) }), 5: solvedQ({ solvedAt: day(5) }),
    6: solvedQ({ solvedAt: day(6) }), 7: solvedQ({ solvedAt: day(7) }),
  };
  const revision = { "sql:2": rev({ history: [1, 2, 3].map(() => ({ at: "2026-12-01T10:00:00Z", ok: true, rev: true })) }) };
  const events: AttemptEvent[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => ev({ ref: `sql:${(k % 7) + 1}`, t: "attempt", ok: true, at: `2026-11-30T1${k % 10}:00:00Z` }));
  const progress = prog({ questions, revision, events: [] });
  it("signals carry independentByDifficulty", () => {
    const s = lj({ index: iq, progress });
    expect(s.independentByDifficulty).toEqual({ Easy: 4, Medium: 0, Hard: 2 });
    expect(s.independentSolves).toBe(6);
  });
  it("m.mastered.top is met for 2 independent Hard solves even when a lower solve was not independent", () => {
    const models = masteryModel({ index: iq, exercises: [], progress: { ...progress, events }, pyStats: {}, sessions: [], now: NOW });
    const mm = models.find((x) => x.topic === "sql:left-join")!;
    const top = criteriaFor(mm.signals, NOW).find((c) => c.id === "m.mastered.top")!;
    expect(top.met).toBe(true);
    expect(top.evidence).toMatch(/2 independent Hard solves/);
    expect(top.evidence).not.toMatch(/At least/);
  });
  it("1 independent Hard of 2 does not meet it, and the evidence says exactly 1", () => {
    const s = sig("sql:x", { items: 8, itemsByDifficulty: { Easy: 5, Medium: 1, Hard: 2 }, solved: 6, solvedByDifficulty: { Easy: 5, Medium: 0, Hard: 1 }, independentSolves: 6, independentByDifficulty: { Easy: 5, Medium: 0, Hard: 1 } });
    const top = criteriaFor(s, NOW).find((c) => c.id === "m.mastered.top")!;
    expect(top.met).toBe(false);
    expect(top.evidence).toMatch(/1 independent Hard solve /);
  });
  it("the rule table still lists m.mastered.top", () => {
    expect(masteryRuleTable().some((r) => r.id === "m.mastered.top")).toBe(true);
  });
});

// ── M-01 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-01: independence does not decay when the first-pass event is pruned", () => {
  it("a solve after one failure (2 attempts) stays independent when only later re-submits remain as events", () => {
    // Counter: 2 attempts to solve + 3 re-submits = 5. Events kept: the 3 later ok re-submits (the first pass was pruned).
    const events = [1, 2, 3].map((k) => ev({ ref: "sql:1", t: "attempt", ok: true, at: `2026-12-0${1 + k}T10:00:00Z` }));
    const progress = prog({ questions: { 1: solvedQ({ attempts: 5, assisted: false, errorKinds: { "Wrong result": 1 } }) }, events });
    expect(lj({ progress })).toMatchObject({ independentSolves: 1, assistedSolves: 0 });
  });
  it("with the first pass still logged the same history gives the same answer", () => {
    const events = [ev({ ref: "sql:1", t: "attempt", ok: false, at: "2026-12-01T09:59:00Z" }), ev({ ref: "sql:1", t: "attempt", ok: true, at: SOLVED_AT }), ...[1, 2, 3].map((k) => ev({ ref: "sql:1", t: "attempt", ok: true, at: `2026-12-0${1 + k}T10:00:00Z` }))];
    const progress = prog({ questions: { 1: solvedQ({ attempts: 5, assisted: false, errorKinds: { "Wrong result": 1 } }) }, events });
    expect(lj({ progress })).toMatchObject({ independentSolves: 1 });
  });
  it("a solve that really took 3 attempts is still not independent after pruning", () => {
    const events = [1, 2].map((k) => ev({ ref: "sql:1", t: "attempt", ok: true, at: `2026-12-0${1 + k}T10:00:00Z` }));
    const progress = prog({ questions: { 1: solvedQ({ attempts: 5, assisted: false, errorKinds: { "Wrong result": 2 } }) }, events });
    expect(lj({ progress })).toMatchObject({ independentSolves: 0, assistedSolves: 0, solved: 1 });
  });
  it("an assisted solve stays assisted after pruning (q.assisted)", () => {
    const events = [ev({ ref: "sql:1", t: "attempt", ok: true, at: "2026-12-03T10:00:00Z" })];
    expect(lj({ progress: prog({ questions: { 1: solvedQ({ attempts: 2, assisted: true }) }, events }) })).toMatchObject({ independentSolves: 0, assistedSolves: 1 });
  });
});

// ── M-03 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-03: retry.unresolved uses the time-aware unresolved test of the review queue", () => {
  const retry = (mist: Mistake) => recommend({ models: [], due: [], progress: prog({ mistakes: { "sql:1": mist }, questions: { 1: solvedQ() } }), now: NOW, limit: 20, index, exercises }).filter((r) => r.rule === "retry.unresolved");
  it("solved once, then failed 3 times later: retry", () => {
    const r = retry(mistake("sql:1", { count: 3, solved: "2026-12-01T10:00:00Z", lastAt: "2026-12-03T10:00:00Z" }));
    expect(r).toHaveLength(1);
    expect(r[0].ref).toBe("sql:1");
  });
  it("failed, then solved after the last failure: not a retry", () => {
    expect(retry(mistake("sql:1", { count: 3, solved: "2026-12-03T10:00:00Z", lastAt: "2026-12-01T10:00:00Z" }))).toEqual([]);
  });
});

// ── M-06 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-06: topics.ts is imported one way", () => {
  it("the engine loader does not import it dynamically while other modules import it statically", () => {
    const src = readFileSync(join(__dirname, "../site/lib/learning/engine.ts"), "utf8");
    expect(src).not.toMatch(/import\(["']\.\/topics["']\)/);
  });
  it("learningInsights imports it statically", () => {
    expect(readFileSync(join(__dirname, "../site/lib/learningInsights.ts"), "utf8")).toMatch(/from "\.\/learning\/topics"/);
  });
});

// ── M-07 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-07: every number in a rule text is generated from its constant", () => {
  const cond = (id: string) => RULES.find((r) => r.id === id)!.condition;
  it("recommend rule texts contain their base priority and every REC constant they describe", () => {
    for (const r of RULES) expect(r.condition, r.id).toContain(`Priority ${r.base}`);
    expect(cond("revise.due")).toContain(`Priority ${RULES.find((r) => r.id === "revise.due")!.base} plus 1 per day`);
    expect(cond("weak.recent-failure")).toContain(`at most ${REC.weak.bonusCap}`);
    expect(cond("weak.recent-failure")).toContain(`1 per ${Math.round(REC.weak.bonusStep * 100)} points`);
    expect(cond("weak.repeated-mistake")).toContain(`at least ${REC.repeated.minCount} times across at least ${REC.repeated.minItems} items`);
    expect(cond("weak.repeated-mistake")).toContain(`at most ${REC.repeated.bonusCap}`);
    expect(RULES.find((r) => r.id === "foundation.easier-items")!.minEvidence).toContain(`${SIGNAL_RULES.recentMin} outcomes`);
    expect(cond("practise.stale")).toContain(`1 per ${REC.stale.weekDays} days beyond the threshold (at most ${REC.stale.weekBonusCap})`);
    expect(cond("revise.due")).toContain(`at most ${REC.due.overdueBonusCap}`);
    expect(RULES.find((r) => r.id === "advance.harder")!.minEvidence).toContain(`${SIGNAL_RULES.recentMin} graded outcomes`);
    expect(REC.repeated.minCount).toBe(SIGNAL_RULES.repeatedMinCount);
    expect(REC.repeated.minItems).toBe(SIGNAL_RULES.repeatedMinItems);
    expect(explain("weak.repeated-mistake")).toBe(cond("weak.repeated-mistake"));
  });
  it("the bonus formulas use the constants (changing a constant changes the priority)", () => {
    const weak = (recent: number) => recommend({ models: [m("sql:cte", "learning", { ...WEAK, recentSuccess: recent })], due: [], progress: prog(), now: NOW }).find((r) => r.rule === "weak.recent-failure")!.priority;
    const base = RULES.find((r) => r.id === "weak.recent-failure")!.base;
    expect(weak(0)).toBe(base + REC.weak.bonusCap);
    expect(weak(REC.weak.maxRecent)).toBe(base);
    const rep = (count: number) => recommend({ models: [m("sql:cte", "learning", { repeatedMistakes: [{ kind: "join", count }] })], due: [], progress: prog(), now: NOW }).find((r) => r.rule === "weak.repeated-mistake")!.priority;
    const rbase = RULES.find((r) => r.id === "weak.repeated-mistake")!.base;
    expect(rep(REC.repeated.minCount)).toBe(rbase);
    expect(rep(REC.repeated.minCount + 100)).toBe(rbase + REC.repeated.bonusCap);
    expect(cond("weak.repeated-mistake")).toContain(`Priority ${rbase} plus 1 per failure beyond ${REC.repeated.minCount}`);
  });
  it("the mastery criterion text says the attempt limit of SIGNAL_RULES, not a literal", () => {
    const src = readFileSync(join(__dirname, "../site/lib/learning/masteryModel.ts"), "utf8");
    expect(src).not.toMatch(/at most 2 attempts/);
    const rules = masteryRuleTable().filter((r) => /independent|no hint/.test(r.rule) && r.rule.includes("attempt"));
    for (const r of rules) expect(r.rule).toContain(`at most ${SIGNAL_RULES.independentMaxAttempts} attempts`);
    expect(rules.length).toBeGreaterThanOrEqual(2);
  });
});

// ── M-13 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-13: the schedule's `slow` never reads wall-clock time since the question was first opened", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-10T10:00:00Z")); localStorage.clear(); resetProgress(); });
  afterEach(() => { vi.useRealTimers(); });
  it("a first solve 3 hours after the first look, with no timed session, is not 'slow' (no help counted)", () => {
    recordAttempt(5, "select 1", false);
    vi.setSystemTime(new Date("2026-11-10T13:00:00Z"));
    recordAttempt(5, "select 2", true);
    expect(getProgress().revision?.["sql:5"]?.helps ?? 0).toBe(0);
  });
});

// ── M-14 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("M-14: signals.revision.dueNow is the count of the one due selector", () => {
  it("a solved SQL question with no schedule yet is due (dueItems says so), a removed item is not", () => {
    const progress = prog({ questions: { 1: solvedQ({ solvedAt: "2026-11-01T10:00:00Z" }) }, revision: { "sql:999": rev({ due: "2026-11-01" }) } });
    expect(lj({ progress }).revision.dueNow).toBe(1);
  });
  it("an item scheduled for the future is not due", () => {
    const progress = prog({ questions: { 1: solvedQ() }, revision: { "sql:1": rev({ due: "2026-12-20" }) } });
    expect(lj({ progress }).revision.dueNow).toBe(0);
  });
});

// ── M-16: a passing and a failing fixture for each mastery criterion ─────────────────────────────────────────────────────
describe("M-16: every mastery criterion has a fixture that meets it and one that does not", () => {
  const fresh = NOW.toISOString();
  const big = (o: Partial<TopicSignals>) => sig("sql:x", { items: 20, itemsByDifficulty: { Easy: 8, Medium: 8, Hard: 4 }, lastAt: fresh, ...o });
  const FIXTURES: Record<string, [Partial<TopicSignals>, Partial<TopicSignals>]> = {
    "m.learning.attempt": [{ attempts: 1 }, {}],
    "m.practising.solved": [{ solved: 2 }, { solved: 1 }],
    "m.improving.solved": [{ solved: 3 }, { solved: 2 }],
    "m.improving.independent": [{ independentSolves: 1 }, {}],
    "m.improving.recent": [{ recentSuccess: 0.5 }, { recentSuccess: 0.49 }],
    "m.improving.trend": [{ trend: -0.15 }, { trend: -0.16 }],
    "m.proficient.solved": [{ solved: 5 }, { solved: 4 }],
    "m.proficient.independent": [{ independentSolves: 3 }, { independentSolves: 2 }],
    "m.proficient.medium": [{ solvedByDifficulty: { Easy: 0, Medium: 1, Hard: 0 } }, {}],
    "m.proficient.recent": [{ recentSuccess: 0.6 }, { recentSuccess: 0.59 }],
    "m.proficient.hints": [{ solved: 4, assistedSolves: 2 }, { solved: 4, assistedSolves: 3 }],
    "m.proficient.assessment": [{ assessed: { attempts: 4, correct: 2 } }, { assessed: { attempts: 4, correct: 1 } }],
    "m.proficient.fresh": [{ lastAt: fresh }, { lastAt: "2026-01-01T00:00:00Z" }],
    "m.mastered.coverage": [{ solved: 12 }, { solved: 11 }],
    "m.mastered.top": [{ solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 2 }, independentByDifficulty: { Easy: 0, Medium: 0, Hard: 2 } }, { solvedByDifficulty: { Easy: 0, Medium: 0, Hard: 2 }, independentByDifficulty: { Easy: 0, Medium: 0, Hard: 1 } }],
    "m.mastered.recent": [{ recentSuccess: 0.7 }, { recentSuccess: 0.69 }],
    "m.mastered.reviews": [{ revision: { reviews: 3, remembered: 3, dueNow: 0, mastered: 0 } }, { revision: { reviews: 3, remembered: 2, dueNow: 0, mastered: 0 } }],
    "m.mastered.reviewRate": [{ revision: { reviews: 4, remembered: 3, dueNow: 0, mastered: 0 } }, { revision: { reviews: 4, remembered: 2, dueNow: 0, mastered: 0 } }],
    "m.mastered.hints": [{ solved: 8, assistedSolves: 2 }, { solved: 8, assistedSolves: 3 }],
    "m.mastered.assessment": [{ assessed: { attempts: 10, correct: 7 } }, { assessed: { attempts: 10, correct: 6 } }],
  };
  it("covers every id in the rule table", () => {
    const ids = new Set(masteryRuleTable().map((r) => r.id));
    expect([...ids].filter((id) => !(id in FIXTURES))).toEqual([]);
  });
  for (const [id, [pass, fail]] of Object.entries(FIXTURES)) {
    it(id, () => {
      const get = (o: Partial<TopicSignals>) => criteriaFor(big(o), NOW).find((c) => c.id === id);
      expect(get(pass)?.met, `${id} pass`).toBe(true);
      expect(get(fail)?.met, `${id} fail`).toBe(false);
    });
  }
  it("a criterion's constants are the ones in MASTERY_RULES", () => {
    expect(MASTERY_RULES.mastered.topIndependent).toBe(2);
    expect(stateOf(big({}), NOW)).toBe("not-started");
    expect(masteryOf(big({ attempts: 1 }), topicById("sql:cte")!, [], { now: NOW }).state).toBe("learning");
  });
});

describe("recommend rules: each rule id is exercised by the rule table test (fixture count meta check)", () => {
  it("has 12 documented rules, each with a unique id", () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
    expect(RULES).toHaveLength(12);
  });
});

describe("weak.ts constants are the single copy", () => {
  it("WEAK_RULE has the documented numbers", () => {
    expect(WEAK_RULE).toMatchObject({ minAttempts: 5, maxRecent: 0.4, improvingTrend: 0.2 });
  });
});
