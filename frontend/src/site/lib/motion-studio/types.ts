/**
 * Motion Studio: shared types. Add fields only as optional.
 *
 * Persistence (additive):
 *   `sqlp.motionStudio.v1`    JSON `MotionPrefs`. Invalid or outdated JSON is ignored.
 *   `sqlp.visual.reduceMotion` legacy "reduce" | "full" (absent = system). Migration (pure function, unit-tested):
 *       no `sqlp.motionStudio.v1` and legacy "reduce" -> profile "reduced"; otherwise -> profile "balanced".
 *       The legacy key keeps being written when the profile becomes or stops being "reduced" so older tabs agree.
 *   The operating-system `prefers-reduced-motion: reduce` ALWAYS wins: effective reduced = OS || profile === "reduced".
 *   (The old in-app "full" override of the OS setting is removed on purpose: the brief says always respect the OS.)
 */
export type MotionProfile = "minimal" | "balanced" | "expressive" | "reduced";
export type MotionSpeed = "slow" | "normal" | "fast";

export interface MotionEffects {
  scrollReveal: boolean; // text and blocks reveal as they scroll into view (the Home story copy)
  hover: boolean; // decorative hover movement (lift, scale, the pointer highlight on a question row). Colour change on hover stays.
  pageTransitions: boolean; // route-to-route transition
  scrollStory: boolean; // scroll-driven storytelling scenes (pinned or scrubbed): the Home story, the project pipeline
  countUp: boolean; // numbers count up to their value and bars fill when they first appear
  // Added for D5 (audit F-12): a slow ambient glow drifting behind the page. Opt-in: only the Expressive profile switches it on.
  // Preferences saved before it existed have no `ambient` field; they load unchanged with it off (see `OPTIONAL_EFFECT_KEYS`).
  ambient: boolean;
}
export type MotionEffectKey = keyof MotionEffects;

export interface MotionPrefs {
  version: 1;
  profile: MotionProfile;
  speed: MotionSpeed;
  effects: MotionEffects;
  /** True once the learner flipped an individual effect: the UI then shows "Custom" next to the profile. */
  customised: boolean;
}

/** Duration multipliers. slow lengthens, fast shortens. CSS reads `--motion-scale` on <html>; JS uses `dur()`. */
export const SPEED_SCALE: Record<MotionSpeed, number> = { slow: 1.6, normal: 1, fast: 0.65 };

/** Effects each profile switches on. Selecting a profile resets `effects` to its row and `customised` to false. */
export const PROFILE_EFFECTS: Record<MotionProfile, MotionEffects> = {
  minimal: { scrollReveal: false, hover: true, pageTransitions: true, scrollStory: false, countUp: false, ambient: false },
  balanced: { scrollReveal: true, hover: true, pageTransitions: true, scrollStory: true, countUp: true, ambient: false },
  // Expressive = Balanced plus the decorative extras (D5: opt-in, never the default, never under reduced motion). Today that is the
  // ambient background. Parallax and 2.5D tilt are not built (D5 "only if time allows"); they would land here first.
  expressive: { scrollReveal: true, hover: true, pageTransitions: true, scrollStory: true, countUp: true, ambient: true },
  reduced: { scrollReveal: false, hover: false, pageTransitions: false, scrollStory: false, countUp: false, ambient: false },
};

/** Effects added after the first release. A stored preference without one of these keys reads it as false (additive migration). */
export const OPTIONAL_EFFECT_KEYS: readonly MotionEffectKey[] = ["ambient"];

export const DEFAULT_MOTION_PREFS: MotionPrefs = { version: 1, profile: "balanced", speed: "normal", effects: { ...PROFILE_EFFECTS.balanced }, customised: false };

/**
 * What every consumer reads. Implemented in `lib/motion-studio/config.ts` as `getMotionConfig()`,
 * `subscribeMotionConfig(cb)` and the React hook `useMotionConfig()`; the same values are mirrored on <html> as
 *   data-df-profile="minimal|balanced|expressive|reduced"   data-df-speed="slow|normal|fast"
 *   data-df-fx-<kebab-effect>="on|off" (e.g. data-df-fx-scroll-reveal)   --motion-scale (number)
 *   data-df-motion="reduce|full"  (existing attribute, kept: "reduce" when effective reduced)
 */
export interface MotionConfig {
  prefs: MotionPrefs;
  /** OS setting OR profile "reduced" OR low-end device. When true every flag in `fx` is false. */
  reduced: boolean;
  speedScale: number;
  /** Effective effect flags: prefs.effects AND NOT reduced AND (for hover) a pointer that can hover. */
  fx: MotionEffects;
  /** Scale a duration in ms by the speed setting. Returns 0 when reduced. */
  dur: (ms: number) => number;
}
