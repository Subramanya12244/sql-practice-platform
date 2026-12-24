/**
 * Table-like drawings: plain result tables and pandas DataFrames (index column, dtypes row). Hand-drawn frame, light rules,
 * monospaced data, highlighter marks for highlighted rows / columns / cells (plus an arrow or wavy underline as the non-colour cue).
 * Cells wrap inside their column; nothing is clipped. Returns markup at the origin plus its size.
 */
import type { Cell, Tone } from "../types";
import { INK } from "../ink";
import { Ctx, FAINT, GRAPHITE, MUTED, cellText, isNumeric, lineHeight, baseline, md, visibleText } from "./core";

export interface GridSpec {
  columns: string[];
  rows: Cell[][];
  index?: Cell[];
  dtypes?: string[];
  hlRows?: number[];
  hlCols?: number[];
  hlCells?: [number, number][];
  tone?: Tone;
  title?: { name: string; note?: string };
  footer?: string;
  /** Header and string cells are Md (authored tables): marks draw as styled runs. DataFrames (data) stay literal. */
  md?: boolean;
}
export interface Drawn { svg: string; w: number; h: number }

const PADX = 8, PADY = 5;

export function markColor(tone?: Tone): string {
  return !tone || tone === "graphite" || tone === "highlight" ? INK.highlight.wash : INK[tone].wash;
}

export function drawGrid(ctx: Ctx, spec: GridSpec, maxW: number): Drawn {
  const hasIndex = !!spec.index && spec.index.length > 0;
  const hlRows = new Set(spec.hlRows ?? []), hlCols = new Set(spec.hlCols ?? []);
  const leftM = hlRows.size ? 22 : 0;
  const nCols = Math.max(spec.columns.length, ...spec.rows.map((r) => r.length), 0);
  const M = spec.md ? md : (s: string) => s;
  const cols = Array.from({ length: nCols }, (_, i) => M(spec.columns[i] ?? ""));
  const cell = (r: number, c: number) => { const v = spec.rows[r]?.[c] ?? null; return typeof v === "string" ? M(v) : cellText(v); };
  const chars0 = (s: string) => [...visibleText(s)].length;
  const idx = (r: number) => (hasIndex ? cellText(spec.index![r] ?? "") : "");

  // Natural widths in characters, then shrink the widest until the table fits (font down to 10 px as a last resort).
  const natural = (c: number) => Math.min(32, Math.max(3, chars0(cols[c]), ...spec.rows.map((_, r) => chars0(cell(r, c))), [...(spec.dtypes?.[c] ?? "")].length * 0.85));
  const idxNat = hasIndex ? Math.min(16, Math.max(2, ...spec.rows.map((_, r) => [...idx(r)].length))) : 0;
  let size = 12;
  let chars: number[] = cols.map((_, c) => natural(c));
  let idxChars = idxNat;
  const colWidth = (n: number, sz: number) => Math.ceil(n * sz * 0.602 + 2 * PADX);
  const total = (sz: number) => leftM + 2 + (hasIndex ? colWidth(idxChars, sz) : 0) + chars.reduce((a, n) => a + colWidth(n, sz), 0) + 4;
  for (;;) {
    while (total(size) > maxW) {
      let wi = -1;
      chars.forEach((n, i) => { if (n > 4 && (wi < 0 || n > chars[wi])) wi = i; });
      if (wi < 0) break;
      chars[wi] = Math.max(4, Math.floor(chars[wi] - 1));
    }
    if (total(size) <= maxW || size <= 10) break;
    size -= 1;
    chars = cols.map((_, c) => natural(c));
    idxChars = idxNat;
  }
  const colW = chars.map((n) => colWidth(n, size));
  const idxW = hasIndex ? colWidth(idxChars, size) : 0;
  const wrapC = (s: string, w: number, bold = false) => ctx.wrap(s, w - 2 * PADX, size, "mono", bold);
  const lh = lineHeight(size, "mono");

  const headLines = cols.map((c, i) => wrapC(c, colW[i], true));
  const headH = Math.max(1, ...headLines.map((l) => l.length)) * lh + 2 * PADY;
  const dtSize = Math.max(9, size - 2);
  const dtH = spec.dtypes?.length ? lineHeight(dtSize, "mono") + 4 : 0;
  const cellLines = spec.rows.map((_, r) => cols.map((_, c) => wrapC(cell(r, c), colW[c])));
  const idxLines = spec.rows.map((_, r) => (hasIndex ? wrapC(idx(r), idxW, true) : []));
  const rowH = spec.rows.map((_, r) => Math.max(1, ...cellLines[r].map((l) => l.length), idxLines[r].length) * lh + 2 * PADY);

  const titleH = spec.title ? 26 : 0;
  const tableW = idxW + colW.reduce((a, b) => a + b, 0);
  const x0 = leftM + 2;
  const y0 = titleH + 2;
  const bodyTop = y0 + headH + dtH;
  const tableH = headH + dtH + rowH.reduce((a, b) => a + b, 0) + (spec.rows.length ? 0 : lh + 2 * PADY);
  const footH = spec.footer ? 22 : 0;
  const W = Math.ceil(x0 + tableW + 4);
  const H = Math.ceil(y0 + tableH + footH + 4);

  let under = "", rules = "", texts = "";
  const p = ctx.pen;
  const colX: number[] = [];
  { let x = x0 + idxW; for (const w of colW) { colX.push(x); x += w; } }
  const rowY: number[] = [];
  { let y = bodyTop; for (const h of rowH) { rowY.push(y); y += h; } }
  const mark = markColor(spec.tone);

  // Title.
  if (spec.title) {
    const s = ctx.step();
    texts += ctx.text(x0, 18, spec.title.name, { font: "hand", size: 16, bold: true, step: s });
    if (spec.title.note) {
      const nx = x0 + ctx.measure(spec.title.name, 16, "hand", true) + 10;
      texts += ctx.text(nx, 18, spec.title.note, { font: "hand", size: 12.5, fill: MUTED, step: s });
    }
  }

  // Frame, header wash, rules.
  const sFrame = ctx.step();
  under += ctx.path(p.boxFill(x0, y0, tableW, headH + dtH), { fill: INK.graphite.wash, step: sFrame });
  rules += ctx.path(p.box(x0, y0, tableW, tableH, "frame"), { stroke: GRAPHITE, width: 1.6, step: sFrame });
  rules += ctx.path(p.line(x0, y0 + headH + dtH, x0 + tableW, y0 + headH + dtH, { key: "hd1" }), { stroke: GRAPHITE, width: 1.3, step: sFrame });
  rules += ctx.path(p.line(x0, y0 + headH + dtH + 3, x0 + tableW, y0 + headH + dtH + 3, { key: "hd2" }), { stroke: GRAPHITE, width: 0.9, step: sFrame });
  if (hasIndex) {
    rules += ctx.path(p.line(x0 + idxW, y0, x0 + idxW, y0 + tableH, { key: "ix1" }), { stroke: GRAPHITE, width: 1.1, step: sFrame });
    rules += ctx.path(p.line(x0 + idxW - 3, y0, x0 + idxW - 3, y0 + tableH, { key: "ix2" }), { stroke: GRAPHITE, width: 0.8, step: sFrame });
  }
  colX.slice(1).forEach((x, i) => { rules += ctx.path(p.line(x, y0, x, y0 + tableH, { key: `c${i}` }), { stroke: FAINT, width: 1, step: sFrame }); });
  rowY.slice(1).forEach((y, i) => { rules += ctx.path(p.line(x0, y, x0 + tableW, y, { key: `r${i}` }), { stroke: FAINT, width: 0.9, step: sFrame }); });

  // Header.
  const sHead = ctx.step();
  cols.forEach((_, c) => {
    texts += ctx.lines(colX[c] + PADX, y0 + PADY, headLines[c], { font: "mono", size, bold: true, step: sHead }).svg;
  });
  if (spec.dtypes?.length) {
    const yb = y0 + headH + baseline(dtSize, "mono") - 1;
    rules += ctx.path(p.line(x0 + idxW, y0 + headH, x0 + tableW, y0 + headH, { key: "dt" }), { stroke: FAINT, width: 0.9, dash: "3 3", step: sHead });
    cols.forEach((_, c) => {
      const dt = spec.dtypes![c];
      if (dt) texts += ctx.text(colX[c] + PADX, yb, ctx.wrap(dt, colW[c] - 2 * PADX, dtSize, "mono")[0], { font: "mono", size: dtSize, italic: true, fill: MUTED, step: sHead });
    });
  }

  // Numbers align right per column: a column is numeric when every non-empty cell is (so a "NaN" or NULL does not flip one cell).
  const numCol = cols.map((_, c) => {
    const vals = spec.rows.map((row) => row?.[c]).filter((v) => v !== null && v !== undefined);
    return vals.length > 0 && vals.every(isNumeric);
  });

  // Rows (one step each), then highlighter sweeps.
  spec.rows.forEach((_, r) => {
    const s = ctx.step();
    if (hasIndex) texts += ctx.lines(x0 + PADX, rowY[r] + PADY, idxLines[r], { font: "mono", size, bold: true, fill: MUTED, step: s }).svg;
    cols.forEach((_, c) => {
      const num = numCol[c];
      const nul = spec.rows[r]?.[c] === null || spec.rows[r]?.[c] === undefined;
      const lines = cellLines[r][c];
      const x = num ? colX[c] + colW[c] - PADX : colX[c] + PADX;
      texts += ctx.lines(x, rowY[r] + PADY, lines, { font: "mono", size, fill: nul ? MUTED : GRAPHITE, italic: nul, anchor: num ? "end" : "start", step: s }).svg;
    });
  });
  if (!spec.rows.length) {
    texts += ctx.text(x0 + tableW / 2, bodyTop + PADY + baseline(12.5, "hand"), "(no rows)", { font: "hand", size: 12.5, fill: MUTED, anchor: "middle" });
  }
  for (const c of [...hlCols].filter((c) => c >= 0 && c < nCols)) {
    const s = ctx.step();
    under += ctx.path(p.highlight(colX[c] + 2, y0 + 2, colW[c] - 4, tableH - 4, `hc${c}`), { fill: mark, anim: "mark", step: s });
    const hw = Math.min(colW[c] - 2 * PADX, ctx.measure(headLines[c][0], size, "mono", true));
    rules += ctx.path(p.wavy(colX[c] + PADX, colX[c] + PADX + hw, y0 + headH - 3, 1.4, 7, `wc${c}`), { stroke: GRAPHITE, width: 1.1, step: s });
  }
  for (const r of [...hlRows].filter((r) => r >= 0 && r < spec.rows.length)) {
    const s = ctx.step();
    under += ctx.path(p.highlight(x0 + 2, rowY[r] + 2, tableW - 4, rowH[r] - 4, `hr${r}`), { fill: mark, anim: "mark", step: s });
    const cy = rowY[r] + rowH[r] / 2;
    rules += ctx.path(p.arrow(2, cy - 3, x0 - 3, cy, { head: 6, key: `ar${r}` }), { stroke: GRAPHITE, width: 1.5, step: s });
  }
  for (const [r, c] of spec.hlCells ?? []) {
    if (r < 0 || c < 0 || r >= spec.rows.length || c >= nCols) continue;
    const s = ctx.step();
    under += ctx.path(p.highlight(colX[c] + 2, rowY[r] + 2, colW[c] - 4, rowH[r] - 4, `hx${r}-${c}`), { fill: mark, anim: "mark", step: s });
    rules += ctx.path(p.roundedBox(colX[c] + 1, rowY[r] + 1, colW[c] - 2, rowH[r] - 2, 5, `bx${r}-${c}`), { stroke: GRAPHITE, width: 1.2, step: s });
  }

  if (spec.footer) {
    texts += ctx.text(x0 + 2, y0 + tableH + 17, spec.footer, { font: "hand", size: 12.5, fill: MUTED, step: ctx.step() });
  }
  const titleW = spec.title ? x0 + ctx.measure(spec.title.name, 16, "hand", true) + 10 + (spec.title.note ? ctx.measure(spec.title.note, 12.5, "hand") : 0) + 4 : 0;
  const footW = spec.footer ? x0 + 2 + ctx.measure(spec.footer, 12.5, "hand") + 4 : 0;
  return { svg: under + rules + texts, w: Math.ceil(Math.max(W, titleW, footW)), h: H };
}

/** Header "x · y" helper for captions in SVG (keeps the same separator everywhere). */
export const dot = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join("  ·  ");
