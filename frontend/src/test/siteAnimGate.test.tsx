// The reduced-motion gate: system setting, the Motion Studio Reduced profile (the old in-app switch), low-end hints, first render static,
// and later changes followed. Phase 4D change (intentional): the OS setting can no longer be overridden by the old in-app "full" value.
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOTION_ATTR, canAnimateNow, isLowEndHints, isMotionReduced, useReducedMotionGate } from "../site/lib/anim/motionGate";
import { readMotionPref, shouldReduce, writeMotionPref } from "../site/lib/visual/motion";

type Listener = () => void;
function mockMatchMedia(initial: boolean) {
  const state = { reduce: initial, listeners: new Set<Listener>() };
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    get matches() { return /prefers-reduced-motion/.test(q) ? state.reduce : false; },
    media: q,
    addEventListener: (_: string, l: Listener) => state.listeners.add(l),
    removeEventListener: (_: string, l: Listener) => state.listeners.delete(l),
  })) as unknown as typeof window.matchMedia;
  return { set(v: boolean) { state.reduce = v; state.listeners.forEach((l) => l()); } };
}

function Probe() {
  const g = useReducedMotionGate();
  return <output data-testid="gate">{JSON.stringify(g)}</output>;
}
const gateNow = () => JSON.parse(screen.getByTestId("gate").textContent ?? "{}") as { ready: boolean; reduced: boolean; lowEnd: boolean; canAnimate: boolean };

beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute(MOTION_ATTR); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe("isLowEndHints", () => {
  it("flags data saver, 2 GB or less, 2 cores or fewer; unknown values never count", () => {
    expect(isLowEndHints({ connection: { saveData: true } })).toBe(true);
    expect(isLowEndHints({ deviceMemory: 2 })).toBe(true);
    expect(isLowEndHints({ hardwareConcurrency: 2 })).toBe(true);
    expect(isLowEndHints({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe(false);
    expect(isLowEndHints({})).toBe(false);
    expect(isLowEndHints(undefined)).toBe(false);
  });
});

describe("motion gate", () => {
  it("server render and first client render are static: not ready, reduced, cannot animate", () => {
    const html = renderToString(<Probe />);
    expect(html).toContain("&quot;ready&quot;:false");
    expect(html).toContain("&quot;canAnimate&quot;:false");
    expect(html).toContain("&quot;reduced&quot;:true");
  });

  it("allows animation after mount when nothing asks for less", () => {
    mockMatchMedia(false);
    vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
    render(<Probe />);
    expect(gateNow()).toMatchObject({ ready: true, reduced: false, canAnimate: true });
    expect(document.documentElement.getAttribute(MOTION_ATTR)).toBe("full");
  });

  it("system prefers-reduced-motion turns it off and marks <html>", () => {
    mockMatchMedia(true);
    render(<Probe />);
    expect(gateNow()).toMatchObject({ ready: true, reduced: true, canAnimate: false });
    expect(isMotionReduced()).toBe(true);
    expect(canAnimateNow()).toBe(false);
    expect(document.documentElement.getAttribute(MOTION_ATTR)).toBe("reduce");
  });

  it("the in-app Reduce motion switch (now the Reduced profile) turns it off and follows changes live; 'full' no longer overrides the system", () => {
    const mm = mockMatchMedia(false);
    vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
    render(<Probe />);
    expect(gateNow().canAnimate).toBe(true);
    act(() => writeMotionPref("reduce"));
    expect(gateNow()).toMatchObject({ reduced: true, canAnimate: false });
    expect(document.documentElement.getAttribute(MOTION_ATTR)).toBe("reduce");
    act(() => writeMotionPref("system"));
    expect(gateNow().canAnimate).toBe(true);
    act(() => mm.set(true));
    expect(gateNow().canAnimate).toBe(false);
    // Changed on purpose: "full" used to switch motion back on against the OS setting. The OS setting always wins now.
    act(() => writeMotionPref("full"));
    expect(gateNow().canAnimate).toBe(false);
    expect(shouldReduce("full", true)).toBe(true);
    expect(shouldReduce("system", false)).toBe(false);
    expect(shouldReduce("reduce", false)).toBe(true);
  });

  it("the choice is stored additively in its own localStorage keys (Motion Studio JSON plus the legacy key), not in the synced Progress object", () => {
    writeMotionPref("reduce");
    expect(readMotionPref()).toBe("reduce");
    expect(Object.keys(localStorage).sort()).toEqual(["sqlp.motionStudio.prev", "sqlp.motionStudio.v1", "sqlp.visual.reduceMotion"]);
    expect(localStorage.getItem("sqlp.visual.reduceMotion")).toBe("reduce");
    expect(JSON.parse(localStorage.getItem("sqlp.motionStudio.v1")!).profile).toBe("reduced");
    writeMotionPref("system");
    expect(localStorage.getItem("sqlp.visual.reduceMotion")).toBeNull();
    expect(readMotionPref()).toBe("system");
  });

  it("a low-end device gets the static experience", () => {
    mockMatchMedia(false);
    vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(2);
    render(<Probe />);
    expect(gateNow()).toMatchObject({ ready: true, lowEnd: true, canAnimate: false });
  });

  it("stops listening on unmount", () => {
    const mm = mockMatchMedia(false);
    const { unmount } = render(<Probe />);
    unmount();
    expect(() => act(() => mm.set(true))).not.toThrow();
  });
});
