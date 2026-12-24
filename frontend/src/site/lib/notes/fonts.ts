/**
 * Which font files a PDF needs. The worker loads only the variants the document actually uses,
 * from small "core" subsets (scripts/subset_pdf_fonts.py), and switches to the full DejaVu fonts
 * only when the text contains a character the full fonts can draw but the core subsets can't.
 */
import core from "./fonts/core-ranges.json";
import full from "./fonts/full-ranges.json";
// Per family: code points every variant of the full DejaVu family draws (R4, 2026-12-24; regenerated from
// node_modules/dejavu-fonts-ttf by the guard in src/test/rendererPdfFonts.test.ts). full-ranges.json is the
// intersection of Sans AND Mono, so a Sans-only glyph such as ≪ (U+226A) never selected the full fonts.
import family from "./fonts/family-ranges.json";

export type Family = "DejaVuSans" | "DejaVuSansMono";
export type Variant = "normal" | "bold" | "italics" | "bolditalics";
export interface FontNeeds { variants: Set<`${Family}:${Variant}`>; tier: "core" | "full"; outside: string[] }

const inRanges = (r: number[][], cp: number) => {
  let lo = 0, hi = r.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < r[mid][0]) hi = mid - 1;
    else if (cp > r[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
};
export const inCore = (cp: number) => inRanges(core, cp);
export const inFull = (cp: number) => inRanges(full, cp);
/** Every variant of full DejaVuSans / DejaVuSansMono draws `cp`. */
export const inFullSans = (cp: number) => inRanges(family.sans, cp);
export const inFullMono = (cp: number) => inRanges(family.mono, cp);
/** Can the sans / mono family draw `cp` at this tier? */
export const sansDraws = (cp: number, tier: "core" | "full") => (tier === "core" ? inCore(cp) : inFullSans(cp));
export const monoDraws = (cp: number, tier: "core" | "full") => (tier === "core" ? inCore(cp) : inFullMono(cp));

/**
 * Tier a character needs: "core", "full", or null when no embedded DejaVu face has it. `mono`: the character is in
 * Mono text, which falls back to Sans per glyph (applyFallback), so a Sans-only glyph such as ≪ still counts.
 */
export function tierFor(cp: number, mono: boolean): "core" | "full" | null {
  if (inCore(cp)) return "core";
  if (mono ? inFullMono(cp) || inFullSans(cp) : inFullSans(cp)) return "full";
  return null;
}

/** Split `s` into pieces; `fb` marks a run of characters the current family cannot draw. Null when nothing falls back. */
export function splitFallback(s: string, falls: (cp: number) => boolean): { text: string; fb: boolean }[] | null {
  const out: { text: string; fb: boolean }[] = [];
  let any = false;
  for (const ch of s) {
    const fb = ch.codePointAt(0)! >= 0x20 && falls(ch.codePointAt(0)!);
    any ||= fb;
    const last = out[out.length - 1];
    if (last && last.fb === fb) last.text += ch; else out.push({ text: ch, fb });
  }
  return any ? out : null;
}

export interface FallbackSpec<F extends string> {
  /** Family of a node, given the inherited one (reads `o.font`). */
  familyOf: (o: Record<string, unknown>, inherited: F) => F;
  /** True when a character in family `f` must be drawn with `to` instead. */
  falls: (f: F, cp: number) => boolean;
  /** Family the fallback runs use (a sans face; always embedded). */
  to: F;
  /** Called for every fallback run, so the caller embeds that face. */
  used: (bold: boolean, italics: boolean) => void;
  /** Rewrite SVG text the same way (optional). */
  svg?: (svg: string, f: F, bold: boolean) => string;
}

/**
 * Per-glyph font fallback for a pdfmake definition, in place: a string in a family that lacks some of its characters
 * becomes runs, the missing ones in `spec.to`. Characters are never substituted. pdfmake flattens nested `text`
 * arrays and drops the outer node's properties, so an inline run that needs splitting is replaced by copies of itself
 * (same font size, colour, background, link…), not wrapped.
 */
export function fallbackWalker<F extends string>(base: { font: F; bold: boolean; italics: boolean }, spec: FallbackSpec<F>): { fix: <T>(node: T) => T; count: () => number } {
  let n = 0;
  type St = { font: F; bold: boolean; italics: boolean };
  const pieces = (s: string, st: St) => {
    const parts = splitFallback(s, (cp) => spec.falls(st.font, cp));
    if (parts) for (const p of parts) if (p.fb) { n++; spec.used(st.bold, st.italics); }
    return parts;
  };
  const styleOf = (o: Record<string, unknown>, st: St): St => ({
    font: spec.familyOf(o, st.font),
    bold: typeof o.bold === "boolean" ? o.bold : st.bold,
    italics: typeof o.italics === "boolean" ? o.italics : st.italics,
  });
  const KEYS = ["stack", "columns", "ul", "ol", "table", "body", "toc", "title", "content"];
  // `inText`: the node is an element of a `text` array (an inline run); the result may then be several runs.
  const walk = (node: unknown, st: St, inText: boolean): unknown => {
    if (typeof node === "string") {
      const parts = pieces(node, st);
      if (!parts) return node;
      const runs = parts.map((p) => (p.fb ? { text: p.text, font: spec.to } : p.text));
      return inText ? runs : { text: runs };
    }
    if (Array.isArray(node)) {
      if (!inText) return node.map((x) => walk(x, st, false));
      return node.flatMap((x) => {
        const r = walk(x, st, true);
        return Array.isArray(r) && !Array.isArray(x) ? r : [r];
      });
    }
    if (!node || typeof node !== "object") return node;
    const o = node as Record<string, unknown>;
    const next = styleOf(o, st);
    if (typeof o.svg === "string" && spec.svg) o.svg = spec.svg(o.svg, next.font, next.bold);
    if (typeof o.text === "string") {
      const parts = pieces(o.text, next);
      if (parts) {
        if (inText) return parts.map((p) => ({ ...o, text: p.text, ...(p.fb ? { font: spec.to } : {}) }));
        o.text = parts.map((p) => (p.fb ? { text: p.text, font: spec.to } : p.text));
      }
    } else if ("text" in o) o.text = walk(o.text, next, true);
    for (const k of KEYS) if (k in o) o[k] = walk(o[k], next, false);
    return o;
  };
  return { fix: <T>(node: T) => walk(node, base, false) as T, count: () => n };
}

/**
 * The same fallback inside SVG text (drawn by svg-to-pdfkit, which picks one font per element): characters the
 * element's family lacks are wrapped in `<tspan font-family="{to}">`. The tspan has no position attributes, so the
 * text flows on and text-anchor still measures the whole run. Entities stay as they are.
 */
export function svgFallback<F extends string>(svg: string, o: { root: F; familyOf: (name: string) => F | null; falls: (f: F, cp: number) => boolean; to: string; used?: (bold: boolean) => void }): string {
  type Frame = { f: F; bold: boolean; text: boolean };
  const stack: Frame[] = [];
  let out = "";
  for (const m of svg.matchAll(/(<[^>]*>)|([^<]+)/g)) {
    if (m[1]) {
      const tag = m[1];
      out += tag;
      if (/^<[?!]/.test(tag)) continue;
      if (tag.startsWith("</")) { stack.pop(); continue; }
      if (tag.endsWith("/>")) continue;
      const top: Frame = stack[stack.length - 1] ?? { f: o.root, bold: false, text: false };
      const name = /^<([\w:-]+)/.exec(tag)?.[1] ?? "";
      const fam = /\sfont-family(?:="([^"]*)"|='([^']*)')|font-family:\s*([^;"']+)/.exec(tag);
      const f = (fam && o.familyOf(fam.slice(1).find(Boolean) ?? "")) || top.f;
      const w = /font-weight(?:=["']|:\s*)(\w+)/.exec(tag);
      stack.push({ f, bold: w ? /bold|[6-9]00/.test(w[1]) : top.bold, text: top.text || name === "text" });
      continue;
    }
    const top = stack[stack.length - 1];
    if (!top?.text) { out += m[2]; continue; }
    let run = "", runFb = false;
    const flush = () => {
      if (!run) return;
      if (runFb) { out += `<tspan font-family="${o.to}">${run}</tspan>`; o.used?.(top.bold); } else out += run;
      run = "";
    };
    for (const t of m[2].matchAll(/&#x([\da-f]+);|&#(\d+);|&\w+;|[\s\S]/giu)) {
      const cp = t[1] ? parseInt(t[1], 16) : t[2] ? Number(t[2]) : t[0].length > 1 && t[0][0] === "&" ? 0x26 : t[0].codePointAt(0)!;
      const fb = cp >= 0x20 && o.falls(top.f, cp);
      if (fb !== runFb) { flush(); runFb = fb; }
      run += t[0];
    }
    flush();
  }
  return out;
}

type Dyn = (...a: unknown[]) => unknown;
/** Apply a fallback walker to the content and to every page's header/footer (pdfmake calls those per page). */
export function applyFallback<F extends string>(def: Record<string, unknown>, w: ReturnType<typeof fallbackWalker<F>>): void {
  def.content = w.fix(def.content);
  for (const k of ["header", "footer"] as const) {
    const f = def[k];
    if (typeof f === "function") def[k] = (...a: unknown[]) => w.fix((f as Dyn)(...a));
    else if (f) def[k] = w.fix(f);
  }
}

/** Emoji used in content have DejaVu equivalents; the variation selector has no glyph. */
const EMOJI: Record<string, string> = { "✅": "✓", "✔️": "✓", "❌": "✗", "🆕": "NEW", "⚠️": "⚠", "➡️": "→", "⬅️": "←", "⭐": "★" };
export function sanitize(s: string): string {
  let out = s;
  for (const [k, v] of Object.entries(EMOJI)) out = out.split(k).join(v);
  return out.replace(/️/g, "");
}

type Style = { font: Family; bold: boolean; italics: boolean };
const variant = (s: Style): Variant => (s.bold && s.italics ? "bolditalics" : s.bold ? "bold" : s.italics ? "italics" : "normal");

/**
 * Walk a pdfmake document definition (content, header/footer samples, SVG strings), applying
 * `sanitize` to every string in place and recording fonts and characters used.
 */
export function analyse(def: Record<string, unknown>, extra: unknown[] = []): FontNeeds {
  const variants = new Set<`${Family}:${Variant}`>();
  const outside = new Set<string>();
  let needFull = false;
  const chars = (s: string, st: Style) => {
    variants.add(`${st.font}:${variant(st)}`);
    for (const ch of s) {
      const cp = ch.codePointAt(0)!;
      if (cp < 0x20) continue;
      const t = tierFor(cp, st.font === "DejaVuSansMono");
      if (t === "full") needFull = true;
      else if (!t) outside.add(ch);
    }
  };
  const svgText = (svg: string) => {
    for (const m of svg.matchAll(/<text[^>]*font-family="(DejaVuSans(?:Mono)?)"([^>]*)>([^<]*)<\/text>/g)) {
      chars(m[3].replace(/&(amp|lt|gt|quot|#39);/g, "x"), { font: m[1] as Family, bold: /font-weight="bold"/.test(m[2]), italics: false });
    }
  };
  const walk = (node: unknown, st: Style): unknown => {
    if (typeof node === "string") { const s = sanitize(node); chars(s, st); return s; }
    if (Array.isArray(node)) return node.map((n) => walk(n, st));
    if (!node || typeof node !== "object") return node;
    const o = node as Record<string, unknown>;
    const next: Style = {
      font: (typeof o.font === "string" ? o.font : st.font) as Family,
      bold: typeof o.bold === "boolean" ? o.bold : st.bold,
      italics: typeof o.italics === "boolean" ? o.italics : st.italics,
    };
    if (typeof o.svg === "string") { o.svg = sanitize(o.svg); svgText(o.svg as string); }
    for (const k of ["text", "stack", "columns", "ul", "ol", "table", "body", "toc", "title", "content"]) {
      if (k in o && k !== "svg") o[k] = walk(o[k], next);
    }
    return o;
  };
  const ds = (def.defaultStyle ?? {}) as Partial<Style>;
  const base: Style = { font: (ds.font as Family) ?? "DejaVuSans", bold: !!ds.bold, italics: !!ds.italics };
  def.content = walk(def.content, base);
  if (def.info && typeof def.info === "object") for (const [k, v] of Object.entries(def.info)) if (typeof v === "string") (def.info as Record<string, string>)[k] = sanitize(v);
  for (const e of extra) walk(e, base);
  const tier = needFull ? "full" : "core";
  // Mono text: glyphs the Mono faces lack at this tier (≪, ⋈; ✓ in the full faces) are drawn with DejaVuSans.
  const falls = (f: Family, cp: number) => f === "DejaVuSansMono" && !monoDraws(cp, tier) && sansDraws(cp, tier);
  const used = (bold: boolean, italics: boolean) => variants.add(`DejaVuSans:${variant({ font: "DejaVuSans", bold, italics })}`);
  const asFamily = (n: string): Family | null => (n.trim().replace(/['"]/g, "") === "DejaVuSansMono" ? "DejaVuSansMono" : n.trim().replace(/['"]/g, "") === "DejaVuSans" ? "DejaVuSans" : null);
  applyFallback(def, fallbackWalker<Family>(base, {
    familyOf: (o, inh) => (typeof o.font === "string" ? (o.font as Family) : inh), falls, to: "DejaVuSans", used,
    svg: (svg, f) => svgFallback(svg, { root: f, familyOf: asFamily, falls, to: "DejaVuSans", used: (b) => used(b, false) }),
  }));
  return { variants, tier, outside: [...outside] };
}
