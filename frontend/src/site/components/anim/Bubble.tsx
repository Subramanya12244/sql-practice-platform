import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import "../../styles/anim.css";

/** useLayoutEffect on the client, useEffect on the server (so server rendering never warns). */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type BubbleKind = "sql" | "python" | "data-engineering" | "neutral";

/**
 * A concept bubble: a pill that explains one SQL, Python or Data Engineering idea.
 *
 * Same information three ways: mouse hover shows the detail, keyboard focus shows it (Tab to the bubble), and a tap or click
 * pins it open (Escape closes it). `aria-expanded` and `aria-controls` tie the button to its detail, which is always in the
 * DOM. Before hydration, with JavaScript off, and in print, the detail is a plain caption under the bubble: nothing is hidden.
 * Movement is a short transform on hover/focus; reduced motion (system or in-app switch) removes it, the popover still works.
 */
export function Bubble({ label, detail, kind = "neutral", size = "md", icon, defaultOpen = false, onToggle, className = "" }: {
  label: string;
  detail: ReactNode;
  kind?: BubbleKind;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  defaultOpen?: boolean;
  onToggle?: (open: boolean) => void;
  className?: string;
}) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [enhanced, setEnhanced] = useState(false);
  const [pinned, setPinned] = useState(defaultOpen);
  const [peek, setPeek] = useState(false); // hover or keyboard focus
  useEffect(() => setEnhanced(true), []);
  const open = pinned || peek;
  const detailRef = useRef<HTMLSpanElement>(null);
  // Keep the popover inside the viewport: measure when it opens and slide it sideways by the overflow (a CSS variable, applied to transform).
  useIsoLayoutEffect(() => {
    const d = detailRef.current;
    if (!d) return;
    if (!open || !enhanced) { d.style.removeProperty("--df-pop-x"); return; }
    d.style.removeProperty("--df-pop-x");
    const r = d.getBoundingClientRect();
    const margin = 8;
    const vw = document.documentElement.clientWidth;
    const shift = r.left < margin ? margin - r.left : r.right > vw - margin ? vw - margin - r.right : 0;
    if (shift) d.style.setProperty("--df-pop-x", `${Math.round(shift)}px`);
  }, [open, enhanced]);
  const lastOpen = useRef(open);
  useEffect(() => {
    if (lastOpen.current !== open) { lastOpen.current = open; onToggle?.(open); }
  }, [open, onToggle]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape" && (pinned || peek)) { e.stopPropagation(); setPinned(false); setPeek(false); }
  };
  const mouseOnly = (e: ReactPointerEvent) => e.pointerType === "mouse";

  return (
    <span ref={root} className={`df-bubble ${className}`} data-kind={kind} data-size={size} data-enhanced={enhanced ? "true" : "false"} data-open={open ? "true" : "false"}
      onPointerEnter={(e) => { if (mouseOnly(e)) setPeek(true); }}
      onPointerLeave={(e) => { if (mouseOnly(e)) setPeek(false); }}
      // Focus is tracked on the whole bubble, not only its button: the detail holds a link, and Tab from the button must be able to reach it.
      // Closing on the button's blur hid the link before focus got there, so focus fell to the page body (every second Tab stop).
      onFocus={(e) => { try { if ((e.target as HTMLElement).matches(":focus-visible")) setPeek(true); } catch { setPeek(true); /* engine without :focus-visible: treat focus as keyboard focus */ } }}
      onBlur={(e) => { if (!root.current?.contains(e.relatedTarget as Node | null)) setPeek(false); }}>
      <button type="button" className="df-bubble__btn" aria-expanded={open} aria-controls={id} onKeyDown={onKeyDown}
        onClick={() => { setPinned((p) => !p); setPeek(false); }}>
        {icon}<span>{label}</span>
      </button>
      <span id={id} ref={detailRef} className="df-bubble__detail" role="group" aria-label={`${label}: details`}>{detail}</span>
    </span>
  );
}
