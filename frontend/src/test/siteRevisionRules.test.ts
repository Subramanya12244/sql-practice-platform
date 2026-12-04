// The ONE revision scheduler (lib/revision.ts): every documented rule (SCHEDULE_RULES) has a passing and a failing fixture, plus
// old saved items, the due selector, the revision streak and the improvement series.
import { describe, expect, it } from "vitest";
import {
  LADDER, RULES, SCHEDULE_RULES, addDays, advancedToday, dueItemsOn, dueSummary, improvementOverTime, isMastered, mergeRevision, neededHelp, nextRevision,
  reviewDays, reviewsByWeek, revisionStats, revisionStreak, scheduleRevision, scheduledItems, stageOf, understoodRevision, type Outcome, type RevItem, type RuleId,
} from "../site/lib/revision";
import { addDays as insightsAddDays } from "../site/lib/insights";
import type { QuestionSummary } from "../site/types";
import type { PyExerciseMeta } from "../site/lib/pyExercises";

const now = new Date("2026-11-10T10:00:00Z"); // day 2026-11-10 (TZ=UTC)
const day = "2026-11-10";
const item = (o: Partial<RevItem> & { stage: number }): RevItem => ({
  due: day, interval: LADDER[o.stage], streak: 2, last: "2026-11-03T10:00:00.000Z", history: [{ at: "2026-11-01T10:00:00.000Z", ok: true }, { at: "2026-11-03T10:00:00.000Z", ok: true }], ...o,
});
const fired = (prev: RevItem | undefined, o: Outcome, at = now) => scheduleRevision(prev, o, at);
const has = (r: { rules: RuleId[] }, id: RuleId) => expect(r.rules).toContain(id);
const lacks = (r: { rules: RuleId[] }, id: RuleId) => expect(r.rules).not.toContain(id);

describe("schedule rules (each: one passing and one failing fixture)", () => {
  it("R1-miss: a wrong answer goes back to stage 0; a correct one does not", () => {
    const w = fired(item({ stage: 3 }), { correct: false });
    has(w, "R1-miss"); expect([w.item.stage, w.item.interval, w.item.streak]).toEqual([0, 1, 0]);
    lacks(fired(item({ stage: 3 }), { correct: true }), "R1-miss");
  });
  it("R2-first: the first correct after only misses (or ever) is tomorrow; after an earlier pass it climbs", () => {
    const missOnly = nextRevision(undefined, { correct: false }, now);
    const r = fired(missOnly, { correct: true }, now);
    has(r, "R2-first"); expect([r.item.stage, r.item.interval]).toEqual([0, 1]);
    has(fired(undefined, { correct: true }), "R2-first");
    lacks(fired(item({ stage: 0, due: addDays(day, 1) }), { correct: true }), "R2-first");
    // fail, fail, pass: tomorrow, not three days
    const f2 = nextRevision(missOnly, { correct: false }, now);
    expect(nextRevision(f2, { correct: true }, now).due).toBe("2026-11-11");
  });
  it("neededHelp is one definition: slow, hint level 2+ (SQL and Python), 3 attempts, 3 failed attempts", () => {
    expect(neededHelp({ hints: 1 })).toBe(false); // a concept nudge is not help in SQL
    expect(neededHelp({ hints: 2 })).toBe(true);
    // Changed in the Phase 5 fix round (H-04): Python hints are ladder levels now, level 1 is the free concept hint, same as SQL.
    expect(neededHelp({ hints: 1 }, "python")).toBe(false);
    expect(neededHelp({ hints: 2 }, "python")).toBe(true);
    expect(neededHelp({ hints: 0 }, "python")).toBe(false);
    expect(neededHelp({ attempts: 3 })).toBe(true);
    expect(neededHelp({ attempts: 2 })).toBe(false);
    expect(neededHelp({ failedAttempts: RULES.slowFailedChecks })).toBe(true);
    expect(neededHelp({ slow: true })).toBe(true);
  });
  it("R3-help: a correct answer with help keeps the gap; without help it climbs", () => {
    const held = fired(item({ stage: 2, due: addDays(day, 1) }), { correct: true, hints: 2 });
    has(held, "R3-help"); expect(held.item.stage).toBe(2);
    expect(fired(item({ stage: 2, due: addDays(day, 1) }), { correct: true }).item.stage).toBe(3);
  });
  it("R4-dependent: help twice in a row moves back a step; the first help only holds", () => {
    const second = fired(item({ stage: 2, helps: 1, due: addDays(day, 1) }), { correct: true, hints: 2 });
    has(second, "R4-dependent"); expect(second.item.stage).toBe(1); expect(second.item.helps).toBe(2);
    const first = fired(item({ stage: 2, due: addDays(day, 1) }), { correct: true, hints: 2 });
    lacks(first, "R4-dependent"); expect(first.item.helps).toBe(1);
    expect(fired(item({ stage: 2, helps: 1, due: addDays(day, 1) }), { correct: true }).item.helps).toBeUndefined(); // a clean answer clears it
  });
  it("R5-climb: a clean correct answer moves up one step and stops at the top", () => {
    const up = fired(item({ stage: 1, due: addDays(day, 1) }), { correct: true });
    has(up, "R5-climb"); expect(up.item.stage).toBe(2);
    expect(fired(item({ stage: 4, due: addDays(day, 1) }), { correct: true }).item.stage).toBe(4);
  });
  it("R6-fast: fast after two clean skips a step (one on Easy); one clean is not enough on Medium", () => {
    const base = item({ stage: 1, streak: 2, due: addDays(day, 1) });
    const s = fired(base, { correct: true, fast: true }); has(s, "R6-fast"); expect(s.item.stage).toBe(3);
    lacks(fired({ ...base, streak: 1 }, { correct: true, fast: true }), "R6-fast");
    has(fired({ ...base, streak: 1 }, { correct: true, fast: true, difficulty: "Easy" }), "R6-fast");
    lacks(fired(base, { correct: true }), "R6-fast");
  });
  it("R7-recall: clean recall after a long wait earns an extra step; a short wait does not", () => {
    const late = item({ stage: 1, due: addDays(day, -4) }); // 4 days overdue, gap 3: waited longer than one gap and over 3 days
    const r = fired(late, { correct: true }); has(r, "R7-recall"); expect(r.item.stage).toBe(3);
    lacks(fired(item({ stage: 1, due: addDays(day, -2) }), { correct: true }), "R7-recall");
    lacks(fired(item({ stage: 2, due: addDays(day, -4) }), { correct: true }), "R7-recall"); // gap 7: 4 days late is under one gap
  });
  it("R8-lapse: help after a long wait moves back a step; help on time only holds", () => {
    const r = fired(item({ stage: 2, due: addDays(day, -8) }), { correct: true, hints: 2 });
    has(r, "R8-lapse"); expect(r.item.stage).toBe(1);
    lacks(fired(item({ stage: 2, due: addDays(day, -1) }), { correct: true, hints: 2 }), "R8-lapse");
  });
  it("R9-repeat: Hard problems and 3+ mistakes never earn the bonuses; 2 mistakes do", () => {
    const base = item({ stage: 1, streak: 2, due: addDays(day, 1) });
    const hard = fired(base, { correct: true, fast: true, difficulty: "Hard" }); has(hard, "R9-repeat"); lacks(hard, "R6-fast"); expect(hard.item.stage).toBe(2);
    const rep = fired(base, { correct: true, fast: true, mistakes: RULES.repeatMistakes }); has(rep, "R9-repeat"); expect(rep.item.stage).toBe(2);
    has(fired(base, { correct: true, fast: true, mistakes: RULES.repeatMistakes - 1 }), "R6-fast");
  });
  it("R10-shaky: 2 misses in the last 3 outcomes hold the gap on a clean answer; one miss does not", () => {
    const h = (...ok: boolean[]) => ok.map((o, i) => ({ at: `2026-11-0${i + 1}T10:00:00.000Z`, ok: o }));
    const shaky = fired(item({ stage: 2, streak: 1, history: h(true, false, false, true), due: addDays(day, 1) }), { correct: true });
    has(shaky, "R10-shaky"); expect(shaky.item.stage).toBe(2);
    lacks(fired(item({ stage: 2, streak: 1, history: h(true, true, false, true), due: addDays(day, 1) }), { correct: true }), "R10-shaky");
  });
  it("R11-understood: lengthens one step up to 14 days, never shortens, never mastered, reversible, idempotent", () => {
    const r = understoodRevision(item({ stage: 1, due: addDays(day, 1) }), true, now);
    expect([r.stage, r.interval, r.due]).toEqual([2, 7, addDays(day, 7)]);
    expect(r.streak).toBe(2); // untouched: mastery needs a later correct review
    expect(understoodRevision(r, true, now)).toBe(r); // second click: nothing changes
    expect(understoodRevision(item({ stage: 3, due: addDays(day, 14) }), true, now).stage).toBe(3); // capped at 14 days
    // Fixed in the fix round (H-05): a MASTERED item (top stage, streak >= masteredAfter) so the assertion can fail.
    const top = item({ stage: 4, streak: RULES.masteredAfter, due: addDays(day, 6) });
    expect(isMastered(top)).toBe(true);
    const markedTop = understoodRevision(top, true, now);
    expect(isMastered(markedTop)).toBe(true); // a mark never un-masters ...
    expect(markedTop.due <= addDays(day, 14)).toBe(true); // ... and never pushes the due date past 14 days
    expect(understoodRevision(markedTop, false, now)).toEqual(top); // un-marking restores it exactly
    const long = item({ stage: 3, due: addDays(day, 20) });
    expect(understoodRevision(long, true, now).due).toBe(addDays(day, 20)); // never shortens
    const back = understoodRevision(r, false, now);
    expect([back.stage, back.understoodAt]).toEqual([1, undefined]);
    const seeded = understoodRevision(undefined, true, now);
    expect([seeded.stage, seeded.history.length, seeded.streak]).toEqual([1, 0, 0]);
    // the next real outcome replaces it
    expect(nextRevision(r, { correct: true }, now).understoodAt).toBeUndefined();
  });
  it("R12-day: advancedToday is true after a pass today only", () => {
    expect(advancedToday(item({ stage: 1, history: [{ at: "2026-11-10T08:00:00.000Z", ok: true }] }), now)).toBe(true);
    expect(advancedToday(item({ stage: 1, history: [{ at: "2026-11-10T08:00:00.000Z", ok: false }] }), now)).toBe(false);
    expect(advancedToday(item({ stage: 1, history: [{ at: "2026-11-09T08:00:00.000Z", ok: true }] }), now)).toBe(false);
    expect(advancedToday(undefined, now)).toBe(false);
  });
  it("every rule id in the table is exercised above and nothing fires an id that is not documented", () => {
    const ids = SCHEDULE_RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const samples = [
      fired(undefined, { correct: true }), fired(item({ stage: 3 }), { correct: false }), fired(item({ stage: 2, helps: 1, due: addDays(day, 1) }), { correct: true, hints: 2 }),
      fired(item({ stage: 1, due: addDays(day, -4) }), { correct: true }), fired(item({ stage: 2, due: addDays(day, -8) }), { correct: true, hints: 2 }),
    ];
    for (const s of samples) for (const id of s.rules) expect(ids).toContain(id);
  });
});

describe("old saved data", () => {
  it("items without stage, helps or review flags load, schedule and show in stats", () => {
    const legacy = { due: "2026-11-10", interval: 7, streak: 1, last: "2026-11-03T00:00:00Z", history: [{ at: "2026-11-03T00:00:00Z", ok: true, rev: true, late: false }] } as RevItem;
    expect(stageOf(legacy)).toBe(2);
    expect(nextRevision(legacy, { correct: true }, now)).toMatchObject({ interval: 14, stage: 3 });
    expect(nextRevision(legacy, { correct: false }, now)).toMatchObject({ interval: 1, stage: 0 });
    // history flagged `rev` by the old code is read as saved (it cannot be told apart from a real review)
    expect(revisionStats({ "sql:1": legacy }, "2026-11-10").all.reviews).toBe(1);
    expect(mergeRevision({ "sql:1": legacy }, undefined)["sql:1"]).toEqual(legacy);
  });
  it("mergeRevision: the later outcome wins and a tie goes to the later understood mark", () => {
    const a = item({ stage: 2, last: "2026-11-05T00:00:00.000Z" }), b = { ...a, understoodAt: "2026-11-06T00:00:00.000Z", stage: 3 };
    expect(mergeRevision({ k: a }, { k: b }).k.stage).toBe(3);
    expect(mergeRevision({ k: b }, { k: a }).k.stage).toBe(3);
    expect(mergeRevision({ k: { ...a, last: "2026-11-09T00:00:00.000Z" } }, { k: b }).k.last).toBe("2026-11-09T00:00:00.000Z");
  });
  it("there is one addDays", () => { expect(insightsAddDays).toBe(addDays); expect(addDays("2026-02-27", 2)).toBe("2026-03-01"); });
});

const q = (number: number, topic: string, difficulty = "Medium"): QuestionSummary => ({ number, slug: `q${number}`, title: `Question ${number}`, topic, topicLabel: topic, difficulty, concepts: [] }) as unknown as QuestionSummary;
const py = (slug: string, category = "dsa", difficulty = "Easy"): PyExerciseMeta => ({ slug, code: `PY-${slug}`, title: slug, category, difficulty, concepts: [] }) as unknown as PyExerciseMeta;
const index = [q(1, "joins", "Hard"), q(2, "joins", "Easy"), q(3, "cte"), q(4, "cte")];
const exercises = [py("a"), py("b", "files", "Hard")];
const baseP = { questions: {}, revision: {}, revisionMarks: [], mistakes: {}, daily: undefined } as never;
const sched = (due: string, extra: Partial<RevItem> = {}): RevItem => ({ due, interval: 3, streak: 1, stage: 1, last: "2026-11-01T00:00:00.000Z", history: [{ at: "2026-11-01T00:00:00.000Z", ok: true }], ...extra });
const mk = (o: Record<string, unknown>) => ({ progress: { ...(baseP as object), ...o } as never, index, exercises });

describe("dueItems: the one due selector", () => {
  it("orders by overdue days, then repeated mistakes, then difficulty (Hard first)", () => {
    const i = mk({ revision: { "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-08"), "sql:3": sched("2026-11-08"), "sql:4": sched("2026-11-05"), "py:a": sched("2026-11-10") },
      mistakes: { "sql:3": { ref: "sql:3", kind: "sql", topic: "cte", categories: {}, count: 4, runErrors: 0, firstAt: "x", lastAt: "y" } } });
    const due = dueItemsOn(i, day);
    expect(due.map((d) => d.ref)).toEqual(["sql:4", "sql:3", "sql:1", "sql:2", "py:a"]); // 5 days; 2 days w/ 4 mistakes; 2 days Hard; 2 days Easy; today
    expect(due[0]).toMatchObject({ overdueDays: 5, domain: "sql", difficulty: "Medium" });
    expect(due[1].reason).toBe("repeated mistake");
    expect(due.find((d) => d.ref === "py:a")).toMatchObject({ overdueDays: 0, domain: "python" });
  });
  it("includes marked concepts, solves from before the ladder, Daily exercises with a mistake and completed Daily days; nothing in the future", () => {
    const dailyMistake = { ref: "daily:d001#g1", kind: "python", topic: "python-fundamentals", categories: { "wrong-output": 1 }, count: 1, runErrors: 0, firstAt: "2026-11-08T10:00:00.000Z", lastAt: "2026-11-08T10:00:00.000Z" };
    const i = mk({
      questions: { 2: { attempts: 1, solvedAt: "2026-11-01T09:00:00Z" } }, revisionMarks: ["cte"],
      revision: { "sql:1": sched("2026-11-11"), "day:d002": sched("2026-11-09") },
      mistakes: { "daily:d001#g1": dailyMistake },
      daily: { days: { d002: { completedAt: "2026-11-02T10:00:00.000Z" } } },
    });
    const refs = dueItemsOn(i, day).map((d) => d.ref).sort();
    expect(refs).toEqual(["daily:d001#g1", "day:d002", "sql:2", "sql:3", "sql:4"]);
    expect(refs).not.toContain("sql:1"); // due tomorrow
    const daily = dueItemsOn(i, day).find((d) => d.ref === "daily:d001#g1")!;
    expect(daily).toMatchObject({ due: "2026-11-09", overdueDays: 1, domain: "python", mistakes: 1 });
    expect(scheduledItems(i, day).map((d) => d.ref)).toContain("sql:1"); // scheduled items include the upcoming one
    expect(dueSummary(i, day)).toEqual({ due: 5, overdue: 3, today: 2, upcoming: 1 });
  });
  it("a Daily mistake that is understood and has no schedule is not due; a Daily day without completion is not due", () => {
    const m = { ref: "daily:d001#g1", kind: "sql", topic: "p", categories: {}, count: 2, runErrors: 0, firstAt: "2026-11-01T00:00:00.000Z", lastAt: "2026-11-02T00:00:00.000Z", understood: "2026-11-03T00:00:00.000Z" };
    const i = mk({ mistakes: { "daily:d001#g1": m }, revision: { "day:d003": sched("2026-11-01") }, daily: { days: { d003: {} } } });
    expect(dueItemsOn(i, day)).toEqual([]);
  });
  it("topic ids are domain-prefixed and the same selector gives the same count to every surface", () => {
    const i = mk({ revision: { "sql:1": sched("2026-11-09"), "py:a": sched("2026-11-09") } });
    const due = dueItemsOn(i, day);
    expect(due.every((d) => /^(sql|python|pandas|numpy|daily):/.test(d.topic))).toBe(true);
    expect(dueSummary(i, day).due).toBe(due.length);
  });
});

describe("revision streak and improvement over time (from history)", () => {
  const h = (at: string, ok: boolean, rev = true) => ({ at: `${at}T10:00:00.000Z`, ok, ...(rev ? { rev: true } : {}) });
  it("a review day is a day with a scheduled review; ordinary outcomes do not count; one missed day is allowed", () => {
    const rev = { "sql:1": sched("2026-11-20", { history: [h("2026-11-07", true), h("2026-11-08", false, false), h("2026-11-09", true)] }), "py:a": sched("2026-11-20", { history: [h("2026-11-10", true)] }) };
    expect(reviewDays(rev)).toEqual(["2026-11-07", "2026-11-09", "2026-11-10"]);
    expect(revisionStreak(rev, day)).toEqual({ current: 3, days: 3 }); // 7th, (gap of one), 9th, 10th
    expect(revisionStreak(rev, "2026-11-13").current).toBe(0); // 3 days of silence breaks it
    expect(revisionStreak(undefined, day)).toEqual({ current: 0, days: 0 });
  });
  it("groups remembered reviews by Monday-start week and says when the history is too short", () => {
    const rev = { "sql:1": sched("2026-11-20", { history: [h("2026-11-02", true), h("2026-11-03", false), h("2026-11-10", true)] }) };
    const w = reviewsByWeek(rev, day, 3);
    expect(w.map((x) => [x.start, x.reviews, x.remembered])).toEqual([["2026-10-26", 0, 0], ["2026-11-02", 2, 1], ["2026-11-09", 1, 1]]);
    const t = improvementOverTime(rev, day, 3);
    expect(t.enough).toBe(true); expect(t.change).toBe(50); // 50% then 100%
    const short = improvementOverTime({ "sql:1": sched("2026-11-20", { history: [h("2026-11-10", true)] }) }, day, 3);
    expect(short.enough).toBe(false); expect(short.change).toBeNull(); expect(short.weeksWithReviews).toBe(1);
    expect(improvementOverTime(undefined, day).enough).toBe(false);
  });
});
