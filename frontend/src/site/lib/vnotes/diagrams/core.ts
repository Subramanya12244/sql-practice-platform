/**
 * Shared drawing context for the Visual Notes diagrams: text measurement (real advance widths of the fonts each target uses),
 * wrapping, escaping, and element builders that stamp the animation attributes of the contract (§5):
 *   data-vn-anim="stroke|text|fade|pop|mark", data-vn-step="<n>", pathLength="1" on drawable strokes.
 * Appearance is set with presentation attributes only (fill, stroke, font-*): no CSS classes, filters, masks, clip paths,
 * patterns or markers, so svg-to-pdfkit (PDF) and resvg (PNG) render the same picture as the browser.
 */
import { INK, PAPER, TIP, VN_FONTS, type InkTone } from "../ink";
import type { Tone } from "../types";
import { Pen, f1 } from "../sketch";
import { ADV } from "./metrics";
import { paint, type ColorRole, type InkRole, type PaletteMode } from "./palette";
import { inlinePlain, inlineRuns, type InlineRun } from "../inline";

export type FontKind = "hand" | "text" | "mono";
export type Target = "web" | "pdf";
export type Anim = "stroke" | "text" | "fade" | "pop" | "mark";

export const GRAPHITE = INK.graphite.ink;
/** Secondary text: 7.0:1 on the sheet. */
export const MUTED = "#55555b";
/** Rules and light strokes only (never text). */
export const FAINT = "#b9bcc4";
export const SHEET = PAPER.sheet;
export const CODE_BG = "#f6f4ee";
export const HIGHLIGHT = INK.highlight.wash;

export const inkOf = (tone?: Tone | "tip"): InkTone => (tone === "tip" ? TIP : INK[tone ?? "graphite"]);

// ── Measurement ─────────────────────────────────────────────────────────
const parse = (s: string) => s.split(",").map(Number);
const TABLES = {
  handR: parse(ADV.handR), handB: parse(ADV.handB), textR: parse(ADV.textR), textB: parse(ADV.textB),
  pdfTextR: parse(ADV.pdfTextR), pdfTextB: parse(ADV.pdfTextB),
};
/** Font-family attribute values. Web: the CSS families from vnotes.css plus fallbacks; PDF: the names E registers. */
export function fontFamily(kind: FontKind, target: Target): string {
  const name = VN_FONTS[kind];
  if (target === "pdf") return name;
  if (kind === "hand") return `'${name}', 'Kalam', 'Segoe Print', 'Bradley Hand', cursive`;
  if (kind === "mono") return `'${name}', 'JetBrains Mono', 'JetBrains Mono Fallback', ui-monospace, Menlo, monospace`;
  return `'${name}', 'Inter', 'Inter Fallback', system-ui, sans-serif`;
}

/** Width of a string in px at `size`. Web adds a small safety margin for the fallback face shown before the web font loads. */
export function textWidth(s: string, size: number, kind: FontKind, target: Target, bold = false): number {
  if (kind === "mono") return [...s].length * size * (target === "pdf" ? 0.602 : 0.6);
  const t = kind === "hand" ? (bold ? TABLES.handB : TABLES.handR) : target === "pdf" ? (bold ? TABLES.pdfTextB : TABLES.pdfTextR) : bold ? TABLES.textB : TABLES.textR;
  let w = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c >= 32 && c <= 126) w += t[c - 32];
    else if (c >= 0x2e80) w += 1000; // CJK and other wide scripts
    else w += 640;
  }
  const safety = target === "web" ? (kind === "hand" ? 1.06 : 1.03) : 1.01;
  return (w / 1000) * size * safety;
}

/**
 * Where to hard-break a token that is wider than the line, given that its first `n` characters fit: just after the last
 * punctuation (`_ / . , ( [ { = & ? : ; -`) or before a lower→upper case change in the second half of the fit, so
 * `page_size=50` breaks as `page_size=` + `50` and `DAGScheduler` as `DAG` + `Scheduler`, not at an arbitrary letter.
 * Falls back to `n` (PARKED item 7).
 */
export function breakAt(chars: readonly string[], n: number): number {
  for (let j = n; j >= Math.max(2, Math.ceil(n * 0.5)); j--) {
    if (/[_/.,([{=&?:;-]/.test(chars[j - 1])) return j;
    if (j < chars.length && /\p{Ll}/u.test(chars[j - 1]) && /\p{Lu}/u.test(chars[j])) return j;
  }
  return n;
}

/** Word wrap to `max` px; tokens longer than a line are hard-broken (at punctuation when possible). Explicit "\n" starts a new line. */
export function wrap(s: string, max: number, size: number, kind: FontKind, target: Target, bold = false): string[] {
  const out: string[] = [];
  for (const para of String(s).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, kind, target, bold) <= max) { line = next; continue; }
      if (line) out.push(line);
      line = word;
      while (textWidth(line, size, kind, target, bold) > max && [...line].length > 1) {
        const chars = [...line];
        let n = chars.length - 1;
        while (n > 1 && textWidth(chars.slice(0, n).join(""), size, kind, target, bold) > max) n--;
        n = breakAt(chars, n);
        out.push(chars.slice(0, n).join(""));
        line = chars.slice(n).join("");
      }
    }
    out.push(line);
  }
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out.length ? out : [""];
}

/**
 * Word wrap of styled runs (see md()). Words are split on whitespace across run boundaries, so "`COUNT(*)`," is one word of
 * two runs; widths come from `width` (the visible characters in each run's own face). Over-long words are hard-broken by
 * character, like wrap(). A space between two words keeps the style both sides share (a space inside a code run stays
 * code). Returns encoded lines; an empty paragraph is "".
 */
/** Paragraphs (split on "\n") of words (split on whitespace) of styled runs; a word may span several runs. */
export function runWords(runs: readonly StyledRun[]): StyledRun[][][] {
  type Word = StyledRun[];
  const paras: Word[][] = [[]];
  let word: Word = [];
  const endWord = () => { if (word.length) paras[paras.length - 1].push(word); word = []; };
  for (const r of runs) {
    for (const part of r.text.split(/(\n|\s+)/)) {
      if (!part) continue;
      if (part === "\n") { endWord(); paras.push([]); }
      else if (/^\s+$/.test(part)) { endWord(); part.split("\n").slice(1).forEach(() => paras.push([])); }
      else word.push({ text: part, bits: r.bits });
    }
  }
  endWord();
  return paras;
}

export function wrapRuns(runs: readonly StyledRun[], max: number, width: (r: StyledRun) => number): string[] {
  const out: string[] = [];
  const w = (rs: readonly StyledRun[]) => rs.reduce((a, r) => a + width(r), 0);
  for (const para of runWords(runs)) {
    let line: StyledRun[] = [];
    for (const wd of para) {
      const sp: StyledRun[] = line.length ? [{ text: " ", bits: line[line.length - 1].bits & wd[0].bits }] : [];
      const next = [...line, ...sp, ...wd];
      if (w(next) <= max) { line = next; continue; }
      if (line.length) out.push(encodeRuns(line));
      line = [...wd];
      // Hard-break a word wider than the line, keeping each character's run.
      const chars = () => line.flatMap((r) => [...r.text].map((ch) => ({ text: ch, bits: r.bits })));
      while (w(line) > max && chars().length > 1) {
        const cs = chars();
        let n = cs.length - 1;
        while (n > 1 && w(cs.slice(0, n)) > max) n--;
        n = breakAt(cs.map((c) => c.text), n);
        out.push(encodeRuns(cs.slice(0, n)));
        line = cs.slice(n);
      }
    }
    out.push(encodeRuns(line));
  }
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out.length ? out : [""];
}

export const lineHeight = (size: number, kind: FontKind) => size * (kind === "hand" ? 1.28 : 1.34);
/** Baseline offset from the top of a line box. */
export const baseline = (size: number, kind: FontKind) => size * (kind === "hand" ? 0.98 : 1.0);

// ── Escaping and plain text ─────────────────────────────────────────────
export const esc = (s: string) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/**
 * Strip the Md subset to plain text: aria labels, <title>/<desc> and other accessible text. Uses the shared tokenizer
 * (lib/vnotes/inline.ts), so a mark is removed exactly when the web renders it as a mark and malformed marks stay literal.
 */
export const plain = (src: string) => inlinePlain(src);

// ── Styled runs inside SVG text (renderer hardening R2, 2026-12-24) ─────
/*
 * Labels that are Md (node labels and sub-labels, edge labels, group titles, table cells...) go through `md()` before
 * they reach `Ctx.wrap` / `Ctx.measure` / `Ctx.text`. A label without marks comes back unchanged, so its SVG is byte for
 * byte what it was. A label with marks becomes styled runs encoded inline with private-use run markers (U+E100 + bits:
 * 1 code, 2 strong, 4 em): every later step (wrap, measure, draw) decodes the markers and never re-parses markdown, so a
 * wrapped line keeps the styling of the run it came from. Ctx.text draws an encoded string as one <tspan> per run.
 * Code, data and anything else that is not Md is never passed through md(): it stays literal.
 */
const RUN0 = 0xe100;
const RUN_ANY = /[-]/;
export const RUN_CODE = 1, RUN_STRONG = 2, RUN_EM = 4;
export interface StyledRun { text: string; bits: number }
const runMark = (bits: number) => String.fromCharCode(RUN0 + bits);
const runBits = (r: InlineRun) => (r.code ? RUN_CODE : 0) | (r.strong ? RUN_STRONG : 0) | (r.em ? RUN_EM : 0);
export const isStyled = (s: string) => RUN_ANY.test(s);
/** Encode styled runs (adjacent runs with the same style are merged). */
export function encodeRuns(runs: readonly StyledRun[]): string {
  let out = "", prev = -1;
  for (const r of runs) {
    if (!r.text) continue;
    if (r.bits !== prev) { out += runMark(r.bits); prev = r.bits; }
    out += r.text;
  }
  return out;
}
/** An Md label as a drawable string: unchanged without marks, else encoded styled runs (links reduced to their label). */
export function md(src: unknown): string {
  const s = String(src ?? "");
  if (!/[`*[\\]/.test(s) || isStyled(s)) return s;
  const runs = inlineRuns(s);
  if (runs.every((r) => !r.code && !r.strong && !r.em) && runs.map((r) => r.text).join("") === s) return s;
  return encodeRuns(runs.map((r) => ({ text: r.text, bits: runBits(r) }))) || "";
}
/** Join drawable strings (plain or styled) without one part's style leaking into the next. */
export const joinStyled = (...parts: string[]): string =>
  parts.some(isStyled) ? encodeRuns(parts.flatMap(decodeRuns)) : parts.join("");
/** Styled runs of a drawable string (a string without markers is one plain run). */
export function decodeRuns(s: string): StyledRun[] {
  if (!RUN_ANY.test(s)) return s ? [{ text: s, bits: 0 }] : [];
  const out: StyledRun[] = [];
  let bits = 0, buf = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c >= RUN0 && c <= RUN0 + 7) { if (buf) out.push({ text: buf, bits }); buf = ""; bits = c - RUN0; }
    else buf += ch;
  }
  if (buf) out.push({ text: buf, bits });
  return out;
}
/** The visible characters of a drawable string (markers removed). */
export const visibleText = (s: string) => s.replace(/[-]/g, "");
/** Inline code inside hand/text labels is drawn in the mono face at this fraction of the label size. */
export const CODE_SCALE = 0.9;
/** Code faces never ligate: `>=` and `<>` must stay two characters (PARKED item 11). */
export const NO_LIGATURES = "font-variant-ligatures:none;font-feature-settings:'liga' 0,'calt' 0";
/**
 * Style of plain mono text (no tspans): no ligatures, and spaces kept as typed (code indentation) with `white-space:pre`
 * plus the `xml:space="preserve"` attribute (svg-to-pdfkit and resvg read the attribute). Spaces stay U+0020, so code copied
 * from a diagram is the source text (it used to be U+00A0, which Python and SQL reject; R3 known gap). Mono tspans (code
 * runs) get NO_LIGATURES only: see Ctx.text.
 */
export const MONO_STYLE = `white-space:pre;${NO_LIGATURES}`;
/** Glyphs Kalam lacks, mapped to ASCII for the PDF (the web falls back per glyph). */
const HAND_PDF: Record<string, string> = { "→": "->", "←": "<-", "↑": "^", "↓": "v", "✓": "v", "✗": "x", "★": "*", "≡": "=", "⋮": ":", "↔": "<->" };
export const handSafe = (s: string, target: Target) => (target === "pdf" ? s.replace(/[→←↑↓✓✗★≡⋮↔]/g, (c) => HAND_PDF[c]) : s);

// ── Context ─────────────────────────────────────────────────────────────
export interface TextOpts {
  font: FontKind; size: number; fill?: string; bold?: boolean; italic?: boolean; anchor?: "start" | "middle" | "end";
  anim?: Anim | null; step?: number;
}
export interface PathOpts {
  stroke?: string; width?: number; fill?: string; dash?: string | null; anim?: Anim | null; step?: number; opacity?: number;
}

export class Ctx {
  readonly pen: Pen;
  readonly target: Target;
  readonly rough: number;
  /** "fixed": literal print inks (PDF, exports, resvg). "css": var(--vn-<role>, hex) in style attributes (web). See palette.ts. */
  readonly palette: PaletteMode;
  private stepNo = -1;
  constructor(seed: string, target: Target, roughness = 1, palette?: PaletteMode) {
    this.target = target;
    this.rough = Math.max(0, roughness);
    this.pen = new Pen(seed, { roughness: this.rough });
    this.palette = palette ?? (target === "pdf" ? "fixed" : "css");
  }
  /** A colour role for this target: the fixed hex (pdf / fixed) or `var(--vn-<role>,#hex)` (web). */
  color(role: ColorRole): string { return paint(role, this.palette); }
  /** Stroke/text ink of a tone (graphite and highlight write in graphite). */
  ink(tone?: Tone | "tip"): string {
    if (!tone || tone === "graphite" || tone === "highlight") return this.color("graphite");
    return this.color(`ink-${tone as InkRole}`);
  }
  /** Fill (wash) of a tone; graphite → the sheet, highlight → the marker yellow. */
  wash(tone?: Tone | "tip"): string {
    if (!tone || tone === "graphite") return this.color("sheet");
    if (tone === "highlight") return this.color("highlight");
    return this.color(`wash-${tone as InkRole}`);
  }
  /**
   * Paint attributes. Fixed palette: presentation attributes, exactly as before roles existed. CSS palette: colours that
   * resolve to a role move into one `style` attribute (var() with a hex fallback); "none" and unknown literals stay attributes.
   */
  private paintAttrs(props: [string, string | undefined][]): string[] {
    const attrs: string[] = [], style: string[] = [];
    for (const [k, v] of props) {
      if (v === undefined) continue;
      const out = paint(v, this.palette);
      if (out.startsWith("var(")) style.push(`${k}:${out}`);
      else attrs.push(`${k}="${out}"`);
    }
    if (style.length) attrs.push(`style="${style.join(";")}"`);
    return attrs;
  }
  /** Start a new animation step and return its number. */
  step(): number { return ++this.stepNo; }
  /** Current step (or 0 before the first). */
  get cur(): number { return Math.max(0, this.stepNo); }
  get steps(): number { return this.stepNo + 1; }

  /** Advance width of a drawable string; styled runs are measured in the face, size and weight they are drawn in. */
  measure(s: string, size: number, kind: FontKind, bold = false) {
    if (!isStyled(s)) return textWidth(this.safe(s, kind), size, kind, this.target, bold);
    return decodeRuns(s).reduce((w, r) => w + this.runWidth(r, size, kind, bold), 0);
  }
  /** Word wrap. A styled string wraps on its visible characters and every line keeps its runs' styling (encoded). */
  wrap(s: string, max: number, size: number, kind: FontKind, bold = false) {
    if (!isStyled(s)) return wrap(this.safe(s, kind), max, size, kind, this.target, bold);
    return wrapRuns(decodeRuns(s), max, (r) => this.runWidth(r, size, kind, bold));
  }
  /** Width of the widest word (layouts size boxes so no word has to be hard-broken). */
  longestWord(s: string, size: number, kind: FontKind, bold = false): number {
    if (!isStyled(s)) return Math.max(0, ...s.split(/\s+/).map((w) => this.measure(w, size, kind, bold)));
    return Math.max(0, ...runWords(decodeRuns(s)).flat().map((wd) => wd.reduce((a, r) => a + this.runWidth(r, size, kind, bold), 0)));
  }
  /**
   * Largest size (in 0.5 steps, not below `min`) at which the widest word fits `max`: narrow columns (phone-width lanes and
   * sequence actors) shrink a label instead of hard-breaking a word mid-token (PARKED item 7).
   */
  fit(s: string, max: number, size: number, kind: FontKind, bold = false, min = size * 0.75): number {
    let sz = size;
    while (sz - 0.5 >= min && this.longestWord(s, sz, kind, bold) > max) sz -= 0.5;
    return sz;
  }
  private safe(s: string, kind: FontKind) { return kind === "hand" ? handSafe(s, this.target) : s; }
  private runFace(r: StyledRun, size: number, kind: FontKind): { font: FontKind; size: number } {
    if (!(r.bits & RUN_CODE)) return { font: kind, size };
    return { font: "mono", size: kind === "mono" ? size : size * CODE_SCALE };
  }
  private runWidth(r: StyledRun, size: number, kind: FontKind, bold: boolean): number {
    const face = this.runFace(r, size, kind);
    const text = face.font === "hand" ? this.safe(r.text, "hand") : r.text;
    return textWidth(text, face.size, face.font, this.target, bold || !!(r.bits & RUN_STRONG));
  }
  /** One <tspan> per run, each naming its face (the PDF font analysis reads every text/tspan on its own). */
  private runSpans(s: string, o: TextOpts): string {
    return decodeRuns(s).map((r) => {
      const face = this.runFace(r, o.size, o.font);
      const code = !!(r.bits & RUN_CODE);
      const str = face.font === "mono" ? r.text : this.safe(r.text, face.font);
      const attrs = [
        `font-family="${esc(fontFamily(face.font, this.target))}"`,
        face.size !== o.size ? `font-size="${f1(face.size)}"` : "",
        r.bits & RUN_STRONG && !o.bold ? `font-weight="bold"` : "",
        r.bits & RUN_EM && !o.italic ? `font-style="italic"` : "",
        code ? `class="vn-svg-code"` : "",
        face.font === "mono" ? `style="${NO_LIGATURES}"` : "",
      ].filter(Boolean).join(" ");
      return `<tspan ${attrs}>${esc(str)}</tspan>`;
    }).join("");
  }

  private animAttrs(anim: Anim | null | undefined, step: number | undefined) {
    if (!anim) return "";
    return ` data-vn-anim="${anim}" data-vn-step="${step ?? this.cur}"`;
  }

  text(x: number, y: number, s: string, o: TextOpts): string {
    // Mono text keeps its spaces (code indentation) as ordinary spaces: xml:space="preserve" + white-space:pre stop SVG
    // collapsing them (see MONO_STYLE).
    // Styled strings (md()) draw one <tspan> per run; everything else is one text node exactly as before.
    const styled = isStyled(String(s));
    const str = o.font === "mono" ? String(s) : this.safe(String(s), o.font);
    const fill = this.paintAttrs([["fill", o.fill ?? GRAPHITE]]);
    // Mono text is code or data: no ligatures (`>=` stays two glyphs, PARKED item 11). Merged into the palette's style.
    // Plain mono text (code lines, table cells) also keeps runs of spaces (indentation): MONO_STYLE + xml:space="preserve".
    // Text with tspans does not: svg-to-pdfkit misplaces the runs of a preserved <text> that has tspans (a103 PDF p8,
    // "ttest_ind" drawn over the next column, R4 QA), and wrapped styled lines only ever hold single spaces.
    if (o.font === "mono") {
      const st = styled ? NO_LIGATURES : MONO_STYLE;
      const i = fill.findIndex((a) => a.startsWith("style=\""));
      if (i >= 0) fill[i] = `${fill[i].slice(0, -1)};${st}"`;
      else fill.push(`style="${st}"`);
      if (!styled) fill.push(`xml:space="preserve"`);
    }
    const attrs = [
      `x="${f1(x)}"`, `y="${f1(y)}"`, `font-family="${esc(fontFamily(o.font, this.target))}"`, `font-size="${f1(o.size)}"`,
      o.bold ? `font-weight="bold"` : "", o.italic ? `font-style="italic"` : "", ...fill,
      o.anchor && o.anchor !== "start" ? `text-anchor="${o.anchor}"` : "",
    ].filter(Boolean).join(" ");
    return `<text ${attrs}${this.animAttrs(o.anim === undefined ? "text" : o.anim, o.step)}>${styled ? this.runSpans(String(s), o) : esc(str)}</text>`;
  }
  /** Several lines starting with the line box top at `top`. Returns markup and the height used. */
  lines(x: number, top: number, ls: string[], o: TextOpts): { svg: string; h: number } {
    const lh = lineHeight(o.size, o.font);
    const svg = ls.map((l, i) => this.text(x, top + i * lh + baseline(o.size, o.font), l, o)).join("");
    return { svg, h: ls.length * lh };
  }
  path(d: string, o: PathOpts = {}): string {
    if (!d) return "";
    const fill = o.fill ?? "none";
    const stroked = !!o.stroke && o.stroke !== "none";
    const dash = o.dash ?? null;
    // A dashed stroke cannot be "drawn" with the dash-offset technique, so it fades in instead.
    const anim = o.anim === undefined ? (stroked && fill === "none" ? (dash ? "fade" : "stroke") : "fade") : o.anim;
    const attrs = [
      `d="${d}"`, ...this.paintAttrs([["fill", fill], ["stroke", stroked ? o.stroke : "none"]]),
      stroked ? `stroke-width="${f1(o.width ?? 1.6)}" stroke-linecap="round" stroke-linejoin="round"` : "",
      dash && stroked ? `stroke-dasharray="${dash}"` : "", o.opacity !== undefined ? `opacity="${o.opacity}"` : "",
      anim === "stroke" ? `pathLength="1"` : "",
    ].filter(Boolean).join(" ");
    return `<path ${attrs}${this.animAttrs(anim, o.step)}/>`;
  }
  rect(x: number, y: number, w: number, h: number, fill: string, o: { anim?: Anim | null; step?: number; rx?: number } = {}): string {
    return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"${o.rx ? ` rx="${f1(o.rx)}"` : ""} ${this.paintAttrs([["fill", fill]]).join(" ")}${this.animAttrs(o.anim === undefined ? "fade" : o.anim, o.step)}/>`;
  }
  group(x: number, y: number, body: string): string {
    return x === 0 && y === 0 ? body : `<g transform="translate(${f1(x)} ${f1(y)})">${body}</g>`;
  }

  /** Small non-colour tone cue at (x, y) = top-left of a 12×12 box: ! triangle, tick, star, three lines. */
  toneMark(tone: Tone | "tip" | undefined, x: number, y: number, step?: number): string {
    if (!tone || tone === "graphite" || tone === "highlight") return "";
    const ink = inkOf(tone).ink;
    const p = this.pen;
    const o = { stroke: ink, width: 1.4, step };
    if (tone === "result") return this.path(p.check(x, y, 12), o);
    if (tone === "advanced") return this.path(p.star(x + 6, y + 6, 6.5), o);
    if (tone === "warning") return this.path(p.polyline([[x + 6, y], [x + 12, y + 11], [x, y + 11], [x + 6, y]]), o) + this.path(`M${f1(x + 6)} ${f1(y + 4)} L${f1(x + 6)} ${f1(y + 7.5)} M${f1(x + 6)} ${f1(y + 9.3)} L${f1(x + 6)} ${f1(y + 9.6)}`, { ...o, width: 1.5 });
    // definition / tip: three short lines (≡)
    return this.path(`M${f1(x)} ${f1(y + 2)} L${f1(x + 12)} ${f1(y + 2)} M${f1(x)} ${f1(y + 6)} L${f1(x + 12)} ${f1(y + 6)} M${f1(x)} ${f1(y + 10)} L${f1(x + 8)} ${f1(y + 10)}`, o);
  }
}

/** Wrap a finished body into the root SVG element. */
export function svgRoot(w: number, h: number, title: string, body: string, background?: string): string {
  const W = Math.ceil(w), H = Math.ceil(h);
  const t = esc(title);
  const bg = background ? `<rect x="0" y="0" width="${W}" height="${H}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t}"><title>${t}</title>${bg}${body}</svg>`;
}

/** Display text of a table/dataframe cell. */
export const cellText = (c: unknown): string => (c === null || c === undefined ? "NULL" : typeof c === "number" ? fmtNum(c) : String(c));
export function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 1e6) / 1e6);
}
/**
 * A number, or a string that prints one (pandas floats arrive as "5.0", PostgreSQL numerics as "12905.31", missing floats as
 * "NaN"). Strings with a leading zero ("05021") are codes, not numbers.
 */
export const isNumeric = (c: unknown) =>
  typeof c === "number" || (typeof c === "string" && /^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|NaN|-?inf)$/.test(c.trim()));
