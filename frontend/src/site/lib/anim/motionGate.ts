/**
 * Whether animation may run. This is now a thin layer over the Motion Studio configuration (`../motion-studio/config.ts`): any one
 * of these turns scene animation off:
 *   1. the operating-system setting `prefers-reduced-motion: reduce` (it always wins; the old in-app "full" override is gone),
 *   2. the Reduced Motion profile (or the legacy in-app "Reduce motion" choice, which maps to it),
 *   3. a low-end or data-saving device (`saveData`, 2 GB of memory or less, 2 cores or fewer).
 * Per-effect switches (scroll reveal, tilt, ...) are read from `useMotionConfig().fx`; `MotionGate.fx` mirrors them.
 * Everything here is safe on the server and when storage is blocked.
 */
import { useEffect, useState } from "react";
import { getMotionConfig, STATIC_MOTION_CONFIG, subscribeMotionConfig } from "../motion-studio/config";
import { isLowEndDevice, isLowEndHints } from "../motion-studio/env";
import { applyMotionToRoot, installMotionRootSync, MOTION_ATTR } from "../motion-studio/rootSync";
import type { MotionEffects } from "../motion-studio/types";

export { isLowEndDevice, isLowEndHints, MOTION_ATTR };

/** Synchronous answer for non-React code (loaders, event handlers): true when motion must stay off. */
export function isMotionReduced(): boolean {
  return getMotionConfig().reduced;
}

/** True when scene animation may start right now. Server: false. */
export function canAnimateNow(): boolean {
  return typeof window !== "undefined" && !getMotionConfig().reduced;
}

/** Call `cb` whenever the system setting, the profile or a toggle changes. Returns the unsubscribe. */
export function subscribeMotionPref(cb: () => void): () => void {
  return subscribeMotionConfig(cb);
}

/** Mirror the decision onto <html> (data-df-motion, data-df-profile, data-df-fx-*, --motion-scale). Idempotent. */
export function syncRootMotionAttribute(): void {
  installMotionRootSync();
  applyMotionToRoot();
}

export type MotionGate = {
  /** False on the server and on the first client render, so markup matches and starts static. True after mount. */
  ready: boolean;
  /** Reduced motion is on (system, profile or low-end). Always true until `ready`. */
  reduced: boolean;
  /** Low-end or data-saving device. */
  lowEnd: boolean;
  /** `ready && !reduced`: the only condition under which a scene may load GSAP or start moving. */
  canAnimate: boolean;
  /** The individual effect switches as they stand now (all false until `ready`, and all false when reduced). */
  fx: MotionEffects;
  /** The speed multiplier (1 = Normal). */
  speedScale: number;
};

const STATIC_GATE: MotionGate = { ready: false, reduced: true, lowEnd: false, canAnimate: false, fx: STATIC_MOTION_CONFIG.fx, speedScale: 1 };

/**
 * Reduced-motion gate for scenes. First render (server and client) is the static gate, so there is no hydration mismatch and
 * nothing is hidden before JavaScript runs; after mount it reads the real answer and follows later changes (the OS setting, the
 * profile or a toggle) without a reload.
 */
export function useReducedMotionGate(): MotionGate {
  const [gate, setGate] = useState<MotionGate>(STATIC_GATE);
  useEffect(() => {
    const read = () => {
      const c = getMotionConfig();
      const lowEnd = isLowEndDevice();
      syncRootMotionAttribute();
      setGate((g) => (g.ready && g.reduced === c.reduced && g.lowEnd === lowEnd && g.speedScale === c.speedScale && g.fx === c.fx ? g : { ready: true, reduced: c.reduced, lowEnd, canAnimate: !c.reduced, fx: c.fx, speedScale: c.speedScale }));
    };
    read();
    return subscribeMotionConfig(read);
  }, []);
  return gate;
}
