/**
 * Small inline hand-drawn marks for the HTML blocks (heading underline, number badge, bullet markers, tone glyphs, margin
 * arrow). Geometry comes from the seeded sketch pen, so the same note always draws the same marks (SSR and client agree).
 * Decorative: aria-hidden; the meaning is always also in text (labels, numbers).
 */
import { useMemo } from "react";
import { Pen } from "../../../lib/vnotes/sketch";
import { INK, TIP } from "../../../lib/vnotes/ink";
import type { Tone } from "../../../lib/vnotes/types";

const pen = (seed: string) => new Pen(seed);

/** Underline stretched to its parent's width (the box is 12 units tall like the viewBox, so a near-horizontal stroke keeps its weight). */
export function HandUnderline({ seed, color = "currentColor", width = 2.4 }: { seed: string; color?: string; width?: number }) {
  const d = useMemo(() => pen(seed).underline(2, 198, 6), [seed]);
  return (
    <svg className="vn-uline" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" pathLength={1} data-vn-anim="stroke" />
    </svg>
  );
}

/** Circled number (section kicker, steps, annotations). The number is real text. */
export function Badge({ n, seed, color, size = "md" }: { n: string | number; seed: string; color?: string; size?: "sm" | "md" | "lg" }) {
  const d = useMemo(() => pen(seed).badge(16, 16, 12.5), [seed]);
  return (
    <span className={`vn-badge vn-badge-${size}`} style={color ? { color } : undefined}>
      <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path d={d} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" pathLength={1} data-vn-anim="stroke" />
      </svg>
      <span className="vn-badge-n">{n}</span>
    </span>
  );
}

export type MarkKind = "dot" | "check" | "cross" | "arrow";
export function BulletMark({ kind, seed, color }: { kind: MarkKind; seed: string; color?: string }) {
  const d = useMemo(() => {
    const p = pen(seed);
    if (kind === "check") return p.check(2, 2, 16);
    if (kind === "cross") return p.cross(3, 3, 14);
    if (kind === "arrow") return p.arrow(2, 10, 17, 10, { head: 5.5 });
    return p.ellipse(10, 10, 3, 2.7);
  }, [kind, seed]);
  return (
    <svg className={`vn-mk vn-mk-${kind}`} viewBox="0 0 20 20" aria-hidden="true" focusable="false" style={color ? { color } : undefined}>
      <path d={d} fill={kind === "dot" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={kind === "dot" ? 1.2 : 2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The non-colour cue of a tone: ≡ definition, tick result, ! warning, star advanced, arrow tip. */
export function ToneGlyph({ tone, seed }: { tone: Tone | "tip"; seed: string }) {
  const d = useMemo(() => {
    const p = pen(seed);
    switch (tone) {
      case "result": return p.check(1, 1, 14);
      case "warning": return `${p.polyline([[8, 1], [15, 14], [1, 14], [8, 1]])} M8 5.5 L8 9.5 M8 11.6 L8 11.9`;
      case "advanced": return p.star(8, 8.3, 7.4);
      case "tip": return p.arrow(1, 8, 15, 8, { head: 5 });
      case "definition": return "M1 3.5 L15 3.5 M1 8 L15 8 M1 12.5 L10 12.5";
      default: return "";
    }
  }, [tone, seed]);
  if (!d) return null;
  const color = tone === "tip" ? TIP.ink : INK[tone].ink;
  return (
    <svg className="vn-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false" style={{ color }}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Curved arrow pointing from a margin note back towards the text it annotates. */
export function MarginArrow({ seed }: { seed: string }) {
  const d = useMemo(() => {
    const p = pen(seed);
    return p.arrowBezier([30, 4], [20, 2], [12, 8], [3, 16], { head: 5.5 });
  }, [seed]);
  return (
    <svg className="vn-marrow" viewBox="0 0 34 20" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} data-vn-anim="stroke" />
    </svg>
  );
}
