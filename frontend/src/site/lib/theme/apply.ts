/**
 * Apply a theme to the document. The only module that writes theme state onto <html>.
 *
 *   applyTheme(def, overrides?, fonts?, resolveFamily?, doc?)  -> { tokens, css }
 *   clearTheme(doc?)                                           removes `#df-theme-vars` and `data-df-theme-id`
 *   buildThemeCss(tokens, mode?)                               the CSS text (also what Theme Studio caches in `sqlp.themeStudio.css`
 *                                                              so the pre-paint script can inject it before first paint)
 *
 * What it does: sets `html.dark` / `html.light`, `color-scheme`, `data-theme`, `data-df-theme-id`, and writes the derived tokens into ONE
 * `<style id="df-theme-vars">` element (never per-element inline styles). For pure Original (empty token map) the style element is
 * removed so site.css is the only source. No storage access here: persistence is lib/theme/store.ts.
 */
import type { ThemeColors, ThemeDefinition, ThemeFonts, ThemeMode, TokenMap } from "./types";
import { deriveTokens, ORIGINAL_ID, type FontStackResolver } from "./derive";

export const THEME_STYLE_ID = "df-theme-vars";

const KEY = /^--[a-z0-9-]+$/;
/** Values come from derivation and the font catalogue; still refuse anything that could close the rule or inject markup. */
const SAFE_VALUE = /^[^{};<>\\]*$/;

/**
 * CSS for a token map. `html:root:root` (specificity 0,2,1) beats site.css's `html.dark` / `html.light` (0,1,1) whatever the
 * order of the style elements, so the cached string works in any position in <head>. Extra rules (selection, native control accent,
 * font weights) are emitted ONLY for a themed palette or a font choice, so the default look keeps the browser defaults it has today.
 */
export function buildThemeCss(tokens: TokenMap, mode?: ThemeMode): string {
  const entries = Object.entries(tokens).filter(([k, v]) => KEY.test(k) && typeof v === "string" && SAFE_VALUE.test(v));
  if (entries.length === 0) return "";
  const has = (k: string) => entries.some(([key]) => key === k);
  const themed = has("--color-accent");
  const decls = entries.map(([k, v]) => `${k}:${v}`);
  if (themed && mode) decls.unshift(`color-scheme:${mode}`);
  const rules = [`html:root:root{${decls.join(";")}}`];
  if (themed) {
    rules.push("html:root:root{accent-color:rgb(var(--color-ink))}");
    rules.push("html:root:root ::selection{background:rgb(var(--color-selected) / 0.32);color:rgb(var(--color-ink))}");
  }
  if (has("--font-weight-body")) rules.push("html:root:root body{font-weight:var(--font-weight-body)}");
  // The UI heading face (font-display, Inter by default) follows a chosen heading family; the page titles (text-display, text-h1, font-serif) already read --font-heading.
  if (has("--font-heading")) rules.push("html:root:root .font-display{font-family:var(--font-heading)}");
  if (has("--font-weight-heading")) rules.push("html:root:root :is(.font-display,.text-display,.text-h1,.font-serif,h1,h2,h3,.prose-site h2,.prose-site h3){font-weight:var(--font-weight-heading)}");
  if (has("--font-weight-code")) rules.push("html:root:root :is(code,pre,kbd,samp,.font-mono){font-weight:var(--font-weight-code)}");
  return rules.join("\n");
}

function docOf(doc?: Document): Document | null {
  return doc ?? (typeof document !== "undefined" ? document : null);
}

export function clearTheme(doc?: Document): void {
  const d = docOf(doc);
  if (!d) return;
  d.getElementById(THEME_STYLE_ID)?.remove();
  d.documentElement.removeAttribute("data-df-theme-id");
}

export interface AppliedTheme { tokens: TokenMap; css: string }

/**
 * Apply `def` (with the learner's live `overrides` and `fonts`). Original with nothing to override clears the style element and
 * keeps site.css in charge; the dark/light class still follows `def.mode` (Original's caller resolves "system" to a mode first).
 */
export function applyTheme(def: ThemeDefinition, overrides?: Partial<ThemeColors>, fonts?: Partial<ThemeFonts>, resolveFamily?: FontStackResolver, doc?: Document): AppliedTheme {
  const tokens = deriveTokens(def, overrides, fonts, resolveFamily);
  const css = buildThemeCss(tokens, def.mode);
  const d = docOf(doc);
  if (!d) return { tokens, css };
  const root = d.documentElement;
  root.classList.toggle("dark", def.mode === "dark");
  root.classList.toggle("light", def.mode === "light");
  root.style.colorScheme = def.mode;
  root.setAttribute("data-theme", def.mode);
  root.setAttribute("data-df-theme-id", def.id);
  // The browser chrome follows the page surface (Original: the ledger charcoal or paper, the values ThemeContext sets).
  // theme-exempt: the ledger page colours for the theme-color meta tag (a meta value cannot read a CSS variable)
  const chrome = tokens["--bg"] ?? (def.id === ORIGINAL_ID ? (def.mode === "dark" ? "#11100f" : "#f6f2ea") : undefined);
  if (chrome) d.querySelector('meta[name="theme-color"]')?.setAttribute("content", chrome);
  let el = d.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
  if (css) {
    if (!el) {
      el = d.createElement("style");
      el.id = THEME_STYLE_ID;
      d.head.appendChild(el);
    }
    if (el.textContent !== css) el.textContent = css;
  } else if (el) {
    el.remove();
  }
  return { tokens, css };
}

export { ORIGINAL_ID };
