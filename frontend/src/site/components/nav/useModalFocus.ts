import { useEffect, useRef, type RefObject } from "react";
import { nextTrapIndex } from "../../lib/navMotion";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && !el.hasAttribute("inert") && !el.closest("[inert], [hidden]"));
}

/**
 * Modal focus behaviour for a dialog while `active`:
 *  - Escape closes it from anywhere (focus inside, on the page, or on the body). Handled in the capture phase and stopped, so
 *    it closes only this dialog and never reaches an editor or another panel behind it.
 *  - Tab and Shift+Tab wrap inside `ref`; if focus is somewhere outside (a click on the backdrop), it is pulled back in.
 *  - On close, focus returns to the element that had it when the dialog opened (the opener), if it is still on the page.
 */
export function useModalFocus(active: boolean, ref: RefObject<HTMLElement>, onEscape: () => void): void {
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        escape.current();
        return;
      }
      if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
      const root = ref.current;
      if (!root) return;
      const items = focusablesIn(root);
      if (!items.length) { e.preventDefault(); return; }
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = nextTrapIndex(at, items.length, e.shiftKey);
      // Only intercept at the edges (or when outside); inside the list the browser's own order is right.
      if (at < 0 || (e.shiftKey && at === 0) || (!e.shiftKey && at === items.length - 1)) {
        e.preventDefault();
        items[next]?.focus();
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      const root = ref.current;
      if (!root || root.contains(e.target as Node)) return;
      const items = focusablesIn(root);
      (items[0] ?? root).focus();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocusIn);
      if (opener && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    };
  }, [active, ref]);
}

/** Escape closes a non-modal panel (the mobile menu) from anywhere, and focus goes back to its toggle. */
export function useEscapeToClose(active: boolean, onClose: () => void, returnTo: RefObject<HTMLElement>): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      close.current();
      returnTo.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, returnTo]);
}
