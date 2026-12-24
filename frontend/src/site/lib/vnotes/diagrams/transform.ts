/**
 * Before → operation → after. Inputs on the left, the operation as code in a hand-drawn box, the output on the right, joined
 * by hand arrows; on narrow sheets the same story runs top to bottom. Operands reuse the table / DataFrame / array drawings.
 */
import type { ArrayBlock, DataFrameBlock, Operand, TableBlock, TransformBlock } from "../types";
import { Ctx, CODE_BG, GRAPHITE, MUTED, lineHeight } from "./core";
import { drawGrid, type Drawn } from "./grid";
import { drawArray } from "./array";

export function tableSpec(b: TableBlock) {
  const shown = b.rows.length;
  return {
    columns: b.columns, rows: b.rows, hlRows: b.highlightRows, hlCols: b.highlightCols, tone: b.tone, md: true,
    footer: b.totalRows !== undefined && b.totalRows > shown ? `showing ${shown} of ${b.totalRows} rows` : undefined,
  };
}
export function dataframeSpec(b: DataFrameBlock) {
  const index = b.index ?? b.rows.map((_, i) => i);
  return {
    columns: b.columns, rows: b.rows, index, dtypes: b.dtypes,
    hlRows: b.highlight?.rows, hlCols: b.highlight?.cols, hlCells: b.highlight?.cells, tone: b.highlight?.tone,
    title: { name: b.name ?? "DataFrame", note: `${b.rows.length} row${b.rows.length === 1 ? "" : "s"} × ${b.columns.length} column${b.columns.length === 1 ? "" : "s"}` },
  };
}

export function drawOperand(ctx: Ctx, o: Operand, maxW: number): Drawn {
  if (o.type === "table") return drawGrid(ctx, tableSpec(o), maxW);
  if (o.type === "dataframe") return drawGrid(ctx, dataframeSpec(o), maxW);
  return drawArray(ctx, o as ArrayBlock, maxW);
}
const operandName = (o: Operand) => (o.type === "table" ? "table" : o.type === "dataframe" ? (o.name ?? "DataFrame") : (o.name ?? "array"));
export function transformTitle(b: TransformBlock): string {
  return `Transformation: ${b.inputs.map(operandName).join(" and ")} through ${b.op} gives ${operandName(b.output)}.`;
}

const OPF = 12.5;

/**
 * The operation's lines. Code keeps its line breaks and leading indentation (a Python `for` body stays indented, QA H5r
 * day:d011); each source line wraps on its own and its continuation lines sit two characters further in. Prose ops wrap
 * as one paragraph per line, as before.
 */
function opLayout(ctx: Ctx, op: string, max: number, size: number, kind: "hand" | "mono"): { x: number; s: string }[] {
  if (kind === "hand") return ctx.wrap(op, max, size, kind).map((s) => ({ x: 0, s }));
  const cw = ctx.measure(" ", size, kind);
  const out: { x: number; s: string }[] = [];
  for (const raw of op.replace(/\t/g, "    ").split("\n")) {
    const body = raw.trimStart();
    const x = Math.min((raw.length - body.length) * cw, max * 0.5);
    let ls = ctx.wrap(body, max - x, size, kind);
    if (ls.length > 1) ls = ctx.wrap(body, max - x - 2 * cw, size, kind);
    ls.forEach((s, i) => out.push({ x: i ? x + 2 * cw : x, s }));
  }
  return out;
}

export function drawTransform(ctx: Ctx, b: TransformBlock, maxW: number): Drawn {
  // Measure with a throwaway context (same target) so the real one numbers its steps in drawing order.
  const probe = new Ctx("probe", ctx.target, 0);
  const ins = b.inputs.map((o) => drawOperand(probe, o, maxW));
  const out = drawOperand(probe, b.output, maxW);
  const kind = b.opLang === "text" ? "hand" : "mono";
  const opSize = kind === "hand" ? 14 : OPF;
  const opNatural = Math.max(...b.op.split("\n").map((l) => probe.measure(l, opSize, kind)));
  const opMaxH = Math.min(300, Math.max(160, maxW * 0.34));
  const ARW = 40;
  const inW = Math.max(0, ...ins.map((d) => d.w));
  const horizontal = inW + ARW + Math.min(opNatural, opMaxH) + 24 + ARW + out.w <= maxW;

  const opInner = horizontal ? Math.min(opNatural, opMaxH) : Math.min(opNatural, maxW - 40);
  const opLines = opLayout(ctx, b.op, opInner + 0.5, opSize, kind);
  const opW = Math.ceil(Math.max(...opLines.map((l) => l.x + ctx.measure(l.s, opSize, kind))) + 24);
  const opText = (x: number, top: number) => {
    const st = ctx.step(), lh = lineHeight(opSize, kind);
    return opLines.map((l, i) => ctx.lines(x + l.x, top + i * lh, [l.s], { font: kind, size: opSize, step: st }).svg).join("");
  };
  const opH = Math.ceil(opLines.length * lineHeight(opSize, kind) + 18);
  const LBL = 20;
  const p = ctx.pen;
  let svg = "";

  if (horizontal) {
    const inH = ins.reduce((a, d) => a + d.h, 0) + Math.max(0, ins.length - 1) * 16;
    const H = Math.max(inH, out.h, opH) + LBL + 8;
    const opX = inW + ARW, outX = opX + opW + ARW;
    const midY = LBL + (H - LBL) / 2;
    svg += ctx.text(0, 14, "before", { font: "hand", size: 13, fill: MUTED, step: ctx.step() });
    let y = LBL + (H - LBL - inH) / 2;
    const inMids: number[] = [];
    b.inputs.forEach((o, i) => {
      const d = drawOperand(ctx, o, maxW);
      svg += ctx.group(0, y, d.svg);
      inMids.push(y + d.h / 2);
      y += ins[i].h + 16;
    });
    const sa = ctx.step();
    inMids.forEach((my, i) => {
      svg += ctx.path(p.arrowBezier([ins[i].w + 6, my], [opX - 20, my], [opX - 26, midY], [opX - 4, midY], { head: 8, key: `ai${i}` }), { stroke: GRAPHITE, width: 1.8, step: sa });
    });
    const so = ctx.step();
    svg += ctx.path(p.roundedFill(opX, midY - opH / 2, opW, opH, 10), { fill: CODE_BG, anim: "pop", step: so });
    svg += ctx.path(p.roundedBox(opX, midY - opH / 2, opW, opH, 10, "op"), { stroke: GRAPHITE, width: 1.8, step: so });
    svg += opText(opX + 12, midY - opH / 2 + 9);
    const sb = ctx.step();
    svg += ctx.path(p.arrow(opX + opW + 4, midY, outX - 6, midY, { head: 8, key: "ao" }), { stroke: GRAPHITE, width: 1.8, step: sb });
    svg += ctx.text(outX, 14, "after", { font: "hand", size: 13, fill: MUTED, step: sb });
    const d = drawOperand(ctx, b.output, maxW);
    svg += ctx.group(outX, LBL + (H - LBL - out.h) / 2, d.svg);
    return { svg, w: Math.ceil(outX + out.w + 2), h: Math.ceil(H) };
  }

  // Vertical: inputs (side by side when they fit), arrow, op, arrow, output.
  const sideBySide = ins.reduce((a, d) => a + d.w, 0) + (ins.length - 1) * 24 <= maxW;
  let y = 0;
  svg += ctx.text(0, 14, "before", { font: "hand", size: 13, fill: MUTED, step: ctx.step() });
  y = LBL;
  let x = 0, rowH = 0, contentW = 0;
  b.inputs.forEach((o, i) => {
    const d = drawOperand(ctx, o, maxW);
    if (!sideBySide && i > 0) { y += rowH + 16; x = 0; rowH = 0; }
    svg += ctx.group(x, y, d.svg);
    contentW = Math.max(contentW, x + d.w);
    rowH = Math.max(rowH, ins[i].h);
    if (sideBySide) x += ins[i].w + 24;
  });
  y += rowH + 6;
  const W = Math.max(contentW, out.w, opW);
  const cx = Math.min(W, maxW) / 2;
  const sa = ctx.step();
  svg += ctx.path(p.arrow(cx, y, cx, y + 30, { head: 8, key: "av1" }), { stroke: GRAPHITE, width: 1.8, step: sa });
  y += 34;
  const so = ctx.step();
  const ox = Math.max(0, cx - opW / 2);
  svg += ctx.path(p.roundedFill(ox, y, opW, opH, 10), { fill: CODE_BG, anim: "pop", step: so });
  svg += ctx.path(p.roundedBox(ox, y, opW, opH, 10, "op"), { stroke: GRAPHITE, width: 1.8, step: so });
  svg += opText(ox + 12, y + 9);
  y += opH + 4;
  const sb = ctx.step();
  svg += ctx.path(p.arrow(cx, y, cx, y + 30, { head: 8, key: "av2" }), { stroke: GRAPHITE, width: 1.8, step: sb });
  y += 34;
  svg += ctx.text(0, y + 12, "after", { font: "hand", size: 13, fill: MUTED, step: sb });
  y += LBL;
  const d = drawOperand(ctx, b.output, maxW);
  svg += ctx.group(0, y, d.svg);
  y += d.h;
  return { svg, w: Math.ceil(Math.max(W, d.w)), h: Math.ceil(y + 4) };
}
