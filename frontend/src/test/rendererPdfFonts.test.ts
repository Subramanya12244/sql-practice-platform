// @vitest-environment node
/**
 * R4 (renderer hardening, 2026-12-24): PDF Unicode coverage, per-glyph font fallback, blank pages, printed-link title.
 * Verification is structural only (no screenshots, no rasterising): pdf.js text extraction, plus the embedded font
 * programs and ToUnicode CMaps read back out of the PDF bytes. pdfkit encodes a character the font lacks as glyph 0
 * (.notdef) and maps glyph 0 to U+0000 in ToUnicode, so a missing-glyph box shows up as a NUL in the extracted text.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { TDocumentDefinitions } from "pdfmake/interfaces";
import type { HandwrittenNote } from "../site/lib/dual/types";
import { hwToVisualNote, subjectOfSource } from "../site/lib/dual/toVisualNote";
import { analyse as analysePrinted, fallbackWalker, inFullMono, inFullSans, splitFallback, svgFallback } from "../site/lib/notes/fonts";
import family from "../site/lib/notes/fonts/family-ranges.json";
import { buildDocDefinition, inline, normalizeComparison } from "../site/lib/vnotes/pdf/doc";
import type { ComparisonBlock } from "../site/lib/klib/types";
import { inlinePlain } from "../site/lib/vnotes/inline";
import { analyse, HAND, MONO, TEXT, type VnFamily } from "../site/lib/vnotes/pdf/fonts";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import type { VisualNote } from "../site/lib/vnotes/types";
import { inspect, render as renderPrinted } from "./pdfLayout";
import { handFiles, loadFont, renderNotes } from "./vnotesPdfSupport";

const require = createRequire(import.meta.url);
type FkGlyph = { id: number; path: { commands: unknown[] } };
type FkFont = { characterSet: number[]; hasGlyphForCodePoint: (cp: number) => boolean; getGlyph: (id: number) => FkGlyph; postscriptName: string };
const fontkit = require("@foliojs-fork/fontkit") as { openSync: (p: string) => FkFont; create: (b: Buffer) => FkFont };
const modules = import.meta.glob<HandwrittenNote>("../site/content/handwritten/*/*.ts", { eager: true, import: "default" });

/** Required by the brief (B4), plus every Greek letter used in handwritten content (scan below). */
const REQUIRED = [..."≪≫≤≥≠≈∞∑∈∉∪∩→←×÷"];
const GREEK_IN_CONTENT = () => {
  const s = new Set<string>();
  for (const f of fs.readdirSync("src/site/content/handwritten", { recursive: true }) as string[]) {
    if (!f.endsWith(".ts")) continue;
    for (const ch of fs.readFileSync(path.join("src/site/content/handwritten", f), "utf8")) if (/[Ͱ-Ͽ]/.test(ch)) s.add(ch);
  }
  return [...s].sort();
};
/** Characters no free font in the repo or node_modules draws (see R4_REPORT.md: needs STIX Two Math or Noto Sans Math, OFL 1.1). */
const KNOWN_UNDRAWABLE = new Set(["⟗"]);

// ── PDF font read-back ──────────────────────────────────────────────────
interface Embedded { name: string; toUnicode: Map<number, string>; program: FkFont }
function embeddedFonts(bytes: Uint8Array): Embedded[] {
  const s = Buffer.from(bytes).toString("latin1");
  const objs = new Map<number, { dict: string; data?: Buffer }>();
  for (const m of s.matchAll(/(\d+) 0 obj\s*<</g)) {
    // Balanced << >> (font dictionaries nest), then an optional stream.
    let i = m.index! + m[0].length, depth = 1;
    while (depth && i < s.length) { if (s.startsWith("<<", i)) { depth++; i += 2; } else if (s.startsWith(">>", i)) { depth--; i += 2; } else i++; }
    const dict = s.slice(m.index! + m[0].length - 2, i);
    const o: { dict: string; data?: Buffer } = { dict };
    const st = /^\s*stream\r?\n/.exec(s.slice(i, i + 20));
    if (st) {
      const start = i + st[0].length, len = Number(/\/Length (\d+)/.exec(dict)![1]);
      let data = Buffer.from(bytes.slice(start, start + len));
      if (/FlateDecode/.test(dict)) data = inflateSync(data);
      o.data = data;
    }
    objs.set(Number(m[1]), o);
  }
  const ref = (dict: string, key: string) => Number(new RegExp(`/${key}\\s*\\[?\\s*(\\d+) 0 R`).exec(dict)?.[1]);
  const out: Embedded[] = [];
  for (const o of objs.values()) {
    if (!/\/Subtype\s*\/Type0/.test(o.dict)) continue;
    const cid = objs.get(ref(o.dict, "DescendantFonts"))!;
    const desc = objs.get(ref(cid.dict, "FontDescriptor"))!;
    const program = fontkit.create(objs.get(ref(desc.dict, "FontFile2"))!.data!);
    const toUnicode = new Map<number, string>();
    const cmap = objs.get(ref(o.dict, "ToUnicode"))!.data!.toString("latin1");
    for (const r of cmap.matchAll(/<([\da-f]+)>\s*<([\da-f]+)>\s*\[([^\]]*)\]/gi)) {
      let gid = parseInt(r[1], 16);
      for (const e of r[3].matchAll(/<([\da-f ]+)>/gi)) toUnicode.set(gid++, String.fromCharCode(...e[1].trim().split(/\s+/).map((h) => parseInt(h, 16))));
    }
    out.push({ name: /\/FontName\s*\/([^\s/>]+)/.exec(desc.dict)![1], toUnicode, program });
  }
  return out;
}
/** For each character: the embedded fonts that draw it with a real glyph (non-zero id with an outline). */
function glyphReport(bytes: Uint8Array, chars: string[]) {
  const fonts = embeddedFonts(bytes);
  return Object.fromEntries(chars.map((ch) => {
    const hits: string[] = [];
    for (const f of fonts) for (const [gid, u] of f.toUnicode) if (u === ch && gid !== 0 && f.program.getGlyph(gid).path.commands.length > 0) hits.push(f.name.replace(/^[A-Z]{6}\+/, ""));
    return [ch, hits];
  }));
}
const nulBoxes = (r: Awaited<ReturnType<typeof inspect>>) => r.pages.flatMap((p) => p.boxes.filter((b) => b.str.includes("\u0000")).map((b) => `p${p.n}: ${JSON.stringify(b.str)}`));

async function renderHw(ref: string, printedTitle?: string) {
  const note = modules[`../site/content/handwritten/${ref}.ts`];
  const vn = hwToVisualNote(note, { subject: subjectOfSource(note.sourceId), ...(printedTitle ? { printedTitle } : {}) });
  const { def } = buildDocDefinition([vn], { generatedAt: "2026-12-15", roughness: 0, title: vn.title, includeSpoilers: true, siteUrl: "https://example.test" });
  const out = await renderToBuffer(def, handFiles(), loadFont);
  return { ...out, vn, note, r: await inspect(out.bytes) };
}

// ── Coverage data ───────────────────────────────────────────────────────
describe("R4 font coverage data", () => {
  it("family-ranges.json matches the cmaps of every full DejaVu variant (regeneration guard)", () => {
    const D = "node_modules/dejavu-fonts-ttf/ttf/";
    const inter = (files: string[]) => files.map((f) => new Set(fontkit.openSync(D + f + ".ttf").characterSet)).reduce((a, b) => new Set([...a].filter((c) => b.has(c))));
    const ranges = (set: Set<number>) => { const out: number[][] = []; for (const p of [...set].sort((a, b) => a - b)) { const l = out[out.length - 1]; if (l && p === l[1] + 1) l[1] = p; else out.push([p, p]); } return out; };
    expect(family.sans).toEqual(ranges(inter(["DejaVuSans", "DejaVuSans-Bold", "DejaVuSans-Oblique", "DejaVuSans-BoldOblique"])));
    expect(family.mono).toEqual(ranges(inter(["DejaVuSansMono", "DejaVuSansMono-Bold", "DejaVuSansMono-Oblique", "DejaVuSansMono-BoldOblique"])));
  });

  it("every required glyph and every Greek letter in content is in full DejaVuSans; ≪ ≫ are not in DejaVuSansMono", () => {
    const greek = GREEK_IN_CONTENT();
    expect(greek.length).toBeGreaterThan(0);
    for (const ch of [...REQUIRED, ...greek]) expect(inFullSans(ch.codePointAt(0)!), ch).toBe(true);
    expect(inFullMono(0x226a)).toBe(false);
    expect(inFullMono(0x226b)).toBe(false);
  });

  it("scan: every non-ASCII character in handwritten content is drawable by an embedded face (after fallback)", () => {
    const hand = fontkit.openSync("src/site/lib/vnotes/fonts/Kalam-Regular.latin.ttf");
    const uses = new Map<string, Set<string>>();
    for (const f of fs.readdirSync("src/site/content/handwritten", { recursive: true }) as string[]) {
      if (!f.endsWith(".ts")) continue;
      for (const ch of fs.readFileSync(path.join("src/site/content/handwritten", f), "utf8")) if (ch.codePointAt(0)! >= 0x80) (uses.get(ch) ?? uses.set(ch, new Set()).get(ch)!).add(f);
    }
    const undrawable = [...uses.keys()].filter((ch) => !inFullSans(ch.codePointAt(0)!) && !hand.hasGlyphForCodePoint(ch.codePointAt(0)!));
    console.log(`[R4 scan] ${uses.size} distinct non-ASCII characters in handwritten content; not in DejaVuSans: ${undrawable.map((c) => `${c} (${[...uses.get(c)!].join(", ")})`).join("; ") || "none"}`);
    expect(undrawable.filter((c) => !KNOWN_UNDRAWABLE.has(c)), "new characters no embedded face draws").toEqual([]);
  });
});

// ── Fallback units ──────────────────────────────────────────────────────
describe("R4 per-glyph fallback", () => {
  it("splitFallback groups runs and never changes characters", () => {
    const parts = splitFallback("d ≪≫ 0.2 ≪", (cp) => cp > 0x2000)!;
    expect(parts).toEqual([{ text: "d ", fb: false }, { text: "≪≫", fb: true }, { text: " 0.2 ", fb: false }, { text: "≪", fb: true }]);
    expect(parts.map((p) => p.text).join("")).toBe("d ≪≫ 0.2 ≪");
    expect(splitFallback("plain", () => false)).toBeNull();
  });

  it("svgFallback wraps only text-content characters, keeps entities, positions and nested tspans", () => {
    const svg = `<svg font-family="VN Hand"><title>a ≪ b</title><text x="5" text-anchor="middle">x &lt; √2 <tspan font-weight="bold">−1</tspan> ≈ &#x226A;</text><text font-family="VN Mono">a ≪ b</text></svg>`;
    const fam = (n: string) => (/mono/i.test(n) ? MONO : /hand/i.test(n) ? HAND : /text/i.test(n) ? TEXT : null);
    const bold: boolean[] = [];
    const out = svgFallback<VnFamily>(svg, { root: TEXT, familyOf: fam, to: TEXT, falls: (f, cp) => f !== TEXT && cp > 0x7e && !(f === MONO && cp !== 0x226a), used: (b) => bold.push(b) });
    expect(out).toBe(`<svg font-family="VN Hand"><title>a ≪ b</title><text x="5" text-anchor="middle">x &lt; <tspan font-family="VN Text">√</tspan>2 <tspan font-weight="bold"><tspan font-family="VN Text">−</tspan>1</tspan> <tspan font-family="VN Text">≈</tspan> <tspan font-family="VN Text">&#x226A;</tspan></text><text font-family="VN Mono">a <tspan font-family="VN Text">≪</tspan> b</text></svg>`);
    expect(bold).toEqual([false, true, false, false, false]);
    expect(out.replace(/<[^>]+>/g, "")).toBe(svg.replace(/<[^>]+>/g, ""));
  });

  it("an inline run that needs splitting becomes copies of itself (pdfmake drops props of nested text arrays)", () => {
    const def = { content: [{ text: ["see ", { text: "a ≪ b", font: MONO, fontSize: 8.4, background: "#eeeee8" }] }, "≪ alone in a stack"] } as Record<string, unknown>;
    const w = fallbackWalker<VnFamily>({ font: TEXT, bold: false, italics: false }, { familyOf: (o, inh) => (o.font as VnFamily) ?? inh, falls: (f, cp) => f === MONO && cp === 0x226a, to: TEXT, used: () => {} });
    const out = w.fix(def.content) as unknown[];
    expect(out[0]).toEqual({ text: ["see ", { text: "a ", font: MONO, fontSize: 8.4, background: "#eeeee8" }, { text: "≪", font: TEXT, fontSize: 8.4, background: "#eeeee8" }, { text: " b", font: MONO, fontSize: 8.4, background: "#eeeee8" }] });
    expect(out[1]).toBe("≪ alone in a stack"); // TEXT family: nothing falls back
    expect(w.count()).toBe(1);
  });

  it("vnotes analyse: ≪ in body text selects the full tier; in code it falls back to VN Text; ⟗ is reported outside", () => {
    const def = { content: [{ text: "d ≪ 0.2" }, { text: "a ≪ b", font: MONO }, { text: "x ⟗ y" }], defaultStyle: { font: TEXT } } as Record<string, unknown>;
    const n = analyse(def);
    expect(n.tier).toBe("full");
    expect(n.outside).toEqual(["⟗"]);
    expect((def.content as { text: unknown }[])[1].text).toEqual(["a ", { text: "≪", font: TEXT }, " b"]);
    expect((def.content as { text: unknown }[])[0].text).toBe("d ≪ 0.2");
    expect(n.variants.has(`${TEXT}:normal`)).toBe(true);
  });

  it("vnotes analyse: plain ASCII code and hand text are untouched and stay on the core tier", () => {
    const content = [{ text: "SELECT * FROM t WHERE a >= 10 AND b <> 2;", font: MONO }, { text: "Joins, simply", font: HAND }];
    const def = { content: structuredClone(content), defaultStyle: { font: TEXT } } as Record<string, unknown>;
    const n = analyse(def);
    expect(n.tier).toBe("core");
    expect(def.content).toEqual(content);
  });

  it("printed notes analyse: same tier rule and Mono fallback, header/footer included", () => {
    const def = { content: [{ text: "≪ and σ", font: "DejaVuSans" }, { text: "x ⋈ y", font: "DejaVuSansMono" }], footer: () => ({ text: "p ≪ 1", font: "DejaVuSansMono" }) } as Record<string, unknown>;
    const n = analysePrinted(def, [(def.footer as () => unknown)()]);
    expect(n.tier).toBe("full");
    expect(n.outside).toEqual([]);
    expect((def.content as { text: unknown }[])[1].text).toEqual(["x ", { text: "⋈", font: "DejaVuSans" }, " y"]);
    expect((def.footer as () => { text: unknown })().text).toEqual(["p ", { text: "≪", font: "DejaVuSans" }, " 1"]);
  });
});

// ── Real PDFs ───────────────────────────────────────────────────────────
const SAMPLE = (): VisualNote => {
  const greek = GREEK_IN_CONTENT().join(" ");
  const req = REQUIRED.join(" ");
  const base = hwToVisualNote(modules["../site/content/handwritten/day/a103.ts"]);
  return {
    ...base, title: `Glyphs ${REQUIRED.slice(0, 4).join("")}`, summary: `Summary ${req}`,
    sections: [{
      id: "s1", heading: `Heading ${req}`, kicker: "1",
      blocks: [
        { type: "prose", md: `Body ${req} Greek ${greek} and \`code ${req}\` inline.` },
        { type: "code", lang: "python", code: `# ${req}\nx = 1  # ${greek}` },
        { type: "callout", tone: "tip", title: `Title ${req}`, md: `Callout ${req}` },
      ],
    }],
  };
};

describe("R4 PDFs: glyphs embedded, extracted, no .notdef", () => {
  it("control: the detector sees the pre-fix defect (≪ drawn with the core subset = .notdef, NUL in the text layer)", async () => {
    const pdfMake = (await import("pdfmake/build/pdfmake")).default as unknown as { createPdf: (d: unknown, a: unknown, f: unknown, v: unknown) => { getBuffer: (cb: (b: Uint8Array) => void) => void } };
    const vfs = { "c.ttf": fs.readFileSync("src/site/lib/notes/fonts/DejaVuSans.core.ttf").toString("base64") };
    const fonts = { F: { normal: "c.ttf", bold: "c.ttf", italics: "c.ttf", bolditalics: "c.ttf" } };
    const bytes: Uint8Array = await new Promise((r) => pdfMake.createPdf({ content: ["d = 0.047 (≪ 0.2)"], defaultStyle: { font: "F" } }, undefined, fonts, vfs).getBuffer(r));
    expect(glyphReport(bytes, ["≪", "d"])).toEqual({ "≪": [], d: ["DejaVuSans"] });
    expect(nulBoxes(await inspect(bytes)).length).toBe(1);
  }, 60_000);

  it("required set + Greek: every character is drawn by a real embedded glyph in body, hand heading, code and callout", async () => {
    const { bytes, fonts, r, pages } = await renderNotes([SAMPLE()]);
    const chars = [...REQUIRED, ...GREEK_IN_CONTENT()];
    const rep = glyphReport(bytes, chars);
    console.log(`[R4 sample] ${bytes.length} bytes, ${pages} page(s), tier ${fonts.tier}, files ${fonts.files.join(" ")}`);
    expect(Object.entries(rep).filter(([, hits]) => !hits.length).map(([c]) => c), "characters without a real embedded glyph").toEqual([]);
    expect(nulBoxes(r), ".notdef runs (U+0000 in the text layer)").toEqual([]);
    for (const ch of chars) expect(r.text.includes(ch), `extracted text has ${ch}`).toBe(true);
    expect(fonts.outside).toEqual([]);
    // ≪ ≫ in code come from DejaVuSans (DejaVuSansMono has none); the rest of the code stays in DejaVuSansMono.
    expect(rep["≪"].some((n) => n.startsWith("DejaVuSans") && !n.startsWith("DejaVuSansMono"))).toBe(true);
    expect(rep["≤"].some((n) => n.startsWith("DejaVuSansMono"))).toBe(true);
  }, 180_000);

  it("day/a103: ≪ on page 12 is a real glyph; no .notdef anywhere; 15 pages as before", async () => {
    const { bytes, r, pages, fonts } = await renderHw("day/a103");
    console.log(`[R4 a103] ${bytes.length} bytes, ${pages} pages, tier ${fonts.tier}, handOutside ${fonts.handOutside.join("")}`);
    expect(pages).toBe(15);
    expect(nulBoxes(r)).toEqual([]);
    const p12 = r.pages[11].boxes.map((b) => b.str).join(" ");
    expect(p12).toContain("≪");
    // ≪ (prose) and − √ (hand-font diagram text, which Kalam lacks) now come from DejaVuSans faces.
    const rep = glyphReport(bytes, ["≪", "−", "√"]);
    console.log(`[R4 a103 glyphs] ${JSON.stringify(rep)}`);
    for (const ch of ["≪", "−", "√"]) expect(rep[ch].some((n) => /^DejaVuSans(-Bold|-Oblique|-BoldOblique)?$/.test(n)), ch).toBe(true);
    expect(fonts.outside).toEqual([]);
  }, 180_000);

  it("code typography unchanged on a103: code strings stay in VN Mono, unsplit", () => {
    const note = modules["../site/content/handwritten/day/a103.ts"];
    const { def } = buildDocDefinition([hwToVisualNote(note)], { generatedAt: "2026-12-15", roughness: 0, includeSpoilers: true });
    const mono = (n: unknown, inMono = false, acc: string[] = []): string[] => {
      if (typeof n === "string") { if (inMono) acc.push(n); return acc; }
      if (Array.isArray(n)) { n.forEach((x) => mono(x, inMono, acc)); return acc; }
      if (n && typeof n === "object") { const o = n as Record<string, unknown>; const m = typeof o.font === "string" ? o.font === MONO : inMono; for (const k of ["text", "stack", "columns", "ul", "ol", "table", "body"]) if (k in o) mono(o[k], m, acc); }
      return acc;
    };
    const before = mono(def.content);
    analyse(def as unknown as Record<string, unknown>);
    expect(before.length).toBeGreaterThan(10);
    expect(mono(def.content)).toEqual(before);
  });

  it("printed notes pipeline: ≪, Greek and ⋈ in body and code are real glyphs", async () => {
    const def = {
      content: [{ text: `Body ${REQUIRED.join(" ")} σ χ Δ Σ` }, { text: `code ${REQUIRED.join(" ")} ⋈`, font: "DejaVuSansMono" }],
      defaultStyle: { font: "DejaVuSans" }, header: () => ({ text: "h" }), footer: () => ({ text: "f" }),
    } as unknown as TDocumentDefinitions;
    const { bytes, tier } = await renderPrinted(def);
    expect(tier).toBe("full");
    const rep = glyphReport(bytes, [...REQUIRED, "σ", "χ", "Δ", "Σ", "⋈"]);
    expect(Object.entries(rep).filter(([, h]) => !h.length).map(([c]) => c)).toEqual([]);
    expect(nulBoxes(await inspect(bytes))).toEqual([]);
  }, 180_000);
});

// ── PARKED B2s items 3 and 9 ────────────────────────────────────────────
describe("R4 PARKED B2s 3 (blank pages) and 9 (printed link title)", () => {
  for (const [ref, pages] of [["note/python-file-handling", 9], ["day/d021", 18]] as const) {
    it(`${ref}: no blank or near-empty page, no .notdef, ${pages} pages as on the pre-change baseline`, async () => {
      const { r, pages: n } = await renderHw(ref);
      expect(n).toBe(pages);
      expect(r.blank).toEqual([]);
      expect(r.nearEmpty).toEqual([]);
      expect(nulBoxes(r)).toEqual([]);
      // The last page carries body text (not only the header/footer band).
      expect(r.pages[n - 1].content.length).toBeGreaterThan(5);
    }, 180_000);
  }

  it("Printed version link shows the printed page title from the library, not the handwritten title", async () => {
    const { handwrittenPageData } = await import("../site/lib/dual/registry");
    let differing = 0;
    for (const ref of ["day/a103", "note/python-file-handling", "day/d021"]) {
      const [type, id] = ref.split("/");
      const data = (await handwrittenPageData(type, id, false))!;
      const note = modules[`../site/content/handwritten/${ref}.ts`];
      expect(data.dualSource!.title, `${ref}: library entry title`).toBeTruthy();
      const vn = hwToVisualNote(note, { printedTitle: data.dualSource!.title, printedHref: data.dualSource!.href });
      const link = vn.sections.find((s) => s.heading === "Printed version")!.blocks.find((b) => b.type === "bullets") as { items: string[] };
      expect(link.items[0]).toBe(`[${data.dualSource!.title.replace(/[[\]]/g, "")}](${data.dualSource!.href})`);
      if (data.dualSource!.title !== note.title) { differing++; expect(link.items[0]).not.toContain(`[${note.title}]`); }
    }
    console.log(`[R4 item 9] ${differing} of 3 notes have a printed title different from the handwritten title`);
  }, 120_000);
});

// ── Item 5: inline marks in PDF text ────────────────────────────────────
describe("R4 inline marks in PDF text (shared tokenizer, lib/vnotes/inline.ts)", () => {
  it("inline(): code inside bold, links, escapes, literal code-like asterisks, code size", () => {
    expect(inline("**except `COUNT(*)` here**")).toEqual([{ text: "except ", bold: true }, { text: "COUNT(*)", bold: true, font: MONO, fontSize: 8.4, background: "#eeeee8", color: expect.any(String) }, { text: " here", bold: true }]);
    const runs = inline("see [docs](/notes/x) and [bad](javascript:void)", { siteUrl: "https://s.test" });
    expect(runs.find((r) => r.text === "docs")?.link).toBe("https://s.test/notes/x");
    expect(runs.find((r) => r.text === "bad")).toEqual({ text: "bad" });
    expect(runs.some((r) => String(r.link ?? "").startsWith("javascript"))).toBe(false);
    expect(inline("x**2 and b1*x1 + b2*x2").map((r) => r.text).join("")).toBe("x**2 and b1*x1 + b2*x2");
    expect(inline(String.raw`\`literal\``).map((r) => r.text).join("")).toBe("`literal`");
    expect(inline("A `t`", { codeSize: null })[1]).not.toHaveProperty("fontSize");
  });

  it("every handwritten note: non-code PDF strings carry no mark the shared tokenizer would resolve (summary excepted: plain on the site)", () => {
    const bad: string[] = [];
    for (const [p, note] of Object.entries(modules)) {
      const vn = hwToVisualNote(note);
      const { def } = buildDocDefinition([vn], { generatedAt: "2026-12-15", roughness: 0, includeSpoilers: true });
      const walk = (n: unknown, mono: boolean): void => {
        if (typeof n === "string") { if (!mono && n !== vn.summary && inlinePlain(n) !== n) bad.push(`${p.split("handwritten/")[1]}: ${n.slice(0, 80)}`); return; }
        if (Array.isArray(n)) { n.forEach((x) => walk(x, mono)); return; }
        if (n && typeof n === "object") { const o = n as Record<string, unknown>; const m = typeof o.font === "string" ? o.font === MONO : mono; for (const k of ["text", "stack", "columns", "ul", "ol", "table", "body"]) if (k in o) walk(o[k], m); }
      };
      walk(def.content, false);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it("day/d004 PDF: callout title and comparison column render code without backticks", async () => {
    const { r, pages } = await renderHw("day/d004");
    expect(pages).toBeGreaterThan(0);
    expect(r.text).toContain("str");
    expect(r.text.includes("`str`")).toBe(false);
    expect(r.text.includes("(`")).toBe(false);
    expect(nulBoxes(r)).toEqual([]);
  }, 180_000);
});

describe("R4 comparison table in the PDF (inline marks + R1's normalizeComparison rule)", () => {
  const grid: ComparisonBlock = {
    type: "comparison", title: "Logical order of `SELECT`",
    columns: [{ title: "Clause" }, { title: "Runs" }, { title: "Sees **aliases**?" }],
    rows: [{ label: "`WHERE`", cells: ["2nd", "no"] }, { label: "`ORDER BY`", cells: ["last", "**yes**"], verdict: "good" }],
  };
  it("normalizeComparison: first title becomes the row header only when every row is one cell short", () => {
    expect(normalizeComparison(grid)).toMatchObject({ rowHeader: "Clause", columns: [{ title: "Runs" }, { title: "Sees **aliases**?" }] });
    const ok = { ...grid, rows: grid.rows.map((r) => ({ ...r, cells: [...r.cells, "x"] })) };
    expect(normalizeComparison(ok)).toBe(ok);
    expect(normalizeComparison({ ...grid, rowHeader: "Clause" }).columns).toHaveLength(3);
    const mixed = { ...grid, rows: [grid.rows[0], { label: "x", cells: ["a", "b", "c"] }] };
    expect(normalizeComparison(mixed)).toBe(mixed);
  });

  it("PDF definition: header row = row header + 2 columns, cells aligned, no literal marks", () => {
    const base = hwToVisualNote(modules["../site/content/handwritten/day/a103.ts"]);
    const vn: VisualNote = { ...base, sections: [{ id: "c", heading: "Grid", kicker: "1", blocks: [grid as never] }] };
    const { def } = buildDocDefinition([vn], { generatedAt: "2026-12-15", roughness: 0, includeSpoilers: true });
    type T = { widths: unknown[]; body: { text: unknown }[][] };
    let table: T | undefined;
    const find = (n: unknown): void => { if (Array.isArray(n)) n.forEach(find); else if (n && typeof n === "object") { const o = n as Record<string, unknown>; if (o.table && (o.table as { headerRows?: number }).headerRows === 1 && !table) table = o.table as T; Object.values(o).forEach(find); } };
    find(def.content);
    const plain = (t: unknown): string => (typeof t === "string" ? t : Array.isArray(t) ? t.map(plain).join("") : t && typeof t === "object" ? plain((t as { text: unknown }).text) : "");
    expect(table!.widths).toHaveLength(3);
    expect(table!.body.map((row) => row.map((cell) => plain(cell.text)))).toEqual([["Clause", "Runs", "Sees aliases?"], ["WHERE", "2nd", "no"], ["✓ ORDER BY", "last", "yes"]]);
  });
});
