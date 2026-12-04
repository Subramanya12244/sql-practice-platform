// theme-exempt-file: fallback colours and per-mode status bases are the derivation inputs, not UI colours
/**
 * Theme derivation. Pure and deterministic: no DOM, no storage, no Date, no random.
 *
 *   deriveTokens(def, overrides?, fonts?, resolveFamily?) -> TokenMap   every semantic CSS variable, ready for apply.ts
 *   derivePalette(def, overrides?)                        -> DerivedPalette   the same colours as numbers, for tests and warnings
 *
 * What the learner chooses (ThemeColors) is copied through untouched. Everything else is DERIVED and may be nudged to pass
 * WCAG AA: the surface ramp, ink-faint, accent-muted, on-accent, status colours, focus, chart colours, shadows.
 * A learner's own colour is never clamped or replaced here; low contrast in it is reported by `auditContrast` (contrast warnings
 * in Theme Studio read that) and the app stays usable because derived state colours compensate.
 *
 * It writes the token names the forged ledger (site.css) already uses: surface ramp, ink ramp, accent, steel, hot, the heat ramp,
 * the control edge (`--color-border-strong`), the logo-mark colours, status colours, chart colours. It never writes a SHAPE token
 * (radius, chamfer, rules) or a shadow other than the overlay one: the ledger's cut corners and hairlines stay whatever the colours.
 * The learner's accent replaces ember only through `--color-accent`; the primary colour fills Button primary (`--color-cta`).
 *
 * Original: `original` returns an EMPTY map for its two variants (site.css already holds exactly those values), so existing users
 * see no change. If a learner edits colours on top of Original (`overrides`), the variant's colours are the starting point.
 */
import { ORIGINAL_ID, type FontId, type Hex, type ThemeColors, type ThemeDefinition, type ThemeFonts, type ThemeMode, type TokenMap } from "./types";
import { AA_LARGE, AA_TEXT, bestOn, BLACK, contrastRatio, ensureContrast, mix, normalizeHex, over, parseHex, toHex, toTriple, WHITE, type Rgb } from "./contrast";

export { ORIGINAL_ID };

/** Optional fields a preset may carry beyond the frozen `ThemeDefinition` (the shared types file stays untouched). */
export interface PresetExtras {
  /** Highlight used for the selected state and focus accents instead of `accent` (Arctic Light: Signal Mint). Never used as text. */
  highlight?: Hex;
  /** Exact surface ramp values when a palette specifies them (Arctic Light: Pale Ice for `soft`). */
  ramp?: Partial<Record<"raised" | "overlay" | "soft", Hex>>;
}
export type ExtendedThemeDefinition = ThemeDefinition & PresetExtras;

/** Resolves a font id to a complete CSS font-family value (with system fallbacks). Theme Studio passes its catalogue lookup here. */
export type FontStackResolver = (id: FontId, role: "heading" | "body" | "code") => string | undefined;

const SYS_SANS = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const SYS_MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
/** Built-in fallback table so the defaults always resolve even with no resolver (the same stacks as site.css and the font catalogue). */
export const DEFAULT_FONT_STACKS: Record<string, string> = {
  "instrument-serif": `"Instrument Serif", "Instrument Serif Fallback", Georgia, serif`,
  inter: `"Inter", "Inter Fallback", ${SYS_SANS}`,
  "jetbrains-mono": `"JetBrains Mono", "JetBrains Mono Fallback", ${SYS_MONO}`,
  "system-sans": SYS_SANS,
  "system-mono": SYS_MONO,
};

/** Status colours before nudging, per mode. Equal to the ledger's values in site.css. */
const STATUS_BASE: Record<ThemeMode, Record<"success" | "warn" | "danger" | "info", Rgb>> = {
  dark: { success: [112, 196, 142], warn: [228, 178, 76], danger: [242, 112, 104], info: [128, 168, 200] },
  light: { success: [24, 104, 60], warn: [146, 78, 8], danger: [176, 36, 36], info: [40, 84, 128] },
};

export interface DerivedPalette {
  mode: ThemeMode;
  bg: Rgb;
  raised: Rgb;
  overlay: Rgb;
  soft: Rgb;
  ink: Rgb;
  inkMuted: Rgb;
  inkFaint: Rgb;
  hover: Rgb;
  /** The control edge (inputs, secondary buttons): 3:1 against every surface. */
  borderStrong: Rgb;
  /** The cold end of the heat ramp and the second data series. */
  steel: Rgb;
  /** The hot end of the ramp: a fill or a border, never text. */
  hot: Rgb;
  /** heat-0 (nothing yet) to heat-4 (hot). Levels 1 to 4 hold 3:1 against the page. */
  heat: Rgb[];
  accent: Rgb;
  accentMuted: Rgb;
  secondary: Rgb;
  primary: Rgb;
  primaryFg: Rgb;
  onAccent: Rgb;
  cta: Rgb;
  onCta: Rgb;
  success: Rgb;
  warn: Rgb;
  danger: Rgb;
  info: Rgb;
  focus: Rgb;
  scrim: Rgb;
  selected: Rgb;
  disabled: Rgb;
  border: Rgb;
  code: { bg: Rgb; fg: Rgb; keyword: Rgb; string: Rgb; number: Rgb; comment: Rgb };
  chart: { grid: Rgb; tick: Rgb; series: Rgb[] };
}

const need = (hex: Hex, fallback: Hex): Rgb => parseHex(hex) ?? (parseHex(fallback) as Rgb);

export function effectiveColors(def: ThemeDefinition, overrides?: Partial<ThemeColors>): ThemeColors {
  const out = { ...def.colors };
  if (overrides) for (const k of Object.keys(overrides) as (keyof ThemeColors)[]) {
    const v = overrides[k];
    if (typeof v === "string" && normalizeHex(v)) out[k] = normalizeHex(v) as Hex; // ignore invalid override text instead of throwing
  }
  return out;
}

/** The numeric palette behind `deriveTokens`. */
export function derivePalette(def: ExtendedThemeDefinition, overrides?: Partial<ThemeColors>): DerivedPalette {
  const c = effectiveColors(def, overrides);
  const mode = def.mode;
  const dark = mode === "dark";
  const bg = need(c.background, dark ? "#11100f" : "#f6f2ea");
  const card = need(c.surface, dark ? "#191715" : "#fcfaf5");
  const ink = need(c.text, dark ? "#eee8dc" : "#1c1916");
  const inkMuted = need(c.textMuted, dark ? "#b0a89a" : "#524c42");
  const accent = need(c.accent, dark ? "#ff6f31" : "#aa3004");
  const primary = need(c.primary, dark ? "#eee8dc" : "#1c1916");
  const secondary = need(c.secondary, dark ? "#849cac" : "#3e5868");
  const border = need(c.border, dark ? "#2c2a28" : "#d8d4cc");

  // Surface ramp: raised = the learner's card colour; overlay and soft step toward the text colour (or use the preset's exact values).
  const raised = def.ramp?.raised ? need(def.ramp.raised, c.surface) : card;
  const overlay = def.ramp?.overlay ? need(def.ramp.overlay, c.surface) : mix(raised, ink, dark ? 0.035 : 0.05);
  const soft = def.ramp?.soft ? need(def.ramp.soft, c.surface) : mix(raised, ink, dark ? 0.085 : 0.115);
  const ramp = [bg, raised, overlay, soft];

  const inkFaint = ensureContrast(mix(inkMuted, bg, 0.2), ramp, AA_TEXT);
  const accentMuted = ensureContrast(mix(accent, ink, 0.28), ramp, AA_TEXT);

  const lightFg = WHITE;
  const darkFg = mix(dark ? bg : ink, BLACK, 0.45);
  // Text on a filled accent: white or the tinted dark, whichever reads better; pure black when neither reaches AA on a mid-tone fill.
  const on = (fill: Rgb): Rgb => {
    const a = contrastRatio(lightFg, fill) >= contrastRatio(darkFg, fill) ? lightFg : darkFg;
    return contrastRatio(a, fill) >= AA_TEXT ? a : contrastRatio(BLACK, fill) >= contrastRatio(WHITE, fill) ? BLACK : WHITE;
  };
  const onAccent = on(accent);
  const onCta = on(primary);

  const status = STATUS_BASE[mode];
  const nudge = (s: Rgb): Rgb => ensureContrast(s, ramp, AA_TEXT);

  // A selected row is steel (the second colour), not the accent: the ledger keeps the accent for earned or changed state.
  const highlight = def.highlight ? need(def.highlight, c.secondary) : secondary;
  // Focus is the ink ring (site.css), as in the ledger. Ink already reads on every surface; this only guards a learner's odd choice.
  const focus = ensureContrast(ink, ramp, AA_LARGE);

  // The control edge: a mix of ink into the page, pushed until it holds 3:1 on every surface (WCAG 1.4.11).
  const borderStrong = ensureContrast(mix(bg, ink, 0.55), ramp, AA_LARGE);
  const steel = secondary;
  const rampTarget = dark ? WHITE : BLACK;
  const hot = ensureContrast(mix(accent, dark ? WHITE : accent, dark ? 0.32 : 0), [bg, raised], AA_LARGE);
  const heat: Rgb[] = [
    soft,
    ensureContrast(mix(steel, bg, 0.45), [bg, raised], AA_LARGE, rampTarget),
    ensureContrast(steel, [bg, raised], AA_LARGE),
    ensureContrast(accent, [bg, raised], AA_LARGE),
    hot,
  ];

  const code = {
    bg: need(c.editorBackground, c.surface),
    fg: need(c.editorForeground, c.text),
    keyword: need(c.editorKeyword, c.accent),
    string: need(c.editorString, c.accent),
    number: need(c.editorNumber, c.accent),
    comment: need(c.editorComment, c.textMuted),
  };

  const chartSeries = [accent, secondary, status.success, status.warn, status.info, status.danger].map((s) => ensureContrast(s, [bg, raised], AA_LARGE));

  return {
    mode, bg, raised, overlay, soft, ink, inkMuted, inkFaint, hover: ink, borderStrong, steel, hot, heat,
    accent, accentMuted, secondary, primary, primaryFg: bestOn(primary), onAccent, cta: primary, onCta,
    success: nudge(status.success), warn: nudge(status.warn), danger: nudge(status.danger), info: nudge(status.info),
    focus, scrim: dark ? mix(bg, BLACK, 0.7) : mix(ink, BLACK, 0.4), selected: highlight, disabled: mix(ink, bg, 0.55), border,
    code, chart: { grid: mix(bg, ink, 0.1), tick: inkMuted, series: chartSeries },
  };
}

/** One labelled contrast requirement computed from a palette. `min` is the WCAG threshold the pair must reach. */
export interface PaletteCheck { id: string; label: string; fg: Rgb; bg: Rgb; ratio: number; min: number; pass: boolean; kind: "text" | "ui" | "decor" }

/**
 * Every text/background pair that matters, from the derived palette. Used by the preset tests and by Theme Studio's warnings.
 * `decor` pairs (border visibility) use a lower floor (1.1; Original ships at about 1.12 to 1.17): borders separate, they do not carry information alone.
 */
export function auditContrast(p: DerivedPalette): PaletteCheck[] {
  const out: PaletteCheck[] = [];
  const add = (id: string, label: string, fg: Rgb, bg: Rgb, min: number, kind: PaletteCheck["kind"] = "text") => {
    const ratio = contrastRatio(fg, bg);
    out.push({ id, label, fg, bg, ratio, min, pass: ratio >= min, kind });
  };
  const surfaces: [string, Rgb][] = [["background", p.bg], ["surface", p.raised], ["overlay", p.overlay], ["soft surface", p.soft]];
  for (const [n, s] of surfaces) {
    add(`text/${n}`, `Text on ${n}`, p.ink, s, AA_TEXT);
    add(`muted/${n}`, `Muted text on ${n}`, p.inkMuted, s, AA_TEXT);
    add(`faint/${n}`, `Faint text on ${n}`, p.inkFaint, s, AA_TEXT);
    add(`accent/${n}`, `Accent text on ${n}`, p.accent, s, AA_TEXT);
    add(`accent-muted/${n}`, `Muted accent text on ${n}`, p.accentMuted, s, AA_TEXT);
    for (const k of ["success", "warn", "danger", "info"] as const) add(`${k}/${n}`, `${k} text on ${n}`, p[k], s, AA_TEXT);
    add(`focus/${n}`, `Focus ring on ${n}`, p.focus, s, AA_LARGE, "ui");
  }
  add("on-accent/accent", "Text on accent fill", p.onAccent, p.accent, AA_TEXT);
  add("on-cta/cta", "Text on primary button", p.onCta, p.cta, AA_TEXT);
  for (const k of ["success", "warn", "danger"] as const) add(`on-accent/${k}`, `Text on ${k} fill`, p.onAccent, p[k], AA_TEXT);
  const selectedTint = over(p.selected, 0.14, p.raised);
  add("text/selected", "Text on selected row", p.ink, selectedTint, AA_TEXT);
  add("accent/selected", "Accent text on selected row", p.accent, selectedTint, AA_TEXT);
  for (const [n, s] of surfaces) add(`border-strong/${n}`, `Control edge on ${n}`, p.borderStrong, s, AA_LARGE, "ui");
  p.heat.slice(1).forEach((h, i) => add(`heat/${i + 1}`, `Heat level ${i + 1}`, h, p.bg, AA_LARGE, "ui"));
  add("border/surface", "Border against surface", p.border, p.raised, 1.1, "decor");
  add("border/background", "Border against background", p.border, p.bg, 1.1, "decor");
  add("code/fg", "Code text", p.code.fg, p.code.bg, AA_TEXT);
  for (const k of ["keyword", "string", "number", "comment"] as const) add(`code/${k}`, `Code ${k}`, p.code[k], p.code.bg, AA_TEXT);
  p.chart.series.forEach((s, i) => add(`chart/${i + 1}`, `Chart series ${i + 1}`, s, p.raised, AA_LARGE, "ui"));
  return out;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** What the site renders with no Studio font choice. A token is written only when a choice DIFFERS from this, so a default theme emits no font CSS at all. */
const FONT_DEFAULTS = { heading: "instrument-serif", body: "inter", code: "jetbrains-mono", headingWeight: 400, bodyWeight: 400, codeWeight: 400, bodyScale: 1, codeSizePx: 14 } as const;

function fontTokens(def: ThemeDefinition, fonts: Partial<ThemeFonts> | undefined, resolve?: FontStackResolver): TokenMap {
  const f: Partial<ThemeFonts> = { ...(def.fonts ?? {}), ...(fonts ?? {}) };
  const out: TokenMap = {};
  const fam = (id: FontId | undefined, role: "heading" | "body" | "code") => (id && id !== FONT_DEFAULTS[role] ? resolve?.(id, role) ?? DEFAULT_FONT_STACKS[id] : undefined);
  const h = fam(f.heading, "heading");
  const b = fam(f.body, "body");
  const c = fam(f.code, "code");
  if (h) out["--font-heading"] = h;
  if (b) out["--font-body"] = b;
  if (c) out["--font-code"] = c;
  // Weights, scale and code size come from the learner or a preset: clamp to the supported ranges so a bad stored value cannot break layout.
  const w = (n: number | undefined, def: number) => (typeof n === "number" && Number.isFinite(n) && n !== def ? String(clamp(Math.round(n / 100) * 100, 100, 900)) : undefined);
  const hw = w(f.headingWeight, FONT_DEFAULTS.headingWeight);
  const bw = w(f.bodyWeight, FONT_DEFAULTS.bodyWeight);
  const cw = w(f.codeWeight, FONT_DEFAULTS.codeWeight);
  if (hw) out["--font-weight-heading"] = hw;
  if (bw) out["--font-weight-body"] = bw;
  if (cw) out["--font-weight-code"] = cw;
  if (typeof f.bodyScale === "number" && Number.isFinite(f.bodyScale) && f.bodyScale !== FONT_DEFAULTS.bodyScale) out["--font-scale"] = String(Math.round(clamp(f.bodyScale, 0.9, 1.2) * 1000) / 1000);
  if (typeof f.codeSizePx === "number" && Number.isFinite(f.codeSizePx) && f.codeSizePx !== FONT_DEFAULTS.codeSizePx) out["--code-size"] = `${Math.round(clamp(f.codeSizePx, 12, 20))}px`;
  return out;
}

const rgba = (c: Rgb, a: number) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])} / ${a})`;

function colorTokens(p: DerivedPalette): TokenMap {
  const dark = p.mode === "dark";
  const t = toTriple;
  const shadowInk: Rgb = dark ? BLACK : p.ink;
  return {
    "--color-surface": t(p.bg),
    "--color-surface-raised": t(p.raised),
    "--color-surface-overlay": t(p.overlay),
    "--color-surface-soft": t(p.soft),
    "--color-border": toHex(p.border),
    "--color-border-strong": toHex(p.borderStrong),
    "--color-accent": t(p.accent),
    "--color-accent-muted": t(p.accentMuted),
    "--color-secondary": t(p.secondary),
    "--color-steel": t(p.steel),
    "--color-hot": t(p.hot),
    "--color-brand": t(p.primary),
    "--color-brand-fg": t(p.primaryFg),
    "--color-mark": t(p.ink),
    "--color-mark-ember": t(p.accent),
    "--color-on-accent": t(p.onAccent),
    "--color-success": t(p.success),
    "--color-warn": t(p.warn),
    "--color-danger": t(p.danger),
    "--color-info": t(p.info),
    "--color-ink": t(p.ink),
    "--color-ink-muted": t(p.inkMuted),
    "--color-ink-faint": t(p.inkFaint),
    "--color-hover": t(p.hover),
    "--color-cta": t(p.cta),
    "--color-on-cta": t(p.onCta),
    "--color-focus": t(p.focus),
    "--color-selected": t(p.selected),
    "--color-code-bg": t(p.code.bg),
    "--color-code-fg": t(p.code.fg),
    "--color-code-keyword": t(p.code.keyword),
    "--color-code-string": t(p.code.string),
    "--color-code-number": t(p.code.number),
    "--color-code-comment": t(p.code.comment),
    ...Object.fromEntries(p.heat.map((h, i) => [`--heat-${i}`, t(h)])),
    "--bg": toHex(p.bg),
    // Panels stay hairlines, nothing glows (--shadow-panel and --shadow-glow are none in site.css and are not touched). Overlays keep a soft shadow.
    "--shadow-soft": `0 10px 28px ${rgba(shadowInk, dark ? 0.35 : 0.09)}`,
    "--shadow-overlay": `0 0 0 1px ${rgba(p.ink, dark ? 0.1 : 0.06)}, 0 24px 56px ${rgba(shadowInk, dark ? 0.55 : 0.18)}`,
    "--scrollbar": rgba(p.ink, 0.14),
    "--scrollbar-hover": rgba(p.ink, 0.26),
    "--chart-grid": toHex(p.chart.grid),
    "--chart-tick": toHex(p.chart.tick),
    "--chart-tooltip-bg": toHex(p.raised),
    "--chart-tooltip-border": toHex(p.border),
    "--chart-bar-muted": toHex(p.soft),
    "--chart-bar-accent": toHex(p.steel),
    "--chart-bar-success": toHex(p.chart.series[2]),
    ...Object.fromEntries(p.chart.series.map((s, i) => [`--chart-${i + 1}`, toHex(s)])),
  };
}

/**
 * Tokens for the active theme. Empty for pure Original (no overrides, no fonts): the stylesheet already holds its values.
 * `resolveFamily` maps font ids to CSS stacks (Theme Studio passes its catalogue); the three default ids resolve without it.
 */
export function deriveTokens(def: ThemeDefinition, overrides?: Partial<ThemeColors>, fonts?: Partial<ThemeFonts>, resolveFamily?: FontStackResolver): TokenMap {
  const hasOverrides = !!overrides && Object.keys(overrides).length > 0;
  if (def.id === ORIGINAL_ID) {
    const f = fontTokens({ ...def, fonts: undefined }, fonts, resolveFamily);
    if (!hasOverrides) return f;
    return { ...colorTokens(derivePalette(def, overrides)), ...f };
  }
  return { ...colorTokens(derivePalette(def, overrides)), ...fontTokens(def, fonts, resolveFamily) };
}

/** Like `deriveTokens` but derives colours even for Original. For scoped previews (a theme card, a before/after) only. */
export function deriveFullTokens(def: ThemeDefinition, overrides?: Partial<ThemeColors>, fonts?: Partial<ThemeFonts>, resolveFamily?: FontStackResolver): TokenMap {
  return { ...colorTokens(derivePalette(def, overrides)), ...fontTokens(def, fonts, resolveFamily) };
}
