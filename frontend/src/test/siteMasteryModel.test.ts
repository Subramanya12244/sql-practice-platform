// @vitest-environment node
/**
 * Mastery model (agent D): every state transition with numbers, minimum evidence, small-topic caps, staleness, determinism,
 * the rule table versus the doc. Agent A's modules are replaced by doubles (phase5Doubles.ts).
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { MasteryState, TopicSignals } from "../site/lib/learning/contract";
import { MASTERY_TERMS } from "../site/lib/mastery";
import { AT, NOW, TOPIC_DOUBLES, daysAgo, sig } from "./phase5Doubles";

vi.mock("../site/lib/learning/topics", async () => (await import("./phase5Doubles")).topicsDouble);
// topicSignals is replaced; the constants (SIGNAL_RULES) are the real ones, which the model prints in its criterion text.
vi.mock("../site/lib/learning/signals", async (orig) => ({ ...(await orig<typeof import("../site/lib/learning/signals")>()), topicSignals: vi.fn() }));

import {
  MASTERY_RULES, MASTERY_STATES, MASTERY_STATE_LABEL, masteryModel, masteryOf, masteryRuleTable, stateOf, stateRank,
} from "../site/lib/learning/masteryModel";
import { topicSignals } from "../site/lib/learning/signals";

const joins = TOPIC_DOUBLES.find((t) => t.id === "sql:joins")!;
const run = (s: TopicSignals, all: TopicSignals[] = [s]) => masteryOf(s, joins, all, { now: NOW });
const stateAt = (s: TopicSignals) => run(s).state;

describe("every state reachable at its boundary fixture", () => {
  it.each(["learning", "practising", "improving", "proficient", "mastered"] as const)("%s", (k) => {
    expect(stateAt(AT[k]())).toBe(k);
  });
  it("not started is no evidence at all", () => {
    const m = run(sig());
    expect(m.state).toBe("not-started");
    expect(m.met[0].rule).toMatch(/No attempts/);
    expect(m.toNext.map((c) => c.met)).toEqual([false]);
    expect(m.reasons[0]).toMatch(/does not change mastery/);
  });
});

describe("not-started and learning", () => {
  it("one attempt moves out of not-started, even a failed one", () => {
    expect(stateAt(sig({ attempts: 1, incorrect: 1 }))).toBe("learning");
  });
  it("an assessment or a review alone is an attempt; a lesson-only record is none", () => {
    expect(stateAt(sig({ assessed: { attempts: 1, correct: 0 } }))).toBe("learning");
    expect(stateAt(sig({ revision: { reviews: 1, remembered: 1, dueNow: 0, mastered: 0 } }))).toBe("learning");
    // dueNow, hints and lastAt without an attempt are not evidence of work in this topic
    expect(stateAt(sig({ lastAt: daysAgo(1), revision: { reviews: 0, remembered: 0, dueNow: 3, mastered: 0 } }))).toBe("not-started");
  });
  it("one solve is still learning: practising needs 2", () => {
    expect(stateAt(sig({ attempted: 1, attempts: 1, solved: 1, solvedByDifficulty: { Easy: 1, Medium: 0, Hard: 0 } }))).toBe("learning");
  });
});

describe("practising -> improving boundaries", () => {
  const base = AT.improving;
  it("3 solves, 1 independent, 50% recent: improving", () => expect(stateAt(base())).toBe("improving"));
  it("2 solves is practising", () => expect(stateAt({ ...base(), solved: 2, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 } })).toBe("practising"));
  it("no independent solve stays practising", () => expect(stateAt({ ...base(), independentSolves: 0, assistedSolves: 3 })).toBe("practising"));
  it("recent success 49% stays practising, 50% passes", () => {
    expect(stateAt({ ...base(), recentSuccess: 0.49 })).toBe("practising");
    expect(stateAt({ ...base(), recentSuccess: 0.5 })).toBe("improving");
  });
  it("recent success below 3 graded attempts (null) is not enough evidence, not a guess", () => {
    const m = run({ ...base(), recentSuccess: null });
    expect(m.state).toBe("practising");
    expect(m.toNext.find((c) => !c.met)!.evidence).toMatch(/Not enough evidence/);
  });
  it("a decline of 16 points blocks it, 15 does not, no trend does not", () => {
    expect(stateAt({ ...base(), trend: -0.16 })).toBe("practising");
    expect(stateAt({ ...base(), trend: -0.15 })).toBe("improving");
    expect(stateAt({ ...base(), trend: null })).toBe("improving");
  });
});

describe("improving -> proficient boundaries", () => {
  const base = AT.proficient;
  it("5 solves, 3 independent, Medium+, 60%, 40% assisted: proficient", () => expect(stateAt(base())).toBe("proficient"));
  it("4 solves is improving", () => expect(stateAt({ ...base(), solved: 4, solvedByDifficulty: { Easy: 2, Medium: 2, Hard: 0 }, assistedSolves: 1 })).toBe("improving"));
  it("2 independent solves is improving", () => expect(stateAt({ ...base(), independentSolves: 2 })).toBe("improving"));
  it("only Easy solves is improving when the topic has Medium items", () => expect(stateAt({ ...base(), solvedByDifficulty: { Easy: 5, Medium: 0, Hard: 0 } })).toBe("improving"));
  it("the Medium rule does not apply to a topic that has only Easy items", () => {
    const s = { ...base(), items: 6, itemsByDifficulty: { Easy: 6, Medium: 0, Hard: 0 }, solvedByDifficulty: { Easy: 5, Medium: 0, Hard: 0 } };
    expect(stateAt(s)).toBe("proficient");
    expect(run(s).met.map((c) => (c as { id?: string }).id)).not.toContain("m.proficient.medium");
  });
  it("recent success 59% is improving, 60% proficient", () => {
    expect(stateAt({ ...base(), recentSuccess: 0.59 })).toBe("improving");
    expect(stateAt({ ...base(), recentSuccess: 0.6 })).toBe("proficient");
  });
  it("hint dependence: 3 of 6 assisted passes, 4 of 7 fails", () => {
    expect(stateAt({ ...base(), solved: 6, solvedByDifficulty: { Easy: 3, Medium: 3, Hard: 0 }, independentSolves: 3, assistedSolves: 3 })).toBe("proficient");
    expect(stateAt({ ...base(), solved: 7, solvedByDifficulty: { Easy: 3, Medium: 4, Hard: 0 }, independentSolves: 3, assistedSolves: 4 })).toBe("improving");
  });
  it("assessment accuracy applies from 3 assessed items: 1 of 3 blocks, 2 of 3 passes, 1 of 2 is ignored", () => {
    expect(stateAt({ ...base(), assessed: { attempts: 3, correct: 1 } })).toBe("improving");
    expect(stateAt({ ...base(), assessed: { attempts: 3, correct: 2 } })).toBe("proficient");
    expect(stateAt({ ...base(), assessed: { attempts: 2, correct: 0 } })).toBe("proficient");
  });
  it("stale for 61 days is improving, 60 days still proficient", () => {
    expect(stateAt({ ...base(), lastAt: daysAgo(61) })).toBe("improving");
    expect(stateAt({ ...base(), lastAt: daysAgo(60) })).toBe("proficient");
    const m = run({ ...base(), lastAt: daysAgo(61) });
    expect(m.reasons.join(" ")).toMatch(/61 days ago/);
    expect(m.toNext.find((c) => !c.met)!.evidence).toMatch(/61 days ago/);
  });
});

describe("proficient -> mastered boundaries", () => {
  const base = AT.mastered;
  it("the boundary fixture is mastered", () => expect(stateAt(base())).toBe("mastered"));
  it("independent solves at the top difficulty are counted per difficulty (Phase 5 review H-10)", () => {
    // 8 solves (3 Easy, 3 Medium, 2 Hard); the split of the independent ones is a signal, not a guess.
    const split = (Easy: number, Medium: number, Hard: number) => ({ ...base(), independentSolves: Easy + Medium + Hard, independentByDifficulty: { Easy, Medium, Hard }, assistedSolves: 8 - Easy - Medium - Hard });
    expect(stateAt(split(3, 3, 0))).toBe("proficient");
    expect(stateAt(split(3, 3, 1))).toBe("proficient");
    expect(stateAt(split(2, 2, 2))).toBe("mastered");
    // 6 independent in total, both Hard ones among them: met although a lower solve was not independent.
    expect(stateAt({ ...split(2, 2, 2), solved: 7, solvedByDifficulty: { Easy: 3, Medium: 2, Hard: 2 }, assistedSolves: 1 })).toBe("mastered");
  });
  it("no Hard solved is proficient even with everything else", () => expect(stateAt({ ...base(), solvedByDifficulty: { Easy: 4, Medium: 4, Hard: 0 }, independentByDifficulty: { Easy: 4, Medium: 4, Hard: 0 } })).toBe("proficient"));
  it("the top difficulty is the highest the topic has: a Medium-top topic is mastered at Medium", () => {
    const s = { ...base(), items: 8, itemsByDifficulty: { Easy: 4, Medium: 4, Hard: 0 }, solved: 8, solvedByDifficulty: { Easy: 4, Medium: 4, Hard: 0 }, independentSolves: 8 };
    expect(stateAt(s)).toBe("mastered");
  });
  it("coverage: 6 of 10 solved passes, 5 fails", () => {
    expect(stateAt({ ...base(), solved: 6, solvedByDifficulty: { Easy: 2, Medium: 2, Hard: 2 }, independentSolves: 6 })).toBe("mastered");
    expect(stateAt({ ...base(), solved: 5, solvedByDifficulty: { Easy: 1, Medium: 2, Hard: 2 }, independentSolves: 5 })).toBe("proficient");
  });
  it("recent success 69% is proficient, 70% mastered", () => {
    expect(stateAt({ ...base(), recentSuccess: 0.69 })).toBe("proficient");
    expect(stateAt({ ...base(), recentSuccess: 0.7 })).toBe("mastered");
  });
  it("reviews after a delay: 2 remembered blocks, 3 of 4 passes, 3 of 5 (60%) blocks", () => {
    expect(stateAt({ ...base(), revision: { reviews: 3, remembered: 2, dueNow: 0, mastered: 0 } })).toBe("proficient");
    expect(stateAt({ ...base(), revision: { reviews: 4, remembered: 3, dueNow: 0, mastered: 1 } })).toBe("mastered");
    expect(stateAt({ ...base(), revision: { reviews: 5, remembered: 3, dueNow: 0, mastered: 0 } })).toBe("proficient");
    expect(stateAt({ ...base(), revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 } })).toBe("proficient");
  });
  it("hint dependence above 25% blocks mastery", () => expect(stateAt({ ...base(), solved: 8, independentSolves: 8, assistedSolves: 3 })).toBe("proficient"));
  it("assessment accuracy 60% blocks mastery (needs 70%), 70% passes", () => {
    expect(stateAt({ ...base(), assessed: { attempts: 5, correct: 3 } })).toBe("proficient");
    expect(stateAt({ ...base(), assessed: { attempts: 10, correct: 7 } })).toBe("mastered");
  });
  it("a mastered topic left for 61 days steps down", () => expect(stateAt({ ...base(), lastAt: daysAgo(61) })).toBe("improving"));
  it("mastered has nothing left to reach", () => {
    const m = run(base());
    expect(m.toNext).toEqual([]);
    expect(m.met.every((c) => c.met)).toBe(true);
  });
});

describe("small topics are not impossible", () => {
  it("a 2-item Easy topic reaches proficient and mastered with 2 independent solves and 3 remembered reviews", () => {
    const s = sig({
      items: 2, itemsByDifficulty: { Easy: 2, Medium: 0, Hard: 0 }, attempted: 2, attempts: 4, incorrect: 1, solved: 2, solvedByDifficulty: { Easy: 2, Medium: 0, Hard: 0 },
      independentSolves: 2, recentSuccess: 0.75, trend: 0.2, lastAt: daysAgo(2), revision: { reviews: 3, remembered: 3, dueNow: 0, mastered: 0 },
    });
    expect(stateAt(s)).toBe("mastered");
    expect(stateAt({ ...s, revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 } })).toBe("proficient");
  });
  it("a topic with no catalogue cannot go past learning", () => {
    expect(stateAt(sig({ items: 0, itemsByDifficulty: { Easy: 0, Medium: 0, Hard: 0 }, attempts: 2, attempted: 2 }))).toBe("learning");
  });
});

describe("criteria and reasons are explained with numbers", () => {
  it("toNext is never empty below mastered, and always has something unmet", () => {
    for (const s of [sig(), AT.learning(), AT.practising(), AT.improving(), AT.proficient()]) {
      const m = run(s);
      expect(m.state).not.toBe("mastered");
      expect(m.toNext.length).toBeGreaterThan(0);
      expect(m.toNext.some((c) => !c.met)).toBe(true);
      expect(m.met.length).toBeGreaterThan(0);
    }
  });
  it("met lists the criteria of the current state, all met", () => {
    const m = run(AT.proficient());
    expect(m.met.every((c) => c.met)).toBe(true);
    expect((m.met as unknown as { id: string }[]).every((c) => c.id.startsWith("m.proficient."))).toBe(true);
  });
  it("reasons carry the real numbers", () => {
    const m = run(AT.proficient());
    const text = m.reasons.join("\n");
    expect(text).toMatch(/5 of 10 items solved \(3 Easy, 2 Medium, 0 Hard\)/);
    expect(text).toMatch(/3 of 5 solves were independent; 2 needed hints/);
    expect(text).toMatch(/3 of 9 graded attempts were wrong/);
    expect(text).toMatch(/60% of recent graded attempts passed/);
    expect(text).toMatch(/To reach Mastered/);
  });
  it("repeated mistakes and revision are explained", () => {
    const m = run({ ...AT.improving(), repeatedMistakes: [{ kind: "ambiguous-column", count: 4 }], revision: { reviews: 2, remembered: 1, dueNow: 2, mastered: 0 } });
    expect(m.reasons.join(" ")).toMatch(/Repeated mistake: ambiguous-column \(4 times\)/);
    expect(m.reasons.join(" ")).toMatch(/1 of 2 reviews remembered; 0 mastered in review; 2 due now/);
  });
  it("a weak prerequisite is mentioned and never changes the state", () => {
    const basics = sig({ topic: "sql:basics", attempted: 1, attempts: 1 });
    const withPre = masteryOf(AT.improving(), joins, [AT.improving(), basics], { now: NOW, label: (id) => TOPIC_DOUBLES.find((t) => t.id === id)?.label });
    const without = run(AT.improving());
    expect(withPre.reasons.join(" ")).toMatch(/Prerequisite SQL basics is learning/);
    expect(withPre.state).toBe(without.state);
  });
});

describe("determinism and monotonic evidence", () => {
  it("same inputs, same output (deep equal)", () => {
    expect(run(AT.proficient())).toEqual(run(AT.proficient()));
  });
  it("climbing the boundary fixtures never lowers the state", () => {
    const ranks = (["learning", "practising", "improving", "proficient", "mastered"] as const).map((k) => stateRank(stateAt(AT[k]())));
    expect(ranks).toEqual([1, 2, 3, 4, 5]);
  });
  it("a state is the highest one whose criteria and those below are met", () => {
    // proficient evidence that fails an improving criterion (declining trend) is not proficient
    expect(stateAt({ ...AT.proficient(), trend: -0.3 })).toBe("practising");
  });
  it("stateOf agrees with masteryOf", () => {
    for (const k of ["learning", "practising", "improving", "proficient", "mastered"] as const) expect(stateOf(AT[k](), NOW)).toBe(stateAt(AT[k]()));
  });
  it("lists the six states in order", () => expect([...MASTERY_STATES]).toEqual(["not-started", "learning", "practising", "improving", "proficient", "mastered"] satisfies MasteryState[]));
});

describe("masteryModel wires signals to topics", () => {
  it("maps every signal with a known topic, passes now, and labels prerequisites", () => {
    vi.mocked(topicSignals).mockReturnValue([sig({ topic: "sql:basics", attempted: 1, attempts: 1 }), AT.improving(), sig({ topic: "unknown:topic", attempts: 1 })]);
    const models = masteryModel({ index: [], exercises: [], progress: {} as never, pyStats: {}, sessions: [], now: NOW });
    expect(models.map((m) => m.topic)).toEqual(["sql:basics", "sql:joins"]);
    expect(models[1].state).toBe("improving");
    expect(models[1].reasons.join(" ")).toMatch(/Prerequisite SQL basics is learning/);
    expect(vi.mocked(topicSignals).mock.calls[0][0].now).toEqual(NOW);
  });
});

describe("rule table, doc and legacy level", () => {
  const table = masteryRuleTable();
  it("every criterion has a unique id and every state above not-started has at least one", () => {
    expect(new Set(table.map((r) => r.id)).size).toBe(table.length);
    for (const k of MASTERY_STATES.slice(1)) expect(table.some((r) => r.state === k)).toBe(true);
  });
  it("the doc lists every rule id and the rule text printed from the constants", () => {
    const doc = readFileSync(resolve(__dirname, "../../../docs/DATAFORGE_MASTERY_MODEL.md"), "utf8");
    for (const r of table) {
      expect(doc, r.id).toContain(r.id);
      expect(doc, r.rule).toContain(r.rule);
    }
  });
  it("the doc states every threshold constant", () => {
    const doc = readFileSync(resolve(__dirname, "../../../docs/DATAFORGE_MASTERY_MODEL.md"), "utf8");
    expect(doc).toContain(`${MASTERY_RULES.proficient.staleDays} days`);
    expect(doc).toContain(`${Math.round(MASTERY_RULES.mastered.reviewSuccess * 100)}%`);
  });
  it("MASTERY_TERMS names one topic-level meaning", () => {
    expect(MASTERY_TERMS.topic.decidedBy).toMatch(/masteryModel\.masteryOf/);
    expect(MASTERY_TERMS.topic.label).toBe(MASTERY_STATES.map((k) => MASTERY_STATE_LABEL[k]).join(", ").replace(/, ([^,]*)$/, " or $1"));
  });
});

