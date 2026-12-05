/**
 * Visual Notes sketch primitives: deterministic, seeded "hand-drawn" geometry returned as SVG path data (the `d` attribute).
 *
 * - Pure: no DOM, no randomness outside the seeded Rng, so the same seed always gives the same string (SSR, browser, PDF worker).
 * - `roughness` 0 gives exact geometry (straight lines, true ellipses); 1 is the default subtle wobble; values above 1 exaggerate.
 * - Strokes are single open/closed paths so the Player can draw them with `pathLength="1"` + stroke-dashoffset.
 * - Everything is plain M/L/C/Q/A/Z commands with one-decimal numbers: svg-to-pdfkit (PDF) and resvg (PNG) read them as is.
 */
import { Rng } from "./rng";

export { Rng, hashSeed, mulberry32 } from "./rng";

export type Pt = readonly [number, number];

/** One decimal, no "-0", no exponent. */
export const f1 = (v: number): string => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? "0" : String(r);
};
const P = (p: Pt) => `${f1(p[0])} ${f1(p[1])}`;

export interface PenOptions { roughness?: number }

/**
 * A pen bound to one seed. Each method forks its own stream from a caller-supplied key (or a running counter), so adding a
 * shape does not change the wobble of shapes drawn before it.
 */
export class Pen {
  readonly r: number;
  private readonly rng: Rng;
  private counter = 0;
  constructor(seed: string, opts: PenOptions = {}) {
    this.rng = new Rng(seed);
    this.r = Math.max(0, opts.roughness ?? 1);
  }
  private stream(key?: string): Rng {
    return this.rng.fork(key ?? `#${this.counter++}`);
  }

  // ── Lines and curves ────────────────────────────────────────────────
  /** A straight-ish stroke: tiny endpoint jitter, a gentle bow, optional overshoot past both ends (box corners). */
  line(x1: number, y1: number, x2: number, y2: number, o: { overshoot?: boolean; key?: string; bow?: number } = {}): string {
    return this.lineSeg([x1, y1], [x2, y2], this.stream(o.key), o.overshoot ?? false, o.bow ?? 1, true);
  }
  private lineSeg(a: Pt, b: Pt, g: Rng, overshoot: boolean, bowScale: number, move: boolean): string {
    const r = this.r;
    if (r === 0) return `${move ? `M${P(a)} ` : ""}L${P(b)}`;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const over = overshoot ? Math.min(3, len * 0.04) * r : 0;
    const j = Math.min(1.1, len * 0.015) * r;
    const s: Pt = [a[0] - ux * g.range(0, over) + g.jitter(j), a[1] - uy * g.range(0, over) + g.jitter(j)];
    const e: Pt = [b[0] + ux * g.range(0, over) + g.jitter(j), b[1] + uy * g.range(0, over) + g.jitter(j)];
    const bow = g.jitter(Math.min(len * 0.012, 2.2) * r * bowScale);
    const c1: Pt = [s[0] + dx / 3 + nx * bow + g.jitter(j * 0.5), s[1] + dy / 3 + ny * bow + g.jitter(j * 0.5)];
    const c2: Pt = [s[0] + (2 * dx) / 3 + nx * bow * 0.8 + g.jitter(j * 0.5), s[1] + (2 * dy) / 3 + ny * bow * 0.8 + g.jitter(j * 0.5)];
    return `${move ? `M${P(s)} ` : ""}C${P(c1)} ${P(c2)} ${P(e)}`;
  }

  /** Open polyline through points (each segment its own slightly wobbly stroke, continuous). */
  polyline(pts: Pt[], key?: string): string {
    if (pts.length < 2) return "";
    const g = this.stream(key);
    let d = `M${P(pts[0])}`;
    for (let i = 1; i < pts.length; i++) d += " " + this.lineSeg(pts[i - 1], pts[i], g, false, 1, false);
    return d;
  }

  /** Smooth curve through points (Catmull-Rom → cubic Béziers), with light jitter on the inner points. */
  curve(pts: Pt[], key?: string): string {
    if (pts.length < 2) return "";
    const g = this.stream(key);
    const j = 1.2 * this.r;
    const q: Pt[] = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [p[0] + g.jitter(j), p[1] + g.jitter(j)]));
    return catmull(q);
  }

  /** Cubic Bézier stroke with jittered control points. */
  bezier(p0: Pt, c1: Pt, c2: Pt, p1: Pt, key?: string): string {
    const g = this.stream(key);
    const j = 2 * this.r;
    const a: Pt = [c1[0] + g.jitter(j), c1[1] + g.jitter(j)];
    const b: Pt = [c2[0] + g.jitter(j), c2[1] + g.jitter(j)];
    return `M${P(p0)} C${P(a)} ${P(b)} ${P(p1)}`;
  }

  // ── Arrows ──────────────────────────────────────────────────────────
  /** Hand arrowhead at `tip`, pointing along angle `ang` (radians, direction of travel). Two strokes meeting at the tip. */
  head(tip: Pt, ang: number, size = 9, key?: string): string {
    const g = this.stream(key);
    const spread = 0.46 + g.jitter(0.06 * this.r);
    const l1 = size * (1 + g.jitter(0.12 * this.r)), l2 = size * (1 + g.jitter(0.12 * this.r));
    const a: Pt = [tip[0] - Math.cos(ang - spread) * l1, tip[1] - Math.sin(ang - spread) * l1];
    const b: Pt = [tip[0] - Math.cos(ang + spread) * l2, tip[1] - Math.sin(ang + spread) * l2];
    return `M${P(a)} L${P(tip)} L${P(b)}`;
  }
  /** Straight-ish arrow with an optional bend (fraction of the length, sign = side). Shaft then head in one path. */
  arrow(x1: number, y1: number, x2: number, y2: number, o: { bend?: number; head?: number; key?: string } = {}): string {
    const g = this.stream(o.key);
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bend = (o.bend ?? 0) * len + g.jitter(Math.min(len * 0.03, 3) * this.r);
    const c1: Pt = [x1 + dx / 3 + nx * bend, y1 + dy / 3 + ny * bend];
    const c2: Pt = [x1 + (2 * dx) / 3 + nx * bend, y1 + (2 * dy) / 3 + ny * bend];
    return this.arrowBezier([x1, y1], c1, c2, [x2, y2], { head: o.head, key: o.key ? `${o.key}>` : undefined });
  }
  /** Arrow along a cubic Bézier; the head follows the end tangent. */
  arrowBezier(p0: Pt, c1: Pt, c2: Pt, p1: Pt, o: { head?: number; key?: string } = {}): string {
    const shaft = this.bezier(p0, c1, c2, p1, o.key);
    let tx = p1[0] - c2[0], ty = p1[1] - c2[1];
    if (Math.hypot(tx, ty) < 0.5) { tx = p1[0] - p0[0]; ty = p1[1] - p0[1]; }
    return `${shaft} ${this.head(p1, Math.atan2(ty, tx), o.head ?? 9, o.key ? `${o.key}^` : undefined)}`;
  }

  // ── Shapes ──────────────────────────────────────────────────────────
  /** Rectangle as four strokes that overshoot the corners a little (closed look, hand-made). */
  box(x: number, y: number, w: number, h: number, key?: string): string {
    const g = this.stream(key);
    if (this.r === 0) return `M${P([x, y])} L${P([x + w, y])} L${P([x + w, y + h])} L${P([x, y + h])} Z`;
    const c: Pt[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    return [0, 1, 2, 3].map((i) => this.lineSeg(c[i], c[(i + 1) % 4], g, true, 0.7, true)).join(" ");
  }
  /** Filled area for a box (draw before the outline). Slightly inset so the stroke covers its edge. */
  boxFill(x: number, y: number, w: number, h: number, key?: string): string {
    const g = this.stream(key);
    const j = 0.8 * this.r;
    const c: Pt[] = [[x + g.jitter(j), y + g.jitter(j)], [x + w + g.jitter(j), y + g.jitter(j)], [x + w + g.jitter(j), y + h + g.jitter(j)], [x + g.jitter(j), y + h + g.jitter(j)]];
    return `M${c.map(P).join(" L")} Z`;
  }
  /** Rounded rectangle, one continuous stroke that ends a little past its start (the pen lifts late). */
  roundedBox(x: number, y: number, w: number, h: number, rad = 8, key?: string): string {
    const g = this.stream(key);
    const r = Math.max(0, Math.min(rad, w / 2, h / 2));
    const j = 0.9 * this.r;
    const J = (): number => g.jitter(j);
    if (this.r === 0) {
      return `M${P([x + r, y])} L${P([x + w - r, y])} Q${P([x + w, y])} ${P([x + w, y + r])} L${P([x + w, y + h - r])} Q${P([x + w, y + h])} ${P([x + w - r, y + h])} L${P([x + r, y + h])} Q${P([x, y + h])} ${P([x, y + h - r])} L${P([x, y + r])} Q${P([x, y])} ${P([x + r, y])} Z`;
    }
    const start: Pt = [x + r + J(), y + J()];
    let d = `M${P(start)}`;
    d += ` ${this.lineSeg(start, [x + w - r + J(), y + J()], g, false, 0.6, false)}`;
    d += ` Q${P([x + w + J(), y + J()])} ${P([x + w + J(), y + r])}`;
    d += ` ${this.lineSeg([x + w, y + r], [x + w + J(), y + h - r], g, false, 0.6, false)}`;
    d += ` Q${P([x + w + J(), y + h + J()])} ${P([x + w - r, y + h + J()])}`;
    d += ` ${this.lineSeg([x + w - r, y + h], [x + r + J(), y + h + J()], g, false, 0.6, false)}`;
    d += ` Q${P([x + J(), y + h + J()])} ${P([x + J(), y + h - r])}`;
    d += ` ${this.lineSeg([x, y + h - r], [x + J(), y + r], g, false, 0.6, false)}`;
    const end: Pt = [x + r + Math.min(10, w * 0.08) * this.r, y + g.jitter(1.2 * this.r)];
    d += ` Q${P([x + J(), y + J()])} ${P(end)}`;
    return d;
  }
  /** Closed fill path for a rounded box (exact geometry, the stroke supplies the wobble). */
  roundedFill(x: number, y: number, w: number, h: number, rad = 8): string {
    const r = Math.max(0, Math.min(rad, w / 2, h / 2));
    return `M${P([x + r, y])} L${P([x + w - r, y])} Q${P([x + w, y])} ${P([x + w, y + r])} L${P([x + w, y + h - r])} Q${P([x + w, y + h])} ${P([x + w - r, y + h])} L${P([x + r, y + h])} Q${P([x, y + h])} ${P([x, y + h - r])} L${P([x, y + r])} Q${P([x, y])} ${P([x + r, y])} Z`;
  }
  /** Ellipse drawn as one loop that overlaps its start a little. roughness 0: two exact arcs. */
  ellipse(cx: number, cy: number, rx: number, ry: number, key?: string): string {
    if (this.r === 0) return ellipseExact(cx, cy, rx, ry);
    const g = this.stream(key);
    const n = 10;
    const start = g.range(0, Math.PI * 2);
    const ks = Array.from({ length: n }, () => 1 + g.jitter(0.03 * this.r));
    const pts: Pt[] = [];
    // One loop; the pen comes back onto its own start (same radius there) and runs a little past it along the line it
    // already drew, so the overlap reads as a closed hand-drawn loop, not as a loose tail.
    for (let i = 0; i <= n; i++) {
      const a = start + (Math.PI * 2 * i) / n;
      const k = ks[i % n];
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    const over = 0.3 * Math.min(1, this.r);
    const a = start + Math.PI * 2 + over;
    const k = ks[0] + ((ks[1] - ks[0]) * over) / ((Math.PI * 2) / n);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    return catmull(pts);
  }
  ellipseFill(cx: number, cy: number, rx: number, ry: number): string { return ellipseExact(cx, cy, rx, ry); }
  /** Diamond (decision) with corner overshoot. */
  diamond(cx: number, cy: number, w: number, h: number, key?: string): string {
    const g = this.stream(key);
    const c: Pt[] = [[cx, cy - h / 2], [cx + w / 2, cy], [cx, cy + h / 2], [cx - w / 2, cy]];
    if (this.r === 0) return `M${c.map(P).join(" L")} Z`;
    return [0, 1, 2, 3].map((i) => this.lineSeg(c[i], c[(i + 1) % 4], g, true, 0.6, true)).join(" ");
  }
  diamondFill(cx: number, cy: number, w: number, h: number): string {
    return `M${P([cx, cy - h / 2])} L${P([cx + w / 2, cy])} L${P([cx, cy + h / 2])} L${P([cx - w / 2, cy])} Z`;
  }
  /** Database cylinder: top ellipse, two sides, the front half of the bottom ellipse. */
  cylinder(x: number, y: number, w: number, h: number, key?: string): string {
    const g = this.stream(key);
    const ry = cylRy(w, h);
    const rx = w / 2, cx = x + rx;
    const top = this.r === 0 ? ellipseExact(cx, y + ry, rx, ry) : this.ellipse(cx, y + ry, rx, ry, `${key ?? "cyl"}-top`);
    const left = this.lineSeg([x, y + ry], [x, y + h - ry], g, false, 0.5, true);
    const right = this.lineSeg([x + w, y + ry], [x + w, y + h - ry], g, false, 0.5, true);
    const j = 0.8 * this.r;
    const bottom = `M${P([x, y + h - ry])} C${P([x + g.jitter(j), y + h + ry * 0.33 + g.jitter(j)])} ${P([x + w + g.jitter(j), y + h + ry * 0.33 + g.jitter(j)])} ${P([x + w, y + h - ry])}`;
    return `${top} ${left} ${right} ${bottom}`;
  }
  cylinderFill(x: number, y: number, w: number, h: number): string {
    const ry = cylRy(w, h);
    return `M${P([x, y + ry])} A${f1(w / 2)} ${f1(ry)} 0 0 1 ${P([x + w, y + ry])} L${P([x + w, y + h - ry])} A${f1(w / 2)} ${f1(ry)} 0 0 1 ${P([x, y + h - ry])} Z`;
  }

  // ── Marks ───────────────────────────────────────────────────────────
  /** Hand underline: a long stroke that rises a little and flicks at the end. */
  underline(x1: number, x2: number, y: number, key?: string): string {
    if (this.r === 0) return `M${P([x1, y])} L${P([x2, y])}`;
    const g = this.stream(key);
    const len = x2 - x1;
    const a: Pt = [x1 + g.jitter(1.5), y + g.jitter(0.8)];
    const b: Pt = [x2 + g.jitter(2), y - g.range(0.5, 2) * this.r];
    const c1: Pt = [x1 + len * 0.3, y + g.jitter(1.6 * this.r)];
    const c2: Pt = [x1 + len * 0.7, y + g.jitter(1.6 * this.r)];
    return `M${P(a)} C${P(c1)} ${P(c2)} ${P(b)}`;
  }
  /** Wavy underline (emphasis / "check this"). */
  wavy(x1: number, x2: number, y: number, amp = 2, period = 9, key?: string): string {
    const g = this.stream(key);
    const n = Math.max(2, Math.round((x2 - x1) / (period / 2)));
    const step = (x2 - x1) / n;
    let d = `M${P([x1, y])}`;
    for (let i = 0; i < n; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      const a = amp * (1 + g.jitter(0.25 * this.r));
      d += ` Q${P([x1 + step * (i + 0.5), y + dir * a * 2])} ${P([x1 + step * (i + 1), y])}`;
    }
    return d;
  }
  /** Highlighter stroke: a filled band with soft, uneven edges and slanted ends (fill only, draw it under the text). */
  highlight(x: number, y: number, w: number, h: number, key?: string): string {
    if (this.r === 0) return `M${P([x, y])} L${P([x + w, y])} L${P([x + w, y + h])} L${P([x, y + h])} Z`;
    const g = this.stream(key);
    const j = Math.min(1.6, h * 0.12) * this.r;
    const slant = Math.min(4, h * 0.3) * this.r;
    const tl: Pt = [x + slant + g.jitter(j), y + g.jitter(j)];
    const tr: Pt = [x + w + g.jitter(j), y + g.jitter(j)];
    const br: Pt = [x + w - slant + g.jitter(j), y + h + g.jitter(j)];
    const bl: Pt = [x + g.jitter(j), y + h + g.jitter(j)];
    const midT: Pt = [x + w / 2, y + g.jitter(j * 1.5)];
    const midB: Pt = [x + w / 2, y + h + g.jitter(j * 1.5)];
    return `M${P(tl)} Q${P(midT)} ${P(tr)} L${P(br)} Q${P(midB)} ${P(bl)} Z`;
  }
  /** Vertical curly bracket from y1 to y2 at x; `side` is where the point faces. */
  bracket(x: number, y1: number, y2: number, side: "left" | "right" = "right", depth = 8, key?: string): string {
    const g = this.stream(key);
    const s = side === "right" ? 1 : -1;
    const m = (y1 + y2) / 2, d = depth + g.jitter(this.r);
    const q = (y2 - y1) / 4;
    return `M${P([x, y1])} C${P([x + s * d * 0.6, y1])} ${P([x + s * d * 0.4, y1 + q])} ${P([x + s * d * 0.5, m - q * 0.5])} C${P([x + s * d * 0.55, m - 2])} ${P([x + s * d * 0.8, m])} ${P([x + s * d, m])} M${P([x + s * d, m])} C${P([x + s * d * 0.8, m])} ${P([x + s * d * 0.55, m + 2])} ${P([x + s * d * 0.5, m + q * 0.5])} C${P([x + s * d * 0.4, y2 - q])} ${P([x + s * d * 0.6, y2])} ${P([x, y2])}`;
  }
  /** Horizontal curly bracket from x1 to x2 at y; `side` is where the point faces. */
  hbracket(x1: number, x2: number, y: number, side: "up" | "down" = "down", depth = 8, key?: string): string {
    const g = this.stream(key);
    const s = side === "down" ? 1 : -1;
    const m = (x1 + x2) / 2, d = depth + g.jitter(this.r);
    const q = (x2 - x1) / 4;
    return `M${P([x1, y])} C${P([x1, y + s * d * 0.6])} ${P([x1 + q, y + s * d * 0.4])} ${P([m - q * 0.5, y + s * d * 0.5])} C${P([m - 2, y + s * d * 0.55])} ${P([m, y + s * d * 0.8])} ${P([m, y + s * d])} M${P([m, y + s * d])} C${P([m, y + s * d * 0.8])} ${P([m + 2, y + s * d * 0.55])} ${P([m + q * 0.5, y + s * d * 0.5])} C${P([x2 - q, y + s * d * 0.4])} ${P([x2, y + s * d * 0.6])} ${P([x2, y])}`;
  }
  /** Tick: short stroke down, long stroke up, in one path. (x, y) is the top-left of a size×size box. */
  check(x: number, y: number, size = 12, key?: string): string {
    const g = this.stream(key);
    const j = size * 0.05 * this.r;
    const a: Pt = [x + size * 0.08 + g.jitter(j), y + size * 0.55 + g.jitter(j)];
    const b: Pt = [x + size * 0.38 + g.jitter(j), y + size * 0.88 + g.jitter(j)];
    const c: Pt = [x + size * 0.95 + g.jitter(j), y + size * 0.1 + g.jitter(j)];
    return `M${P(a)} Q${P([x + size * 0.25, y + size * 0.7])} ${P(b)} Q${P([x + size * 0.6, y + size * 0.45])} ${P(c)}`;
  }
  /** Cross: two strokes. */
  cross(x: number, y: number, size = 12, key?: string): string {
    const g = this.stream(key);
    const a = this.lineSeg([x + size * 0.1, y + size * 0.1], [x + size * 0.9, y + size * 0.9], g, false, 1, true);
    const b = this.lineSeg([x + size * 0.88, y + size * 0.12], [x + size * 0.12, y + size * 0.88], g, false, 1, true);
    return `${a} ${b}`;
  }
  /** Number badge outline (a slightly irregular circle); the caller writes the number. */
  badge(cx: number, cy: number, r = 10, key?: string): string {
    return this.ellipse(cx, cy, r * 1.04, r * 0.96, key);
  }
  /** Five-point star outline (the "advanced" cue). */
  star(cx: number, cy: number, r = 7, key?: string): string {
    const pts: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 === 0 ? r : r * 0.45;
      pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]);
    }
    pts.push(pts[0]);
    return this.polyline(pts, key);
  }
}

function cylRy(w: number, h: number) { return Math.max(3, Math.min(9, h * 0.16, w * 0.18)); }

export function ellipseExact(cx: number, cy: number, rx: number, ry: number): string {
  return `M${P([cx - rx, cy])} A${f1(rx)} ${f1(ry)} 0 1 0 ${P([cx + rx, cy])} A${f1(rx)} ${f1(ry)} 0 1 0 ${P([cx - rx, cy])} Z`;
}

/** Catmull-Rom spline through the points as cubic Béziers. */
export function catmull(pts: Pt[]): string {
  if (pts.length === 2) return `M${P(pts[0])} L${P(pts[1])}`;
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${P(c1)} ${P(c2)} ${P(p2)}`;
  }
  return d;
}
