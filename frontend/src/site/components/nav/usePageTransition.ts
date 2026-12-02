import { useRef, type RefObject } from "react";
import { canAnimateNow } from "../../lib/anim/motionGate";
import { PAGE_KEYFRAMES, PAGE_TIMING, shouldPlayPageTransition } from "../../lib/navMotion";
import { useIsoLayoutEffect } from "./useIsoLayoutEffect";

/**
 * Route transition: when the content of `el` is swapped for another page (`contentKey` changed), the new content settles in
 * with a short opacity + translate animation (Web Animations API, compositor only).
 *
 * - It runs at the moment the new page is committed, not when the URL changes, so a slow route never waits for it and the old
 *   page is never animated while the new one is still loading.
 * - It never blocks anything: no pointer-events change, no focus change, no scroll change. A new navigation cancels the
 *   running one and starts its own; unmount cancels it. `fill: backwards` leaves nothing behind when it ends.
 * - Not on the first load, not when motion is reduced (system, in-app switch, low-end device), not without WAAPI.
 */
export function usePageTransition(ref: RefObject<HTMLElement>, contentKey: string): void {
  const prevKey = useRef<string | null>(null);
  const running = useRef<Animation | null>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    const prev = prevKey.current;
    prevKey.current = contentKey;
    running.current?.cancel();
    running.current = null;
    if (!el) return;
    const play = shouldPlayPageTransition({ prevKey: prev, nextKey: contentKey, reduced: !canAnimateNow(), supported: typeof el.animate === "function" });
    if (!play) return;
    running.current = el.animate(PAGE_KEYFRAMES, PAGE_TIMING);
  }, [ref, contentKey]);
  useIsoLayoutEffect(() => () => { running.current?.cancel(); running.current = null; }, []);
}
