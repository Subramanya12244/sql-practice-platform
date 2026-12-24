/**
 * Mind map. Wide sheets: two-sided (branches split right / left of the centre bubble, curved hand connectors, each branch a
 * hand-written label with an underline and its children hanging off a small spine). Narrow sheets (phones): centre on top and
 * the branches stacked below along a trunk. Children are body text (readable), labels are handwriting.
 */
import type { MindmapBlock } from "../types";
import { INK } from "../ink";
import { type Pt } from "../sketch";
import { Ctx, GRAPHITE, lineHeight, md, plain } from "./core";
import type { Drawn } from "./grid";

const CENTER = 20, BRANCH = 17, CHILD = 13.5, GAP = 18, PAD = 8;

export function mindmapTitle(b: MindmapBlock): string {
  return `Mind map of ${plain(b.center)}: ${b.branches.map((br) => `${plain(br.label)}${br.children?.length ? ` (${br.children.map(plain).join(", ")})` : ""}`).join("; ")}.`;
}

interface Br { label: string[]; children: string[][]; tone: MindmapBlock["branches"][number]["tone"]; h: number; w: number; side: 1 | -1; x: number; y: number; idx: number }

export function drawMindmap(ctx: Ctx, b: MindmapBlock, maxW: number): Drawn {
  const narrow = maxW < 560;
  const cLines = ctx.wrap(md(b.center), narrow ? Math.min(220, maxW - 80) : 150, CENTER, "hand", true);
  const cW = Math.max(...cLines.map((l) => ctx.measure(l, CENTER, "hand", true)));
  const cH = cLines.length * lineHeight(CENTER, "hand");
  const rx = cW / 2 + 26, ry = cH / 2 + 16;
  const p = ctx.pen;

  const sideW = narrow ? maxW - 2 * PAD - 40 : Math.max(120, (maxW - 2 * PAD - 2 * rx - 2 * 46) / 2);
  const mk = (br: MindmapBlock["branches"][number], idx: number): Br => {
    const label = ctx.wrap(md(br.label), sideW, BRANCH, "hand", true);
    const children = (br.children ?? []).map((c) => ctx.wrap(md(c), sideW - 18, CHILD, "text"));
    const lw = Math.max(...label.map((l) => ctx.measure(l, BRANCH, "hand", true)));
    const chW = Math.max(0, ...children.flat().map((l) => ctx.measure(l, CHILD, "text") + 16));
    const h = label.length * lineHeight(BRANCH, "hand") + 6 + children.reduce((a, c) => a + c.length * lineHeight(CHILD, "text") + 4, 0);
    return { label, children, tone: br.tone, h, w: Math.max(lw, chW), side: 1, x: 0, y: 0, idx };
  };
  const brs = b.branches.map(mk);

  let W: number, H: number, ccx: number, ccy: number;
  if (!narrow) {
    const nRight = Math.ceil(brs.length / 2);
    const rightS = brs.slice(0, nRight), leftS = brs.slice(nRight);
    leftS.forEach((x) => (x.side = -1));
    const colH = (s: Br[]) => s.reduce((a, x) => a + x.h, 0) + Math.max(0, s.length - 1) * GAP;
    H = Math.max(colH(rightS), colH(leftS), 2 * ry) + 2 * PAD;
    const leftW = Math.max(0, ...leftS.map((x) => x.w));
    const rightW = Math.max(0, ...rightS.map((x) => x.w));
    W = Math.min(maxW, 2 * PAD + (leftS.length ? leftW + 46 : 0) + 2 * rx + 46 + rightW);
    ccx = PAD + (leftS.length ? leftW + 46 : 0) + rx;
    ccy = H / 2;
    const place = (s: Br[], x: number) => {
      let y = (H - colH(s)) / 2;
      for (const br of s) { br.x = x; br.y = y; y += br.h + GAP; }
    };
    place(rightS, ccx + rx + 46);
    place(leftS, ccx - rx - 46);
  } else {
    W = maxW;
    ccx = PAD + rx; // left, so the trunk grows out of the bubble
    ccy = PAD + ry;
    let y = ccy + ry + 22;
    for (const br of brs) { br.x = PAD + 40; br.y = y; y += br.h + GAP; }
    H = y - GAP + PAD;
  }

  let conn = "", body = "";
  // Centre bubble.
  const s0 = ctx.step();
  body += ctx.path(p.ellipseFill(ccx, ccy, rx, ry), { fill: INK.highlight.wash, anim: "pop", step: s0 });
  body += ctx.path(p.ellipse(ccx, ccy, rx, ry, "center"), { stroke: GRAPHITE, width: 2.2, step: s0 });
  body += ctx.lines(ccx, ccy - cH / 2, cLines, { font: "hand", size: CENTER, bold: true, anchor: "middle", step: ctx.step() }).svg;

  if (narrow && brs.length) {
    const last = brs[brs.length - 1];
    const dx = (PAD + 16 - ccx) / rx;
    const top = ccy + ry * Math.sqrt(Math.max(0, 1 - dx * dx)) - 2;
    conn += ctx.path(p.line(PAD + 16, top, PAD + 16, last.y + lineHeight(BRANCH, "hand") * 0.7, { key: "trunk" }), { stroke: GRAPHITE, width: 2, step: ctx.step() });
  }

  for (const br of brs) {
    const ink = br.tone && br.tone !== "highlight" ? INK[br.tone].ink : GRAPHITE;
    const right = br.side === 1;
    const lh = lineHeight(BRANCH, "hand");
    const labelW = Math.max(...br.label.map((l) => ctx.measure(l, BRANCH, "hand", true)));
    const ax = br.x; // the label edge facing the centre (start for right-side labels, end for left-side ones)
    const anchorY = br.y + lh * 0.72;
    // Connector.
    const sc = ctx.step();
    if (narrow) {
      conn += ctx.path(p.arrowBezier([PAD + 16, anchorY - 10], [PAD + 18, anchorY], [PAD + 26, anchorY], [br.x - 4, anchorY], { head: 6, key: `c${br.idx}` }), { stroke: ink, width: 1.8, step: sc });
    } else {
      const ang = Math.atan2(anchorY - ccy, ax - ccx);
      const start: Pt = [ccx + Math.cos(ang) * rx * 0.98, ccy + Math.sin(ang) * ry * 0.98];
      const end: Pt = [right ? ax - 6 : ax + 6, anchorY + 4];
      const mx = (start[0] + end[0]) / 2;
      conn += ctx.path(p.bezier(start, [mx, start[1]], [mx, end[1]], end, `c${br.idx}`), { stroke: ink, width: 2.1, step: sc });
    }
    // Label + underline.
    const st = ctx.step();
    body += ctx.lines(br.x, br.y, br.label, { font: "hand", size: BRANCH, bold: true, fill: ink, anchor: right ? "start" : "end", step: st }).svg;
    const uy = br.y + br.label.length * lh + 1;
    const ux1 = right ? br.x - 4 : br.x - labelW, ux2 = right ? br.x + labelW + 4 : br.x + 4;
    body += ctx.path(p.underline(ux1, ux2, uy, `u${br.idx}`), { stroke: ink, width: 1.6, step: st });
    if (br.tone && br.tone !== "graphite" && br.tone !== "highlight") body += ctx.toneMark(br.tone, right ? ux2 + 6 : ux1 - 18, br.y + 3, st);
    // Children on a spine.
    if (br.children.length) {
      const sk = ctx.step();
      const spineX = right ? br.x + 6 : br.x - 6;
      let cy = uy + 6;
      const ticks: number[] = [];
      for (const ch of br.children) {
        const tx = right ? br.x + 18 : br.x - 18;
        ticks.push(cy + lineHeight(CHILD, "text") * 0.55);
        body += ctx.lines(tx, cy, ch, { font: "text", size: CHILD, fill: GRAPHITE, anchor: right ? "start" : "end", step: sk }).svg;
        cy += ch.length * lineHeight(CHILD, "text") + 4;
      }
      const lastY = ticks[ticks.length - 1];
      conn += ctx.path(p.line(spineX, uy + 2, spineX, lastY, { key: `s${br.idx}` }), { stroke: ink, width: 1.2, step: sk });
      ticks.forEach((ty, i) => {
        conn += ctx.path(p.line(spineX, ty, right ? spineX + 8 : spineX - 8, ty, { key: `t${br.idx}-${i}` }), { stroke: ink, width: 1.2, step: sk });
      });
    }
  }
  return { svg: conn + body, w: Math.ceil(W), h: Math.ceil(H) };
}
