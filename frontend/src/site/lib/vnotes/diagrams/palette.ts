/**
 * Colour roles for the Visual Notes renderers (Knowledge Library stage 2, Agent D).
 *
 * Renderers ask for a ROLE (`ctx.color("muted")`, `ctx.ink("warning")`), never a theme colour:
 *   - target "pdf" (and palette "fixed") resolves a role to the fixed print ink of ink.ts, so PDFs, PNG/SVG downloads and
 *     resvg renders are byte-for-byte what they were before roles existed;
 *   - target "web" (palette "css") emits `var(--vn-<role>, <hex>)` inside a `style` attribute. With no variable defined
 *     the hex fallback applies, so the light sheet looks exactly as before. A sheet that defines the variables (the
 *     Knowledge Library "slate" sheet under the dark site theme) recolours text, strokes and fills at once.
 *
 * Why a `style` attribute and not `fill="var(...)"`: Chrome accepts var() in both (spiked 2026-12-10, Playwright channel
 * chrome), but var() in a presentation attribute is not guaranteed by the CSS Variables spec (presentation attributes are
 * parsed with the property grammar) and has been unreliable in WebKit, whereas var() in a style declaration is supported
 * by every engine with custom properties (Safari 9.1+). resvg (and svg-to-pdfkit) understand neither form, which is why
 * PDF, PNG export and the resvg design-review script use the fixed palette. `stroke-dasharray` stays an attribute: the
 * Player's CSS selects dashed strokes with `[stroke-dasharray]`.
 *
 * Semantic tones never follow the theme primary: the definition blue is blue in every theme (meaning stays constant).
 * Every slate text ink keeps >= 4.5:1 on the slate sheet and on its own wash (tested in klibDiagrams.test.ts).
 */
import { INK, PAPER, TIP } from "../ink";

export type InkRole = "definition" | "result" | "warning" | "advanced" | "tip";
export type ColorRole =
  | "graphite" | "muted" | "faint" | "sheet" | "code-bg" | "highlight" | "sticky" | "light" | "graphite-wash" | "rule"
  | `ink-${InkRole}` | `wash-${InkRole}`;
export type PaletteMode = "fixed" | "css";

/** The light sheet: exactly the values the renderers have always used (ink.ts plus the few local constants). */
export const LIGHT: Record<ColorRole, string> = {
  graphite: INK.graphite.ink,
  muted: "#55555b",
  faint: "#b9bcc4",
  sheet: PAPER.sheet,
  "code-bg": "#f6f4ee",
  highlight: INK.highlight.wash,
  sticky: "#fff4bf",
  light: "#8d8f97",
  "graphite-wash": INK.graphite.wash,
  rule: PAPER.rule,
  "ink-definition": INK.definition.ink,
  "ink-result": INK.result.ink,
  "ink-warning": INK.warning.ink,
  "ink-advanced": INK.advanced.ink,
  "ink-tip": TIP.ink,
  "wash-definition": INK.definition.wash,
  "wash-result": INK.result.wash,
  "wash-warning": INK.warning.wash,
  "wash-advanced": INK.advanced.wash,
  "wash-tip": TIP.wash,
};

/**
 * The dark "slate sheet" (chalk on a slate board). Only used on screen, under the site's dark theme, inside a Knowledge
 * Library sheet; print and PDF stay light.
 */
export const SLATE: Record<ColorRole, string> = {
  graphite: "#e8e6e1",
  muted: "#a9aeb7",
  faint: "#4b525c",
  sheet: "#1f2328",
  "code-bg": "#272c32",
  highlight: "#463a10",
  sticky: "#3b3520",
  light: "#8a9099",
  "graphite-wash": "#2a3036",
  rule: "#2c323a",
  "ink-definition": "#8cbcf0",
  "ink-result": "#7fd19f",
  "ink-warning": "#f2a86b",
  "ink-advanced": "#c9a8f0",
  "ink-tip": "#8cbcf0",
  "wash-definition": "#1d3048",
  "wash-result": "#1b3a2a",
  "wash-warning": "#3f2b1b",
  "wash-advanced": "#302543",
  "wash-tip": "#1b2c40",
};

export const ROLES = Object.keys(LIGHT) as ColorRole[];
export const cssVarName = (role: ColorRole) => `--vn-${role}`;
export const cssColor = (role: ColorRole) => `var(${cssVarName(role)},${LIGHT[role]})`;

/** Hex → role, so colours that existing renderers pass as fixed hex constants map onto their role (first role wins). */
const BY_HEX = new Map<string, ColorRole>();
for (const r of ROLES) if (!BY_HEX.has(LIGHT[r].toLowerCase())) BY_HEX.set(LIGHT[r].toLowerCase(), r);
export const roleOfHex = (hex: string): ColorRole | undefined => BY_HEX.get(hex.toLowerCase());

/** Resolve a colour value for output: a role name, a known palette hex, or any other literal (kept as is). */
export function paint(value: string, mode: PaletteMode): string {
  if (mode === "fixed") return (LIGHT as Record<string, string>)[value] ?? value;
  if (value.startsWith("var(")) return value;
  const role = (value in LIGHT ? value : roleOfHex(value)) as ColorRole | undefined;
  return role ? cssColor(role) : value;
}

/** CSS declarations that switch a subtree to a palette (`--vn-graphite: #e8e6e1; ...`). */
export const paletteDecls = (p: Record<ColorRole, string>) => ROLES.map((r) => `${cssVarName(r)}:${p[r]}`).join(";");

/** WCAG 2 contrast ratio of two #rrggbb colours. */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

type AnyTone = "graphite" | "highlight" | InkRole;
/** CSS colour of a tone's ink for HTML blocks (light value as fallback, so pages without the variables look unchanged). */
export const toneInkCss = (tone?: AnyTone | null) =>
  !tone || tone === "graphite" || tone === "highlight" ? cssColor("graphite") : cssColor(`ink-${tone}`);
/** CSS colour of a tone's wash for HTML blocks (graphite → its light grey wash, highlight → marker yellow). */
export const toneWashCss = (tone?: AnyTone | null) =>
  !tone || tone === "graphite" ? cssColor("graphite-wash") : tone === "highlight" ? cssColor("highlight") : cssColor(`wash-${tone}`);
