import { useCallback, useRef, type RefObject } from "react";
import { EASE } from "../../lib/motion";
import { canAnimateNow } from "../../lib/anim/motionGate";
import { getMotionConfig } from "../../lib/motion-studio/config";
import { NAV_MOTION, flipDeltas } from "../../lib/navMotion";
import { useIsoLayoutEffect } from "./useIsoLayoutEffect";

type Snapshot = { tops: Map<HTMLElement, number>; ghost: HTMLElement | null; ghostRect: DOMRect | null; opening: HTMLElement | null };

/**
 * Menu group expand and collapse with transform and opacity only (no height, no grid-rows).
 *
 * The state change lays the page out in its final shape at once. This hook then plays it as FLIP: every `[data-flip]` row
 * that moved is translated back to where it was and eased to zero (transform), the list that appears fades and drops in
 * (opacity + transform), and a list that disappears is shown for a moment as a fading copy (opacity). Rows keep their real
 * size and position the whole time, so nothing reflows per frame and a click is never swallowed.
 *
 * Usage: call `before(list, opening)` in the click handler, right before the state setter; pass the state that the click
 * changes as `dep`. A second click mid-flight is fine: the snapshot is taken from where the rows are drawn right now, and the
 * running animations are cancelled and replaced.
 * Reduced motion, low-end devices and a missing Web Animations API: `before` does nothing, the change is instant. Durations follow
 * the Motion Studio speed.
 */
export function useDisclosureMotion(root: RefObject<HTMLElement>, dep: unknown) {
  const snap = useRef<Snapshot | null>(null);
  const running = useRef<Animation[]>([]);

  const before = useCallback((list: HTMLElement | null, opening: boolean) => {
    const el = root.current;
    if (!el || !canAnimateNow() || typeof el.animate !== "function") { snap.current = null; return; }
    const tops = new Map<HTMLElement, number>();
    el.querySelectorAll<HTMLElement>("[data-flip]").forEach((n) => tops.set(n, n.getBoundingClientRect().top));
    let ghost: HTMLElement | null = null;
    let ghostRect: DOMRect | null = null;
    if (!opening && list && list.getClientRects().length > 0) {
      ghostRect = list.getBoundingClientRect();
      ghost = list.cloneNode(true) as HTMLElement;
      ghost.removeAttribute("id");
      ghost.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    }
    snap.current = { tops, ghost, ghostRect, opening: opening ? list : null };
  }, [root]);

  useIsoLayoutEffect(() => {
    const s = snap.current;
    snap.current = null;
    if (!s) return;
    running.current.forEach((a) => a.cancel());
    running.current = [];
    const el = root.current;
    if (!el) return;
    const after = new Map<HTMLElement, number>();
    s.tops.forEach((_, n) => { if (n.isConnected) after.set(n, n.getBoundingClientRect().top); });
    const groupMs = getMotionConfig().dur(NAV_MOTION.group) || NAV_MOTION.group; // speed-scaled (Studio); the plain value only if the choice changed mid-flight
    const opts: KeyframeAnimationOptions = { duration: groupMs, easing: EASE.out, fill: "backwards" };
    flipDeltas(s.tops, after).forEach((d, n) => {
      running.current.push(n.animate([{ transform: `translate3d(0, ${d}px, 0)` }, { transform: "translate3d(0, 0, 0)" }], opts));
    });
    if (s.opening && s.opening.isConnected) {
      running.current.push(s.opening.animate([{ opacity: 0, transform: "translate3d(0, -4px, 0)" }, { opacity: 1, transform: "translate3d(0, 0, 0)" }], opts));
    }
    if (s.ghost && s.ghostRect) {
      const g = s.ghost;
      const r = s.ghostRect;
      Object.assign(g.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: "0", pointerEvents: "none", zIndex: "60" });
      g.setAttribute("aria-hidden", "true");
      g.setAttribute("inert", "");
      g.removeAttribute("hidden");
      document.body.appendChild(g);
      const a = g.animate([{ opacity: 1, transform: "translate3d(0, 0, 0)" }, { opacity: 0, transform: "translate3d(0, -4px, 0)" }], { ...opts, fill: "forwards" });
      const done = () => g.remove();
      a.onfinish = done;
      a.oncancel = done;
      running.current.push(a);
    }
  }, [dep, root]);

  useIsoLayoutEffect(() => () => { running.current.forEach((a) => a.cancel()); running.current = []; }, []);

  return before;
}
