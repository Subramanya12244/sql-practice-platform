// /dashboard and /daily motion components: the server HTML is the final, readable page; entrance effects arm only after
// hydration, only below the fold, only when motion is allowed; and they play once.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashCount, DashFill } from "../site/components/dash/DashMotion";
import { DashStatDeck } from "../site/components/dash/DashStatDeck";
import { TopicBubbles } from "../site/components/dash/TopicBubbles";
import { LearningJourney } from "../site/components/daily-motion/LearningJourney";
import { skillRows } from "../site/lib/skills";
import { conceptRows } from "../site/components/dash/dashModel";
import { EMPTY_DAILY, type DailyState } from "../site/lib/dailyProgress";
import { sequenceFor } from "../site/lib/daily";
import type { DailyView } from "../site/lib/useDaily";

class FakeIO {
  static all: FakeIO[] = [];
  disconnected = false;
  constructor(public cb: (e: { isIntersecting: boolean }[]) => void) { FakeIO.all.push(this); }
  observe() {}
  unobserve() {}
  disconnect() { this.disconnected = true; }
  fire() { this.cb([{ isIntersecting: true }]); }
}

let reduced = false;
let rafQueue: ((t: number) => void)[] = [];
let nowMs = 0;
const flushFrames = (toMs: number) => {
  while (nowMs < toMs) { nowMs += 50; const q = rafQueue; rafQueue = []; act(() => q.forEach((f) => f(nowMs))); }
};

beforeEach(() => {
  FakeIO.all = []; reduced = false; rafQueue = []; nowMs = 0;
  localStorage.clear();
  vi.stubGlobal("IntersectionObserver", FakeIO);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduced && q.includes("prefers-reduced-motion"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => { rafQueue.push(f); return rafQueue.length; });
  vi.stubGlobal("cancelAnimationFrame", () => { rafQueue = []; });
  vi.spyOn(performance, "now").mockImplementation(() => nowMs);
  Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: 2000, bottom: 2100, left: 0, right: 100, width: 100, height: 100, x: 0, y: 2000, toJSON() {} }) as DOMRect);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.documentElement.removeAttribute("data-df-motion"); });

const noHidden = (html: string) => {
  expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
  expect(html).not.toMatch(/visibility:\s*hidden/);
  expect(html).not.toMatch(/data-fv="armed"/);
};

describe("DashCount", () => {
  it("server HTML holds the real number", () => {
    const html = renderToString(<DashCount value={42} />);
    expect(html).toContain(">42<");
    expect(html).toContain('data-fv="static"');
  });

  it("below the fold: shows 0 after hydration, counts up once when it first enters view, ends on the exact value", () => {
    const { container } = render(<DashCount value={42} />);
    const span = container.querySelector("[data-fv]") as HTMLElement;
    expect(span.dataset.fv).toBe("armed");
    expect(span.textContent).toBe("0");
    expect(FakeIO.all).toHaveLength(1);
    act(() => FakeIO.all[0].fire());
    expect(span.dataset.fv).toBe("played");
    flushFrames(400);
    const mid = Number(span.textContent);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(42);
    flushFrames(1500);
    expect(span.textContent).toBe("42");
    expect(FakeIO.all[0].disconnected).toBe(true); // one observer, released after it fired
  });

  it("already on screen when it mounts: the stored value just snaps, no count and no observer", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: 200, bottom: 300, left: 0, right: 100, width: 100, height: 100, x: 0, y: 200, toJSON() {} }) as DOMRect);
    const { container } = render(<DashCount value={42} />);
    expect((container.querySelector("[data-fv]") as HTMLElement).textContent).toBe("42");
    expect((container.querySelector("[data-fv]") as HTMLElement).dataset.fv).toBe("static");
    expect(FakeIO.all).toHaveLength(0);
  });

  it("reduced motion (system): the value, no observer, no frames requested", () => {
    reduced = true;
    const { container } = render(<DashCount value={42} />);
    expect((container.querySelector("[data-fv]") as HTMLElement).textContent).toBe("42");
    expect((container.querySelector("[data-fv]") as HTMLElement).dataset.fv).toBe("static");
    expect(FakeIO.all).toHaveLength(0);
    expect(rafQueue).toHaveLength(0);
  });

  it("reduced motion (the in-app switch): the value, no observer", () => {
    localStorage.setItem("sqlp.visual.reduceMotion", "reduce");
    const { container } = render(<DashCount value={42} />);
    expect((container.querySelector("[data-fv]") as HTMLElement).textContent).toBe("42");
    expect(FakeIO.all).toHaveLength(0);
  });

  it("assistive technology gets the real value from a visually hidden twin; the moving digits are aria-hidden", () => {
    const { container } = render(<DashCount value={42} />);
    expect(container.querySelector(".sr-only")!.textContent).toBe("42");
    const moving = container.querySelector("[data-fv]") as HTMLElement;
    expect(moving.getAttribute("aria-hidden")).toBe("true");
    expect(moving.textContent).toBe("0"); // armed pose, below the fold
    expect(container.querySelector(".sr-only")!.textContent).toBe("42"); // never the pose
  });

  it("unmounting while armed releases the observer", () => {
    const { unmount } = render(<DashCount value={42} />);
    expect(FakeIO.all[0].disconnected).toBe(false);
    unmount();
    expect(FakeIO.all[0].disconnected).toBe(true);
  });

  it("formats with the given formatter, also while counting", () => {
    const { container } = render(<DashCount value={80} format={(n) => `${n}%`} />);
    const span = container.querySelector("[data-fv]") as HTMLElement;
    expect(span.textContent).toBe("0%");
    act(() => FakeIO.all[0].fire());
    flushFrames(2000);
    expect(span.textContent).toBe("80%");
  });
});

describe("DashFill", () => {
  it("keeps the progressbar contract and the real value in the server HTML", () => {
    const html = renderToString(<DashFill value={3} max={12} label="SQL lessons" />);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="3"');
    expect(html).toContain('aria-valuemax="12"');
    expect(html).toContain('aria-label="SQL lessons"');
    expect(html).toContain("--df-fill:0.25");
    noHidden(html);
  });
  it("arms below the fold and plays once; reduced motion never arms", () => {
    const { container, unmount } = render(<DashFill value={3} max={12} label="x" />);
    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar.dataset.fv).toBe("armed");
    act(() => FakeIO.all[0].fire());
    expect(bar.dataset.fv).toBe("played");
    unmount();
    reduced = true;
    FakeIO.all = [];
    const r2 = render(<DashFill value={3} max={12} label="x" />);
    expect((r2.container.querySelector('[role="progressbar"]') as HTMLElement).dataset.fv).toBe("static");
    expect(FakeIO.all).toHaveLength(0);
  });
});

describe("dashboard components: server HTML", () => {
  const level = { name: "Apprentice", share: 0.4, toNext: 60, next: { name: "Analyst" } };
  it("the stat deck has all four facts, the Guide hook and the achievements link, nothing hidden", () => {
    const html = renderToString(<StaticRouter location="/dashboard"><DashStatDeck mounted={false} streakDays={0} longest={0} xp={0} level={level} due={{ value: 0, hint: "Nothing due" }} sqlSolved={0} sqlTotal={191} /></StaticRouter>);
    for (const t of ["Streak", "Apprentice", "Due for review", "SQL solved", "Questions, flashcards and lessons", "Includes solves imported from your repo"]) expect(html).toContain(t);
    expect(html).toContain('data-help="learn-stats"');
    expect(html).toContain('href="/achievements"');
    noHidden(html);
  });
  it("after mount the deck shows the real numbers and words", () => {
    render(<MemoryRouter><DashStatDeck mounted streakDays={1} longest={4} xp={120} level={level} due={{ value: 3, hint: "3 questions" }} sqlSolved={7} sqlTotal={191} /></MemoryRouter>);
    expect(screen.getByText("Longest 4 · one missed day is forgiven")).toBeInTheDocument();
    expect(screen.getByText("3 questions")).toBeInTheDocument();
    expect(screen.getByText("60 XP to Analyst")).toBeInTheDocument();
    expect(screen.getByText("1", { selector: ".sr-only" })).toBeInTheDocument();
    expect(document.body.textContent).toContain(" day");
  });
  it("topic bubbles: every skill and concept pill and its detail text are in the server HTML", () => {
    const skills = skillRows(EMPTY_DAILY, new Set());
    const concepts = conceptRows([], { questions: {} });
    const html = renderToString(<StaticRouter location="/dashboard"><TopicBubbles skills={skills} concepts={concepts} /></StaticRouter>).replace(/<!-- -->/g, "");
    for (const s of skills) { expect(html).toContain(s.label); expect(html).toContain(`Open ${s.label}`); }
    for (const c of concepts) expect(html).toContain(c.label);
    expect(html).toContain('aria-expanded="false"');
    noHidden(html);
  });
});

const view = (state: DailyState): DailyView => ({ progress: {} as DailyView["progress"], state, path: state.path, seq: sequenceFor(state.path), revisions: {} });

describe("LearningJourney", () => {
  it("server HTML: every milestone as an ordered list item with title, days, status in words, a link, and drawn segments", () => {
    const html = renderToString(<StaticRouter location="/daily"><LearningJourney view={view(EMPTY_DAILY)} /></StaticRouter>);
    expect(html).toContain("<ol");
    expect((html.match(/class="dj-item/g) ?? []).length).toBe(9); // 8 common phases + the "choose your path" step
    expect(html).toContain("Python fundamentals");
    expect(html).toContain("Statistics foundations");
    expect(html).toContain("In progress: you are here");
    expect(html).toContain("Not started");
    expect(html).toContain("Start Day 1");
    expect(html).toContain('href="/daily/day/1"');
    expect(html).toContain("Choose your path");
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("dj-seg__base");
    noHidden(html);
  });
  it("the decorative path is hidden from assistive tech; the list carries the meaning", () => {
    const html = renderToString(<StaticRouter location="/daily"><LearningJourney view={view(EMPTY_DAILY)} /></StaticRouter>);
    expect(html).toMatch(/<svg class="dj-seg"[^>]*aria-hidden="true"/);
    expect(html).toMatch(/<span class="dj-node" aria-hidden="true"/);
  });
  it("armed items below the fold each reveal once; reduced motion leaves them all static", () => {
    const { container, unmount } = render(<MemoryRouter><LearningJourney view={view(EMPTY_DAILY)} /></MemoryRouter>);
    const items = [...container.querySelectorAll<HTMLElement>(".dj-item[data-fv]")];
    expect(items.length).toBe(8); // the fork item is plain
    expect(items.every((i) => i.dataset.fv === "armed")).toBe(true);
    act(() => FakeIO.all[0].fire());
    expect(items[0].dataset.fv).toBe("played");
    expect(items[1].dataset.fv).toBe("armed");
    unmount();
    reduced = true; FakeIO.all = [];
    const r2 = render(<MemoryRouter><LearningJourney view={view(EMPTY_DAILY)} /></MemoryRouter>);
    expect([...r2.container.querySelectorAll<HTMLElement>(".dj-item[data-fv]")].every((i) => i.dataset.fv === "static")).toBe(true);
    expect(FakeIO.all).toHaveLength(0);
  });
  it("after choosing a path the fork step goes and that path's milestones appear", () => {
    const { container } = render(<MemoryRouter><LearningJourney view={view({ days: {}, path: "analyst" } as DailyState)} /></MemoryRouter>);
    expect(container.textContent).not.toContain("Choose your path");
    expect(container.textContent).toContain("Excel for analysis");
    expect(container.textContent).not.toContain("ETL and incremental loading");
  });
});

describe("stylesheets", () => {
  const read = (p: string) => readFileSync(join(__dirname, "..", "site", "components", p), "utf8");
  for (const f of ["dash/dash.css", "daily-motion/journey.css"]) {
    it(`${f}: the starting pose exists only under data-fv="armed", animates transform/opacity/clip-path only, honours reduced motion and print`, () => {
      const css = read(f);
      for (const m of css.matchAll(/(opacity:\s*0[;\s}])/g)) {
        const before = css.slice(Math.max(0, css.lastIndexOf("{", m.index!) - 120), m.index!);
        expect(before).toContain('data-fv="armed"');
      }
      expect(css).not.toMatch(/transition[^;{]*\b(width|height|top|left|margin|padding|box-shadow|background-color)\b/);
      expect(css).toContain("prefers-reduced-motion");
      expect(css).toContain('data-df-motion="reduce"');
      expect(css).toContain("@media print");
      expect(css).not.toMatch(/animation:\s*[^;]*infinite/);
    });
  }
  it("the roadmap hover tint is an opacity overlay, not a colour transition", () => {
    const css = read("daily-motion/hover.css");
    expect(css).toMatch(/transition: opacity/);
    expect(css).not.toMatch(/transition:[^;]*background/);
    const tsx = read("daily/DailyDashboard.tsx");
    expect(tsx).not.toMatch(/transition-colors[^"]*hover:bg-hover\/5/);
    expect(tsx).not.toMatch(/hover:bg-hover\/5 hover:translate-x/);
  });
});
