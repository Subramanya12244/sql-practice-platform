/* theme-exempt-file: Monaco colour tables of the forged-ledger palette (Monaco cannot read CSS variables); Studio themes are generated from the active theme colours below */
/**
 * Monaco themes for "the forged ledger" (Phase 4B). Monaco cannot read CSS variables, so the palette is copied here from the tokens
 * in site.css and pinned by src/test/siteMonacoTheme.test.ts (every text colour keeps 4.5:1 against its editor background).
 *
 *   dark  : editor sits on the page charcoal (--color-surface 17 16 15) inside the raised frame, so it reads as the one sunk surface.
 *   light : editor sits on the paper's raised tone (--color-surface-raised 252 250 245), the lightest sheet.
 *
 * Syntax colour is deliberately quiet and carries meaning by weight as well as hue: keywords are steel and bold, strings amber,
 * numbers green, comments italic. There is no ember in the editor: ember means earned or changed, never syntax. Registered once per page.
 * A saved Theme Studio theme gets a generated theme from its own editor colours instead (`editorThemeFor`, below).
 */
import { AA_LARGE, AA_TEXT, ensureContrast, mix, parseHex, toHex, type Rgb } from "./theme/contrast";
import type { ThemeColors, ThemeMode } from "./theme/types";

type Monaco = typeof import("monaco-editor");
let defined = false;

export const FORGE_THEMES = { dark: "forge-dark", light: "forge-light" } as const;

/** The palette, exported so the contrast test reads the same numbers the editor uses. Six hex digits, no alpha. */
export const FORGE_PALETTE = {
  dark: {
    background: "#11100f",
    lineHighlight: "#191715",
    foreground: "#eee8dc",
    lineNumber: "#928a7c",
    lineNumberActive: "#b0a89a",
    keyword: "#849cac",
    string: "#e4b24c",
    number: "#70c48e",
    comment: "#b0a89a",
    predefined: "#a9bfcc",
    operator: "#b0a89a",
    cursor: "#eee8dc",
    widget: "#191715",
    widgetSelected: "#2e2a25",
    guide: "#3a3631",
  },
  light: {
    background: "#fcfaf5",
    lineHighlight: "#f6f2ea",
    foreground: "#1c1916",
    lineNumber: "#6e675c",
    lineNumberActive: "#524c42",
    keyword: "#3e5868",
    string: "#924e08",
    number: "#186c3c",
    comment: "#524c42",
    predefined: "#2f4a59",
    operator: "#524c42",
    cursor: "#1c1916",
    widget: "#f6f2ea",
    widgetSelected: "#e2dccf",
    guide: "#d6cfbf",
  },
} as const;

const hex = (c: string) => c.slice(1);
const bare = (h: string) => h.replace(/^#/, "");
const rgbOf = (h: string): Rgb => parseHex(h) ?? [0, 0, 0];
const blend = (a: string, b: string, t: number) => toHex(mix(rgbOf(a), rgbOf(b), t));

/** Status red of the site tokens (--color-danger in site.css), used only for a bracket that closes nothing. */
const DANGER: Record<ThemeMode, string> = { dark: "#f27068", light: "#b02424" };

/**
 * Bracket-pair and bracket-match colours (audit A-05), derived from the theme's own syntax colours so nested parentheses stay in
 * the palette instead of Monaco's default gold / orchid / blue. Levels 1-3 are the keyword, string and number hues pulled a fifth
 * toward the text colour (a bracket is punctuation, not a token); every one is kept at 4.5:1 or more on the editor background and
 * on the highlighted line, because a bracket is text. Monaco cycles through the non-transparent levels, so 4-6 are cleared.
 * The matching pair gets a faint keyword wash and a border of at least 3:1 (WCAG 1.4.11, a UI cue, not text).
 */
export function bracketColors(t: { background: string; lineHighlight: string; foreground: string; keyword: string; string: string; number: string; matchBorder: string; mode: ThemeMode }) {
  const bgs = [rgbOf(t.background), rgbOf(t.lineHighlight)];
  // A small margin over the floor: ensureContrast works on unrounded channels and toHex rounds them.
  const TEXT = AA_TEXT + 0.05;
  const level = (c: string) => toHex(ensureContrast(mix(rgbOf(c), rgbOf(t.foreground), 0.2), bgs, TEXT));
  return {
    "editorBracketHighlight.foreground1": level(t.keyword),
    "editorBracketHighlight.foreground2": level(t.string),
    "editorBracketHighlight.foreground3": level(t.number),
    "editorBracketHighlight.foreground4": "#00000000",
    "editorBracketHighlight.foreground5": "#00000000",
    "editorBracketHighlight.foreground6": "#00000000",
    "editorBracketHighlight.unexpectedBracket.foreground": toHex(ensureContrast(rgbOf(DANGER[t.mode]), bgs, TEXT)),
    "editorBracketMatch.background": `${t.keyword}${t.mode === "dark" ? "33" : "26"}`,
    "editorBracketMatch.border": toHex(ensureContrast(rgbOf(t.matchBorder), bgs, AA_LARGE + 0.05)),
  };
}

export function defineForgeThemes(monaco: Monaco) {
  if (defined) return;
  defined = true;
  for (const mode of ["dark", "light"] as const) {
    const p = FORGE_PALETTE[mode];
    monaco.editor.defineTheme(FORGE_THEMES[mode], {
      base: mode === "dark" ? ("vs-dark" as const) : ("vs" as const),
      inherit: true,
      rules: [
        { token: "", foreground: hex(p.foreground) },
        { token: "keyword", foreground: hex(p.keyword), fontStyle: "bold" },
        { token: "string", foreground: hex(p.string) },
        { token: "number", foreground: hex(p.number) },
        { token: "comment", foreground: hex(p.comment), fontStyle: "italic" },
        { token: "predefined", foreground: hex(p.predefined) },
        { token: "operator", foreground: hex(p.operator) },
        { token: "operator.sql", foreground: hex(p.operator) },
        { token: "delimiter", foreground: hex(p.operator) },
        { token: "type", foreground: hex(p.predefined) },
      ],
      colors: {
        "editor.background": p.background,
        "editor.foreground": p.foreground,
        "editorLineNumber.foreground": p.lineNumber,
        "editorLineNumber.activeForeground": p.lineNumberActive,
        "editor.lineHighlightBackground": p.lineHighlight,
        "editor.lineHighlightBorder": "#00000000",
        "editor.selectionBackground": `${p.keyword}${mode === "dark" ? "40" : "33"}`,
        "editor.inactiveSelectionBackground": `${p.keyword}22`,
        "editorCursor.foreground": p.cursor,
        "editorIndentGuide.background1": p.guide,
        "editorIndentGuide.activeBackground1": p.lineNumber,
        "editorWhitespace.foreground": p.guide,
        "editorWidget.background": p.widget,
        "editorWidget.border": p.guide,
        "editorSuggestWidget.background": p.widget,
        "editorSuggestWidget.border": p.guide,
        "editorSuggestWidget.selectedBackground": p.widgetSelected,
        "editorHoverWidget.background": p.widget,
        "editorHoverWidget.border": p.guide,
        "scrollbarSlider.background": `${p.lineNumber}33`,
        "scrollbarSlider.hoverBackground": `${p.lineNumber}55`,
        "scrollbarSlider.activeBackground": `${p.lineNumber}77`,
        "focusBorder": "#00000000",
        ...bracketColors({ background: p.background, lineHighlight: p.lineHighlight, foreground: p.foreground, keyword: p.keyword, string: p.string, number: p.number, matchBorder: p.lineNumberActive, mode }),
      },
    });
  }
}

/**
 * Editor options for the forged-ledger practice screens: the site's mono face, and nothing that animates while the learner
 * types (no smooth caret, no fading blink, no smooth scroll). Spread into the `options` of an editor that uses these themes.
 */
export const FORGE_EDITOR_OPTIONS = {
  fontFamily: '"JetBrains Mono", "JetBrains Mono Fallback", ui-monospace, SFMono-Regular, Menlo, monospace',
  fontLigatures: false,
  cursorBlinking: "solid",
  cursorSmoothCaretAnimation: "off",
  smoothScrolling: false,
  renderLineHighlight: "all",
  renderLineHighlightOnlyWhenFocus: true,
} as const;

/**
 * Monaco measures the width of a character once, when it mounts. The mono face is a web font, so measure again when it has
 * loaded; otherwise the caret and selection drift from the text by a fraction of a pixel per column.
 */
export function remeasureWhenFontsReady(monaco: Monaco) {
  try {
    void document.fonts?.load('14px "JetBrains Mono"').then(() => monaco.editor.remeasureFonts()).catch(() => {});
  } catch {
    /* no Font Loading API: nothing to remeasure */
  }
}


// --- Theme Studio: Monaco follows the active theme's editor colours ------------------------------------------------------------

/** Monaco theme data built from a theme's 14 colours. Pure; used by the tests and `editorThemeFor`. Mirrors the forge themes' structure (bold keywords, italic comments, no ember in syntax). */
export function studioThemeData(colors: ThemeColors, mode: ThemeMode) {
  const { editorBackground: bg, editorForeground: fg } = colors;
  const lineHighlight = blend(bg, fg, 0.06);
  return {
    base: (mode === "dark" ? "vs-dark" : "vs") as "vs-dark" | "vs",
    inherit: true,
    rules: [
      { token: "", foreground: bare(fg) },
      { token: "keyword", foreground: bare(colors.editorKeyword), fontStyle: "bold" },
      { token: "string", foreground: bare(colors.editorString) },
      { token: "number", foreground: bare(colors.editorNumber) },
      { token: "comment", foreground: bare(colors.editorComment), fontStyle: "italic" },
      { token: "predefined", foreground: bare(colors.editorKeyword) },
      { token: "operator", foreground: bare(blend(fg, colors.editorComment, 0.35)) },
      { token: "operator.sql", foreground: bare(blend(fg, colors.editorComment, 0.35)) },
      { token: "delimiter", foreground: bare(blend(fg, colors.editorComment, 0.35)) },
      { token: "type", foreground: bare(colors.editorKeyword) },
    ],
    colors: {
      "editor.background": bg,
      "editor.foreground": fg,
      "editorLineNumber.foreground": blend(bg, colors.editorComment, 0.85),
      "editorLineNumber.activeForeground": fg,
      "editor.lineHighlightBackground": lineHighlight,
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": `${colors.editorKeyword}40`,
      "editor.inactiveSelectionBackground": `${colors.editorKeyword}22`,
      "editorCursor.foreground": fg,
      "editorIndentGuide.background1": blend(bg, fg, 0.12),
      "editorWidget.background": blend(bg, fg, 0.04),
      "editorWidget.border": blend(bg, fg, 0.16),
      "editorSuggestWidget.background": blend(bg, fg, 0.04),
      "editorSuggestWidget.border": blend(bg, fg, 0.16),
      "editorSuggestWidget.selectedBackground": blend(bg, fg, 0.12),
      "editorHoverWidget.background": blend(bg, fg, 0.04),
      "editorHoverWidget.border": blend(bg, fg, 0.16),
      focusBorder: "#00000000",
      ...bracketColors({ background: bg, lineHighlight, foreground: fg, keyword: colors.editorKeyword, string: colors.editorString, number: colors.editorNumber, matchBorder: blend(bg, fg, 0.6), mode }),
    },
  };
}

function hashColors(colors: ThemeColors, mode: ThemeMode): string {
  const s = JSON.stringify([mode, colors]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** What an editor should use right now: the forge themes for the default look, a generated theme for everything else. */
export interface EditorThemeSelection {
  /** Monaco theme name to pass to `theme=`. */
  name: string;
  /** Defines the theme (idempotent). Call before mount and whenever `name` changes. */
  define: (monaco: Monaco) => void;
}

const definedStudio = new WeakMap<object, Set<string>>();

export function editorThemeFor(original: boolean, mode: ThemeMode, colors: ThemeColors): EditorThemeSelection {
  if (original) {
    return { name: mode === "dark" ? FORGE_THEMES.dark : FORGE_THEMES.light, define: defineForgeThemes };
  }
  const name = `forge-studio-${hashColors(colors, mode)}`;
  return {
    name,
    define(monaco) {
      let set = definedStudio.get(monaco);
      if (!set) definedStudio.set(monaco, (set = new Set()));
      if (set.has(name)) return;
      set.add(name);
      // Monaco keeps every defined theme; a learner dragging a colour picker would define many. Generated themes are tiny, but cap the set.
      if (set.size > 60) set.clear();
      monaco.editor.defineTheme(name, studioThemeData(colors, mode));
    },
  };
}
