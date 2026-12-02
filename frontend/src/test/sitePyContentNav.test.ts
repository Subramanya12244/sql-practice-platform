// PY-019: Prev/Next on a Python problem follow the 14-stage order (stage, then difficulty, then title), not difficulty-first.
import { describe, expect, it } from "vitest";
import { exerciseNeighbours, getExerciseStage, loadExerciseIndex, stageOrder } from "../site/lib/pyExercises";

const ex = (code: string, title: string, difficulty: string) => ({ slug: title.toLowerCase(), code, title, difficulty });

describe("stage-major navigation", () => {
  it("orders by stage, then difficulty, then title", () => {
    // PY-023 is stage 1, PY-021 stage 2, PY-010 stage 3 (PY_STAGE_MAP)
    const list = [ex("PY-010", "Cc", "Easy"), ex("PY-023", "Zz", "Medium"), ex("PY-021", "Bb", "Easy"), ex("PY-023", "Aa", "Hard"), ex("PY-021", "Aa", "Easy")];
    expect(stageOrder(list).map((e) => `${getExerciseStage(e)}${e.difficulty[0]}${e.title}`)).toEqual(["1MZz", "1HAa", "2EAa", "2EBb", "3ECc"]);
  });

  it("Next after the last Easy problem is not a Stage 3 Medium problem any more", () => {
    const list = [ex("PY-023", "Easy one", "Easy"), ex("PY-023", "Medium one", "Medium"), ex("PY-010", "Stage three easy", "Easy")];
    expect(exerciseNeighbours(list, "easy one").next?.title).toBe("Medium one");
    expect(exerciseNeighbours(list, "medium one").next?.title).toBe("Stage three easy");
    expect(exerciseNeighbours(list, "medium one").prev?.title).toBe("Easy one");
  });

  it("has no previous on the first and no next on the last, and tolerates an unknown slug", () => {
    const list = [ex("PY-023", "A", "Easy"), ex("PY-010", "B", "Easy")];
    expect(exerciseNeighbours(list, "a")).toEqual({ prev: undefined, next: list[1] });
    expect(exerciseNeighbours(list, "b").next).toBeUndefined();
    expect(exerciseNeighbours(list, "nope")).toEqual({ prev: undefined, next: undefined });
  });

  it("walking Next through the real library visits every problem once and never goes back a stage", async () => {
    const all = await loadExerciseIndex();
    let cur = stageOrder(all)[0];
    const seen = new Set<string>();
    let lastStage = 0;
    while (cur) {
      expect(seen.has(cur.slug)).toBe(false);
      seen.add(cur.slug);
      const st = getExerciseStage(cur);
      expect(st).toBeGreaterThanOrEqual(lastStage);
      lastStage = st;
      cur = exerciseNeighbours(all, cur.slug).next as typeof cur;
    }
    expect(seen.size).toBe(all.length);
  });
});
