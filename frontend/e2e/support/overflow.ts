import { expect, type Page } from "@playwright/test";

/** One element that sticks out past the right edge of the viewport. */
export interface Offender {
  /** A short CSS-like path: `main > article.daily > table.df-x`. */
  path: string;
  right: number;
  width: number;
  /** How far it sticks out past its parent's right edge (> 0: this element is wider than its box, a likely culprit). */
  pastParent: number;
  /** Computed styles that usually explain a wide box. */
  style: string;
  text: string;
}

export interface OverflowReport {
  scrollWidth: number;
  clientWidth: number;
  /** scrollWidth - clientWidth: > 1 means the page scrolls sideways. */
  excess: number;
  offenders: Offender[];
}

/**
 * Measures horizontal page overflow and lists the elements that cause it.
 * An element counts when its box ends right of `documentElement.clientWidth + 1`, and it is not:
 *   - inside a container that scrolls or clips horizontally (overflow-x auto/scroll/hidden/clip): such content cannot widen the page;
 *   - position: fixed (fixed boxes do not add to the page's scrollable area), or inside one;
 *   - hidden (display none, visibility hidden, zero size) or visually hidden (sr-only: 1px box with clip).
 * Offenders whose box also sticks out past their parent's box come first: those are where the width starts.
 */
export async function measureOverflow(page: Page, limit = 15): Promise<OverflowReport> {
  return page.evaluate((max) => {
    const doc = document.documentElement;
    const cw = doc.clientWidth;
    const clipsX = (s: CSSStyleDeclaration) => ["auto", "scroll", "hidden", "clip"].includes(s.overflowX);
    const describe = (el: Element) => {
      const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join(".") : "";
      const id = el.id ? `#${el.id}` : "";
      const testid = el.getAttribute("data-testid") ? `[data-testid=${el.getAttribute("data-testid")}]` : "";
      return `${el.tagName.toLowerCase()}${id}${testid}${cls ? `.${cls}` : ""}`;
    };
    const pathOf = (el: Element) => {
      const parts: string[] = [];
      for (let e: Element | null = el; e && e !== document.body && parts.length < 5; e = e.parentElement) parts.unshift(describe(e));
      return parts.join(" > ");
    };
    /** True when the element is excluded, given the chain of ancestors. */
    const excluded = (el: Element) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed") return true;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return true;
      if (r.width <= 1 && r.height <= 1) return true; // sr-only
      if (s.clip && s.clip !== "auto" && s.position === "absolute") return true; // sr-only (clip: rect(0 0 0 0))
      for (let a = el.parentElement; a && a !== doc; a = a.parentElement) {
        const as = getComputedStyle(a);
        if (as.position === "fixed" || as.display === "none") return true;
        if (a !== document.body && clipsX(as)) return true;
      }
      return false;
    };
    const out: (Offender & { culprit: boolean })[] = [];
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= cw + 1) continue;
      if (excluded(el)) continue;
      const p = el.parentElement?.getBoundingClientRect();
      const pastParent = p ? Math.round(r.right - p.right) : 0;
      const s = getComputedStyle(el);
      out.push({
        path: pathOf(el),
        right: Math.round(r.right),
        width: Math.round(r.width),
        pastParent,
        style: `display:${s.display} width:${s.width} min-width:${s.minWidth} white-space:${s.whiteSpace} overflow-x:${s.overflowX}`,
        text: (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60),
        culprit: pastParent > 1,
      });
    }
    out.sort((a, b) => Number(b.culprit) - Number(a.culprit) || b.right - a.right);
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: cw,
      excess: doc.scrollWidth - cw,
      offenders: out.slice(0, max).map(({ culprit: _c, ...o }) => o),
    };
  }, limit);
}

/** Readable failure message: the page, the sizes, then one line per offender. */
export function formatOverflow(label: string, r: OverflowReport): string {
  const lines = r.offenders.map((o) => `  - ${o.path}\n      right=${o.right}px width=${o.width}px pastParent=${o.pastParent}px ${o.style}${o.text ? `\n      "${o.text}"` : ""}`);
  return `${label}: page scrolls sideways by ${r.excess}px (scrollWidth ${r.scrollWidth} > clientWidth ${r.clientWidth})\n${lines.join("\n") || "  (no single element found: check pseudo-elements, margins or transforms)"}`;
}

/**
 * Fails the test when the page scrolls sideways (scrollWidth > clientWidth + 1), printing the offending elements.
 * Waits for the network to go quiet first, so lazily loaded parts (editors, dashboard sheets) are measured too.
 */
export async function expectNoPageOverflow(page: Page, label: string): Promise<OverflowReport> {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => { /* a long-poll or worker: measure anyway */ });
  await page.evaluate(() => document.fonts?.ready);
  const r = await measureOverflow(page);
  expect(r.excess, formatOverflow(label, r)).toBeLessThanOrEqual(1);
  return r;
}
