// @vitest-environment node
/**
 * Mastery and assessment against agent A's real taxonomy, signals and recommender (no doubles): a lesson view never counts, the
 * states follow real attempts, assessment events feed mastery, and a real run selects across SQL, Python, Pandas and NumPy.
 */
import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "../site/lib/learning/contract";
import { masteryModel } from "../site/lib/learning/masteryModel";
import { pickAssessmentItems, pickNextItem, poolFor, summariseAssessment } from "../site/lib/learning/assess";
import { TOPICS, catalogue } from "../site/lib/learning/topics";
import type { Progress } from "../site/lib/progress";
import type { PyExerciseMeta } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const NOW = new Date("2026-12-04T12:00:00Z");
const q = (number: number, topic: string, difficulty = "Easy"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: topic, difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }) as QuestionSummary;
const ex = (slug: string, o: Partial<PyExerciseMeta> = {}): PyExerciseMeta => ({ slug, title: slug, difficulty: "Easy", description: "", topic: "python-collections", minutes: 10, code: `PY-${slug}`, concepts: [], category: "fundamentals", skill: "", time: "", space: "", ...o }) as PyExerciseMeta;
const prog = (o: Partial<Progress> & { events?: AttemptEvent[] } = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, ...o }) as Progress;

const index = [q(1, "left-join"), q(2, "left-join", "Medium"), q(3, "left-join", "Hard"), q(4, "left-join"), q(5, "window-functions"), q(6, "aggregations")];
const exercises = [ex("p1"), ex("p2", { difficulty: "Medium" }), ex("pd1", { topic: "python-pandas", category: "etl", concepts: ["pandas merge", "left join"] }), ex("np1", { topic: "python-numpy", category: "processing", concepts: ["NumPy vectorisation"] })];
const model = (progress: Progress) => masteryModel({ index, exercises, progress, pyStats: {}, sessions: [], now: NOW });
const stateOf = (progress: Progress, topic = "sql:left-join") => model(progress).find((m) => m.topic === topic)!;
const solved = (extra = {}) => ({ attempts: 1, practiced: true, solvedAt: "2026-12-03T10:00:00Z", ...extra });
const assessEv = (i: number, ref: string, ok: boolean): AttemptEvent => ({ id: `as1:${i}`, at: `2026-12-03T10:0${i}:00Z`, ref, t: "assess", ok, sid: "as1" });

describe("lesson views never count (real signals)", () => {
  it("lessons, reads, bookmarks, a Daily theory tick and zero-attempt records leave every topic Not started", () => {
    const p = prog({
      lessons: { "lesson#3": "2026-12-01T00:00:00Z" } as never, read: { "sql-joins": "2026-12-01T00:00:00Z" }, bookmarks: ["q:1"] as never,
      questions: { 2: { attempts: 0 } as never },
      daily: { days: { d049: { theory: "2026-12-01" } } } as never,
    });
    const all = model(p);
    expect(all.length).toBe(TOPICS.length);
    expect(all.every((m) => m.state === "not-started")).toBe(true);
  });
});

describe("states follow real attempts", () => {
  it("none, then one failed attempt, then one solve, then two solves", () => {
    expect(stateOf(prog()).state).toBe("not-started");
    expect(stateOf(prog({ questions: { 1: { attempts: 1, practiced: true } as never } })).state).toBe("learning");
    expect(stateOf(prog({ questions: { 1: solved() } })).state).toBe("learning");
    expect(stateOf(prog({ questions: { 1: solved(), 2: solved() } })).state).toBe("practising");
  });
  it("every model has met criteria, a next target below mastered, and reasons with numbers", () => {
    for (const m of model(prog({ questions: { 1: solved(), 2: solved() } }))) {
      expect(m.reasons.length).toBeGreaterThan(0);
      expect(m.met.length).toBeGreaterThan(0);
      if (m.state !== "mastered") expect(m.toNext.length).toBeGreaterThan(0);
    }
    expect(stateOf(prog({ questions: { 1: solved(), 2: solved() } })).reasons[0]).toMatch(/Practising: 2 of 4 items solved/);
  });
  it("a Pandas exercise and a NumPy exercise are scored under their own topics", () => {
    const p = prog({ lessons: { "py:pd1": "2026-12-01T00:00:00Z", "py:np1": "2026-12-01T00:00:00Z" }, questions: {} });
    const m = model(p);
    expect(m.find((x) => x.topic === "pandas:merging")!.signals.solved).toBe(1);
    expect(m.find((x) => x.topic === "numpy:arrays")!.signals.solved).toBe(1);
  });
  it("assessment events are evidence: a topic with only an assessed item is Learning, not Not started", () => {
    const p = prog({ events: [assessEv(1, "sql:5", false)] });
    const m = stateOf(p, "sql:window-functions");
    expect(m.signals.assessed).toEqual({ attempts: 1, correct: 0 });
    expect(m.state).toBe("learning");
  });
});

describe("assessment engine on the real taxonomy", () => {
  const spec = { domains: ["sql", "python", "pandas", "numpy"] as ("sql" | "python" | "pandas" | "numpy")[], count: 6, minutes: null, progression: "fixed" as const };
  it("selects across all four domains, deterministically", () => {
    // 10 items exist in the fixture (6 SQL, 4 Python of which 1 Pandas and 1 NumPy): asking for all of them must return all of them.
    const a = pickAssessmentItems({ ...spec, count: 10 }, [], index, exercises, "seed");
    expect(a).toEqual(pickAssessmentItems({ ...spec, count: 10 }, [], index, exercises, "seed"));
    expect(new Set(a.map((i) => i.domain))).toEqual(new Set(["sql", "python", "pandas", "numpy"]));
    expect(a.length).toBe(10);
    expect(new Set(a.map((i) => i.ref)).size).toBe(a.length);
  });
  it("adaptive progression picks from the real pool and is bounded by it", () => {
    const s = { ...spec, progression: "adaptive" as const, domains: ["sql" as const], topics: ["sql:left-join"] };
    const pool = poolFor(s, catalogue(index, exercises));
    expect(pool).toHaveLength(4);
    expect(pickNextItem(s, model(prog()), pool, [], "Hard", "x")!.difficulty).toBe("Hard");
    expect(pickNextItem(s, model(prog()), pool, pool.filter((p) => p.difficulty === "Hard").map((p) => p.ref), "Hard", "x")!.difficulty).toBe("Medium");
  });
  it("summarises with the real recommender: only covered topics, evidence in every step", () => {
    const p = prog({ questions: { 1: solved() }, events: [assessEv(1, "sql:1", true), assessEv(2, "sql:2", false)] });
    const models = model(p);
    const items = [
      { ref: "sql:1", topic: "sql:left-join", difficulty: "Easy" as const, ok: true, sec: 30, hints: 0, explanation: null },
      { ref: "sql:2", topic: "sql:left-join", difficulty: "Medium" as const, ok: false, sec: 90, hints: 0, explanation: "Because." },
    ];
    const r = summariseAssessment(spec, items, models, { progress: p, due: [], now: NOW, index, exercises, id: "as1", at: NOW.toISOString() });
    expect(r.byTopic).toEqual([{ topic: "sql:left-join", correct: 1, total: 2 }]);
    expect(r.next.every((x) => x.topic === "sql:left-join" && x.why.length > 0 && x.rule.length > 0)).toBe(true);
  });
});
