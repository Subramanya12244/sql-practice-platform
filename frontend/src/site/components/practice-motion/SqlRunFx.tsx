import type { ReactNode } from "react";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import type { Verdict } from "./logic";
import "../../styles/anim.css";
import "./practiceMotion.css";

/** One-shot flash over the results area for a verdict (ember for a pass, a red edge for a miss; flat, no glow). `nonce` changes on every new verdict, so the same verdict replays. */
export function VerdictFlash({ kind, nonce }: { kind: Verdict; nonce: number }) {
  const gate = useReducedMotionGate();
  if (kind === "none" || nonce === 0 || !gate.canAnimate) return null;
  return <span key={nonce} className="pm-flash" data-kind={kind} aria-hidden data-testid="pm-verdict-flash" />;
}

/** The icon of a passed check, with a short pop. Static when motion is off (CSS), the icon is always there. */
export function VerdictBurst({ children }: { children: ReactNode }) {
  return <span className="pm-burst">{children}</span>;
}

/**
 * Wraps the results area. When `nonce` changes a new result has arrived: the wrapper replays an arrival animation (a slide-in
 * for rows, a short nudge for an error) WITHOUT remounting what is inside, so sorting, filtering and scroll stay put. Nothing
 * plays on the first render or for a nonce of 0.
 */
export function ResultArrival({ nonce, kind, children }: { nonce: number; kind: "ok" | "err" | "fade" | "strike"; children: ReactNode }) {
  const gate = useReducedMotionGate();
  const play = nonce > 0 && gate.canAnimate;
  // The parity of the nonce picks keyframe name a or b (see practiceMotion.css), so each arrival restarts the animation.
  return (
    <div className={`h-full ${play ? "pm-ab" : ""}`} data-ab={play ? (nonce % 2 ? "a" : "b") : undefined} data-kind={play ? kind : undefined}>
      {children}
    </div>
  );
}
