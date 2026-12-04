import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";
import { MOTION } from "../lib/motion";
import { getMotionConfig } from "../lib/motion-studio/config";

/** True when motion must stay off: the OS setting, the Reduced Motion profile or a low-end device (Motion Studio). Safe on the server (returns false). */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && getMotionConfig().reduced;
}

/**
 * False for the first moments after a component mounts, true afterwards. Progress that arrives from storage right after hydration
 * should snap into place; only changes that happen later (a task passes, a question is solved) should animate.
 */
export function useSettled(afterMs = 150): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(true), afterMs);
    return () => window.clearTimeout(id);
  }, [afterMs]);
  return settled;
}

/**
 * Scroll reveal. The server HTML (and first client render) is fully visible, so there is no
 * flash and no content hidden from crawlers. After hydration, a section that starts below
 * the fold is hidden and fades up once it is 10% in view. One observer per instance,
 * disconnected after it fires.
 */
export function Reveal({ children, as: Tag = "div", className = "" }: { children: ReactNode; as?: ElementType; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState<"idle" | "pending" | "in">("idle");
  useEffect(() => {
    const el = ref.current;
    if (!el || !getMotionConfig().fx.scrollReveal || typeof IntersectionObserver === "undefined") return; // the Motion Studio "scroll reveal" switch (off when reduced too)
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return; // already on screen
    setState("pending");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("in");
          io.disconnect();
        }
      },
      // Reveal a little before the section is fully in view, so a fast scroll never lands on blank space.
      { threshold: 0.05, rootMargin: "0px 0px 120px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const cls = state === "pending" ? "reveal-pending" : state === "in" ? "reveal-in" : "";
  return <Tag ref={ref} className={`${cls} ${className}`}>{children}</Tag>;
}

/** Writes into React's own text node (not `textContent`, which would replace it): a later React render, for instance after the Motion Studio switch turns off, still updates what is on screen. */
function setText(el: HTMLElement, text: string) {
  const n = el.firstChild;
  if (n && n.nodeType === 3) n.nodeValue = text;
  else el.textContent = text;
}

/**
 * A number that counts to its new value when it changes after mount (e.g. progress loaded
 * from storage). The first render shows the real value, so SSR and hydration match.
 * The frames write straight into the text node, so React does not re-render the page forty times for one number; React's own
 * render always holds the final value. Runs for at most `duration` ms, then stops.
 */
export function CountUp({ value, duration = MOTION.slow + 120, format = (n: number) => n.toLocaleString() }: { value: number; duration?: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  const fmt = useRef(format);
  fmt.current = format;
  const latest = useRef(value);
  latest.current = value; // the cleanup below must snap to the CURRENT value, not the one its effect started with
  useEffect(() => {
    const start = from.current;
    from.current = value;
    const el = ref.current;
    const cfg = getMotionConfig();
    if (!el || start === value || !cfg.fx.countUp || !Number.isFinite(value) || !Number.isFinite(start)) return; // the Motion Studio "count-up" switch (off when reduced too)
    let raf = 0;
    const t0 = performance.now();
    const total = Math.max(1, cfg.dur(duration)); // follows the Motion Studio speed
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / total);
      const eased = 1 - Math.pow(1 - p, 3);
      setText(el, fmt.current(Math.round(start + (value - start) * eased)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setText(el, fmt.current(latest.current)); };
  }, [value, duration]);
  return <span ref={ref}>{format(value)}</span>;
}
