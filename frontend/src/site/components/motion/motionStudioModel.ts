/**
 * The words and the rules behind the Motion Studio controls. Pure (no React, no DOM), so the labels, the "why is this switch
 * locked" reasons and the profile summaries are unit tested.
 */
import type { MotionReasons } from "../../lib/motion-studio/config";
import { PROFILE_EFFECTS, SPEED_SCALE, type MotionEffectKey, type MotionEffects, type MotionProfile, type MotionSpeed } from "../../lib/motion-studio/types";
import { EFFECT_KEYS, effectsMatchProfile } from "../../lib/motion-studio/store";

export interface EffectInfo { key: MotionEffectKey; label: string; description: string; /** Needs a mouse or trackpad. */ pointer: boolean }

export const EFFECT_INFO: Record<MotionEffectKey, EffectInfo> = {
  scrollReveal: { key: "scrollReveal", label: "Scroll reveal", description: "Text blocks come in as they scroll into view, tied to your scroll position (the home page story).", pointer: false },
  hover: { key: "hover", label: "Hover movement", description: "The pointer highlight on a question row and any lift or scale under the pointer. Colour changes stay.", pointer: true },
  pageTransitions: { key: "pageTransitions", label: "Page transitions", description: "New pages settle in when you move between routes.", pointer: false },
  scrollStory: { key: "scrollStory", label: "Scroll storytelling", description: "Scenes that play as you scroll to them: the home story compositions and the project pipeline.", pointer: false },
  countUp: { key: "countUp", label: "Number count-ups", description: "Figures count up to their value when they change, instead of jumping.", pointer: false },
  ambient: { key: "ambient", label: "Ambient background", description: "A faint ember glow drifts slowly behind the page. Off unless you choose Expressive or switch it on.", pointer: false },
};

export interface ProfileInfo { id: MotionProfile; label: string; summary: string }
export const PROFILE_INFO: readonly ProfileInfo[] = [
  { id: "minimal", label: "Minimal", summary: "Quick feedback only: hover and page transitions. Nothing scrolls into place, numbers do not count." },
  { id: "balanced", label: "Balanced", summary: "The default. Reveals and scroll stories as you read, count-ups, hover and page transitions." },
  { id: "expressive", label: "Expressive", summary: "Everything in Balanced plus the decorative extras: a slow ambient glow behind the page." },
  { id: "reduced", label: "Reduced Motion", summary: "No decorative movement at all. Content simply appears, and every effect is off." },
];

export const SPEED_INFO: readonly { id: MotionSpeed; label: string; description: string }[] = [
  { id: "slow", label: "Slow", description: `${SPEED_SCALE.slow}x longer` },
  { id: "normal", label: "Normal", description: "As designed" },
  { id: "fast", label: "Fast", description: `${SPEED_SCALE.fast}x as long` },
];

/** The labels of the effects a profile switches on, in display order. */
export function enabledLabels(effects: MotionEffects): string[] {
  return EFFECT_KEYS.filter((k) => effects[k]).map((k) => EFFECT_INFO[k].label);
}
export const profileEnables = (p: MotionProfile): string[] => enabledLabels(PROFILE_EFFECTS[p]);
export const effectCount = (fx: MotionEffects): number => EFFECT_KEYS.filter((k) => fx[k]).length;

/** True when the learner's toggles differ from the profile's own row ("Custom"). */
export const isCustom = (effects: MotionEffects, profile: MotionProfile): boolean => !effectsMatchProfile(effects, profile);

/**
 * Why an effect switch is locked, or null when it can be changed. First reason wins; the OS setting is always named first
 * because it cannot be changed from here. A locked switch always has a reason, so nothing is a silent dead control.
 */
export function lockedReason(key: MotionEffectKey, r: MotionReasons): string | null {
  if (r.os) return "Locked: your system asks for reduced motion, which DataForge always respects.";
  if (r.profile) return "Locked: the Reduced Motion profile is selected.";
  if (r.lowEnd) return "Locked: this device saves data or is low-powered.";
  if (EFFECT_INFO[key].pointer && r.touchOnly) return "Locked: needs a mouse or trackpad; this device is touch-only.";
  return null;
}

/** The status line above the controls. */
export function stateSummary(profile: MotionProfile, speed: MotionSpeed, custom: boolean, active: number): string {
  const p = PROFILE_INFO.find((x) => x.id === profile)!.label;
  const s = SPEED_INFO.find((x) => x.id === speed)!.label;
  return `${p}${custom ? " (Custom)" : ""}, ${s} speed, ${active} of ${EFFECT_KEYS.length} effects active`;
}
