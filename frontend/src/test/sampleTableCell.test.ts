import { describe, expect, it } from "vitest";
import { cell } from "../site/components/SampleTable";

describe("SampleTable cell formatting (audit: dates shown as ISO instants)", () => {
  it("shows a DATE as YYYY-MM-DD", () => {
    expect(cell(new Date("1996-01-01T00:00:00.000Z"))).toBe("1996-01-01");
    expect(cell("1996-01-01T00:00:00.000Z")).toBe("1996-01-01");
  });
  it("keeps timestamps with a time, NULL and other values", () => {
    expect(cell("1996-01-01T10:30:00.000Z")).toBe("1996-01-01T10:30:00.000Z");
    expect(cell(null)).toBe("NULL");
    expect(cell(42)).toBe("42");
    expect(cell({ a: 1 })).toBe('{"a":1}');
  });
});
