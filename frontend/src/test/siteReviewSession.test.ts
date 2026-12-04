// Revision session logic (lib/revisionSession.ts): queue order, topic and kind scope, retry rules and the summary.
import { describe, expect, it } from "vitest";
import {
  SESSION_SIZE, advance, currentItem, describeItem, isFinished, itemFromRef, markUnderstood, recordResult, sessionQueue, showAnswer, skipItem, startSession, summarise, topicOptions,
} from "../site/lib/revisionSession";
import { dueItemsOn, type RevItem } from "../site/lib/revision";
import type { QuestionSummary } from "../site/types";
import type { PyExerciseMeta } from "../site/lib/pyExercises";

const day = "2026-11-10";
const q = (number: number, topic: string, label: string, difficulty = "Medium"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: label, difficulty, concepts: [] }) as unknown as QuestionSummary;
const py = (slug: string, category = "dsa", difficulty = "Easy"): PyExerciseMeta => ({ slug, code: `PY-${slug}`, title: `Py ${slug}`, category, difficulty, concepts: [] }) as unknown as PyExerciseMeta;
const index = [q(1, "joins", "Joins", "Hard"), q(2, "joins", "Joins", "Easy"), q(3, "cte", "CTEs"), q(4, "cte", "CTEs")];
const exercises = [py("a"), py("b", "files", "Hard")];
const meta = { index, exercises };
const sched = (due: string, extra: Partial<RevItem> = {}): RevItem => ({ due, interval: 3, streak: 1, stage: 1, last: "2026-11-01T00:00:00.000Z", history: [{ at: "2026-11-01T00:00:00.000Z", ok: true }], ...extra });
const progress = (revision: Record<string, RevItem>, extra: Record<string, unknown> = {}) => ({ questions: {}, revision, revisionMarks: [], mistakes: {}, ...extra }) as never;
const inputs = (revision: Record<string, RevItem>, extra = {}) => ({ progress: progress(revision, extra), index, exercises });

describe("building a session", () => {
  const rev = { "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-08"), "sql:3": sched("2026-11-09"), "py:a": sched("2026-11-10"), "sql:4": sched("2026-11-20") };
  it("from the due queue: most overdue first, then harder problems; not-yet-due problems stay out", () => {
    const { items, total } = sessionQueue(inputs(rev), meta, day);
    expect(items.map((i) => i.ref)).toEqual(["sql:1", "sql:2", "sql:3", "py:a"]); // Q1 Hard before Q2 Easy at equal lateness
    expect(total).toBe(4);
    expect(items[0]).toMatchObject({ title: "Q1 Question 1", path: "/questions/q1", topicLabel: "Joins", kind: "sql", overdueDays: 2 });
    expect(items[3]).toMatchObject({ kind: "python", path: "/practice/python/a", title: "PY-a Py a" });
  });
  it("repeated mistakes come before harder problems at equal lateness", () => {
    const m = { "sql:2": { ref: "sql:2", kind: "sql", topic: "joins", categories: {}, count: 5, runErrors: 0, firstAt: "a", lastAt: "b" } };
    expect(sessionQueue(inputs(rev, { mistakes: m }), meta, day).items.map((i) => i.ref).slice(0, 2)).toEqual(["sql:2", "sql:1"]);
  });
  it("a topic session lists what is due first, then what is scheduled soonest, and includes the upcoming ones", () => {
    const joins = sessionQueue(inputs(rev), meta, day, { topic: "sql:joins" });
    expect(joins.items.map((i) => i.ref)).toEqual(["sql:1", "sql:2"]);
    const cte = sessionQueue(inputs(rev), meta, day, { topic: "sql:cte" });
    expect(cte.items.map((i) => i.ref)).toEqual(["sql:3", "sql:4"]); // sql:4 is due on the 20th and comes after
  });
  it("kind filter, the size cap and unknown problems", () => {
    expect(sessionQueue(inputs(rev), meta, day, { kind: "python" }).items.map((i) => i.ref)).toEqual(["py:a"]);
    const many: Record<string, RevItem> = {};
    const idx = Array.from({ length: 15 }, (_, i) => q(100 + i, "joins", "Joins"));
    for (const x of idx) many[`sql:${x.number}`] = sched("2026-11-09");
    const big = sessionQueue({ progress: progress(many), index: idx, exercises: [] }, { index: idx, exercises: [] }, day);
    expect(big.items).toHaveLength(SESSION_SIZE); expect(big.total).toBe(15);
    expect(describeItem({ ref: "sql:999", topic: "sql:x", domain: "sql", difficulty: "Easy", due: day, overdueDays: 0, reason: "r", mistakes: 0 }, meta)).toBeNull();
  });
  it("Daily exercises and lessons are included and have a lesson link", () => {
    const m = { "daily:d001#g1": { ref: "daily:d001#g1", kind: "python", topic: "python-fundamentals", categories: {}, count: 2, runErrors: 0, firstAt: "2026-11-08T00:00:00.000Z", lastAt: "2026-11-08T00:00:00.000Z" } };
    const i = inputs({ "day:d002": sched("2026-11-09") }, { mistakes: m, daily: { days: { d002: { completedAt: "2026-11-02T00:00:00.000Z" } } } });
    const items = sessionQueue(i, meta, day).items;
    expect(items.map((x) => [x.ref, x.kind]).sort()).toEqual([["daily:d001#g1", "daily"], ["day:d002", "day"]]);
    expect(items.every((x) => x.path.startsWith("/daily"))).toBe(true);
    expect(sessionQueue(i, meta, day, { kind: "daily" }).items).toHaveLength(2);
    expect(sessionQueue(i, meta, day, { kind: "sql" }).items).toHaveLength(0);
  });
  it("topic options list due and scheduled counts; itemFromRef builds a one-item session for an unscheduled problem", () => {
    expect(topicOptions(inputs(rev), meta, day).map((t) => [t.label, t.due, t.scheduled])).toEqual([["Joins", 2, 2], ["CTEs", 1, 2], ["Data structures", 1, 1]]);
    const one = itemFromRef("sql:3", meta, 2, day)!;
    expect(one).toMatchObject({ ref: "sql:3", mistakes: 2, topic: "sql:cte", reason: "retry from the notebook" });
    expect(itemFromRef("sql:404", meta, 0, day)).toBeNull();
    expect(dueItemsOn(inputs({}), day)).toEqual([]);
  });
});

describe("running a session", () => {
  const items = sessionQueue(inputs({ "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-08"), "py:a": sched("2026-11-09") }), meta, day).items;
  it("only the first result of an item changes the schedule; a retry is an attempt, not a second review", () => {
    let s = startSession(items, {}, new Date(`${day}T10:00:00Z`));
    const a = recordResult(s, "sql:1", false); s = a.session;
    expect(a.first).toBe(true);
    const b = recordResult(s, "sql:1", false); s = b.session; // retry, wrong again
    expect(b.first).toBe(false);
    const c = recordResult(s, "sql:1", true); s = c.session; // retry, correct
    expect(c.first).toBe(false);
    expect(s.steps["sql:1"]).toMatchObject({ attempts: 3, outcome: "missed", retryOk: true });
  });
  it("a correct first try is remembered and later submits only count attempts", () => {
    const { session: s1, first } = recordResult(startSession(items), "sql:2", true);
    expect(first).toBe(true);
    const { session: s2 } = recordResult(s1, "sql:2", false);
    expect(s2.steps["sql:2"]).toMatchObject({ outcome: "remembered", attempts: 2 });
    expect(s2.steps["sql:2"].retryOk).toBeUndefined();
  });
  it("looking at the answer first is a miss with no graded attempt, and a later pass is not counted as fixed", () => {
    let s = startSession(items);
    s = recordResult(s, "sql:1", false, { answerShown: true }).session;
    expect(s.steps["sql:1"]).toMatchObject({ outcome: "missed", attempts: 0, answerShown: true });
    s = recordResult(s, "sql:1", true).session;
    expect(s.steps["sql:1"].retryOk).toBeUndefined();
    // answer opened after a miss also removes a retry credit
    let t = recordResult(startSession(items), "sql:2", false).session;
    t = recordResult(t, "sql:2", true).session;
    expect(t.steps["sql:2"].retryOk).toBe(true);
    expect(showAnswer(t, "sql:2").steps["sql:2"].retryOk).toBe(false);
  });
  it("skip, understood, advance and finish", () => {
    let s = startSession(items);
    expect(currentItem(s)?.ref).toBe("sql:1");
    s = advance(skipItem(s, "sql:1"));
    s = markUnderstood(recordResult(s, "sql:2", false).session, "sql:2");
    s = advance(s);
    s = advance(recordResult(s, "py:a", true).session);
    expect(isFinished(s)).toBe(true);
    expect(currentItem(s)).toBeNull();
    expect(advance(s).cursor).toBe(3);
  });
});

describe("the summary is counted from what happened", () => {
  const items = sessionQueue(inputs({ "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-08"), "sql:3": sched("2026-11-09"), "py:a": sched("2026-11-09") }), meta, day).items;
  it("counts remembered, missed, fixed on retry, still to work on, understood, skipped and the next review", () => {
    let s = startSession(items);
    s = recordResult(s, "sql:1", true).session;                                     // remembered
    s = recordResult(recordResult(s, "sql:2", false).session, "sql:2", true).session; // missed, fixed on retry
    s = recordResult(s, "sql:3", false).session;                                    // missed, not fixed
    s = markUnderstood(s, "sql:3");
    s = skipItem(s, "py:a");
    const sum = summarise(s, { "sql:1": sched("2026-11-13"), "sql:2": sched("2026-11-11"), "sql:3": sched("2026-11-11") });
    expect(sum).toMatchObject({ total: 4, reviewed: 3, remembered: 1, missed: 2, fixedOnRetry: 1, stillMissed: 1, understood: 1, skipped: 1, attempts: 4, nextReview: "2026-11-11" });
    expect(sum.byTopic.map((t) => [t.label, t.remembered, t.reviewed])).toEqual([["Joins", 1, 2], ["CTEs", 0, 1]]);
  });
  it("with nothing reviewed it claims nothing", () => {
    const sum = summarise(startSession(items));
    expect(sum).toMatchObject({ reviewed: 0, remembered: 0, missed: 0, attempts: 0, nextReview: null, byTopic: [] });
    expect(summarise(skipItem(startSession(items), "sql:1")).skipped).toBe(1);
  });
});
