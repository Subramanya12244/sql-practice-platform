/**
 * Monaco themes for "the forged ledger" (Phase 4B). Monaco cannot read CSS variables, so the palette is copied here from the tokens
 * in site.css and pinned by src/test/siteMonacoTheme.test.ts (every text colour keeps 4.5:1 against its editor background).
 *
 *   dark  : editor sits on the page charcoal (--color-surface 17 16 15) inside the raised frame, so it reads as the one sunk surface.
 *   light : editor sits on the paper's raised tone (--color-surface-raised 252 250 245), the lightest sheet.
 *
 * Syntax colour is deliberately quiet and carries meaning by weight as well as hue: keywords are steel and bold, strings amber,
 * numbers green, comments italic. There is no ember in the editor: ember means earned or changed, never syntax. Registered once per page.
 */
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
