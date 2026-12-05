/**
 * Small hand-drawn sketches (DoodleName). Drawn on a 120×96 canvas with the sketch pen: a soft wash shape first, then the
 * outline strokes, then details. Simple and generic on purpose: no logos, no brand marks.
 */
import type { DoodleName, Tone } from "../types";
import { INK } from "../ink";
import { f1, type Pt } from "../sketch";
import { Ctx, GRAPHITE } from "./core";
import type { Drawn } from "./grid";

export const DOODLE_NAMES: readonly DoodleName[] = [
  "database", "table", "key", "link", "magnifier", "lightbulb", "warning", "check", "cross", "funnel", "gear", "clock",
  "arrow-loop", "stack", "array", "dataframe", "pipeline", "chart", "pencil", "star",
];
const DOODLE_WORDS: Record<DoodleName, string> = {
  database: "a database cylinder", table: "a table grid", key: "a key", link: "two chain links", magnifier: "a magnifying glass",
  lightbulb: "a light bulb", warning: "a warning triangle", check: "a tick in a box", cross: "a cross in a box", funnel: "a filter funnel",
  gear: "a gear", clock: "a clock", "arrow-loop": "a looping arrow", stack: "a stack of layers", array: "an array of cells",
  dataframe: "a small DataFrame", pipeline: "a three-stage pipeline", chart: "a bar chart", pencil: "a pencil", star: "a star",
};
export const doodleTitle = (name: DoodleName) => `Sketch of ${DOODLE_WORDS[name] ?? name}.`;

function starFill(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${f1(cx + Math.cos(a) * k)} ${f1(cy + Math.sin(a) * k)}`);
  }
  return `M${pts.join(" L")} Z`;
}

export const DOODLE_W = 120, DOODLE_H = 96;

export function drawDoodle(ctx: Ctx, name: DoodleName, tone?: Tone): Drawn {
  const t = tone && tone !== "graphite" ? tone : null;
  const ink = t && t !== "highlight" ? INK[t].ink : GRAPHITE;
  const wash = t ? INK[t].wash : INK.highlight.wash;
  const p = ctx.pen;
  const S = (d: string, w = 2) => ctx.path(d, { stroke: ink, width: w, step: ctx.cur });
  const F = (d: string, fill = wash) => ctx.path(d, { fill, anim: "fade", step: ctx.cur });
  const L = (x1: number, y1: number, x2: number, y2: number, w = 2) => S(p.line(x1, y1, x2, y2), w);
  const poly = (pts: Pt[], w = 2) => S(p.polyline(pts), w);
  let s = "";
  ctx.step();
  switch (name) {
    case "database":
      s += F(p.cylinderFill(34, 14, 52, 68));
      s += S(p.cylinder(34, 14, 52, 68, "db"));
      s += S(p.bezier([34, 40], [40, 47], [80, 47], [86, 40]), 1.5) + S(p.bezier([34, 60], [40, 67], [80, 67], [86, 60]), 1.5);
      break;
    case "table":
      s += F(p.boxFill(22, 18, 76, 16));
      s += S(p.box(22, 18, 76, 60));
      s += L(22, 34, 98, 34, 1.6) + L(22, 48, 98, 48, 1.1) + L(22, 63, 98, 63, 1.1) + L(48, 18, 48, 78, 1.1) + L(73, 18, 73, 78, 1.1);
      break;
    case "key":
      s += F(p.ellipseFill(36, 48, 16, 16));
      s += S(p.ellipse(36, 48, 16, 16)) + S(p.ellipse(36, 48, 5, 5), 1.5);
      s += poly([[52, 48], [98, 48]]) + poly([[86, 48], [86, 60]]) + poly([[96, 48], [96, 57]]);
      break;
    case "link":
      s += S(p.roundedBox(14, 28, 58, 26, 13), 2.4) + S(p.roundedBox(48, 42, 58, 26, 13), 2.4);
      break;
    case "magnifier":
      s += F(p.ellipseFill(50, 42, 22, 22), "#eef5fc");
      s += S(p.ellipse(50, 42, 22, 22), 2.2);
      s += S(`M42 30 Q46 27 52 28`, 1.4);
      s += L(66, 58, 90, 82, 4);
      break;
    case "lightbulb":
      s += F(p.ellipseFill(60, 38, 22, 24));
      s += S(`M46 56 C34 46 34 18 60 14 C86 18 86 46 74 56 L72 66 L48 66 Z`);
      s += L(48, 72, 72, 72, 1.8) + L(50, 78, 70, 78, 1.8) + S(`M54 66 L56 48 L60 54 L64 48 L66 66`, 1.3);
      s += L(60, 4, 60, 8, 1.4) + L(92, 26, 98, 23, 1.4) + L(28, 26, 22, 23, 1.4);
      break;
    case "warning":
      s += F(`M60 12 L102 84 L18 84 Z`, INK.warning.wash);
      s += S(p.polyline([[60, 12], [102, 84], [18, 84], [60, 12]]), 2.2);
      s += L(60, 36, 60, 62, 3) + S(p.ellipse(60, 73, 2, 2), 2.5);
      break;
    case "check":
      s += S(p.box(30, 20, 56, 56));
      s += ctx.path(p.check(36, 24, 52), { stroke: t ? ink : INK.result.ink, width: 3.2, step: ctx.cur });
      break;
    case "cross":
      s += S(p.box(30, 20, 56, 56));
      s += ctx.path(p.cross(40, 30, 36), { stroke: t ? ink : INK.warning.ink, width: 3, step: ctx.cur });
      break;
    case "funnel":
      s += F(`M18 16 L102 16 L68 52 L68 82 L52 74 L52 52 Z`);
      s += S(p.polyline([[18, 16], [102, 16], [68, 52], [68, 82], [52, 74], [52, 52], [18, 16]]));
      s += S(p.ellipse(60, 16, 42, 5), 1.4);
      break;
    case "gear": {
      const pts: Pt[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i * Math.PI) / 8;
        const r = i % 2 === 0 ? 34 : 27;
        pts.push([60 + Math.cos(a) * r, 48 + Math.sin(a) * r]);
      }
      s += F(p.ellipseFill(60, 48, 28, 28));
      s += S(p.curve(pts));
      s += S(p.ellipse(60, 48, 10, 10), 1.8);
      break;
    }
    case "clock":
      s += F(p.ellipseFill(60, 48, 34, 34));
      s += S(p.ellipse(60, 48, 34, 34), 2.2);
      s += L(60, 48, 60, 26, 2.4) + L(60, 48, 76, 56, 2.4);
      for (const a of [0, 90, 180, 270]) {
        const r = (a * Math.PI) / 180;
        s += L(60 + Math.cos(r) * 28, 48 + Math.sin(r) * 28, 60 + Math.cos(r) * 32, 48 + Math.sin(r) * 32, 1.5);
      }
      break;
    case "arrow-loop": {
      const pts: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = -Math.PI * 0.35 + (i * Math.PI * 1.6) / 12;
        pts.push([60 + Math.cos(a) * 30, 48 + Math.sin(a) * 26]);
      }
      s += S(p.curve(pts), 2.4);
      const end = pts[pts.length - 1], prev = pts[pts.length - 2];
      s += S(p.head(end, Math.atan2(end[1] - prev[1], end[0] - prev[0]), 11), 2.4);
      break;
    }
    case "stack":
      for (const [i, y] of [62, 46, 30].entries()) {
        s += F(`M20 ${y} L60 ${y - 14} L100 ${y} L60 ${y + 14} Z`, i === 2 ? wash : "#fffefb");
        s += S(p.polyline([[20, y], [60, y - 14], [100, y], [60, y + 14], [20, y]]), 1.8);
      }
      break;
    case "array":
      s += F(p.boxFill(16, 34, 22, 26));
      for (let i = 0; i < 4; i++) s += S(p.box(16 + i * 22, 34, 22, 26), 1.6);
      s += S(`M12 30 L8 30 L8 64 L12 64`, 1.6) + S(`M108 30 L112 30 L112 64 L108 64`, 1.6);
      s += ctx.text(27, 76, "0", { font: "mono", size: 9, step: ctx.cur }) + ctx.text(93, 76, "3", { font: "mono", size: 9, step: ctx.cur });
      break;
    case "dataframe":
      s += F(p.boxFill(16, 20, 88, 14), INK.graphite.wash);
      s += F(p.boxFill(16, 34, 18, 46), INK.graphite.wash);
      s += S(p.box(16, 20, 88, 60));
      s += L(16, 34, 104, 34, 1.6) + L(34, 20, 34, 80, 1.6) + L(31, 20, 31, 80, 1) + L(16, 49, 104, 49, 1) + L(16, 64, 104, 64, 1) + L(69, 20, 69, 80, 1);
      break;
    case "pipeline":
      s += F(p.boxFill(6, 36, 26, 24)) + S(p.box(6, 36, 26, 24)) + S(p.box(47, 36, 26, 24)) + S(p.box(88, 36, 26, 24));
      s += S(p.arrow(33, 48, 45, 48, { head: 6 }), 1.6) + S(p.arrow(74, 48, 86, 48, { head: 6 }), 1.6);
      break;
    case "chart":
      s += poly([[18, 12], [18, 82], [106, 82]]);
      s += F(p.boxFill(30, 52, 14, 30)) + S(p.box(30, 52, 14, 30), 1.6);
      s += F(p.boxFill(54, 34, 14, 48)) + S(p.box(54, 34, 14, 48), 1.6);
      s += F(p.boxFill(78, 22, 14, 60)) + S(p.box(78, 22, 14, 60), 1.6);
      break;
    case "pencil":
      s += F(`M30 76 L86 20 L98 32 L42 88 Z`);
      s += S(p.polyline([[30, 76], [86, 20], [98, 32], [42, 88], [30, 76]]));
      s += S(p.polyline([[30, 76], [24, 94], [42, 88]]), 1.8) + L(78, 28, 90, 40, 1.4);
      break;
    case "star":
      s += F(starFill(60, 50, 36));
      s += S(p.star(60, 50, 36), 2.2);
      break;
  }
  return { svg: s, w: DOODLE_W, h: DOODLE_H };
}
