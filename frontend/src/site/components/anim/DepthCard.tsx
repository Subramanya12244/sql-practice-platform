import type { CSSProperties, ElementType, ReactNode } from "react";
import { usePointerDepth } from "../../lib/anim/usePointerDepth";
import "../../styles/anim.css";

/**
 * A card with pointer depth (2.5D). Put focusable content (a link or button) inside: keyboard focus on it gives the card the
 * same lifted pose the mouse gives. Touch and reduced motion get the flat card, with all content in place. Put layers that
 * should float in `DepthLayer`.
 */
export function DepthCard({ children, as: Tag = "div", className = "", maxDeg }: { children: ReactNode; as?: ElementType; className?: string; maxDeg?: number }) {
  const { ref, handlers } = usePointerDepth<HTMLElement>({ maxDeg });
  return <Tag ref={ref} className={`df-depth ${className}`} data-depth-state="idle" {...handlers}>{children}</Tag>;
}

/** A layer inside a DepthCard. `z` is its distance toward the viewer in px; `shift` how far it slides with the pointer. */
export function DepthLayer({ children, z = 12, shift = 4, className = "" }: { children: ReactNode; z?: number; shift?: number; className?: string }) {
  return <div className={`df-depth-layer ${className}`} style={{ "--df-z": z, "--df-shift": shift } as CSSProperties}>{children}</div>;
}
