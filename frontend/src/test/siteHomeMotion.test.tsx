import { describe, expect, it, vi } from "vitest";
import { act } from "react-dom/test-utils";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../contexts/ThemeContext";
import { CONCEPT_GROUPS, STICKER_SAMPLES, STORY_STEPS } from "../site/components/home/homeData";
import { HomeStory } from "../site/components/home/HomeStory";
import { ConceptBubbles } from "../site/components/home/ConceptBubbles";
import { HomeHero } from "../site/components/home/HomeHero";
import { matchRoute } from "../site/routes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;

const tree = (
  <ThemeProvider><MemoryRouter>
    <HomeHero startHref="/daily/day/1" started={false} stats={[["90", "daily lessons"]]} />
    <HomeStory />
    <ConceptBubbles />
  </MemoryRouter></ThemeProvider>
);

describe("home experience: content and links", () => {
  it("every story, concept and sticker link opens a real route", () => {
    const hrefs = [...STORY_STEPS.map((s) => s.to), ...CONCEPT_GROUPS.flatMap((g) => [g.to, ...g.concepts.map((c) => c.to)]), ...STICKER_SAMPLES.map((s) => s.to)];
    for (const h of new Set(hrefs)) expect(matchRoute(h).route.path, `${h} is not a route`).not.toBe("*");
  });

  it("covers SQL, Python and Data Engineering with four concepts each, in a fixed order", () => {
    expect(CONCEPT_GROUPS.map((g) => g.kind)).toEqual(["sql", "python", "data-engineering"]);
    for (const g of CONCEPT_GROUPS) expect(g.concepts).toHaveLength(4);
    expect(STORY_STEPS.map((s) => s.kind)).toEqual(["rows", "query", "clean", "model", "skill"]);
  });

  it("no new heading repeats a name the existing home headings and e2e selectors rely on (strict-mode safe)", () => {
    const html = renderToString(tree);
    const names = [...html.matchAll(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/g)].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase());
    for (const domain of ["sql and databases", "python and analytics", "data engineering", "business intelligence"]) {
      expect(names.filter((n) => n.includes(domain)), domain).toEqual([]);
    }
    for (const step of ["learn", "practice", "build", "prove", "grow"]) expect(names).not.toContain(step);
  });

  it("the server HTML is complete: headline once as text, every step and every concept detail in place, nothing hidden inline", () => {
    const html = renderToString(tree);
    expect(html).toContain("Become a Data Professional.");
    for (const s of STORY_STEPS) { expect(html).toContain(s.title); expect(html).toContain(s.cta); }
    for (const c of CONCEPT_GROUPS.flatMap((g) => g.concepts)) { expect(html).toContain(c.detail); expect(html).toContain(`aria-label="${c.action}"`); }
    expect(html).not.toMatch(/style="[^"]*opacity:\s*0/);
    expect(html).not.toContain("visibility:hidden");
  });
});

describe("home experience: hydration", () => {
  it("hydrating the server HTML reports no mismatch", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(tree);
    const recoverable: unknown[] = [];
    const errors: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => { errors.push(a.map(String).join(" ")); });
    await act(async () => { hydrateRoot(container, tree, { onRecoverableError: (e) => recoverable.push(e) }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    spy.mockRestore();
    expect(recoverable).toEqual([]);
    expect(errors.filter((m) => /hydrat|did not match|418|423|425/i.test(m))).toEqual([]);
    // After hydration the bubble detail is a popover, still in the DOM and tied to its button.
    const btn = container.querySelector<HTMLButtonElement>(".df-bubble__btn")!;
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector(`#${CSS.escape(btn.getAttribute("aria-controls")!)}`)).toBeTruthy();
  });

  it("tapping a bubble opens it and a tap elsewhere closes it", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(tree); });
    const [first, second] = [...container.querySelectorAll<HTMLButtonElement>(".df-bubble__btn")];
    await act(async () => { first.click(); });
    expect(first.getAttribute("aria-expanded")).toBe("true");
    await act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(first.getAttribute("aria-expanded")).toBe("false");
    await act(async () => { second.click(); });
    expect(second.getAttribute("aria-expanded")).toBe("true");
  });
});
