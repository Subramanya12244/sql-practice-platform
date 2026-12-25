// @vitest-environment node
/**
 * G (dual-format library): printed PDFs and merged printed + handwritten PDFs, through the production pipeline: the existing
 * content loaders (loadPrinted) → buildDualDoc (the worker's `dual` request) → pdfmake with the production fonts (as the
 * worker) → read back with pdf.js. Then the whole export run (runDualExport + buildZipBlob) with Node renderers, unzipped
 * with fflate: exact entry list, INDEX.md, every PDF parsed; failures, retry and cancel.
 */
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { loadPrinted } from "../site/lib/dual/printedSource";
import { buildDualDoc, buildPrintedDoc, markdownContent, newCtx, stripHtml, type DualDocOptions, type DualDocPart } from "../site/lib/dual/printedPdf";
import { loadHandwritten } from "../site/lib/dual/registry";
import { hwToVisualNote } from "../site/lib/dual/toVisualNote";
import { planDualExport } from "../site/lib/dual/exportPlan";
import { subjectMeta } from "../site/lib/klib/subjects";
import { buildDocDefinition } from "../site/lib/vnotes/pdf/doc";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import type { VisualNote } from "../site/lib/vnotes/types";
import { buildZipBlob, emptyRunState, failedKeys, runDualExport, type RunDeps } from "../site/components/dual/export/runDual";
import { handFiles, loadFont } from "./vnotesPdfSupport";

const flat = (s: string) => s.replace(/\s+/g, "");
async function pdfText(bytes: Uint8Array): Promise<{ pages: number; text: string[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true }).promise;
  const text: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) text.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ("str" in it ? it.str : "")).join(" "));
  const pages = doc.numPages;
  await doc.destroy();
  return { pages, text };
}
const O: DualDocOptions = { title: "Test export", generatedAt: "2026-12-11", siteUrl: "https://example.test" };
async function renderParts(parts: DualDocPart[], o: DualDocOptions = O) {
  const { def, report } = buildDualDoc(parts, o);
  const out = await renderToBuffer(def, handFiles(), loadFont);
  return { ...out, report, read: await pdfText(out.bytes) };
}
async function hw(id: string): Promise<VisualNote> {
  const n = await loadHandwritten(id, true); // preview: the exemplar is a draft; nothing is published yet
  if (!n) throw new Error(`no note ${id}`);
  return hwToVisualNote(n);
}

describe("loadPrinted (existing loaders, nothing copied)", () => {
  it("every source type resolves; unknown ids are null", async () => {
    const cases: [string, string, string][] = [
      ["note:left-join", "md", "/notes/left-join"], ["guide:cte", "md", "/concepts/cte"], ["lesson:ctes", "md", "/learn/ctes"],
      ["pattern:anti-join", "md", "/patterns/anti-join"], ["day:d001", "md", "/daily/day/1"], ["map:aggregation", "mindmap", "/mindmaps/aggregation"],
      ["shortcut:joins", "shortcut-json", "/shortcuts#sc-joins"], ["shortcut:comparisons", "md", "/shortcuts/comparisons"], ["cheatsheet:main", "md", "/cheatsheet"],
    ];
    for (const [id, format, href] of cases) {
      const p = await loadPrinted(id);
      expect(p, id).not.toBeNull();
      expect(p!.format, id).toBe(format);
      expect(p!.href, id).toBe(href);
      expect(p!.title.length, id).toBeGreaterThan(2);
      if (format === "md") expect(p!.md!.length, id).toBeGreaterThan(200);
    }
    const lesson = await loadPrinted("lesson:ctes");
    expect(lesson!.md).toMatch(/> \*\*Exercise 1\.\*\*/); // exercises keep their prompt; the solution stays behind the page's reveal
    const day = await loadPrinted("day:d001");
    expect(day!.md).toMatch(/^## Objectives/m);
    for (const id of ["note:does-not-exist", "vn:sql:q1", "cheatsheet:other", "day:d999", "map:nope", "shortcut:nope"]) expect(await loadPrinted(id), id).toBeNull();
  });
});

describe("printed PDF builder", () => {
  it("markdown subset: headings, lists, tables, code, quotes, mermaid source, html as text", () => {
    const c = newCtx(O);
    const md = "# T\n\n## Heading two\n\nText **bold** and `code`.\n\n- a\n  - nested\n- b\n\n1. one\n2. two\n\n| x | y |\n|---|---|\n| 1 | a \\| b |\n\n```sql\nSELECT 1;\n```\n\n> quote\n\n```mermaid\ngraph LR; A-->B\n```\n\n---\n\n<details><summary>Q?</summary>A.</details>\n";
    const out = markdownContent(md, c);
    expect(c.report.headings).toEqual(["T", "Heading two"]);
    expect(c.report.tables).toBe(1);
    expect(c.report.codeBlocks).toBe(2);
    expect(c.report.mermaid).toBe(1);
    expect(JSON.stringify(out)).toContain("a | b");
    expect(stripHtml("<details><summary>Q?</summary>A.</details>")).toBe("Q? — Answer: A.");
  });

  it("guide (markdown): real PDF with every ## heading, code, page numbers", async () => {
    const src = (await loadPrinted("guide:cte"))!;
    const { def, report } = buildPrintedDoc([{ ...src, course: "SQL", module: "Concept guides" }], O);
    const r = await renderToBuffer(def, handFiles(), loadFont);
    const { pages, text } = await pdfText(r.bytes);
    expect(pages).toBeGreaterThan(1);
    expect(r.pages).toBe(pages);
    const all = flat(text.join(" "));
    for (const h of ["Syntax", "Example", "How it works", "Common mistakes", "Interview questions", "What is the difference between a CTE and a subquery?"]) expect(all).toContain(flat(h));
    expect(report.headings.length).toBeGreaterThan(6);
    expect(all).toContain(flat("PRINTED THEORY · SQL · Concept guides"));
    expect(all).toContain(flat(src.title));
    expect(all).toContain("WITH");
    expect(all).toContain(flat("https://example.test/concepts/cte"));
    for (let p = 1; p <= pages; p++) expect(flat(text[p - 1])).toContain(`Page${p}of${pages}`);
  });

  it("mind map JSON and shortcut JSON become outline and items", async () => {
    const map = (await loadPrinted("map:aggregation"))!;
    const sc = (await loadPrinted("shortcut:joins"))!;
    const r = await renderParts([{ kind: "printed", source: map }, { kind: "printed", source: sc }]);
    const all = flat(r.read.text.join(" "));
    for (const b of map.map!.root.children ?? []) expect(all).toContain(flat(b.label));
    for (const it of sc.shortcut!.items) expect(all).toContain(flat(it.operation));
    expect(all).toContain("Contents"); // two parts: cover + contents
  });

  it("two handwritten notes in one merged PDF: every node id is unique and the PDF renders (no 'already exists' stall)", async () => {
    const a = await hw("guide:cte");
    const b = await hw("note:left-join");
    const parts: DualDocPart[] = [
      { kind: "handwritten", note: a, title: a.title, href: "/concepts/cte", course: "SQL", module: "Concept guides" },
      { kind: "handwritten", note: b, title: b.title, href: "/notes/left-join", course: "SQL", module: "Notes" },
    ];
    const { def } = buildDualDoc(parts, O);
    const ids: string[] = [];
    const walk = (x: unknown) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (x && typeof x === "object") {
        const id = (x as { id?: unknown }).id;
        if (typeof id === "string") ids.push(id);
        Object.values(x).forEach(walk);
      }
    };
    walk(def.content);
    expect(ids.length).toBeGreaterThan(2);
    expect(ids.length - new Set(ids).size).toBe(0);
    const r = await renderParts(parts);
    expect(r.read.pages).toBeGreaterThan(1);
  }, 120_000);

  it("merged printed + handwritten: cover, course, contents, both formats, notebook part in the hand font", async () => {
    const printed = (await loadPrinted("guide:cte"))!;
    const note = await hw("guide:cte");
    const r = await renderParts([
      { kind: "printed", source: { ...printed, course: "SQL", module: "Concept guides" } },
      { kind: "handwritten", note, title: printed.title, href: "/concepts/cte", course: "SQL", module: "Concept guides" },
    ], { ...O, cover: true, subtitle: "Printed theory and handwritten notes", notice: "Not in this PDF (1 unavailable): Joins — handwritten notes (No published handwritten note for this topic yet)." });
    const cover = flat(r.read.text[0]);
    expect(cover).toContain(flat("DATAFORGE · KNOWLEDGE LIBRARY"));
    expect(cover).toContain(flat("Course: SQL"));
    expect(cover).toContain(flat("1 topic · 1 printed · 1 handwritten"));
    expect(cover).toContain(flat("Not in this PDF (1 unavailable): Joins"));
    expect(cover).toContain("Contents");
    const all = flat(r.read.text.join(" "));
    expect(all).toContain(flat("PRINTED THEORY"));
    expect(all).toContain(flat("HANDWRITTEN NOTES"));
    for (const s of note.sections.slice(0, 3)) expect(all).toContain(flat(s.heading));
    expect(r.report).toMatchObject({ printed: 1, handwritten: 1 });
    expect(r.fonts.hand).not.toBe("none");
    for (let p = 2; p <= r.read.pages; p++) expect(flat(r.read.text[p - 1])).toContain(`Page${p}of${r.read.pages}`);
  }, 60_000);
});

describe("export run: merged + ZIP from one plan", () => {
  const nodeDeps = (fail?: Set<string>): RunDeps => ({
    loadPrinted: async (id) => (fail?.has(id) ? Promise.reject(new Error("simulated network error")) : loadPrinted(id)),
    loadHandwritten: async (id, subject) => { const n = await loadHandwritten(id, true); return n ? hwToVisualNote(n, { subject }) : null; },
    renderDual: async (parts, o) => {
      const { def } = buildDualDoc(parts, { ...o, generatedAt: "2026-12-11" });
      const r = await renderToBuffer(def, handFiles(), loadFont);
      return { blob: new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), pages: r.pages };
    },
    renderNote: async (note) => {
      const { def } = buildDocDefinition([note], { title: note.title, includeSpoilers: true, generatedAt: "2026-12-11" });
      const r = await renderToBuffer(def, handFiles(), loadFont);
      return { blob: new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), pages: r.pages };
    },
    generatedAt: "2026-12-11",
  });
  const sel = [
    { id: "guide:cte", title: "SQL CTE", href: "/concepts/cte", course: "sql" as const, module: "Concept guides" },
    { id: "shortcut:joins", title: "Joins shortcuts", href: "/shortcuts#sc-joins", course: "sql" as const, module: "Shortcuts" },
  ];
  const plan = planDualExport(sel, {
    format: "both", order: "topic", mode: "both", title: "Run test",
    availability: (id) => ({ printed: true, handwritten: id === "guide:cte" }), courseLabel: (c) => subjectMeta(c).label,
  });

  it("builds the merged PDF and the exact ZIP; INDEX.md lists files and the unavailable topic", async () => {
    const state = emptyRunState();
    const seen: string[] = [];
    await runDualExport(plan, nodeDeps(), state, (p) => { if (p.current) seen.push(`${p.current.format}:${p.current.title}`); });
    expect(state.failures).toEqual([]);
    expect([...state.parts.values()]).toHaveLength(1);
    expect(seen).toContain("handwritten:SQL CTE");
    expect(seen).toContain("merged:Run test");
    const merged = await pdfText(new Uint8Array(await state.parts.get(0)!.blob.arrayBuffer()));
    const all = flat(merged.text.join(" "));
    expect(all).toContain(flat("Not in this PDF (1 unavailable): Joins shortcuts — handwritten notes"));
    expect(all).toContain(flat("PRINTED THEORY"));
    expect(all).toContain(flat("HANDWRITTEN NOTES"));
    const zip = await buildZipBlob(plan, state, "2026-12-11");
    const files = unzipSync(new Uint8Array(await zip.blob.arrayBuffer()));
    expect(Object.keys(files)).toEqual([
      "SQL/Concept-guides/SQL-CTE_Printed.pdf", "SQL/Concept-guides/SQL-CTE_Handwritten.pdf", "SQL/Shortcuts/Joins-shortcuts_Printed.pdf", "INDEX.md",
    ]);
    for (const n of Object.keys(files).filter((x) => x.endsWith(".pdf"))) {
      expect(strFromU8(files[n].slice(0, 5))).toBe("%PDF-");
      const r = await pdfText(files[n]);
      expect(r.pages, n).toBeGreaterThan(0);
      expect(flat(r.text[r.pages - 1])).toContain(`Page${r.pages}of${r.pages}`);
    }
    const index = strFromU8(files["INDEX.md"]);
    expect(index).toContain("| SQL | Concept guides | SQL CTE | Printed theory | SQL/Concept-guides/SQL-CTE_Printed.pdf |");
    expect(index).toContain("| SQL | Concept guides | SQL CTE | Handwritten notes | SQL/Concept-guides/SQL-CTE_Handwritten.pdf |");
    expect(index).toContain("- Joins shortcuts (`shortcut:joins`): Handwritten notes: No published handwritten note for this topic yet.");
    expect(index).not.toContain("Could not be built");
  }, 120_000);

  it("a failing item is reported, never skipped silently; Retry failed rebuilds it; Cancel throws AbortError", async () => {
    const state = emptyRunState();
    await runDualExport(plan, nodeDeps(new Set(["shortcut:joins"])), state, () => {});
    expect([...failedKeys(state)]).toEqual(["shortcut:joins|printed"]);
    expect(state.failures[0].reason).toBe("simulated network error");
    const z1 = unzipSync(new Uint8Array(await (await buildZipBlob(plan, state, "2026-12-11")).blob.arrayBuffer()));
    expect(Object.keys(z1)).not.toContain("SQL/Shortcuts/Joins-shortcuts_Printed.pdf");
    expect(strFromU8(z1["INDEX.md"])).toContain("## Could not be built");
    const cover = await pdfText(new Uint8Array(await state.parts.get(0)!.blob.arrayBuffer()));
    expect(flat(cover.text[0])).toContain(flat("Could not be built (1): Joins shortcuts — printed theory (simulated network error)"));
    await runDualExport(plan, nodeDeps(), state, () => {}, undefined, failedKeys(state));
    expect(state.failures).toEqual([]);
    const z2 = unzipSync(new Uint8Array(await (await buildZipBlob(plan, state, "2026-12-11")).blob.arrayBuffer()));
    expect(Object.keys(z2)).toContain("SQL/Shortcuts/Joins-shortcuts_Printed.pdf");
    const ac = new AbortController();
    ac.abort();
    await expect(runDualExport(plan, nodeDeps(), emptyRunState(), () => {}, ac.signal)).rejects.toMatchObject({ name: "AbortError" });
  }, 180_000);
});

// J3 (production closure, Dec 25): merged PDFs with more parts, order, page counts, and errors that reach the UI as failures.
describe("merged PDF: three notes, mixed order, build errors surface", () => {
  const hwPart = (n: VisualNote, href: string): DualDocPart => ({ kind: "handwritten", note: n, title: n.title, href, course: "SQL", module: "Concept guides" });
  /**
   * Last index of each needle in the flattened text (-1 when absent). The last one is in the part's own pages (the contents list
   * comes first), and parts are contiguous, so these indexes are in the parts' order exactly when the PDF keeps that order.
   */
  const positions = (text: string, needles: string[]) => needles.map((t) => text.lastIndexOf(flat(t)));

  it("three handwritten notes: unique ids, every note in the given order, more pages than any single note", async () => {
    const notes = [await hw("guide:cte"), await hw("note:left-join"), await hw("guide:correlated-subquery")];
    const parts = notes.map((n, i) => hwPart(n, `/x/${i}`));
    const { def } = buildDualDoc(parts, { ...O, cover: true });
    const ids: string[] = [];
    const walk = (x: unknown) => {
      if (Array.isArray(x)) return x.forEach(walk);
      if (x && typeof x === "object") { const id = (x as { id?: unknown }).id; if (typeof id === "string") ids.push(id); Object.values(x).forEach(walk); }
    };
    walk(def.content);
    expect(ids.length - new Set(ids).size).toBe(0);
    const merged = await renderParts(parts, { ...O, cover: true });
    expect(merged.report.handwritten).toBe(3);
    const single = await renderParts([parts[0]]);
    expect(merged.read.pages).toBeGreaterThan(single.read.pages);
    // Each note's title, in the order given.
    expect(new Set(notes.map((n) => n.title)).size).toBe(3);
    const body = flat(merged.read.text.join(" "));
    const pos = positions(body, notes.map((n) => n.title));
    expect(pos.every((p) => p >= 0), JSON.stringify(pos)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    for (let p = 2; p <= merged.read.pages; p++) expect(flat(merged.read.text[p - 1])).toContain(`Page${p}of${merged.read.pages}`);
  }, 180_000);

  it("printed, handwritten, printed: the parts keep the order they were given", async () => {
    const a = (await loadPrinted("guide:cte"))!;
    const b = await hw("note:left-join");
    const c = (await loadPrinted("guide:correlated-subquery"))!;
    const r = await renderParts([
      { kind: "printed", source: { ...a, course: "SQL", module: "Concept guides" } },
      hwPart(b, "/notes/left-join"),
      { kind: "printed", source: { ...c, course: "SQL", module: "Concept guides" } },
    ], { ...O, cover: true });
    expect(r.report).toMatchObject({ printed: 2, handwritten: 1 });
    const body = flat(r.read.text.join(" "));
    const pos = positions(body, [a.title, b.title, c.title]);
    expect(pos.every((p) => p >= 0), JSON.stringify(pos)).toBe(true);
    expect([...pos].sort((x, y) => x - y)).toEqual(pos);
  }, 120_000);

  it("a document pdfmake cannot build rejects promptly (no silent stall)", async () => {
    // Two nodes with one id: the 'already exists' failure the merged export once stalled on.
    const def = { content: [{ text: "a", id: "same" }, { text: "b", id: "same" }] } as unknown as Parameters<typeof renderToBuffer>[0];
    const outcome = await Promise.race([
      renderToBuffer(def, handFiles(), loadFont).then(() => "built", (e: unknown) => `rejected: ${(e as Error).message}`),
      new Promise<string>((r) => setTimeout(() => r("stalled"), 30_000)),
    ]);
    // Before the fix this stalled: pdfmake threw inside its own promise callback and getBuffer never called back.
    expect(outcome).toBe("rejected: Node id 'same' already exists");
  }, 60_000);

  it("a merged build that throws becomes a failure with its reason for every section (the list the export UI shows), never a hang", async () => {
    const plan = planDualExport([{ id: "guide:cte", title: "SQL CTE", href: "/concepts/cte", course: "sql" as const, module: "Concept guides" }], {
      format: "printed", order: "topic", mode: "merged", title: "Broken run", availability: () => ({ printed: true, handwritten: false }), courseLabel: (c) => subjectMeta(c).label,
    });
    const state = emptyRunState();
    const deps: RunDeps = {
      loadPrinted, loadHandwritten: async () => null,
      renderDual: async () => { throw new Error("Node with id \"x\" already exists"); },
      renderNote: async () => { throw new Error("unused"); },
      generatedAt: "2026-12-11",
    };
    await runDualExport(plan, deps, state, () => {});
    expect(state.parts.size).toBe(0);
    expect(state.failures.map((f) => f.reason)).toEqual(['Merged PDF part 1: Node with id "x" already exists']);
    expect([...failedKeys(state)]).toEqual(["guide:cte|printed"]);
  }, 60_000);
});
