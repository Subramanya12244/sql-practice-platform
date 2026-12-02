/**
 * The "cinematic" tier: timings, easings and limits for the Phase 4 scenes (scroll stories, hero typography, 2.5D depth,
 * pipelines). It sits next to `MOTION` in `../motion.ts` and never changes it: `MOTION` (100 to 280 ms) stays the speed of
 * everyday UI feedback, this tier is only for deliberate, user-triggered or scroll-linked scenes.
 *
 * Rules these numbers serve (PHASE4_CONTRACT.md): high intensity only during a meaningful interaction, nothing loops,
 * every scene is interruptible, and only transform and opacity move. GSAP takes seconds, so `sec()` converts.
 */
import { MOTION } from "../motion";

export const CINEMATIC = {
  /** A chip, bubble or sticker settling after a hover or focus. */
  settle: 320,
  /** A block or card arriving as it scrolls into view. */
  reveal: 600,
  /** A scene change: a pinned step, a section handing over to the next. */
  scene: 900,
  /** The longest a hero intro (typography, mark) may take to finish. */
  hero: 1200,
} as const;
export type CinematicSpeed = keyof typeof CINEMATIC;

/** GSAP easings (names, so they work without importing GSAP). Soft landings; none overshoots enough to look playful. */
export const CINEMATIC_EASE = {
  out: "power3.out",
  inOut: "power2.inOut",
  /** For things that follow the pointer or the scroll: no easing curve of its own. */
  linear: "none",
} as const;

export const CINEMATIC_LIMITS = {
  /** Stagger between characters, words or cards, and the most items a stagger may span (so the last is never far behind). */
  staggerStepMs: 40,
  staggerMaxItems: 24,
  /** Pointer depth (2.5D tilt): the largest rotation in degrees, the perspective in px, and the lift of a focused card. */
  tiltMaxDeg: 7,
  tiltPerspectivePx: 900,
  focusLiftPx: 6,
  /** A pinned scroll section may hold the page for at most this many viewport heights (short pins only). */
  pinMaxViewports: 1.5,
  /** Scroll story below this width stacks vertically; horizontal scroll-jacking never runs on a phone. */
  stackBelowPx: 768,
} as const;

/** Seconds, for GSAP: `sec("reveal")` is 0.6. */
export const sec = (speed: CinematicSpeed): number => CINEMATIC[speed] / 1000;

/** Longest a stagger of `count` items takes to finish, with `durationMs` per item (count is capped at `staggerMaxItems`). */
export function cinematicStaggerMs(count: number, durationMs: number = CINEMATIC.reveal): number {
  const n = Math.max(0, Math.min(count, CINEMATIC_LIMITS.staggerMaxItems));
  return durationMs + CINEMATIC_LIMITS.staggerStepMs * Math.max(0, n - 1);
}

/** Every cinematic speed is slower than the slowest everyday speed: the tiers must not blur into each other. */
export const CINEMATIC_FLOOR_MS = MOTION.slow;
