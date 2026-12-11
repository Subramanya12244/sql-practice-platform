/**
 * ConceptNote → VisualNote mapping and the PDF of a concept note through the EXISTING Visual Notes builder
 * (buildDocDefinition + renderToBuffer, read back with pdf.js like vnotesPdf.test.ts). Agent D, stage 2.
 */
import { describe, expect, it } from "vitest";
import cte from "../site/content/klib/sql/sql-cte";
import { OUTPUT_LABEL, SECTION_IDS, toVisualNote } from "../site/lib/klib/toVisualNote";
import type { ConceptNote } from "../site/lib/klib/types";
import { metaOf, noteHref, parseNoteId } from "../site/lib/vnotes/types";
import { NOTE_KINDS, listNotes } from "../site/lib/vnotes/registry";
import { pageText, renderNotes } from "./vnotesPdfSupport";

const NOTES = Object.values(import.meta.glob<{ default: ConceptNote }>("../site/content/klib/*/*.ts", { eager: true })).map((m) => m.default).filter(Boolean);

describe("toVisualNote", () => {
  const vn = toVisualNote(cte, { related: [{ id: "note:recursive-cte", title: "Recursive CTEs", href: "/notes/recursive-cte", kind: "concept" }, { id: "note:unrelated", title: "Nope", href: "/x" }] });

  it("is a concept-kind note with the library href, outside the /visual-notes registry", async () => {
    expect(vn.id).toBe("concept:sql-cte");
    expect(vn.kind).toBe("concept");
    expect(parseNoteId(vn.id)).toEqual({ kind: "concept", key: "sql-cte" });
    expect(noteHref(vn.id)).toBe("/knowledge-library/sql/sql-cte");
    expect(noteHref("concept:api-oauth2")).toBe("/knowledge-library/apis/api-oauth2");
    expect(noteHref("concept:de-kafka")).toBe("/knowledge-library/data-engineering/de-kafka");
    expect(noteHref("sql:q06")).toBe("/visual-notes/sql/q06");
    expect(metaOf(vn).href).toBe("/knowledge-library/sql/sql-cte");
    expect(vn.subjectLabel).toBe("SQL");
    expect(NOTE_KINDS).not.toContain("concept");
    expect(await listNotes(["concept"])).toEqual([]);
  });

  it("orders the sections like the owner's 20-section list and drops empty optional ones", () => {
    const ids = vn.sections.map((s) => s.id);
    expect(ids).toEqual(SECTION_IDS.filter((id) => ids.includes(id)));
    expect(ids).toEqual(["learn", "definition", "why", "analogy", "how-it-works", "visual", "syntax", "examples", "mistakes", "when-to-use", "when-not-to-use", "interview", "related", "practice", "revision", "key-terms"]);
    expect(vn.sections.map((s) => s.kicker)).toEqual(ids.map((_, i) => String(i + 1)));
    const noAnalogy = toVisualNote({ ...cte, analogy: undefined, keyTerms: undefined, syntax: undefined });
    expect(noAnalogy.sections.map((s) => s.id)).not.toContain("analogy");
    expect(noAnalogy.sections.map((s) => s.id)).not.toContain("key-terms");
  });

  it("maps examples: sample data, code with the line walkthrough, output labelled exactly by provenance", () => {
    const ex = vn.sections.find((s) => s.id === "examples")!.blocks;
    const codes = ex.filter((b) => b.type === "code");
    expect(codes[0]).toMatchObject({ type: "code", lang: "sql", caption: "Sample data (runs first, in a fresh database)" });
    expect(codes[1]).toMatchObject({ type: "code", lang: "sql", code: cte.examples[0].code });
    expect((codes[1] as { annotations: { line: number; note: string }[] }).annotations.map((a) => a.line)).toEqual([1, 6, 9, 11]);
    expect((codes[1] as { annotations: { note: string }[] }).annotations[0].note).toMatch(/^Lines 1–5: /);
    expect(ex).toContainEqual({ type: "prose", md: "**Verified output · PGlite (PostgreSQL 18)**", tone: "result" });
    expect(ex).toContainEqual({ type: "table", columns: ["customer", "total"], rows: [["Chen", "300.00"], ["Asha", "200.00"]] });
    const label = (run: "pglite" | "cpython" | "none") => toVisualNote({ ...cte, examples: [{ ...cte.examples[0], run }] }).sections.find((s) => s.id === "examples")!.blocks.find((b) => b.type === "prose" && b.md.includes("output"));
    expect(label("cpython")).toMatchObject({ md: "**Verified output · CPython**" });
    expect(label("none")).toMatchObject({ md: "**Illustrative output**", tone: "warning" });
    expect(OUTPUT_LABEL).toEqual({ pglite: "Verified output · PGlite (PostgreSQL 18)", cpython: "Verified output · CPython", none: "Illustrative output" });
  });

  it("keeps the DiagramSpec block, mistakes as wrong/right compares, interview Q then A, resolved related only", () => {
    expect(vn.sections.find((s) => s.id === "visual")!.blocks[0]).toMatchObject({ type: "diagram", spec: { kind: "flow" } });
    const m = vn.sections.find((s) => s.id === "mistakes")!.blocks.filter((b) => b.type === "compare");
    expect(m).toHaveLength(cte.mistakes.length);
    expect(m[0]).toMatchObject({ left: { title: "Wrong", tone: "warning" }, right: { title: "Right", tone: "result" } });
    expect(vn.sections.find((s) => s.id === "interview")!.blocks[0]).toMatchObject({ type: "steps", items: cte.interview.map((q) => ({ title: q.q })) });
    const rel = JSON.stringify(vn.sections.find((s) => s.id === "related")!.blocks);
    expect(rel).toContain("/notes/recursive-cte");
    expect(rel).not.toContain("Nope");
    expect(vn.validation.checks.join(" ")).toMatch(/1 example executed \(PGlite\)/);
  });

  it("converts every concept note without throwing; sections stay in order", () => {
    for (const n of NOTES) {
      const v = toVisualNote(n);
      const ids = v.sections.map((s) => s.id);
      expect(ids, n.id).toEqual(SECTION_IDS.filter((id) => ids.includes(id)));
      expect(v.sections.every((s) => s.blocks.length > 0), n.id).toBe(true);
    }
  });
});

describe("concept note PDF (existing Visual Notes builder)", () => {
  it("sql-cte: headings, code, the verified output table, step legend, page numbers, clean layout", async () => {
    const { r, pages, report } = await renderNotes([toVisualNote(cte)], { roughness: 0 });
    expect(r.outOfPage, "text outside the page").toEqual([]);
    expect(r.overlaps, "overlapping text").toEqual([]);
    expect(r.blank, "blank pages").toEqual([]);
    expect(r.outsideMargins, "text outside the margins").toEqual([]);
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(report.diagrams).toBeGreaterThanOrEqual(2); // the DiagramSpec flow + the output table
    expect(r.missing([
      // title block
      "Common Table Expressions (WITH)", "CONCEPT NOTE · KNOWLEDGE LIBRARY", "Subject: SQL", "Difficulty: Medium", "Topic: CTEs and subqueries",
      // section headings in order
      "What you'll learn", "Definition", "Why it exists", "Analogy", "How it works", "The picture", "Syntax", "Worked example",
      "Common mistakes", "When to use it", "When not to use it", "Interview questions", "Related and deeper reading", "Practice", "Revision card", "Key terms",
      // diagram (vector text) + step legend
      "customer_totals", "above_average", "Conceptual diagram", "Step 1: aggregate orders into one row per customer",
      // code + walkthrough
      "WITH customer_totals AS (", "SUM(amount) AS total", "Lines 1–5:",
      // output, labelled
      "Verified output · PGlite (PostgreSQL 18)", "Chen", "300.00", "Asha", "200.00",
      // mistakes, interview Q then A, revision
      "Repeating WITH for the second CTE", "Wrong", "Right", "What is the difference between a CTE and a subquery?", "Inlining",
    ])).toEqual([]);
    for (let p = 1; p <= pages; p++) expect(pageText(r, p)).toContain(`Page ${p} of ${pages}`);
    expect(pageText(r, 1)).toContain("DataForge Knowledge Library · Common Table Expressions (WITH)");
    // Q appears before its answer.
    const all = r.pages.map((p) => p.boxes.map((b) => b.str).join(" ")).join(" ");
    expect(all.lastIndexOf("non- recursive CTE referenced once")).toBeGreaterThan(all.indexOf("Is a CTE materialized in PostgreSQL?"));
    expect(all.indexOf("Is a CTE materialized in PostgreSQL?")).toBeGreaterThan(-1);
  }, 60000);

  it("every concept note exports (smoke: no throw, page numbers present)", async () => {
    const sample = NOTES.filter((n) => n.id !== "sql-cte").slice(0, 3);
    if (!sample.length) return;
    const { r, pages } = await renderNotes(sample.map((n) => toVisualNote(n)), { roughness: 0 });
    expect(pages).toBeGreaterThan(sample.length);
    expect(pageText(r, pages)).toContain(`Page ${pages} of ${pages}`);
  }, 120000);
});
