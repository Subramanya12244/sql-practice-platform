/* theme-exempt-file: hex examples inside user-facing messages; no colour is painted from this file */
/**
 * Theme Studio colour helpers: HEX validation and normalisation, colour metadata, and readability warnings.
 * Warnings only. Nothing here ever changes a colour the learner chose.
 */
import { AA_LARGE, AA_TEXT, contrastHex, formatRatio, luminance, parseHex } from "./contrast";
import type { Hex, ThemeColorKey, ThemeColors, ThemeMode } from "./types";

// --- HEX ---------------------------------------------------------------------------------------------------------------

export const COLOR_KEYS: readonly ThemeColorKey[] = [
  "primary", "secondary", "accent",
  "background", "surface", "border",
  "text", "textMuted",
  "editorBackground", "editorForeground", "editorKeyword", "editorString", "editorNumber", "editorComment",
];

export type HexResult = { ok: true; hex: Hex } | { ok: false; message: string };

/**
 * Validates typed colour text: "#rgb", "#rrggbb" (the "#" is optional while typing). Everything else (alpha channels,
 * names, rgb(), stray characters, wrong length) is rejected with a message the field can show.
 */
export function validateHex(input: unknown): HexResult {
  if (typeof input !== "string") return { ok: false, message: "Enter a colour like #247d91." };
  const s = input.trim();
  if (!s) return { ok: false, message: "Enter a colour like #247d91." };
  if (s.length > 7) return { ok: false, message: "Too long. Use 3 or 6 hex digits, for example #247d91." };
  if (!/^#?[0-9a-fA-F]+$/.test(s)) return { ok: false, message: "Only 0-9 and a-f are allowed, for example #247d91." };
  const digits = s.replace(/^#/, "");
  if (digits.length !== 3 && digits.length !== 6) return { ok: false, message: "Use 3 or 6 hex digits, for example #247d91." };
  const rgb = parseHex(s);
  if (!rgb) return { ok: false, message: "That is not a valid colour." };
  return { ok: true, hex: "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("") };
}

/** "#rrggbb" or null. */
export const normalizeColor = (input: unknown): Hex | null => {
  const r = validateHex(input);
  return r.ok ? r.hex : null;
};

/** A complete, valid `ThemeColors` from unknown data, or null when any of the 14 colours is missing or invalid. */
export function sanitizeColors(input: unknown): ThemeColors | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const out: Partial<ThemeColors> = {};
  for (const k of COLOR_KEYS) {
    const hex = normalizeColor(raw[k]);
    if (!hex) return null;
    out[k] = hex;
  }
  return out as ThemeColors;
}

/** Valid subset of overrides; unknown keys and invalid values are dropped. */
export function sanitizeOverrides(input: unknown): Partial<ThemeColors> | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const out: Partial<ThemeColors> = {};
  for (const k of COLOR_KEYS) {
    if (!(k in raw)) continue;
    const hex = normalizeColor(raw[k]);
    if (hex) out[k] = hex;
  }
  return Object.keys(out).length ? out : undefined;
}

/** True when the page background reads as dark (used to suggest a mode and to flag a mode mismatch). */
export const isDarkColor = (hex: Hex): boolean => {
  const rgb = parseHex(hex);
  return rgb ? luminance(rgb) < 0.18 : false;
};

// --- Colour metadata (labels shared by the Studio UI and the warnings) --------------------------------------------------

export interface ColorMeta {
  key: ThemeColorKey;
  label: string;
  hint: string;
  group: "Brand" | "Surfaces" | "Text" | "Code editor";
}

export const COLOR_META: Record<ThemeColorKey, ColorMeta> = {
  primary: { key: "primary", label: "Primary", hint: "The fill of primary buttons.", group: "Brand" },
  secondary: { key: "secondary", label: "Secondary", hint: "Selected rows, the second data series, keywords.", group: "Brand" },
  accent: { key: "accent", label: "Accent", hint: "Earned or changed state: progress, strikes, markers.", group: "Brand" },
  background: { key: "background", label: "Background", hint: "The page behind everything.", group: "Surfaces" },
  surface: { key: "surface", label: "Surface", hint: "Cards, panels and dialogs.", group: "Surfaces" },
  border: { key: "border", label: "Border", hint: "Dividers and outlines.", group: "Surfaces" },
  text: { key: "text", label: "Text", hint: "Headings and body copy.", group: "Text" },
  textMuted: { key: "textMuted", label: "Muted text", hint: "Captions, hints and secondary copy.", group: "Text" },
  editorBackground: { key: "editorBackground", label: "Editor background", hint: "SQL and Python editors, code blocks.", group: "Code editor" },
  editorForeground: { key: "editorForeground", label: "Editor text", hint: "Plain code.", group: "Code editor" },
  editorKeyword: { key: "editorKeyword", label: "Keyword", hint: "SELECT, FROM, def, import.", group: "Code editor" },
  editorString: { key: "editorString", label: "String", hint: "'text' literals.", group: "Code editor" },
  editorNumber: { key: "editorNumber", label: "Number", hint: "Numeric literals.", group: "Code editor" },
  editorComment: { key: "editorComment", label: "Comment", hint: "-- and # comments.", group: "Code editor" },
};

export const colorLabel = (key: ThemeColorKey) => COLOR_META[key].label;

// --- Readability warnings ----------------------------------------------------------------------------------------------

export type WarningSeverity = "error" | "warning" | "info";

export interface ContrastWarning {
  /** Stable id, e.g. "text-background". */
  id: string;
  severity: WarningSeverity;
  /** Measured ratio, or 0 when the check is not a ratio (mode mismatch). */
  ratio: number;
  /** Minimum the pair should reach. */
  min: number;
  /** One sentence naming both colours and the ratio. */
  message: string;
  /** The two colours involved: foreground first. */
  colors: [ThemeColorKey, ThemeColorKey];
  /** The control to focus first (the foreground colour; for the mode check, the background). */
  focus: ThemeColorKey;
}

interface PairRule {
  id: string;
  fg: ThemeColorKey;
  bg: ThemeColorKey;
  min: number;
  /** Below this the pair is effectively unreadable, so it is an error rather than a warning. */
  floor: number;
  what: string;
}

const PAIRS: readonly PairRule[] = [
  { id: "text-background", fg: "text", bg: "background", min: AA_TEXT, floor: AA_LARGE, what: "Body text on the page background" },
  { id: "textMuted-background", fg: "textMuted", bg: "background", min: AA_TEXT, floor: 2.5, what: "Muted text on the page background" },
  { id: "text-surface", fg: "text", bg: "surface", min: AA_TEXT, floor: AA_LARGE, what: "Body text on cards and panels" },
  { id: "textMuted-surface", fg: "textMuted", bg: "surface", min: AA_TEXT, floor: 2.5, what: "Muted text on cards and panels" },
  { id: "accent-surface", fg: "accent", bg: "surface", min: AA_TEXT, floor: AA_LARGE, what: "Links and the accent colour on cards" },
  { id: "primary-surface", fg: "primary", bg: "surface", min: AA_LARGE, floor: 1.5, what: "Primary colour against cards" },
  { id: "editorForeground-editorBackground", fg: "editorForeground", bg: "editorBackground", min: AA_TEXT, floor: AA_LARGE, what: "Code text in the editor" },
  { id: "editorKeyword-editorBackground", fg: "editorKeyword", bg: "editorBackground", min: AA_TEXT, floor: AA_LARGE, what: "Keywords in the editor" },
  { id: "editorString-editorBackground", fg: "editorString", bg: "editorBackground", min: AA_TEXT, floor: AA_LARGE, what: "Strings in the editor" },
  { id: "editorNumber-editorBackground", fg: "editorNumber", bg: "editorBackground", min: AA_TEXT, floor: AA_LARGE, what: "Numbers in the editor" },
  // Comments are meant to recede; 3:1 keeps them legible without flattening the hierarchy.
  { id: "editorComment-editorBackground", fg: "editorComment", bg: "editorBackground", min: AA_LARGE, floor: 2, what: "Comments in the editor" },
];

/** A border that vanishes into its surface makes cards and inputs hard to find. Not a WCAG text rule, so only advice. */
const BORDER_MIN = 1.25;

export interface ContrastCheckResult {
  id: string;
  fg: ThemeColorKey;
  bg: ThemeColorKey;
  ratio: number;
  min: number;
  pass: boolean;
  /** Present only when the pair is below its minimum. */
  warning?: ContrastWarning;
}

function describe(rule: PairRule, ratio: number): string {
  const f = colorLabel(rule.fg);
  const b = colorLabel(rule.bg);
  return `${rule.what} (${f} on ${b}) is ${formatRatio(ratio)}; aim for at least ${rule.min.toFixed(1)}:1.`;
}

/** Every checked pair with its ratio, including the ones that pass. */
export function evaluateContrast(colors: ThemeColors): ContrastCheckResult[] {
  const out: ContrastCheckResult[] = PAIRS.map((rule) => {
    const ratio = contrastHex(colors[rule.fg], colors[rule.bg]);
    const pass = ratio >= rule.min;
    const result: ContrastCheckResult = { id: rule.id, fg: rule.fg, bg: rule.bg, ratio, min: rule.min, pass };
    if (!pass) {
      result.warning = {
        id: rule.id,
        severity: ratio < rule.floor ? "error" : "warning",
        ratio,
        min: rule.min,
        message: describe(rule, ratio),
        colors: [rule.fg, rule.bg],
        focus: rule.fg,
      };
    }
    return result;
  });
  // Border visibility, against the surface it outlines and the page behind it.
  for (const bgKey of ["surface", "background"] as const) {
    const ratio = contrastHex(colors.border, colors[bgKey]);
    const pass = ratio >= BORDER_MIN;
    out.push({
      id: `border-${bgKey}`,
      fg: "border",
      bg: bgKey,
      ratio,
      min: BORDER_MIN,
      pass,
      warning: pass
        ? undefined
        : {
            id: `border-${bgKey}`,
            severity: "info",
            ratio,
            min: BORDER_MIN,
            message: `Borders are barely visible against ${colorLabel(bgKey).toLowerCase()} (${formatRatio(ratio)}); outlines and dividers may disappear.`,
            colors: ["border", bgKey],
            focus: "border",
          },
    });
  }
  return out;
}

/** Warnings for the pairs that fall short, worst first, plus a note when the mode flag disagrees with the background. */
export function contrastWarnings(colors: ThemeColors, mode?: ThemeMode): ContrastWarning[] {
  const warnings = evaluateContrast(colors).flatMap((r) => (r.warning ? [r.warning] : []));
  if (mode) {
    const dark = isDarkColor(colors.background);
    if ((mode === "dark" && !dark && luminance(parseHex(colors.background) ?? [0, 0, 0]) > 0.5) || (mode === "light" && dark)) {
      warnings.push({
        id: "mode-background",
        severity: "info",
        ratio: 0,
        min: 0,
        message: `This is a ${mode} theme but the background looks ${mode === "dark" ? "light" : "dark"}. Browser controls, scrollbars and form fields follow the ${mode} setting, so they may clash.`,
        colors: ["background", "text"],
        focus: "background",
      });
    }
  }
  const rank: Record<WarningSeverity, number> = { error: 0, warning: 1, info: 2 };
  return warnings.sort((a, b) => rank[a.severity] - rank[b.severity] || a.ratio - b.ratio);
}
