/**
 * Reveal the pieces of a `SplitText` with GSAP. Static until hydration; the initial hidden state is applied by GSAP only
 * after the (lazy) library arrives, then the pieces rise in. Two triggers:
 *   "load"   an intro: runs once the library is ready, but only if that happens within `introWindowMs` of mount; later than that
 *            the text has long been read and is left alone (no late flash of hiding and showing).
 *   "scroll" plays once when the block reaches 85% of the viewport (ScrollTrigger, no pinning, native scroll untouched).
 * Gated by the Motion Studio "scroll reveal" switch (both triggers: it is the reveal family) and by reduced motion; with either off,
 * on low-end devices and on unmount the text stays (or returns to) its final state. Durations follow the Studio speed.
 */
import { useEffect, useRef, type RefObject } from "react";
import { CINEMATIC_EASE, CINEMATIC_LIMITS, sec } from "./tokens";
import { useGsapContext } from "./useGsapContext";

export function useSplitReveal(root: RefObject<HTMLElement | null>, opts: { trigger?: "load" | "scroll"; introWindowMs?: number; mask?: boolean } = {}): void {
  const { trigger = "scroll", introWindowMs = 400, mask = false } = opts;
  const mountedAt = useRef(0);
  useEffect(() => { mountedAt.current = typeof performance !== "undefined" ? performance.now() : 0; }, []);
  useGsapContext(root, ({ gsap }) => {
    const el = root.current;
    if (!el) return;
    const pieces = Array.from(el.querySelectorAll<HTMLElement>("[data-split-piece]"));
    if (!pieces.length) return;
    if (trigger === "load" && performance.now() - mountedAt.current > introWindowMs) return;
    const n = Math.min(pieces.length, CINEMATIC_LIMITS.staggerMaxItems * 2);
    const each = Math.min(CINEMATIC_LIMITS.staggerStepMs / 1000, (CINEMATIC_LIMITS.staggerMaxItems * CINEMATIC_LIMITS.staggerStepMs) / 1000 / Math.max(1, n));
    gsap.from(pieces, {
      opacity: 0,
      yPercent: mask ? 105 : 40,
      duration: sec("reveal"),
      ease: CINEMATIC_EASE.out,
      stagger: each,
      ...(trigger === "scroll" ? { scrollTrigger: { trigger: el, start: "top 85%", once: true } } : {}),
    });
  }, [trigger, introWindowMs, mask], { effect: "scrollReveal" });
}
