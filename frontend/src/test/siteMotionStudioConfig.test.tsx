// Motion Studio configuration: OS reduced wins, effect flags, fine-pointer rule, dur(), subscriptions, root attributes, the
// pre-paint snippet (must agree with the TypeScript), speed scaling of GSAP seconds, and the hook.
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sec } from "../site/lib/anim/tokens";
import { computeMotionConfig, getMotionConfig, STATIC_MOTION_CONFIG, subscribeMotionConfig, useMotionConfig } from "../site/lib/motion-studio/config";
import { MOTION_PREPAINT_SNIPPET } from "../site/lib/motion-studio/prepaint";
import { applyMotionToRoot, fxAttr, kebab, motionRootAttributes } from "../site/lib/motion-studio/rootSync";
import { __clearMotionMemory, MOTION_STORAGE_KEY, prefsForProfile, setMotionEffect, setMotionProfile, setMotionSpeed } from "../site/lib/motion-studio/store";
import { PROFILE_EFFECTS, SPEED_SCALE, type MotionEffectKey, type MotionPrefs } from "../site/lib/motion-studio/types";

type L = () => void;
function mockMedia(opts: { os?: boolean; touch?: boolean } = {}) {
  const st = { os: !!opts.os, touch: !!opts.touch, ls: new Set<L>() };
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    get matches() { return /prefers-reduced-motion/.test(q) ? st.os : /hover: none/.test(q) ? st.touch : false; },
    media: q, addEventListener: (_: string, l: L) => st.ls.add(l), removeEventListener: (_: string, l: L) => st.ls.delete(l),
  })) as unknown as typeof window.matchMedia;
  return { set(v: { os?: boolean; touch?: boolean }) { if (v.os !== undefined) st.os = v.os; if (v.touch !== undefined) st.touch = v.touch; st.ls.forEach((l) => l()); }, listeners: st.ls };
}
const KEYS = Object.keys(PROFILE_EFFECTS.balanced) as MotionEffectKey[];
const env = (o: Partial<{ os: boolean; lowEnd: boolean; finePointer: boolean }> = {}) => ({ os: false, lowEnd: false, finePointer: true, ...o });

beforeEach(() => { localStorage.clear(); __clearMotionMemory(); document.documentElement.removeAttribute("style"); for (const a of Array.from(document.documentElement.attributes)) if (a.name.startsWith("data-df-")) document.documentElement.removeAttribute(a.name); vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); __clearMotionMemory(); });

describe("computeMotionConfig", () => {
  it("OS prefers-reduced-motion wins over every profile, including Expressive: reduced, all effects false, dur 0", () => {
    const c = computeMotionConfig(prefsForProfile("expressive"), env({ os: true }));
    expect(c.reduced).toBe(true);
    expect(Object.values(c.fx).some(Boolean)).toBe(false);
    expect(c.dur(500)).toBe(0);
    expect(c.reasons).toMatchObject({ os: true, profile: false });
  });
  it("the Reduced profile and a low-end device each force reduced", () => {
    expect(computeMotionConfig(prefsForProfile("reduced"), env()).reasons.profile).toBe(true);
    const low = computeMotionConfig(prefsForProfile("expressive"), env({ lowEnd: true }));
    expect(low.reduced).toBe(true); expect(low.reasons.lowEnd).toBe(true);
  });
  it.each(["minimal", "balanced", "expressive"] as const)("%s: fx equals the profile row on a desktop", (p) => {
    expect(computeMotionConfig(prefsForProfile(p), env()).fx).toEqual(PROFILE_EFFECTS[p]);
  });
  it("hover needs a fine pointer; the others do not", () => {
    const c = computeMotionConfig(prefsForProfile("expressive"), env({ finePointer: false }));
    expect(c.fx).toMatchObject({ hover: false, scrollReveal: true, pageTransitions: true, scrollStory: true, countUp: true });
    expect(c.reasons.touchOnly).toBe(true); expect(c.reduced).toBe(false);
  });
  it("an individual toggle is honoured", () => {
    const p: MotionPrefs = { ...prefsForProfile("balanced"), effects: { ...PROFILE_EFFECTS.balanced, countUp: false, scrollReveal: false } };
    expect(computeMotionConfig(p, env()).fx).toMatchObject({ countUp: false, scrollReveal: false });
  });
  it("dur scales by speed: slow 1.6x, normal 1x, fast 0.65x", () => {
    for (const s of ["slow", "normal", "fast"] as const) {
      const c = computeMotionConfig(prefsForProfile("balanced", s), env());
      expect(c.speedScale).toBe(SPEED_SCALE[s]);
      expect(c.dur(1000)).toBeCloseTo(1000 * SPEED_SCALE[s]);
    }
  });
  it("the server/hydration config is static: reduced, nothing on, frozen", () => {
    expect(STATIC_MOTION_CONFIG.reduced).toBe(true);
    expect(Object.values(STATIC_MOTION_CONFIG.fx).some(Boolean)).toBe(false);
    expect(Object.isFrozen(STATIC_MOTION_CONFIG)).toBe(true);
  });
});

describe("getMotionConfig and subscriptions", () => {
  it("reads storage and matchMedia, and returns the same object until something changes", () => {
    mockMedia();
    const a = getMotionConfig();
    expect(a.prefs.profile).toBe("balanced");
    expect(getMotionConfig()).toBe(a);
    setMotionProfile("minimal");
    const b = getMotionConfig();
    expect(b).not.toBe(a); expect(b.fx.scrollReveal).toBe(false);
  });
  it("the OS setting changes the answer live and notifies subscribers; unsubscribing detaches the media listeners", () => {
    const mm = mockMedia();
    setMotionProfile("expressive");
    const cb = vi.fn();
    const off = subscribeMotionConfig(cb);
    expect(getMotionConfig().reduced).toBe(false);
    act(() => mm.set({ os: true }));
    expect(cb).toHaveBeenCalled();
    expect(getMotionConfig()).toMatchObject({ reduced: true });
    off();
    expect(mm.listeners.size).toBe(0);
    cb.mockClear(); setMotionSpeed("fast");
    expect(cb).not.toHaveBeenCalled();
  });
  it("a store write notifies subscribers; an invalid stored value is ignored", () => {
    mockMedia();
    const cb = vi.fn(); const off = subscribeMotionConfig(cb);
    setMotionEffect("countUp", false);
    expect(cb).toHaveBeenCalled();
    localStorage.setItem(MOTION_STORAGE_KEY, "nonsense");
    expect(getMotionConfig().prefs.profile).toBe("balanced");
    off();
  });
  it("touch-only device: pointer effects off even in Expressive", () => {
    mockMedia({ touch: true });
    setMotionProfile("expressive");
    expect(getMotionConfig().fx).toMatchObject({ hover: false, scrollReveal: true });
  });
  it("useMotionConfig: first (server) render is static, then follows a profile change", () => {
    mockMedia();
    function Probe() { const c = useMotionConfig(); return <output data-testid="p">{`${c.prefs.profile}|${c.fx.scrollReveal}|${c.reduced}`}</output>; }
    expect(renderToString(<Probe />)).toContain("balanced|false|true");
    render(<Probe />);
    expect(screen.getByTestId("p").textContent).toBe("balanced|true|false");
    act(() => { setMotionProfile("minimal"); });
    expect(screen.getByTestId("p").textContent).toBe("minimal|false|false");
    act(() => { setMotionProfile("reduced"); });
    expect(screen.getByTestId("p").textContent).toBe("reduced|false|true");
  });
});

describe("GSAP seconds follow the speed", () => {
  it("sec() stays a plain token; speed reaches GSAP through the global timeline scale, not through sec()", () => {
    mockMedia();
    expect(sec("reveal")).toBeCloseTo(0.6);
    setMotionSpeed("slow");
    expect(sec("reveal")).toBeCloseTo(0.6);
    expect(getMotionConfig().speedScale).toBe(1.6);
  });
});

describe("root attributes", () => {
  it("kebab-cases effect names", () => { expect(kebab("pageTransitions")).toBe("page-transitions"); expect(fxAttr("scrollReveal")).toBe("data-df-fx-scroll-reveal"); });
  it("applyMotionToRoot sets profile, speed, motion, every fx flag and --motion-scale, and updates on change", () => {
    mockMedia();
    setMotionProfile("expressive"); setMotionSpeed("slow");
    applyMotionToRoot();
    const r = document.documentElement;
    expect(r.getAttribute("data-df-profile")).toBe("expressive");
    expect(r.getAttribute("data-df-speed")).toBe("slow");
    expect(r.getAttribute("data-df-motion")).toBe("full");
    expect(r.getAttribute("data-df-fx-count-up")).toBe("on");
    expect(r.getAttribute("data-df-fx-page-transitions")).toBe("on");
    expect(r.style.getPropertyValue("--motion-scale")).toBe("1.6");
    setMotionEffect("countUp", false); setMotionProfile("reduced");
    applyMotionToRoot();
    expect(r.getAttribute("data-df-motion")).toBe("reduce");
    expect(r.getAttribute("data-df-fx-count-up")).toBe("off");
    expect(Object.keys(motionRootAttributes(getMotionConfig())).filter((k) => k.startsWith("data-df-fx-"))).toHaveLength(KEYS.length);
  });
});

describe("pre-paint snippet agrees with the TypeScript", () => {
  const cases: Array<{ name: string; stored?: string; legacy?: string; os?: boolean; touch?: boolean; cores?: number }> = [
    { name: "nothing stored" },
    { name: "legacy reduce", legacy: "reduce" },
    { name: "legacy full", legacy: "full" },
    { name: "minimal slow", stored: JSON.stringify(prefsForProfile("minimal", "slow")) },
    { name: "expressive fast", stored: JSON.stringify(prefsForProfile("expressive", "fast")) },
    { name: "reduced", stored: JSON.stringify(prefsForProfile("reduced")) },
    { name: "custom toggles", stored: JSON.stringify({ ...prefsForProfile("balanced"), effects: { ...PROFILE_EFFECTS.balanced, countUp: false, hover: false } }) },
    { name: "expressive with OS reduced", stored: JSON.stringify(prefsForProfile("expressive")), os: true },
    { name: "expressive on touch", stored: JSON.stringify(prefsForProfile("expressive")), touch: true },
    { name: "expressive on a 2-core device", stored: JSON.stringify(prefsForProfile("expressive")), cores: 2 },
    { name: "corrupt JSON with legacy reduce", stored: "{bad", legacy: "reduce" },
    { name: "future version", stored: JSON.stringify({ ...prefsForProfile("expressive"), version: 9 }) },
    { name: "saved before the ambient effect existed (expressive, 5 keys)", stored: JSON.stringify({ version: 1, profile: "expressive", speed: "fast", effects: { scrollReveal: true, hover: true, pageTransitions: true, scrollStory: true, countUp: true }, customised: false }) },
    { name: "saved before the ambient effect existed (custom balanced, 5 keys)", stored: JSON.stringify({ version: 1, profile: "balanced", speed: "slow", effects: { scrollReveal: false, hover: true, pageTransitions: true, scrollStory: true, countUp: false }, customised: true }) },
    { name: "missing effect key", stored: JSON.stringify({ version: 1, profile: "expressive", speed: "normal", effects: { scrollReveal: true } }) },
    { name: "prototype key as profile", stored: JSON.stringify({ ...prefsForProfile("balanced"), profile: "constructor" }) },
  ];
  it.each(cases)("$name", (c) => {
    mockMedia({ os: c.os, touch: c.touch });
    if (c.cores) vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(c.cores);
    if (c.stored !== undefined) localStorage.setItem(MOTION_STORAGE_KEY, c.stored);
    if (c.legacy !== undefined) localStorage.setItem("sqlp.visual.reduceMotion", c.legacy);
    const expected = { ...motionRootAttributes(getMotionConfig()), scale: String(getMotionConfig().speedScale) };
    const root = document.documentElement;
    for (const a of Array.from(root.attributes)) if (a.name.startsWith("data-df-")) root.removeAttribute(a.name);
    root.style.removeProperty("--motion-scale");
    new Function(MOTION_PREPAINT_SNIPPET)();
    const got: Record<string, string> = {};
    for (const a of Array.from(root.attributes)) if (a.name.startsWith("data-df-")) got[a.name] = a.value;
    got.scale = root.style.getPropertyValue("--motion-scale");
    expect(got).toEqual(expected);
  });
  it("never throws when storage and matchMedia are unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    (window as unknown as { matchMedia: unknown }).matchMedia = undefined;
    expect(() => new Function(MOTION_PREPAINT_SNIPPET)()).not.toThrow();
    expect(document.documentElement.getAttribute("data-df-profile")).toBe("balanced");
  });
  it("is ES5-safe text: no arrow functions or template strings", () => {
    expect(MOTION_PREPAINT_SNIPPET).not.toMatch(/=>|`/);
    expect(MOTION_PREPAINT_SNIPPET.length).toBeLessThan(2000);
  });
});
