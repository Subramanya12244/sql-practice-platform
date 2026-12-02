/**
 * Whether animation may run. Three inputs, any one of which turns scene animation off:
 *   1. the operating-system setting `prefers-reduced-motion: reduce`,
 *   2. the in-app "Reduce motion" choice (the "Animations" switch: `lib/visual/motion.ts`, stored additively in localStorage
 *      under `sqlp.visual.reduceMotion`, never inside the synced Progress object),
 *   3. a low-end or data-saving device (`saveData`, 2 GB of memory or less, 2 cores or fewer).
 * Everything here is safe on the server and when storage is blocked.
 */
import { useEffect, useState } from "react";
import { readMotionPref, shouldReduce } from "../visual/motion";

/** Attribute set on <html> so CSS can follow the in-app switch as well as the media query. */
export const MOTION_ATTR = "data-df-motion";

type NavigatorHints = { deviceMemory?: number; hardwareConcurrency?: number; connection?: { saveData?: boolean } };

/** Pure: is this a device that should get the static experience? Unknown values never count against it. */
export function isLowEndHints(n: NavigatorHints | undefined): boolean {
  if (!n) return false;
  if (n.connection?.saveData === true) return true;
  if (typeof n.deviceMemory === "number" && n.deviceMemory > 0 && n.deviceMemory <= 2) return true;
  if (typeof n.hardwareConcurrency === "number" && n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2) return true;
  return false;
}

export function isLowEndDevice(): boolean {
  return typeof navigator !== "undefined" && isLowEndHints(navigator as unknown as NavigatorHints);
}

function systemReduces(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Synchronous answer for non-React code (loaders, event handlers): true when motion must stay off. */
export function isMotionReduced(): boolean {
  return shouldReduce(readMotionPref(), systemReduces());
}

/** True when scene animation may start right now. Server: false. */
export function canAnimateNow(): boolean {
  return typeof window !== "undefined" && !isMotionReduced() && !isLowEndDevice();
}

/** Call `cb` whenever the system setting or the in-app switch changes. Returns the unsubscribe. */
export function subscribeMotionPref(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  mq?.addEventListener?.("change", cb);
  window.addEventListener("visual-motion", cb);
  window.addEventListener("storage", cb);
  return () => {
    mq?.removeEventListener?.("change", cb);
    window.removeEventListener("visual-motion", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Mirror the decision onto <html data-df-motion="reduce|full"> so CSS can honour the in-app switch. */
export function syncRootMotionAttribute(): void {
  if (typeof document === "undefined") return;
  const reduced = isMotionReduced() || isLowEndDevice();
  document.documentElement.setAttribute(MOTION_ATTR, reduced ? "reduce" : "full");
}

export type MotionGate = {
  /** False on the server and on the first client render, so markup matches and starts static. True after mount. */
  ready: boolean;
  /** Reduced motion is on (system or in-app). Always true until `ready`. */
  reduced: boolean;
  /** Low-end or data-saving device. */
  lowEnd: boolean;
  /** `ready && !reduced && !lowEnd`: the only condition under which a scene may load GSAP or start moving. */
  canAnimate: boolean;
};

const STATIC_GATE: MotionGate = { ready: false, reduced: true, lowEnd: false, canAnimate: false };

/**
 * Reduced-motion gate for scenes. First render (server and client) is the static gate, so there is no hydration mismatch and
 * nothing is hidden before JavaScript runs; after mount it reads the real answer and follows later changes (the OS setting or
 * the in-app switch) without a reload.
 */
export function useReducedMotionGate(): MotionGate {
  const [gate, setGate] = useState<MotionGate>(STATIC_GATE);
  useEffect(() => {
    const read = () => {
      const reduced = isMotionReduced();
      const lowEnd = isLowEndDevice();
      syncRootMotionAttribute();
      setGate((g) => (g.ready && g.reduced === reduced && g.lowEnd === lowEnd ? g : { ready: true, reduced, lowEnd, canAnimate: !reduced && !lowEnd }));
    };
    read();
    return subscribeMotionPref(read);
  }, []);
  return gate;
}
