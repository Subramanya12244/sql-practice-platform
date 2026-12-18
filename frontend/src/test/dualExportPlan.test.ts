// @vitest-environment node
// G (dual-format library): export plan: counts, order, file names, collisions, unavailable handling, INDEX.md.
import { describe, expect, it } from "vitest";
import { buildIndexMd, planDualExport, safeSegment, unavailableNotice, type PlanOptions } from "../site/lib/dual/exportPlan";
import type { SelItem } from "../site/lib/dual/selection";
import { subjectMeta } from "../site/lib/klib/subjects";

const S = (id: string, title: string, course: SelItem["course"], module: string): SelItem => ({ id, title, course, module, href: `/p/${id}` });
const SEL: SelItem[] = [
  S("guide:cte", "SQL CTE (WITH Clause) Explained", "sql", "Concept guides"),
  S("note:python-collections", "Python collections", "python", "Python"),
  S("note:joins", "Joins", "sql", "Joins"),
  S("pattern:joins", "Joins", "sql", "Joins"), // same title, same module: collision
  S("note:left-join", "LEFT JOIN: keep rows/without matches?", "sql", "Joins"),
];
const HW = new Set(["guide:cte", "note:python-collections"]);
const opts = (o: Partial<PlanOptions> = {}): PlanOptions => ({
  format: "both", order: "topic", mode: "both", title: "My study export",
  availability: (id) => ({ printed: true, handwritten: HW.has(id) }), courseLabel: (c) => subjectMeta(c).label, ...o,
});

describe("planDualExport", () => {
  it("both formats per topic: counts, course/module order, unavailable listed, never blank", () => {
    const p = planDualExport(SEL, opts());
    expect(p.topics).toBe(5);
    expect(p.courses).toEqual(["SQL", "Python"]);
    expect(p.modules).toEqual(["SQL / Concept guides", "SQL / Joins", "Python / Python"]);
    expect(p.printedCount).toBe(5);
    expect(p.handwrittenCount).toBe(2);
    expect(p.entries.map((e) => e.key)).toEqual([
      "guide:cte|printed", "guide:cte|handwritten", "note:joins|printed", "pattern:joins|printed", "note:left-join|printed",
      "note:python-collections|printed", "note:python-collections|handwritten",
    ]);
    expect(p.unavailable.map((u) => `${u.topicId}:${u.format}`)).toEqual(["note:joins:handwritten", "pattern:joins:handwritten", "note:left-join:handwritten"]);
    expect(p.unavailable[0].reason).toMatch(/No published handwritten note/);
    expect(p.mergedParts).toHaveLength(1);
    expect(p.mergedFiles).toEqual(["dataforge-my-study-export.pdf"]);
    expect(p.totalPdfs).toBe(1 + 7);
    expect(p.zipEntries).toEqual([
      "SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained_Printed.pdf",
      "SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained_Handwritten.pdf",
      "SQL/Joins/Joins_Printed.pdf",
      "SQL/Joins/Joins-2_Printed.pdf",
      "SQL/Joins/LEFT-JOIN-keep-rows-without-matches_Printed.pdf",
      "Python/Python/Python-collections_Printed.pdf",
      "Python/Python/Python-collections_Handwritten.pdf",
      "INDEX.md",
    ]);
    expect(new Set(p.zipEntries.map((z) => z.toLowerCase())).size).toBe(p.zipEntries.length);
  });

  it("grouped by format: all printed first, then handwritten", () => {
    const p = planDualExport(SEL, opts({ order: "format", mode: "merged" }));
    expect(p.entries.map((e) => e.format)).toEqual(["printed", "printed", "printed", "printed", "printed", "handwritten", "handwritten"]);
    expect(p.zipEntries).toEqual([]);
    expect(p.totalPdfs).toBe(1);
  });

  it("handwritten only: topics without a note are unavailable, not exported; printed only has none", () => {
    const hw = planDualExport(SEL, opts({ format: "handwritten", mode: "zip" }));
    expect(hw.entries.map((e) => e.topicId)).toEqual(["guide:cte", "note:python-collections"]);
    expect(hw.unavailable).toHaveLength(3);
    expect(hw.zipEntries).toEqual(["SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained_Handwritten.pdf", "Python/Python/Python-collections_Handwritten.pdf", "INDEX.md"]);
    expect(hw.mergedParts).toEqual([]);
    expect(hw.totalPdfs).toBe(2);
    const pr = planDualExport(SEL, opts({ format: "printed", mode: "merged" }));
    expect(pr.unavailable).toEqual([]);
    expect(pr.handwrittenCount).toBe(0);
    const none = planDualExport(SEL.slice(2, 4), opts({ format: "handwritten" }));
    expect(none.entries).toEqual([]);
    expect(none.zipEntries).toEqual([]);
    expect(none.unavailable).toHaveLength(2);
  });

  it("merged parts split at the part size; duplicates in the selection count once", () => {
    const many = Array.from({ length: 45 }, (_, i) => S(`note:n${i}`, `Note ${i}`, "sql", "M"));
    const p = planDualExport([...many, many[0]], opts({ format: "printed", mode: "merged" }));
    expect(p.topics).toBe(45);
    expect(p.mergedParts.map((x) => x.length)).toEqual([40, 5]);
    expect(p.mergedFiles).toEqual(["dataforge-my-study-export-part-1-of-2.pdf", "dataforge-my-study-export-part-2-of-2.pdf"]);
  });

  it("sanitises names: no separators, reserved names, accents or empty segments", () => {
    expect(safeSegment("a/b\\c:d*e?f\"g<h>i|j")).toBe("a-b-c-d-e-f-g-h-i-j");
    expect(safeSegment("Café & crème")).toBe("Cafe-and-creme");
    expect(safeSegment("CON")).toBe("CON-file");
    expect(safeSegment("../..")).toBe("untitled");
    expect(safeSegment("x".repeat(100)).length).toBe(60);
    expect(safeSegment("Daily: Foundations")).toBe("Daily-Foundations");
  });

  it("INDEX.md lists course, module, topic, format, file; unavailable and failures with reasons", () => {
    const p = planDualExport(SEL.slice(0, 3), opts({ mode: "zip" }));
    const built = p.entries.slice(0, 3).map((e) => ({ key: e.key, zipPath: e.zipPath, pages: 4 }));
    const md = buildIndexMd(p, built, [{ entry: p.entries[3], reason: "boom" }], "2026-12-11");
    expect(md).toContain("# My study export");
    expect(md).toContain("3 PDFs from the DataForge Knowledge Library, generated 2026-12-11. Courses: SQL, Python.");
    expect(md).toContain("| Course | Module | Topic | Format | File | Pages |");
    expect(md).toContain("| SQL | Concept guides | SQL CTE (WITH Clause) Explained | Printed theory | SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained_Printed.pdf | 4 |");
    expect(md).toContain("| SQL | Concept guides | SQL CTE (WITH Clause) Explained | Handwritten notes |");
    expect(md).toContain("## Not available in a chosen format");
    expect(md).toContain("- Joins (`note:joins`): Handwritten notes: No published handwritten note for this topic yet.");
    expect(md).toContain("## Could not be built");
    expect(md).toContain("boom");
    expect(unavailableNotice(p.unavailable)).toBe("Not in this PDF (1 unavailable): Joins — handwritten notes (No published handwritten note for this topic yet).");
  });
});
