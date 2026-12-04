// The shared primitives obey the Motion Studio switches: scroll reveal, page transition, GSAP scenes (effect gating, rebuild on
// speed, global time scale), hover CSS, and the MotionToggle shortcut.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GsapKit } from "../site/lib/anim/gsapLoader";

const mocks = vi.hoisted(() => ({ loadGsap: vi.fn() }));
vi.mock("../site/lib/anim/gsapLoader", () => ({ loadGsap: mocks.loadGsap, peekGsap: () => null }));

import { CountUp, Reveal } from "../site/components/Motion";
import { MotionToggle } from "../site/components/visual/MotionToggle";
import { usePageTransition } from "../site/components/nav/usePageTransition";
import { useGsapContext } from "../site/lib/anim/useGsapContext";
import { __clearMotionMemory, setMotionEffect, setMotionProfile, setMotionSpeed } from "../site/lib/motion-studio/store";
import { MOTION } from "../site/lib/motion";
import { NAV_MOTION } from "../site/lib/navMotion";

/* ── fakes ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
class FakeIO {
  static all: FakeIO[] = [];
  static live = () => FakeIO.all.filter((i) => !i.disconnected);
  targets = new Set<Element>(); disconnected = false;
  constructor(public cb: (e: Partial<IntersectionObserverEntry>[]) => void) { FakeIO.all.push(this); }
  observe(el: Element) { this.targets.add(el); }
  unobserve(el: Element) { this.targets.delete(el); }
  disconnect() { this.disconnected = true; this.targets.clear(); }
  fire(el: Element, isIntersecting: boolean) { this.cb([{ target: el, isIntersecting }]); }
}
class TestPointerEvent extends MouseEvent { pointerType: string; constructor(t: string, i: MouseEventInit & { pointerType?: string } = {}) { super(t, i); this.pointerType = i.pointerType ?? "mouse"; } }

beforeEach(() => {
  localStorage.clear(); __clearMotionMemory(); FakeIO.all = [];
  vi.stubGlobal("IntersectionObserver", FakeIO);
  (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent;
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
  mocks.loadGsap.mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); __clearMotionMemory(); });

/* ── scroll reveal ─────────────────────────────────────────────────────────────────────────────────────────────────── */
describe("Reveal", () => {
  const belowFold = () => vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000, height: 100, left: 0, width: 100, right: 100, bottom: 5100, x: 0, y: 5000, toJSON: () => ({}) });
  const three = () => render(<div>{[1, 2, 3].map((i) => <Reveal key={i}><p>card {i}</p></Reveal>)}</div>);
  it("Balanced: a block below the fold waits (reveal-pending) and arriving adds reveal-in; the observer is released after it fires", () => {
    belowFold();
    const { container } = three();
    expect(container.querySelectorAll(".reveal-pending")).toHaveLength(3);
    expect(FakeIO.live()).toHaveLength(3);
    const first = container.querySelector(".reveal-pending")!;
    const io = FakeIO.live().find((i) => i.targets.has(first))!;
    act(() => io.fire(first, true));
    expect(first.classList.contains("reveal-in")).toBe(true);
    expect(io.disconnected).toBe(true);
  });
  it("a block already on screen is never hidden", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 10, height: 100, left: 0, width: 100, right: 100, bottom: 110, x: 0, y: 10, toJSON: () => ({}) });
    const { container } = three();
    expect(container.querySelectorAll(".reveal-pending, .reveal-in")).toHaveLength(0);
  });
  it("Minimal (scroll reveal off): content is simply there, no classes, no observer", () => {
    belowFold();
    setMotionProfile("minimal");
    const { container } = three();
    expect(container.querySelectorAll(".reveal-pending, .reveal-in")).toHaveLength(0);
    expect(FakeIO.all).toHaveLength(0);
  });
  it("OS reduced motion: nothing is hidden", () => {
    belowFold();
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: /reduced-motion/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    const { container } = three();
    expect(container.querySelectorAll(".reveal-pending")).toHaveLength(0);
  });
  it("server render is visible (no hidden class)", async () => {
    const { renderToString } = await import("react-dom/server");
    expect(renderToString(<Reveal><p>x</p></Reveal>)).not.toMatch(/reveal-pending/);
  });
});

/* ── page transition ───────────────────────────────────────────────────────────────────────────────────────────────── */
describe("usePageTransition", () => {
  function Page({ k }: { k: string }) { const r = useRef<HTMLDivElement>(null); usePageTransition(r, k); return <div ref={r} data-testid="main">{k}</div>; }
  const spyAnimate = () => { const animate = vi.fn(() => ({ cancel: vi.fn() })); (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate; return animate; };
  afterEach(() => { delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate; });
  it("plays on a route change at the Normal duration, never on first load", () => {
    const animate = spyAnimate();
    const { rerender } = render(<Page k="a" />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Page k="b" />);
    expect(animate).toHaveBeenCalledTimes(1);
    expect((animate.mock.calls[0] as unknown[])[1]).toMatchObject({ duration: NAV_MOTION.page });
  });
  it("Slow stretches and Fast shortens the duration", () => {
    const animate = spyAnimate();
    const { rerender } = render(<Page k="a" />);
    setMotionSpeed("slow"); rerender(<Page k="b" />);
    expect((animate.mock.calls[0] as unknown[])[1]).toMatchObject({ duration: expect.closeTo(MOTION.enter * 1.6, 5) });
    setMotionSpeed("fast"); rerender(<Page k="c" />);
    expect((animate.mock.calls[1] as unknown[])[1]).toMatchObject({ duration: expect.closeTo(MOTION.enter * 0.65, 5) });
  });
  it("page transitions switch off: no animation; Reduced profile: none either", () => {
    const animate = spyAnimate();
    setMotionEffect("pageTransitions", false);
    const { rerender } = render(<Page k="a" />);
    rerender(<Page k="b" />);
    expect(animate).not.toHaveBeenCalled();
    setMotionProfile("reduced");
    rerender(<Page k="c" />);
    expect(animate).not.toHaveBeenCalled();
  });
});

/* ── GSAP scenes ───────────────────────────────────────────────────────────────────────────────────────────────────── */
describe("useGsapContext effect gating", () => {
  const kit = () => ({ gsap: { context: vi.fn((fn: (s: unknown) => void) => { const c = { data: [], revert: vi.fn() }; fn(c); return c; }) }, ScrollTrigger: { getAll: () => [] } } as unknown as GsapKit);
  function Scene({ effect, setup }: { effect?: "scrollReveal" | "scrollStory" | false; setup: () => void }) {
    const r = useRef<HTMLDivElement>(null);
    useGsapContext(r, () => setup(), [], effect === undefined ? {} : { effect });
    return <div ref={r} />;
  }
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
  it("default effect is scrollStory: runs in Balanced, not in Minimal, and GSAP is never requested when its switch is off", async () => {
    mocks.loadGsap.mockResolvedValue(kit());
    const setup = vi.fn();
    const { unmount } = render(<Scene setup={setup} />);
    await flush();
    expect(setup).toHaveBeenCalledTimes(1);
    unmount();
    mocks.loadGsap.mockClear(); setup.mockClear();
    setMotionProfile("minimal");
    render(<Scene setup={setup} />);
    await flush();
    expect(mocks.loadGsap).not.toHaveBeenCalled(); expect(setup).not.toHaveBeenCalled();
  });
  it("effect scrollReveal follows that switch, and the scene rebuilds when the speed changes", async () => {
    mocks.loadGsap.mockResolvedValue(kit());
    const setup = vi.fn();
    render(<Scene effect="scrollReveal" setup={setup} />);
    await flush();
    expect(setup).toHaveBeenCalledTimes(1);
    act(() => { setMotionSpeed("slow"); });
    await flush();
    expect(setup).toHaveBeenCalledTimes(2);
    act(() => { setMotionEffect("scrollReveal", false); });
    await flush();
    expect(setup).toHaveBeenCalledTimes(2);
  });
  it("speed reaches GSAP as one global time scale: Slow 1/1.6, Normal 1, Fast 1/0.65", async () => {
    const timeScale = vi.fn();
    const k = { gsap: { globalTimeline: { timeScale }, context: vi.fn((fn: (s: unknown) => void) => { const c = { data: [], revert: vi.fn() }; fn(c); return c; }) }, ScrollTrigger: { getAll: () => [] } } as unknown as GsapKit;
    mocks.loadGsap.mockResolvedValue(k);
    setMotionSpeed("slow");
    const { unmount } = render(<Scene setup={() => {}} />);
    await flush();
    expect(timeScale).toHaveBeenLastCalledWith(expect.closeTo(1 / 1.6, 5));
    unmount();
    setMotionSpeed("fast");
    render(<Scene setup={() => {}} />);
    await flush();
    expect(timeScale).toHaveBeenLastCalledWith(expect.closeTo(1 / 0.65, 5));
  });
  it("effect: false runs whenever motion is allowed, but never under the Reduced profile", async () => {
    mocks.loadGsap.mockResolvedValue(kit());
    const setup = vi.fn();
    setMotionProfile("minimal");
    const { unmount } = render(<Scene effect={false} setup={setup} />);
    await flush();
    expect(setup).toHaveBeenCalledTimes(1);
    unmount(); setup.mockClear();
    setMotionProfile("reduced");
    render(<Scene effect={false} setup={setup} />);
    await flush();
    expect(setup).not.toHaveBeenCalled();
  });
});

/* ── count-up ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
describe("CountUp", () => {
  it("shows the real value when the switch turns off after it has animated (it must not snap back to a stale number)", () => {
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const { container, rerender } = render(<CountUp value={10} />);
    rerender(<CountUp value={20} />); // animating: the frames have not run yet
    expect(container.textContent).toBe("20");
    act(() => { setMotionEffect("countUp", false); });
    rerender(<CountUp value={30} />);
    expect(container.textContent).toBe("30");
    rerender(<CountUp value={45} />);
    expect(container.textContent).toBe("45");
  });
});

/* ── hover ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
describe("hover", () => {
  it("anim.css switches decorative hover off under html[data-df-fx-hover=off], including utility-class lifts, and keeps colour changes", () => {
    const css = readFileSync(join(__dirname, "..", "site", "styles", "anim.css"), "utf8");
    expect(css).toContain('[class*="hover:-translate-"]');
    expect(css).toContain('[class*="hover:scale-"]');
    expect(css).not.toMatch(/data-df-fx-hover="off"\][^{]*\{[^}]*(background|color|border)/);
  });
});

/* ── MotionToggle shortcut ─────────────────────────────────────────────────────────────────────────────────────────── */
describe("MotionToggle", () => {
  it("is a shortcut to the profile: Reduce motion selects Reduced; the other option restores the previous profile", () => {
    setMotionProfile("expressive");
    render(<MotionToggle />);
    const sel = screen.getByLabelText("Animations") as HTMLSelectElement;
    expect(sel.value).toBe("profile");
    expect(sel.options[0].textContent).toBe("Profile: Expressive");
    fireEvent.change(sel, { target: { value: "reduce" } });
    expect(sel.value).toBe("reduce");
    expect(document.documentElement.getAttribute("data-df-motion") ?? "reduce").toBe("reduce");
    expect(JSON.parse(localStorage.getItem("sqlp.motionStudio.v1")!).profile).toBe("reduced");
    fireEvent.change(sel, { target: { value: "profile" } });
    expect(JSON.parse(localStorage.getItem("sqlp.motionStudio.v1")!).profile).toBe("expressive");
  });
  it("OS reduced motion is named in the first option", () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: /reduced-motion/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    render(<MotionToggle />);
    expect((screen.getByLabelText("Animations") as HTMLSelectElement).options[0].textContent).toBe("Follow system (reduced)");
  });
  it("shows a Studio link only when asked", () => {
    const { rerender } = render(<MotionToggle />);
    expect(screen.queryByText("Motion Studio")).toBeNull();
    rerender(<MotionToggle showStudioLink />);
    expect(screen.getByText("Motion Studio").getAttribute("href")).toBe("/settings/motion");
  });
});
