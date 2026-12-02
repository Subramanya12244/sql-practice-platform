import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { CINEMATIC } from "../../lib/anim/tokens";
import { prefersReducedMotion, useSettled } from "../Motion";
import { useFirstView, type FirstViewPhase } from "./useFirstView";
import "./dash.css";

/** useLayoutEffect on the client, useEffect on the server (so server rendering never warns). */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Pure: eased progress 0..1 for the count-up (cubic ease-out), clamped. */
export const countProgress = (elapsedMs: number, durationMs: number): number => {
  if (!(durationMs > 0)) return 1;
  const p = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return 1 - Math.pow(1 - p, 3);
};

/** Pure: the fill of a bar as a 0..1 scale, safe for max 0, NaN and values past the end. */
export const fillScale = (value: number, max: number): number => (max > 0 && Number.isFinite(value) ? Math.max(0, Math.min(1, value / max)) : 0);

/**
 * A number that counts up once, the first time it scrolls into view, and otherwise just shows its value.
 *  - Server HTML and the first client render hold the real value.
 *  - A value that arrives from storage while the number is already on screen snaps (no count).
 *  - A number that starts below the fold is set to 0 after hydration and counts to its value when it first enters the viewport.
 *  - A change after that animates from the old value to the new one, like `CountUp`.
 *  - Frames write into the text node (no React render per frame), at most `CINEMATIC.scene` ms, then it stops.
 *  - Reduced motion (system or in-app switch) and low-end devices: the value, always.
 *  - Assistive technology: the moving digits are aria-hidden and a visually hidden copy holds the real value.
 */
export function DashCount({ value, format = (n: number) => n.toLocaleString(), enabled = true }: { value: number; format?: (n: number) => string; enabled?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate && enabled);
  const shown = useRef(value);
  const fmt = useRef(format);
  fmt.current = format;
  const raf = useRef(0);

  const write = (n: number) => {
    const el = ref.current;
    if (!el) return;
    const text = fmt.current(n);
    if (el.firstChild && el.firstChild === el.lastChild && el.firstChild.nodeType === 3) el.firstChild.nodeValue = text;
    else el.textContent = text;
  };

  // Armed: the starting pose, applied before the browser paints.
  useIsoLayoutEffect(() => {
    if (phase === "armed") { shown.current = 0; write(0); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase === "armed") return;
    const from = shown.current;
    shown.current = value;
    if (from === value || prefersReducedMotion() || !gate.canAnimate || !Number.isFinite(value) || !Number.isFinite(from)) { write(value); return; }
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = countProgress(t - t0, CINEMATIC.scene);
      write(Math.round(from + (value - from) * p));
      if (t - t0 < CINEMATIC.scene) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf.current); write(value); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, value, gate.canAnimate]);

  // The moving digits are hidden from assistive technology; a visually hidden twin always carries the real value, so a screen
  // reader never announces "0" or a half-way number while the count runs.
  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span ref={ref} aria-hidden="true" data-fv={phase}>{format(value)}</span>
    </>
  );
}

/**
 * A progress bar whose fill is a `transform: scaleX` (no layout work). Same accessible name and values as `ProgressBar`.
 * Below the fold it starts empty and fills once on first view; above the fold it is simply full to its value, and a later
 * change animates (after the first 150 ms, like `ProgressBar`).
 */
export function DashFill({ value, max = 100, label, tone = "accent", className = "", enabled = true }: { value: number; max?: number; label: string; tone?: "accent" | "success" | "secondary"; className?: string; enabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate && enabled);
  const settled = useSettled();
  return (
    <div ref={ref} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} data-fv={phase} data-settled={settled ? "true" : "false"}
      className={`df-fill ${className}`}>
      <div className="df-fill__bar" data-tone={tone} style={{ ["--df-fill" as string]: fillScale(value, max) }} />
    </div>
  );
}

/** Wrapper that applies the first-view entrance (rise and fade) to its child group, for cards below the fold. */
export function FirstViewReveal({ children, className = "", as: Tag = "div", index = 0 }: { children: ReactNode; className?: string; as?: "div" | "li" | "section"; index?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const gate = useReducedMotionGate();
  const phase: FirstViewPhase = useFirstView(ref, gate.canAnimate);
  const Cmp = Tag as "div";
  return <Cmp ref={ref} className={`df-fv-reveal ${className}`} data-fv={phase} style={{ ["--df-i" as string]: Math.min(index, 5) }}>{children}</Cmp>;
}
