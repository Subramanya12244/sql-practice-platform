// theme-exempt-file: this file IS the theme data (the palettes)
/**
 * Built-in themes. Data only. Every preset is audited by src/test/siteThemePresets.test.ts: WCAG AA for text, muted
 * text, accent as text, on-accent fills, code colours, status colours, focus ring and chart colours, computed from this data.
 *
 *   original         "Forged ledger", the original orange and black (owner decision D4): exactly what the site ships, two variants (charcoal and bone, paper). `deriveTokens` returns {} for it;
 *                    its CSS lives in site.css. The colours below DESCRIBE those values (a test compares them with site.css) so the Studio
 *                    can show and edit a copy. Ember is its accent; bone (charcoal on paper) is its "primary" (the action fill).
 *   arctic-light     the owner's palette (Deep Petrol, Ocean Teal, Signal Mint, Pale Ice, Cloud Background), exact hex values.
 *   ocean-dark, forest-technical, minimal-light, midnight
 *   forge-ember      an orange primary and accent on a warmer charcoal.
 *
 * The presets change colours only. Corners (chamfer, 0 to 2 px radius), rules and the type scale are the ledger's shape and stay.
 * To add a preset: append a `ThemeDefinition` here, run the preset test, adjust until it passes.
 */
import { ORIGINAL_ID, type ThemeColors, type ThemeDefinition, type ThemeMode } from "./types";
import type { ExtendedThemeDefinition } from "./derive";

export interface PresetDefinition extends ExtendedThemeDefinition {
  /** One line for the preset picker. */
  description: string;
  /** Original only: the two variants. `colors` equals `variants.dark`. */
  variants?: Record<ThemeMode, ThemeColors>;
}

/** Arctic Light palette, exactly as specified by the owner. */
export const ARCTIC = {
  deepPetrol: "#153c4a",
  oceanTeal: "#247d91",
  signalMint: "#63d6c2",
  paleIce: "#dcefeb",
  cloud: "#f4f8f7",
} as const;

const ORIGINAL_DARK: ThemeColors = {
  primary: "#eee8dc", // bone: Button primary is bone on charcoal
  secondary: "#849cac", // steel
  accent: "#ff6f31", // ember
  background: "#11100f",
  surface: "#191715",
  text: "#eee8dc",
  textMuted: "#b0a89a",
  border: "#2c2a28", // rgba(238,232,220,0.12) over the page, as shipped
  editorBackground: "#11100f",
  editorForeground: "#eee8dc",
  editorKeyword: "#849cac",
  editorString: "#e4b24c",
  editorNumber: "#70c48e",
  editorComment: "#b0a89a",
};

const ORIGINAL_LIGHT: ThemeColors = {
  primary: "#1c1916", // charcoal on paper
  secondary: "#3e5868",
  accent: "#aa3004",
  background: "#f6f2ea",
  surface: "#fcfaf5",
  text: "#1c1916",
  textMuted: "#524c42",
  border: "#d8d4cc", // rgba(28,25,22,0.14) over the page, as shipped
  editorBackground: "#fcfaf5",
  editorForeground: "#1c1916",
  editorKeyword: "#3e5868",
  editorString: "#924e08",
  editorNumber: "#186c3c",
  editorComment: "#524c42",
};

export const ORIGINAL_VARIANTS: Record<ThemeMode, ThemeColors> = { dark: ORIGINAL_DARK, light: ORIGINAL_LIGHT };
/** The ledger's exact overlay and soft surfaces (site.css), so a copy of Original keeps the same ramp. */
const ORIGINAL_RAMPS: Record<ThemeMode, NonNullable<ExtendedThemeDefinition["ramp"]>> = {
  dark: { overlay: "#221f1c", soft: "#2e2a25" },
  light: { overlay: "#eee9de", soft: "#e2dccf" },
};

export const ORIGINAL_NAME = "Forged ledger";

/** Original as a ThemeDefinition for one variant: the shape `deriveTokens`, `applyTheme` and the store pass around. */
export function originalDefinition(mode: ThemeMode): ExtendedThemeDefinition {
  return { id: ORIGINAL_ID, name: ORIGINAL_NAME, mode, colors: { ...ORIGINAL_VARIANTS[mode] }, ramp: ORIGINAL_RAMPS[mode], builtIn: true };
}

export const PRESETS: PresetDefinition[] = [
  {
    id: ORIGINAL_ID,
    name: ORIGINAL_NAME,
    description: "The original orange and black: warm charcoal with an ember-orange accent and bone buttons, plus a paper variant.",
    mode: "dark",
    colors: ORIGINAL_DARK,
    variants: ORIGINAL_VARIANTS,
    builtIn: true,
  },
  {
    id: "arctic-light",
    name: "Arctic Light",
    description: "Cool, airy light theme: Deep Petrol text, Ocean Teal actions, Signal Mint highlights on Cloud and Pale Ice.",
    mode: "light",
    colors: {
      primary: ARCTIC.oceanTeal,
      secondary: "#2f6f8f",
      accent: "#1a6678",
      background: ARCTIC.cloud,
      surface: "#ffffff",
      text: ARCTIC.deepPetrol,
      textMuted: "#3c5c68",
      border: "#b9d2ce",
      editorBackground: "#ffffff",
      editorForeground: ARCTIC.deepPetrol,
      editorKeyword: "#1a6678",
      editorString: "#8a4b12",
      editorNumber: "#6b3fa0",
      editorComment: "#4f6e78",
    },
    highlight: ARCTIC.signalMint,
    ramp: { overlay: "#edf5f3", soft: ARCTIC.paleIce },
    builtIn: true,
  },
  {
    id: "ocean-dark",
    name: "Ocean Dark",
    description: "Deep blue surfaces with a bright cyan accent.",
    mode: "dark",
    colors: {
      primary: "#3da5ff",
      secondary: "#8aa8ff",
      accent: "#4cc2ff",
      background: "#081626",
      surface: "#0e2540",
      text: "#e6f1fa",
      textMuted: "#a3bbd1",
      border: "#25476b",
      editorBackground: "#091b30",
      editorForeground: "#dce9f5",
      editorKeyword: "#5cc8ff",
      editorString: "#f2c078",
      editorNumber: "#b9a6ff",
      editorComment: "#8fa7bf",
    },
    builtIn: true,
  },
  {
    id: "forest-technical",
    name: "Forest Technical",
    description: "Green-black surfaces and a calm mint accent, built for long reading sessions.",
    mode: "dark",
    colors: {
      primary: "#4fb97f",
      secondary: "#d3bd62",
      accent: "#62d594",
      background: "#0d1511",
      surface: "#141f19",
      text: "#e4eee7",
      textMuted: "#a2b6a9",
      border: "#2a3d32",
      editorBackground: "#0a110d",
      editorForeground: "#dfeae3",
      editorKeyword: "#6fdb9f",
      editorString: "#e6bd6e",
      editorNumber: "#8ec8ee",
      editorComment: "#8da294",
    },
    builtIn: true,
  },
  {
    id: "minimal-light",
    name: "Minimal Light",
    description: "Near-white paper, black actions, one blue accent. No decoration.",
    mode: "light",
    colors: {
      primary: "#18181b",
      secondary: "#5b21b6",
      accent: "#1d4ed8",
      background: "#fafafa",
      surface: "#ffffff",
      text: "#18181b",
      textMuted: "#52525b",
      border: "#d4d4d8",
      editorBackground: "#f6f6f7",
      editorForeground: "#18181b",
      editorKeyword: "#1d4ed8",
      editorString: "#9a3412",
      editorNumber: "#6d28d9",
      editorComment: "#5b5b66",
    },
    builtIn: true,
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Near-black with an indigo-violet accent. High contrast, low glare.",
    mode: "dark",
    colors: {
      primary: "#8b7cff",
      secondary: "#5eead4",
      accent: "#a99fff",
      background: "#05060d",
      surface: "#0c0e1b",
      text: "#eaebf6",
      textMuted: "#a7aac6",
      border: "#272b47",
      editorBackground: "#080a14",
      editorForeground: "#e4e5f3",
      editorKeyword: "#b3a9ff",
      editorString: "#f0c987",
      editorNumber: "#7fe3d0",
      editorComment: "#8e92b0",
    },
    builtIn: true,
  },
  {
    id: "forge-ember",
    name: "Forge Ember",
    description: "An orange primary and accent on a warm charcoal.",
    mode: "dark",
    colors: {
      primary: "#ff7a2f",
      secondary: "#e3b25a",
      accent: "#ff9150",
      background: "#14110f",
      surface: "#1d1916",
      text: "#f3ebe3",
      textMuted: "#b8aa9d",
      border: "#3b332c",
      editorBackground: "#100d0b",
      editorForeground: "#efe6dd",
      editorKeyword: "#ff9a5c",
      editorString: "#e8c27b",
      editorNumber: "#9fd0a4",
      editorComment: "#9c8f84",
    },
    builtIn: true,
  },
];

export const PRESET_IDS = PRESETS.map((p) => p.id);

export function getPreset(id: string): PresetDefinition | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** Resolve an id against the built-ins then the learner's custom themes. Unknown id: Original (dark). */
export function resolveTheme(id: string, custom: readonly ThemeDefinition[] = [], originalMode: ThemeMode = "dark"): ThemeDefinition {
  if (id === ORIGINAL_ID) return originalDefinition(originalMode);
  return getPreset(id) ?? custom.find((t) => t.id === id) ?? originalDefinition(originalMode);
}
