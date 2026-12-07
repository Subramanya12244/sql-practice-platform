// Motion Studio persistence: validation, the legacy migration rule, profile defaults, speed scale, blocked storage.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MOTION_PREFS, PROFILE_EFFECTS, SPEED_SCALE } from "../site/lib/motion-studio/types";
import {
  __clearMotionMemory, LEGACY_REDUCE_KEY, MOTION_STORAGE_KEY, migrateMotionPrefs, parseMotionPrefs, prefsForProfile, previousMotionProfile,
  readMotionPrefs, resetMotionPrefs, setMotionEffect, setMotionProfile, setMotionReduced, setMotionSpeed, writeMotionPrefs,
} from "../site/lib/motion-studio/store";

beforeEach(() => { localStorage.clear(); __clearMotionMemory(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); __clearMotionMemory(); });

describe("profile defaults and speed scale", () => {
  it("each profile row switches on what the contract says", () => {
    expect(PROFILE_EFFECTS.minimal).toMatchObject({ scrollReveal: false, hover: true, pageTransitions: true, scrollStory: false, countUp: false });
    expect(PROFILE_EFFECTS.balanced).toMatchObject({ scrollReveal: true, scrollStory: true, countUp: true, hover: true, pageTransitions: true });
    expect(Object.values(PROFILE_EFFECTS.expressive).every(Boolean)).toBe(true); // Balanced plus the decorative extras (D5)
    expect(PROFILE_EFFECTS.balanced.ambient).toBe(false); // opt-in: never on by default
    expect(PROFILE_EFFECTS.expressive).not.toEqual(PROFILE_EFFECTS.balanced); // audit F-12: Expressive is distinct
    expect(Object.values(PROFILE_EFFECTS.reduced).some(Boolean)).toBe(false);
    expect(DEFAULT_MOTION_PREFS.profile).toBe("balanced");
  });
  it("speed scale: slow longer, fast shorter, normal 1", () => {
    expect(SPEED_SCALE).toEqual({ slow: 1.6, normal: 1, fast: 0.65 });
  });
  it("prefsForProfile copies the row, keeps the speed and is not customised", () => {
    const p = prefsForProfile("expressive", "fast");
    expect(p).toEqual({ version: 1, profile: "expressive", speed: "fast", effects: PROFILE_EFFECTS.expressive, customised: false });
    expect(p.effects).not.toBe(PROFILE_EFFECTS.expressive);
  });
});

describe("parseMotionPrefs (validation)", () => {
  const good = JSON.stringify(prefsForProfile("minimal", "slow"));
  it("accepts a complete current object", () => expect(parseMotionPrefs(good)).toEqual(prefsForProfile("minimal", "slow")));
  it.each([
    ["null", null], ["empty", ""], ["not json", "{oops"], ["array", "[]"], ["string", '"balanced"'],
    ["future version", JSON.stringify({ ...prefsForProfile("balanced"), version: 2 })],
    ["unknown profile", JSON.stringify({ ...prefsForProfile("balanced"), profile: "wild" })],
    ["unknown speed", JSON.stringify({ ...prefsForProfile("balanced"), speed: "ludicrous" })],
    ["missing effects", JSON.stringify({ version: 1, profile: "balanced", speed: "normal" })],
    ["effect not boolean", JSON.stringify({ ...prefsForProfile("balanced"), effects: { ...PROFILE_EFFECTS.balanced, hover: "yes" } })],
    ["effect missing", JSON.stringify({ ...prefsForProfile("balanced"), effects: { scrollReveal: true } })],
  ])("ignores %s", (_n, raw) => expect(parseMotionPrefs(raw as string | null)).toBeNull());
  it("derives `customised` from the effects, so a stale flag cannot lie", () => {
    const stale = JSON.stringify({ ...prefsForProfile("balanced"), customised: true });
    expect(parseMotionPrefs(stale)!.customised).toBe(false);
    const edited = JSON.stringify({ ...prefsForProfile("balanced"), effects: { ...PROFILE_EFFECTS.balanced, countUp: false }, customised: false });
    expect(parseMotionPrefs(edited)!.customised).toBe(true);
  });
});

describe("migrateMotionPrefs (legacy sqlp.visual.reduceMotion)", () => {
  it("no stored prefs and legacy 'reduce' -> Reduced profile", () => expect(migrateMotionPrefs(null, "reduce")).toEqual(prefsForProfile("reduced")));
  it.each([[null], ["full"], ["system"], ["junk"]])("no stored prefs and legacy %s -> Balanced", (legacy) => expect(migrateMotionPrefs(null, legacy)).toEqual(DEFAULT_MOTION_PREFS));
  it("a valid stored value wins over the legacy key", () => {
    expect(migrateMotionPrefs(JSON.stringify(prefsForProfile("expressive")), "reduce").profile).toBe("expressive");
  });
  it("an invalid stored value falls back to the legacy rule", () => {
    expect(migrateMotionPrefs("{bad", "reduce").profile).toBe("reduced");
    expect(migrateMotionPrefs("{bad", null).profile).toBe("balanced");
  });
  it("returns a fresh effects object (callers may not mutate the shared default)", () => {
    const a = migrateMotionPrefs(null, null); a.effects.countUp = false;
    expect(DEFAULT_MOTION_PREFS.effects.countUp).toBe(true);
  });
});

describe("read, write, reset", () => {
  it("fresh browser: Balanced, Normal", () => expect(readMotionPrefs()).toEqual(DEFAULT_MOTION_PREFS));
  it("existing user with legacy 'reduce' and no new key: Reduced (migration happens on read)", () => {
    localStorage.setItem(LEGACY_REDUCE_KEY, "reduce");
    expect(readMotionPrefs().profile).toBe("reduced");
  });
  it("setMotionProfile stores the row and the legacy key follows reduced on and off", () => {
    setMotionProfile("reduced");
    expect(localStorage.getItem(LEGACY_REDUCE_KEY)).toBe("reduce");
    expect(JSON.parse(localStorage.getItem(MOTION_STORAGE_KEY)!).profile).toBe("reduced");
    setMotionProfile("expressive");
    expect(localStorage.getItem(LEGACY_REDUCE_KEY)).toBeNull();
    expect(readMotionPrefs().effects).toEqual(PROFILE_EFFECTS.expressive);
  });
  it("selecting a profile keeps the speed and clears Custom; flipping an effect sets Custom; flipping back clears it", () => {
    setMotionSpeed("slow");
    setMotionProfile("balanced");
    expect(readMotionPrefs()).toMatchObject({ speed: "slow", customised: false });
    setMotionEffect("countUp", false);
    expect(readMotionPrefs()).toMatchObject({ customised: true, profile: "balanced" });
    setMotionEffect("countUp", true);
    expect(readMotionPrefs().customised).toBe(false);
    setMotionProfile("minimal");
    expect(readMotionPrefs().customised).toBe(false);
  });
  it("Reduce motion shortcut remembers the previous profile", () => {
    setMotionProfile("expressive");
    setMotionReduced(true);
    expect(readMotionPrefs().profile).toBe("reduced");
    expect(previousMotionProfile()).toBe("expressive");
    setMotionReduced(false);
    expect(readMotionPrefs().profile).toBe("expressive");
  });
  it("Reduce motion off with nothing remembered goes to Balanced", () => {
    localStorage.setItem(LEGACY_REDUCE_KEY, "reduce");
    setMotionReduced(false);
    expect(readMotionPrefs().profile).toBe("balanced");
  });
  it("reset removes every key and returns the defaults", () => {
    setMotionProfile("reduced"); setMotionSpeed("fast");
    expect(resetMotionPrefs()).toEqual(DEFAULT_MOTION_PREFS);
    expect(Object.keys(localStorage)).toEqual([]);
  });
  it("write notifies listeners (new and legacy events)", () => {
    const a = vi.fn(); const b = vi.fn();
    window.addEventListener("df-motion-studio", a); window.addEventListener("visual-motion", b);
    writeMotionPrefs(prefsForProfile("minimal"));
    window.removeEventListener("df-motion-studio", a); window.removeEventListener("visual-motion", b);
    expect(a).toHaveBeenCalledTimes(1); expect(b).toHaveBeenCalledTimes(1);
  });
  it("corrupt stored JSON is ignored, never thrown on, and not overwritten by a read", () => {
    localStorage.setItem(MOTION_STORAGE_KEY, "{corrupt");
    expect(readMotionPrefs()).toEqual(DEFAULT_MOTION_PREFS);
    expect(localStorage.getItem(MOTION_STORAGE_KEY)).toBe("{corrupt");
  });
  it("blocked storage: reads and writes do not throw, and the choice lives in memory for the tab", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => setMotionProfile("expressive")).not.toThrow();
    expect(readMotionPrefs().profile).toBe("expressive");
    expect(get).toHaveBeenCalled(); expect(set).toHaveBeenCalled();
  });
});
