import { useEffect, useRef, useState } from "react";
import { isMotionReduced } from "../../lib/anim/motionGate";
import { getMotionConfig } from "../../lib/motion-studio/config";
import { useIsoLayoutEffect } from "./useIsoLayoutEffect";

/**
 * Keeps a panel mounted long enough to play its exit, and gives it a "shown" flag a frame after it mounts so a CSS transition
 * on `[data-state]` has a closed state to start from.
 *
 * - `mounted`: render the panel. True while open and during the exit.
 * - `shown`: put `data-state="open"` on it. Follows `open` (immediately when closing, one frame later when opening).
 * Reduced motion: no exit wait and no frame delay, so the panel is simply there or gone.
 * Interruptible: reopening during the exit cancels the unmount timer and the same element transitions back.
 * Server and first render: `mounted` is `open`, `shown` is `open` (a closed panel renders nothing).
 */
export function usePresence(open: boolean, exitMs: number): { mounted: boolean; shown: boolean } {
  const [exiting, setExiting] = useState(false);
  const [shown, setShown] = useState(open);
  const wasOpen = useRef(open);
  const timer = useRef<number | undefined>(undefined);
  const frame = useRef(0);

  useIsoLayoutEffect(() => {
    window.clearTimeout(timer.current);
    cancelAnimationFrame(frame.current);
    const was = wasOpen.current;
    wasOpen.current = open;
    if (open) {
      setExiting(false);
      if (isMotionReduced()) setShown(true);
      else frame.current = requestAnimationFrame(() => { frame.current = requestAnimationFrame(() => setShown(true)); });
    } else if (was) {
      setShown(false);
      if (isMotionReduced() || exitMs <= 0) setExiting(false);
      else {
        setExiting(true);
        timer.current = window.setTimeout(() => setExiting(false), getMotionConfig().dur(exitMs) + 40); // the CSS exit runs at the Studio speed too
      }
    }
    return () => { window.clearTimeout(timer.current); cancelAnimationFrame(frame.current); };
  }, [open, exitMs]);
  useEffect(() => () => { window.clearTimeout(timer.current); cancelAnimationFrame(frame.current); }, []);

  return { mounted: open || exiting, shown: open && shown };
}
