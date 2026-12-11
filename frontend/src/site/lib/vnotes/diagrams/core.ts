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

/** Word wrap to `max` px; tokens longer than a line are hard-broken. Explicit "\n" starts a new line. */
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
        out.push(chars.slice(0, n).join(""));
        line = chars.slice(n).join("");
      }
    }
    out.push(line);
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
/** Strip the Md subset to plain text (labels in SVG cannot carry links or inline code styling). */
export const plain = (md: string) =>
  String(md).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/`([^`]+)`/g, "$1");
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

  measure(s: string, size: number, kind: FontKind, bold = false) { return textWidth(this.safe(s, kind), size, kind, this.target, bold); }
  wrap(s: string, max: number, size: number, kind: FontKind, bold = false) { return wrap(this.safe(s, kind), max, size, kind, this.target, bold); }
  private safe(s: string, kind: FontKind) { return kind === "hand" ? handSafe(s, this.target) : s; }

  private animAttrs(anim: Anim | null | undefined, step: number | undefined) {
    if (!anim) return "";
    return ` data-vn-anim="${anim}" data-vn-step="${step ?? this.cur}"`;
  }

  text(x: number, y: number, s: string, o: TextOpts): string {
    // Mono text keeps its spaces (code indentation): SVG collapses ordinary spaces, so they become no-break spaces.
    const str = o.font === "mono" ? String(s).replace(/ /g, "\u00a0") : this.safe(String(s), o.font);
    const attrs = [
      `x="${f1(x)}"`, `y="${f1(y)}"`, `font-family="${esc(fontFamily(o.font, this.target))}"`, `font-size="${f1(o.size)}"`,
      o.bold ? `font-weight="bold"` : "", o.italic ? `font-style="italic"` : "", ...this.paintAttrs([["fill", o.fill ?? GRAPHITE]]),
      o.anchor && o.anchor !== "start" ? `text-anchor="${o.anchor}"` : "",
    ].filter(Boolean).join(" ");
    return `<text ${attrs}${this.animAttrs(o.anim === undefined ? "text" : o.anim, o.step)}>${esc(str)}</text>`;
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
