/**
 * Audit F-12 / D5: the "ambient" effect was added after Motion Studio preferences were first saved. Every preference saved before it
 * (five effect keys) must load unchanged: same profile, speed and five switches, with the new effect off, so nobody's page starts
 * moving on its own. Saved preferences are never rewritten by reading them.
 */
import { afterEach, describe, expect, it } from "vitest";
import { __clearMotionMemory, MOTION_STORAGE_KEY, parseMotionPrefs, readMotionPrefs } from "../site/lib/motion-studio/store";
import { OPTIONAL_EFFECT_KEYS, PROFILE_EFFECTS, type MotionProfile } from "../site/lib/motion-studio/types";

afterEach(() => { localStorage.clear(); __clearMotionMemory(); });

const FIVE = ["scrollReveal", "hover", "pageTransitions", "scrollStory", "countUp"] as const;
/** A preference exactly as the previous release wrote it: five effect keys. */
function legacySaved(profile: MotionProfile, speed: "slow" | "normal" | "fast", effects?: Partial<Record<(typeof FIVE)[number], boolean>>) {
  const row = Object.fromEntries(FIVE.map((k) => [k, effects?.[k] ?? PROFILE_EFFECTS[profile][k]]));
  return JSON.stringify({ version: 1, profile, speed, effects: row, customised: !!effects });
}

describe("Motion Studio preferences saved before the ambient effect", () => {
  it("only ambient is optional", () => {
    expect(OPTIONAL_EFFECT_KEYS).toEqual(["ambient"]);
  });

  it.each(["minimal", "balanced", "reduced"] as const)("%s loads unchanged, ambient off, not marked Custom", (profile) => {
    localStorage.setItem(MOTION_STORAGE_KEY, legacySaved(profile, "slow"));
    const p = readMotionPrefs();
    expect(p).toEqual({ version: 1, profile, speed: "slow", effects: { ...PROFILE_EFFECTS[profile], ambient: false }, customised: false });
  });

  it("expressive keeps its five switches and stays without the new ambient background (shown as Custom)", () => {
    localStorage.setItem(MOTION_STORAGE_KEY, legacySaved("expressive", "fast"));
    const p = readMotionPrefs();
    expect(p.profile).toBe("expressive");
    expect(p.speed).toBe("fast");
    for (const k of FIVE) expect(p.effects[k]).toBe(true);
    expect(p.effects.ambient).toBe(false);
    expect(p.customised).toBe(true);
  });

  it("custom toggles survive exactly", () => {
    localStorage.setItem(MOTION_STORAGE_KEY, legacySaved("balanced", "normal", { countUp: false, hover: false }));
    expect(readMotionPrefs()).toMatchObject({ profile: "balanced", customised: true, effects: { countUp: false, hover: false, scrollReveal: true, ambient: false } });
  });

  it("reading never rewrites the stored value", () => {
    const raw = legacySaved("minimal", "normal");
    localStorage.setItem(MOTION_STORAGE_KEY, raw);
    readMotionPrefs();
    expect(localStorage.getItem(MOTION_STORAGE_KEY)).toBe(raw);
  });

  it("a missing original key is still invalid (only the added key may be absent)", () => {
    const o = JSON.parse(legacySaved("balanced", "normal"));
    delete o.effects.hover;
    expect(parseMotionPrefs(JSON.stringify(o))).toBeNull();
    expect(parseMotionPrefs(JSON.stringify({ ...o, effects: { ...o.effects, hover: true, ambient: "yes" } }))).toBeNull();
  });
});
