/**
 * Where the Lens goes. Pure geometry, so it can be tested without a browser. All rectangles are in the same coordinate space
 * (the viewport). The lens must not cover a sibling term and must stay inside the viewport's width; it prefers below its term (where
 * a reserved band of empty space sits), then above, then beside. If nothing is clear, the candidate that covers the least wins.
 */
export type Rect = { left: number; top: number; width: number; height: number };
export type LensPlacement = "below" | "above" | "end" | "start";

const overlap = (a: Rect, b: Rect) => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};

export function placeLens(o: { trigger: Rect; siblings: Rect[]; lens: { width: number; height: number }; viewportWidth: number; gap?: number; edge?: number }): { placement: LensPlacement; left: number; top: number } {
  const { trigger: t, siblings, lens, viewportWidth } = o;
  const gap = o.gap ?? 10;
  const edge = o.edge ?? 8;
  const maxLeft = Math.max(edge, viewportWidth - edge - lens.width);
  const clampX = (x: number) => Math.min(Math.max(x, edge), maxLeft);
  const centered = clampX(t.left + t.width / 2 - lens.width / 2);
  const middle = t.top + t.height / 2 - lens.height / 2;
  const candidates: { placement: LensPlacement; left: number; top: number }[] = [
    { placement: "below", left: centered, top: t.top + t.height + gap },
    { placement: "above", left: centered, top: t.top - lens.height - gap },
    { placement: "end", left: t.left + t.width + gap, top: middle },
    { placement: "start", left: t.left - lens.width - gap, top: middle },
  ];
  const cost = (c: { left: number; top: number }) => {
    const r: Rect = { left: c.left, top: c.top, width: lens.width, height: lens.height };
    const sideways = c.left < edge - 0.5 || c.left > maxLeft + 0.5 ? 1e9 : 0; // off the viewport horizontally: never acceptable
    return siblings.reduce((sum, s) => sum + overlap(r, s), sideways);
  };
  let best = candidates[0];
  let bestCost = cost(best);
  for (const c of candidates) {
    const k = cost(c);
    if (k < bestCost) { best = c; bestCost = k; }
    if (bestCost === 0) break;
  }
  return best;
}
