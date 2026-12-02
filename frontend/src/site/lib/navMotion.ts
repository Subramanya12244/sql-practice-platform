/**
 * Pure logic behind the navigation motion (page transition, drawer, search dialog, menu groups). No React, no DOM, so it is
 * unit tested without a browser. Durations come from the everyday `MOTION` tier (not the cinematic tier): navigation is
 * everyday UI and must stay quick.
 */
import { EASE, MOTION } from "./motion";

export const NAV_MOTION = {
  /** New page content settling in. */
  page: MOTION.enter,
  /** Drawer and dialog entering and leaving (CSS reads the same numbers through --motion-enter / --motion-base). */
  panelEnter: MOTION.enter,
  panelExit: MOTION.base,
  /** Menu group expanding or collapsing. */
  group: MOTION.base,
} as const;

/** A page that arrives starts a little transparent and a few pixels low, then settles. Never fully invisible. */
export const PAGE_KEYFRAMES: Keyframe[] = [
  { opacity: 0.35, transform: "translate3d(0, 6px, 0)" },
  { opacity: 1, transform: "translate3d(0, 0, 0)" },
];

export const PAGE_TIMING: KeyframeAnimationOptions = {
  duration: NAV_MOTION.page,
  easing: EASE.out,
  // "backwards": nothing is held after the end, so no leftover transform or opacity on <main>.
  fill: "backwards",
};

/**
 * Should the content swap that just happened play the settle animation?
 * - first load (no previous key): never, the page is already there;
 * - same key (a re-render, a hash change): never;
 * - reduced motion, or no Web Animations API: never.
 */
export function shouldPlayPageTransition(o: { prevKey: string | null; nextKey: string; reduced: boolean; supported: boolean }): boolean {
  if (o.prevKey === null) return false;
  if (o.prevKey === o.nextKey) return false;
  if (o.reduced || !o.supported) return false;
  return true;
}

/**
 * FLIP deltas: for every element that moved between two snapshots of its top edge, the distance it must travel back from
 * its old place (`before - after`). Elements that moved less than `min` px, or exist in only one snapshot, are left out.
 */
export function flipDeltas<K>(before: ReadonlyMap<K, number>, after: ReadonlyMap<K, number>, min = 0.5): Map<K, number> {
  const out = new Map<K, number>();
  before.forEach((was, key) => {
    const now = after.get(key);
    if (now === undefined) return;
    const d = was - now;
    if (Math.abs(d) >= min) out.set(key, d);
  });
  return out;
}

/** Tab wrapping for a focus trap. `index` is the focused element's index in `count` focusables (-1 when outside). */
export function nextTrapIndex(index: number, count: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (index < 0) return shift ? count - 1 : 0;
  if (shift) return index === 0 ? count - 1 : index - 1;
  return index === count - 1 ? 0 : index + 1;
}
