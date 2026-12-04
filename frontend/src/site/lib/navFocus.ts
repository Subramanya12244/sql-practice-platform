/**
 * Pure keyboard logic for the sidebar's roving focus. No React, no DOM.
 * `at` is the focused row's index among the visible rows (-1 when focus is elsewhere). Returns the index to move to, or null
 * when the key is not a navigation key. Arrow keys stop at the ends (no wrap): a list this long is easier to read as a column.
 */
export function nextRovingIndex(at: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowDown": return at < 0 ? 0 : Math.min(count - 1, at + 1);
    case "ArrowUp": return at < 0 ? count - 1 : Math.max(0, at - 1);
    case "Home": return 0;
    case "End": return count - 1;
    default: return null;
  }
}
