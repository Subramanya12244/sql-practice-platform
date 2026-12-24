/**
 * Entity-relationship diagram from real tables. Each table is a hand-drawn card: name in handwriting, columns in mono with
 * PK (bold + underlined name) and FK (italic, "FK" tag) markers. Cardinality is drawn ONLY where a foreign key proves it:
 * crow's foot (many) at the FK side, a double bar (exactly one) at the referenced side. A relation without FK proof is a
 * plain dashed connector, no cardinality marks. `columns: "keys"` keeps key columns and counts the rest ("+ 4 more columns").
 * `focus` draws the named tables in full ink with a tinted header; the rest lighter (text stays at ≥ 4.5:1).
 */
import type { ErBlock, ErColumn, ErRelation, ErTable } from "../types";
import { INK } from "../ink";
import { f1, type Pt } from "../sketch";
import { Ctx, FAINT, GRAPHITE, MUTED, SHEET, lineHeight, baseline, md } from "./core";
import type { Drawn } from "./grid";

const NAME = 16, COL = 12, TYPE = 10.5, HEAD = 30, ROW = 19, PADX = 8, MARK = 22, GAPX = 64, GAPY = 40, PAD = 8;
const LIGHT = "#8d8f97";

type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inBox = (q: Pt, b: Box) => q[0] > b.x && q[0] < b.x + b.w && q[1] > b.y && q[1] < b.y + b.h;
const cubic = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
/** Relationship labels: hand text on a paper patch, rx 2.5 (the registry test finds ER label patches by it). */
export const ER_LABEL_RX = 2.5;

interface Card { t: ErTable; cols: ErColumn[]; hidden: number; w: number; h: number; x: number; y: number; rowY: Map<string, number>; split: boolean; focus: boolean; gc: number; gr: number }

export interface ProvenRelation { rel: ErRelation; manySide: "from" | "to" | null }
/** Which side of a relation is "many", proven by an FK in the table data; null when no FK proves it. */
export function proveRelation(b: ErBlock, rel: ErRelation): ProvenRelation {
  const col = (t: string, c: string) => b.tables.find((x) => x.name === t)?.columns.find((x) => x.name === c);
  const f = col(rel.from.table, rel.from.column), t = col(rel.to.table, rel.to.column);
  if (f?.fk && f.fk.table === rel.to.table && f.fk.column === rel.to.column) return { rel, manySide: "from" };
  if (t?.fk && t.fk.table === rel.from.table && t.fk.column === rel.from.column) return { rel, manySide: "to" };
  return { rel, manySide: null };
}

export function erTitle(b: ErBlock): string {
  const rels = b.relations.map((r) => {
    const pr = proveRelation(b, r);
    const many = pr.manySide === "from" ? r.from : pr.manySide === "to" ? r.to : null;
    const one = pr.manySide === "from" ? r.to : pr.manySide === "to" ? r.from : null;
    return many && one ? `many ${many.table} rows to one ${one.table} (${many.table}.${many.column} references ${one.table}.${one.column})` : `${r.from.table}.${r.from.column} relates to ${r.to.table}.${r.to.column}`;
  });
  return `Entity-relationship diagram: tables ${b.tables.map((t) => t.name).join(", ")}.${rels.length ? ` ${rels.join("; ")}.` : ""}`;
}

export function drawEr(ctx: Ctx, b: ErBlock, maxW: number): Drawn {
  const focus = new Set(b.focus ?? []);
  const keysOnly = b.columns === "keys";
  const relKeys = new Set(b.relations.flatMap((r) => [`${r.from.table}.${r.from.column}`, `${r.to.table}.${r.to.column}`]));
  const maxCard = Math.min(300, maxW - 2 * PAD - 44);

  // Order: focus first, then by connection (BFS over relations), then the rest in the given order.
  const adj = new Map<string, string[]>();
  for (const r of b.relations) {
    adj.set(r.from.table, [...(adj.get(r.from.table) ?? []), r.to.table]);
    adj.set(r.to.table, [...(adj.get(r.to.table) ?? []), r.from.table]);
  }
  const names = b.tables.map((t) => t.name);
  const order: string[] = [];
  const queue = [...names.filter((n) => focus.has(n))];
  if (!queue.length && names.length) queue.push([...names].sort((a, c) => (adj.get(c)?.length ?? 0) - (adj.get(a)?.length ?? 0))[0]);
  const seen = new Set<string>();
  const visit = () => {
    while (queue.length) {
      const n = queue.shift()!;
      if (seen.has(n) || !names.includes(n)) continue;
      seen.add(n); order.push(n);
      for (const m of adj.get(n) ?? []) if (!seen.has(m)) queue.push(m);
    }
  };
  visit();
  for (const n of names) if (!seen.has(n)) { queue.push(n); visit(); }

  const cards: Card[] = order.map((name) => {
    const t = b.tables.find((x) => x.name === name)!;
    const cols = keysOnly ? t.columns.filter((c) => c.pk || c.fk || relKeys.has(`${name}.${c.name}`)) : t.columns;
    const nameW = ctx.measure(name, NAME, "hand", true) + 2 * PADX + 4;
    const colW = Math.max(0, ...cols.map((c) => MARK + ctx.measure(c.name, COL, "mono", !!c.pk) + 12 + ctx.measure(c.type, TYPE, "mono") + PADX));
    const want = Math.max(170, nameW, colW);
    const split = want > maxCard; // type moves under the name when a row does not fit
    const w = Math.min(maxCard, want);
    return { t, cols, hidden: t.columns.length - cols.length, w: Math.ceil(w), h: 0, x: 0, y: 0, rowY: new Map(), split, focus: focus.has(name), gc: 0, gr: 0 };
  });
  // Row heights (wrapped names when even the split layout is too narrow).
  const rowLines = (c: Card, col: ErColumn) => {
    const nameLines = ctx.wrap(col.name, c.w - MARK - PADX, COL, "mono", !!col.pk);
    const typeLines = c.split ? ctx.wrap(col.type, c.w - MARK - PADX, TYPE, "mono") : [col.type];
    return { nameLines, typeLines };
  };
  for (const c of cards) {
    const nameLines = ctx.wrap(c.t.name, c.w - 2 * PADX, NAME, "hand", true);
    let h = Math.max(HEAD, nameLines.length * lineHeight(NAME, "hand") + 10);
    for (const col of c.cols) {
      const { nameLines: nl, typeLines: tl } = rowLines(c, col);
      const rh = c.split ? Math.max(ROW, nl.length * lineHeight(COL, "mono") + tl.length * lineHeight(TYPE, "mono") + 6) : Math.max(ROW, nl.length * lineHeight(COL, "mono") + 5);
      c.rowY.set(col.name, h + rh / 2);
      h += rh;
    }
    if (c.hidden) h += ROW;
    c.h = Math.ceil(h + 6);
  }

  // Grid placement.
  const cardW = Math.max(...cards.map((c) => c.w), 0);
  // The gap between card columns fits the widest relationship label, so a label between two cards never covers either.
  const labelW = (r: ErRelation) => (r.label ? ctx.measure(md(r.label), 12, "hand") + 8 : 0);
  const gapX = Math.max(GAPX, ...b.relations.map((r) => labelW(r) + 16));
  const perRow = Math.max(1, Math.min(cards.length, Math.floor((maxW - 2 * PAD + gapX) / (cardW + gapX))));
  const nRows = Math.ceil(cards.length / perRow);
  // A hub with two neighbours goes in the middle of the first row, so neither link has to pass behind a card.
  const linked = (x: string, y: string) => (adj.get(x) ?? []).includes(y);
  if (perRow >= 3 && cards.length >= 3 && linked(cards[0].t.name, cards[1].t.name) && linked(cards[0].t.name, cards[2].t.name)) {
    [cards[0], cards[1]] = [cards[1], cards[0]];
  }
  const gcOf = new Map(cards.map((c, i) => [c.t.name, i % perRow]));
  const loops = b.relations.filter((r) => gcOf.has(r.from.table) && gcOf.get(r.from.table) === gcOf.get(r.to.table));
  // A loop leaves the card's right edge and bends 34 px out; its label sits just beyond the bend.
  const loopRoom = loops.length ? Math.max(44, ...loops.map((r) => (r.label ? 30 + labelW(r) + 4 : 0))) : 0;
  const colWs = Array.from({ length: perRow }, (_, i) => Math.max(0, ...cards.filter((_, k) => k % perRow === i).map((c) => c.w)));
  const gridW = colWs.reduce((a, w) => a + w, 0) + (perRow - 1) * gapX;
  const W = Math.max(gridW + 2 * PAD, Math.min(maxW, gridW + 2 * PAD + loopRoom));
  const x0 = PAD;
  const rowBottom = new Map<number, number>();
  let y = PAD;
  for (let r = 0; r < nRows; r++) {
    const row = cards.slice(r * perRow, r * perRow + perRow);
    let x = x0;
    row.forEach((c, i) => { c.x = x; c.y = y; c.gc = i; c.gr = r; x += colWs[i] + gapX; });
    rowBottom.set(r, y + Math.max(...row.map((c) => c.h)));
    y += Math.max(...row.map((c) => c.h)) + GAPY;
  }
  // Room under the last row when a connector passes beneath it.
  const under = b.relations.some((r) => {
    const A = cards.find((c) => c.t.name === r.from.table), B = cards.find((c) => c.t.name === r.to.table);
    return !!A && !!B && A.gr === nRows - 1 && B.gr === nRows - 1 && Math.abs(A.gc - B.gc) > 1;
  });
  const H = y - GAPY + PAD + 4 + (under ? 40 : 0);

  const p = ctx.pen;
  let linksSvg = "", cardSvg = "";
  const drawnCards = new Set<string>();
  const drawnRels = new Set<number>();
  const byName = new Map(cards.map((c) => [c.t.name, c]));
  // Every connector's sampled points (curve + end marks), and the labels to place once all connectors are known.
  const traces: { ri: number; pts: Pt[] }[] = [];
  const pending: { ri: number; text: string; curve: [Pt, Pt, Pt, Pt]; s: number }[] = [];

  const drawRel = (ri: number) => {
    const rel = b.relations[ri];
    const A = byName.get(rel.from.table), B = byName.get(rel.to.table);
    if (!A || !B) return;
    const pr = proveRelation(b, rel);
    const ay = A.y + (A.rowY.get(rel.from.column) ?? HEAD / 2), by = B.y + (B.rowY.get(rel.to.column) ?? HEAD / 2);
    const active = !focus.size || A.focus || B.focus;
    const ink = active ? GRAPHITE : LIGHT;
    const s = ctx.step();
    // Ports, control points and the outward unit vector at each end (u0 at A, u1 at B).
    let p0: Pt, p1: Pt, c1: Pt, c2: Pt, u0: Pt, u1: Pt;
    if (A === B || A.gc === B.gc) {
      p0 = [A.x + A.w, ay]; p1 = [B.x + B.w, by]; u0 = [1, 0]; u1 = [1, 0];
      const out = Math.max(A.x + A.w, B.x + B.w) + 34;
      c1 = [out, ay]; c2 = [out, by];
    } else if (A.gr === B.gr && Math.abs(A.gc - B.gc) > 1) {
      // Same row with cards in between: leave from the bottoms and pass under the row.
      const low = rowBottom.get(A.gr)! + 30;
      p0 = [A.x + A.w * 0.5, A.y + A.h]; p1 = [B.x + B.w * 0.5, B.y + B.h]; u0 = [0, 1]; u1 = [0, 1];
      c1 = [p0[0], low]; c2 = [p1[0], low];
    } else {
      const rightward = B.x > A.x;
      p0 = rightward ? [A.x + A.w, ay] : [A.x, ay]; p1 = rightward ? [B.x, by] : [B.x + B.w, by];
      u0 = [rightward ? 1 : -1, 0]; u1 = [rightward ? -1 : 1, 0];
      const dx = Math.abs(p1[0] - p0[0]);
      c1 = [p0[0] + u0[0] * Math.max(30, dx * 0.45), ay]; c2 = [p1[0] + u1[0] * Math.max(30, dx * 0.45), by];
    }
    const along = (q: Pt, u: Pt, k: number): Pt => [q[0] + u[0] * k, q[1] + u[1] * k];
    // Leave room for the end marks.
    const q0 = along(p0, u0, 14), q1 = along(p1, u1, 14);
    linksSvg += ctx.path(p.bezier(q0, c1, c2, q1, `rel${ri}`), { stroke: ink, width: 1.5, dash: pr.manySide ? null : "6 5", step: s });
    linksSvg += ctx.path(p.line(p0[0], p0[1], q0[0], q0[1], { key: `ra${ri}` }), { stroke: ink, width: 1.5, step: s });
    linksSvg += ctx.path(p.line(p1[0], p1[1], q1[0], q1[1], { key: `rb${ri}` }), { stroke: ink, width: 1.5, step: s });
    if (pr.manySide) {
      const many = pr.manySide === "from" ? { p: p0, u: u0 } : { p: p1, u: u1 };
      const one = pr.manySide === "from" ? { p: p1, u: u1 } : { p: p0, u: u0 };
      // Crow's foot: three prongs opening towards the table.
      const perp = (u: Pt): Pt => [-u[1], u[0]];
      const foot = along(many.p, many.u, 11), n = perp(many.u);
      const a = along(many.p, n, 6), c = along(many.p, n, -6);
      linksSvg += ctx.path(`M${f1(foot[0])} ${f1(foot[1])} L${f1(a[0])} ${f1(a[1])} M${f1(foot[0])} ${f1(foot[1])} L${f1(many.p[0])} ${f1(many.p[1])} M${f1(foot[0])} ${f1(foot[1])} L${f1(c[0])} ${f1(c[1])}`, { stroke: ink, width: 1.5, step: s });
      // Exactly one: two bars across the line.
      const m = perp(one.u);
      for (const k of [5, 9]) {
        const at = along(one.p, one.u, k);
        const e1 = along(at, m, 5), e2 = along(at, m, -5);
        linksSvg += ctx.path(p.line(e1[0], e1[1], e2[0], e2[1], { key: `b${ri}-${k}` }), { stroke: ink, width: 1.5, step: s });
      }
    }
    const pts: Pt[] = [p0, p1];
    for (let k = 0; k <= 32; k++) pts.push(cubic(q0, c1, c2, q1, k / 32));
    for (const [q, u] of [[p0, u0], [p1, u1]] as [Pt, Pt][]) for (const k of [0, 4, 8, 12]) for (const side of [-6, 0, 6]) pts.push([q[0] + u[0] * k - u[1] * side, q[1] + u[1] * k + u[0] * side]);
    traces.push({ ri, pts });
    if (rel.label) pending.push({ ri, text: md(rel.label), curve: [q0, c1, c2, q1], s });
  };

  for (const c of cards) {
    const strong = !focus.size || c.focus;
    const ink = strong ? GRAPHITE : LIGHT;
    const s = ctx.step();
    const nameLines = ctx.wrap(c.t.name, c.w - 2 * PADX, NAME, "hand", true);
    const headH = Math.max(HEAD, nameLines.length * lineHeight(NAME, "hand") + 10);
    // Cards are opaque paper: a connector that has to pass behind a card disappears under it instead of crossing its text.
    cardSvg += ctx.path(p.boxFill(c.x, c.y, c.w, c.h), { fill: SHEET, anim: "pop", step: s });
    if (c.focus) cardSvg += ctx.path(p.boxFill(c.x, c.y, c.w, headH), { fill: INK.definition.wash, step: s });
    cardSvg += ctx.path(p.box(c.x, c.y, c.w, c.h, `card-${c.t.name}`), { stroke: ink, width: strong ? 1.8 : 1.3, step: s });
    cardSvg += ctx.path(p.line(c.x, c.y + headH, c.x + c.w, c.y + headH, { key: `hd-${c.t.name}` }), { stroke: ink, width: 1.2, step: s });
    const st = ctx.step();
    cardSvg += ctx.lines(c.x + PADX, c.y + (headH - nameLines.length * lineHeight(NAME, "hand")) / 2, nameLines, { font: "hand", size: NAME, bold: true, fill: strong ? GRAPHITE : MUTED, step: st }).svg;
    const sc = ctx.step();
    let ry = c.y + headH;
    c.cols.forEach((col, i) => {
      const { nameLines: nl, typeLines: tl } = rowLines(c, col);
      const rh = c.split ? Math.max(ROW, nl.length * lineHeight(COL, "mono") + tl.length * lineHeight(TYPE, "mono") + 6) : Math.max(ROW, nl.length * lineHeight(COL, "mono") + 5);
      const top = ry + 3;
      const fill = strong ? GRAPHITE : MUTED;
      if (col.pk) cardSvg += ctx.text(c.x + 5, top + baseline(9, "text") + 1, "PK", { font: "text", size: 9, bold: true, fill, step: sc });
      else if (col.fk) cardSvg += ctx.text(c.x + 5, top + baseline(9, "text") + 1, "FK", { font: "text", size: 9, italic: true, fill, step: sc });
      cardSvg += ctx.lines(c.x + MARK, top, nl, { font: "mono", size: COL, bold: !!col.pk, italic: !!col.fk && !col.pk, fill, step: sc }).svg;
      if (col.pk) {
        const uw = Math.min(c.w - MARK - PADX, ctx.measure(nl[0], COL, "mono", true));
        cardSvg += ctx.path(p.underline(c.x + MARK, c.x + MARK + uw, top + lineHeight(COL, "mono") - 1, `pk-${c.t.name}-${i}`), { stroke: fill, width: 1, step: sc });
      }
      if (c.split) cardSvg += ctx.lines(c.x + MARK, top + nl.length * lineHeight(COL, "mono"), tl, { font: "mono", size: TYPE, fill: MUTED, step: sc }).svg;
      else cardSvg += ctx.text(c.x + c.w - PADX, top + baseline(TYPE, "mono") + 1.5, col.type, { font: "mono", size: TYPE, fill: MUTED, anchor: "end", step: sc });
      if (i < c.cols.length - 1 || c.hidden) cardSvg += ctx.path(p.line(c.x + 4, ry + rh, c.x + c.w - 4, ry + rh, { key: `rl-${c.t.name}-${i}` }), { stroke: FAINT, width: 0.8, step: sc });
      ry += rh;
    });
    if (c.hidden) {
      cardSvg += ctx.text(c.x + MARK, ry + 14, `+ ${c.hidden} more column${c.hidden === 1 ? "" : "s"}`, { font: "hand", size: 12, fill: MUTED, step: sc });
    }
    drawnCards.add(c.t.name);
    b.relations.forEach((r, ri) => {
      if (!drawnRels.has(ri) && drawnCards.has(r.from.table) && drawnCards.has(r.to.table)) { drawnRels.add(ri); drawRel(ri); }
    });
  }

  // Labels go last, above the cards, each at the spot along its own connector that covers the fewest cards, other labels,
  // other connectors and end marks (a paper patch hides whatever line is left under it, so text never overprints a line).
  let labelSvg = "";
  const placed: Box[] = [];
  const cardBoxes: Box[] = cards.map((c) => ({ x: c.x - 2, y: c.y - 2, w: c.w + 4, h: c.h + 4 }));
  const lh = lineHeight(12, "hand") + 2;
  for (const L of pending) {
    const lw = ctx.measure(L.text, 12, "hand") + 8;
    let best: Box | null = null, bestScore = Infinity;
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      for (const [dx, dy] of [[0, -lh / 2 - 3], [0, lh / 2 + 3], [0, 0], [lw / 2 + 4, 0], [-lw / 2 - 4, 0]]) {
        const [cx, cy] = cubic(...L.curve, t);
        const box: Box = { x: Math.min(Math.max(1, cx + dx - lw / 2), W - lw - 1), y: Math.min(Math.max(1, cy + dy - lh / 2), H - lh - 1), w: lw, h: lh };
        let score = Math.abs(t - 0.5) * 0.2 + (dy === 0 ? 0.3 : 0) + (dx ? 0.2 : 0);
        score += 20 * cardBoxes.filter((c) => hits(box, c)).length + 20 * placed.filter((q) => hits(box, q)).length;
        for (const tr of traces) score += tr.pts.filter((q) => inBox(q, box)).length * (tr.ri === L.ri ? 0.05 : 2);
        if (score < bestScore) { best = box; bestScore = score; }
      }
    }
    // No clean spot (a phone-width diagram with no room beside a card): leave the label out rather than cover a card or another
    // label. The FK column is still marked on the card where the connector attaches, and the SVG title names the relation.
    if (bestScore >= 20) continue;
    placed.push(best!);
    labelSvg += ctx.rect(best!.x, best!.y, best!.w, best!.h, SHEET, { step: L.s, rx: ER_LABEL_RX });
    labelSvg += ctx.text(best!.x + best!.w / 2, best!.y + 1 + baseline(12, "hand"), L.text, { font: "hand", size: 12, fill: MUTED, anchor: "middle", step: L.s });
  }
  return { svg: linksSvg + cardSvg + labelSvg, w: Math.ceil(W), h: Math.ceil(H) };
}
