/**
 * Styles for the Debug Studio editor glue, shared by both engines (the class names are the same in Monaco and CodeMirror):
 * breakpoint glyphs, the execution line and the inspected range. Injected once, on the first debug call, instead of living in the
 * global stylesheet, so the entry CSS does not grow for learners who never debug. Colours come from the theme tokens
 * (`--color-accent`, `--color-danger`, `--color-warn`, space-separated RGB channels) so light, dark and Studio themes apply.
 * No transitions under `prefers-reduced-motion`.
 */
import type { GutterMarkKind } from "../api";

const CSS = `
.df-exec-line { background: rgb(var(--color-accent, 99 102 241) / 0.16); box-shadow: inset 3px 0 0 rgb(var(--color-accent, 99 102 241)); transition: background-color 120ms ease-out; }
.df-exec-line--exception { background: rgb(var(--color-danger, 220 68 68) / 0.16); box-shadow: inset 3px 0 0 rgb(var(--color-danger, 220 68 68)); transition: background-color 120ms ease-out; }
.df-inspect-range { background: rgb(var(--color-warn, 180 120 10) / 0.22); outline: 1px solid rgb(var(--color-warn, 180 120 10) / 0.6); border-radius: 2px; }
.df-bp-glyph, .df-exec-glyph, .cm-df-bp, .cm-df-exec-glyph { display: flex; align-items: center; justify-content: center; cursor: pointer; }
.df-bp-glyph::before, .cm-df-bp::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: rgb(var(--color-danger, 220 68 68)); box-sizing: border-box; }
.df-bp-glyph--conditional::before, .cm-df-bp--conditional::before { box-shadow: inset 0 0 0 2px rgb(var(--color-danger, 220 68 68)), inset 0 0 0 4px #fff; }
.df-bp-glyph--logpoint::before, .cm-df-bp--logpoint::before { border-radius: 2px; transform: rotate(45deg) scale(0.85); }
.df-bp-glyph--disabled::before, .cm-df-bp--disabled::before { background: transparent; border: 2px solid rgb(127 127 127 / 0.8); }
.df-exec-glyph::after, .cm-df-exec-glyph::after { content: ""; width: 0; height: 0; border-top: 5px solid transparent; border-bottom: 5px solid transparent; border-left: 7px solid rgb(var(--color-accent, 99 102 241)); }
@media (prefers-reduced-motion: reduce) { .df-exec-line, .df-exec-line--exception { transition: none; } }
`;

/** Accessible names of the gutter glyphs ("Breakpoint on line N"), shared by both engines. */
export const GUTTER_LABEL: Record<GutterMarkKind, string> = {
  breakpoint: "Breakpoint",
  conditional: "Conditional breakpoint",
  logpoint: "Logpoint",
  disabled: "Disabled breakpoint",
};

let injected = false;

/** Add the debug styles to the document once (no-op outside a browser and on every later call). */
export function ensureDebugStyles(): void {
  if (injected || typeof document === "undefined") return;
  injected = true;
  const style = document.createElement("style");
  style.dataset.dfDebugStyles = "";
  style.textContent = CSS;
  document.head.appendChild(style);
}
