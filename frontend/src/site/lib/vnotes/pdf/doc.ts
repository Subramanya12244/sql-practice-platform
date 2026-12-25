/**
 * Visual Notes PDF document (Agent E). Pure: VisualNote[] → pdfmake document definition. No DOM, no fetch,
 * so it runs in the PDF worker and directly in Node tests.
 *
 * Layout rules (see docs/roadmap/VISUAL_NOTES_E_NOTES.md):
 * - A4 portrait, margins 48 pt left/right, 64 top (running header), 56 bottom (footer "Page X of Y").
 *   No page fill (print-friendly); paper "ruled" adds very light rules only.
 * - Each note starts with a title block; in a collection each note starts a new page after a cover with contents.
 * - Section headings: hand font, kicker badge, hand underline. A heading never ends a page: it is grouped with
 *   its first block, or (before tables, lists, long text) moved by the pageBreakBefore rule.
 * - Body text is real text (VN Text), code is VN Mono, pre-wrapped at the column limit with a ↪ continuation mark
 *   (long tokens hard-wrapped, never clipped), split into page-sized chunks at logical boundaries.
 * - Diagrams are vector SVG from renderDiagram(target "pdf"). Fit to width (never upscaled). Taller than the space
 *   left: moved whole to the next page. Taller than a page: own page scaled to fit if the scale stays ≥ MIN_DIAGRAM_SCALE,
 *   else split into bands with "part i of n" labels. Much wider than the page: re-rendered for a landscape page.
 * - Spoilers (section, code, trace) only with includeSpoilers; otherwise one line says how to include them.
 */
import type { Content, ContextPageSize, Node, TDocumentDefinitions } from "pdfmake/interfaces";
import { highlight, type TokenKind } from "../../notes/highlight";
import { chunkCode, type CodeLine } from "../../notes/layout";
import { renderDiagram as defaultRenderDiagram, isDiagram, type DiagramOptions, type DiagramResult } from "../diagrams";
import { renderDiagramSpec, type SpecOptions } from "../diagrams/spec";
import type { ComparisonBlock, DiagramSpec, DiagramSpecBlock } from "../../klib/types";
import { INK, PAPER, TIP } from "../ink";
import type { CalloutBlock, CodeBlock, CompareBlock, DiagramBlock, NoteBlock, NoteId, NoteSection, TableBlock, Tone, VisualNote } from "../types";
import { HAND, MONO, TEXT, inHand } from "./fonts";
import { inlinePlain, inlineTokens, type InlineToken } from "../inline";
import { badgeSvg, svgBand, svgViewBox, underlineSvg } from "./sketch";

// ── Geometry ─────────────────────────────────────────────────────────────
export const PAGE = { W: 595.28, H: 841.89, MX: 48, TOP: 64, BOTTOM: 56 } as const;
export const CONTENT_W = PAGE.W - 2 * PAGE.MX;
export const LANDSCAPE_W = PAGE.H - 2 * PAGE.MX;
export const BODY_H = { portrait: PAGE.H - PAGE.TOP - PAGE.BOTTOM, landscape: PAGE.W - PAGE.TOP - PAGE.BOTTOM } as const;
/** A diagram is never drawn below 60% of the size the renderer asked for (labels stay ≥ ~6 pt). */
export const MIN_DIAGRAM_SCALE = 0.6;
/** Upper bound for one PDF (collections): keeps generation time and file size reasonable on phones. */
export const MAX_NOTES_PER_PDF = 40;
/** Room kept above a figure for a section heading that is grouped with it. */
/** Heading (≈47 pt incl. margins, one line) + figure margins, with slack for measurement error. */
const HEADING_ROOM = 66;
export const HIDDEN_SOLUTION = "Solution hidden — reveal it in DataForge to include it.";
export const PY_REDACTED = "Reference solution not included: reveal or solve the exercise in DataForge, then download again to include it.";

const C = { ink: INK.graphite.ink, muted: "#55555b", faint: "#76767c", rule: "#d9d9d3", codeBg: "#f6f6f2", codeBorder: "#d6d6cf" } as const;

export interface PdfOptions {
  /** Document title (header, PDF metadata, collection cover). Defaults to the note title. */
  title?: string;
  paper?: "plain" | "ruled";
  includeSpoilers: boolean;
  /** 0 = straight lines, 1 = hand-drawn wobble (default). */
  roughness?: 0 | 1;
  /** Display date on title blocks / cover (default: today, YYYY-MM-DD). */
  generatedAt?: string;
  /** Collection subtitle, e.g. "Dataset collection". */
  subtitle?: string;
  /** Shown on the cover (e.g. "40 of 52 notes included"). */
  notice?: string;
  /** Python notes built without the client-side task: the title block says the solution is not included. */
  redacted?: NoteId[];
  /**
   * Shared node-id counter for a caller that merges several builds into one document (lib/dual/printedPdf.ts). pdfmake needs
   * every node id to be unique; each build used to count from 0, so two notes both had "vn-note-0" and the export stalled.
   */
  uid?: { n: number };
  /** Absolute origin for in-app links (e.g. https://dataforge…); relative links stay plain text without it. */
  siteUrl?: string;
}
export type DiagramRenderer = (block: DiagramBlock, o: DiagramOptions) => DiagramResult;
export type SpecRenderer = (spec: DiagramSpec, o: SpecOptions) => DiagramResult;
export interface BuildReport { diagrams: number; scaled: string[]; split: string[]; landscape: string[]; nativeTables: number }
interface Mark { node: object; note: string; section?: string }

interface Ctx {
  o: PdfOptions; render: DiagramRenderer; renderSpec: SpecRenderer; rough: number; report: BuildReport; marks: Mark[];
  noteId: string; noteTitle: string; uid: { n: number };
}

// ── Text ─────────────────────────────────────────────────────────────────
type Run = Content & Record<string, unknown>;
/** Split hand-font text into runs: characters the handwriting font lacks fall back to VN Text. */
export function handRuns(s: string, extra: Record<string, unknown> = {}): Run[] {
  const out: Run[] = [];
  let cur = "", curHand = true;
  const flush = () => { if (cur) out.push((curHand ? { text: cur, ...extra } : { text: cur, ...extra, font: TEXT }) as Run); cur = ""; };
  for (const ch of s) {
    const h = inHand(ch.codePointAt(0)!);
    if (cur && h !== curHand) flush();
    curHand = h; cur += ch;
  }
  flush();
  return out;
}

/**
 * Inline Markdown subset (**bold**, *italic*, `code`, [link](/path)) → runs, on the shared tokenizer (../inline.ts, R1),
 * so the PDF reads marks exactly like the site: code inside bold, one level of nesting, escapes, literal `x**2`.
 * `hand`: plain parts in the hand font. `codeSize`: code-run size (default 8.4 pt for body text; null = inherit, for
 * titles and headings). Links: internal paths become absolute with `siteUrl`, http(s) stays, anything else is its label.
 */
export function inline(md: string, o: { hand?: boolean; siteUrl?: string; color?: string; codeSize?: number | null } = {}): Run[] {
  const out: Run[] = [];
  const codeSize = o.codeSize === undefined ? 8.4 : o.codeSize;
  const walk = (ts: InlineToken[], st: Record<string, unknown>) => {
    for (const t of ts) {
      if (t.type === "text") { if (o.hand) out.push(...handRuns(t.value, st)); else out.push({ text: t.value, ...st } as Run); }
      else if (t.type === "code") out.push({ text: t.value, ...st, font: MONO, ...(codeSize ? { fontSize: codeSize } : {}), background: "#eeeee8", color: o.color ?? C.ink } as Run);
      else if (t.type === "strong") walk(t.children, { ...st, bold: true });
      else if (t.type === "em") walk(t.children, { ...st, italics: true });
      else {
        const href = t.kind === "internal" && o.siteUrl ? o.siteUrl + t.href : t.kind === "external" ? t.href : undefined;
        walk(t.children, href ? { ...st, link: href, decoration: "underline", color: INK.definition.ink } : st);
      }
    }
  };
  walk(inlineTokens(md), {});
  return out;
}
/** Title-like strings (typed string but rendered as Md on the site): marks resolved, code at the surrounding size. */
const mdTitle = (s: string, hand = false) => inline(s, { hand, codeSize: null });
const toneInk = (t?: Tone) => (t && t !== "graphite" && t !== "highlight" ? INK[t].ink : C.ink);
const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
/** Rough width of hand-font text (Kalam is wide: ~0.55 em per character). */
const handWidth = (s: string, size: number) => s.length * size * 0.55;

function hidden(): Content {
  return {
    table: { widths: ["*"], body: [[{ text: HIDDEN_SOLUTION, italics: true, color: C.muted, fontSize: 9 }]] },
    layout: dashedBox(C.rule), margin: [0, 2, 0, 8], unbreakable: true,
  } as Content;
}
const dash = { dash: { length: 3, space: 2 } };
function dashedBox(color: string) {
  return { hLineWidth: () => 0.7, vLineWidth: () => 0.7, hLineColor: () => color, vLineColor: () => color, hLineStyle: () => dash, vLineStyle: () => dash, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 5, paddingBottom: () => 5 };
}

// ── Blocks ───────────────────────────────────────────────────────────────
function callout(b: CalloutBlock, c: Ctx): Content {
  const tone = b.tone === "tip" ? TIP : INK[b.tone];
  const label = [{ text: `${tone.glyph} ${tone.label}` }, ...(b.title ? [{ text: " · " }, ...mdTitle(b.title)] : [])];
  return {
    table: { widths: ["*"], body: [[{ stack: [
      { text: label, bold: true, fontSize: 7.5, color: tone.ink, characterSpacing: 0.4, margin: [0, 0, 0, 2] },
      { text: inline(b.md, { siteUrl: c.o.siteUrl }), fontSize: 9.5 },
    ] }]] },
    layout: {
      hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 2.5 : 0), vLineColor: () => tone.ink,
      vLineStyle: () => (tone.dash ? { dash: { length: 4, space: 2 } } : null),
      fillColor: () => tone.wash, paddingLeft: () => 9, paddingRight: () => 8, paddingTop: () => 5, paddingBottom: () => 5,
    },
    margin: [0, 3, 0, 8], unbreakable: true,
  } as Content;
}

const GLYPH = { check: { g: "✓", color: INK.result.ink }, cross: { g: "✗", color: INK.warning.ink }, arrow: { g: "→", color: C.ink } } as const;

// DejaVu Sans Mono: advance 0.602 em; same metrics as lib/notes/layout.ts.
const CODE_SIZE = 8, CHAR_W = CODE_SIZE * 0.6021, LINE_H = CODE_SIZE * 1.164 * 1.25 + 1.2;
const CODE_LINES = Math.floor(((BODY_H.portrait - HEADING_ROOM - 40) / LINE_H) * 0.9);
const CODE_COLORS: Record<TokenKind, string> = { kw: INK.definition.ink, fn: INK.result.ink, str: INK.warning.ink, num: INK.advanced.ink, com: "#6b6b70", op: C.muted, plain: C.ink };
export const codeCols = (width: number) => Math.floor((width - 40) / CHAR_W);

/**
 * Wrap highlighted lines at `cols`; continuations keep the indentation and start with "↪ ".
 * Adapted from lib/notes/layout.ts `wrapCode` (adds plain-text code and hard-wraps any token).
 */
export function wrapCodeLines(src: string, lang: CodeBlock["lang"], cols: number): CodeLine[] {
  const text = src.replace(/\t/g, "    ").replace(/\s+$/, "");
  const lines = lang === "text" ? text.split("\n").map((l) => (l ? [{ text: l, kind: "plain" as TokenKind }] : [])) : highlight(text, lang);
  const out: CodeLine[] = [];
  lines.forEach((runs, i) => {
    const full = runs.map((r) => r.text).join("");
    const indent = Math.min(full.match(/^\s*/)?.[0].length ?? 0, Math.floor(cols / 3));
    let cur: CodeLine = { no: i + 1, runs: [], cont: false }, used = 0;
    const room = () => (cur.cont ? cols - indent - 4 : cols);
    for (const r of runs) {
      let t = r.text;
      while (t.length) {
        const free = room() - used;
        if (t.length <= free) { cur.runs.push({ text: t, kind: r.kind }); used += t.length; break; }
        let cut = free;
        const soft = Math.max(t.lastIndexOf(" ", free), t.lastIndexOf(",", free - 1) + 1);
        if (soft > free * 0.6) cut = soft;
        if (cut <= 0 && used > 0) cut = 0; else if (cut <= 0) cut = Math.max(1, free);
        if (cut > 0) cur.runs.push({ text: t.slice(0, cut), kind: r.kind });
        t = t.slice(cut).replace(/^ /, "");
        out.push(cur);
        cur = { no: null, runs: [{ text: " ".repeat(indent + 2) + "↪ ", kind: "com" }], cont: true };
        used = 0;
      }
    }
    out.push(cur);
  });
  return out;
}

function code(b: CodeBlock, c: Ctx, width: number): Content[] {
  if (b.spoiler && !c.o.includeSpoilers) return [hidden()];
  const lines = wrapCodeLines(b.code, b.lang, codeCols(width));
  const ann = new Map((b.annotations ?? []).map((a) => [a.line, a]));
  const chunks = chunkCode(lines, CODE_LINES);
  const notes: Content[] = (b.annotations ?? []).map((a) => ({
    text: [{ text: `↑ line ${a.line}: `, font: TEXT, fontSize: 8, bold: true }, ...inline(a.note, { hand: true })],
    font: HAND, fontSize: 10.5, color: toneInk(a.tone ?? "definition"), margin: [6, 1, 0, 1],
  } as Content));
  const mark = (s: string) => ({ text: s, fontSize: 7, italics: true, color: C.faint, margin: [0, 1, 0, 1] });
  // The caption and up to 6 notes ride in the last chunk's unbreakable stack. When that stack (plus the section heading
  // attach() may add) is taller than a page, pdfmake drops it without an error, so move them below the block instead.
  const perLine = Math.max(40, Math.floor(width / 5.2));
  const tailH = (b.caption ? 12 * Math.ceil(b.caption.length / perLine) + 3 : 0)
    + (notes.length <= 6 ? (b.annotations ?? []).reduce((h, a) => h + 13.5 * Math.ceil((a.note.length + 12) / perLine), 3) : 0);
  const [la, lz] = chunks[chunks.length - 1];
  const tailOut = tailH > 0 && (lz - la) * LINE_H + tailH + HEADING_ROOM > BODY_H.portrait * 0.8;
  const tail: Content[] = [
    ...(b.caption ? [{ text: inline(b.caption, { siteUrl: c.o.siteUrl }), fontSize: 8, italics: true, color: C.muted, margin: [0, 3, 0, 0] } as Content] : []),
    ...(notes.length <= 6 ? [{ stack: notes, margin: [0, 3, 0, 0] } as Content] : []),
  ];
  return chunks.map(([a, z], k) => {
    const rows = lines.slice(a, z).map((l) => {
      const runs = l.runs.length ? l.runs.map((r) => ({ text: r.text, color: CODE_COLORS[r.kind], bold: r.kind === "kw" })) : [{ text: " " }];
      const an = l.no ? ann.get(l.no) : undefined;
      return [
        { text: l.no ? String(l.no) : "", color: an ? toneInk(an.tone ?? "definition") : C.faint, bold: !!an, alignment: "right", fontSize: 7 },
        { text: runs, preserveLeadingSpaces: true, noWrap: true, fillColor: an ? INK[an.tone ?? "definition"].wash : undefined },
      ];
    });
    const last = k === chunks.length - 1;
    return {
      stack: [
        ...(k === 0 && b.spoiler ? [{ text: "REFERENCE SOLUTION", fontSize: 7, bold: true, characterSpacing: 0.5, color: C.muted, margin: [0, 0, 0, 2] }] : []),
        ...(k > 0 ? [mark(`continued from the previous page (from line ${lines[a].no ?? ""})`)] : []),
        {
          table: { widths: [18, "*"], body: rows },
          layout: {
            fillColor: () => C.codeBg, hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === node.table.body.length ? 0.6 : 0),
            vLineWidth: (i: number) => (i === 0 || i === 2 ? 0.6 : 0), hLineColor: () => C.codeBorder, vLineColor: () => C.codeBorder,
            paddingTop: () => 0.6, paddingBottom: () => 0.6, paddingLeft: (i: number) => (i === 0 ? 3 : 6), paddingRight: (i: number) => (i === 0 ? 3 : 4),
          },
          font: MONO, fontSize: CODE_SIZE,
        },
        ...(!last ? [mark("continues on the next page")] : []),
        ...(last && !tailOut ? tail : []),
      ],
      unbreakable: true, margin: [0, 2, 0, tailOut && last ? 0 : 9],
    } as Content;
  }).concat(tailOut ? [{ stack: tail, margin: [0, 0, 0, 9] } as Content] : [])
    .concat(notes.length > 6 ? [{ stack: notes, margin: [0, 0, 0, 8] } as Content] : []);
}

function nativeTable(b: TableBlock, c: Ctx): Content[] {
  c.report.nativeTables++;
  const hl = new Set(b.highlightRows ?? []), hc = new Set(b.highlightCols ?? []);
  const cell = (v: unknown) => (v === null || v === undefined ? { text: "NULL", italics: true, color: C.faint } : { text: String(v) });
  return [{
    table: {
      headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: b.columns.map(() => "*"),
      body: [
        b.columns.map((h, i) => ({ text: h, bold: true, fillColor: hc.has(i) ? INK.highlight.wash : INK.graphite.wash })),
        ...b.rows.map((r, ri) => b.columns.map((_, i) => ({ ...cell(r[i]), bold: hl.has(ri) || undefined, fillColor: hl.has(ri) || hc.has(i) ? INK.highlight.wash : undefined }))),
      ],
    },
    layout: { hLineColor: () => C.rule, vLineColor: () => C.rule, hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingTop: () => 2.5, paddingBottom: () => 2.5 },
    font: MONO, fontSize: 7.5, margin: [0, 2, 0, 3],
  } as Content, ...captionLines(b.caption, b.totalRows && b.totalRows > b.rows.length ? `showing ${b.rows.length} of ${b.totalRows} rows` : undefined, c)];
}
function captionLines(caption: string | undefined, extra: string | undefined, c: Ctx): Content[] {
  const parts = [extra, caption].filter(Boolean) as string[];
  return parts.length ? [{ text: inline(parts.join(" · "), { siteUrl: c.o.siteUrl }), fontSize: 8, italics: true, color: C.muted, margin: [0, 2, 0, 8] } as Content] : [];
}

/** A diagram as vector SVG, placed by the rules in the file header. */
function diagram(b: DiagramBlock, c: Ctx, width: number, seed: string, nested: boolean): Content[] {
  if (b.type === "trace" && b.spoiler && !c.o.includeSpoilers) return [hidden()];
  if (b.type === "table" && (b.rows.length > 14 || b.columns.length > 7)) return nativeTable(b, c);
  // The renderer draws "showing n of m rows" itself; only the caption is added here (as text below).
  return placeFigure(c, width, seed, nested, (w) => c.render(b, { width: w, seed, target: "pdf", roughness: c.rough }), captionLines(b.caption, undefined, c), b.caption);
}

function placeFigure(c: Ctx, width: number, seed: string, nested: boolean, renderAt: (w: number) => DiagramResult, cap: Content[], caption?: string, capExtraH = 0): Content[] {
  c.report.diagrams++;
  let r = renderAt(width);
  // Caption: 8 pt italic, ~0.5 em per character, line height 1.3, plus its margins.
  const capH = (caption ? Math.ceil((caption.length * 4.2) / width) * 10.4 + 12 : 0) + capExtraH;
  let scale = Math.min(1, width / r.width);
  if (!nested && scale < MIN_DIAGRAM_SCALE) {
    // Much wider than a portrait page: a landscape page if that gives a larger drawing.
    const rl = renderAt(LANDSCAPE_W);
    const sl = Math.min(1, LANDSCAPE_W / rl.width, (BODY_H.landscape - HEADING_ROOM - capH) / rl.height);
    if (sl > scale) {
      c.report.landscape.push(seed);
      return [{ stack: [{ svg: rl.svg, width: rl.width * sl, height: rl.height * sl }, ...cap], unbreakable: true, pageBreak: "before", pageOrientation: "landscape", vnPortraitAfter: true, margin: [0, 2, 0, 6] } as unknown as Content];
    }
  }
  const room = BODY_H.portrait - HEADING_ROOM - capH - 8;
  if (r.height * scale <= room) return [{ stack: [{ svg: r.svg, width: r.width * scale, height: r.height * scale }, ...cap], unbreakable: true, margin: [0, 2, 0, 6] } as Content];
  const fit = Math.min(scale, room / r.height);
  if (fit >= MIN_DIAGRAM_SCALE || nested) {
    c.report.scaled.push(seed);
    return [{ stack: [{ svg: r.svg, width: r.width * fit, height: r.height * fit }, ...cap], unbreakable: true, pageBreak: "before", margin: [0, 2, 0, 6] } as Content];
  }
  // Split into bands that each fill a page at a readable scale.
  if (scale < MIN_DIAGRAM_SCALE) { scale = MIN_DIAGRAM_SCALE; r = renderAt(width / MIN_DIAGRAM_SCALE); scale = Math.min(MIN_DIAGRAM_SCALE, width / r.width); }
  const vb = svgViewBox(r.svg) ?? { x: 0, y: 0, w: r.width, h: r.height };
  const k = vb.h / r.height; // viewBox units per natural unit
  const overlap = 24; // > one line of diagram text, see svgBand
  const bandH = (room - 16) / scale;
  const parts = Math.ceil((r.height - overlap) / (bandH - overlap));
  c.report.split.push(`${seed} (${parts} parts)`);
  const out: Content[] = [];
  for (let i = 0; i < parts; i++) {
    const y0 = i * (bandH - overlap), h = Math.min(bandH, r.height - y0);
    const svg = svgBand(r.svg, y0 * k, h * k, r.width * scale, h * scale);
    out.push({
      stack: [
        { text: `Diagram, part ${i + 1} of ${parts}${i < parts - 1 ? " (continues on the next page)" : ""}`, fontSize: 7, italics: true, color: C.faint, margin: [0, 0, 0, 2] },
        { svg, width: r.width * scale, height: h * scale },
        ...(i === parts - 1 ? cap : []),
      ],
      unbreakable: true, margin: [0, 2, 0, 6], ...(i > 0 ? { pageBreak: "before" } : {}),
    } as Content);
  }
  return out;
}

const PROVENANCE: Record<NonNullable<DiagramSpec["provenance"]>, string> = { conceptual: "Conceptual diagram", simulated: "Simulated", real: "From a real run" };
/** Knowledge Library DiagramSpec: vector SVG (diagrams/spec.ts) + caption + the teaching steps as a numbered legend. */
function specFigure(b: DiagramSpecBlock, c: Ctx, width: number, seed: string, nested: boolean): Content[] {
  const spec = b.spec;
  const head = [spec.provenance ? PROVENANCE[spec.provenance] : "", spec.caption ?? ""].filter(Boolean).join(" · ");
  const legend: Content[] = (spec.steps ?? []).map((st, i) => ({
    text: [{ text: `${i + 1}. `, bold: true }, ...inline(st.label, { siteUrl: c.o.siteUrl }), ...(st.md ? [{ text: " — " }, ...inline(st.md, { siteUrl: c.o.siteUrl })] : [])],
    fontSize: 8.5, margin: [0, 0, 0, 1.5],
  } as Content));
  const cap: Content[] = [
    ...(head ? [{ text: inline(head, { siteUrl: c.o.siteUrl }), fontSize: 8, italics: true, color: C.muted, margin: [0, 2, 0, legend.length ? 3 : 8] } as Content] : []),
    ...(legend.length ? [{ stack: [{ text: "Steps", bold: true, fontSize: 8, color: C.muted, margin: [0, 0, 0, 1.5] }, ...legend], margin: [0, 0, 0, 8] } as Content] : []),
  ];
  const legendH = legend.length ? 14 + legend.reduce<number>((a, _, i) => a + 12 * Math.ceil(((spec.steps![i].label.length + (spec.steps![i].md?.length ?? 0)) * 4.4) / width), 0) : 0;
  return placeFigure(c, width, seed, nested, (w) => c.renderSpec(spec, { width: w, seed, target: "pdf", roughness: c.rough }), cap, head || undefined, legendH);
}

/**
 * Same rule as normalizeComparison in components/klib/sheet/parts.tsx (R1, PARKED B2s item 5), copied because the
 * worker must not import a React component module: no rowHeader and every row exactly one cell short means the first
 * column title is the row-label header. Any other mismatch is left alone. Keep the two in step.
 */
export function normalizeComparison(b: ComparisonBlock): ComparisonBlock {
  const n = b.columns.length;
  if (b.rowHeader || n < 2 || !b.rows.length || !b.rows.every((r) => r.cells.length === n - 1)) return b;
  return { ...b, rowHeader: b.columns[0].title, columns: b.columns.slice(1) };
}

/** ComparisonBlock as a native table: one column per approach, verdict glyph per row (✓ good, ✗ bad, ○ neutral). */
function comparison(raw: ComparisonBlock, c: Ctx): Content[] {
  const b = normalizeComparison(raw);
  const site = c.o.siteUrl;
  const V = { good: { g: "✓ ", color: INK.result.ink }, bad: { g: "✗ ", color: INK.warning.ink }, neutral: { g: "○ ", color: C.muted } } as const;
  return [
    ...(b.title ? [{ text: mdTitle(b.title, true), font: HAND, bold: true, fontSize: 12, margin: [0, 2, 0, 3] } as Content] : []),
    {
      table: {
        headerRows: 1, dontBreakRows: true, widths: [Math.round(CONTENT_W * 0.22), ...b.columns.map(() => "*")],
        body: [
          [{ text: mdTitle(b.rowHeader ?? ""), bold: true, fillColor: INK.graphite.wash }, ...b.columns.map((col) => ({ text: mdTitle(col.title), bold: true, color: toneInk(col.tone), fillColor: INK.graphite.wash }))],
          ...b.rows.map((r) => [
            { text: [...(r.verdict ? [{ text: V[r.verdict].g, color: V[r.verdict].color, bold: true }] : []), ...mdTitle(r.label)], bold: true },
            ...b.columns.map((_, i) => ({ text: inline(r.cells[i] ?? "", { siteUrl: site }) })),
          ]),
        ],
      },
      layout: { hLineColor: () => C.rule, vLineColor: () => C.rule, hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingTop: () => 3, paddingBottom: () => 3, paddingLeft: () => 5, paddingRight: () => 5 },
      fontSize: 8.6, margin: [0, 2, 0, b.note ? 3 : 8],
    } as Content,
    ...(b.note ? [{ text: inline(b.note, { siteUrl: site }), fontSize: 8, italics: true, color: C.muted, margin: [0, 0, 0, 8] } as Content] : []),
  ];
}

function compare(b: CompareBlock, c: Ctx, width: number, seed: string): Content[] {
  const small = [b.left, b.right].every((s) => s.blocks.every((x) => !isDiagram(x) || x.type === "doodle")
    && s.blocks.every((x) => x.type !== "code" || x.code.split("\n").length <= 30) && JSON.stringify(s.blocks).length < 3000);
  const side = (s: CompareBlock["left"], key: string, w: number): Content[] => {
    const tone = s.tone ?? "graphite";
    const glyph = INK[tone].glyph;
    return [
      { text: [...(glyph ? [{ text: `${glyph} `, font: TEXT, fontSize: 10 }] : []), ...mdTitle(s.title, true)], font: HAND, bold: true, fontSize: 12.5, color: toneInk(tone), margin: [0, 0, 0, 3] } as Content,
      ...s.blocks.flatMap((x, i) => block(x, c, w, `${seed}-${key}${i}`, true)),
    ];
  };
  const verdict: Content[] = b.verdict ? [{ text: [{ text: "⇒ Verdict: ", bold: true }, ...inline(b.verdict, { siteUrl: c.o.siteUrl })], margin: [0, 2, 0, 8] } as Content] : [];
  if (small) {
    const half = (width - 12) / 2, inner = half - 14;
    const box = (s: CompareBlock["left"], key: string) => {
      const t = s.tone ?? "graphite";
      return {
        width: half,
        table: { widths: ["*"], dontBreakRows: true, body: [[{ stack: side(s, key, inner) }]] },
        layout: { ...dashedBox(toneInk(t)), ...(INK[t].dash ? {} : { hLineStyle: () => null, vLineStyle: () => null }), paddingLeft: () => 6, paddingRight: () => 6 },
      };
    };
    return [{ columns: [box(b.left, "l"), box(b.right, "r")], columnGap: 12, margin: [0, 2, 0, 6] } as Content, ...verdict];
  }
  return [...side(b.left, "l", width), ...side(b.right, "r", width), ...verdict];
}

export function block(b: NoteBlock, c: Ctx, width: number, seed: string, nested = false): Content[] {
  const site = c.o.siteUrl;
  switch (b.type) {
    case "prose": return [{ text: inline(b.md, { siteUrl: site }), color: toneInk(b.tone), margin: [0, 0, 0, 7] } as Content];
    case "bullets": {
      if (b.style === "check" || b.style === "cross" || b.style === "arrow") {
        const g = GLYPH[b.style];
        return [{ stack: b.items.map((it) => ({ columns: [{ text: g.g, width: 12, bold: true, color: g.color }, { text: inline(it, { siteUrl: site }), width: "*" }], columnGap: 3, margin: [4, 0, 0, 2.5] })), color: toneInk(b.tone), margin: [0, 0, 0, 6] } as Content];
      }
      const items = b.items.map((it) => ({ text: inline(it, { siteUrl: site }), margin: [0, 0, 0, 2] }));
      return [{ ...(b.style === "number" ? { ol: items } : { ul: items }), color: toneInk(b.tone), margin: [4, 0, 0, 6] } as unknown as Content];
    }
    case "callout": return [callout(b, c)];
    case "margin": return [{
      table: { widths: ["*"], body: [[{ text: inline(b.md, { hand: true, siteUrl: site }), font: HAND, fontSize: 11, color: toneInk(b.tone) }]] },
      layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 1.2 : 0), vLineColor: () => toneInk(b.tone), vLineStyle: () => dash, paddingLeft: () => 8, paddingTop: () => 1, paddingBottom: () => 1 },
      margin: [22, 0, 0, 8], unbreakable: true,
    } as Content];
    case "code": return code(b, c, width);
    case "steps": return [{
      table: { widths: [20, "*"], dontBreakRows: true, body: b.items.map((s, i) => [
        { svg: badgeSvg(String(i + 1), toneInk(s.tone), `${seed}-s${i}`, 17, c.rough), width: 17, height: 17 },
        { stack: [{ text: mdTitle(s.title), bold: true, color: toneInk(s.tone) }, ...(s.md ? [{ text: inline(s.md, { siteUrl: site }), color: C.muted }] : [])] },
      ]) },
      layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 4, paddingTop: () => 2, paddingBottom: () => 3 },
      margin: [0, 0, 0, 7],
    } as Content];
    case "glossary": return [{
      table: { widths: [Math.round(width * 0.3), "*"], dontBreakRows: true, body: b.items.map((g) => [
        { text: [{ text: g.term, font: MONO, bold: true, fontSize: 8.6 }, ...(g.tag && g.tag.toLowerCase() !== g.term.toLowerCase() ? [{ text: `  ${g.tag}`, fontSize: 7, bold: true }] : [])], color: toneInk(g.tone) },
        { text: inline(g.md, { siteUrl: site }) },
      ]) },
      layout: { hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === node.table.body.length ? 0 : 0.5), vLineWidth: () => 0, hLineColor: () => C.rule, paddingLeft: () => 2, paddingTop: () => 3, paddingBottom: () => 3 },
      margin: [0, 0, 0, 8],
    } as Content];
    case "compare": return compare(b, c, width, seed);
    case "diagram": return specFigure(b, c, width, seed, nested);
    case "comparison": return comparison(b, c);
    default:
      if (isDiagram(b)) return diagram(b, c, width, seed, nested);
      return [];
  }
}

// ── Headings, sections, title blocks ─────────────────────────────────────
function heading(sec: NoteSection, i: number, c: Ctx): { node: Content; height: number } {
  const color = toneInk(sec.tone);
  const textW = CONTENT_W - 30;
  // An id makes pdfmake fix the node's page number when it sits in an unbreakable block (running header).
  const plainHeading = inlinePlain(sec.heading);
  const textNode = { text: mdTitle(sec.heading, true), font: HAND, bold: true, fontSize: 16, lineHeight: 1.1, color, width: "*", id: `vns-${++c.uid.n}` };
  c.marks.push({ node: textNode, note: c.noteTitle, section: `${sec.kicker ?? i + 1}. ${plainHeading}` });
  const lines = Math.max(1, Math.ceil(handWidth(plainHeading, 16) / textW));
  const w = Math.min(textW, Math.max(60, handWidth(plainHeading, 16) / lines));
  return {
    node: { stack: [
      { columns: [{ svg: badgeSvg(sec.kicker ?? String(i + 1), color, `${c.noteId}#${sec.id}#k`, 22, c.rough), width: 22, height: 22 }, textNode], columnGap: 8 },
      { svg: underlineSvg(w, color, `${c.noteId}#${sec.id}#u`, c.rough), width: w, height: 7, margin: [30, 0, 0, 0] },
    ], margin: [0, 12, 0, 6] } as Content,
    height: 12 + lines * 20 + 13,
  };
}

/** Group a heading with its first block so a heading never ends a page. */
function attach(head: { node: Content; height: number }, blocks: Content[], c: Ctx): Content[] {
  if (!blocks.length) return [head.node];
  const [first, ...rest] = blocks;
  const f = first as { unbreakable?: boolean; stack?: Content[]; table?: unknown; ul?: unknown; ol?: unknown; columns?: unknown };
  if (f.unbreakable && f.stack) return [{ ...(first as object), stack: [head.node, ...f.stack] } as Content, ...rest];
  const size = JSON.stringify(first).length;
  if ((f.unbreakable && size < 4000) || (!f.table && !f.ul && !f.ol && !f.columns && size < 1500)) return [{ stack: [head.node, first], unbreakable: true } as Content, ...rest];
  // Tables, lists and long text may run across pages; keepRules moves a stranded heading instead. pdfmake only
  // evaluates pageBreakBefore on leaves, so a 1 pt spacer leaf at the top of the heading carries the rule.
  const spacer = { text: " ", fontSize: 1, lineHeight: 1, headlineLevel: 1, id: `vnh:${++c.uid.n}:${head.height}` };
  const h = head.node as { stack: Content[] };
  return [{ ...(head.node as object), stack: [spacer, ...h.stack] } as Content, ...blocks];
}

const KIND_LABEL: Record<VisualNote["kind"], string> = { dataset: "DATASET NOTE", sql: "SQL PROBLEM NOTE", python: "PROBLEM NOTE", subject: "SUBJECT NOTE", concept: "CONCEPT NOTE · KNOWLEDGE LIBRARY", handwritten: "HANDWRITTEN NOTES · KNOWLEDGE LIBRARY" };
const SUBJECT: Record<VisualNote["subject"], string> = { sql: "SQL", python: "Python", pandas: "Pandas", numpy: "NumPy", "data-engineering": "Data engineering" };

function titleBlock(n: VisualNote, idx: number, collection: boolean, c: Ctx, generated: string): Content {
  const titleNode = {
    text: handRuns(n.title), font: HAND, bold: true, fontSize: 24, lineHeight: 1.05, color: C.ink, margin: [0, 2, 0, 0],
    id: c.o.uid ? `vn-note-u${++c.uid.n}` : `vn-note-${idx}`,
    ...(collection ? { tocItem: true, tocStyle: { font: TEXT, bold: false, fontSize: 10 }, tocMargin: [0, 3, 0, 0], tocNumberStyle: { fontSize: 9, color: C.muted } } : {}),
  };
  c.marks.push({ node: titleNode, note: n.title });
  const kind = n.kind === "python" ? `${SUBJECT[n.subject].toUpperCase()} ${KIND_LABEL.python}` : KIND_LABEL[n.kind];
  const meta: [string, string | undefined][] = [["Subject", n.subjectLabel ?? SUBJECT[n.subject]], ["Difficulty", n.difficulty], ["Topic", n.topic], ["Dataset", n.source.datasetId], ["Generated", generated]];
  const metaRuns = meta.filter(([, v]) => v).flatMap(([k, v], i) => [...(i ? [{ text: "   ·   ", color: C.faint }] : []), { text: `${k}: `, bold: true }, { text: v! }]);
  const tw = Math.min(CONTENT_W, Math.max(80, Math.min(handWidth(n.title, 24), CONTENT_W)));
  const status = n.validation.status !== "complete"
    ? [{ text: `Status: ${n.validation.status === "partial" ? "partial" : "needs review"}${n.validation.missing.length ? ` — missing: ${n.validation.missing.join("; ")}` : ""}`, fontSize: 8, color: INK.warning.ink, margin: [0, 4, 0, 0] }]
    : [];
  const redacted = c.o.redacted?.includes(n.id) ? [{ text: PY_REDACTED, fontSize: 8.5, italics: true, color: C.muted, margin: [0, 4, 0, 0] }] : [];
  return {
    stack: [
      { text: kind, fontSize: 7.5, bold: true, characterSpacing: 1.2, color: C.muted },
      titleNode,
      { svg: underlineSvg(tw, INK.definition.ink, `${n.id}#title`, c.rough), width: tw, height: 7, margin: [0, 1, 0, 6] },
      { text: metaRuns, fontSize: 8, color: C.muted, margin: [0, 0, 0, 6] },
      ...(n.summary ? [{ text: n.summary, fontSize: 10.5, color: C.ink, margin: [0, 0, 0, 0] }] : []),
      ...status, ...redacted,
    ],
    unbreakable: true, margin: [0, 0, 0, 8],
    ...(idx > 0 || collection ? { pageBreak: "before" } : {}),
  } as Content;
}

function related(n: VisualNote, c: Ctx): Content[] {
  // Concept notes carry their related / deeper reading / practice links as sections already (toVisualNote).
  if (!n.related.length || n.kind === "concept") return [];
  return [{
    stack: [
      { text: "See also", font: HAND, bold: true, fontSize: 13, color: C.ink, margin: [0, 10, 0, 3] },
      { ul: n.related.slice(0, 24).map((r) => ({ text: inline(r.href.startsWith("/") || /^https?:/.test(r.href) ? `[${r.label.replace(/[[\]]/g, "")}](${r.href})` : r.label, { siteUrl: c.o.siteUrl }), margin: [0, 0, 0, 1.5] })), fontSize: 9 },
    ],
    unbreakable: n.related.length <= 12,
  } as Content];
}

function noteContent(n: VisualNote, idx: number, collection: boolean, c: Ctx, generated: string): Content[] {
  c.noteId = n.id; c.noteTitle = n.title;
  const out: Content[] = [titleBlock(n, idx, collection, c, generated)];
  n.sections.forEach((sec, i) => {
    const head = heading(sec, i, c);
    const blocks = sec.spoiler && !c.o.includeSpoilers
      ? [hidden()]
      : sec.blocks.flatMap((b, bi) => block(b, c, CONTENT_W, `${n.id}#${sec.id}#${bi}`));
    out.push(...attach(head, blocks, c));
  });
  out.push(...related(n, c));
  return out;
}

/** After a landscape figure, the next block returns to portrait on a new page. */
function fixOrientation(nodes: Content[]): Content[] {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as unknown as Record<string, unknown>;
    if (!n.vnPortraitAfter) continue;
    delete n.vnPortraitAfter;
    const next = nodes[i + 1] as unknown as Record<string, unknown> | undefined;
    if (next) { next.pageBreak = "before"; next.pageOrientation = "portrait"; }
  }
  return nodes;
}
/** A heading absorbed into a figure stack carries the figure's page break / orientation on the outer stack. */
function hoist(nodes: Content[]): Content[] {
  return nodes.map((node) => {
    const s = (node as { stack?: Content[] }).stack;
    if (!s) return node;
    const R = (x: unknown) => x as Record<string, unknown>;
    const inner = s.find((x) => x && typeof x === "object" && (R(x).pageBreak || R(x).vnPortraitAfter)) as unknown as Record<string, unknown> | undefined;
    if (!inner || s.indexOf(inner as unknown as Content) === 0) return node;
    const o = R(node);
    for (const k of ["pageBreak", "pageOrientation", "vnPortraitAfter"]) if (inner[k]) { o[k] = inner[k]; delete inner[k]; }
    return node;
  });
}

/**
 * pdfmake opens a new page for a bottom margin that no longer fits. A node whose last line landed at the foot of a page
 * therefore left a blank page when nothing followed it (QA H1: python-file-handling p10, the last bullet list's 6 pt margin)
 * or when the next node starts with a page break anyway (day d021 p3, e105 p5: a full-page figure or a section moved to a
 * new page). Those nodes, and the last node of each stack they end with, keep no bottom margin: the margin only spaces
 * content on the same page. Copies, so shared nodes are never changed. Runs after hoist() and fixOrientation().
 */
function trimBeforeBreaks(nodes: Content[]): Content[] {
  const R = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : undefined);
  /** True when the node's first leaf (or the node itself) breaks to a new page before it. */
  const breaksBefore = (node: unknown, depth = 0): boolean => {
    const o = R(node);
    if (!o || depth > 8) return false;
    if (o.pageBreak === "before") return true;
    const s = o.stack;
    return Array.isArray(s) && s.length > 0 && breaksBefore(s[0], depth + 1);
  };
  const trim = (node: unknown, depth: number): unknown => {
    if (!node || typeof node !== "object" || Array.isArray(node) || depth > 8) return node;
    const o = { ...(node as Record<string, unknown>) };
    const m = o.margin;
    if (Array.isArray(m) && m.length === 4) o.margin = [m[0], m[1], m[2], 0];
    else if (Array.isArray(m) && m.length === 2) o.margin = [m[0], m[1], m[0], 0];
    else if (typeof m === "number") o.margin = [m, m, m, 0];
    const s = o.stack;
    if (Array.isArray(s) && s.length) o.stack = [...s.slice(0, -1), trim(s[s.length - 1], depth + 1)];
    return o;
  };
  return nodes.map((n, i) => (i === nodes.length - 1 || breaksBefore(nodes[i + 1]) ? (trim(n, 0) as Content) : n));
}

/**
 * Pagination rule: a heading (headlineLevel 1, id "vnh:<n>:<height>") with nothing below it on its page moves
 * to the next page.
 */
export function keepRules(node: Node & { headlineLevel?: number; id?: string }, following: Node[]): boolean {
  if (node.headlineLevel !== 1 || typeof node.id !== "string" || !node.id.startsWith("vnh:")) return false;
  const h = Number(node.id.split(":")[2]) || 40;
  const top = node.startPosition?.top ?? 0;
  const page = node.startPosition?.pageNumber;
  const below = following.filter((f) => f.startPosition && f.startPosition.pageNumber === page && f.startPosition.top > top + h - 4);
  // Positions of a table header row moved by keepWithHeaderRows are stale, so also require real room below:
  // a heading needs ~48 pt under it (table header + one row, or two list lines).
  const inner = (node.startPosition as { pageInnerHeight?: number } | undefined)?.pageInnerHeight ?? BODY_H.portrait;
  return below.length < 2 || top + h + 48 > PAGE.TOP + inner;
}

// ── Document ─────────────────────────────────────────────────────────────
export function buildDocDefinition(notes: VisualNote[], o: PdfOptions, deps: { renderDiagram?: DiagramRenderer; renderSpec?: SpecRenderer } = {}): { def: TDocumentDefinitions; report: BuildReport } {
  if (!notes.length) throw new Error("No notes to export.");
  const collection = notes.length > 1;
  const title = o.title ?? (collection ? "Visual Notes collection" : notes[0].title);
  const generated = o.generatedAt ?? new Date().toISOString().slice(0, 10);
  // Knowledge Library concept notes only: brand the running header / footer as the library.
  const brand = notes.every((n) => n.kind === "concept") ? "Knowledge Library" : "Visual Notes";
  const report: BuildReport = { diagrams: 0, scaled: [], split: [], landscape: [], nativeTables: 0 };
  const c: Ctx = { o, render: deps.renderDiagram ?? defaultRenderDiagram, renderSpec: deps.renderSpec ?? renderDiagramSpec, rough: o.roughness ?? 1, report, marks: [], noteId: "", noteTitle: "", uid: o.uid ?? { n: 0 } };
  const content: Content[] = [];
  if (collection) {
    const tw = Math.min(CONTENT_W, Math.max(120, handWidth(title, 30)));
    content.push(
      // F guest edit (klib): the cover kicker follows the brand (concept-only books are Knowledge Library packs).
      { text: `DATAFORGE · ${brand.toUpperCase()}`, fontSize: 8.5, bold: true, characterSpacing: 1.5, color: C.muted, margin: [0, 40, 0, 10] },
      { text: handRuns(title), font: HAND, bold: true, fontSize: 30, lineHeight: 1.05, color: C.ink },
      { svg: underlineSvg(tw, INK.definition.ink, `cover#${title}`, c.rough), width: tw, height: 7, margin: [0, 2, 0, 8] },
      { text: `${o.subtitle ? `${o.subtitle} · ` : ""}${notes.length} notes · generated ${generated}`, fontSize: 11, color: C.muted },
      ...(o.notice ? [{ text: o.notice, fontSize: 9, color: INK.warning.ink, margin: [0, 8, 0, 0] } as Content] : []),
      ...(o.includeSpoilers ? [] : [{ text: "Reference solutions are not included in this PDF.", fontSize: 8.5, italics: true, color: C.muted, margin: [0, 6, 0, 0] } as Content]),
      { toc: { title: { text: "Contents", font: HAND, bold: true, fontSize: 18, color: C.ink, margin: [0, 26, 0, 8] }, numberStyle: { color: C.muted } } } as Content,
    );
  }
  notes.forEach((n, i) => content.push(...noteContent(n, i, collection, c, generated)));

  const marks = c.marks;
  /** Running header: the note in effect on this page, and the first section starting on it (else the one continuing). */
  const current = (page: number): { note?: string; section?: string } => {
    let note: string | undefined, before: string | undefined, first: string | undefined;
    for (const m of marks) {
      const p = (m.node as { positions?: { pageNumber: number }[] }).positions?.[0]?.pageNumber;
      if (p === undefined || p > page) continue;
      if (!m.section) { note = m.note; before = undefined; continue; }
      if (p < page) before = m.section;
      else first ??= m.section;
    }
    return { note, section: first ?? before };
  };
  const def: TDocumentDefinitions = {
    pageSize: "A4", pageOrientation: "portrait", pageMargins: [PAGE.MX, PAGE.TOP, PAGE.MX, PAGE.BOTTOM],
    defaultStyle: { font: TEXT, fontSize: 9.5, lineHeight: 1.3, color: C.ink },
    info: { title, author: "DataForge", subject: "DataForge Visual Notes", creator: "DataForge Visual Notes", producer: "DataForge Visual Notes (pdfmake)", keywords: [...new Set(notes.flatMap((n) => n.tags))].slice(0, 20).join(", ") },
    background: o.paper === "ruled" ? (_p: number, size: ContextPageSize) => {
      const lines: Record<string, unknown>[] = [];
      for (let y = PAGE.TOP + 18; y < size.height - PAGE.BOTTOM; y += 18) lines.push({ type: "line", x1: PAGE.MX - 6, y1: y, x2: size.width - PAGE.MX + 6, y2: y, lineWidth: 0.35, lineColor: PAPER.rule });
      lines.push({ type: "line", x1: PAGE.MX - 14, y1: 0, x2: PAGE.MX - 14, y2: size.height, lineWidth: 0.5, lineColor: PAPER.margin });
      return { canvas: lines } as unknown as Content;
    } : undefined,
    header: (page: number) => {
      if (collection && page === 1) return null;
      const m = current(page);
      const right = collection ? [m.note && truncate(m.note, 34), m.section && truncate(m.section, 30)].filter(Boolean).join(" — ") : truncate(m.section ?? "", 60);
      return {
        columns: [{ text: `DataForge ${brand} · ${truncate(title, 46)}`, width: "*" }, { text: right, alignment: "right", width: "*" }],
        columnGap: 12, fontSize: 7.5, color: C.faint, margin: [PAGE.MX, 30, PAGE.MX, 0],
      } as Content;
    },
    footer: (page: number, pages: number) => ({
      columns: [{ text: `dataforge · ${brand.toLowerCase()}`, width: "*" }, { text: `Page ${page} of ${pages}`, alignment: "right", width: "auto" }],
      fontSize: 7.5, color: C.faint, margin: [PAGE.MX, 22, PAGE.MX, 0],
    } as Content),
    pageBreakBefore: keepRules as TDocumentDefinitions["pageBreakBefore"],
    content: trimBeforeBreaks(fixOrientation(hoist(content))),
  };
  return { def, report };
}
