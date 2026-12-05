/**
 * Geometry checks for rendered Visual Notes diagrams (Agent A test helper, not a test file):
 *   - every <text> run lies inside the SVG canvas (approximate advance widths of the real fonts);
 *   - in flowcharts, no edge label (the paper patch behind it) overlaps a node shape.
 * Returns human-readable problems; an empty list means the diagram passed.
 */
import { textWidth, type FontKind, type Target } from "../site/lib/vnotes/diagrams/core";

const fontKind = (family: string): FontKind => (family.includes("Hand") ? "hand" : family.includes("Mono") ? "mono" : "text");

function offset(el: Element): [number, number] {
  let x = 0, y = 0;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(p.getAttribute("transform") ?? "");
    if (m) { x += +m[1]; y += +m[2]; }
  }
  return [x, y];
}

export interface Box { x: number; y: number; w: number; h: number }

/** Bounding box of an absolute-command path (M L C Q A Z), end points and control points included. */
export function pathBox(d: string): Box | null {
  const toks = d.match(/[MLCQAZ]|-?\d+(?:\.\d+)?/g) ?? [];
  const xs: number[] = [], ys: number[] = [];
  let cmd = "";
  for (let i = 0; i < toks.length;) {
    if (/[MLCQAZ]/.test(toks[i])) { cmd = toks[i++]; continue; }
    if (cmd === "A") { xs.push(+toks[i + 5]); ys.push(+toks[i + 6]); i += 7; continue; }
    xs.push(+toks[i]); ys.push(+toks[i + 1]); i += 2;
  }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
const overlap = (a: Box, b: Box, inset = 1.5) =>
  a.x < b.x + b.w - inset && a.x + a.w > b.x + inset && a.y < b.y + b.h - inset && a.y + a.h > b.y + inset;

export function svgProblems(svg: string, target: Target, label: string): string[] {
  const out: string[] = [];
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) return [`${label}: not well-formed`];
  const root = doc.documentElement;
  const W = +root.getAttribute("width")!, H = +root.getAttribute("height")!;
  // Geometry only: cell text may legitimately read "NaN" (pandas).
  if (/\s(?:x|y|d|width|height|transform|viewBox|font-size|stroke-width)="[^"]*(?:NaN|undefined|Infinity)/.test(svg)) out.push(`${label}: NaN/undefined in geometry`);
  for (const t of [...root.querySelectorAll("text")]) {
    const [ox, oy] = offset(t);
    const size = +t.getAttribute("font-size")!;
    const w = textWidth(t.textContent ?? "", size, fontKind(t.getAttribute("font-family")!), target, t.getAttribute("font-weight") === "bold");
    const x = +t.getAttribute("x")! + ox, y = +t.getAttribute("y")! + oy;
    const anchor = t.getAttribute("text-anchor") ?? "start";
    const left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    if (left < -1 || left + w > W + 1 || y - size < -2 || y > H + 1) out.push(`${label}: text "${t.textContent}" outside the ${W}×${H} canvas (x ${left.toFixed(1)}..${(left + w).toFixed(1)}, y ${y})`);
  }
  return out;
}

/** Flowcharts: node shapes are the filled "pop" paths; edge labels sit on paper patches (<rect rx="3">). */
export function flowLabelProblems(svg: string, label: string): string[] {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  const [ox, oy] = (() => { const g = root.querySelector("g[transform]"); const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g?.getAttribute("transform") ?? ""); return m ? [+m[1], +m[2]] : [0, 0]; })();
  const nodes = [...root.querySelectorAll('path[data-vn-anim="pop"]')].map((p) => pathBox(p.getAttribute("d")!)).filter((b): b is Box => !!b);
  const out: string[] = [];
  for (const r of [...root.querySelectorAll('rect[rx="3"]')]) {
    const b = { x: +r.getAttribute("x")!, y: +r.getAttribute("y")!, w: +r.getAttribute("width")!, h: +r.getAttribute("height")! };
    const text = r.nextElementSibling?.textContent ?? "";
    if (nodes.some((n) => overlap(b, n))) out.push(`${label}: edge label "${text}" overlaps a node`);
    const W = +root.getAttribute("width")!, H = +root.getAttribute("height")!;
    if (b.x + ox < -1 || b.x + b.w + ox > W + 1 || b.y + oy < -1 || b.y + b.h + oy > H + 1) out.push(`${label}: edge label "${text}" outside the canvas`);
  }
  return out;
}

/** ER relationship labels (paper patches with rx 2.5): never on a table card, never on another label, inside the canvas. */
export function erLabelProblems(svg: string, label: string): string[] {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  const [ox, oy] = (() => { const g = root.querySelector("g[transform]"); const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g?.getAttribute("transform") ?? ""); return m ? [+m[1], +m[2]] : [0, 0]; })();
  const cards = [...root.querySelectorAll('path[data-vn-anim="pop"]')].map((p) => pathBox(p.getAttribute("d")!)).filter((b): b is Box => !!b);
  const W = +root.getAttribute("width")!, H = +root.getAttribute("height")!;
  const out: string[] = [];
  const boxes: { b: Box; text: string }[] = [];
  for (const r of [...root.querySelectorAll('rect[rx="2.5"]')]) {
    const b = { x: +r.getAttribute("x")!, y: +r.getAttribute("y")!, w: +r.getAttribute("width")!, h: +r.getAttribute("height")! };
    const text = r.nextElementSibling?.textContent ?? "";
    if (cards.some((n) => overlap(b, n))) out.push(`${label}: relationship label "${text}" overlaps a table card`);
    if (boxes.some((o) => overlap(b, o.b))) out.push(`${label}: relationship label "${text}" overlaps another label`);
    if (b.x + ox < -1 || b.x + b.w + ox > W + 1 || b.y + oy < -1 || b.y + b.h + oy > H + 1) out.push(`${label}: relationship label "${text}" outside the canvas`);
    boxes.push({ b, text });
  }
  return out;
}

