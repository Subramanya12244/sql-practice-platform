/**
 * An in-flow place for the first-visit "New here?" strip on IDE pages (decision S12): the strip renders here instead of floating
 * over the editor, the visualizer or the problem text. Empty (zero height) when there is no strip.
 */
import { useEffect } from "react";

export const ONBOARDING_SLOT_ID = "df-onboarding-slot";
export const ONBOARDING_SLOT_EVENT = "df-onboarding-slot";

export function OnboardingSlot({ className = "" }: { className?: string }) {
  useEffect(() => {
    window.dispatchEvent(new Event(ONBOARDING_SLOT_EVENT));
    return () => { window.dispatchEvent(new Event(ONBOARDING_SLOT_EVENT)); };
  }, []);
  return <div id={ONBOARDING_SLOT_ID} className={`empty:hidden ${className}`} />;
}
