/**
 * Diagram renderer API (stage 0 contract; Agent A owns the implementation behind it).
 * Pure: returns an SVG string, no DOM. Used by the web viewer (inline SVG), the PDF (pdfmake `svg` node) and SVG/PNG export.
 *
 * Animation hooks in the returned SVG (Agent D's Player reads these, see the contract):
 *   every drawable element carries data-vn-anim="stroke|text|fade|pop|mark" and data-vn-step="<0-based order within this diagram>";
 *   strokes are <path> (or line/polyline) with pathLength="1".
 * The SVG never depends on the attributes: without the Player everything is fully visible.
 *
 * Captions (`caption` Md on the block) are NOT drawn inside the SVG: the web viewer and the PDF render them as text below.
 */
import type { DiagramBlock, NoteBlock } from "../types";
import { DIAGRAM_TYPES } from "../types";
import { Ctx, plain, svgRoot } from "./core";
import type { PaletteMode } from "./palette";
import { drawFlow, flowTitle } from "./flow";
import { drawMindmap, mindmapTitle } from "./mindmap";
import { drawEr, erTitle } from "./er";
import { drawGrid } from "./grid";
import { drawArray, arrayShape, shapeLabel } from "./array";
import { dataframeSpec, drawTransform, tableSpec, transformTitle } from "./transform";
import { drawTrace, traceTitle } from "./trace";
import { DOODLE_H, DOODLE_W, doodleTitle, drawDoodle } from "./doodle";

export interface DiagramOptions {
  /** Available width in px (web) or pt (pdf). Height follows the content. */
  width: number;
  /** Deterministic jitter seed (use `${noteId}#${sectionId}#${blockIndex}`), so the same note always looks the same. */
  seed: string;
  /** "web": CSS font families from ink.ts VN_FONTS; "pdf": the names registered in the PDF worker. */
  target: "web" | "pdf";
  /** 0 = perfectly straight lines (PDF option "clean"), 1 = default hand-drawn wobble. */
  roughness?: number;
  /** Optional solid background (e.g. PAPER.sheet for a standalone SVG/PNG download). Default: transparent, the paper shows. */
  background?: string;
  /**
   * Colour output (palette.ts). Default: "fixed" for target "pdf", "css" for target "web" (var(--vn-<role>, hex) in style
   * attributes, identical on the light sheet). Pass "fixed" for web-target SVG that leaves the page (resvg, downloads).
   */
  palette?: PaletteMode;
}
export interface DiagramResult { svg: string; width: number; height: number; steps: number }

export const isDiagram = (b: NoteBlock): b is DiagramBlock => (DIAGRAM_TYPES as readonly string[]).includes(b.type);

/** Outer margin so wobbly strokes never touch the viewport edge. */
const M = 6;
/** Narrowest width the layouts are designed for (a 390 px phone minus paper padding). */
export const MIN_DIAGRAM_WIDTH = 280;

/** Accessible one-paragraph summary of a diagram (used for <title> and aria-label). */
export function diagramTitle(block: DiagramBlock): string {
  switch (block.type) {
    case "flow": return flowTitle(block);
    case "mindmap": return mindmapTitle(block);
    case "er": return erTitle(block);
    case "table": return `Table with columns ${block.columns.map(plain).join(", ")}; ${block.rows.length} row${block.rows.length === 1 ? "" : "s"} shown${block.totalRows !== undefined ? ` of ${block.totalRows}` : ""}.`;
    case "dataframe": return `DataFrame ${block.name ?? ""} with columns ${block.columns.join(", ")} and ${block.rows.length} rows.`.replace("  ", " ");
    case "array": return `Array ${block.name ?? ""} ${shapeLabel(arrayShape(block.values))}${block.dtype ? `, dtype ${block.dtype}` : ""}${block.highlight?.axis !== undefined ? `, axis ${block.highlight.axis} marked` : ""}.`.replace("  ", " ");
    case "transform": return transformTitle(block);
    case "trace": return traceTitle(block);
    case "doodle": return doodleTitle(block.name);
  }
}

export function renderDiagram(block: DiagramBlock, opts: DiagramOptions): DiagramResult {
  const width = Math.max(MIN_DIAGRAM_WIDTH, Math.floor(opts.width || 0));
  const ctx = new Ctx(`${opts.seed}|${block.type}`, opts.target, opts.roughness ?? 1, opts.palette);
  const title = diagramTitle(block);
  if (block.type === "doodle") {
    const d = drawDoodle(ctx, block.name, block.tone);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${DOODLE_W}" height="${DOODLE_H}" viewBox="0 0 ${DOODLE_W} ${DOODLE_H}" role="img" aria-label="${escAttr(title)}"><title>${escAttr(title)}</title>${opts.background ? `<rect x="0" y="0" width="${DOODLE_W}" height="${DOODLE_H}" fill="${opts.background}"/>` : ""}${d.svg}</svg>`;
    return { svg, width: DOODLE_W, height: DOODLE_H, steps: ctx.steps };
  }
  const inner = width - 2 * M;
  const d = (() => {
    switch (block.type) {
      case "flow": return drawFlow(ctx, block, inner);
      case "mindmap": return drawMindmap(ctx, block, inner);
      case "er": return drawEr(ctx, block, inner);
      case "table": return drawGrid(ctx, tableSpec(block), inner);
      case "dataframe": return drawGrid(ctx, dataframeSpec(block), inner);
      case "array": return drawArray(ctx, block, inner);
      case "transform": return drawTransform(ctx, block, inner);
      case "trace": return drawTrace(ctx, block, inner);
    }
  })();
  const w = Math.ceil(d.w + 2 * M), h = Math.ceil(d.h + 2 * M);
  return { svg: svgRoot(w, h, title, ctx.group(M, M, d.svg), opts.background), width: w, height: h, steps: ctx.steps };
}

const escAttr = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
