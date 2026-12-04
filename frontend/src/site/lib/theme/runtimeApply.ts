/**
 * Applies the stored theme to the document now and keeps the pre-paint cache in step. Loaded on demand by `runtime.ts` (so the
 * derivation stays out of the entry chunk) and used directly by Theme Studio and the tests. Not React.
 */
import { applyTheme } from "./apply";
import { fontStackResolver } from "./fonts";
import { buildCssCache, loadThemeStudio, originalIsPristine, resolveActive, writeCssCache, type ResolvedTheme } from "./store";

/** Applies the active theme now. Returns what was applied. No-op on the server. */
export function applyThemeNow(): ResolvedTheme {
  const r = resolveActive(loadThemeStudio().prefs);
  if (typeof document === "undefined") return r;
  const pristine = originalIsPristine(r);
  try {
    const { css } = applyTheme(r.def, r.overrides, pristine ? undefined : r.fonts, fontStackResolver);
    writeCssCache(buildCssCache(r, css));
  } catch {
    // A broken derivation must never take the page down: fall back to what the stylesheet holds.
    document.getElementById("df-theme-vars")?.remove();
  }
  return r;
}
