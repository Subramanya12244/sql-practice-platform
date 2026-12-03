import { describe, expect, it } from "vitest";
import { placeLens, type Rect } from "../site/components/home/lensPlacement";
import { stampSheet, type StampAchievement } from "../site/components/home/stampLogic";
import { money, tokenizeSql } from "../site/components/home/homeFormat";
import { HERO_QUERY } from "../site/components/home/northwindHome";

const r = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height });
const lens = { width: 240, height: 240 };

describe("placeLens (collision-aware)", () => {
  it("goes below its term, centred, when nothing is in the way", () => {
    const p = placeLens({ trigger: r(400, 100, 100, 50), siblings: [r(600, 100, 100, 50)], lens, viewportWidth: 1200 });
    expect(p.placement).toBe("below");
    expect(p.left).toBe(400 + 50 - 120);
    expect(p.top).toBe(100 + 50 + 10);
  });

  it("clamps to the viewport instead of running off the edge", () => {
    expect(placeLens({ trigger: r(0, 100, 60, 50), siblings: [], lens, viewportWidth: 390 }).left).toBe(8);
    expect(placeLens({ trigger: r(340, 100, 40, 50), siblings: [], lens, viewportWidth: 390 }).left).toBe(390 - 8 - 240);
  });

  it("moves above when a sibling sits where the lens would land, and never picks a spot that covers one if a clear spot exists", () => {
    const siblings = [r(380, 170, 140, 60)];
    const p = placeLens({ trigger: r(400, 100, 100, 50), siblings, lens, viewportWidth: 1200 });
    expect(p.placement).not.toBe("below");
    const box = r(p.left, p.top, lens.width, lens.height);
    const hit = (a: Rect, b: Rect) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
    expect(siblings.some((s) => hit(box, s))).toBe(false);
  });

  it("falls back to the least-covering candidate when every side is blocked", () => {
    const blocked = [r(0, 0, 2000, 2000)];
    expect(placeLens({ trigger: r(400, 300, 100, 50), siblings: blocked, lens, viewportWidth: 1200 }).placement).toBeTruthy();
  });
});

const a = (id: string, counter: string, target: number, value: number, unlockedAt: string | null = null): StampAchievement => ({ id, name: id, description: "", xp: 10, counter, target, value, unlocked: unlockedAt !== null, unlockedAt });

describe("stampSheet", () => {
  it("a new learner sees no earned stamps and exactly one next stamp: the first", () => {
    const s = stampSheet([a("first", "sql", 1, 0), a("five", "sql", 5, 0), a("py", "python", 1, 0)]);
    expect(s.earned).toEqual([]);
    expect(s.next?.id).toBe("first");
  });
  it("earned stamps are oldest first and the next one is the closest to done", () => {
    const s = stampSheet([a("five", "sql", 5, 3), a("first", "sql", 1, 1, "2026-02-01T10:00:00Z"), a("py", "python", 1, 0), a("ten", "sql", 10, 3), a("old", "sql", 1, 1, "2026-01-01")]);
    expect(s.earned.map((x) => x.id)).toEqual(["old", "first"]);
    expect(s.next?.id).toBe("five");
  });
  it("has no next stamp when everything is earned", () => {
    expect(stampSheet([a("x", "sql", 1, 1, "2026-01-01")]).next).toBeNull();
  });
});

describe("home formatting", () => {
  it("groups thousands without a locale", () => {
    expect(money("29284.88")).toBe("29,284.88");
    expect(money("324.00")).toBe("324.00");
    expect(money("1000000")).toBe("1,000,000");
  });
  it("tokenizes keywords, casts and comments and loses no text", () => {
    const text = `-- why\n${HERO_QUERY}`;
    const t = tokenizeSql(text);
    expect(t.map((x) => x.text).join("")).toBe(text);
    expect(t.filter((x) => x.kind === "kw").map((x) => x.text)).toEqual(expect.arrayContaining(["SELECT", "GROUP BY", "ORDER BY", "LIMIT", "IS NULL"]));
    expect(t.some((x) => x.kind === "type")).toBe(true);
    expect(t[0].kind).toBe("comment");
  });
});
