// @vitest-environment node
/**
 * Knowledge Library export (Agent F, stage 2). Real PDFs through the production pipeline: the export loader
 * (registry + toVisualNote) → the Visual Notes doc builder → pdfmake with the production fonts (same as the worker), read
 * back with pdf.js; combined books and ZIPs through the real buildStudyBook / buildNotesZip with that renderer, unzipped
 * with fflate.
 */
import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import {
  KLIB_PACK_LIMIT, PACK_SOURCE, buildPackBook, buildPackZip, classifyEntry, estimateConceptPages, exportDeps, loadExportNote, mergePack, parsePack,
  planPack, subjectPackItems, type PackItem,
} from "../site/lib/klib/export";
import { buildDocDefinition, type PdfOptions } from "../site/lib/vnotes/pdf/doc";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import type { RegistryDeps, RenderResult } from "../site/lib/vnotes/pdf";
import type { VisualNote } from "../site/lib/vnotes/types";
import { inspect } from "./pdfLayout";
import { handFiles, loadFont, pageText } from "./vnotesPdfSupport";
import type { ConceptNote } from "../site/lib/klib/types";

const NOTES = Object.values(import.meta.glob<{ default: ConceptNote }>("../site/content/klib/*/*.ts", { eager: true })).map((m) => m.default).filter((n) => n?.status === "published");
const item = (n: Pick<ConceptNote, "id" | "title" | "subject">): PackItem => ({ id: `klib:${n.id}`, title: n.title, href: `/knowledge-library/${n.subject}/${n.id}`, subject: n.subject, kind: "concept" });
const byId = (id: string) => NOTES.find((n) => n.id === id)!;

/** The worker's work, in Node: doc definition + pdfmake with disk fonts. */
async function nodeRender(notes: VisualNote[], o: PdfOptions): Promise<RenderResult> {
  const { def } = buildDocDefinition(notes, { generatedAt: "2026-12-11", roughness: 0, ...o });
  const { bytes, pages, fonts } = await renderToBuffer(def, handFiles(), loadFont);
  return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), pages, fonts };
}
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const allText = (r: Awaited<ReturnType<typeof inspect>>) => r.pages.map((p) => p.boxes.map((b) => b.str).join(" ")).join("\n");

/** Count vector path operators and raster images per page (pdf.js operator list). */
async function drawingOps(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true }).promise;
  const out: { paths: number; images: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const ops = await (await doc.getPage(i)).getOperatorList();
    let paths = 0, images = 0;
    for (const fn of ops.fnArray) {
      if (fn === pdfjs.OPS.constructPath) paths++;
      if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject) images++;
    }
    out.push({ paths, images });
  }
  await doc.destroy();
  return out;
}

describe("pack tray and classification", () => {
  it("classifies entry ids: concept notes and Visual Notes have a PDF path, everything else is excluded with a reason", () => {
    expect(classifyEntry("klib:sql-cte")).toEqual({ ok: true, noteId: "concept:sql-cte", label: "Concept note" });
    expect(classifyEntry("vn:sql:q06-top-customers")).toMatchObject({ ok: true, noteId: "sql:q06-top-customers" });
    expect(classifyEntry("vn:dataset:northwind")).toMatchObject({ ok: true, noteId: "dataset:northwind" });
    expect(classifyEntry("vn:subject:pandas")).toMatchObject({ ok: true, noteId: "subject:pandas" });
    const theory = classifyEntry("note:recursive-cte", "/notes/recursive-cte");
    expect(theory).toMatchObject({ ok: false, label: "Theory note" });
    expect(!theory.ok && theory.reason).toBe("Theory note: this page has no PDF version yet. Read it on its page: /notes/recursive-cte.");
    expect(classifyEntry("map:joins")).toMatchObject({ ok: false, reason: expect.stringMatching(/interactive/) });
    expect(classifyEntry("day:d041")).toMatchObject({ ok: false, label: "Daily lesson" });
    expect(classifyEntry("tool:api")).toMatchObject({ ok: false, label: "Interactive tool" });
    expect(classifyEntry("bogus")).toMatchObject({ ok: false });
    expect(classifyEntry("klib:../x")).toMatchObject({ ok: false });
  });

  it("parsePack validates stored data, dedups and caps; mergePack keeps order", () => {
    const a = { id: "klib:sql-cte", title: "CTE", href: "/knowledge-library/sql/sql-cte", subject: "sql", kind: "concept" };
    expect(parsePack("x")).toBeNull();
    expect(parsePack([a, a, { id: "evil", title: "x", href: "/x" }, { id: "klib:a", title: "x", href: "//evil.test" }, { ...a, id: "klib:b", subject: "nope" }]))
      .toEqual([a, { id: "klib:b", title: "CTE", href: a.href, kind: "concept" }]);
    const many = Array.from({ length: KLIB_PACK_LIMIT + 5 }, (_, i) => ({ id: `klib:n${i}`, title: `N${i}`, href: "/k" }));
    expect(parsePack(many)).toHaveLength(KLIB_PACK_LIMIT);
    const merged = mergePack([a as PackItem], [{ id: "klib:z", title: "Z", href: "/z" }, a as PackItem]);
    expect(merged.map((m) => m.id)).toEqual(["klib:sql-cte", "klib:z"]);
  });

  it("subject packs: every concept note, then only the ticked Visual Notes groups", () => {
    const e = (id: string) => ({ id, kind: "concept" as const, title: id, href: `/${id}`, subject: "sql" as const });
    const entries = [e("klib:a"), e("note:x"), e("vn:subject:sql"), e("vn:dataset:d1"), e("vn:sql:q1"), e("klib:b")];
    expect(subjectPackItems(entries).map((i) => i.id)).toEqual(["klib:a", "klib:b"]);
    expect(subjectPackItems(entries, ["overview", "problem"]).map((i) => i.id)).toEqual(["klib:a", "klib:b", "vn:subject:sql", "vn:sql:q1"]);
  });

  it("planPack lists exclusions before anything is built (theory page, unpublished id) and estimates pages", async () => {
    const plan = await planPack([
      item(byId("sql-cte")),
      { id: "note:recursive-cte", title: "Recursive CTEs", href: "/notes/recursive-cte" },
      { id: "klib:sql-does-not-exist", title: "Ghost", href: "/knowledge-library/sql/sql-does-not-exist" },
      item(byId("sql-cte")), // duplicate
      { id: "vn:sql:q06-top-customers", title: "Q06", href: "/visual-notes/sql/q06-top-customers" },
    ]);
    expect(plan.rows.map((r) => r.noteId)).toEqual(["concept:sql-cte", "sql:q06-top-customers"]);
    expect(plan.excluded.map((x) => [x.id, x.title])).toEqual([["note:recursive-cte", "Recursive CTEs"], ["concept:sql-does-not-exist", "Ghost"]]);
    expect(plan.excluded[0].reason).toMatch(/no PDF version/);
    expect(plan.excluded[1].reason).toMatch(/not published/);
    expect(plan.rows.every((r) => r.pages >= 1)).toBe(true);
    expect(plan.pages).toBe(plan.rows.reduce((a, r) => a + r.pages, 0));
  });
});

describe("single concept note PDF (read back with pdf.js)", () => {
  it("sql-joins: title, every section heading, code, verified output table, vector diagram, page numbers, clean layout", async () => {
    const n = byId("sql-joins");
    const vn = await loadExportNote("concept:sql-joins");
    expect(vn?.kind).toBe("concept");
    const { blob, pages } = await nodeRender([vn!], { title: vn!.title, includeSpoilers: true, siteUrl: "https://example.test" });
    const bytes = await bytesOf(blob);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    const r = await inspect(bytes);
    expect(r.pages.length).toBe(pages);
    expect(r.outOfPage).toEqual([]);
    expect(r.overlaps).toEqual([]);
    expect(r.blank).toEqual([]);
    const text = allText(r);
    // Headings (sections present in this note) and title block.
    const headings = vn!.sections.map((s) => s.heading);
    expect(headings).toEqual(expect.arrayContaining(["What you'll learn", "Definition", "How it works", "The picture", "Worked example", "Common mistakes", "Interview questions", "Revision card"]));
    expect(r.missing([n.title, "CONCEPT NOTE · KNOWLEDGE LIBRARY", ...headings])).toEqual([]);
    // Code (first line of each example) and the verified output table (header + first row).
    for (const ex of n.examples) {
      // Code is drawn token by token (syntax colours), so compare without whitespace.
      const first = ex.code.split("\n").find((l) => l.trim())!.replace(/\s+/g, "").slice(0, 30);
      expect(text.replace(/\s+/g, ""), `code of "${ex.title}"`).toContain(first);
      if (ex.output?.kind === "table") {
        expect(r.missing(ex.output.columns.slice(0, 3))).toEqual([]);
        expect(r.missing(ex.output.rows[0].slice(0, 2).filter((c): c is string | number => c !== null).map(String))).toEqual([]);
      }
    }
    expect(text).toContain("Verified output · PGlite (PostgreSQL 18)");
    // Diagram: its title is real text and it is drawn with vector paths, no raster images anywhere.
    const spec = n.visual.find((b) => b.type === "diagram") as { spec: { title: string } } | undefined;
    if (spec) expect(text).toContain(spec.spec.title.slice(0, 24));
    const ops = await drawingOps(bytes);
    expect(Math.max(...ops.map((o) => o.paths))).toBeGreaterThan(20);
    expect(ops.reduce((a, o) => a + o.images, 0)).toBe(0);
    // Page numbers on every page.
    for (let p = 1; p <= pages; p++) expect(pageText(r, p)).toContain(`Page ${p} of ${pages}`);
  }, 60000);

  it("python-generators (CPython output as text) and an API note with illustrative output keep their provenance labels", async () => {
    for (const id of ["python-generators", "api-status-codes"]) {
      const vn = (await loadExportNote(`concept:${id}`))!;
      const { blob, pages } = await nodeRender([vn], { title: vn.title, includeSpoilers: true });
      const r = await inspect(await bytesOf(blob));
      const text = allText(r);
      const n = byId(id);
      if (n.examples.some((e) => e.run === "cpython")) expect(text, id).toContain("Verified output · CPython");
      if (n.examples.some((e) => e.run === "none" && e.output)) expect(text, id).toContain("Illustrative output");
      expect(pageText(r, pages)).toContain(`Page ${pages} of ${pages}`);
    }
  }, 60000);
});

describe("combined book and ZIP (real buildStudyBook / buildNotesZip, Node renderer)", () => {
  const picks = ["sql-cte", "python-decorators", "api-idempotency"].map(byId);
  const pack: PackItem[] = [
    ...picks.map(item),
    { id: "note:recursive-cte", title: "Recursive CTEs", href: "/notes/recursive-cte" },
    { id: "map:joins", title: "Joins mind map", href: "/mindmaps/joins" },
    item({ id: "de-etl-vs-elt-fake", title: "Breaks at build time", subject: "data-engineering" }),
  ];
  const deps = async (): Promise<RegistryDeps> => {
    const d = await exportDeps();
    return {
      ...d,
      loadNoteById: async (id) => (id === "concept:de-etl-vs-elt-fake" ? Promise.reject(new Error("chunk failed to load")) : d.loadNoteById(id)),
      render: (notes, o) => nodeRender(notes, o),
    };
  };
  /** A plan whose last row fails while building (a load error during the export, not a pre-flight exclusion). */
  const planWithFailure = async () => {
    const plan = await planPack(pack.slice(0, 5));
    plan.rows.push({ item: pack[5], label: "Concept note", noteId: "concept:de-etl-vs-elt-fake", pages: 1, exact: false });
    return plan;
  };

  it("book: cover + contents list every note in order; the cover names exclusions and failures; page numbers throughout", async () => {
    const plan = await planWithFailure();
    expect(plan.excluded.map((e) => e.id)).toEqual(["note:recursive-cte", "map:joins"]);
    const steps: string[] = [];
    const r = await buildPackBook(plan, { title: "My study pack", siteUrl: "https://example.test" }, (p) => steps.push(`${p.phase}:${p.done}/${p.total}`), undefined, await deps());
    expect(r.requested).toBe(6);
    expect(r.parts).toHaveLength(1);
    expect(r.parts[0].noteIds).toEqual(picks.map((n) => `concept:${n.id}`));
    expect(r.missing).toEqual([{ id: "concept:de-etl-vs-elt-fake", reason: "chunk failed to load" }]);
    expect(r.excluded?.map((e) => e.id)).toEqual(["note:recursive-cte", "map:joins"]);
    expect(steps.at(-1)).toBe("render:4/4");
    const bytes = await bytesOf(r.parts[0].blob);
    const doc = await inspect(bytes);
    expect(doc.pages.length).toBe(r.parts[0].pages);
    const cover = pageText(doc, 1);
    expect(cover.replace(/\s+/g, "")).toContain("DATAFORGE·KNOWLEDGELIBRARY"); // letter-spaced kicker
    expect(cover).toContain("My study pack");
    expect(cover).toContain("Contents");
    // pdf.js splits words at soft hyphens and letter spacing: compare without whitespace.
    const flat = cover.replace(/\s+/g, "");
    const has = (t: string) => expect(flat).toContain(t.replace(/\s+/g, ""));
    has("1 note could not be included: concept:de-etl-vs-elt-fake.");
    has("Not in this PDF (2 selected items without a PDF version):");
    has("Recursive CTEs (note:recursive-cte): Theory note: this page has no PDF version yet.");
    has("Joins mind map (map:joins): Mind map: it is interactive and has no PDF version.");
    // Contents order = pack order, and each title appears again as a note title later.
    const pos = picks.map((n) => cover.indexOf(n.title.slice(0, 20)));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    const later = doc.pages.slice(1).map((p) => p.boxes.map((b) => b.str).join(" ")).join("\n");
    for (const n of picks) expect(later).toContain(n.title.slice(0, 20));
    const total = doc.pages.length;
    expect(total).toBeGreaterThan(picks.length * 2);
    for (let p = 2; p <= total; p++) expect(pageText(doc, p)).toContain(`Page ${p} of ${total}`);
  }, 120000);

  it("ZIP: one PDF per exportable note (count = requested − excluded − failed) and CONTENTS.txt lists every absence with its reason", async () => {
    const plan = await planWithFailure();
    const steps: string[] = [];
    const z = await buildPackZip(plan, { title: "My study pack" }, (p) => steps.push(`${p.phase}:${p.done}/${p.total}`), undefined, await deps());
    expect(z.requested).toBe(6);
    expect(z.files).toHaveLength(z.requested - plan.excluded.length - 1);
    expect(steps).toEqual(["render:0/4", "render:1/4", "render:2/4", "render:3/4", "zip:4/4"]);
    const files = unzipSync(await bytesOf(z.blob));
    const names = Object.keys(files).sort();
    expect(names).toEqual([...z.files.map((f) => f.name), "CONTENTS.txt"].sort());
    expect(z.files.map((f) => f.name.slice(0, 4))).toEqual(["001-", "002-", "003-"]);
    expect(names.filter((n) => n.endsWith(".pdf"))).toHaveLength(3);
    for (const n of names.filter((x) => x.endsWith(".pdf"))) {
      const doc = await inspect(files[n]);
      expect(doc.pages.length, n).toBeGreaterThan(1);
      expect(pageText(doc, doc.pages.length)).toContain(`Page ${doc.pages.length} of ${doc.pages.length}`);
    }
    const contents = strFromU8(files["CONTENTS.txt"]);
    expect(contents).toContain(`My study pack: 3 PDFs from ${PACK_SOURCE}`);
    for (const f of z.files) expect(contents).toContain(`${f.name}  (${f.pages} pages)  ${f.noteId}`);
    expect(contents).toMatch(/Not included \(could not be loaded\):\nconcept:de-etl-vs-elt-fake: chunk failed to load/);
    expect(contents).toMatch(/Not included \(no PDF version, excluded before the export\):\nRecursive CTEs \(note:recursive-cte\): Theory note: this page has no PDF version yet\. Read it on its page: \/notes\/recursive-cte\.\nJoins mind map \(map:joins\): Mind map: it is interactive/);
  }, 120000);

  it("a selection with nothing exportable fails with the reasons instead of an empty file", async () => {
    const plan = await planPack([{ id: "note:recursive-cte", title: "Recursive CTEs", href: "/notes/recursive-cte" }]);
    await expect(buildPackZip(plan, { title: "x" }, undefined, undefined, await deps())).rejects.toThrow(/Nothing to export\. Not in this PDF .*Recursive CTEs/);
    await expect(buildPackBook(plan, { title: "x" }, undefined, undefined, await deps())).rejects.toThrow(/Nothing to export/);
  });
});

describe("page estimate", () => {
  it("is within a factor of 1.3 of the real page count on one note per subject", async () => {
    const sample = ["sql-window-functions", "python-async", "api-oauth2", "de-kafka", "pandas-groupby", "dev-docker"].map((id) => NOTES.find((n) => n.id === id) ?? NOTES.find((n) => n.id.startsWith(id.split("-")[0])));
    const rows: string[] = [];
    for (const n of sample.filter((x): x is ConceptNote => !!x)) {
      const vn = (await loadExportNote(`concept:${n.id}`))!;
      const { pages } = await nodeRender([vn], { title: vn.title, includeSpoilers: true });
      const est = estimateConceptPages(vn);
      rows.push(`${n.id}: est ${est}, real ${pages}`);
      expect(est / pages, `${n.id}: estimate ${est}, real ${pages}`).toBeGreaterThan(1 / 1.3);
      expect(est / pages, `${n.id}: estimate ${est}, real ${pages}`).toBeLessThan(1.3);
    }
    if (process.env.KLX_VERBOSE) console.log(rows.join("\n"));
  }, 180000);
});
