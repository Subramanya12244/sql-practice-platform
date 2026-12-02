/**
 * First-view gate for entrance effects (count-up, fills, milestone reveals) on /dashboard and /daily.
 *
 * Three phases, one element:
 *  - "static": the element is what the server rendered (final values, final layout). This is the first render, reduced motion,
 *    a low-end device, and any element that was already on screen when the effect armed (stored values snap into place, the
 *    same rule `useSettled` gives ProgressBar and ProgressRing).
 *  - "armed": set after hydration, only for an element below the fold: its starting pose (a bar at zero, a number at 0, a card
 *    slightly low and transparent) is applied by CSS keyed on this phase.
 *  - "played": the element reached the viewport once; the transition to its final pose runs and never repeats.
 *
 * Nothing is hidden before JavaScript runs and nothing depends on the viewport in the first render: arming happens in an effect.
 * One IntersectionObserver per armed element, disconnected the moment it fires or on unmount. Leaving the page, switching
 * Reduce motion on, or `enabled` turning false puts the element back to "static".
 */
import { useEffect, useState, type RefObject } from "react";

export type FirstViewPhase = "static" | "armed" | "played";

/** Pure: arm only an element that starts below the fold. An element already on screen snaps to its stored value. */
export function shouldArm(rectTop: number, viewportHeight: number, foldRatio = 0.92): boolean {
  return Number.isFinite(rectTop) && Number.isFinite(viewportHeight) && viewportHeight > 0 && rectTop >= viewportHeight * foldRatio;
}

export function useFirstView(ref: RefObject<Element | null>, enabled: boolean): FirstViewPhase {
  const [phase, setPhase] = useState<FirstViewPhase>("static");
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined") { setPhase("static"); return; }
    if (!shouldArm(el.getBoundingClientRect().top, window.innerHeight)) { setPhase("static"); return; }
    setPhase("armed");
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setPhase("played"); io.disconnect(); }
    }, { threshold: 0.1, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => { io.disconnect(); setPhase("static"); };
    // `ref` is a stable ref object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return phase;
}
