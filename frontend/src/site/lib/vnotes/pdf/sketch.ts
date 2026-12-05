/**
 * Small hand-drawn ornaments for the PDF (heading underline, number badge) and SVG helpers
 * (escaping, vertical split of a tall diagram). Pure and deterministic: same seed, same drawing.
 * Kept local to the PDF so it does not depend on Agent A's sketch/ module (F may switch to it later).
 */
import { VN_FONTS } from "../ink";

export const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const n = (x: number) => x.toFixed(1);

/** A slightly wavy marker underline, `w` wide. roughness 0 draws a straight line. */
export function underlineSvg(w: number, color: string, seed: string, roughness = 1): string {
  const r = rng(seed), h = 7, y = 3.5, amp = 1.4 * roughness;
  const pts = [0, 0.33, 0.66, 1].map((t, i) => [t * (w - 4) + 2, y + (i === 0 || i === 3 ? 0 : (r() - 0.5) * 2 * amp)]);
  const d = `M${n(pts[0][0])} ${n(pts[0][1])} C${n(pts[1][0])} ${n(pts[1][1])} ${n(pts[2][0])} ${n(pts[2][1])} ${n(pts[3][0])} ${n(pts[3][1] + (r() - 0.5) * amp)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${h}" viewBox="0 0 ${n(w)} ${h}"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

/** Hand-drawn circle with a number (kicker / step badge). */
export function badgeSvg(label: string, color: string, seed: string, size = 20, roughness = 1): string {
  const r = rng(seed), c = size / 2, rad = c - 1.5, j = () => (r() - 0.5) * 1.6 * roughness;
  const k = 0.5523 * rad;
  const p = [[c, c - rad + j()], [c + rad + j(), c], [c, c + rad + j()], [c - rad + j(), c]];
  const d = `M${n(p[0][0])} ${n(p[0][1])} C${n(p[0][0] + k)} ${n(p[0][1])} ${n(p[1][0])} ${n(p[1][1] - k)} ${n(p[1][0])} ${n(p[1][1])} `
    + `C${n(p[1][0])} ${n(p[1][1] + k)} ${n(p[2][0] + k)} ${n(p[2][1])} ${n(p[2][0])} ${n(p[2][1])} `
    + `C${n(p[2][0] - k)} ${n(p[2][1])} ${n(p[3][0])} ${n(p[3][1] + k)} ${n(p[3][0])} ${n(p[3][1])} `
    + `C${n(p[3][0])} ${n(p[3][1] - k)} ${n(p[0][0] - k + j())} ${n(p[0][1] + j())} ${n(p[0][0] + 1.5 * roughness)} ${n(p[0][1] + 0.6)}`;
  const fs = label.length > 2 ? size * 0.38 : size * 0.55;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.3" stroke-linecap="round"/>`
    + `<text x="${c}" y="${n(c + fs * 0.36)}" text-anchor="middle" font-family="${VN_FONTS.hand}" font-weight="bold" font-size="${n(fs)}" fill="${color}">${escapeXml(label)}</text></svg>`;
}

// ── SVG geometry helpers ─────────────────────────────────────────────────
export interface SvgBox { x: number; y: number; w: number; h: number }
/** Viewbox of a root <svg> (falls back to its width/height). */
export function svgViewBox(svg: string): SvgBox | null {
  const open = /<svg\b[^>]*>/.exec(svg)?.[0] ?? "";
  const vb = /viewBox="([^"]+)"/.exec(open)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite)) return { x: vb[0], y: vb[1], w: vb[2], h: vb[3] };
  const w = Number(/\bwidth="([\d.]+)/.exec(open)?.[1]), h = Number(/\bheight="([\d.]+)/.exec(open)?.[1]);
  return w && h ? { x: 0, y: 0, w, h } : null;
}

const translateY = (attrs: string): number | null => {
  const t = /\btransform="([^"]*)"/.exec(attrs)?.[1];
  if (!t) return 0;
  const m = /^\s*translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)\s*$/.exec(t);
  return m ? Number(m[2] ?? 0) : null; // null: a transform we don't follow
};

/**
 * One horizontal band [y0, y0 + h) of a diagram, in viewBox units, as a standalone SVG of `outW` × `outH`.
 * Shapes outside the band are clipped by a nested <svg>; <text> elements whose baseline lies outside
 * the band are removed (only text wholly inside is kept), so the PDF text layer has no hidden duplicates. Text under a transform that is
 * not a plain translate is kept (clipped) because its position can't be known without a full SVG engine.
 */
export function svgBand(svg: string, y0: number, h: number, outW: number, outH: number): string {
  const vb = svgViewBox(svg)!;
  const openM = /<svg\b[^>]*>/.exec(svg)!;
  const close = svg.lastIndexOf("</svg>");
  let inner = svg.slice(openM.index + openM[0].length, close);
  const cut: [number, number][] = [];
  const stack: (number | null)[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  for (let m; (m = tag.exec(inner));) {
    const [, closing, name, attrs, self] = m;
    if (name === "text" && !closing) {
      const end = inner.indexOf("</text>", m.index);
      const stop = self ? m.index + m[0].length : end < 0 ? inner.length : end + 7;
      const own = translateY(attrs);
      const offs = [...stack, own];
      const yAttr = /\sy="(-?[\d.]+)/.exec(attrs)?.[1];
      if (!offs.includes(null) && yAttr !== undefined) {
        const y = Number(yAttr) + (offs as number[]).reduce((a, b) => a + b, 0);
        const fs = Number(/font-size="([\d.]+)/.exec(attrs)?.[1] ?? 12);
        // Keep only text fully inside the band (cap height ≈ 0.8 em above the baseline). Bands overlap by more
        // than a line, so every line is whole in at least one band and never pokes out of the clip.
        if (y - fs * 0.8 < vb.y + y0 || y > vb.y + y0 + h) cut.push([m.index, stop]);
      }
      tag.lastIndex = stop;
      continue;
    }
    if (self || /^(path|rect|line|circle|ellipse|polyline|polygon|use|image|stop)$/.test(name)) continue;
    if (closing) stack.pop(); else stack.push(translateY(attrs));
  }
  for (const [a, b] of cut.reverse()) inner = inner.slice(0, a) + inner.slice(b);
  const rootAttrs = (openM[0].match(/\s(font-family|font-size|fill|stroke)="[^"]*"/g) ?? []).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(outW)}" height="${n(outH)}" viewBox="0 0 ${n(outW)} ${n(outH)}">`
    + `<svg x="0" y="0" width="${n(outW)}" height="${n(outH)}" viewBox="${vb.x} ${n(vb.y + y0)} ${vb.w} ${n(h)}" preserveAspectRatio="xMinYMin meet" overflow="hidden"${rootAttrs}>${inner}</svg></svg>`;
}
