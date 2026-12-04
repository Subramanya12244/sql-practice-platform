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
import { HeatStrip } from "../site/components/dash/HeatStrip";
import { stripWeeks } from "../site/components/dash/dashModel";
import { RouteMap } from "../site/components/daily-motion/RouteMap";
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
    for (const t of ["Streak", "Apprentice", "Due for review", "SQL solved", "Revision items across SQL, Python and Daily", "Includes solves imported from your repo"]) expect(html).toContain(t);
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
  // Changed on purpose in Phase 4B: the topic bubbles are replaced by the skill ledger and the heat strip.
  it("heat strip: server HTML is the neutral final layout (26 empty columns, seven ruled rows), nothing hidden", () => {
    const html = renderToString(<HeatStrip weeks={null} today={null} />);
    expect((html.match(/class="df-day"/g) ?? []).length).toBe(26 * 7);
    for (const d of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) expect(html).toContain(d);
    expect(html).toContain("Reading your activity");
    expect(html).toContain("(0 active days)");
    noHidden(html);
  });
  it("heat strip: after mount every day is in words in a table, the grid is decorative, the totals and legend are printed", () => {
    const weeks = stripWeeks({ "2026-12-02": 9, "2026-11-30": 2 }, ["2026-11-30", "2026-12-02", "2026-10-14"], "2026-12-02");
    const { container } = render(<HeatStrip weeks={weeks} today="2026-12-02" />);
    expect(container.querySelector(".df-strip")!.getAttribute("aria-hidden")).toBe("true");
    const rows = container.querySelectorAll("table tbody tr");
    expect(rows).toHaveLength(26);
    expect(rows[25].textContent).toContain("2026-11-30");
    expect(rows[25].textContent).toContain("9");
    expect(rows[25].textContent).toContain("-"); // days after today
    expect(container.querySelector("table")!.textContent).toContain("active");
    expect(screen.getByTestId("strip-summary").textContent).toBe("3 active days · 11 actions · busiest 2026-12-02 (9)");
    expect(container.querySelector('.df-day[data-today="true"]')).not.toBeNull();
    expect(container.textContent).toContain("7 or more");
    expect(container.textContent).toContain("(3 active days)");
  });
  it("heat strip: no activity says so and still ends with (0 active days)", () => {
    const { container } = render(<HeatStrip weeks={stripWeeks({}, [], "2026-12-02")} today="2026-12-02" />);
    expect(screen.getByTestId("strip-summary").textContent).toBe("No activity in 26 weeks");
    expect(container.textContent).toContain("(0 active days)");
  });
  it("heat strip: below the fold it arms once and plays once; reduced motion never arms", () => {
    const weeks = stripWeeks({}, [], "2026-12-02");
    const { container, unmount } = render(<HeatStrip weeks={weeks} today="2026-12-02" />);
    const strip = container.querySelector(".df-strip") as HTMLElement;
    expect(strip.dataset.fv).toBe("armed");
    act(() => FakeIO.all[0].fire());
    expect(strip.dataset.fv).toBe("played");
    unmount();
    reduced = true; FakeIO.all = [];
    const r2 = render(<HeatStrip weeks={weeks} today="2026-12-02" />);
    expect((r2.container.querySelector(".df-strip") as HTMLElement).dataset.fv).toBe("static");
    expect(FakeIO.all).toHaveLength(0);
  });
});

const view = (state: DailyState): DailyView => ({ progress: {} as DailyView["progress"], state, path: state.path, seq: sequenceFor(state.path), revisions: {} });

// Changed on purpose in Phase 4B: the /daily learning journey (a card per phase) is now the route map (one track, a station per phase,
// a tick per day), so these tests follow it: same facts (every phase, days, status in words, a link, the current step), new markup.
describe("RouteMap", () => {
  it("server HTML: every phase as a station in an ordered list with its name, days, status in words, a link and a lit rail", () => {
    const html = renderToString(<StaticRouter location="/daily"><RouteMap view={view(EMPTY_DAILY)} /></StaticRouter>);
    expect(html).toContain("<ol");
    expect((html.match(/class="rm-station/g) ?? []).length).toBe(9); // 8 common phases + the "choose your path" fork
    expect(html).toContain("Python fundamentals");
    expect(html).toContain("Statistics foundations");
    expect(html).toContain("In progress: you are here");
    expect(html).toContain("Not started");
    expect(html).toContain("Start Day 1");
    expect(html).toContain('href="/daily/day/1"');
    expect(html).toContain("Choose your path");
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("rm-rail__lit");
    noHidden(html);
  });
  it("the track and the ticks are decorative: ticks are skipped by keyboard and assistive technology, the list carries the meaning", () => {
    const html = renderToString(<StaticRouter location="/daily"><RouteMap view={view(EMPTY_DAILY)} /></StaticRouter>);
    expect(html).toMatch(/<span class="rm-rail" aria-hidden="true"/);
    expect(html).toMatch(/<div class="rm-ticks" aria-hidden="true"/);
    expect(html).toMatch(/<a tabindex="-1" class="rm-tick"/);
    expect(html.replace(/<!-- -->/g, "")).toContain("You are here: Day 1");
  });
  it("a tick per day: the first phase has 15, the current day is marked, height steps with the state", () => {
    const { container } = render(<MemoryRouter><RouteMap view={view({ days: { d001: { completedAt: "2026-01-02T00:00:00.000Z" }, d002: { theory: "2026-01-02T00:00:00.000Z" } } } as unknown as DailyState)} /></MemoryRouter>);
    const first = container.querySelector(".rm-station")!;
    const ticks = [...first.querySelectorAll<HTMLElement>(".rm-tick")];
    expect(ticks).toHaveLength(15);
    expect(ticks[0].dataset.step).toBe("4"); // completed
    expect(ticks[1].dataset.step).toBe("2"); // in progress
    expect(ticks[2].dataset.step).toBe("0");
    expect(first.querySelectorAll('[data-current="true"]')).toHaveLength(1);
  });
  it("armed stations below the fold each draw once; reduced motion leaves them all static", () => {
    const { container, unmount } = render(<MemoryRouter><RouteMap view={view(EMPTY_DAILY)} /></MemoryRouter>);
    const items = [...container.querySelectorAll<HTMLElement>(".rm-station[data-fv]")];
    expect(items.length).toBe(8); // the fork station is plain
    expect(items.every((i) => i.dataset.fv === "armed")).toBe(true);
    act(() => FakeIO.all[0].fire());
    expect(items[0].dataset.fv).toBe("played");
    expect(items[1].dataset.fv).toBe("armed");
    unmount();
    reduced = true; FakeIO.all = [];
    const r2 = render(<MemoryRouter><RouteMap view={view(EMPTY_DAILY)} /></MemoryRouter>);
    expect([...r2.container.querySelectorAll<HTMLElement>(".rm-station[data-fv]")].every((i) => i.dataset.fv === "static")).toBe(true);
    expect(FakeIO.all).toHaveLength(0);
  });
  it("after choosing a path the fork goes and that path's stations appear", () => {
    const { container } = render(<MemoryRouter><RouteMap view={view({ days: {}, path: "analyst" } as DailyState)} /></MemoryRouter>);
    expect(container.textContent).not.toContain("Choose your path");
    expect(container.textContent).toContain("Excel for analysis");
    expect(container.textContent).not.toContain("ETL and incremental loading");
  });
});

describe("stylesheets", () => {
  const read = (p: string) => readFileSync(join(__dirname, "..", "site", "components", p), "utf8");
  for (const f of ["dash/dash.css", "daily-motion/route.css"]) {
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
