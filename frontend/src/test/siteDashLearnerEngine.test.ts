// The dashboard over the REAL engine (taxonomy, signals, mastery, due selector, recommendations): loaded the way the page loads
// it, fed saved-progress fixtures (new, mid, old data without events, with events, maximum size), then arranged by the view model.
// Also the cost of the model on the maximum-size history (the ms are printed; the budget is deliberately generous).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeLearnerModel } from "../site/lib/learning/index";
import { loadEngine } from "../site/lib/learning/engine";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import type { Progress } from "../site/lib/progress";
import type { SolveSession } from "../site/lib/solveSessions";
import type { QuestionSummary } from "../site/types";
import type { AttemptEvent } from "../site/lib/learning/contract";
import { assessmentRuns, domainBlocks, dueView, hasNoEvidence, improvements, repeatedMistakes, weakTopics } from "../site/lib/learnerView";

const index = JSON.parse(readFileSync(join(__dirname, "../../public/data/index.json"), "utf8")) as QuestionSummary[];
const NOW = new Date("2026-12-04T12:00:00.000Z");
const iso = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
const base = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: [] }) as Progress;

async function run(progress: Progress, sessions: SolveSession[] = []) {
  const engine = await loadEngine();
  const exercises = await loadExerciseIndex();
  return { exercises, model: computeLearnerModel(engine, { index, exercises, progress, pyStats: {}, sessions, now: NOW }) };
}

/** A learner who has worked on the first two SQL topics: some solved, some failing, errors recorded. */
function midProgress(withEvents: boolean): Progress {
  const p = base();
  const joinQs = index.filter((q) => q.topic === "left-join").slice(0, 4);
  const aggQs = index.filter((q) => q.topic === "aggregations").slice(0, 5);
  aggQs.forEach((q, i) => { p.questions[q.number] = { attempts: 1 + (i % 2), practiced: true, solvedAt: iso(10 + i), startedAt: iso(11 + i) } as never; });
  joinQs.forEach((q, i) => { p.questions[q.number] = { attempts: 4, practiced: true, startedAt: iso(3 + i), errorKinds: { "Wrong result": 3, "Ambiguous column": 1 } } as never; });
  p.activeDays = [iso(1).slice(0, 10), iso(2).slice(0, 10)];
  if (withEvents) {
    const ev: AttemptEvent[] = [];
    joinQs.forEach((q, i) => { for (let k = 0; k < 4; k++) ev.push({ id: `e${i}-${k}`, at: iso(3 + i - k * 0.1), ref: `sql:${q.number}`, t: "attempt", ok: false }); });
    aggQs.forEach((q, i) => ev.push({ id: `a${i}`, at: iso(10 + i), ref: `sql:${q.number}`, t: "attempt", ok: true }));
    p.events = ev;
  }
  return p;
}

describe("the real engine behind the dashboard", () => {
  it("new learner: every topic not started, no evidence, nothing weak, nothing due, no improvement", async () => {
    const { model } = await run(base());
    expect(model.ready).toBe(true);
    expect(model.failed).toBe(false);
    expect(model.models.length).toBe(model.topics.length);
    expect(model.models.every((m) => m.state === "not-started")).toBe(true);
    expect(hasNoEvidence(model.models)).toBe(true);
    expect(model.due).toEqual([]);
    expect(weakTopics(model.models, model.topics)).toEqual([]);
    expect(improvements(model.models, model.topics).comparable).toBe(0);
    expect(domainBlocks(model.models, model.topics).map((b) => [b.domain, b.total])).toEqual([["sql", 19], ["python", 7], ["pandas", 4], ["numpy", 1]]); // Phase 6 stage 5: lab topics (intended)
  });

  it("old saved data without events: loads, shows started topics with reasons, no trend", async () => {
    const p = midProgress(false);
    expect(p.events).toBeUndefined();
    const { model } = await run(p);
    const sql = domainBlocks(model.models, model.topics)[0];
    expect(sql.started).toBeGreaterThanOrEqual(2);
    for (const l of sql.lines.filter((x) => x.state !== "not-started")) expect(l.reason.length).toBeGreaterThan(5);
    expect(improvements(model.models, model.topics).rows).toEqual([]);
    // the failing LEFT JOIN topic is flagged with its own numbers
    const weak = weakTopics(model.models, model.topics);
    expect(weak.map((w) => w.topic)).toContain("sql:left-join");
  });

  it("reads a topic assessment run from assess events through the real catalogue", async () => {
    const p = midProgress(true);
    const [a, b] = index.filter((q) => q.topic === "left-join");
    const c = index.find((q) => q.topic === "aggregations")!;
    const at = iso(1);
    p.events = [...(p.events ?? []),
      { id: "as-t:1", at, ref: `sql:${a.number}`, t: "assess", ok: false, sid: "as-t" }, { id: "as-t:2", at, ref: `sql:${b.number}`, t: "assess", ok: false, sid: "as-t" },
      { id: "as-t:3", at, ref: `sql:${c.number}`, t: "assess", ok: true, sid: "as-t" }];
    const { model } = await run(p);
    const [r] = assessmentRuns(p.events, model.items, model.topics);
    expect(model.items.length).toBeGreaterThan(300);
    expect(r).toMatchObject({ sid: "as-t", correct: 1, passed: 1, total: 3, domains: ["sql"], weakest: { label: "LEFT JOIN", correct: 0, total: 2 } });
  });

  it("builds the catalogue once per compute: signals, recommend and the facade share one array", async () => {
    const topics = await import("../site/lib/learning/topics");
    const { model, exercises } = await run(midProgress(true));
    // The facade's `items` is the array the earlier steps of the same compute used; the same loader data gives the same array.
    expect(topics.catalogue(index as never, exercises as never)).toBe(model.items);
    expect(topics.catalogue(index as never, [...exercises] as never)).not.toBe(model.items); // different data: rebuilt
  });

  it("with events: same shape, and the model still computes", async () => {
    const { model } = await run(midProgress(true));
    expect(model.failed).toBe(false);
    expect(model.models.find((m) => m.topic === "sql:left-join")!.signals.attempts).toBeGreaterThanOrEqual(4);
    expect(domainBlocks(model.models, model.topics)[0].started).toBeGreaterThanOrEqual(2);
  });
});

describe("cost on the maximum-size history", () => {
  /** The cap-sized record of the audit's perf script: 150 questions, 170 exercises, 300 sessions, 400 active days, 150 revision items, 1000 events. */
  async function maximum() {
    const exercises = await loadExerciseIndex();
    const N = (n: number) => Array.from({ length: n }, (_, i) => i);
    const p = base();
    index.forEach((q, i) => { p.questions[q.number] = { attempts: 1 + (i % 5), practiced: true, solvedAt: i % 4 ? iso(i % 300) : undefined, startedAt: iso(i % 300), errorKinds: { "Wrong result": i % 3 }, hintLevel: i % 4, assisted: i % 5 === 0 } as never; });
    p.lessons = Object.fromEntries(exercises.filter((_, i) => i % 2).map((e) => [`py:${e.slug}`, iso(1)]));
    p.activeDays = N(400).map((i) => iso(i).slice(0, 10)).sort();
    p.revision = Object.fromEntries(index.map((q, i) => [`sql:${q.number}`, { due: iso(-(i % 10)).slice(0, 10), interval: 3, streak: i % 4, last: iso(1), history: N(20).map(() => ({ at: iso(1), ok: true })), stage: 1 }])) as never;
    p.events = N(1000).map((i) => ({ id: `ev${i}`, at: iso(i % 120), ref: i % 2 ? `sql:${index[i % index.length].number}` : `py:${exercises[i % exercises.length].slug}`, t: "attempt", ok: i % 3 !== 0 })) as AttemptEvent[];
    const sessions = N(300).map((i): SolveSession => ({ id: `s${i}`, kind: i % 2 ? "sql" : "python", ref: i % 2 ? `sql:${index[i % 150].number}` : `py:${exercises[i % exercises.length].slug}`, startedAt: iso(i), endedAt: iso(i), activeSec: 300, attempts: 2, executions: 3, hints: i % 3, status: i % 3 ? "solved" : "abandoned", difficulty: "Easy", topic: "x" }) as SolveSession);
    return { p, sessions, exercises };
  }

  it("computes the model and the view in well under a frame budget; prints the milliseconds", async () => {
    const { p, sessions, exercises } = await maximum();
    const engine = await loadEngine();
    const inputs = { index, exercises, progress: p, pyStats: {}, sessions, now: NOW };
    const reps = 20;
    const time = (f: () => unknown) => { f(); const a = performance.now(); for (let i = 0; i < reps; i++) f(); return (performance.now() - a) / reps; };
    let model = computeLearnerModel(engine, inputs);
    const t = {
      model: time(() => { model = computeLearnerModel(engine, inputs); }),
      view: time(() => { domainBlocks(model.models, model.topics); weakTopics(model.models, model.topics); improvements(model.models, model.topics); repeatedMistakes(model.models, model.topics); dueView(model.due, index, exercises); }),
    };
    // eslint-disable-next-line no-console
    console.log(`[perf] useLearnerModel compute (mastery + due + recommend), max history: ${t.model.toFixed(2)} ms; view model: ${t.view.toFixed(2)} ms; due ${model.due.length}, recs ${model.recommendations.length}, topics ${model.models.length}`);
    expect(model.failed).toBe(false);
    expect(t.model).toBeLessThan(200);
    expect(t.view).toBeLessThan(20);
  });
});
