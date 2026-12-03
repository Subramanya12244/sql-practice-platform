import { describe, expect, it, vi } from "vitest";
import { act } from "react-dom/test-utils";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../contexts/ThemeContext";
import { CONCEPT_GROUPS, STAMP_DESTINATION, STORY_STEPS } from "../site/components/home/homeData";
import { HomeStory } from "../site/components/home/HomeStory";
import { ConceptLens } from "../site/components/home/ConceptLens";
import { HomeHero } from "../site/components/home/HomeHero";
import { HomeFooter } from "../site/components/home/HomeFooter";
import { HERO_ROWS } from "../site/components/home/northwindHome";
import { ACHIEVEMENTS } from "../site/lib/gamification";
import { matchRoute } from "../site/routes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;

const stats = [{ label: "daily_lessons", value: "90", to: "/daily" }, { label: "sql_questions", value: "150", to: "/questions" }];
const tree = (
  <ThemeProvider><MemoryRouter>
    <HomeHero startHref="/daily/day/1" started={false} stats={stats} />
    <HomeStory />
    <ConceptLens />
    <HomeFooter />
  </MemoryRouter></ThemeProvider>
);

describe("home experience: content and links", () => {
  it("every story, concept, stamp and footer link opens a real route", () => {
    const hrefs = [...STORY_STEPS.map((s) => s.to), ...CONCEPT_GROUPS.flatMap((g) => [g.to, ...g.concepts.map((c) => c.to)]), ...Object.values(STAMP_DESTINATION).map((d) => d.to), ...stats.map((s) => s.to)];
    for (const h of new Set(hrefs)) expect(matchRoute(h).route.path, `${h} is not a route`).not.toBe("*");
  });

  it("every stamp counter has a destination, and the five story kinds and three concept groups are in a fixed order", () => {
    for (const c of new Set(ACHIEVEMENTS.map((a) => a.counter))) expect(STAMP_DESTINATION[c], c).toBeTruthy();
    expect(CONCEPT_GROUPS.map((g) => g.kind)).toEqual(["sql", "python", "data-engineering"]);
    for (const g of CONCEPT_GROUPS) expect(g.concepts).toHaveLength(4);
    expect(STORY_STEPS.map((s) => s.kind)).toEqual(["rows", "query", "clean", "model", "insight"]);
  });

  it("no new heading repeats a name the existing home headings and e2e selectors rely on (strict-mode safe)", () => {
    const html = renderToString(tree);
    const names = [...html.matchAll(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/g)].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase());
    for (const domain of ["sql and databases", "python and analytics", "data engineering", "business intelligence"]) {
      expect(names.filter((n) => n.includes(domain)), domain).toEqual([]);
    }
    for (const step of ["learn", "practice", "build", "prove", "grow"]) expect(names).not.toContain(step);
  });

  it("the server HTML is complete: one h1, real result rows, every step and every concept text in place, nothing hidden inline", () => {
    const html = renderToString(tree);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain("Become a Data Professional.");
    for (const r of HERO_ROWS) expect(html).toContain(String(r.order_id));
    expect(html).toContain("(5 rows)");
    for (const s of STORY_STEPS) { expect(html).toContain(s.title); expect(html).toContain(s.cta); }
    for (const c of CONCEPT_GROUPS.flatMap((g) => g.concepts)) { expect(html).toContain(c.detail); expect(html).toContain(`aria-label="${c.action}"`); }
    expect(html).not.toMatch(/style="[^"]*opacity:\s*0/);
    expect(html).not.toContain("visibility:hidden");
  });

  it("the footer is one line with the mark as a link to the top, and no italic-word headline or pill markup is used", () => {
    const html = renderToString(tree);
    expect(html).toContain('aria-label="Back to the top"');
    expect(html).not.toMatch(/<h1[^>]*>.*<(em|i)[ >]/);
    expect(html).not.toContain("rounded-full");
    expect(html).not.toContain("rounded-xl");
  });
});

describe("home experience: hydration and the Lens", () => {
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
  });

  async function mount() {
    const container = document.createElement("div");
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(tree); });
    return container;
  }

  it("every term is described by a lens that is in the DOM before it opens, and the lens holds no interactive content", async () => {
    const c = await mount();
    const buttons = [...c.querySelectorAll<HTMLButtonElement>(".hm-term__word")];
    expect(buttons).toHaveLength(12);
    for (const b of buttons) {
      const lens = c.querySelector(`#${CSS.escape(b.getAttribute("aria-describedby")!)}`)!;
      expect(lens.getAttribute("role")).toBe("tooltip");
      expect(lens.textContent!.length).toBeGreaterThan(10);
      expect(lens.querySelector("a, button, input, [tabindex]")).toBeNull();
      expect(lens.getAttribute("data-open")).toBe("false");
    }
  });

  it("focus opens it, Escape closes it without moving focus, a tap pins it and a press outside closes it", async () => {
    const c = await mount();
    const [first, second] = [...c.querySelectorAll<HTMLButtonElement>(".hm-term__word")];
    const lensOf = (b: HTMLElement) => c.querySelector(`#${CSS.escape(b.getAttribute("aria-describedby")!)}`)!;
    await act(async () => { first.focus(); });
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(lensOf(first).getAttribute("data-open")).toBe("true");
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(lensOf(first).getAttribute("data-open")).toBe("false");
    expect(document.activeElement).toBe(first);
    await act(async () => { second.click(); });
    expect(second.getAttribute("aria-expanded")).toBe("true");
    await act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(second.getAttribute("aria-expanded")).toBe("false");
  });

  it("only one lens is open at a time", async () => {
    const c = await mount();
    const [a, b] = [...c.querySelectorAll<HTMLButtonElement>(".hm-term__word")];
    await act(async () => { a.click(); });
    await act(async () => { b.click(); });
    expect(c.querySelectorAll('.hm-lens[data-open="true"]')).toHaveLength(1);
    expect(a.getAttribute("aria-expanded")).toBe("false");
  });
});
