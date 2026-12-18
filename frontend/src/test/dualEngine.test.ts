// @vitest-environment node
/**
 * Dual-format engine (Agent B, docs/roadmap/DUAL_FORMAT_CONTRACT.md §2): hrefs for all 505 printed sources, the status list,
 * HandwrittenNote → VisualNote, a real PDF of the exemplar through the existing pipeline (doc builder + pdfmake + pdf.js read
 * back, buildStudyBook, buildNotesZip), the /handwritten routes (published fixture renders; draft/review/unknown → 404), the
 * index `formats` field, and the release rule: default builds never prerender or serve draft or review notes.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { allPaths, render, setJsonFetcher } from "../site/entry-server";
import { listPrintedSources, normCode } from "./dualSources";
import { bothHref, handwrittenHref, parseSourceId, printedHref, SHORTCUT_PAGES } from "../site/lib/dual/hrefs";
import {
  DUAL_PREVIEW, buildDualStatus, handwrittenModules, handwrittenPath, handwrittenPaths, hasPublished, listAvailable, loadAllHandwritten, loadHandwritten,
  servable, statusOf, type DualStatusFile,
} from "../site/lib/dual/registry";
import { formatsOf } from "../site/lib/dual/formats";
import { HW_PRINTED_ID, HW_REVISION_ID, hwToVisualNote } from "../site/lib/dual/toVisualNote";
import { OUTPUT_LABEL } from "../site/lib/klib/toVisualNote";
import type { HandwrittenNote } from "../site/lib/dual/types";
import { noteHref, parseNoteId, type VisualNote, type NoteId } from "../site/lib/vnotes/types";
import { buildDocDefinition, type PdfOptions } from "../site/lib/vnotes/pdf/doc";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import { buildNotesZip, buildStudyBook, type RegistryDeps, type RenderResult } from "../site/lib/vnotes/pdf";
import { inspect } from "./pdfLayout";
import { handFiles, loadFont, pageText } from "./vnotesPdfSupport";
import { buildEntries } from "../site/lib/klib/adapters";
import { loadSources } from "../../scripts/klibIndexBuild";
import cte from "../site/content/handwritten/guide/cte";
import dualFile from "../site/content/klib/generated/dual.json";

const FRONTEND = path.resolve(__dirname, "../..");
const SOURCES = listPrintedSources();
let prerendered: Set<string>;

beforeAll(async () => {
  setJsonFetcher(async (p) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
  prerendered = new Set(await allPaths());
}, 180_000);

/** A published copy of the exemplar (test only: the file itself stays a draft until QA). */
const PUBLISHED: HandwrittenNote = { ...cte, status: "published", review: { content: "passed", visual: "passed", reviewer: "H-test" } };
/** D: a draft copy of the exemplar (the file itself was published by QA on 2026-12-16; draft behaviour is tested on this copy). */
const DRAFT_CTE: HandwrittenNote = { ...cte, status: "draft", review: { content: "pending", visual: "pending" } };
/** Temporarily serve `note` from the module map the registry reads (same module instance the routes import). */
async function withModule<T>(note: HandwrittenNote, run: () => Promise<T>): Promise<T> {
  const p = parseSourceId(note.sourceId)!;
  const key = handwrittenPath(p.type, p.ref);
  const before = handwrittenModules[key];
  handwrittenModules[key] = async () => note;
  try { return await run(); } finally { if (before) handwrittenModules[key] = before; else delete handwrittenModules[key]; }
}

describe("hrefs", () => {
  it("covers the in-scope inventory (505 sources)", () => {
    expect(SOURCES).toHaveLength(505);
  });

  it("every printed source resolves to an existing prerendered printed route (shortcut categories: an #sc- anchor on /shortcuts)", () => {
    const bad: string[] = [];
    for (const s of SOURCES) {
      const h = printedHref(s.sourceId);
      if (!h) { bad.push(`${s.sourceId}: no href`); continue; }
      if (!prerendered.has(h.split("#")[0])) bad.push(`${s.sourceId} → ${h} is not prerendered`);
      if (s.type === "shortcut") expect(h, s.sourceId).toBe(s.format === "md" ? `/shortcuts/${s.ref}` : `/shortcuts#sc-${s.ref}`);
    }
    expect(bad).toEqual([]);
    const pages = SOURCES.filter((s) => s.type === "shortcut" && s.format === "md").map((s) => s.ref).sort();
    expect(pages).toEqual([...SHORTCUT_PAGES].sort());
  });

  it("shortcut category anchors exist on the rendered /shortcuts page", async () => {
    const { html } = await render("/shortcuts");
    for (const s of SOURCES.filter((x) => x.type === "shortcut" && x.format === "shortcut-json")) expect(html, s.sourceId).toContain(`id="sc-${s.ref}"`);
  }, 60_000);

  it("printed hrefs equal the Knowledge Library entries' source.href (one topic id, two formats)", async () => {
    const entries = new Map(buildEntries(await loadSources()).map((e) => [e.id, e]));
    const bad = SOURCES.filter((s) => entries.get(s.sourceId)?.source.href !== printedHref(s.sourceId)).map((s) => `${s.sourceId}: entry ${entries.get(s.sourceId)?.source.href} vs ${printedHref(s.sourceId)}`);
    expect(bad).toEqual([]);
  }, 120_000);

  it("handwritten and both hrefs; bad ids are rejected", () => {
    expect(handwrittenHref("guide:cte")).toBe("/handwritten/guide/cte");
    expect(bothHref("day:d001")).toBe("/handwritten/day/d001/both");
    expect(printedHref("day:d001")).toBe("/daily/day/1");
    expect(printedHref("lesson:ctes")).toBe("/learn/ctes");
    expect(printedHref("cheatsheet:main")).toBe("/cheatsheet");
    for (const bad of ["guide", "klib:sql-cte", "guide:../x", "cheatsheet:other", "day:zzz"]) expect(printedHref(bad), bad).toBeNull();
    expect(() => handwrittenHref("vn:sql:x")).toThrow();
    expect(parseNoteId("handwritten:guide:cte")).toEqual({ kind: "handwritten", key: "guide:cte" });
    expect(noteHref("handwritten:guide:cte" as NoteId)).toBe("/handwritten/guide/cte");
  });
});

describe("status list and release rule", () => {
  it("dual.json matches the note files (run npm run klib:index when this fails)", async () => {
    const all = await loadAllHandwritten();
    expect(dualFile).toEqual(buildDualStatus(all.map((a) => a.note)));
  });

  it("default builds serve and prerender only published notes (never draft or review)", async () => {
    expect(DUAL_PREVIEW, "VITE_DF_DUAL_PREVIEW must be unset for tests and deploy builds").toBe(false);
    const file = dualFile as DualStatusFile;
    expect(listAvailable()).toEqual(file.published);
    const hw = [...prerendered].filter((p) => p.startsWith("/handwritten/"));
    expect(hw.sort()).toEqual(file.published.flatMap((id) => [handwrittenHref(id), bothHref(id)]).sort());
    for (const [id, status] of Object.entries(file.preview)) {
      expect(status === "draft" || status === "review").toBe(true);
      expect(hasPublished(id), id).toBe(false);
      expect(prerendered.has(handwrittenHref(id)), id).toBe(false);
      expect(await loadHandwritten(id), id).toBeNull();
      expect(formatsOf(id)?.handwritten, id).toBeUndefined();
    }
    expect(servable("draft", false) || servable("review", false)).toBe(false);
    expect(servable("published", false)).toBe(true);
  });

  it("preview builds add draft and review notes (QA only)", async () => {
    expect(servable("draft", true) && servable("review", true)).toBe(true);
    const file = dualFile as DualStatusFile;
    expect(listAvailable(true)).toEqual([...file.published, ...Object.keys(file.preview)].sort());
    // D: any committed unpublished note (guide:cte, the old pin, is published now).
    const [unpub, st] = Object.entries(file.preview)[0] ?? [];
    if (unpub) {
      expect(handwrittenPaths(true)).toContain(handwrittenHref(unpub));
      expect((await loadHandwritten(unpub, true))?.sourceId).toBe(unpub);
      expect(statusOf(unpub)).toBe(st);
    }
  });

  it("built dist folders never contain unpublished handwritten pages unless they were preview builds", () => {
    for (const dist of ["dist-site"]) {
      const dir = path.join(FRONTEND, dist, "handwritten");
      if (!existsSync(dir)) continue;
      for (const type of readdirSync(dir)) for (const ref of readdirSync(path.join(dir, type))) {
        const f = path.join(dir, type, ref, "index.html");
        if (existsSync(f)) expect(readFileSync(f, "utf8"), `${dist}/handwritten/${type}/${ref}`).not.toContain('data-testid="hw-preview-banner"');
      }
    }
  });
});

describe("hwToVisualNote (exemplar guide:cte)", () => {
  const vn = hwToVisualNote(DRAFT_CTE);

  it("maps identity and sections 1:1, then Quick revision and Printed version", () => {
    expect(vn.id).toBe("handwritten:guide:cte");
    expect(vn.kind).toBe("handwritten");
    expect(vn.subject).toBe("sql");
    expect(vn.subjectLabel).toBe("SQL");
    expect(vn.title).toBe(cte.title);
    expect(vn.validation.status).toBe("needs-review");
    expect(vn.sections.map((s) => s.id)).toEqual([...cte.sections.map((s) => s.id), HW_REVISION_ID, HW_PRINTED_ID]);
    cte.sections.forEach((s, i) => {
      const o = vn.sections[i];
      expect(o.heading).toBe(s.heading);
      expect(o.kicker).toBe(s.kicker ?? String(i + 1));
      expect(o.tone).toBe(s.tone);
      expect(o.layout).toBe(s.layout);
    });
    const rev = vn.sections.at(-2)!;
    expect(rev.heading).toBe("Quick revision");
    expect(rev.blocks).toEqual([{ type: "bullets", style: "check", items: cte.takeaways, tone: "result" }]);
    const printed = vn.sections.at(-1)!;
    expect(printed.heading).toBe("Printed version");
    expect(JSON.stringify(printed.blocks)).toContain("(/concepts/cte)");
    expect(vn.related).toEqual([]);
  });

  it("passes blocks through verbatim (code stays code)", () => {
    const code = (n: { sections: { blocks: unknown[] }[] }) => n.sections.flatMap((s) => s.blocks).filter((b): b is { type: "code"; code: string } => (b as { type: string }).type === "code").map((b) => normCode(b.code));
    for (const c of code(cte)) expect(code(vn)).toContain(c);
  });

  it("expands example blocks exactly like concept-note examples (setup, walkthrough, OUTPUT_LABEL)", () => {
    const withEx: HandwrittenNote = {
      ...cte,
      sections: [...cte.sections, {
        id: "extra", heading: "Extra", covers: [],
        blocks: [
          { type: "example", example: { title: "Count rows", lang: "sql", setup: "CREATE TABLE t (x int); INSERT INTO t VALUES (1),(2);", code: "SELECT\n  COUNT(*) AS n\nFROM t;", run: "pglite", output: { kind: "table", columns: ["n"], rows: [[2]] }, walkthrough: [{ lines: [1, 2], md: "count" }] } },
          { type: "example", example: { title: "HTTP", lang: "http", code: "GET / HTTP/1.1", run: "none", output: { kind: "text", text: "200 OK" }, outputNote: "Not executed.", walkthrough: [{ lines: [1, 1], md: "request line" }] } },
        ],
      }],
    };
    const blocks = hwToVisualNote(withEx).sections.find((s) => s.id === "extra")!.blocks;
    expect(blocks.map((b) => b.type)).toEqual(["prose", "code", "code", "prose", "table", "prose", "code", "prose", "code", "margin"]);
    expect(blocks[1]).toMatchObject({ type: "code", caption: "Sample data (runs first, in a fresh database)" });
    expect(blocks[2]).toMatchObject({ type: "code", annotations: [{ line: 1, note: "Lines 1–2: count" }] });
    expect(blocks[3]).toMatchObject({ type: "prose", md: `**${OUTPUT_LABEL.pglite}**`, tone: "result" });
    expect(blocks[6]).toMatchObject({ type: "code", lang: "text", caption: "HTTP" });
    expect(blocks[7]).toMatchObject({ md: `**${OUTPUT_LABEL.none}**`, tone: "warning" });
    expect(blocks[9]).toMatchObject({ type: "margin", md: "Not executed.", tone: "warning" });
  });
});

describe("handwritten PDF through the existing pipeline", () => {
  async function nodeRender(notes: VisualNote[], o: PdfOptions): Promise<RenderResult> {
    const { def } = buildDocDefinition(notes, { generatedAt: "2026-12-11", roughness: 0, ...o });
    const { bytes, pages, fonts } = await renderToBuffer(def, handFiles(), loadFont);
    return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), pages, fonts };
  }
  const vn = hwToVisualNote(PUBLISHED, { printedTitle: "Common Table Expressions (CTEs)" });
  const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

  it("single PDF: title, kind, every heading, code, page numbers, clean layout", async () => {
    const { blob, pages } = await nodeRender([vn], { title: vn.title, includeSpoilers: true, siteUrl: "https://example.test" });
    const bytes = await bytesOf(blob);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    const r = await inspect(bytes);
    expect(r.pages.length).toBe(pages);
    expect(r.outOfPage).toEqual([]);
    expect(r.overlaps).toEqual([]);
    expect(r.blank).toEqual([]);
    expect(r.missing([vn.title, "HANDWRITTEN NOTES · KNOWLEDGE LIBRARY", ...vn.sections.map((s) => s.heading)])).toEqual([]);
    const flat = r.pages.map((p) => p.boxes.map((b) => b.str).join(" ")).join("\n").replace(/\s+/g, "");
    expect(flat).toContain("WITHline_revenueAS(");
    for (let p = 1; p <= pages; p++) expect(pageText(r, p)).toContain(`Page ${p} of ${pages}`);
  }, 90_000);

  it("buildStudyBook and buildNotesZip accept it unchanged", async () => {
    const deps: RegistryDeps = {
      listNotes: async () => [],
      loadNoteById: async (id) => (id === vn.id ? vn : null),
      render: (notes, o) => nodeRender(notes, o),
    };
    const book = await buildStudyBook([vn.id], { title: "Handwritten pack", includeSpoilers: true }, undefined, undefined, deps);
    expect(book.parts).toHaveLength(1);
    expect(book.parts[0].noteIds).toEqual([vn.id]);
    expect(book.missing).toEqual([]);
    const zip = await buildNotesZip([vn.id], { title: "Handwritten pack", includeSpoilers: true }, undefined, undefined, deps);
    const files = unzipSync(await bytesOf(zip.blob));
    expect(Object.keys(files).sort()).toEqual(["001-ctes-the-with-clause-step-by-step.pdf", "CONTENTS.txt"]);
    expect(strFromU8(files["CONTENTS.txt"])).toContain(vn.id);
  }, 120_000);
});

describe("/handwritten routes", () => {
  it("a published note renders the sheet, heading region, breadcrumb, source banner and download button", async () => {
    await withModule(PUBLISHED, async () => {
      const r = await render("/handwritten/guide/cte");
      expect(r.page.notFound).toBe(false);
      expect(r.noindex).toBe(false);
      expect(r.html).toContain(`data-hw-page="guide:cte"`);
      expect(r.html).toContain(`id="hw-region"`);
      expect(r.html).toContain("Handwritten notes");
      // Breadcrumbs are drawn by the layout after mount (Breadcrumbs registers them); SSR carries them as BreadcrumbList JSON-LD.
      expect(r.head).toContain("BreadcrumbList");
      expect(r.head).toContain("/knowledge-library/sql");
      expect(r.html).toContain(`href="/concepts/cte"`);
      expect(r.html).toContain(`data-testid="hw-download"`);
      expect(r.html).toContain(`data-testid="hw-source-banner"`);
      expect(r.html).not.toContain(`data-testid="hw-preview-banner"`);
      for (const s of cte.sections) expect(r.html, s.id).toContain(`data-hw-section="${s.id}"`);
      expect(r.html).toContain(`data-hw-section="quick-revision"`);
      const both = await render("/handwritten/guide/cte/both");
      expect(both.page.notFound).toBe(false);
      expect(both.html).toContain(`data-hw-both="guide:cte"`);
    });
  }, 60_000);

  it("draft, review, unknown and malformed ids are the 404 page", async () => {
    await withModule(DRAFT_CTE, async () => {
      for (const p of ["/handwritten/guide/cte", "/handwritten/guide/cte/both", "/handwritten/guide/no-such-guide", "/handwritten/bogus/cte", "/handwritten/note/..%2Fx"]) {
        expect((await render(p)).page.notFound, p).toBe(true);
      }
    });
    await withModule({ ...cte, status: "review" }, async () => expect((await render("/handwritten/guide/cte")).page.notFound).toBe(true));
    // A file whose sourceId does not match its path is never served.
    // D: serve the mismatched file AT the cte path (withModule keys by the note's own sourceId, which would replace the
    // window-functions module instead; that only passed while the cte file was a draft).
    const key = handwrittenPath("guide", "cte");
    const before = handwrittenModules[key];
    handwrittenModules[key] = async () => ({ ...PUBLISHED, sourceId: "guide:window-functions" });
    try { expect((await render("/handwritten/guide/cte")).page.notFound).toBe(true); } finally { handwrittenModules[key] = before; }
  }, 60_000);
});

describe("index formats", () => {
  it("entries carry formats only for published handwritten notes; one entry per source", async () => {
    const s = await loadSources();
    const entries = buildEntries({ ...s, publishedHandwritten: ["guide:cte"] }) as (ReturnType<typeof buildEntries>[number] & { formats?: unknown })[];
    const cteEntries = entries.filter((e) => e.id === "guide:cte");
    expect(cteEntries).toHaveLength(1);
    expect(cteEntries[0].formats).toEqual({ printed: { href: "/concepts/cte" }, handwritten: { href: "/handwritten/guide/cte", status: "published" } });
    expect(entries.filter((e) => e.formats).map((e) => e.id)).toEqual(["guide:cte"]);
    // D: committed list: an unpublished note has no handwritten format (guide:cte, the old pin, is published now).
    const unpub = Object.keys((dualFile as DualStatusFile).preview)[0];
    if (unpub) expect(formatsOf(unpub)?.handwritten).toBeUndefined();
    expect(formatsOf("klib:sql-cte")).toBeNull();
  }, 120_000);
});
