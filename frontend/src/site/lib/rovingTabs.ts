import type { KeyboardEvent } from "react";

/**
 * Keyboard support for a role="tablist" with a roving tabindex (WAI-ARIA tabs, automatic activation): only the selected tab is in
 * the Tab order; Left/Right move (wrapping), Home/End jump; the tab that gets focus is selected. Tabs carry `data-tab-id`.
 * `onDelete` (optional): Delete closes the focused tab.
 */
export function onTabListKeyDown(e: KeyboardEvent<HTMLElement>, ids: string[], active: string | null, select: (id: string) => void, onDelete?: (id: string) => void): void {
  if (!ids.length) return;
  const from = (e.target as HTMLElement).closest?.("[data-tab-id]")?.getAttribute("data-tab-id") ?? active;
  const i = Math.max(0, ids.indexOf(from ?? ""));
  let next: number;
  switch (e.key) {
    case "ArrowRight": next = (i + 1) % ids.length; break;
    case "ArrowLeft": next = (i - 1 + ids.length) % ids.length; break;
    case "Home": next = 0; break;
    case "End": next = ids.length - 1; break;
    case "Delete":
      if (onDelete && from) { e.preventDefault(); onDelete(from); }
      return;
    default: return;
  }
  e.preventDefault();
  const id = ids[next];
  select(id);
  const list = e.currentTarget;
  // Focus after React re-rendered the new tabindex.
  queueMicrotask(() => [...list.querySelectorAll<HTMLElement>("[data-tab-id]")].find((el) => el.dataset.tabId === id)?.focus());
}
