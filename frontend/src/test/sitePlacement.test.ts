// @vitest-environment jsdom
/**
 * F2 placement check, logic: the blocks map onto real Daily phases, the result places phases past without completing anything,
 * the recommended day, storage (registered as learner data), and item selection through the assessment engine on the real
 * question and exercise catalogue.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { COMMON_DAYS, CURRICULUM, PHASE_BY_ID, sequenceFor } from "../site/lib/daily";
import { currentDay, EMPTY_DAILY } from "../site/lib/dailyProgress";
import { clearLearnerData, kindOf } from "../site/lib/localData";
import { PLACEMENT_BLOCKS, PLACEMENT_KEY, clearPlacement, placedDayIds, placementOutcome, readPlacement, recommendedDay, savePlacement, type BlockOutcome } from "../site/lib/placement";
import { planPlacement } from "../site/lib/placementPlan";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const index = JSON.parse(readFileSync(join(__dirname, "../../public/data/index.json"), "utf8")) as QuestionSummary[];
const outcome = (passed: string[], rest: BlockOutcome = "missed") => Object.fromEntries(PLACEMENT_BLOCKS.map((b) => [b.id, passed.includes(b.id) ? "passed" : rest])) as Record<string, BlockOutcome>;
const opts = { at: "2026-12-25T10:00:00.000Z", sid: "pl-test" };
const dayNo = (id: string) => COMMON_DAYS.find((d) => d.id === id)!.day;

beforeEach(() => localStorage.clear());

describe("placement blocks", () => {
  it("are 5 to 8 questions with the path question, each on a common-core phase, in curriculum order", () => {
    expect(PLACEMENT_BLOCKS.length + 1).toBeGreaterThanOrEqual(5);
    expect(PLACEMENT_BLOCKS.length + 1).toBeLessThanOrEqual(8);
    const firsts = PLACEMENT_BLOCKS.map((b) => PHASE_BY_ID.get(b.phase));
    for (const p of firsts) expect(p?.path).toBe("common");
    const order = firsts.map((p) => p!.firstDay);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(new Set(PLACEMENT_BLOCKS.map((b) => b.id)).size).toBe(PLACEMENT_BLOCKS.length);
  });
});

describe("placementOutcome and the recommended day", () => {
  it("nothing passed starts at Day 1 and places nothing past", () => {
    const r = placementOutcome(outcome([]), opts);
    expect(r.placed).toEqual([]);
    expect(dayNo(r.day)).toBe(1);
    expect(placedDayIds(r).size).toBe(0);
  });

  it("the first phase not placed past is the start; a later pass is placed past too (days skipped later)", () => {
    const r = placementOutcome(outcome(["py-basics", "sql-basics"]), { ...opts, path: "analyst" });
    expect(r.placed).toEqual(["python-fundamentals", "sql-fundamentals"]);
    expect(dayNo(r.day)).toBe(16);
    expect(r.path).toBe("analyst");
    const ids = placedDayIds(r);
    expect(ids.size).toBe(30); // days 1-15 and 31-45
    expect(ids.has("d001") && ids.has("d015") && ids.has("d031") && ids.has("d045")).toBe(true);
    expect(ids.has("d016") || ids.has("d046")).toBe(false);
  });

  it("missed and skipped never place a phase past", () => {
    expect(placementOutcome(outcome([], "skipped"), opts).placed).toEqual([]);
    expect(dayNo(placementOutcome({ "py-basics": "skipped", "py-more": "passed" }, opts).day)).toBe(1);
  });

  it("all six passed: phases without a question (pytest, statistics) stay on the plan, so Day 61 is next", () => {
    const r = placementOutcome(outcome(PLACEMENT_BLOCKS.map((b) => b.id)), opts);
    expect(dayNo(r.day)).toBe(61);
    expect(placedDayIds(r).has("d061")).toBe(false);
    expect(placedDayIds(r).has("d086")).toBe(false);
    expect(recommendedDay(CURRICULUM.phases.filter((p) => p.path === "common").map((p) => p.id)).day).toBe(90); // never undefined
  });

  it("currentDay passes over placed days without counting them as done", () => {
    const r = placementOutcome(outcome(["py-basics"]), opts);
    const seq = sequenceFor(undefined);
    expect(currentDay(seq, EMPTY_DAILY)?.day).toBe(1);
    expect(currentDay(seq, EMPTY_DAILY, placedDayIds(r))?.day).toBe(16);
    const done = { days: { d016: { completedAt: "2026-12-25T10:00:00.000Z" } } };
    expect(currentDay(seq, done, placedDayIds(r))?.day).toBe(17);
  });
});

describe("placement storage", () => {
  it("is registered as learner data, so sign-out cleanup knows it", () => {
    expect(kindOf(PLACEMENT_KEY)).toBe("learner");
    savePlacement(placementOutcome(outcome(["py-basics"]), opts));
    expect(clearLearnerData(localStorage)).toContain(PLACEMENT_KEY);
    expect(localStorage.getItem(PLACEMENT_KEY)).toBeNull();
  });

  it("round-trips, clears, and ignores damaged or foreign values", () => {
    expect(readPlacement()).toBeNull();
    const r = placementOutcome(outcome(["py-basics"]), { ...opts, path: "engineer" });
    savePlacement(r);
    expect(readPlacement()).toEqual(r);
    clearPlacement();
    expect(readPlacement()).toBeNull();
    localStorage.setItem(PLACEMENT_KEY, "{not json");
    expect(readPlacement()).toBeNull();
    localStorage.setItem(PLACEMENT_KEY, JSON.stringify({ ...r, day: "d999" }));
    expect(readPlacement()).toBeNull();
    localStorage.setItem(PLACEMENT_KEY, JSON.stringify({ ...r, path: "manager" }));
    expect(readPlacement()).toBeNull();
  });
});

describe("planPlacement (assessment engine on the real catalogue)", () => {
  it("picks one real item per block, from that block's topics, the same for the same seed", async () => {
    const exercises = await loadExerciseIndex();
    const plan = planPlacement(index, exercises, "seed-1");
    expect(plan.map((p) => p.block.id)).toEqual(PLACEMENT_BLOCKS.map((b) => b.id));
    for (const { block, item } of plan) {
      expect(block.topics).toContain(item.topic);
      expect(block.domains).toContain(item.domain);
      if (item.ref.startsWith("sql:")) expect(index.some((q) => `sql:${q.number}` === item.ref)).toBe(true);
      else expect(exercises.some((e) => `py:${e.slug}` === item.ref)).toBe(true);
    }
    expect(planPlacement(index, exercises, "seed-1")).toEqual(plan);
    const others = ["seed-2", "seed-3", "seed-4", "seed-5"].map((s) => planPlacement(index, exercises, s).map((p) => p.item.ref).join());
    expect(others.some((o) => o !== plan.map((p) => p.item.ref).join())).toBe(true); // a retake can get other tasks
  });

  it("prefers items the learner has not solved", async () => {
    const exercises = await loadExerciseIndex();
    const first = planPlacement(index, exercises, "seed-1");
    const solved = new Set(first.map((p) => p.item.ref));
    const again = planPlacement(index, exercises, "seed-1", solved);
    // Every block has more than one item, so none of the solved ones is asked again.
    for (const p of again) expect(solved.has(p.item.ref)).toBe(false);
  });
});
