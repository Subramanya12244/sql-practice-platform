/**
 * Theme Studio: shared types (the one shape the derivation, the store, the runtime and the UI agree on). Add fields only as optional.
 *
 * Persistence (additive, never replaces the legacy key):
 *   `sqlp.theme`            legacy: "dark" | "light" | "system". Still read and written for the Original preset.
 *   `sqlp.themeStudio.v1`   JSON `ThemePrefs` (below). Invalid or outdated JSON is ignored, never thrown on.
 *   `sqlp.themeStudio.css`  last computed CSS variable block (string) so the pre-paint script can apply a non-Original theme
 *                           before first paint without bundling the derivation code in the HTML head.
 */

/** "#rrggbb" (lower case, 6 digits). The only colour format stored. Validation lives in `lib/theme/color.ts` (B). */
export type Hex = string;

export type ThemeMode = "dark" | "light";

/** What a learner can edit. Everything else (surface ramps, hover, status colours, shadows, chart colours) is derived (A). */
export interface ThemeColors {
  primary: Hex; // brand / main call to action
  secondary: Hex;
  accent: Hex; // interactive accent: links, focus ring, selected state
  background: Hex; // page background
  surface: Hex; // cards and panels
  text: Hex; // main text
  textMuted: Hex; // secondary text
  border: Hex;
  editorBackground: Hex;
  editorForeground: Hex;
  editorKeyword: Hex;
  editorString: Hex;
  editorNumber: Hex;
  editorComment: Hex;
}
export type ThemeColorKey = keyof ThemeColors;

export type FontId = string; // key of `FONT_CATALOG` in `lib/theme/fonts.ts` (B)

export interface ThemeFonts {
  heading: FontId; // default "instrument-serif" (ORIGINAL_FONTS) for new custom themes
  body: FontId; // default "inter"
  code: FontId; // default "jetbrains-mono"
  headingWeight: number; // only weights the chosen family supports
  bodyWeight: number;
  codeWeight: number;
  bodyScale: number; // 0.9 to 1.2, multiplies the root font size
  codeSizePx: number; // 12 to 20, editor font size
}

export interface ThemeDefinition {
  id: string; // built-ins: "original", "arctic-light", "ocean-dark", "forest-technical", "minimal-light", "midnight", "forge-ember"; custom: "custom-<random>"
  name: string;
  mode: ThemeMode; // sets html.dark / html.light and color-scheme (Tailwind `dark:` utilities keep working)
  colors: ThemeColors;
  /** Default fonts of a preset; the learner's own font choice (ThemePrefs.fonts) overrides. */
  fonts?: Partial<ThemeFonts>;
  builtIn: boolean;
}

/** Persisted preference object (`sqlp.themeStudio.v1`). */
export interface ThemePrefs {
  version: 1;
  /** Active theme id. Missing/unknown id falls back to "original". */
  activeId: string;
  /** Only when activeId === "original": which of its two variants. Mirrors legacy `sqlp.theme`. */
  originalVariant?: ThemeMode | "system";
  customThemes: ThemeDefinition[]; // builtIn:false
  /** Per-colour tweaks applied on top of the active theme without saving it as a custom theme (live edits). */
  overrides?: Partial<ThemeColors>;
  fonts?: Partial<ThemeFonts>;
}

/** Output of the derivation (A): every semantic CSS variable, ready to write onto <html>. Keys include the leading `--`. */
export type TokenMap = Record<string, string>;

/** Id of the built-in default ("Forged ledger"). A value, so the lightweight modules that need it do not pull in the derivation. */
export const ORIGINAL_ID = "original";
