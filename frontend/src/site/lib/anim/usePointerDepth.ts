/**
 * Pointer depth (2.5D): a card tilts a few degrees toward the mouse and its layers shift by their own depth.
 *
 *  - Mouse only. Touch and pen never tilt (there is no hover on touch; tilt on drag would fight scrolling).
 *  - Off for reduced motion (system or in-app switch), low-end devices, and while a query or Python run is in progress.
 *  - Keyboard equivalent: when focus enters the card by keyboard (`:focus-visible`) it takes the "focus" pose, a lift with the
 *    layers raised, which shows the same layered state the pointer shows. It ends when focus leaves.
 *  - No React state per pointer move: values are written to CSS custom properties on the element, coalesced to one write per
 *    animation frame; styles/anim.css turns them into a `transform`. Only transform changes, so there is no layout work.
 *  - Interruptible: leaving the card or pressing a key resets to the resting pose with a short CSS transition.
 */
import { useCallback, useEffect, useRef, type FocusEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { CINEMATIC_LIMITS } from "./tokens";
import { isHeavyWorkBusy } from "./heavyWork";
import { useReducedMotionGate } from "./motionGate";

export type DepthState = "idle" | "pointer" | "focus";

/** Pure: pointer position inside a rectangle as -1..1 on each axis plus the tilt in degrees. Clamped, finite for any input. */
export function tiltFromPoint(x: number, y: number, rect: { left: number; top: number; width: number; height: number }, maxDeg: number = CINEMATIC_LIMITS.tiltMaxDeg) {
  const w = rect.width > 0 ? rect.width : 1;
  const h = rect.height > 0 ? rect.height : 1;
  const clamp = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  const nx = clamp(((x - rect.left) / w) * 2 - 1);
  const ny = clamp(((y - rect.top) / h) * 2 - 1);
  // Top of the card tilts away from you when the pointer is near the top: rotateX is positive for a pointer at the top.
  return { nx, ny, rx: -ny * maxDeg, ry: nx * maxDeg };
}

/** Pure: does this pointer type drive depth? Mouse only. */
export const drivesDepth = (pointerType: string): boolean => pointerType === "mouse";

export type PointerDepth<T extends HTMLElement> = {
  ref: RefObject<T | null>;
  /** Spread on the same element as `ref`. */
  handlers: {
    onPointerMove: (e: ReactPointerEvent<T>) => void;
    onPointerLeave: (e: ReactPointerEvent<T>) => void;
    onFocus: (e: FocusEvent<T>) => void;
    onBlur: (e: FocusEvent<T>) => void;
  };
  /** True when depth is allowed at all (the card can render a hint of it, e.g. a class). */
  enabled: boolean;
};

export function usePointerDepth<T extends HTMLElement = HTMLDivElement>(opts: { maxDeg?: number; disabled?: boolean } = {}): PointerDepth<T> {
  const ref = useRef<T | null>(null);
  const gate = useReducedMotionGate();
  const enabled = gate.canAnimate && !opts.disabled;
  const maxDeg = opts.maxDeg ?? CINEMATIC_LIMITS.tiltMaxDeg;
  const raf = useRef(0);
  const pending = useRef<{ nx: number; ny: number; rx: number; ry: number } | null>(null);

  const setState = useCallback((state: DepthState) => {
    const el = ref.current;
    if (el) el.dataset.depthState = state;
  }, []);

  const reset = useCallback(() => {
    cancelAnimationFrame(raf.current);
    pending.current = null;
    const el = ref.current;
    if (!el) return;
    el.dataset.depthState = "idle";
    for (const v of ["--df-rx", "--df-ry", "--df-nx", "--df-ny"]) el.style.removeProperty(v);
  }, []);

  // Leaving "enabled" (reduced motion turned on, heavy work) or unmounting always returns to the resting pose.
  useEffect(() => {
    if (!enabled) reset();
    return () => cancelAnimationFrame(raf.current);
  }, [enabled, reset]);

  const flush = useCallback(() => {
    raf.current = 0;
    const el = ref.current;
    const p = pending.current;
    if (!el || !p) return;
    el.style.setProperty("--df-rx", `${p.rx.toFixed(2)}deg`);
    el.style.setProperty("--df-ry", `${p.ry.toFixed(2)}deg`);
    el.style.setProperty("--df-nx", p.nx.toFixed(3));
    el.style.setProperty("--df-ny", p.ny.toFixed(3));
  }, []);

  const onPointerMove = useCallback((e: ReactPointerEvent<T>) => {
    const el = ref.current;
    if (!enabled || !el || !drivesDepth(e.pointerType) || isHeavyWorkBusy()) return;
    if (el.dataset.depthState === "focus") return; // a keyboard user's pose stays put
    el.dataset.depthState = "pointer";
    pending.current = tiltFromPoint(e.clientX, e.clientY, el.getBoundingClientRect(), maxDeg);
    if (!raf.current) raf.current = requestAnimationFrame(flush);
  }, [enabled, maxDeg, flush]);

  const onPointerLeave = useCallback((e: ReactPointerEvent<T>) => {
    if (!drivesDepth(e.pointerType)) return;
    const el = ref.current;
    if (el?.dataset.depthState === "focus") return;
    reset();
  }, [reset]);

  const onFocus = useCallback((e: FocusEvent<T>) => {
    if (!enabled) return;
    // Only keyboard focus: a mouse click that focuses a link must not freeze the pointer tilt.
    let visible = true;
    try { visible = (e.target as Element).matches(":focus-visible"); } catch { /* old engine: treat as keyboard focus */ }
    if (!visible) return;
    cancelAnimationFrame(raf.current);
    pending.current = null;
    const el = ref.current;
    if (el) for (const v of ["--df-rx", "--df-ry", "--df-nx", "--df-ny"]) el.style.removeProperty(v);
    setState("focus");
  }, [enabled, setState]);

  const onBlur = useCallback((e: FocusEvent<T>) => {
    const el = ref.current;
    if (el && e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
    if (el?.dataset.depthState === "focus") reset();
  }, [reset]);

  return { ref, handlers: { onPointerMove, onPointerLeave, onFocus, onBlur }, enabled };
}
