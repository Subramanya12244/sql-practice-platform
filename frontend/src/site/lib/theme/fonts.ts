/**
 * Theme Studio fonts: a catalogue of faces that need NO download beyond what the page already has. Instrument Serif, Inter and
 * JetBrains Mono are self-hosted (styles/fonts.css, with size-adjusted fallbacks); the system stacks ship with the device. The public
 * site sends no request to a font host (the CSP has none), so the Studio does not offer web fonts it would have to fetch.
 * Every stack ends in system fonts, so a failed font load leaves a readable page.
 */
import type { FontId, ThemeFonts } from "./types";

export type FontCategory = "heading" | "body" | "code";

export interface FontEntry {
  id: FontId;
  /** Name shown in pickers. */
  label: string;
  /** Categories this family is offered for. */
  roles: FontCategory[];
  /** CSS family name; empty for system fonts. */
  family: string;
  /** Weights the family offers. The picker offers only these. */
  weights: number[];
  /** Complete `font-family` value: the family first, then its size-adjusted fallback and system fonts. */
  stack: string;
  /** "system" entries are the device's own faces. */
  system?: boolean;
  /** Short note on character, shown under the picker. */
  note: string;
}

const SANS_FALLBACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SERIF_FALLBACK = 'Georgia, "Times New Roman", Times, serif';
const MONO_FALLBACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

export const FONT_CATALOG: readonly FontEntry[] = [
  { id: "instrument-serif", label: "Instrument Serif", roles: ["heading", "body"], family: "Instrument Serif", weights: [400], stack: `"Instrument Serif", "Instrument Serif Fallback", ${SERIF_FALLBACK}`, note: "The ledger's display serif. One weight; best for titles." },
  { id: "inter", label: "Inter", roles: ["heading", "body"], family: "Inter", weights: [400, 500, 600, 700], stack: `"Inter", "Inter Fallback", ${SANS_FALLBACK}`, note: "Neutral and very readable. The ledger's interface face." },
  { id: "jetbrains-mono", label: "JetBrains Mono", roles: ["code", "heading"], family: "JetBrains Mono", weights: [400, 500, 600, 700], stack: `"JetBrains Mono", "JetBrains Mono Fallback", ${MONO_FALLBACK}`, note: "Tall x-height, made for code. The ledger's data face." },
  // System (nothing is downloaded)
  { id: "system-serif", label: "System serif", roles: ["heading", "body"], family: "", weights: [400, 700], stack: SERIF_FALLBACK, system: true, note: "Your device's serif face (Georgia on most systems)." },
  { id: "system-sans", label: "System sans", roles: ["heading", "body"], family: "", weights: [400, 500, 600, 700], stack: SANS_FALLBACK, system: true, note: "Your device's interface font." },
  { id: "system-mono", label: "System mono", roles: ["code", "heading"], family: "", weights: [400, 500, 600, 700], stack: MONO_FALLBACK, system: true, note: "Your device's code font." },
  // Character stacks (audit F-11): faces most devices already have, grouped by style, so the picker offers real variety with no
  // download and no font host. Each list goes from the best-known face per platform to a generic family, so every device shows
  // something of that style or the generic face. Weights are the ones those faces commonly ship; the browser synthesises others.
  { id: "system-humanist", label: "Humanist sans", roles: ["heading", "body"], family: "", weights: [400, 700], stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif', system: true, note: "Warm, open letters (Seravek, Calibri, Ubuntu)." },
  { id: "system-geometric", label: "Geometric sans", roles: ["heading", "body"], family: "", weights: [400, 700], stack: 'Avenir, "Avenir Next LT Pro", Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif', system: true, note: "Round, even shapes (Avenir, Corbel, URW Gothic)." },
  { id: "system-industrial", label: "Industrial sans", roles: ["heading"], family: "", weights: [400, 700], stack: 'Bahnschrift, "DIN Alternate", "Franklin Gothic Medium", "Nimbus Sans Narrow", sans-serif-condensed, sans-serif', system: true, note: "Narrow, engineered headings (Bahnschrift, DIN)." },
  { id: "system-rounded", label: "Rounded sans", roles: ["heading", "body"], family: "", weights: [400, 700], stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif', system: true, note: "Soft, friendly letters (SF Rounded where available)." },
  { id: "system-transitional", label: "Transitional serif", roles: ["heading", "body"], family: "", weights: [400, 700], stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, serif', system: true, note: "Sturdy reading serif (Charter, Cambria)." },
  { id: "system-old-style", label: "Old-style serif", roles: ["heading", "body"], family: "", weights: [400, 700], stack: '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052, serif', system: true, note: "Bookish, calligraphic serif (Iowan, Palatino)." },
  { id: "system-slab", label: "Slab serif", roles: ["heading"], family: "", weights: [400, 700], stack: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif', system: true, note: "Blocky, typewriter-like headings (Rockwell)." },
  { id: "system-code-alt", label: "Alternative code", roles: ["code"], family: "", weights: [400, 700], stack: '"Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace', system: true, note: "Another code face (Cascadia Code, Menlo, Consolas)." },
] as const;

const BY_ID = new Map(FONT_CATALOG.map((f) => [f.id, f] as const));

export const getFont = (id: FontId | undefined): FontEntry | undefined => (id ? BY_ID.get(id) : undefined);
export const isFontId = (id: unknown): id is FontId => typeof id === "string" && BY_ID.has(id);
export const fontsFor = (role: FontCategory): FontEntry[] => FONT_CATALOG.filter((f) => f.roles.includes(role));

/** The ledger's own faces: what the site ships with, and what a new custom theme or built-in preset starts from. */
export const ORIGINAL_FONTS: ThemeFonts = {
  heading: "instrument-serif",
  body: "inter",
  code: "jetbrains-mono",
  headingWeight: 400,
  bodyWeight: 400,
  codeWeight: 400,
  bodyScale: 1,
  codeSizePx: 14,
};
/** Same set: the built-in presets change colours, not type. */
export const DEFAULT_FONTS: ThemeFonts = ORIGINAL_FONTS;

export const BODY_SCALE_RANGE = { min: 0.9, max: 1.2, step: 0.05 } as const;
export const CODE_SIZE_RANGE = { min: 12, max: 20, step: 1 } as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Nearest weight the family supports. */
export function nearestWeight(entry: FontEntry | undefined, weight: unknown, fallback: number): number {
  const w = typeof weight === "number" && Number.isFinite(weight) ? weight : fallback;
  const list = entry?.weights ?? [400, 700];
  return list.reduce((best, c) => (Math.abs(c - w) < Math.abs(best - w) ? c : best), list[0]);
}

/** Drops unknown ids and out-of-range numbers; keeps only what is valid. Never throws. */
export function sanitizeFonts(input: unknown): Partial<ThemeFonts> | undefined {
  if (!input || typeof input !== "object") return undefined;
  const f = input as Record<string, unknown>;
  const out: Partial<ThemeFonts> = {};
  for (const role of ["heading", "body", "code"] as const) {
    const id = f[role];
    const entry = isFontId(id) ? getFont(id) : undefined;
    if (entry && entry.roles.includes(role)) out[role] = entry.id;
  }
  for (const [key, role] of [["headingWeight", "heading"], ["bodyWeight", "body"], ["codeWeight", "code"]] as const) {
    const w = f[key];
    if (typeof w === "number" && Number.isFinite(w)) {
      const entry = getFont(out[role] ?? (f[role] as string));
      out[key] = nearestWeight(entry, w, 400);
    }
  }
  if (typeof f.bodyScale === "number" && Number.isFinite(f.bodyScale)) out.bodyScale = clamp(Math.round(f.bodyScale * 100) / 100, BODY_SCALE_RANGE.min, BODY_SCALE_RANGE.max);
  if (typeof f.codeSizePx === "number" && Number.isFinite(f.codeSizePx)) out.codeSizePx = clamp(Math.round(f.codeSizePx), CODE_SIZE_RANGE.min, CODE_SIZE_RANGE.max);
  return Object.keys(out).length ? out : undefined;
}

/** Full font settings from layers: base defaults, then the theme's own, then the learner's edits. */
export function resolveFonts(base: ThemeFonts, ...layers: (Partial<ThemeFonts> | undefined)[]): ThemeFonts {
  const out: ThemeFonts = { ...base };
  for (const layer of layers) {
    if (!layer) continue;
    for (const k of Object.keys(layer) as (keyof ThemeFonts)[]) {
      const v = layer[k];
      if (v !== undefined) (out as unknown as Record<string, unknown>)[k] = v;
    }
  }
  // A weight the family lacks snaps to the nearest one it has.
  out.headingWeight = nearestWeight(getFont(out.heading), out.headingWeight, 400);
  out.bodyWeight = nearestWeight(getFont(out.body), out.bodyWeight, 400);
  out.codeWeight = nearestWeight(getFont(out.code), out.codeWeight, 400);
  return out;
}

/** True when `fonts` matches what the site ships (so Original stays byte-for-byte as before). */
export function isOriginalFonts(fonts: ThemeFonts): boolean {
  return (Object.keys(ORIGINAL_FONTS) as (keyof ThemeFonts)[]).every((k) => fonts[k] === ORIGINAL_FONTS[k]);
}

/** Passed to `deriveTokens` / `applyTheme` so font ids become complete CSS stacks. */
export const fontStackResolver = (id: FontId): string | undefined => getFont(id)?.stack;
