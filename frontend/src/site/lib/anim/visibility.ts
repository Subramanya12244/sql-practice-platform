/**
 * Pause helpers: a scene only runs while it is on screen, the tab is visible, and no heavy work is running.
 * `observeActive` is the framework-free core (testable with fake observers); `useInViewActive` is the React wrapper.
 */
import { useEffect, useState, type RefObject } from "react";
import { isHeavyWorkBusy, subscribeHeavyWork } from "./heavyWork";

export type ActiveOptions = {
  /** IntersectionObserver rootMargin: start a little before the element is on screen. */
  rootMargin?: string;
  /** Pause while heavy work (query or Python run) is in progress. Default true. */
  pauseOnHeavyWork?: boolean;
};

/**
 * Calls `onChange(true)` while `el` is intersecting AND the document is visible AND no heavy work runs, `onChange(false)`
 * otherwise; only on changes. Returns a dispose that removes every listener and observer. Without IntersectionObserver the
 * element counts as in view (static fallback: never stuck inactive).
 */
export function observeActive(el: Element, onChange: (active: boolean) => void, opts: ActiveOptions = {}): () => void {
  const pauseOnHeavy = opts.pauseOnHeavyWork !== false;
  let inView = typeof IntersectionObserver === "undefined";
  let last: boolean | null = null;
  const compute = () => {
    const visible = typeof document === "undefined" || !document.hidden;
    const next = inView && visible && !(pauseOnHeavy && isHeavyWorkBusy());
    if (next !== last) { last = next; onChange(next); }
  };
  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver((entries) => {
      const latest = entries[entries.length - 1];
      if (latest) { inView = latest.isIntersecting; compute(); }
    }, { rootMargin: opts.rootMargin ?? "0px" });
    io.observe(el);
  }
  const onVis = () => compute();
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVis);
  const unsubHeavy = pauseOnHeavy ? subscribeHeavyWork(compute) : () => {};
  compute();
  return () => {
    io?.disconnect();
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVis);
    unsubHeavy();
  };
}

/** True while the referenced element is on screen, the tab is visible and no heavy work runs. First render: false. */
export function useInViewActive(ref: RefObject<Element | null>, opts: ActiveOptions = {}): boolean {
  const [active, setActive] = useState(false);
  const { rootMargin, pauseOnHeavyWork } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observeActive(el, setActive, { rootMargin, pauseOnHeavyWork });
  }, [ref, rootMargin, pauseOnHeavyWork]);
  return active;
}
