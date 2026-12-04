/**
 * WCAG 2 colour maths. Pure, no DOM, no dependencies. Shared by the derivation (derive.ts), the preset tests and the
 * Theme Studio warnings.
 *
 * Colours are `Hex` ("#rrggbb") at the edges and `Rgb` ([r, g, b], 0 to 255, may be fractional) inside.
 */
import type { Hex } from "./types";

export type Rgb = readonly [number, number, number];

/** WCAG 2.2 thresholds. */
export const AA_TEXT = 4.5; // normal text
export const AA_LARGE = 3; // large text (>= 24px, or >= 18.66px bold) and UI components / graphics (1.4.11)
export const AAA_TEXT = 7;

const HEX6 = /^#?([0-9a-f]{6})$/i;
const HEX3 = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i;

/** Accepts "#rrggbb", "rrggbb", "#rgb", "rgb" (any case). Returns null when it is not a colour. */
export function parseHex(input: string): Rgb | null {
  const s = input.trim();
  const m6 = HEX6.exec(s);
  if (m6) {
    const n = parseInt(m6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m3 = HEX3.exec(s);
  if (m3) return [parseInt(m3[1] + m3[1], 16), parseInt(m3[2] + m3[2], 16), parseInt(m3[3] + m3[3], 16)];
  return null;
}

/** "#rrggbb" lower case, or null when `input` is not a colour. */
export function normalizeHex(input: string): Hex | null {
  const rgb = parseHex(input);
  return rgb ? toHex(rgb) : null;
}

const clamp255 = (n: number) => Math.min(255, Math.max(0, n));

export function toHex(rgb: Rgb): Hex {
  return "#" + rgb.map((c) => Math.round(clamp255(c)).toString(16).padStart(2, "0")).join("");
}

/** "R G B" triple, the format of the `--color-*` custom properties (so `rgb(var(--x) / 0.5)` works). */
export function toTriple(rgb: Rgb): string {
  return rgb.map((c) => Math.round(clamp255(c))).join(" ");
}

/** Relative luminance, WCAG 2 definition (0 black, 1 white). */
export function luminance(rgb: Rgb): number {
  const lin = rgb.map((c) => {
    const s = clamp255(c) / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** Contrast ratio between two colours, 1 to 21. Order does not matter. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Same as `contrastRatio` for hex strings. Returns 0 when either is not a colour. */
export function contrastHex(a: Hex, b: Hex): number {
  const x = parseHex(a);
  const y = parseHex(b);
  return x && y ? contrastRatio(x, y) : 0;
}

export function passesAA(ratio: number, large = false): boolean {
  return ratio >= (large ? AA_LARGE : AA_TEXT);
}

/** Linear mix in sRGB space: t = 0 gives `a`, t = 1 gives `b`. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Composite `fg` at `alpha` over an opaque `bg`. */
export function over(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  return mix(bg, fg, alpha);
}

export const BLACK: Rgb = [0, 0, 0];
export const WHITE: Rgb = [255, 255, 255];

/** Black or white, whichever has more contrast on `bg`. */
export function bestOn(bg: Rgb, light: Rgb = WHITE, dark: Rgb = BLACK): Rgb {
  return contrastRatio(light, bg) >= contrastRatio(dark, bg) ? light : dark;
}

/**
 * Move `fg` away from `bg` (toward white when `bg` is dark, black when light, or the direction given) in small steps until it
 * reaches `min` contrast against EVERY colour in `bgs`. Returns `fg` itself when it already passes. Only for DERIVED colours:
 * a learner's own colour choice is never passed through this.
 */
export function ensureContrast(fg: Rgb, bgs: Rgb | readonly Rgb[], min = AA_TEXT, toward?: Rgb): Rgb {
  const list: readonly Rgb[] = isRgb(bgs) ? [bgs] : bgs;
  const worst = (c: Rgb) => Math.min(...list.map((b) => contrastRatio(c, b)));
  if (worst(fg) >= min) return fg;
  const avgLum = list.reduce((s, b) => s + luminance(b), 0) / list.length;
  const target = toward ?? (avgLum < 0.4 ? WHITE : BLACK);
  for (let i = 1; i <= 100; i++) {
    const c = mix(fg, target, i / 100);
    if (worst(c) >= min) return c;
  }
  // The pure target could not reach it (mid-tone backgrounds): try the opposite pole.
  const other = target === WHITE ? BLACK : WHITE;
  for (let i = 1; i <= 100; i++) {
    const c = mix(fg, other, i / 100);
    if (worst(c) >= min) return c;
  }
  return target;
}

function isRgb(v: Rgb | readonly Rgb[]): v is Rgb {
  return typeof v[0] === "number";
}

export type ContrastLevel = "fail" | "aa-large" | "aa" | "aaa";

export function contrastLevel(ratio: number): ContrastLevel {
  if (ratio >= AAA_TEXT) return "aaa";
  if (ratio >= AA_TEXT) return "aa";
  if (ratio >= AA_LARGE) return "aa-large";
  return "fail";
}

/** "4.52:1". */
export function formatRatio(ratio: number): string {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

export interface ContrastCheck {
  id: string;
  label: string;
  fg: Hex;
  bg: Hex;
  ratio: number;
  min: number;
  pass: boolean;
}

/** One labelled pair evaluated against a minimum. Used by the preset audit and by Theme Studio warnings. */
export function checkPair(id: string, label: string, fg: Hex, bg: Hex, min = AA_TEXT): ContrastCheck {
  const ratio = contrastHex(fg, bg);
  return { id, label, fg, bg, ratio, min, pass: ratio >= min };
}
