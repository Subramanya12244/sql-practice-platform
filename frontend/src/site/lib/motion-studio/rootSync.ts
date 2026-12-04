/**
 * Mirror the motion config onto <html> so CSS (and the inline pre-paint script in site.html, which sets the same names before
 * first paint) can react without JavaScript per element:
 *   data-df-profile="minimal|balanced|expressive|reduced"   data-df-speed="slow|normal|fast"
 *   data-df-fx-<kebab-effect>="on|off"   --motion-scale (number)   data-df-motion="reduce|full"
 * Done once at startup (`installMotionRootSync()`, called from entry-client) and again on every change.
 */
import "../../styles/anim.css";
import { subscribeMotionConfig, getMotionConfig } from "./config";
import type { MotionConfig, MotionEffectKey } from "./types";

export const MOTION_ATTR = "data-df-motion";
export const kebab = (k: string): string => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const fxAttr = (k: MotionEffectKey): string => `data-df-fx-${kebab(k)}`;

/** Pure: every attribute the root carries for this config. */
export function motionRootAttributes(c: MotionConfig): Record<string, string> {
  const a: Record<string, string> = { "data-df-profile": c.prefs.profile, "data-df-speed": c.prefs.speed, [MOTION_ATTR]: c.reduced ? "reduce" : "full" };
  for (const k of Object.keys(c.fx) as MotionEffectKey[]) a[fxAttr(k)] = c.fx[k] ? "on" : "off";
  return a;
}

export function applyMotionToRoot(c: MotionConfig = getMotionConfig(), root: HTMLElement | undefined = typeof document !== "undefined" ? document.documentElement : undefined): void {
  if (!root) return;
  for (const [k, v] of Object.entries(motionRootAttributes(c))) if (root.getAttribute(k) !== v) root.setAttribute(k, v);
  root.style.setProperty("--motion-scale", String(c.speedScale));
}

let installed = false;
/** Idempotent. Applies now and on every change for the life of the page. */
export function installMotionRootSync(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  applyMotionToRoot();
  subscribeMotionConfig(() => applyMotionToRoot());
}
