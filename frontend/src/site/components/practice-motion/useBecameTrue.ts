import { useEffect, useRef, useState } from "react";

/**
 * True once `value` flips from false to true AFTER the page settled. A value that is already true when the page loads (progress
 * read from storage right after hydration) never counts, so a returning learner sees a finished exercise as simply finished
 * and only a pass that happens now plays its arrival. Stays false on the server and on the first render.
 */
export function useBecameTrue(value: boolean, settleMs = 400): boolean {
  const [became, setBecame] = useState(false);
  const settled = useRef(false);
  const prev = useRef(value);
  useEffect(() => {
    const id = window.setTimeout(() => { settled.current = true; prev.current = value; }, settleMs);
    return () => window.clearTimeout(id);
    // Runs once per mount: the settle window starts at mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settleMs]);
  useEffect(() => {
    if (settled.current && !prev.current && value) setBecame(true);
    if (settled.current) prev.current = value;
    if (!value) setBecame(false);
  }, [value]);
  return became;
}
