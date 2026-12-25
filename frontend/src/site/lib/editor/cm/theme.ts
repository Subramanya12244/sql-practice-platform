/* theme-exempt-file: CodeMirror reads the editor colours from CSS variables set by cmThemeVars (the same palette Monaco uses) */
/**
 * CodeMirror look for DataForge: one static theme that reads CSS variables (`--cm-*`), and `cmThemeVars` that fills them from the
 * same source Monaco uses (the forged-ledger palette while nothing is customised, a Theme Studio theme's editor colours otherwise).
 * Changing theme only rewrites the variables on the wrapper: no editor reconfiguration.
 */
import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { FORGE_PALETTE, FORGE_EDITOR_OPTIONS, studioThemeData } from "../../monacoTheme";
import type { ThemeColors, ThemeMode } from "../../theme/types";

export interface CmVarInput { original: boolean; mode: ThemeMode; colors: ThemeColors }

/** The `--cm-*` variables for a theme. Pure (unit-tested): the values are the Monaco theme's, so both engines look the same. */
export function cmThemeVars({ original, mode, colors }: CmVarInput): Record<string, string> {
  if (original) {
    const p = FORGE_PALETTE[mode];
    return {
      "--cm-bg": p.background, "--cm-fg": p.foreground, "--cm-gutter": p.lineNumber, "--cm-gutter-active": p.lineNumberActive,
      "--cm-line": p.lineHighlight, "--cm-cursor": p.cursor, "--cm-selection": `${p.keyword}${mode === "dark" ? "40" : "33"}`,
      "--cm-widget": p.widget, "--cm-widget-selected": p.widgetSelected, "--cm-border": p.guide,
      "--cm-keyword": p.keyword, "--cm-string": p.string, "--cm-number": p.number, "--cm-comment": p.comment,
      "--cm-predefined": p.predefined, "--cm-operator": p.operator,
    };
  }
  const data = studioThemeData(colors, mode);
  const c = data.colors;
  const rule = (token: string) => `#${data.rules.find((r) => r.token === token)?.foreground ?? data.rules[0].foreground}`;
  return {
    "--cm-bg": c["editor.background"], "--cm-fg": c["editor.foreground"], "--cm-gutter": c["editorLineNumber.foreground"],
    "--cm-gutter-active": c["editorLineNumber.activeForeground"], "--cm-line": c["editor.lineHighlightBackground"], "--cm-cursor": c["editorCursor.foreground"],
    "--cm-selection": c["editor.selectionBackground"], "--cm-widget": c["editorWidget.background"], "--cm-widget-selected": c["editorSuggestWidget.selectedBackground"],
    "--cm-border": c["editorWidget.border"], "--cm-keyword": rule("keyword"), "--cm-string": rule("string"), "--cm-number": rule("number"),
    "--cm-comment": rule("comment"), "--cm-predefined": rule("predefined"), "--cm-operator": rule("operator"),
  };
}

export const DEFAULT_CODE_FONT = FORGE_EDITOR_OPTIONS.fontFamily;

const v = (name: string) => `var(--cm-${name})`;

/** Structure and colours (all from variables). Font family, size and weight come from `--cm-font*` on the wrapper. */
export const cmTheme = EditorView.theme({
  "&": { color: v("fg"), backgroundColor: v("bg"), height: "100%", fontSize: "var(--cm-font-size, 14px)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: `var(--cm-font, ${DEFAULT_CODE_FONT})`, fontWeight: "var(--cm-font-weight, 400)", lineHeight: "1.55", overflow: "auto" },
  ".cm-content": { caretColor: v("cursor"), paddingTop: "10px", paddingBottom: "10px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: v("cursor"), borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: v("selection") },
  ".cm-gutters": { backgroundColor: v("bg"), color: v("gutter"), border: "none" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: v("gutter-active") },
  "&.cm-focused .cm-activeLine": { backgroundColor: v("line") },
  ".cm-activeLine": { backgroundColor: "transparent" },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": { backgroundColor: v("widget-selected"), outline: `1px solid ${v("border")}` },
  ".cm-tooltip": { backgroundColor: v("widget"), color: v("fg"), border: `1px solid ${v("border")}`, borderRadius: "4px", fontFamily: `var(--cm-font, ${DEFAULT_CODE_FONT})`, fontSize: "13px" },
  ".cm-tooltip-autocomplete > ul": { fontFamily: `var(--cm-font, ${DEFAULT_CODE_FONT})`, maxHeight: "16em" },
  ".cm-tooltip-autocomplete > ul > li": { padding: "4px 8px", minHeight: "28px", display: "flex", alignItems: "center", gap: "4px" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: v("widget-selected"), color: v("fg") },
  ".cm-completionDetail": { color: v("gutter"), fontStyle: "normal", marginLeft: "auto", paddingLeft: "12px", fontSize: "12px" },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },
  ".cm-completionInfo": { padding: "6px 8px", maxWidth: "22em" },
  ".cm-df-hover": { padding: "6px 8px", maxWidth: "28em", whiteSpace: "pre-wrap" },
  ".cm-df-hover code": { fontWeight: "700" },
  ".cm-df-hover-line + .cm-df-hover-line": { marginTop: "2px", color: v("gutter-active") },
  ".cm-df-diag": { backgroundRepeat: "repeat-x", backgroundPosition: "left bottom", paddingBottom: "1px" },
  ".cm-df-diag-error": { backgroundImage: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='3'><path d='m0 3 l2 -2 l1 0 l2 2 l1 0' stroke='%23e5484d' fill='none' stroke-width='1.1'/></svg>")` },
  ".cm-df-diag-warning": { backgroundImage: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='3'><path d='m0 3 l2 -2 l1 0 l2 2 l1 0' stroke='%23d5a021' fill='none' stroke-width='1.1'/></svg>")` },
  ".cm-df-diag-info": { backgroundImage: `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='3'><path d='m0 3 l2 -2 l1 0 l2 2 l1 0' stroke='%23849cac' fill='none' stroke-width='1.1'/></svg>")` },
  ".cm-df-diag-msg": { padding: "4px 8px", borderLeft: "3px solid #e5484d", maxWidth: "28em", whiteSpace: "pre-wrap" },
  ".cm-df-diag-msg-warning": { borderLeftColor: "#d5a021" },
  ".cm-df-diag-msg-info": { borderLeftColor: v("keyword") },
  ".cm-df-diag-msg + .cm-df-diag-msg": { marginTop: "2px" },
  ".cm-df-diag-explain, .cm-df-diag-related, .cm-df-diag-stale": { marginTop: "4px", color: v("gutter-active") },
  ".cm-df-diag-fixes": { display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" },
  ".cm-df-fix": { font: "inherit", fontSize: "12px", minHeight: "28px", padding: "2px 10px", borderRadius: "4px", border: `1px solid ${v("border")}`, backgroundColor: v("widget-selected"), color: v("fg"), cursor: "pointer" },
  ".cm-df-fix:focus-visible": { outline: `2px solid ${v("keyword")}`, outlineOffset: "1px" },
});

/** Syntax colours: keywords steel and bold, strings amber, numbers green, comments italic (the Monaco rules, same variables). */
export const cmHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.bool, t.null], color: v("keyword"), fontWeight: "700" },
  { tag: [t.string, t.special(t.string)], color: v("string") },
  { tag: [t.number], color: v("number") },
  { tag: [t.comment, t.lineComment, t.blockComment], color: v("comment"), fontStyle: "italic" },
  { tag: [t.typeName, t.standard(t.name), t.standard(t.variableName), t.function(t.variableName), t.className], color: v("predefined") },
  { tag: [t.operator, t.punctuation, t.separator, t.bracket], color: v("operator") },
]));
