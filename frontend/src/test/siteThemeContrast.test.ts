// @vitest-environment node
import { describe, expect, it } from "vitest";
import { AA_TEXT, bestOn, BLACK, WHITE, contrastHex, contrastLevel, contrastRatio, ensureContrast, formatRatio, luminance, mix, normalizeHex, parseHex, toHex, toTriple } from "../site/lib/theme/contrast";

describe("hex parsing", () => {
  it("accepts 3 and 6 digits, with or without #, any case", () => {
    expect(parseHex("#FFF")).toEqual([255, 255, 255]);
    expect(parseHex("0f172a")).toEqual([15, 23, 42]);
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("  #247D91 ")).toBe("#247d91");
  });
  it("rejects garbage without throwing", () => {
    for (const bad of ["", "#", "#12", "#12345", "#1234567", "red", "#gggggg", "rgb(1,2,3)", "<script>"]) expect(parseHex(bad), bad).toBeNull();
    expect(contrastHex("nope", "#fff")).toBe(0);
  });
  it("round-trips and formats triples", () => {
    expect(toHex([15, 23, 42])).toBe("#0f172a");
    expect(toTriple([15.4, 23.6, 42])).toBe("15 24 42");
    expect(toHex([-5, 300, 128])).toBe("#00ff80");
  });
});

describe("WCAG 2 maths", () => {
  it("matches the reference values", () => {
    expect(luminance(WHITE)).toBeCloseTo(1, 5);
    expect(luminance(BLACK)).toBeCloseTo(0, 5);
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 5);
    expect(contrastHex("#767676", "#ffffff")).toBeCloseTo(4.54, 2); // the classic AA boundary grey
    expect(contrastHex("#777777", "#ffffff")).toBeLessThan(AA_TEXT);
  });
  it("is symmetric", () => {
    expect(contrastHex("#153c4a", "#f4f8f7")).toBeCloseTo(contrastHex("#f4f8f7", "#153c4a"), 10);
  });
  it("labels levels", () => {
    expect(contrastLevel(2)).toBe("fail");
    expect(contrastLevel(3.2)).toBe("aa-large");
    expect(contrastLevel(4.6)).toBe("aa");
    expect(contrastLevel(8)).toBe("aaa");
    expect(formatRatio(4.499)).toBe("4.49:1");
  });
});

describe("ensureContrast", () => {
  it("leaves a passing colour alone and fixes a failing one", () => {
    const bg = parseHex("#ffffff")!;
    const ok = parseHex("#222222")!;
    expect(ensureContrast(ok, bg)).toBe(ok);
    const fixed = ensureContrast(parseHex("#aaaaaa")!, bg);
    expect(contrastRatio(fixed, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });
  it("satisfies several backgrounds at once", () => {
    const bgs = [parseHex("#101010")!, parseHex("#303030")!];
    const c = ensureContrast(parseHex("#555555")!, bgs);
    for (const b of bgs) expect(contrastRatio(c, b)).toBeGreaterThanOrEqual(AA_TEXT);
  });
  it("bestOn picks the readable pole and mix interpolates", () => {
    expect(bestOn(parseHex("#0b1020")!)).toBe(WHITE);
    expect(bestOn(parseHex("#f4f8f7")!)).toBe(BLACK);
    expect(mix([0, 0, 0], [100, 200, 50], 0.5)).toEqual([50, 100, 25]);
  });
});
