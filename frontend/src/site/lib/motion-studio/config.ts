/**
 * The one answer to "how much may this app move right now?".
 *
 *   effective reduced = OS `prefers-reduced-motion` OR profile "reduced" OR low-end device
 *   fx[key]           = prefs.effects[key] AND NOT reduced AND (hover: a pointer that can hover)
 *   dur(ms)           = ms x speed scale, 0 when reduced
 *
 * `getMotionConfig()` is synchronous and cheap (two storage reads, two media queries, memoised: the same object comes back until
 * something changed), so event handlers may call it. `useMotionConfig()` is the React hook (server and first hydration render
 * see the static, everything-off config, so markup matches and nothing is hidden before JavaScript runs). `subscribeMotionConfig`
 * is the non-React hook. Every consumer reads these; nobody re-implements `matchMedia("(prefers-reduced-motion")`.
 */
import { useSyncExternalStore } from "react";
import { MOTION_CHANGE_EVENT, readRawMotion, migrateMotionPrefs } from "./store";
import { hasFinePointer, isLowEndDevice, REDUCED_QUERY, systemReduces, TOUCH_ONLY_QUERY } from "./env";
import { SPEED_SCALE, type MotionConfig, type MotionEffectKey, type MotionEffects, type MotionPrefs } from "./types";
import { DEFAULT_MOTION_PREFS } from "./types";

/** Why the effects are off, for the Studio's disabled switches. A reason can be true together with others. */
export interface MotionReasons {
  /** The operating system asks for reduced motion. It always wins. */
  os: boolean;
  /** The Reduced Motion profile is selected. */
  profile: boolean;
  /** Data saver, 2 GB of memory or less, 2 cores or fewer. */
  lowEnd: boolean;
  /** Touch-only device: hover effects cannot run. */
  touchOnly: boolean;
}
export interface MotionConfigDetail extends MotionConfig {
  reasons: MotionReasons;
}

/** Hover effects also need a pointer that can hover. */
export const POINTER_EFFECTS: readonly MotionEffectKey[] = ["hover"];

const OFF: MotionEffects = { scrollReveal: false, hover: false, pageTransitions: false, scrollStory: false, countUp: false, ambient: false };

/** Pure: build the config from preferences and the environment. Exported for tests and for the pre-paint equivalence test. */
export function computeMotionConfig(prefs: MotionPrefs, env: { os: boolean; lowEnd: boolean; finePointer: boolean }): MotionConfigDetail {
  const reasons: MotionReasons = { os: env.os, profile: prefs.profile === "reduced", lowEnd: env.lowEnd, touchOnly: !env.finePointer };
  const reduced = reasons.os || reasons.profile || reasons.lowEnd;
  const speedScale = SPEED_SCALE[prefs.speed];
  const fx: MotionEffects = { ...OFF };
  if (!reduced) {
    for (const k of Object.keys(OFF) as MotionEffectKey[]) fx[k] = prefs.effects[k] && (env.finePointer || !POINTER_EFFECTS.includes(k));
  }
  return { prefs, reduced, speedScale, fx, dur: (ms: number) => (reduced ? 0 : ms * speedScale), reasons };
}

/** What the server and the first hydration render see: static and everything off. Frozen so nobody mutates the shared object. */
export const STATIC_MOTION_CONFIG: MotionConfigDetail = Object.freeze(
  computeMotionConfig({ ...DEFAULT_MOTION_PREFS, effects: { ...OFF } }, { os: true, lowEnd: false, finePointer: true }),
) as MotionConfigDetail;

let memo: { key: string; config: MotionConfigDetail } | null = null;

export function getMotionConfig(): MotionConfigDetail {
  if (typeof window === "undefined") return STATIC_MOTION_CONFIG;
  const { stored, legacy } = readRawMotion();
  const os = systemReduces();
  const lowEnd = isLowEndDevice();
  const finePointer = hasFinePointer();
  const key = `${stored ?? ""}\u0000${legacy ?? ""}\u0000${os ? 1 : 0}${lowEnd ? 1 : 0}${finePointer ? 1 : 0}`;
  if (memo && memo.key === key) return memo.config;
  memo = { key, config: computeMotionConfig(migrateMotionPrefs(stored, legacy), { os, lowEnd, finePointer }) };
  return memo.config;
}

/* ── subscription: one set of window/media listeners shared by every subscriber ────────────────────────────────────────── */
const listeners = new Set<() => void>();
let teardown: (() => void) | null = null;
let installedFor: unknown = null;

function install(): void {
  if (typeof window === "undefined") return;
  // A replaced matchMedia (test doubles) means the old media-query objects are dead: listen on the new ones.
  if (teardown && installedFor === window.matchMedia) return;
  teardown?.();
  installedFor = window.matchMedia;
  const emit = () => listeners.forEach((l) => l());
  const mqs = typeof window.matchMedia === "function" ? [window.matchMedia(REDUCED_QUERY), window.matchMedia(TOUCH_ONLY_QUERY)] : [];
  for (const mq of mqs) mq?.addEventListener?.("change", emit);
  window.addEventListener(MOTION_CHANGE_EVENT, emit);
  window.addEventListener("visual-motion", emit);
  window.addEventListener("storage", emit);
  teardown = () => {
    for (const mq of mqs) mq?.removeEventListener?.("change", emit);
    window.removeEventListener(MOTION_CHANGE_EVENT, emit);
    window.removeEventListener("visual-motion", emit);
    window.removeEventListener("storage", emit);
  };
}

/** Call `cb` whenever the preferences, the OS setting or the pointer type change. Returns the unsubscribe. */
export function subscribeMotionConfig(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  listeners.add(cb);
  install();
  return () => {
    listeners.delete(cb);
    if (!listeners.size && teardown) { teardown(); teardown = null; }
  };
}

/** React hook. Re-renders when the config changes. Server and hydration render: `STATIC_MOTION_CONFIG`. */
export function useMotionConfig(): MotionConfigDetail {
  return useSyncExternalStore(subscribeMotionConfig, getMotionConfig, () => STATIC_MOTION_CONFIG);
}

/** Non-React shortcut: may effect `key` run right now? False on the server. */
export const motionEffectOn = (key: MotionEffectKey): boolean => getMotionConfig().fx[key];
