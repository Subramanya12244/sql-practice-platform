/**
 * Layouts for the Knowledge Library DiagramSpec kinds that the Visual Notes flowchart cannot draw (Agent D, stage 2):
 *   sequence     actors (lanes, or the nodes when there are no lanes) with lifelines; edges are messages in time order
 *                (message: solid + filled head, async: solid + open head, return: dashed + open head, self-messages loop);
 *                nodes placed in a lane are activity boxes on that lifeline; notes are sticky notes beside their row.
 *   lanes        swimlanes: one band per lane, nodes in columns by dependency rank; turns into vertical lanes on narrow sheets.
 *   architecture zones (groups) as dashed or solid frames, nodes with real shapes (db, queue, service, doc, actor...).
 *   timeline     events in order on an axis (horizontal when it fits, else vertical).
 * Pure and deterministic like every renderer: the same Pen/Ctx, colour roles (ctx.color / ctx.ink / ctx.wash), no DOM.
 * `tag(id, svg)` (from spec.ts) wraps the markup of one node / edge / lane / group so teaching steps can reveal it.
 */
import type { DiagramSpec } from "../../klib/types";
import type { Tone } from "../types";
import { f1, type Pt } from "../sketch";
import { Ctx, lineHeight } from "./core";
import type { Drawn } from "./grid";

type SNode = DiagramSpec["nodes"][number];
type SEdge = DiagramSpec["edges"][number];
export type Tag = (id: string, svg: string) => string;
export const edgeKey = (e: SEdge) => e.id ?? `${e.from}->${e.to}`;

const LABEL = 15, SUB = 11.5, ELABEL = 12.5, PAD = 8;
const isInk = (t?: Tone) => !!t && t !== "graphite" && t !== "highlight";

// ── Shared drawing helpers ──────────────────────────────────────────────
interface Box { x: number; y: number; w: number; h: number; lines: string[]; sub: string[]; textH: number }

/** Measure a node label (hand) + sub (text) wrapped at `cap`. */
export function measureNode(ctx: Ctx, n: SNode, cap: number, minW = 84): Box {
  const lines = ctx.wrap(n.label, Math.max(50, cap), LABEL, "hand");
  const sub = n.sub ? ctx.wrap(n.sub, Math.max(50, cap), SUB, "text") : [];
  const innerW = Math.max(...lines.map((l) => ctx.measure(l, LABEL, "hand")), ...sub.map((l) => ctx.measure(l, SUB, "text")), 0);
  const textH = lines.length * lineHeight(LABEL, "hand") + (sub.length ? 2 + sub.length * lineHeight(SUB, "text") : 0);
  const extraW = isInk(n.tone) ? 14 : 0;
  const shape = n.shape ?? "box";
  const w = Math.ceil(Math.max(minW, innerW + 26 + extraW + (shape === "queue" ? 16 : 0)));
  const extraH = shape === "db" ? 16 : shape === "actor" ? 30 : shape === "service" ? 6 : shape === "doc" ? 6 : 0;
  return { x: 0, y: 0, w, h: Math.ceil(textH + 18 + extraH), lines, sub, textH };
}

/** Node shape + label at b (x, y = top-left). */
export function drawNode(ctx: Ctx, n: SNode, b: Box, key: string): string {
  const p = ctx.pen, shape = n.shape ?? "box", tone = n.tone ?? "graphite";
  const ink = ctx.ink(tone);
  const fill = shape === "note" ? ctx.color("sticky") : ctx.wash(tone === "graphite" ? undefined : tone);
  const s = ctx.step();
  const { x, y, w, h } = b;
  let out = "", top = y + (h - b.textH) / 2;
  if (shape === "diamond") {
    out += ctx.path(p.diamondFill(x + w / 2, y + h / 2, w, h), { fill, anim: "pop", step: s }) + ctx.path(p.diamond(x + w / 2, y + h / 2, w, h, key), { stroke: ink, width: 1.8, step: s });
  } else if (shape === "pill") {
    out += ctx.path(p.roundedFill(x, y, w, h, h / 2), { fill, anim: "pop", step: s }) + ctx.path(p.roundedBox(x, y, w, h, h / 2, key), { stroke: ink, width: 1.8, step: s });
  } else if (shape === "db") {
    out += ctx.path(p.cylinderFill(x, y, w, h), { fill, anim: "pop", step: s }) + ctx.path(p.cylinder(x, y, w, h, key), { stroke: ink, width: 1.8, step: s });
    top += 5;
  } else if (shape === "note" || shape === "doc") {
    const f = 11;
    out += ctx.path(`M${f1(x)} ${f1(y)} L${f1(x + w - f)} ${f1(y)} L${f1(x + w)} ${f1(y + f)} L${f1(x + w)} ${f1(y + h)} L${f1(x)} ${f1(y + h)} Z`, { fill, anim: "pop", step: s });
    out += ctx.path(p.polyline([[x, y], [x + w - f, y], [x + w, y + f], [x + w, y + h], [x, y + h], [x, y]], key), { stroke: ink, width: 1.5, step: s });
    out += ctx.path(p.polyline([[x + w - f, y], [x + w - f, y + f], [x + w, y + f]], `${key}f`), { stroke: ink, width: 1.2, step: s });
    if (shape === "doc") out += ctx.path(`M${f1(x + 8)} ${f1(y + h - 6)} L${f1(x + w - 8)} ${f1(y + h - 6)}`, { stroke: ctx.color("faint"), width: 1, step: s });
  } else if (shape === "queue") {
    out += ctx.path(p.roundedFill(x, y, w, h, 6), { fill, anim: "pop", step: s }) + ctx.path(p.roundedBox(x, y, w, h, 6, key), { stroke: ink, width: 1.8, step: s });
    for (let i = 0; i < 3; i++) out += ctx.path(p.line(x + w - 8 - i * 6, y + 7, x + w - 8 - i * 6, y + h - 7, { key: `${key}q${i}` }), { stroke: ink, width: 1.2, step: s });
  } else if (shape === "service") {
    out += ctx.path(p.roundedFill(x, y, w, h, 10), { fill, anim: "pop", step: s }) + ctx.path(p.roundedBox(x, y, w, h, 10, key), { stroke: ink, width: 1.8, step: s });
    out += ctx.path(p.line(x + 6, y + 9, x + w - 6, y + 9, { key: `${key}s` }), { stroke: ink, width: 1.1, step: s });
    top += 3;
  } else if (shape === "actor") {
    const cx = x + w / 2;
    out += ctx.path(p.ellipse(cx, y + 7, 6, 6, `${key}h`), { stroke: ink, width: 1.6, step: s });
    out += ctx.path(`M${f1(cx)} ${f1(y + 13)} L${f1(cx)} ${f1(y + 24)} M${f1(cx - 8)} ${f1(y + 17)} L${f1(cx + 8)} ${f1(y + 17)} M${f1(cx)} ${f1(y + 24)} L${f1(cx - 6)} ${f1(y + 31)} M${f1(cx)} ${f1(y + 24)} L${f1(cx + 6)} ${f1(y + 31)}`, { stroke: ink, width: 1.6, step: s });
    top = y + 32;
  } else {
    out += ctx.path(p.boxFill(x, y, w, h), { fill, anim: "pop", step: s }) + ctx.path(p.box(x, y, w, h, key), { stroke: ink, width: 1.8, step: s });
  }
  if (isInk(tone) && shape !== "actor") out += ctx.toneMark(tone, shape === "diamond" ? x + w * 0.72 : x + w - 17, shape === "diamond" ? y + h * 0.2 : y + 5 + (shape === "db" ? 6 : 0), s);
  const tx = x + w / 2 - (isInk(tone) && shape !== "diamond" && shape !== "actor" ? 5 : 0);
  const st = ctx.step();
  out += ctx.lines(tx, top, b.lines, { font: "hand", size: LABEL, fill: ink, anchor: "middle", step: st }).svg;
  if (b.sub.length) out += ctx.lines(tx, top + b.lines.length * lineHeight(LABEL, "hand") + 2, b.sub, { font: "text", size: SUB, fill: ctx.color("muted"), anchor: "middle", step: st }).svg;
  return out;
}

/** Edge stroke style: explicit style wins; returns are dashed, relates dotted. */
const dashOf = (e: SEdge) => (e.style === "dashed" ? "6 4" : e.style === "dotted" ? "2 3" : e.kind === "return" ? "6 4" : e.kind === "relates" ? "2 3" : null);
const solidHead = (tip: Pt, ang: number, size = 8.5): string => {
  const a: Pt = [tip[0] - Math.cos(ang - 0.42) * size, tip[1] - Math.sin(ang - 0.42) * size];
  const b: Pt = [tip[0] - Math.cos(ang + 0.42) * size, tip[1] - Math.sin(ang + 0.42) * size];
  return `M${f1(a[0])} ${f1(a[1])} L${f1(tip[0])} ${f1(tip[1])} L${f1(b[0])} ${f1(b[1])} Z`;
};

/** A labelled connector along a cubic curve. The label sits on a paper patch at the curve's middle. */
function connector(ctx: Ctx, e: SEdge, p0: Pt, c1: Pt, c2: Pt, p1: Pt, key: string, labelCap: number, occupied: { x: number; y: number; w: number; h: number }[], maxX = Infinity): string {
  const p = ctx.pen, ink = ctx.ink(e.tone), s = ctx.step(), dash = dashOf(e);
  let out = ctx.path(p.bezier(p0, c1, c2, p1, key), { stroke: ink, width: 1.7, dash, step: s });
  let tx = p1[0] - c2[0], ty = p1[1] - c2[1];
  if (Math.hypot(tx, ty) < 0.5) { tx = p1[0] - p0[0]; ty = p1[1] - p0[1]; }
  const ang = Math.atan2(ty, tx);
  out += e.kind === "message" || (!e.kind && !dash)
    ? ctx.path(solidHead(p1, ang), { fill: ink, stroke: ink, width: 1, step: s })
    : ctx.path(p.head(p1, ang, 8.5, `${key}^`), { stroke: ink, width: 1.7, step: s });
  if (e.label) {
    const ls = ctx.wrap(e.label, labelCap, ELABEL, "hand");
    const lw = Math.max(...ls.map((l) => ctx.measure(l, ELABEL, "hand")));
    const lh = ls.length * lineHeight(ELABEL, "hand") + 2;
    const m: Pt = [(p0[0] + 3 * c1[0] + 3 * c2[0] + p1[0]) / 8, (p0[1] + 3 * c1[1] + 3 * c2[1] + p1[1]) / 8];
    let lx = m[0] - lw / 2, ly = m[1] - lh / 2;
    const hit = (y: number) => occupied.some((r) => lx - 3 < r.x + r.w && lx + lw + 3 > r.x && y < r.y + r.h && y + lh > r.y);
    for (const dy of [0, -lh / 2 - 6, lh / 2 + 6, -lh - 10, lh + 10]) if (!hit(m[1] - lh / 2 + dy)) { ly = m[1] - lh / 2 + dy; break; }
    lx = Math.max(2, Math.min(lx, maxX - lw - 4));
    occupied.push({ x: lx - 3, y: ly, w: lw + 6, h: lh });
    out += ctx.rect(lx - 3, ly, lw + 6, lh, ctx.color("sheet"), { step: s, rx: 3 });
    out += ctx.lines(lx, ly, ls, { font: "hand", size: ELABEL, fill: isInk(e.tone) ? ink : ctx.color("muted"), step: s }).svg;
  }
  return out;
}

/** Route between two boxes: leave/enter on the facing sides. */
function route(a: Box, b: Box): [Pt, Pt, Pt, Pt] {
  const ac: Pt = [a.x + a.w / 2, a.y + a.h / 2], bc: Pt = [b.x + b.w / 2, b.y + b.h / 2];
  const dx = bc[0] - ac[0], dy = bc[1] - ac[1];
  if (Math.abs(dx) >= Math.abs(dy) * 0.8 && Math.abs(dx) > (a.w + b.w) / 2) {
    const s = Math.sign(dx);
    const p0: Pt = [ac[0] + (s * a.w) / 2, ac[1]], p1: Pt = [bc[0] - (s * b.w) / 2 - s * 2, bc[1]];
    const k = (p1[0] - p0[0]) * 0.5;
    return [p0, [p0[0] + k, p0[1]], [p1[0] - k, p1[1]], p1];
  }
  const s = Math.sign(dy) || 1;
  const p0: Pt = [ac[0], ac[1] + (s * a.h) / 2], p1: Pt = [bc[0], bc[1] - (s * b.h) / 2 - s * 2];
  const k = (p1[1] - p0[1]) * 0.5;
  return [p0, [p0[0], p0[1] + k], [p1[0], p1[1] - k], p1];
}

/** Longest-path rank over edges from earlier to later nodes (like the flowchart). */
function ranks(nodes: SNode[], edges: SEdge[]): number[] {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const r = nodes.map(() => 0);
  nodes.forEach((n, i) => {
    for (const e of edges) {
      const a = idx.get(e.from);
      if (e.to === n.id && a !== undefined && a < i) r[i] = Math.max(r[i], r[a] + 1);
    }
  });
  return r;
}

// ── Sequence ────────────────────────────────────────────────────────────
export function drawSequence(ctx: Ctx, spec: DiagramSpec, maxW: number, tag: Tag): Drawn {
  // A node whose id equals its lane id describes that actor (sub line, tone); every other laned node is an activity box.
  const actorNode = (id: string) => spec.nodes.find((n) => n.id === id && n.lane === id);
  const actors = spec.lanes?.length
    ? spec.lanes.map((l) => { const a = actorNode(l.id); return { id: l.id, label: l.label, sub: a?.sub, tone: a?.tone, shape: a?.shape }; })
    : spec.nodes.map((n) => ({ id: n.id, label: n.label, sub: n.sub, tone: n.tone, shape: n.shape }));
  const laneOf = new Map<string, number>(actors.map((a, i) => [a.id, i]));
  const events = spec.lanes?.length ? spec.nodes.filter((n) => !(n.lane === n.id && laneOf.has(n.id))) : [];
  events.forEach((n) => { if (n.lane && laneOf.has(n.lane)) laneOf.set(n.id, laneOf.get(n.lane)!); });
  const n = actors.length;
  const colW = Math.max(70, (maxW - 2 * PAD) / n);
  const W = Math.max(maxW, colW * n + 2 * PAD);
  const xOf = (i: number) => PAD + colW * i + colW / 2;
  const headCap = colW - 14;
  // Headers.
  const heads = actors.map((a) => ctx.wrap(a.label, headCap, 14, "hand", true));
  const subs = actors.map((a) => (a.sub ? ctx.wrap(a.sub, headCap, 11, "text") : []));
  const headH = Math.max(...heads.map((l, i) => l.length * lineHeight(14, "hand") + (subs[i].length ? 2 + subs[i].length * lineHeight(11, "text") : 0))) + 14;
  let svg = "";
  const noteFor = new Map<string, NonNullable<DiagramSpec["notes"]>>();
  for (const no of spec.notes ?? []) noteFor.set(no.target, [...(noteFor.get(no.target) ?? []), no]);
  let y = PAD + headH + 16;
  const rows: string[] = [];
  const placed = new Set<string>();
  const drawNotes = (target: string, lane: number) => {
    for (const no of noteFor.get(target) ?? []) {
      const cap = Math.min(220, W - 2 * PAD - 20);
      const ls = ctx.wrap(no.md.replace(/[*`]/g, ""), cap - 16, 12, "text");
      const w = Math.max(...ls.map((l) => ctx.measure(l, 12, "text"))) + 16, h = ls.length * lineHeight(12, "text") + 10;
      const x = Math.max(PAD, Math.min(W - PAD - w, no.side === "left" ? xOf(lane) - w - 10 : xOf(lane) + 10));
      const s = ctx.step();
      rows.push(tag(`note:${target}`, ctx.path(ctx.pen.boxFill(x, y, w, h), { fill: ctx.color("sticky"), anim: "pop", step: s }) + ctx.path(ctx.pen.box(x, y, w, h, `nt${target}`), { stroke: ctx.ink(no.tone), width: 1.2, step: s })
        + ctx.lines(x + 8, y + 5, ls, { font: "text", size: 12, fill: ctx.color("graphite"), step: s }).svg));
      y += h + 12;
    }
  };
  const placeEvent = (id: string) => {
    if (placed.has(id)) return;
    const node = events.find((e) => e.id === id);
    if (!node) return;
    placed.add(id);
    const lane = laneOf.get(id) ?? 0;
    const b = measureNode(ctx, node, Math.min(colW * 1.6, W - 2 * PAD) - 26, 60);
    b.w = Math.min(b.w, W - 2 * PAD);
    b.x = Math.max(PAD, Math.min(W - PAD - b.w, xOf(lane) - b.w / 2)); b.y = y;
    rows.push(tag(id, drawNode(ctx, node, b, `ev${id}`)));
    y += b.h + 14;
    drawNotes(id, lane);
  };
  actors.forEach((ac, i) => drawNotes(ac.id, i)); // notes about an actor sit just below the headers
  spec.edges.forEach((e, ei) => {
    placeEvent(e.from);
    const a = laneOf.get(e.from)!, b = laneOf.get(e.to)!;
    const key = edgeKey(e);
    const ink = ctx.ink(e.tone), dash = dashOf(e), s = ctx.step();
    let part = "";
    if (a === b) {
      const x = xOf(a), w = Math.min(46, colW / 2 - 4);
      const ls = e.label ? ctx.wrap(e.label, Math.max(60, colW - w - 12), ELABEL, "hand") : [];
      const lh = ls.length * lineHeight(ELABEL, "hand");
      part += ctx.path(ctx.pen.polyline([[x, y + lh + 2], [x + w, y + lh + 2], [x + w, y + lh + 22], [x + 3, y + lh + 22]], `m${ei}`), { stroke: ink, width: 1.7, dash, step: s });
      part += ctx.path(solidHead([x + 2, y + lh + 22], Math.PI), { fill: ink, stroke: ink, width: 1, step: s });
      if (ls.length) part += ctx.lines(Math.min(x + 6, W - PAD - Math.max(...ls.map((l) => ctx.measure(l, ELABEL, "hand")))), y, ls, { font: "hand", size: ELABEL, fill: isInk(e.tone) ? ink : ctx.color("graphite"), step: s }).svg;
      y += lh + 34;
    } else {
      const x0 = xOf(a), x1 = xOf(b), dir = Math.sign(x1 - x0);
      const span = Math.abs(x1 - x0);
      const ls = e.label ? ctx.wrap(e.label, Math.max(56, span - 10), ELABEL, "hand") : [];
      const lh = ls.length * lineHeight(ELABEL, "hand");
      const ly = y + lh + 4;
      if (ls.length) part += ctx.lines((x0 + x1) / 2, y, ls, { font: "hand", size: ELABEL, fill: isInk(e.tone) ? ink : ctx.color("graphite"), anchor: "middle", step: s }).svg;
      const tip: Pt = [x1 - dir * 3, ly];
      part += ctx.path(ctx.pen.line(x0 + dir * 3, ly, tip[0], ly, { key: `m${ei}` }), { stroke: ink, width: 1.7, dash, step: s });
      part += e.kind === "return" || e.kind === "async" || dash
        ? ctx.path(ctx.pen.head(tip, dir > 0 ? 0 : Math.PI, 9, `m${ei}^`), { stroke: ink, width: 1.7, step: s })
        : ctx.path(solidHead(tip, dir > 0 ? 0 : Math.PI, 9), { fill: ink, stroke: ink, width: 1, step: s });
      if (e.kind === "async") part += ctx.text(Math.min(x0, x1) + 4, ly + 13, "async", { font: "text", size: 9.5, italic: true, fill: ctx.color("muted"), step: s });
      y = ly + (e.kind === "async" ? 24 : 16);
    }
    rows.push(tag(key, part));
    drawNotes(key, a);
    placeEvent(e.to);
  });
  events.forEach((ev) => placeEvent(ev.id));
  const bottom = y + 4;
  // Lifelines and headers (drawn first so rows sit on top).
  actors.forEach((ac, i) => {
    const x = xOf(i), s = ctx.step();
    const w = Math.min(colW - 8, Math.max(...heads[i].map((l) => ctx.measure(l, 14, "hand", true)), ...subs[i].map((l) => ctx.measure(l, 11, "text"))) + 22);
    let part = ctx.path(ctx.pen.line(x, PAD + headH, x, bottom, { key: `ll${i}` }), { stroke: ctx.color("faint"), width: 1.3, dash: "5 5", step: s });
    part += ctx.path(ctx.pen.boxFill(x - w / 2, PAD, w, headH), { fill: ctx.wash(ac.tone && ac.tone !== "graphite" ? ac.tone : "highlight"), anim: "pop", step: s });
    part += ctx.path(ctx.pen.box(x - w / 2, PAD, w, headH, `hd${i}`), { stroke: ctx.ink(ac.tone), width: 1.8, step: s });
    part += ctx.lines(x, PAD + 7, heads[i], { font: "hand", size: 14, bold: true, fill: ctx.ink(ac.tone), anchor: "middle", step: s }).svg;
    if (subs[i].length) part += ctx.lines(x, PAD + 9 + heads[i].length * lineHeight(14, "hand"), subs[i], { font: "text", size: 11, fill: ctx.color("muted"), anchor: "middle", step: s }).svg;
    svg += tag(ac.id, part);
  });
  return { svg: svg + rows.join(""), w: Math.ceil(W), h: Math.ceil(bottom + PAD) };
}

// ── Swimlanes ───────────────────────────────────────────────────────────
export function drawLanes(ctx: Ctx, spec: DiagramSpec, maxW: number, tag: Tag): Drawn {
  const lanes = spec.lanes ?? [];
  const r = ranks(spec.nodes, spec.edges);
  const cols = Math.max(0, ...r) + 1;
  const HEAD = 96;
  const vertical = maxW < HEAD + cols * 120;
  const laneIdx = new Map(lanes.map((l, i) => [l.id, i]));
  const occupied: { x: number; y: number; w: number; h: number }[] = [];
  const boxes = new Map<string, Box>();
  let svg = "", W: number, H: number;
  if (!vertical) {
    const colStep = Math.min(220, (maxW - HEAD - PAD) / cols);
    const sized = spec.nodes.map((n) => measureNode(ctx, n, colStep - 44, 70));
    const laneH = lanes.map((l) => Math.max(70, ...spec.nodes.map((n, i) => (n.lane === l.id ? sized[i].h + 30 : 0))));
    const laneTop: number[] = [];
    let y = PAD;
    lanes.forEach((_, i) => { laneTop.push(y); y += laneH[i]; });
    W = HEAD + cols * colStep + PAD; H = y + PAD;
    lanes.forEach((l, i) => {
      const s = ctx.step();
      const ls = ctx.wrap(l.label, HEAD - 18, 14, "hand", true);
      let part = ctx.path(ctx.pen.line(PAD, laneTop[i] + laneH[i], W - PAD, laneTop[i] + laneH[i], { key: `lb${i}` }), { stroke: ctx.color("faint"), width: 1.2, dash: i === lanes.length - 1 ? null : "5 5", step: s });
      if (i === 0) part += ctx.path(ctx.pen.line(PAD, laneTop[0], W - PAD, laneTop[0], { key: "lt" }), { stroke: ctx.color("faint"), width: 1.2, step: s });
      part += ctx.path(ctx.pen.line(HEAD - 6, laneTop[i] + 4, HEAD - 6, laneTop[i] + laneH[i] - 4, { key: `lh${i}` }), { stroke: ctx.color("faint"), width: 1.2, step: s });
      part += ctx.lines(PAD + 4, laneTop[i] + laneH[i] / 2 - (ls.length * lineHeight(14, "hand")) / 2, ls, { font: "hand", size: 14, bold: true, fill: ctx.color("graphite"), step: s }).svg;
      svg += tag(l.id, part);
    });
    spec.nodes.forEach((n, i) => {
      const b = sized[i], li = laneIdx.get(n.lane ?? "") ?? 0;
      b.x = HEAD + r[i] * colStep + (colStep - b.w) / 2; b.y = laneTop[li] + (laneH[li] - b.h) / 2;
      boxes.set(n.id, b);
    });
  } else {
    const colW = (maxW - 2 * PAD) / Math.max(1, lanes.length);
    const sized = spec.nodes.map((n) => measureNode(ctx, n, colW - 36, 56));
    sized.forEach((b) => { b.w = Math.min(b.w, colW - 10); });
    const headLs = lanes.map((l) => ctx.wrap(l.label, colW - 10, 13.5, "hand", true));
    const headH = Math.max(...headLs.map((l) => l.length)) * lineHeight(13.5, "hand") + 12;
    const rowH = Array.from({ length: cols }, (_, k) => Math.max(...spec.nodes.map((_, i) => (r[i] === k ? sized[i].h : 0))) + 40);
    const rowTop: number[] = [];
    let y = PAD + headH + 12;
    rowH.forEach((h) => { rowTop.push(y); y += h; });
    W = maxW; H = y + PAD;
    lanes.forEach((l, i) => {
      const s = ctx.step(), x = PAD + i * colW;
      let part = ctx.lines(x + colW / 2, PAD, headLs[i], { font: "hand", size: 13.5, bold: true, fill: ctx.color("graphite"), anchor: "middle", step: s }).svg;
      part += ctx.path(ctx.pen.line(x + 4, PAD + headH, x + colW - 4, PAD + headH, { key: `vh${i}` }), { stroke: ctx.color("faint"), width: 1.2, step: s });
      if (i > 0) part += ctx.path(ctx.pen.line(x, PAD, x, H - PAD, { key: `vl${i}` }), { stroke: ctx.color("faint"), width: 1.2, dash: "5 5", step: s });
      svg += tag(l.id, part);
    });
    spec.nodes.forEach((n, i) => {
      const b = sized[i], li = laneIdx.get(n.lane ?? "") ?? 0;
      b.x = PAD + li * colW + (colW - b.w) / 2; b.y = rowTop[r[i]] + (rowH[r[i]] - 40 - b.h) / 2 + 8;
      boxes.set(n.id, b);
    });
  }
  for (const b of boxes.values()) occupied.push(b);
  let edges = "";
  spec.edges.forEach((e) => {
    const a = boxes.get(e.from), b = boxes.get(e.to);
    if (!a || !b) return;
    const [p0, c1, c2, p1] = route(a, b);
    edges += tag(edgeKey(e), connector(ctx, e, p0, c1, c2, p1, `e${edgeKey(e)}`, 120, occupied, W));
  });
  let nodes = "";
  spec.nodes.forEach((n) => { nodes += tag(n.id, drawNode(ctx, n, boxes.get(n.id)!, `n${n.id}`)); });
  return { svg: svg + edges + nodes, w: Math.ceil(W), h: Math.ceil(H) };
}

// ── Architecture ────────────────────────────────────────────────────────
export function drawArchitecture(ctx: Ctx, spec: DiagramSpec, maxW: number, tag: Tag): Drawn {
  const groups = spec.groups ?? [];
  // Columns: one per group (in order of first use), one per ungrouped node.
  const cols: { group?: (typeof groups)[number]; nodes: SNode[] }[] = [];
  const byGroup = new Map<string, number>();
  for (const n of spec.nodes) {
    if (n.group && groups.some((g) => g.id === n.group)) {
      if (!byGroup.has(n.group)) { byGroup.set(n.group, cols.length); cols.push({ group: groups.find((g) => g.id === n.group), nodes: [] }); }
      cols[byGroup.get(n.group)!].nodes.push(n);
    } else cols.push({ nodes: [n] });
  }
  const GAP = 46, GPAD = 12;
  const down = spec.direction === "down";
  const cap = down ? Math.min(170, maxW - 4 * GPAD) : Math.min(170, Math.max(80, (maxW - 2 * PAD - (cols.length - 1) * GAP) / cols.length - 2 * GPAD - 26));
  const boxes = new Map<string, Box>();
  const frames: { col: (typeof cols)[number]; x: number; y: number; w: number; h: number }[] = [];
  let W = 0, H = 0;
  if (!down) {
    // Columns left to right, wrapping into bands.
    const sizes = cols.map((c) => {
      const bs = c.nodes.map((n) => measureNode(ctx, n, cap, 84));
      const inner = Math.max(...bs.map((b) => b.w));
      const gh = c.group ? ctx.wrap(c.group.label, Math.max(inner, 90), 13, "hand", true).length * lineHeight(13, "hand") + 10 : 0;
      const w = inner + (c.group ? 2 * GPAD : 0);
      const h = bs.reduce((a, b) => a + b.h, 0) + (bs.length - 1) * 22 + (c.group ? gh + GPAD + 4 : 0);
      return { bs, w: c.group ? Math.max(w, ctx.measure(c.group.label, 13, "hand", true) + 2 * GPAD) : w, h, gh };
    });
    let x = PAD, y = PAD, bandH = 0;
    cols.forEach((c, i) => {
      const sz = sizes[i];
      if (x > PAD && x + sz.w > maxW - PAD) { x = PAD; y += bandH + GAP; bandH = 0; }
      frames.push({ col: c, x, y, w: sz.w, h: sz.h });
      let ny = y + (c.group ? sz.gh + 4 : 0);
      c.nodes.forEach((n, k) => {
        const b = sz.bs[k];
        b.x = x + (sz.w - b.w) / 2; b.y = ny; ny += b.h + 22;
        boxes.set(n.id, b);
      });
      x += sz.w + GAP; bandH = Math.max(bandH, sz.h);
      W = Math.max(W, x - GAP + PAD);
    });
    H = y + bandH + PAD;
  } else {
    let y = PAD;
    cols.forEach((c) => {
      const bs = c.nodes.map((n) => measureNode(ctx, n, cap, 84));
      const gh = c.group ? ctx.wrap(c.group.label, maxW - 4 * GPAD, 13, "hand", true).length * lineHeight(13, "hand") + 10 : 0;
      // Nodes side by side, wrapping.
      const rowsOf: Box[][] = [[]];
      let rw = 0;
      const avail = maxW - 2 * PAD - (c.group ? 2 * GPAD : 0);
      for (const b of bs) { if (rowsOf[rowsOf.length - 1].length && rw + 22 + b.w > avail) { rowsOf.push([]); rw = 0; } rw += (rw ? 22 : 0) + b.w; rowsOf[rowsOf.length - 1].push(b); }
      let ny = y + (c.group ? gh + 4 : 0);
      for (const row of rowsOf) {
        const tw = row.reduce((a, b) => a + b.w, 0) + (row.length - 1) * 22;
        let nx = (maxW - tw) / 2;
        const rh = Math.max(...row.map((b) => b.h));
        for (const b of row) { b.x = nx; b.y = ny + (rh - b.h) / 2; nx += b.w + 22; }
        ny += rh + 18;
      }
      c.nodes.forEach((n, k) => boxes.set(n.id, bs[k]));
      const h = ny - 18 - y + (c.group ? GPAD : 0);
      frames.push({ col: c, x: PAD, y, w: maxW - 2 * PAD, h });
      y += h + GAP;
    });
    W = maxW; H = y - GAP + PAD;
  }
  let svg = "";
  for (const f of frames) {
    if (!f.col.group) continue;
    const g = f.col.group, s = ctx.step();
    const ink = ctx.ink(g.tone);
    let part = ctx.path(ctx.pen.roundedFill(f.x, f.y, f.w, f.h, 12), { fill: g.tone && g.tone !== "graphite" ? ctx.wash(g.tone) : ctx.color("graphite-wash"), anim: "fade", opacity: 0.55, step: s });
    part += ctx.path(ctx.pen.roundedBox(f.x, f.y, f.w, f.h, 12, `g${g.id}`), { stroke: ink, width: 1.4, dash: g.style === "dashed" ? "7 5" : null, step: s });
    part += ctx.lines(f.x + GPAD, f.y + 6, ctx.wrap(g.label, f.w - 2 * GPAD, 13, "hand", true), { font: "hand", size: 13, bold: true, fill: ink, step: s }).svg;
    svg += tag(g.id, part);
  }
  const occupied: { x: number; y: number; w: number; h: number }[] = [...boxes.values()];
  let edges = "";
  spec.edges.forEach((e) => {
    const a = boxes.get(e.from), b = boxes.get(e.to);
    if (!a || !b) return;
    const [p0, c1, c2, p1] = route(a, b);
    edges += tag(edgeKey(e), connector(ctx, e, p0, c1, c2, p1, `e${edgeKey(e)}`, 110, occupied, Math.max(W, maxW)));
  });
  let nodes = "";
  spec.nodes.forEach((n) => { nodes += tag(n.id, drawNode(ctx, n, boxes.get(n.id)!, `n${n.id}`)); });
  return { svg: svg + edges + nodes, w: Math.ceil(Math.max(W, ...[...boxes.values()].map((b) => b.x + b.w + PAD))), h: Math.ceil(H) };
}

// ── Timeline ────────────────────────────────────────────────────────────
export function drawTimeline(ctx: Ctx, spec: DiagramSpec, maxW: number, tag: Tag): Drawn {
  const n = spec.nodes.length;
  const horizontal = spec.direction !== "down" && maxW >= n * 130 + 2 * PAD;
  let svg = "";
  if (horizontal) {
    const step = (maxW - 2 * PAD) / n, axisY = 0;
    const sized = spec.nodes.map((nd) => {
      const ls = ctx.wrap(nd.label, step - 14, 14, "hand", true), sub = nd.sub ? ctx.wrap(nd.sub, step - 14, SUB, "text") : [];
      return { ls, sub, h: ls.length * lineHeight(14, "hand") + (sub.length ? 2 + sub.length * lineHeight(SUB, "text") : 0) };
    });
    const above = Math.max(...sized.filter((_, i) => i % 2 === 0).map((s) => s.h), 0) + 30;
    const below = Math.max(...sized.filter((_, i) => i % 2 === 1).map((s) => s.h), 0) + 30;
    const y = PAD + above + axisY;
    svg += ctx.path(ctx.pen.arrow(PAD, y, maxW - PAD, y, { head: 9, key: "axis" }), { stroke: ctx.color("graphite"), width: 2, step: ctx.step() });
    spec.nodes.forEach((nd, i) => {
      const x = PAD + step * i + step / 2, s = ctx.step(), ink = ctx.ink(nd.tone), sz = sized[i];
      let part = ctx.path(ctx.pen.ellipseFill(x, y, 6, 6), { fill: ink, anim: "pop", step: s });
      const top = i % 2 === 0 ? y - 16 - sz.h : y + 16;
      part += ctx.path(ctx.pen.line(x, i % 2 === 0 ? y - 7 : y + 7, x, i % 2 === 0 ? y - 14 : y + 14, { key: `t${i}` }), { stroke: ink, width: 1.4, step: s });
      part += ctx.lines(x, top, sz.ls, { font: "hand", size: 14, bold: true, fill: ink, anchor: "middle", step: s }).svg;
      if (sz.sub.length) part += ctx.lines(x, top + sz.ls.length * lineHeight(14, "hand") + 2, sz.sub, { font: "text", size: SUB, fill: ctx.color("muted"), anchor: "middle", step: s }).svg;
      svg += tag(nd.id, part);
    });
    return { svg, w: maxW, h: Math.ceil(y + below + PAD) };
  }
  const x = PAD + 14, cap = maxW - x - 30;
  let y = PAD + 6;
  const parts: string[] = [];
  const top0 = y;
  spec.nodes.forEach((nd, i) => {
    const s = ctx.step(), ink = ctx.ink(nd.tone);
    const ls = ctx.wrap(nd.label, cap, 14, "hand", true), sub = nd.sub ? ctx.wrap(nd.sub, cap, SUB, "text") : [];
    let part = ctx.path(ctx.pen.ellipseFill(x, y + 9, 6, 6), { fill: ink, anim: "pop", step: s });
    part += ctx.lines(x + 18, y, ls, { font: "hand", size: 14, bold: true, fill: ink, step: s }).svg;
    const h = ls.length * lineHeight(14, "hand") + (sub.length ? 2 + sub.length * lineHeight(SUB, "text") : 0);
    if (sub.length) part += ctx.lines(x + 18, y + ls.length * lineHeight(14, "hand") + 2, sub, { font: "text", size: SUB, fill: ctx.color("muted"), step: s }).svg;
    parts.push(tag(nd.id, part));
    y += h + (i < n - 1 ? 20 : 4);
  });
  svg += ctx.path(ctx.pen.arrow(x, top0, x, y + 12, { head: 8, key: "axis" }), { stroke: ctx.color("graphite"), width: 2, step: 0 });
  return { svg: svg + parts.join(""), w: maxW, h: Math.ceil(y + 16 + PAD) };
}
