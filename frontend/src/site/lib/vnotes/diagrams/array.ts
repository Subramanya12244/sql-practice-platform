/**
 * NumPy array drawing: 1-D strip, 2-D grid, 3-D as labelled 2-D slices. Shape label (`shape (2, 3)`), dtype, row/column
 * indices, axis arrows ("axis 0" down the rows, "axis 1" across the columns) and highlighted cells. Large arrays are elided
 * with "..." rows/columns (labelled), never clipped.
 */
import type { ArrayBlock, Tone } from "../types";
import { INK } from "../ink";
import { Ctx, GRAPHITE, MUTED, baseline, fmtNum } from "./core";
import { markColor, type Drawn } from "./grid";

export function arrayShape(values: ArrayBlock["values"]): number[] {
  if (!Array.isArray(values) || values.length === 0) return [0];
  if (!Array.isArray(values[0])) return [values.length];
  const v2 = values as number[][] | number[][][];
  if (!Array.isArray(v2[0][0])) return [v2.length, (v2[0] as number[]).length];
  const v3 = values as number[][][];
  return [v3.length, v3[0].length, v3[0][0]?.length ?? 0];
}
export const shapeLabel = (shape: number[]) => `shape (${shape.join(", ")}${shape.length === 1 ? "," : ""})`;

const MAX_ROWS = 8;

/** Keep the first and last items when there are too many (null marks the gap). */
function elide<T>(xs: T[], max: number): (T | null)[] {
  if (xs.length <= max) return xs;
  const head = Math.max(1, max - 2);
  return [...xs.slice(0, head), null, xs[xs.length - 1]];
}

export function drawArray(ctx: Ctx, b: Pick<ArrayBlock, "values" | "name" | "dtype" | "highlight">, maxW: number): Drawn {
  const shape = arrayShape(b.values);
  const dims = shape.length;
  const slices: number[][][] = dims === 3 ? (b.values as number[][][]) : dims === 2 ? [b.values as number[][]] : [[(b.values as number[]) ?? []]];
  const tone: Tone | undefined = b.highlight?.tone;
  const hlInk = tone && tone !== "highlight" ? INK[tone].ink : GRAPHITE;
  const axis = b.highlight?.axis;
  const hl = new Set((b.highlight?.cells ?? []).map((c) => c.join(",")));

  // Cell size from the widest value.
  const all = slices.flat(2);
  const fs = 13;
  const maxTxt = Math.max(1, ...all.map((v) => ctx.measure(fmtNum(v), fs, "mono")));
  const cs = Math.max(34, Math.ceil(maxTxt + 14));
  const idxGut = dims >= 2 ? 22 : 0;
  const axisRoom = axis === 0 && dims >= 2 ? 74 : 0;
  // How many columns fit (with index gutter and axis arrow room); elide the rest.
  const nCols = shape[dims - 1] ?? 0;
  const fitCols = Math.max(3, Math.floor((maxW - idxGut - axisRoom - 8) / cs));
  const colIdx = elide(Array.from({ length: nCols }, (_, i) => i), fitCols);
  const nRows = dims === 1 ? 1 : shape[dims - 2];
  const rowIdx: (number | null)[] = dims === 1 ? [0] : elide(Array.from({ length: nRows }, (_, i) => i), MAX_ROWS);
  const sliceIdx: (number | null)[] = dims === 3 ? elide(Array.from({ length: shape[0] }, (_, i) => i), 4) : [0];

  const gridW = colIdx.length * cs;
  const gridH = rowIdx.length * cs;
  const name = b.name ? `${b.name}` : "array";
  const meta = [shapeLabel(shape), b.dtype ? `dtype ${b.dtype}` : ""].filter(Boolean).join("  ·  ");
  const nameW = ctx.measure(name, 16, "hand", true) + 10;
  const metaW = ctx.measure(meta, 13, "hand");
  const metaBelow = 2 + nameW + metaW > maxW;
  const labelH = metaBelow ? 44 : 26;
  const sliceLabelH = dims === 3 ? 20 : 0;
  const colIdxH = 16;
  const axis1H = axis === 1 || (axis === 0 && dims === 1) ? 36 : 0;
  const blockW = idxGut + gridW + axisRoom;
  const blockH = sliceLabelH + colIdxH + gridH + axis1H;
  // 3-D slices flow left→right and wrap.
  const gap = 22;
  const perRow = Math.max(1, Math.floor((maxW + gap) / (blockW + gap)));
  const sliceRows = Math.ceil(sliceIdx.length / perRow);
  const W = Math.max(blockW, Math.min(perRow, sliceIdx.length) * (blockW + gap) - gap) + 6;
  const H = labelH + sliceRows * (blockH + 14) + 4;

  let under = "", lines = "", texts = "";
  const p = ctx.pen;
  const s0 = ctx.step();
  texts += ctx.text(2, 18, name, { font: "hand", size: 16, bold: true, step: s0 });
  texts += ctx.text(metaBelow ? 2 : 2 + nameW, metaBelow ? 36 : 18, meta, { font: "hand", size: 13, fill: MUTED, step: s0 });

  sliceIdx.forEach((k, si) => {
    const bx = (si % perRow) * (blockW + gap) + 2;
    const by = labelH + Math.floor(si / perRow) * (blockH + 14);
    const s = ctx.step();
    if (dims === 3) {
      texts += ctx.text(bx + idxGut, by + 14, k === null ? "..." : `${name}[${k}]`, { font: "hand", size: 13, fill: MUTED, step: s });
    }
    if (k === null) {
      texts += ctx.text(bx + idxGut + gridW / 2, by + sliceLabelH + colIdxH + gridH / 2, "...", { font: "mono", size: 16, fill: MUTED, anchor: "middle", step: s });
      return;
    }
    const slice = slices[k];
    const gx = bx + idxGut, gy = by + sliceLabelH + colIdxH;
    // Column indices.
    colIdx.forEach((c, ci) => {
      texts += ctx.text(gx + ci * cs + cs / 2, gy - 4, c === null ? "..." : String(c), { font: "mono", size: 10, fill: MUTED, anchor: "middle", step: s });
    });
    if (dims >= 2) rowIdx.forEach((r, ri) => {
      texts += ctx.text(bx + idxGut - 6, gy + ri * cs + cs / 2 + 3.5, r === null ? ":" : String(r), { font: "mono", size: 10, fill: MUTED, anchor: "end", step: s });
    });
    // Highlights under the grid.
    rowIdx.forEach((r, ri) => colIdx.forEach((c, ci) => {
      if (r === null || c === null) return;
      const key = dims === 1 ? `${c}` : dims === 2 ? `${r},${c}` : `${k},${r},${c}`;
      if (hl.has(key)) under += ctx.path(p.highlight(gx + ci * cs + 2, gy + ri * cs + 2, cs - 4, cs - 4, `h${key}`), { fill: markColor(tone), anim: "mark", step: s });
    }));
    // Frame and inner rules.
    lines += ctx.path(p.box(gx, gy, gridW, gridH, `f${k}`), { stroke: GRAPHITE, width: 1.6, step: s });
    for (let ci = 1; ci < colIdx.length; ci++) lines += ctx.path(p.line(gx + ci * cs, gy, gx + ci * cs, gy + gridH, { key: `v${k}-${ci}` }), { stroke: GRAPHITE, width: 1, step: s });
    for (let ri = 1; ri < rowIdx.length; ri++) lines += ctx.path(p.line(gx, gy + ri * cs, gx + gridW, gy + ri * cs, { key: `h${k}-${ri}` }), { stroke: GRAPHITE, width: 1, step: s });
    // Values.
    const sv = ctx.step();
    rowIdx.forEach((r, ri) => colIdx.forEach((c, ci) => {
      const v = r === null || c === null ? null : dims === 1 ? (slice[0] as number[])[c] : slice[r][c];
      const t = v === null ? "..." : fmtNum(v);
      texts += ctx.text(gx + ci * cs + cs / 2, gy + ri * cs + cs / 2 - fs / 2 + baseline(fs, "mono") - 1, t, { font: "mono", size: fs, fill: v === null ? MUTED : GRAPHITE, anchor: "middle", step: sv });
    }));
    // Axis arrows.
    if (axis === 0 && dims >= 2) {
      const sa = ctx.step();
      const ax = gx + gridW + 14;
      lines += ctx.path(p.arrow(ax, gy + 4, ax, gy + gridH - 2, { key: `a0${k}`, head: 8 }), { stroke: hlInk, width: 2, step: sa });
      texts += ctx.text(ax + 8, gy + gridH / 2 + 4, "axis 0", { font: "hand", size: 13, bold: true, fill: hlInk, step: sa });
    }
    if (axis === 1 || (axis === 0 && dims === 1)) {
      const sa = ctx.step();
      const ay = gy + gridH + 14;
      lines += ctx.path(p.arrow(gx + 4, ay, gx + gridW - 2, ay, { key: `a1${k}`, head: 8 }), { stroke: hlInk, width: 2, step: sa });
      texts += ctx.text(gx + gridW / 2, ay + 17, axis === 1 ? "axis 1" : "axis 0", { font: "hand", size: 13, bold: true, fill: hlInk, anchor: "middle", step: sa });
    }
  });
  // The name line sets the width too: with the meta below it, a long name over a short array was clipped by the viewBox.
  return { svg: under + lines + texts, w: Math.ceil(Math.max(W, metaBelow ? Math.max(2 + nameW, metaW + 4) : 4 + nameW + metaW)), h: Math.ceil(H) };
}
