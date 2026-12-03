import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useReducedMotionGate } from "../../lib/anim";
import "./home.css";

/**
 * "static" is the final layout (server HTML, first render, reduced motion). "armed" parks a rule at zero length, "in" draws it.
 * Armed only after hydration and never under reduced motion, so a visitor without motion (or without JS) always sees every rule.
 */
export type DrawState = "static" | "armed" | "in";

/** Draw state for one element: armed once motion is allowed, "in" the first time it is on screen. IntersectionObserver, no library. */
export function useDrawState(ref: RefObject<Element>, threshold = 0.2): DrawState {
  const { canAnimate } = useReducedMotionGate();
  const [state, setState] = useState<DrawState>("static");
  useEffect(() => {
    const el = ref.current;
    if (!canAnimate || !el || typeof IntersectionObserver === "undefined") { setState("static"); return; }
    setState("armed");
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setState("in"); io.disconnect(); }
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [canAnimate, ref, threshold]);
  return state;
}

/** The 3 px heavy rule that opens a section. It draws across once, the first time it is seen. */
export function DrawRule({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useDrawState(ref, 0.01);
  return <div ref={ref} aria-hidden="true" data-draw={state} className={`rule-heavy hm-draw ${className}`} />;
}

/** A section head: the schema eyebrow hangs in the index margin, the serif headline and its intro start at column 3. */
export function HomeHead({ id, eyebrow, title, intro }: { id: string; eyebrow: ReactNode; title: string; intro?: ReactNode }) {
  return (
    <header className="hm-head hm-grid">
      <div className="hm-margin hm-margin--head">{eyebrow}</div>
      <div className="hm-head__body">
        <h2 id={id} className="hm-h2">{title}</h2>
        {intro ? <p className="hm-head__intro">{intro}</p> : null}
      </div>
    </header>
  );
}
