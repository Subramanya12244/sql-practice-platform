// The Motion Studio page: profiles, speed, eight switches (locked with a stated reason when they cannot act), Custom, reset,
// and a live preview whose cells follow the switches.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../site/lib/anim/gsapLoader", () => ({ loadGsap: () => Promise.resolve(null), peekGsap: () => null }));

import { EFFECT_INFO, PROFILE_INFO, SPEED_INFO, enabledLabels, lockedReason, profileEnables, stateSummary } from "../site/components/motion/motionStudioModel";
import { MotionStudioPage } from "../site/pages/MotionStudioPage";
import { __clearMotionMemory, EFFECT_KEYS, readMotionPrefs, setMotionProfile } from "../site/lib/motion-studio/store";
import { PROFILE_EFFECTS } from "../site/lib/motion-studio/types";

class FakeIO { observe() {} unobserve() {} disconnect() {} }
function media(opts: { os?: boolean; touch?: boolean } = {}) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: /reduced-motion/.test(q) ? !!opts.os : /hover: none/.test(q) ? !!opts.touch : false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
}
const page = () => render(<MemoryRouter><MotionStudioPage /></MemoryRouter>);
const sw = (k: string) => screen.getByTestId(`effect-${k}`);

beforeEach(() => { localStorage.clear(); __clearMotionMemory(); vi.stubGlobal("IntersectionObserver", FakeIO); media(); vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); __clearMotionMemory(); });

describe("model", () => {
  it("every effect has a label and description; four profiles and three speeds are described", () => {
    expect(Object.keys(EFFECT_INFO).sort()).toEqual([...EFFECT_KEYS].sort());
    for (const i of Object.values(EFFECT_INFO)) { expect(i.label.length).toBeGreaterThan(3); expect(i.description.length).toBeGreaterThan(20); }
    expect(PROFILE_INFO.map((p) => p.id)).toEqual(["minimal", "balanced", "expressive", "reduced"]);
    expect(SPEED_INFO.map((s) => s.id)).toEqual(["slow", "normal", "fast"]);
    expect(profileEnables("reduced")).toEqual([]);
    expect(profileEnables("expressive")).toHaveLength(5);
    expect(enabledLabels(PROFILE_EFFECTS.minimal)).toEqual(["Hover movement", "Page transitions"]);
  });
  it("lockedReason: OS first, then profile, low-end, touch-only (pointer effects only); null otherwise", () => {
    const base = { os: false, profile: false, lowEnd: false, touchOnly: false };
    expect(lockedReason("hover", base)).toBeNull();
    expect(lockedReason("hover", { ...base, os: true, profile: true })).toMatch(/system asks for reduced motion/);
    expect(lockedReason("countUp", { ...base, profile: true })).toMatch(/Reduced Motion profile/);
    expect(lockedReason("countUp", { ...base, lowEnd: true })).toMatch(/low-powered/);
    expect(lockedReason("hover", { ...base, touchOnly: true })).toMatch(/mouse or trackpad/);
    expect(lockedReason("scrollReveal", { ...base, touchOnly: true })).toBeNull();
  });
  it("stateSummary names profile, Custom, speed and the active count", () => {
    expect(stateSummary("balanced", "slow", true, 4)).toBe("Balanced (Custom), Slow speed, 4 of 5 effects active");
  });
});

describe("page", () => {
  it("renders the heading, four profile cards with a line each, three speeds, five labelled switches and the preview samples", () => {
    page();
    expect(screen.getByRole("heading", { level: 1, name: "Motion Studio" })).toBeTruthy();
    for (const p of PROFILE_INFO) { const card = screen.getByTestId(`profile-${p.id}`); expect(card.textContent).toContain(p.summary); expect(card.textContent).toContain("Enables:"); }
    expect(screen.getByTestId("profile-balanced").getAttribute("aria-checked")).toBe("true");
    expect(screen.getAllByRole("radio", { name: /Slow|Normal|Fast/ })).toHaveLength(3);
    for (const k of EFFECT_KEYS) expect(within(sw(k).closest("div")!.parentElement!.parentElement!).getByText(EFFECT_INFO[k].label)).toBeTruthy();
    expect(screen.getAllByRole("switch")).toHaveLength(5);
    for (const id of ["scroll", "hover", "count", "transition", "speed"]) expect(screen.getByTestId(`preview-${id}`)).toBeTruthy();
    expect(screen.getByTestId("motion-replay")).toBeTruthy();
  });

  it("choosing a profile switches the toggles to its row; the summary and the preview chips follow", () => {
    page();
    fireEvent.click(screen.getByTestId("profile-expressive"));
    expect(readMotionPrefs().profile).toBe("expressive");
    for (const k of EFFECT_KEYS) expect(sw(k).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("motion-summary").textContent).toBe("Expressive, Normal speed, 5 of 5 effects active");
    expect(screen.getByTestId("preview-count-state").textContent).toBe("Active");
    fireEvent.click(screen.getByTestId("profile-minimal"));
    expect(sw("scrollReveal").getAttribute("aria-checked")).toBe("false");
    expect(sw("hover").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("preview-scroll-state").textContent).toBe("Off");
  });

  it("flipping one switch shows Custom and changes real state; selecting the profile again clears it; Reset restores Balanced and Normal", () => {
    page();
    expect(screen.queryByTestId("motion-custom")).toBeNull();
    fireEvent.click(sw("countUp"));
    expect(screen.getByTestId("motion-custom")).toBeTruthy();
    expect(readMotionPrefs()).toMatchObject({ customised: true, effects: { countUp: false } });
    expect(screen.getByTestId("preview-count-state").textContent).toBe("Off");
    fireEvent.click(screen.getByTestId("profile-balanced"));
    expect(screen.queryByTestId("motion-custom")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Slow/ }));
    expect(readMotionPrefs().speed).toBe("slow");
    expect(screen.getByTestId("motion-speed-scale").textContent).toContain("1.6x");
    fireEvent.click(screen.getByTestId("motion-reset"));
    expect(readMotionPrefs()).toMatchObject({ profile: "balanced", speed: "normal", customised: false });
  });

  it("OS reduced motion: every switch is disabled, off, and says why in words; the banner explains; nothing in the preview is active", () => {
    media({ os: true });
    setMotionProfile("expressive");
    page();
    expect(screen.getByText("Your system asks for reduced motion")).toBeTruthy();
    for (const k of EFFECT_KEYS) {
      const el = sw(k);
      expect(el.hasAttribute("disabled")).toBe(true);
      expect(el.getAttribute("aria-checked")).toBe("false");
      expect(screen.getByTestId(`effect-${k}-reason`).textContent).toMatch(/system asks for reduced motion/);
      expect(el.getAttribute("aria-describedby")).toBeTruthy();
    }
    for (const id of ["scroll", "hover", "count", "transition"]) expect(screen.getByTestId(`preview-${id}-state`).textContent).toBe("Off");
  });

  it("Reduced profile and touch-only each lock the right switches with a reason", () => {
    media({ touch: true });
    setMotionProfile("expressive");
    const { unmount } = page();
    for (const k of ["hover"]) { expect(sw(k).hasAttribute("disabled")).toBe(true); expect(screen.getByTestId(`effect-${k}-reason`).textContent).toMatch(/mouse or trackpad/); }
    for (const k of ["scrollReveal", "countUp", "pageTransitions", "scrollStory"]) expect(sw(k).hasAttribute("disabled")).toBe(false);
    unmount();
    media();
    setMotionProfile("reduced");
    page();
    for (const k of EFFECT_KEYS) { expect(sw(k).hasAttribute("disabled")).toBe(true); expect(screen.getByTestId(`effect-${k}-reason`).textContent).toMatch(/Reduced Motion profile/); }
  });

  it("the profile cards are one radio group with arrow-key selection", () => {
    page();
    const bal = screen.getByTestId("profile-balanced");
    bal.focus();
    fireEvent.keyDown(bal, { key: "ArrowDown" });
    expect(readMotionPrefs().profile).toBe("expressive");
    expect(screen.getByTestId("profile-expressive").getAttribute("tabindex")).toBe("0");
    expect(bal.getAttribute("tabindex")).toBe("-1");
  });

  it("Replay remounts the preview", () => {
    page();
    const before = screen.getByTestId("motion-preview").getAttribute("data-run");
    act(() => { fireEvent.click(screen.getByTestId("motion-replay")); });
    expect(screen.getByTestId("motion-preview").getAttribute("data-run")).not.toBe(before);
  });

  it("the speed ruler reports a measured duration that follows the speed (JS bar via dur)", async () => {
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = vi.fn((_k: unknown, o: { duration: number }) => ({ cancel() {}, finished: Promise.resolve().then(() => { fakeDur = o.duration; }) }));
    let fakeDur = -1;
    page();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(fakeDur).toBe(1000);
    fireEvent.click(screen.getByRole("radio", { name: /Slow/ }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(fakeDur).toBeCloseTo(1600);
    fireEvent.click(screen.getByRole("radio", { name: /Fast/ }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(fakeDur).toBeCloseTo(650);
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  });
});

describe("route", () => {
  it("is registered with a prerender path, outside the entry chunk (lazy wrapper)", () => {
    const routes = readFileSync(join(__dirname, "..", "site", "routes.tsx"), "utf8");
    expect(routes).toMatch(/path: "\/settings\/motion", element: <MotionStudioRoute \/>, load: base, paths: one\("\/settings\/motion"\)/);
    const route = readFileSync(join(__dirname, "..", "site", "pages", "MotionStudioRoute.tsx"), "utf8");
    expect(route).toMatch(/lazy\(\(\) => import\("\.\/MotionStudioPage"\)/);
  });
});
