import { describe, expect, it } from "vitest";
import { Pen, Rng, hashSeed, catmull, ellipseExact, f1 } from "../site/lib/vnotes/sketch";

const ALL = (p: Pen) => [
  p.line(0, 0, 120, 10), p.line(5, 5, 5, 5), p.polyline([[0, 0], [30, 40], [80, 10]]), p.curve([[0, 0], [20, 30], [60, 10], [90, 40]]),
  p.bezier([0, 0], [10, 40], [60, 40], [80, 0]), p.arrow(0, 0, 100, 30), p.arrow(0, 0, 0, 0), p.arrowBezier([0, 0], [30, 0], [60, 40], [90, 40]),
  p.head([10, 10], Math.PI / 4), p.box(10, 10, 120, 40), p.boxFill(10, 10, 120, 40), p.roundedBox(10, 10, 120, 40, 10), p.roundedBox(0, 0, 4, 4, 10),
  p.roundedFill(10, 10, 120, 40, 10), p.ellipse(50, 50, 40, 20), p.ellipseFill(50, 50, 40, 20), p.diamond(60, 40, 100, 60), p.diamondFill(60, 40, 100, 60),
  p.cylinder(10, 10, 80, 60), p.cylinderFill(10, 10, 80, 60), p.underline(0, 200, 10), p.wavy(0, 100, 10), p.highlight(0, 0, 100, 18),
  p.bracket(10, 0, 80, "right"), p.bracket(10, 0, 80, "left"), p.hbracket(0, 100, 10, "down"), p.hbracket(0, 100, 10, "up"), p.check(0, 0, 16),
  p.cross(0, 0, 16), p.badge(10, 10, 9), p.star(20, 20, 8),
];

describe("vnotes sketch: seeded rough primitives", () => {
  it("hashSeed and Rng are deterministic", () => {
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
    expect(hashSeed("abc")).not.toBe(hashSeed("abd"));
    const a = new Rng("seed"), b = new Rng("seed");
    const xs = Array.from({ length: 20 }, () => a.next()), ys = Array.from({ length: 20 }, () => b.next());
    expect(xs).toEqual(ys);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Rng("seed").fork("x").next()).toBe(new Rng("seed").fork("x").next());
  });

  it("same seed gives identical output for every primitive", () => {
    expect(ALL(new Pen("note#s#1"))).toEqual(ALL(new Pen("note#s#1")));
  });

  it("a different seed changes the wobble", () => {
    const a = ALL(new Pen("one")), b = ALL(new Pen("two"));
    expect(a.filter((d, i) => d !== b[i]).length).toBeGreaterThan(15);
  });

  it("forked streams: adding a shape does not shift the wobble of a keyed shape", () => {
    const p1 = new Pen("k"), p2 = new Pen("k");
    p2.line(0, 0, 10, 10); // an extra, unkeyed shape first
    expect(p1.box(0, 0, 50, 20, "card")).toBe(p2.box(0, 0, 50, 20, "card"));
  });

  it("never emits NaN, Infinity or undefined, and every path starts with a move", () => {
    for (const r of [0, 1, 2.5]) {
      for (const d of ALL(new Pen("nan-check", { roughness: r }))) {
        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(d.startsWith("M")).toBe(true);
      }
    }
  });

  it("roughness 0 gives exact geometry", () => {
    const p = new Pen("clean", { roughness: 0 });
    expect(p.line(0, 0, 100, 0)).toBe("M0 0 L100 0");
    expect(p.box(0, 0, 10, 20)).toBe("M0 0 L10 0 L10 20 L0 20 Z");
    expect(p.underline(0, 50, 5)).toBe("M0 5 L50 5");
    expect(p.highlight(0, 0, 10, 4)).toBe("M0 0 L10 0 L10 4 L0 4 Z");
    expect(p.ellipse(10, 10, 5, 3)).toBe(ellipseExact(10, 10, 5, 3));
    expect(new Pen("other", { roughness: 0 }).box(0, 0, 10, 20)).toBe(p.box(0, 0, 10, 20));
  });

  it("roughness 1 wobbles but stays close to the geometry", () => {
    const d = new Pen("close").line(0, 0, 200, 0);
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const ys = nums.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThan(4);
    expect(d).toMatch(/^M-?[\d.]+ -?[\d.]+ C/);
  });

  it("number formatting and splines", () => {
    expect(f1(1.26)).toBe("1.3");
    expect(f1(-0.01)).toBe("0");
    expect(catmull([[0, 0], [10, 0]])).toBe("M0 0 L10 0");
    expect(catmull([[0, 0], [10, 10], [20, 0]]).match(/C/g)!.length).toBe(2);
  });
});
