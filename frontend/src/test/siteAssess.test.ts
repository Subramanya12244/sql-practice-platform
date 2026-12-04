// @vitest-environment node
/**
 * Assessment engine (agent D): selection (determinism, weak topics, unsolved first, domains and topics), difficulty progression,
 * summary, explanations, events. A's topics and recommend and F's appendEvent are doubles.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AssessmentItemResult, AssessmentSpec, AttemptEvent, Difficulty, ItemRef, TopicMastery } from "../site/lib/learning/contract";
import { AT, D, NOW, TOPIC_DOUBLES, recommendationDouble } from "./phase5Doubles";

vi.mock("../site/lib/learning/topics", async () => (await import("./phase5Doubles")).topicsDouble);
vi.mock("../site/lib/learning/recommend", () => ({ recommend: vi.fn() }));
vi.mock("../site/lib/learning/events", () => ({ appendEvent: vi.fn((e: object) => ({ ...e, at: "2026-12-04T12:00:00.000Z" })) }));

import {
  ASSESS_RULES, assessmentHistory, assessmentTotals, clampCount, explanationFor, fixedPlan, newAssessmentId, nextDifficulty, pickAssessmentItems, pickNextItem,
  poolFor, recordAssessmentItem, startDifficulty, summariseAssessment,
} from "../site/lib/learning/assess";
import { masteryOf } from "../site/lib/learning/masteryModel";
import { recommend } from "../site/lib/learning/recommend";
import { appendEvent } from "../site/lib/learning/events";
import { catalogue } from "../site/lib/learning/topics";

// topicSignals is replaced; the constants (SIGNAL_RULES) stay real, because the mastery model prints them in its criterion text.
vi.mock("../site/lib/learning/signals", async (orig) => ({ ...(await orig<typeof import("../site/lib/learning/signals")>()), topicSignals: vi.fn() }));

// SQL: joins 6 (2E 2M 2H), aggregation 6 (2E 2M 2H), basics 3 (3E). Python: dictionaries 3, pandas 2, numpy 2.
const sql = (n: number, topic: string, difficulty: Difficulty) => ({ number: n, topic, difficulty, concepts: [] as string[] });
const INDEX = [
  sql(1, "joins", "Easy"), sql(2, "joins", "Easy"), sql(3, "joins", "Medium"), sql(4, "joins", "Medium"), sql(5, "joins", "Hard"), sql(6, "joins", "Hard"),
  sql(11, "aggregation", "Easy"), sql(12, "aggregation", "Easy"), sql(13, "aggregation", "Medium"), sql(14, "aggregation", "Medium"), sql(15, "aggregation", "Hard"), sql(16, "aggregation", "Hard"),
  sql(21, "basics", "Easy"), sql(22, "basics", "Easy"), sql(23, "basics", "Easy"),
];
const ex = (slug: string, difficulty: Difficulty, concepts: string[] = []) => ({ slug, title: slug, difficulty, concepts });
const EXERCISES = [ex("d1", "Easy"), ex("d2", "Medium"), ex("d3", "Hard"), ex("p1", "Easy", ["pandas"]), ex("p2", "Medium", ["pandas"]), ex("n1", "Easy", ["numpy"]), ex("n2", "Hard", ["numpy"])];
const CAT = catalogue(INDEX, EXERCISES);

const spec = (over: Partial<AssessmentSpec> = {}): AssessmentSpec => ({ domains: ["sql", "python", "pandas", "numpy"], count: 6, minutes: null, progression: "fixed", ...over });
const modelOf = (topic: string, kind: keyof typeof AT) => {
  const s = { ...AT[kind](), topic };
  return masteryOf(s, TOPIC_DOUBLES.find((t) => t.id === topic)!, [s], { now: NOW });
};
const refs = (items: ItemRef[]) => items.map((i) => i.ref);

describe("nextDifficulty: step up after a clean pass, hold after a hinted pass, step down after a miss", () => {
  it.each([
    ["Easy", true, 0, "Medium"], ["Medium", true, 0, "Hard"], ["Hard", true, 0, "Hard"],
    ["Easy", true, 2, "Easy"], ["Medium", true, 1, "Medium"], ["Hard", true, 3, "Hard"],
    ["Easy", false, 0, "Easy"], ["Medium", false, 0, "Easy"], ["Hard", false, 0, "Medium"],
    ["Hard", false, 2, "Medium"],
  ] as [Difficulty, boolean, number, Difficulty][])("%s ok=%s hints=%i -> %s", (prev, ok, hints, want) => {
    expect(nextDifficulty(prev, ok, hints)).toBe(want);
  });
});

describe("startDifficulty", () => {
  it("no models or no evidence starts Easy", () => {
    expect(startDifficulty([], ["sql:joins"])).toBe("Easy");
    expect(startDifficulty([modelOf("sql:joins", "learning")], ["sql:joins"])).toBe("Easy");
  });
  it("the median state decides: practising or improving Medium, proficient or mastered Hard", () => {
    expect(startDifficulty([modelOf("sql:joins", "practising")], ["sql:joins"])).toBe("Medium");
    expect(startDifficulty([modelOf("sql:joins", "improving")], ["sql:joins"])).toBe("Medium");
    expect(startDifficulty([modelOf("sql:joins", "proficient")], ["sql:joins"])).toBe("Hard");
    expect(startDifficulty([modelOf("sql:joins", "mastered"), modelOf("sql:basics", "learning"), modelOf("sql:aggregation", "proficient")], ["sql:joins", "sql:basics", "sql:aggregation"])).toBe("Hard");
  });
  it("only topics in scope count", () => {
    expect(startDifficulty([modelOf("sql:joins", "mastered"), modelOf("sql:basics", "learning")], ["sql:basics"])).toBe("Easy");
  });
});

describe("fixedPlan", () => {
  const all = { Easy: 9, Medium: 9, Hard: 9 };
  it("uses the 40/40/20 mix with largest remainder", () => {
    expect(fixedPlan(5, all)).toEqual(["Easy", "Easy", "Medium", "Medium", "Hard"]);
    expect(fixedPlan(10, all).filter((d) => d === "Hard").length).toBe(2);
    expect(fixedPlan(3, all)).toEqual(["Easy", "Medium", "Hard"]);
    expect(fixedPlan(8, all)).toHaveLength(8);
  });
  it("gives the slots of a missing level to the nearest level the pool has", () => {
    expect(fixedPlan(5, { Easy: 9, Medium: 9, Hard: 0 })).toEqual(["Easy", "Easy", "Medium", "Medium", "Medium"]);
    expect(fixedPlan(5, { Easy: 0, Medium: 0, Hard: 4 })).toEqual(["Hard", "Hard", "Hard", "Hard", "Hard"]);
    expect(fixedPlan(5, { Easy: 0, Medium: 0, Hard: 0 })).toEqual([]);
  });
});

describe("pickAssessmentItems", () => {
  it("is deterministic per seed and differs across seeds", () => {
    const a = refs(pickAssessmentItems(spec(), [], INDEX, EXERCISES, "seed-1"));
    expect(refs(pickAssessmentItems(spec(), [], INDEX, EXERCISES, "seed-1"))).toEqual(a);
    const others = new Set(["seed-2", "seed-3", "seed-4", "seed-5"].map((s) => refs(pickAssessmentItems(spec(), [], INDEX, EXERCISES, s)).join()));
    expect(others.size).toBeGreaterThan(1);
  });
  it("returns the asked count, no duplicates, and only refs from the pool", () => {
    const items = pickAssessmentItems(spec({ count: 10 }), [], INDEX, EXERCISES, "x");
    expect(items).toHaveLength(10);
    expect(new Set(refs(items)).size).toBe(10);
    expect(refs(items).every((r) => CAT.some((c) => c.ref === r))).toBe(true);
  });
  it("clamps the count to the pool and to the maximum, and returns [] for an empty pool", () => {
    expect(pickAssessmentItems(spec({ count: 50, domains: ["numpy"] }), [], INDEX, EXERCISES, "x")).toHaveLength(2);
    expect(pickAssessmentItems(spec({ count: 99 }), [], INDEX, EXERCISES, "x").length).toBeLessThanOrEqual(ASSESS_RULES.maxCount);
    expect(pickAssessmentItems(spec({ domains: [] }), [], INDEX, EXERCISES, "x")).toEqual([]);
    expect(clampCount(0)).toBe(1);
    expect(clampCount(NaN)).toBe(ASSESS_RULES.minCount);
  });
  it("filters by domain and by topic; SQL, Python, Pandas and NumPy items mix", () => {
    expect(pickAssessmentItems(spec({ domains: ["sql"], count: 8 }), [], INDEX, EXERCISES, "x").every((i) => i.domain === "sql")).toBe(true);
    expect(pickAssessmentItems(spec({ topics: ["sql:joins"], count: 6 }), [], INDEX, EXERCISES, "x").every((i) => i.topic === "sql:joins")).toBe(true);
    expect(poolFor(spec({ domains: ["pandas", "numpy"] }), CAT).map((i) => i.domain).sort()).toEqual(["numpy", "numpy", "pandas", "pandas"]);
    const mixed = pickAssessmentItems(spec({ count: 20 }), [], INDEX, EXERCISES, "x");
    expect(new Set(mixed.map((i) => i.domain))).toEqual(new Set(["sql", "python", "pandas", "numpy"]));
  });
  it("a fixed run is a ramp: Easy first, then Medium, then Hard", () => {
    const items = pickAssessmentItems(spec({ count: 5 }), [], INDEX, EXERCISES, "ramp");
    const ranks = items.map((i) => D.indexOf(i.difficulty));
    expect(ranks).toEqual([...ranks].sort());
    expect(items.filter((i) => i.difficulty === "Hard")).toHaveLength(1);
  });
  it("prefers unsolved items inside a topic", () => {
    const solved = new Set(["sql:1", "sql:2", "sql:3", "sql:4", "sql:5"]);
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const items = pickAssessmentItems(spec({ domains: ["sql"], topics: ["sql:joins"], count: 1 }), [], INDEX, EXERCISES, seed, { solved });
      expect(refs(items)).toEqual(["sql:6"]);
    }
  });
  it("falls back to solved items when the topic has no unsolved item", () => {
    const solved = new Set(CAT.map((c) => c.ref));
    expect(pickAssessmentItems(spec({ domains: ["sql"], topics: ["sql:basics"], count: 3 }), [], INDEX, EXERCISES, "z", { solved })).toHaveLength(3);
  });
  it("adaptive runs draw weak topics more often than strong ones; fixed runs do not", () => {
    const models = [modelOf("sql:joins", "learning"), modelOf("sql:aggregation", "mastered")];
    const count = (progression: "adaptive" | "fixed") => {
      let joins = 0;
      for (let i = 0; i < 200; i++) {
        const [first] = pickAssessmentItems(spec({ domains: ["sql"], topics: ["sql:joins", "sql:aggregation"], count: 1, progression }), models, INDEX, EXERCISES, `s${i}`);
        if (first.topic === "sql:joins") joins += 1;
      }
      return joins;
    };
    expect(count("adaptive")).toBeGreaterThan(140); // weight 4 of 5
    const fixed = count("fixed");
    expect(fixed).toBeGreaterThan(70);
    expect(fixed).toBeLessThan(130);
  });
  it("spreads a run over topics", () => {
    let total = 0;
    for (let i = 0; i < 40; i++) total += new Set(pickAssessmentItems(spec({ count: 5 }), [], INDEX, EXERCISES, `sp${i}`).map((it) => it.topic)).size;
    expect(total / 40).toBeGreaterThan(3.5);
  });
  it("an adaptive run plans its first item at the start difficulty", () => {
    const hard = [modelOf("sql:joins", "proficient")];
    const first = pickAssessmentItems(spec({ domains: ["sql"], topics: ["sql:joins"], count: 4, progression: "adaptive" }), hard, INDEX, EXERCISES, "s")[0];
    expect(first.difficulty).toBe("Hard");
    const easy = pickAssessmentItems(spec({ domains: ["sql"], topics: ["sql:joins"], count: 4, progression: "adaptive" }), [], INDEX, EXERCISES, "s")[0];
    expect(easy.difficulty).toBe("Easy");
  });
});

describe("pickNextItem and adaptive progression", () => {
  const pool = poolFor(spec({ domains: ["sql"], topics: ["sql:joins"], progression: "adaptive" }), CAT);
  const s = spec({ domains: ["sql"], topics: ["sql:joins"], progression: "adaptive" });
  it("returns the target difficulty when the pool has it, never a used ref, and is repeatable", () => {
    const a = pickNextItem(s, [], pool, [], "Medium", "seed")!;
    expect(a.difficulty).toBe("Medium");
    expect(pickNextItem(s, [], pool, [], "Medium", "seed")).toEqual(a);
    const b = pickNextItem(s, [], pool, [a.ref], "Medium", "seed")!;
    expect(b.ref).not.toBe(a.ref);
    expect(b.difficulty).toBe("Medium");
  });
  it("honours the target difficulty whenever any topic has it, even if the drawn topic would not", () => {
    // sql:basics has only Easy; joins and aggregation have all levels. A Hard target must never return an Easy basics item.
    const mixed = poolFor(spec({ domains: ["sql"], topics: ["sql:basics", "sql:joins", "sql:aggregation"], progression: "adaptive" }), CAT);
    for (let i = 0; i < 60; i++) expect(pickNextItem(s, [], mixed, [], "Hard", `h${i}`)!.difficulty).toBe("Hard");
    for (let i = 0; i < 60; i++) expect(pickNextItem(s, [], mixed, [], "Easy", `e${i}`)!.difficulty).toBe("Easy");
  });
  it("is bounded by what the topic has: nearest level when the target is exhausted", () => {
    const used = pool.filter((p) => p.difficulty === "Hard").map((p) => p.ref);
    expect(pickNextItem(s, [], pool, used, "Hard", "seed")!.difficulty).toBe("Medium");
    expect(pickNextItem(s, [], pool, pool.map((p) => p.ref), "Hard", "seed")).toBeNull();
  });
  it("walks the ladder: clean passes climb, a miss steps back, hinted passes hold", () => {
    let d: Difficulty = "Easy";
    const used: string[] = [];
    const seen: Difficulty[] = [];
    for (const [ok, hints] of [[true, 0], [true, 0], [false, 0], [true, 1]] as [boolean, number][]) {
      const it = pickNextItem(s, [], pool, used, d, "walk")!;
      used.push(it.ref);
      seen.push(it.difficulty);
      d = nextDifficulty(it.difficulty, ok, hints);
    }
    expect(seen).toEqual(["Easy", "Medium", "Hard", "Medium"]);
    expect(d).toBe("Medium"); // the hinted pass held the level
  });
});

const item = (over: Partial<AssessmentItemResult> = {}): AssessmentItemResult => ({ ref: "sql:1", topic: "sql:joins", difficulty: "Easy", ok: true, sec: 60, hints: 0, explanation: null, ...over });

describe("summariseAssessment", () => {
  const items = [
    item({ ref: "sql:1" }),
    item({ ref: "sql:3", difficulty: "Medium", ok: false, explanation: "Join on the key." }),
    item({ ref: "sql:11", topic: "sql:aggregation", ok: true }),
    item({ ref: "py:d1", topic: "python:dictionaries", ok: false, sec: null }),
    item({ ref: "py:d2", topic: "python:dictionaries", ok: false, sec: 30 }),
  ];
  beforeEach(() => vi.mocked(recommend).mockReset());
  it("counts per topic, weakest first, with deterministic order", () => {
    const r = summariseAssessment(spec(), items, [], { id: "as-1", at: "2026-12-04T12:00:00.000Z" });
    expect(r.byTopic).toEqual([
      { topic: "python:dictionaries", correct: 0, total: 2 },
      { topic: "sql:joins", correct: 1, total: 2 },
      { topic: "sql:aggregation", correct: 1, total: 1 },
    ]);
    expect(r.id).toBe("as-1");
    expect(r.items).toBe(items);
    expect(assessmentTotals(items)).toEqual({ correct: 2, passed: 2, retried: 0, total: 5, clean: 2, assisted: 0 });
  });
  it("keeps the explanation of an incorrect item and null where there is none", () => {
    const r = summariseAssessment(spec(), items, []);
    expect(r.items.filter((i) => !i.ok).map((i) => i.explanation)).toEqual(["Join on the key.", null, null]);
  });
  it("next steps come from recommend, limited to the topics of this run, and are empty without context", () => {
    vi.mocked(recommend).mockReturnValue(recommendationDouble(["sql:joins", "pandas:groupby", "python:dictionaries"]));
    const models = [modelOf("sql:joins", "practising"), modelOf("python:dictionaries", "learning"), modelOf("pandas:groupby", "learning")];
    expect(summariseAssessment(spec(), items, models).next).toEqual([]);
    expect(recommend).not.toHaveBeenCalled();
    const r = summariseAssessment(spec(), items, models, { progress: {} as never, due: [], now: NOW });
    expect(r.next.map((x) => x.topic)).toEqual(["sql:joins", "python:dictionaries"]);
    const args = vi.mocked(recommend).mock.calls[0][0];
    expect(args.models.map((m: TopicMastery) => m.topic).sort()).toEqual(["python:dictionaries", "sql:joins"]);
    expect(args.limit).toBe(ASSESS_RULES.nextLimit);
  });
  it("an empty run summarises to nothing and calls nothing", () => {
    const r = summariseAssessment(spec(), [], [], { progress: {} as never });
    expect([r.byTopic, r.next]).toEqual([[], []]);
    expect(recommend).not.toHaveBeenCalled();
  });
  it("the default id is stable for the same items and time", () => {
    const a = summariseAssessment(spec(), items, [], { at: "2026-12-04T12:00:00.000Z" }).id;
    expect(summariseAssessment(spec(), items, [], { at: "2026-12-04T12:00:00.000Z" }).id).toBe(a);
    expect(summariseAssessment(spec(), items, [], { at: "2026-12-05T12:00:00.000Z" }).id).not.toBe(a);
  });
});

describe("explanationFor never invents", () => {
  it("prefers explanation, then approach, then why, trimmed", () => {
    expect(explanationFor({ explanation: " E ", approach: "A", why: "W" })).toBe("E");
    expect(explanationFor({ explanation: "", approach: " A ", why: "W" })).toBe("A");
    expect(explanationFor({ explanation: null, approach: "  ", why: "W" })).toBe("W");
  });
  it("is null when the item has nothing", () => {
    expect(explanationFor({})).toBeNull();
    expect(explanationFor(null)).toBeNull();
    expect(explanationFor({ explanation: "   ", approach: "", why: undefined })).toBeNull();
  });
});

describe("events: the only store", () => {
  beforeEach(() => vi.mocked(appendEvent).mockClear());
  it("stores one assess event per item with a deterministic id", () => {
    const sid = newAssessmentId(1_800_000_000_000);
    expect(sid).toBe(`as-${(1_800_000_000_000).toString(36)}`);
    recordAssessmentItem(sid, item({ ref: "py:d1", ok: false, sec: 41.6, hints: 0 }), 3);
    expect(vi.mocked(appendEvent).mock.calls[0][0]).toEqual({ id: `${sid}:py:d1`, t: "assess", ref: "py:d1", ok: false, sid, sec: 42, n: 3 });
  });
  it("records the hint stage only when a hint was used, and omits an unknown time", () => {
    recordAssessmentItem("as-1", item({ hints: 9, sec: null }));
    expect(vi.mocked(appendEvent).mock.calls[0][0]).toEqual({ id: "as-1:sql:1", t: "assess", ref: "sql:1", ok: true, sid: "as-1", lvl: 4 });
  });
  it("history groups assess events by run, newest first, and ignores other events", () => {
    const e = (id: string, sid: string | undefined, ok: boolean, at: string, t: AttemptEvent["t"] = "assess"): AttemptEvent => ({ id, at, ref: `sql:${id}`, t, ok, sid });
    const rows = assessmentHistory([
      e("1", "as-a", true, "2026-12-01T10:00:00Z"), e("2", "as-a", false, "2026-12-01T10:05:00Z"), e("3", "as-b", true, "2026-12-03T09:00:00Z"),
      e("4", undefined, true, "2026-12-03T09:00:00Z"), e("5", "as-a", true, "2026-12-03T09:00:00Z", "attempt"),
    ]);
    expect(rows.map((r) => [r.sid, r.correct, r.total])).toEqual([["as-b", 1, 1], ["as-a", 1, 2]]);
    expect(rows[1].at).toBe("2026-12-01T10:05:00Z");
    expect(assessmentHistory(undefined)).toEqual([]);
    expect(assessmentHistory(Array.from({ length: 10 }, (_, i) => e(String(i), `as-${i}`, true, `2026-12-0${(i % 9) + 1}T10:00:00Z`)), 3)).toHaveLength(3);
  });
});

