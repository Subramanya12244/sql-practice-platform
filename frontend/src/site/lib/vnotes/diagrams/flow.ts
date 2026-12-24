/**
 * Flowchart: layered layout (a node sits one layer after its latest earlier input).
 *  - direction "right": layers are columns; when they do not fit the width the flow wraps into bands (rows), and the
 *    connector from one band to the next swoops down to the start of the next row, the way a notebook flow continues.
 *  - direction "down": layers are rows; a row wider than the sheet wraps into extra rows.
 * Shapes: box, pill (start/end), diamond (decision), db (cylinder), note (folded corner). Edge labels sit on a paper patch.
 * Draw order (animation steps): node 1, then for each next node its incoming edges, the node, its outgoing back-edges.
 */
import type { FlowBlock, FlowNode } from "../types";
import { INK } from "../ink";
import { f1, type Pt } from "../sketch";
import { Ctx, GRAPHITE, MUTED, SHEET, inkOf, lineHeight, md, plain } from "./core";
import type { Drawn } from "./grid";

const LABEL = 16, SUB = 12, PADX = 14, PADY = 10, GAPX = 50, GAPY = 20, BAND_GAP = 50, PAD = 8, ROW_GAP = 44;
const STICKY = "#fff4bf";

interface NodeBox {
  n: FlowNode; idx: number; rank: number; w: number; h: number; x: number; y: number;
  lines: string[]; sub: string[]; textH: number; band: number; col: number; ry: number;
}

const bez = (p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt => {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
    u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1],
  ];
};

export function flowTitle(b: FlowBlock): string {
  const label = new Map(b.nodes.map((n) => [n.id, plain(n.label)]));
  const links = b.edges.filter((e) => label.has(e.from) && label.has(e.to)).map((e) => `${label.get(e.from)} to ${label.get(e.to)}${e.label ? ` (${plain(e.label)})` : ""}`);
  return `Flowchart: ${b.nodes.map((n) => plain(n.label)).join(", ")}.${links.length ? ` Connections: ${links.join("; ")}.` : ""}`;
}

/**
 * Optional hook (Knowledge Library DiagramSpec, diagrams/spec.ts): wraps each node's / edge's markup, e.g. in a
 * `<g data-kl-id>` so teaching steps can reveal it. Edge keys are indexes into `b.edges` (callers pass valid edges only).
 */
export type FlowWrap = (kind: "node" | "edge", key: string, svg: string) => string;

export function drawFlow(ctx: Ctx, b: FlowBlock, maxW: number, wrap?: FlowWrap): Drawn {
  let dir = b.direction ?? "right";
  // Md labels → styled runs (core.ts md()); edges keep their identity (the wrap hook looks them up in b.edges).
  const nodes = b.nodes.map((n) => ({ ...n, label: md(n.label), sub: n.sub === undefined ? undefined : md(n.sub) }));
  const byId = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = b.edges.filter((e) => byId.has(e.from) && byId.has(e.to) && e.from !== e.to);

  // Ranks: longest path over forward edges (earlier node → later node); back edges do not push ranks.
  const rank = nodes.map(() => 0);
  nodes.forEach((n, i) => {
    for (const e of edges) {
      const a = byId.get(e.from)!;
      if (e.to === n.id && a < i) rank[i] = Math.max(rank[i], rank[a] + 1);
    }
  });

  // Edges that skip a layer (or go back) run around the outside: keep room for them.
  const skipRoom = edges.some((e) => rank[byId.get(e.to)!] - rank[byId.get(e.from)!] >= 2 || byId.get(e.to)! < byId.get(e.from)!) ? 36 : 0;
  const layerSize = (r: number) => rank.filter((x) => x === r).length;
  // Node sizes. Top-down layers sit side by side, so a node shares the width with the rest of its layer (down to a floor).
  const size = (n: FlowNode, idx: number): NodeBox => {
    const shape = n.shape ?? "box";
    const k = dir === "down" ? layerSize(rank[idx]) : 1;
    const share = k > 1 ? Math.max(74, (maxW - 2 * PAD - skipRoom - (k - 1) * GAPX * 0.6) / k - 2 * PADX - 14) : Infinity;
    const longest = ctx.longestWord(n.label, LABEL, "hand");
    const cap = Math.min(Math.max(share, Math.min(longest, 190)), shape === "diamond" ? Math.min(110, maxW / 2 - 40) : Math.min(190, maxW - 2 * PAD - 2 * PADX - 16 - skipRoom));
    const lines = ctx.wrap(n.label, Math.max(60, cap), LABEL, "hand");
    const sub = n.sub ? ctx.wrap(n.sub, Math.max(60, cap), SUB, "text") : [];
    const innerW = Math.max(...lines.map((l) => ctx.measure(l, LABEL, "hand")), ...sub.map((l) => ctx.measure(l, SUB, "text")));
    const textH = lines.length * lineHeight(LABEL, "hand") + (sub.length ? 3 + sub.length * lineHeight(SUB, "text") : 0);
    let w: number, h: number, ry = 0;
    if (shape === "diamond") { w = Math.max(110, 2 * innerW + 26); h = Math.max(64, 2 * textH + 18); }
    else if (shape === "pill") { w = Math.max(92, innerW + 2 * PADX + 16); h = textH + 2 * PADY; }
    else if (shape === "db") { w = Math.max(96, innerW + 2 * PADX); ry = Math.max(3, Math.min(9, w * 0.18)); h = textH + 2 * PADY + 2 * ry; ry = Math.min(ry, h * 0.16); }
    else { w = Math.max(92, innerW + 2 * PADX + (n.tone && n.tone !== "graphite" ? 12 : 0)); h = textH + 2 * PADY; }
    return { n, idx, rank: rank[idx], w: Math.ceil(w), h: Math.ceil(h), x: 0, y: 0, lines, sub, textH, band: 0, col: 0, ry };
  };
  let boxes: NodeBox[] = nodes.map(size);
  // A left-to-right flow that has to wrap AND has stacked layers reads better top-down (edges into a stack would otherwise
  // cross the nodes above their target).
  if (dir === "right") {
    const widthNeeded = [...new Set(rank)].reduce((a, r) => a + Math.max(...boxes.filter((x) => x.rank === r).map((x) => x.w)) + GAPX, 2 * PAD);
    if (widthNeeded > maxW && rank.some((r) => layerSize(r) > 1)) { dir = "down"; boxes = nodes.map(size); }
  }

  const maxRank = Math.max(0, ...rank);
  const layers: NodeBox[][] = Array.from({ length: maxRank + 1 }, () => []);
  boxes.forEach((bx) => layers[bx.rank].push(bx));
  const labelW = (e: FlowBlock["edges"][number], cap: number) => (e.label ? Math.min(cap, Math.max(...ctx.wrap(md(e.label), cap, 12.5, "hand").map((l) => ctx.measure(l, 12.5, "hand")))) : 0);

  let W = 0, H = 0;
  const bandTops: number[] = [], bandH: number[] = [];
  if (dir === "right") {
    const colW = layers.map((l) => Math.max(0, ...l.map((n) => n.w)));
    // Stacked nodes joined by a labelled edge get room for the label between them.
    const stackGap = layers.map((_, r) => (edges.some((e) => e.label && rank[byId.get(e.from)!] === r && rank[byId.get(e.to)!] === r) ? GAPY + 26 : GAPY));
    const colH = layers.map((l, r) => l.reduce((a, n) => a + n.h, 0) + Math.max(0, l.length - 1) * stackGap[r]);
    const gapAfter = layers.map((_, r) => Math.min(150, Math.max(GAPX, ...edges.filter((e) => rank[byId.get(e.from)!] === r && rank[byId.get(e.to)!] === r + 1).map((e) => labelW(e, 134) + 18))));
    // Bands.
    const bands: number[][] = [];
    // An edge that may skip a whole band runs around the right edge: keep room for it.
    const reserve = skipRoom;
    // A stacked layer may receive an edge from the band above along a "bus" that runs down its left side: keep room for it.
    const busRoom = layers.some((l) => l.length > 1) ? 20 : 0;
    let x = PAD + busRoom;
    layers.forEach((_, r) => {
      if (!bands.length || (x + colW[r] > maxW - PAD - reserve && bands[bands.length - 1].length)) { bands.push([]); x = PAD + busRoom; }
      bands[bands.length - 1].push(r);
      x += colW[r] + gapAfter[r];
    });
    const bandOf = new Map<number, number>();
    bands.forEach((rs, bi) => rs.forEach((r) => bandOf.set(r, bi)));
    let y = PAD;
    bands.forEach((rs, bi) => {
      const skip = edges.some((e) => {
        const ra = rank[byId.get(e.from)!], rb = rank[byId.get(e.to)!];
        return bandOf.get(ra) === bi && bandOf.get(rb) === bi && rb - ra > 1;
      });
      const top = y + (skip ? 30 : 0);
      const h = Math.max(...rs.map((r) => colH[r]));
      let cx = PAD + busRoom;
      rs.forEach((r, ci) => {
        let ny = top + (h - colH[r]) / 2;
        for (const n of layers[r]) {
          n.x = cx + (colW[r] - n.w) / 2; n.y = ny; n.band = bi; n.col = ci;
          ny += n.h + stackGap[r];
        }
        cx += colW[r] + gapAfter[r];
      });
      W = Math.max(W, cx - gapAfter[rs[rs.length - 1]] + PAD);
      bandTops.push(y); bandH.push(top - y + h);
      y = top + h + BAND_GAP;
    });
    H = y - BAND_GAP + PAD;
  } else {
    // Rows; a too-wide layer wraps into sub-rows.
    let y = PAD;
    const rows: NodeBox[][] = [];
    layers.forEach((l) => {
      let row: NodeBox[] = [], w = 0;
      for (const n of l) {
        if (row.length && w + GAPX * 0.6 + n.w > maxW - 2 * PAD - 2 * skipRoom) { rows.push(row); row = []; w = 0; }
        w += (row.length ? GAPX * 0.6 : 0) + n.w;
        row.push(n);
      }
      if (row.length) rows.push(row);
    });
    // Side by side nodes joined by a labelled edge get room for the label between them.
    const rowGap = (a: NodeBox, c?: NodeBox) => {
      if (!c) return 0;
      const e = edges.find((x) => x.label && ((x.from === a.n.id && x.to === c.n.id) || (x.from === c.n.id && x.to === a.n.id)));
      return Math.max(GAPX * 0.6, e ? labelW(e, 110) + 22 : 0);
    };
    const rowW = rows.map((r) => r.reduce((a, n, i) => a + n.w + rowGap(n, r[i + 1]), 0));
    W = Math.max(...rowW, 0) + 2 * PAD;
    const rowOf = new Map<string, number>();
    rows.forEach((r, ri) => r.forEach((n) => rowOf.set(n.n.id, ri)));
    // Edges that go back up or jump over a row run around the right side.
    const backRoom = edges.some((e) => { const d = rowOf.get(e.to)! - rowOf.get(e.from)!; return d < 0 || d > 1; }) ? 36 : 0;
    // Room on both sides: a loop takes the side nearer to its nodes.
    W = Math.min(maxW, W + 2 * backRoom);
    rows.forEach((r, ri) => {
      const h = Math.max(...r.map((n) => n.h));
      let x = (W - rowW[ri]) / 2;
      r.forEach((n, ci) => { n.x = x; n.y = y + (h - n.h) / 2; n.band = ri; n.col = ci; x += n.w + rowGap(n, r[ci + 1]); });
      const gap = Math.max(ROW_GAP, ...edges.filter((e) => r.some((n) => n.n.id === e.from)).map((e) => (e.label ? Math.min(40, ctx.wrap(md(e.label), 150, 12.5, "hand").length * 16 + 12) : 0)));
      y += h + gap;
    });
    H = y - ROW_GAP + PAD;
  }

  // ── Drawing ───────────────────────────────────────────────────────────
  const p = ctx.pen;
  let edgeSvg = "", nodeSvg = "";
  const cx = (n: NodeBox) => n.x + n.w / 2, cy = (n: NodeBox) => n.y + n.h / 2;
  const right = (n: NodeBox): Pt => [n.x + n.w, cy(n)], left = (n: NodeBox): Pt => [n.x, cy(n)];
  const top = (n: NodeBox): Pt => [cx(n), n.y], bottom = (n: NodeBox): Pt => [cx(n), n.y + n.h];
  const bottomAll = Math.max(...boxes.map((n) => n.y + n.h), 0);
  const rightAll = Math.max(...boxes.map((n) => n.x + n.w), 0);

  // Edge labels: try spots along the curve (middle first) on the preferred side, then the other sides; the first spot that
  // stays on the canvas and clear of every node and earlier label wins.
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  let labelRight = 0, labelBottom = 0;
  // Back edges loop under the band into the extra bottom strip, so their labels may use it too (without it every spot
  // beside such a loop was "off the canvas" and the label fell back onto the middle spot, over other labels).
  const extraBottom = edges.some((e) => byId.get(e.to)! < byId.get(e.from)!) ? 34 : 0;
  const canvasH = Math.max(H, bottomAll + PAD) + extraBottom;
  type R = { x: number; y: number; w: number; h: number };
  const inter = (r: R, q: R, m = 0) => Math.max(0, Math.min(r.x + r.w, q.x + q.w + m) - Math.max(r.x, q.x - m)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h + m) - Math.max(r.y, q.y - m));
  // Overlap cost of a label patch: another label counts more than a node (two labels on top of each other are unreadable).
  const cost = (r: R) => boxes.reduce((a, n) => a + inter(r, n, 3), 0) + 4 * placed.reduce((a, q) => a + inter(r, q), 0);
  const hits = (r: R) => cost(r) > 0;
  const placeLabel = (lw: number, bh: number, side: "above" | "right", at: (t: number) => Pt, last: boolean): { lx: number; ly: number } | null => {
    const sides = side === "above" ? ["above", "below", "right", "left"] : ["right", "left", "above", "below"];
    let best: { x: number; y: number } | null = null, bestCost = Infinity;
    for (const t of [0.5, 0.38, 0.62, 0.25, 0.75, 0.15, 0.85, 0.08, 0.92]) {
      const m = at(t);
      for (const [sd, gap] of sides.flatMap((x) => [[x, 6], [x, 16], [x, 30]] as const)) {
        const x0 = sd === "above" || sd === "below" ? m[0] - lw / 2 : sd === "right" ? m[0] + gap + 2 : m[0] - gap - 2 - lw;
        // Slide along x to stay on the sheet (the label may use the full available width).
        const x = Math.max(3, Math.min(x0, maxW - lw - 4));
        const y = sd === "above" ? m[1] - gap - bh : sd === "below" ? m[1] + gap : m[1] - bh / 2;
        const r = { x: x - 3, y, w: lw + 6, h: bh };
        if (r.x < 0 || r.x + r.w > maxW || r.y < 0 || r.y + r.h > canvasH) continue;
        const c = cost(r);
        if (c < bestCost) { best = { x, y }; bestCost = c; }
        if (!c) break;
      }
      if (best && !bestCost) break;
    }
    if (!last && (!best || hits({ x: best.x - 3, y: best.y, w: lw + 6, h: bh }))) return null; // caller retries narrower
    const m = at(0.5);
    const fallback = best ?? { x: Math.max(3, Math.min(m[0] - lw / 2, W - lw - 3)), y: Math.max(2, m[1] - 6 - bh) };
    placed.push({ x: fallback.x - 3, y: fallback.y, w: lw + 6, h: bh });
    labelRight = Math.max(labelRight, fallback.x + lw + 3);
    labelBottom = Math.max(labelBottom, fallback.y + bh + 2);
    return { lx: fallback.x, ly: fallback.y };
  };

  const alongPoly = (pts: Pt[], t: number): Pt => {
    const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
    let d = t * seg.reduce((x, y) => x + y, 0);
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) {
        const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
      }
      d -= seg[i];
    }
    return pts[pts.length - 1];
  };

  const drawEdge = (e: FlowBlock["edges"][number], ei: number) => {
    const start0 = edgeSvg.length;
    drawEdgeInner(e, ei);
    if (wrap) edgeSvg = edgeSvg.slice(0, start0) + wrap("edge", String(b.edges.indexOf(e)), edgeSvg.slice(start0));
  };
  const drawEdgeInner = (e: FlowBlock["edges"][number], ei: number) => {
    const a = boxes[byId.get(e.from)!], bb = boxes[byId.get(e.to)!];
    let p0: Pt, p1: Pt, c1: Pt, c2: Pt;
    let bus: Pt[] | null = null;
    let labelSide: "above" | "right" = dir === "right" ? "above" : "right";
    if (dir === "right") {
      if (a.band === bb.band && bb.col === a.col + 1) {
        p0 = right(a); p1 = [left(bb)[0] - 2, left(bb)[1]];
        const dx = p1[0] - p0[0];
        c1 = [p0[0] + dx * 0.5, p0[1]]; c2 = [p1[0] - dx * 0.5, p1[1]];
      } else if (a.band === bb.band && bb.col > a.col + 1) {
        p0 = top(a); p1 = [top(bb)[0], top(bb)[1] - 2];
        const peak = Math.min(p0[1], p1[1]) - 30;
        c1 = [p0[0] + 10, peak]; c2 = [p1[0] - 10, peak];
      } else if (a.band === bb.band && bb.col === a.col) {
        const down = bb.y > a.y;
        p0 = down ? bottom(a) : top(a); p1 = down ? [top(bb)[0], top(bb)[1] - 2] : [bottom(bb)[0], bottom(bb)[1] + 2];
        c1 = [p0[0], (p0[1] + p1[1]) / 2]; c2 = [p1[0], (p0[1] + p1[1]) / 2]; labelSide = "right";
      } else if (bb.band > a.band + 1) {
        // Skips a whole band: around the right edge so it does not cut through the rows in between.
        p0 = right(a); p1 = [right(bb)[0] + 2, right(bb)[1]];
        const out = rightAll + 26;
        c1 = [out, p0[1]]; c2 = [out, p1[1]]; labelSide = "right";
      } else if (bb.band > a.band && layers[bb.rank].length > 1) {
        // Into a stacked column of the next band: down into the gap, along it, then down the column's left side ("bus"),
        // so the edge never cuts through the nodes stacked above its target.
        const yBus = bandTops[bb.band] - BAND_GAP / 2;
        const colLeft = Math.min(...layers[bb.rank].map((n) => n.x));
        const xL = Math.max(4, colLeft - 12);
        p0 = bottom(a); p1 = [bb.x - 2, cy(bb)];
        bus = [p0, [p0[0], yBus], [xL, yBus], [xL, p1[1]], p1];
        c1 = p0; c2 = p1; labelSide = "above";
      } else if (bb.band > a.band) {
        p0 = bottom(a); p1 = [top(bb)[0], top(bb)[1] - 2];
        const k = Math.max(30, (p1[1] - p0[1]) * 0.6);
        c1 = [p0[0], p0[1] + k]; c2 = [p1[0], p1[1] - k]; labelSide = "right";
      } else {
        // Backward: loop under the band(s).
        p0 = bottom(a); p1 = [bottom(bb)[0], bottom(bb)[1] + 2];
        const low = Math.max(p0[1], p1[1]) + 26;
        c1 = [p0[0], low]; c2 = [p1[0], low];
      }
    } else {
      if (bb.band === a.band + 1) {
        p0 = bottom(a); p1 = [top(bb)[0], top(bb)[1] - 2];
        const k = (p1[1] - p0[1]) * 0.5;
        c1 = [p0[0], p0[1] + k]; c2 = [p1[0], p1[1] - k];
      } else if (bb.band === a.band) {
        const toRight = bb.x > a.x;
        p0 = toRight ? right(a) : left(a); p1 = toRight ? [left(bb)[0] - 2, left(bb)[1]] : [right(bb)[0] + 2, right(bb)[1]];
        const dx = p1[0] - p0[0];
        c1 = [p0[0] + dx * 0.5, p0[1]]; c2 = [p1[0] - dx * 0.5, p1[1]]; labelSide = "above";
      } else {
        // Skips a row or goes back up: around the outside, on the side nearer to the two nodes. The control points sit
        // beyond the outermost node so the curve clears every node in between.
        const leftSide = (cx(a) + cx(bb)) / 2 < W / 2;
        if (leftSide) {
          const out = Math.max(4, Math.min(...boxes.map((n) => n.x)) - 40);
          p0 = left(a); p1 = [left(bb)[0] - 2, left(bb)[1]];
          c1 = [out, p0[1]]; c2 = [out, p1[1]];
        } else {
          const out = Math.min(W - 4, rightAll + 40);
          p0 = right(a); p1 = [right(bb)[0] + 2, right(bb)[1]];
          c1 = [out, p0[1]]; c2 = [out, p1[1]];
        }
      }
    }
    const tone = e.tone ?? "graphite";
    const ink = inkOf(tone).ink;
    const s = ctx.step();
    const dash = e.dashed ? "6 5" : INK[tone].dash;
    const d = bus
      ? `${p.polyline(bus, `e${ei}`)} ${p.head(p1, Math.atan2(p1[1] - bus[bus.length - 2][1], p1[0] - bus[bus.length - 2][0]), 8.5, `e${ei}^`)}`
      : p.arrowBezier(p0, c1, c2, p1, { head: 8.5, key: `e${ei}` });
    edgeSvg += ctx.path(d, { stroke: ink, width: 1.7, dash, step: s });
    const route = bus;
    if (e.label) {
      // Widest wrap first; when no clear spot exists, re-wrap narrower (a tall thin label fits beside a loop).
      const lh = lineHeight(12.5, "hand");
      const at = (t: number) => (route ? alongPoly(route.slice(1, 3), t) : bez(p0, c1, c2, p1, t));
      let ls: string[] = [], lx = 0, ly = 0;
      const widths = [134, 96, 64];
      for (const [k, cap] of widths.entries()) {
        ls = ctx.wrap(md(e.label), cap, 12.5, "hand");
        const lw = Math.max(...ls.map((l) => ctx.measure(l, 12.5, "hand")));
        const spot = placeLabel(lw, ls.length * lh + 2, labelSide, at, k === widths.length - 1);
        if (spot) { lx = spot.lx; ly = spot.ly; break; }
      }
      const lw = Math.max(...ls.map((l) => ctx.measure(l, 12.5, "hand")));
      const bh = ls.length * lh + 2;
      edgeSvg += ctx.rect(lx - 3, ly, lw + 6, bh, SHEET, { step: s, rx: 3 });
      edgeSvg += ctx.lines(lx, ly, ls, { font: "hand", size: 12.5, fill: tone === "graphite" ? MUTED : ink, step: s }).svg;
    }
  };

  const drawNode = (n: NodeBox) => {
    const start0 = nodeSvg.length;
    drawNodeInner(n);
    if (wrap) nodeSvg = nodeSvg.slice(0, start0) + wrap("node", n.n.id, nodeSvg.slice(start0));
  };
  const drawNodeInner = (n: NodeBox) => {
    const shape = n.n.shape ?? "box";
    const tone = n.n.tone ?? "graphite";
    const ink = INK[tone].ink;
    const fill = shape === "note" ? STICKY : tone === "graphite" || tone === "highlight" ? (tone === "highlight" ? INK.highlight.wash : SHEET) : INK[tone].wash;
    const s = ctx.step();
    const key = `n${n.idx}`;
    const sw = 1.8;
    if (shape === "diamond") {
      nodeSvg += ctx.path(p.diamondFill(cx(n), cy(n), n.w, n.h), { fill, anim: "pop", step: s });
      nodeSvg += ctx.path(p.diamond(cx(n), cy(n), n.w, n.h, key), { stroke: ink, width: sw, step: s });
    } else if (shape === "pill") {
      nodeSvg += ctx.path(p.roundedFill(n.x, n.y, n.w, n.h, n.h / 2), { fill, anim: "pop", step: s });
      nodeSvg += ctx.path(p.roundedBox(n.x, n.y, n.w, n.h, n.h / 2, key), { stroke: ink, width: sw, step: s });
    } else if (shape === "db") {
      nodeSvg += ctx.path(p.cylinderFill(n.x, n.y, n.w, n.h), { fill, anim: "pop", step: s });
      nodeSvg += ctx.path(p.cylinder(n.x, n.y, n.w, n.h, key), { stroke: ink, width: sw, step: s });
    } else if (shape === "note") {
      const f = 12;
      nodeSvg += ctx.path(`M${f1(n.x)} ${f1(n.y)} L${f1(n.x + n.w - f)} ${f1(n.y)} L${f1(n.x + n.w)} ${f1(n.y + f)} L${f1(n.x + n.w)} ${f1(n.y + n.h)} L${f1(n.x)} ${f1(n.y + n.h)} Z`, { fill, anim: "pop", step: s });
      nodeSvg += ctx.path(p.polyline([[n.x, n.y], [n.x + n.w - f, n.y], [n.x + n.w, n.y + f], [n.x + n.w, n.y + n.h], [n.x, n.y + n.h], [n.x, n.y]], key), { stroke: ink, width: 1.5, step: s });
      nodeSvg += ctx.path(p.polyline([[n.x + n.w - f, n.y], [n.x + n.w - f, n.y + f], [n.x + n.w, n.y + f]], `${key}f`), { stroke: ink, width: 1.2, step: s });
    } else {
      nodeSvg += ctx.path(p.boxFill(n.x, n.y, n.w, n.h), { fill, anim: "pop", step: s });
      nodeSvg += ctx.path(p.box(n.x, n.y, n.w, n.h, key), { stroke: ink, width: sw, step: s });
    }
    if (tone !== "graphite" && tone !== "highlight") {
      const mx = shape === "diamond" ? cx(n) + n.w / 4 : n.x + n.w - 17, my = shape === "diamond" ? n.y + n.h / 4 - 10 : n.y + 5 + n.ry;
      nodeSvg += ctx.toneMark(tone, mx, my, s);
    }
    const st = ctx.step();
    const textTop = n.y + (n.h - n.textH) / 2 + (shape === "db" ? n.ry * 0.6 : 0);
    const tx = cx(n) - (tone !== "graphite" && tone !== "highlight" && shape !== "diamond" ? 5 : 0);
    nodeSvg += ctx.lines(tx, textTop, n.lines, { font: "hand", size: LABEL, fill: tone === "highlight" ? GRAPHITE : ink, anchor: "middle", step: st }).svg;
    if (n.sub.length) {
      const subTop = textTop + n.lines.length * lineHeight(LABEL, "hand") + 3;
      nodeSvg += ctx.lines(tx, subTop, n.sub, { font: "text", size: SUB, fill: MUTED, anchor: "middle", step: st }).svg;
    }
  };

  const drawn = new Set<number>();
  const edgeDone = new Set<number>();
  boxes.forEach((n, i) => {
    edges.forEach((e, ei) => {
      if (!edgeDone.has(ei) && byId.get(e.to) === i && drawn.has(byId.get(e.from)!)) { drawEdge(e, ei); edgeDone.add(ei); }
    });
    drawNode(n);
    drawn.add(i);
    edges.forEach((e, ei) => {
      if (!edgeDone.has(ei) && byId.get(e.from) === i && drawn.has(byId.get(e.to)!)) { drawEdge(e, ei); edgeDone.add(ei); }
    });
  });
  const extraRight = dir === "right" && edges.some((e) => boxes[byId.get(e.to)!].band > boxes[byId.get(e.from)!].band + 1) ? 34 : 0;
  return { svg: edgeSvg + nodeSvg, w: Math.ceil(Math.max(W, rightAll + PAD + extraRight, labelRight)), h: Math.ceil(Math.max(Math.max(H, bottomAll + PAD) + extraBottom, labelBottom)) };
}
