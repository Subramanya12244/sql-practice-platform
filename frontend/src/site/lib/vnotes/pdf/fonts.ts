/**
 * Visual Notes PDF fonts (Agent E). Pure: no DOM, no fetch; runs in the worker and in Node tests.
 *
 * Logical names (ink.ts VN_FONTS) are registered with pdfmake, so both pdfmake text nodes and SVG text
 * drawn by svg-to-pdfkit (`font-family="VN Hand"`) resolve to embedded fonts:
 *   VN Text → DejaVuSans, VN Mono → DejaVuSansMono (small "core" subsets, or the full fonts when the
 *   text needs a glyph only they have; same files and tier logic as lib/notes/fonts.ts),
 *   VN Hand → the handwriting TTF in lib/vnotes/fonts/ (Agent A), or DejaVuSans when it is absent.
 * Unused variants point at the family's normal face, so they are never loaded.
 * Adapted from lib/notes/fonts.ts `analyse` (same walk), extended to the VN families and SVG text.
 */
import { applyFallback, fallbackWalker, monoDraws, sanitize, sansDraws, svgFallback, tierFor } from "../../notes/fonts";
import { VN_FONTS } from "../ink";

export type VnFamily = (typeof VN_FONTS)[keyof typeof VN_FONTS];
export type Variant = "normal" | "bold" | "italics" | "bolditalics";
export const VARIANTS: Variant[] = ["normal", "bold", "italics", "bolditalics"];
export const HAND = VN_FONTS.hand, TEXT = VN_FONTS.text, MONO = VN_FONTS.mono;
const FAMILIES: VnFamily[] = [TEXT, MONO, HAND];

/** File names; the worker maps them to bundled URLs, tests to paths on disk. */
export const DEJAVU: Record<"core" | "full", Record<"VN Text" | "VN Mono", Record<Variant, string>>> = {
  core: {
    "VN Text": { normal: "DejaVuSans.core.ttf", bold: "DejaVuSans-Bold.core.ttf", italics: "DejaVuSans-Oblique.core.ttf", bolditalics: "DejaVuSans-Bold.core.ttf" },
    "VN Mono": { normal: "DejaVuSansMono.core.ttf", bold: "DejaVuSansMono-Bold.core.ttf", italics: "DejaVuSansMono.core.ttf", bolditalics: "DejaVuSansMono-Bold.core.ttf" },
  },
  full: {
    "VN Text": { normal: "DejaVuSans.ttf", bold: "DejaVuSans-Bold.ttf", italics: "DejaVuSans-Oblique.ttf", bolditalics: "DejaVuSans-BoldOblique.ttf" },
    "VN Mono": { normal: "DejaVuSansMono.ttf", bold: "DejaVuSansMono-Bold.ttf", italics: "DejaVuSansMono-Oblique.ttf", bolditalics: "DejaVuSansMono-BoldOblique.ttf" },
  },
};

/** Handwriting TTF file names found next to the app (lib/vnotes/fonts/*.ttf). Either may be missing. */
export interface HandFiles { regular?: string; bold?: string }
/** Tolerant lookup: any TTF whose name says Bold/700 is the bold face; the other one is regular. */
export function pickHandFiles(names: string[]): HandFiles {
  const ttf = names.map((n) => n.split("/").pop()!).filter((n) => /\.ttf$/i.test(n)).sort();
  const bold = ttf.find((n) => /bold|700/i.test(n));
  const regular = ttf.find((n) => /regular|400/i.test(n)) ?? ttf.find((n) => n !== bold && !/light|300|italic/i.test(n));
  return { regular, bold };
}

/**
 * Characters the handwriting font is expected to draw (Latin subset of Kalam). Anything else in hand
 * text is drawn with VN Text instead (see `handRuns`), so no glyph is ever missing.
 * vnotesPdf.test.ts checks this set against the real TTF once it exists.
 */
const HAND_SAFE: [number, number][] = [[0x20, 0x7e], [0xa0, 0xff], [0x2013, 0x2014], [0x2018, 0x2019], [0x201c, 0x201d], [0x2022, 0x2022], [0x2026, 0x2026]];
export const inHand = (cp: number) => HAND_SAFE.some(([a, b]) => cp >= a && cp <= b);

export interface FontNeeds {
  variants: Set<`${VnFamily}:${Variant}`>;
  tier: "core" | "full";
  /** Characters no embedded font can draw. */ outside: string[];
  /** Characters in hand-font SVG text (diagrams) the handwriting font may not have; drawn with VN Text since R4. */ handOutside: string[];
}

type Style = { font: VnFamily; bold: boolean; italics: boolean };
const variantOf = (s: { bold: boolean; italics: boolean }): Variant => (s.bold && s.italics ? "bolditalics" : s.bold ? "bold" : s.italics ? "italics" : "normal");
const familyOf = (name: string): VnFamily | null => {
  for (const raw of name.split(",")) {
    const f = raw.trim().replace(/['"]/g, "").toLowerCase();
    if (f === "vn hand" || f === "kalam") return HAND;
    if (f === "vn mono" || f === "dejavusansmono") return MONO;
    if (f === "vn text" || f === "dejavusans") return TEXT;
  }
  return null;
};

/** Walk a pdfmake definition: sanitise every string (and SVG) in place, record faces and characters used. */
export function analyse(def: Record<string, unknown>, extra: unknown[] = []): FontNeeds {
  const variants = new Set<`${VnFamily}:${Variant}`>();
  const outside = new Set<string>(), handOutside = new Set<string>();
  let needFull = false;
  const chars = (s: string, st: Style, svg = false) => {
    variants.add(`${st.font}:${variantOf(st)}`);
    for (const ch of s) {
      const cp = ch.codePointAt(0)!;
      if (cp < 0x20) continue;
      if (st.font === HAND && inHand(cp)) continue;
      if (svg && st.font === HAND) handOutside.add(ch);
      // Hand and Mono text fall back to VN Text per glyph (below), so a Sans-only glyph such as ≪ selects the full tier.
      const t = tierFor(cp, st.font === MONO);
      if (t === "full") needFull = true;
      else if (!t) outside.add(ch);
    }
  };
  const svgText = (svg: string, base: Style) => {
    const rootFamily = familyOf(/<svg[^>]*font-family="([^"]*)"/.exec(svg)?.[1] ?? "") ?? base.font;
    // Same scanner as the fallback rewrite, so text after a nested </tspan> counts too (entities count as ASCII).
    svgFallback(svg, { root: rootFamily, familyOf, to: TEXT, falls: (f, cp) => { chars(String.fromCodePoint(cp), { font: f, bold: false, italics: false }, true); return false; } });
    // Faces named anywhere (e.g. on a <g> or in a <style>) are made available too.
    for (const fam of FAMILIES) if (svg.includes(fam)) variants.add(`${fam}:normal`);
    if (/font-weight(?:=["']|:\s*)(bold|[6-9]00)/.test(svg)) for (const fam of FAMILIES) if (svg.includes(fam)) variants.add(`${fam}:bold`);
  };
  const walk = (node: unknown, st: Style): unknown => {
    if (typeof node === "string") { const s = sanitize(node); chars(s, st); return s; }
    if (Array.isArray(node)) return node.map((n) => walk(n, st));
    if (!node || typeof node !== "object") return node;
    const o = node as Record<string, unknown>;
    const next: Style = {
      font: (typeof o.font === "string" ? familyOf(o.font) ?? st.font : st.font),
      bold: typeof o.bold === "boolean" ? o.bold : st.bold,
      italics: typeof o.italics === "boolean" ? o.italics : st.italics,
    };
    if (typeof o.svg === "string") { o.svg = sanitize(o.svg); svgText(o.svg as string, next); }
    for (const k of ["text", "stack", "columns", "ul", "ol", "table", "body", "toc", "title", "content"]) if (k in o) o[k] = walk(o[k], next);
    return o;
  };
  const ds = (def.defaultStyle ?? {}) as { font?: string; bold?: boolean; italics?: boolean };
  const base: Style = { font: familyOf(ds.font ?? "") ?? TEXT, bold: !!ds.bold, italics: !!ds.italics };
  def.content = walk(def.content, base);
  if (def.info && typeof def.info === "object") for (const [k, v] of Object.entries(def.info)) if (typeof v === "string") (def.info as Record<string, string>)[k] = sanitize(v);
  for (const e of extra) walk(e, base);
  const tier = needFull ? "full" : "core";
  // Per-glyph fallback (R4): characters the hand face (HAND_SAFE) or the Mono faces at this tier lack are drawn with
  // VN Text, in pdfmake runs and in SVG text alike. Characters are never replaced.
  const falls = (f: VnFamily, cp: number) => (f === HAND ? !inHand(cp) : f === MONO ? !monoDraws(cp, tier) && sansDraws(cp, tier) : false);
  const used = (bold: boolean, italics: boolean) => variants.add(`${TEXT}:${variantOf({ bold, italics })}`);
  applyFallback(def, fallbackWalker<VnFamily>(base, {
    familyOf: (o, inh) => (typeof o.font === "string" ? familyOf(o.font) ?? inh : inh), falls, to: TEXT, used,
    svg: (svg, f) => svgFallback(svg, { root: f, familyOf, falls, to: TEXT, used: (b) => used(b, false) }),
  }));
  return { variants, tier, outside: [...outside], handOutside: [...handOutside] };
}

export interface FontPlan {
  /** pdfmake `fonts` argument: logical family → variant → vfs file name. */
  fonts: Record<string, Record<Variant, string>>;
  /** Files to load into the vfs (each once). */ files: string[];
  tier: "core" | "full";
  hand: "embedded" | "fallback";
  outside: string[];
  handOutside: string[];
}

/** Decide the font files for a definition (sanitises it in place). `extra`: sample header/footer content. */
export function planFonts(def: Record<string, unknown>, extra: unknown[], hand: HandFiles): FontPlan {
  const needs = analyse(def, extra);
  const set = DEJAVU[needs.tier];
  const files = new Set<string>([set["VN Text"].normal]);
  const fonts: Record<string, Record<Variant, string>> = {};
  const handFile = (v: Variant): string | undefined => (v === "bold" || v === "bolditalics" ? hand.bold ?? hand.regular : hand.regular ?? hand.bold);
  const embedded = !!(hand.regular || hand.bold);
  for (const fam of FAMILIES) {
    const used = VARIANTS.filter((v) => needs.variants.has(`${fam}:${v}`));
    const entry = {} as Record<Variant, string>;
    for (const v of VARIANTS) {
      const want = used.includes(v) ? v : "normal";
      const file = fam === HAND
        ? (embedded ? handFile(want)! : set["VN Text"][want === "italics" ? "normal" : want === "bolditalics" ? "bold" : want])
        : set[fam][want];
      entry[v] = file;
      if (used.length) files.add(file);
    }
    // A family the document never uses still resolves (to VN Text normal), so a stray SVG reference can't fail.
    fonts[fam] = used.length ? entry : Object.fromEntries(VARIANTS.map((v) => [v, set["VN Text"].normal])) as Record<Variant, string>;
  }
  // Aliases for SVG text that names the underlying families.
  fonts.Kalam = fonts[HAND];
  fonts.DejaVuSans = fonts[TEXT];
  fonts.DejaVuSansMono = fonts[MONO];
  return { fonts, files: [...files], tier: needs.tier, hand: embedded ? "embedded" : "fallback", outside: needs.outside, handOutside: needs.handOutside };
}
