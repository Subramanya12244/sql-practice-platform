/**
 * Keeps the stored theme applied. This is the only theme module the entry chunk runs at start-up, and it is deliberately tiny: a
 * visitor on the default Forged ledger (the common case) needs nothing applied, because site.css already holds those values.
 * The derivation and the writer (`runtimeApply.ts`, `apply.ts`, `derive.ts`) are loaded on demand, only when a saved theme or font
 * choice has to be written to the page (or removed from it). The pre-paint script in site.html has already painted a saved theme
 * from its cache, so the late load changes nothing visible.
 * Colour-picker drags fire many changes per frame; they coalesce into one apply per microtask.
 */
import { bindThemeStorageEvents, buildCssCache, loadThemeStudio, originalIsPristine, resolveActive, subscribeTheme, writeCssCache } from "./store";

let scheduled = false;
let started = false;
let heavy: Promise<typeof import("./runtimeApply")> | null = null;

/** True when the page may differ from the stylesheet: a saved theme or font choice, or leftovers of one that must be removed. */
function needsApply(): boolean {
  const r = resolveActive(loadThemeStudio().prefs);
  if (!(r.isOriginal && originalIsPristine(r))) return true;
  writeCssCache(buildCssCache(r, "")); // pristine: no cache (null)
  const root = document.documentElement;
  const id = root.getAttribute("data-df-theme-id");
  return !!document.getElementById("df-theme-vars") || (id !== null && id !== "original");
}

function apply() {
  if (typeof document === "undefined" || !needsApply()) return;
  heavy ??= import("./runtimeApply");
  void heavy.then((m) => m.applyThemeNow(), () => { heavy = null; });
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    apply();
  });
}

/** Idempotent. Loads storage, applies a saved theme if there is one, then re-applies on every change (this tab or another). */
export function startThemeRuntime(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  bindThemeStorageEvents();
  subscribeTheme(schedule);
  apply();
}
