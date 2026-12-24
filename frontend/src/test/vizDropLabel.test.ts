import { describe, expect, it } from "vitest";
import { rowDropLabel } from "../site/components/VizView";

describe("rowDropLabel names the cause of a drop in rows (audit VZ-A)", () => {
  it("only WHERE and HAVING are called filtering", () => {
    expect(rowDropLabel("where", 100, 98).headline).toMatch(/filtered out/);
    expect(rowDropLabel("having", 21, 12).headline).toMatch(/filtered out/);
  });
  it("GROUP BY groups rows", () => {
    const l = rowDropLabel("group by", 98, 21);
    expect(l.headline).toBe("98 rows grouped into 21 groups");
    expect(l.headline).not.toMatch(/filter/);
  });
  it.each([
    ["distinct", /duplicates/],
    ["union", /duplicates/],
    ["intersect", /both inputs/],
    ["except", /EXCEPT/],
    ["limit", /LIMIT/],
    ["select", /collapsed/],
  ] as const)("%s is not called filtering", (clause, re) => {
    const l = rowDropLabel(clause, 77, 8);
    expect(l.headline).toMatch(re);
    expect(l.headline).not.toMatch(/filtered/);
  });
});
