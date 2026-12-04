/**
 * Legacy reduced-motion API for the visual learning animations. The operating-system setting is the default and always wins; the
 * "Reduce motion" choice is now the Reduced Motion profile of the Motion Studio (`../motion-studio`), kept under the same
 * function names so every visualizer keeps working. The legacy key `sqlp.visual.reduceMotion` is still written ("reduce" while the
 * profile is reduced) so older code agrees; the old "full" value no longer overrides the OS (it is treated like "system").
 * Playback timing is not affected: only movement.
 */
import { useSyncExternalStore } from "react";
import { getMotionConfig, subscribeMotionConfig } from "../motion-studio/config";
import { setMotionReduced } from "../motion-studio/store";

export type MotionPref = "system" | "reduce" | "full";

/** "reduce" while the Reduced Motion profile is selected, otherwise "system". ("full" is no longer a stored state.) */
export function readMotionPref(): MotionPref {
  return getMotionConfig().prefs.profile === "reduced" ? "reduce" : "system";
}
/** "reduce" selects the Reduced Motion profile; "system" and "full" return to the profile that was active before it. */
export function writeMotionPref(p: MotionPref) {
  setMotionReduced(p === "reduce");
}

/** Pure: should animations be reduced, given the stored preference and the system setting. The OS setting can no longer be overridden. */
export const shouldReduce = (pref: MotionPref, systemReduces: boolean) => pref === "reduce" || systemReduces;

/** True when the OS asks for reduced motion or the Reduced Motion profile is selected. (Low-end devices are not included: they keep the visualizer's animated board.) */
const reducedByChoice = (): boolean => { const c = getMotionConfig(); return c.reasons.os || c.reasons.profile; };

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotionConfig, reducedByChoice, () => false);
}
