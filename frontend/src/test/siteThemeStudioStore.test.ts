import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MOTION_PREPAINT_SNIPPET } from "../site/lib/motion-studio";
import {
  CSS_KEY, LEGACY_KEY, PREFS_KEY, buildCssCache, deleteCustomTheme, duplicateTheme, getThemeState, loadThemeStudio, originalIsPristine, parsePrefs, renameCustomTheme,
  resetColor, resetColors, resetFonts, resetThemeStoreForTests, resolveActive, saveAsCustomTheme, saveCustomChanges, selectTheme, setColor, setCustomMode, setFonts, subscribeTheme,
  uniqueName, validateThemeName, isBuiltInId, resetTheme,
} from "../site/lib/theme/store";
import { applyThemeNow } from "../site/lib/theme/runtimeApply";
import { PRESETS } from "../site/lib/theme/presets";
import { ORIGINAL_FONTS } from "../site/lib/theme/fonts";
import type { ThemeDefinition, ThemePrefs } from "../site/lib/theme/types";

const arctic = PRESETS.find((p) => p.id === "arctic-light")!;
const customDef = (over: Partial<ThemeDefinition> = {}): ThemeDefinition => ({ id: "custom-abcd1234", name: "Mine", mode: "dark", colors: { ...PRESETS[0].colors }, builtIn: false, ...over });
const prefs = (over: Partial<ThemePrefs> = {}): ThemePrefs => ({ version: 1, activeId: "original", customThemes: [], ...over });

beforeEach(() => {
  localStorage.clear();
  document.getElementById("df-theme-vars")?.remove();
  document.documentElement.className = "";
  resetThemeStoreForTests();
});

describe("loading and migration", () => {
  it("nothing stored: Original, legacy key untouched, nothing written", () => {
    const s = loadThemeStudio();
    expect(s.prefs.activeId).toBe("original");
    expect(s.ignored).toBeNull();
    expect(localStorage.getItem(PREFS_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
    expect(resolveActive(s.prefs).mode).toBe("dark"); // the site's default
  });
  it("legacy light stays light Original and is never overwritten", () => {
    localStorage.setItem(LEGACY_KEY, "light");
    const r = resolveActive(loadThemeStudio().prefs);
    expect(r.isOriginal).toBe(true);
    expect(r.mode).toBe("light");
    expect(r.def.colors.background).toBe("#f6f2ea");
    expect(originalIsPristine(r)).toBe(true);
    applyThemeNow();
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.getElementById("df-theme-vars")).toBeNull();
    expect(localStorage.getItem(LEGACY_KEY)).toBe("light");
    expect(localStorage.getItem(PREFS_KEY)).toBeNull();
    expect(localStorage.getItem(CSS_KEY)).toBeNull();
  });
  it("legacy system follows the OS", () => {
    localStorage.setItem(LEGACY_KEY, "system");
    const mm = vi.spyOn(window, "matchMedia").mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    expect(resolveActive(loadThemeStudio().prefs).mode).toBe("light");
    mm.mockImplementation((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    expect(resolveActive(getThemeState().prefs).mode).toBe("dark");
    mm.mockRestore();
  });
  it.each([
    ["garbage", "not json at all"],
    ["truncated", '{"version":1,"activeId":"arctic-li'],
    ["array", "[]"],
    ["null", "null"],
    ["wrong shape", '{"version":1,"activeId":5,"customThemes":"x"}'],
    ["version 0", '{"version":0,"activeId":"arctic-light","customThemes":[]}'],
    ["string version", '{"version":"1","activeId":"arctic-light","customThemes":[]}'],
  ])("%s: ignored, Original applies, no throw", (_n, raw) => {
    localStorage.setItem(PREFS_KEY, raw);
    expect(() => loadThemeStudio()).not.toThrow();
    const s = getThemeState();
    expect(s.prefs.activeId).toBe("original");
    expect(s.ignored).toBe("invalid");
  });
  it("future version is ignored, and its data is backed up before the first write", () => {
    const raw = '{"version":2,"activeId":"arctic-light","customThemes":[],"shiny":true}';
    localStorage.setItem(PREFS_KEY, raw);
    expect(loadThemeStudio().ignored).toBe("future-version");
    expect(resolveActive(getThemeState().prefs).isOriginal).toBe(true);
    selectTheme("arctic-light");
    expect(localStorage.getItem("sqlp.themeStudio.v1.backup")).toBe(raw);
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)!).activeId).toBe("arctic-light");
  });
  it("oversized data is ignored", () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs({ overrides: {} })) + " ".repeat(300_000));
    expect(loadThemeStudio().ignored).toBe("too-large");
  });
  it("active custom theme that was deleted falls back to Original; other themes survive", () => {
    const keep = customDef({ id: "custom-keep0001", name: "Keep" });
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs({ activeId: "custom-gone0002", customThemes: [keep] })));
    const s = loadThemeStudio();
    expect(s.prefs.activeId).toBe("original");
    expect(s.prefs.customThemes.map((t) => t.id)).toEqual(["custom-keep0001"]);
    expect(s.ignored).toBeNull();
  });
  it("tampered custom themes are dropped one by one (bad id, bad colours, built-in id, duplicates, bad mode)", () => {
    const good = customDef();
    const raw = JSON.stringify({
      version: 1, activeId: "original",
      customThemes: [
        good, good,
        { ...good, id: "arctic-light" },
        { ...good, id: "custom-<script>" },
        { ...good, id: "custom-badc0lor", colors: { ...good.colors, text: "javascript:1" } },
        { ...good, id: "custom-badm0de1", mode: "sepia" },
        { ...good, id: "custom-badname1", name: "   " },
        "string", null,
      ],
    });
    localStorage.setItem(PREFS_KEY, raw);
    expect(loadThemeStudio().prefs.customThemes.map((t) => t.id)).toEqual([good.id]);
  });
  it("sanitises names, fonts and overrides from storage", () => {
    const t = customDef({ name: "<b>Hi</b>\n  there", fonts: { heading: "nope", code: "system-mono", codeSizePx: 99 } as never });
    const out = parsePrefs(JSON.stringify(prefs({ customThemes: [t], activeId: t.id, overrides: { text: "#FFF", accent: "zzz" }, fonts: { bodyScale: 5 } })), isBuiltInId);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.prefs.customThemes[0].name).toBe("b Hi /b there");
    expect(out.prefs.customThemes[0].fonts).toEqual({ code: "system-mono", codeSizePx: 20 });
    expect(out.prefs.overrides).toEqual({ text: "#ffffff" });
    expect(out.prefs.fonts).toEqual({ bodyScale: 1.2 });
  });
  it("overrides stored for Original are ignored (its palette is fixed)", () => {
    const out = parsePrefs(JSON.stringify(prefs({ overrides: { text: "#ffffff" } })), isBuiltInId);
    expect(out.ok && out.prefs.overrides).toBeFalsy();
  });
  it("blocked storage works in memory", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => loadThemeStudio()).not.toThrow();
    expect(getThemeState().persisted).toBe(false);
    expect(selectTheme("arctic-light").ok).toBe(true);
    expect(getThemeState().prefs.activeId).toBe("arctic-light");
    expect(() => applyThemeNow()).not.toThrow();
    get.mockRestore(); set.mockRestore();
  });
});

describe("actions", () => {
  it("selectTheme validates the id, persists, notifies and drops live edits", () => {
    const fn = vi.fn();
    const off = subscribeTheme(fn);
    expect(selectTheme("nope").ok).toBe(false);
    expect(selectTheme("arctic-light").ok).toBe(true);
    expect(fn).toHaveBeenCalled();
    setColor("text", "#000000");
    selectTheme("ocean-dark");
    expect(getThemeState().prefs.overrides).toBeUndefined();
    expect(JSON.parse(localStorage.getItem(PREFS_KEY)!).activeId).toBe("ocean-dark");
    off();
  });
  it("setColor: validates, stores an override, resets one colour, resets all; same-as-base removes the override", () => {
    selectTheme("arctic-light");
    expect(setColor("text", "red").ok).toBe(false);
    expect(setColor("text", "#111111").ok).toBe(true);
    expect(resolveActive(getThemeState().prefs).colors.text).toBe("#111111");
    expect(setColor("accent", "#ABC").ok).toBe(true);
    expect(getThemeState().prefs.overrides).toEqual({ text: "#111111", accent: "#aabbcc" });
    resetColor("text");
    expect(getThemeState().prefs.overrides).toEqual({ accent: "#aabbcc" });
    setColor("accent", arctic.colors.accent);
    expect(getThemeState().prefs.overrides).toBeUndefined();
    setColor("border", "#000"); resetColors();
    expect(resolveActive(getThemeState().prefs).modified).toBe(false);
  });
  it("Original colours cannot be edited", () => {
    const r = setColor("text", "#ffffff");
    expect(r.ok).toBe(false);
    expect(getThemeState().prefs.overrides).toBeUndefined();
  });
  it("fonts: stored as edits against the theme's own, weights snap, reset", () => {
    selectTheme("arctic-light");
    setFonts({ heading: "system-sans", bodyScale: 1.1 });
    expect(getThemeState().prefs.fonts).toEqual({ heading: "system-sans", bodyScale: 1.1 });
    setFonts({ heading: "instrument-serif" }); // back to the default: no longer an edit
    expect(getThemeState().prefs.fonts).toEqual({ bodyScale: 1.1 });
    resetFonts();
    expect(getThemeState().prefs.fonts).toBeUndefined();
    setFonts({ code: "system-mono" });
    expect(resolveActive(getThemeState().prefs).fonts.code).toBe("system-mono");
    resetTheme();
    expect(resolveActive(getThemeState().prefs).modified).toBe(false);
  });
  it("Original with its own fonts is not pristine and caches font CSS only; default fonts write no cache", () => {
    let r = resolveActive(loadThemeStudio().prefs);
    expect(r.fonts).toEqual(ORIGINAL_FONTS);
    expect(buildCssCache(r, "")).toBeNull();
    setFonts({ body: "system-sans" });
    applyThemeNow();
    r = resolveActive(getThemeState().prefs);
    expect(originalIsPristine(r)).toBe(false);
    const cache = localStorage.getItem(CSS_KEY)!;
    expect(cache.startsWith('/*df{"v":1,"id":"original","mode":null')).toBe(true);
    expect(cache).toContain("--font-body");
    expect(cache).not.toContain("--color-accent:");
  });
  it("save as custom: unique ids, name rules, activates, snapshots live edits", () => {
    selectTheme("arctic-light");
    setColor("accent", "#123456");
    setFonts({ body: "system-sans" });
    expect(saveAsCustomTheme("").ok).toBe(false);
    expect(saveAsCustomTheme("Arctic Light").ok).toBe(false); // built-in name
    const r = saveAsCustomTheme("  My   theme ");
    expect(r.ok).toBe(true);
    const s = getThemeState().prefs;
    const t = s.customThemes[0];
    expect(t.name).toBe("My theme");
    expect(t.id).toMatch(/^custom-[a-z0-9]{4,24}$/);
    expect(t.colors.accent).toBe("#123456");
    expect(t.fonts?.body).toBe("system-sans");
    expect(t.mode).toBe("light");
    expect(s.activeId).toBe(t.id);
    expect(s.overrides).toBeUndefined();
    expect(saveAsCustomTheme("my THEME").ok).toBe(false); // case-insensitive duplicate
  });
  it("saveCustomChanges writes live edits into the custom theme; built-ins refuse", () => {
    expect(saveCustomChanges().ok).toBe(false);
    selectTheme("arctic-light");
    saveAsCustomTheme("Mine");
    setColor("text", "#010101");
    expect(resolveActive(getThemeState().prefs).modified).toBe(true);
    expect(saveCustomChanges().ok).toBe(true);
    expect(getThemeState().prefs.customThemes[0].colors.text).toBe("#010101");
    expect(resolveActive(getThemeState().prefs).modified).toBe(false);
  });
  it("rename, duplicate, delete", () => {
    selectTheme("ocean-dark");
    saveAsCustomTheme("One");
    const one = getThemeState().prefs.customThemes[0];
    expect(renameCustomTheme(one.id, "Ocean Dark").ok).toBe(false);
    expect(renameCustomTheme(one.id, "One").ok).toBe(true); // same name is fine
    expect(renameCustomTheme(one.id, "Uno").ok).toBe(true);
    expect(renameCustomTheme("custom-nope0000", "x").ok).toBe(false);
    const d1 = duplicateTheme(one.id);
    const d2 = duplicateTheme(one.id);
    expect(d1.ok && d2.ok).toBe(true);
    const names = getThemeState().prefs.customThemes.map((t) => t.name);
    expect(names).toEqual(["Uno", "Uno copy", "Uno copy 2"]);
    expect(new Set(getThemeState().prefs.customThemes.map((t) => t.id)).size).toBe(3);
    const active = getThemeState().prefs.activeId;
    expect(deleteCustomTheme(active).ok).toBe(true); // active: back to Original
    expect(getThemeState().prefs.activeId).toBe("original");
    expect(getThemeState().prefs.customThemes).toHaveLength(2);
    expect(deleteCustomTheme(active).ok).toBe(false);
  });
  it("duplicating Original makes a custom copy of the current variant; Original stays", () => {
    localStorage.setItem(LEGACY_KEY, "light");
    resetThemeStoreForTests();
    const r = duplicateTheme("original");
    expect(r.ok).toBe(true);
    const t = getThemeState().prefs.customThemes[0];
    expect(t.name).toBe("Forged ledger copy");
    expect(t.mode).toBe("light");
    expect(t.colors.background).toBe("#f6f2ea");
    expect(selectTheme("original").ok).toBe(true);
    expect(localStorage.getItem(LEGACY_KEY)).toBe("light");
  });
  it("custom theme: mode switch and limit", () => {
    expect(setCustomMode("light").ok).toBe(false);
    saveAsCustomTheme("A");
    expect(setCustomMode("light").ok).toBe(true);
    expect(resolveActive(getThemeState().prefs).mode).toBe("light");
    for (let i = 0; i < 25; i++) duplicateTheme(getThemeState().prefs.activeId);
    expect(getThemeState().prefs.customThemes.length).toBe(20);
    expect(duplicateTheme(getThemeState().prefs.activeId).ok).toBe(false);
  });
  it("names", () => {
    expect(validateThemeName("x".repeat(41), []).ok).toBe(false);
    expect(validateThemeName("Midnight", []).ok).toBe(false);
    expect(uniqueName("Midnight", [])).toBe("Midnight copy");
  });
});

describe("applying and the pre-paint cache", () => {
  it("applies Arctic Light colours and caches CSS with a header the bootstrap can read", () => {
    selectTheme("arctic-light");
    applyThemeNow();
    const html = document.documentElement;
    expect(html.classList.contains("light")).toBe(true);
    expect(html.dataset.dfThemeId).toBe("arctic-light");
    const style = document.getElementById("df-theme-vars")!;
    expect(style.textContent).toContain("--color-surface");
    const cache = localStorage.getItem(CSS_KEY)!;
    const end = cache.indexOf("}*/");
    const header = JSON.parse(cache.slice(4, end + 1));
    expect(header).toMatchObject({ v: 1, id: "arctic-light", mode: "light" });
    expect(header.fonts).toBeUndefined(); // every face is self-hosted: nothing to link
    expect(cache.slice(end + 3)).toBe(style.textContent);
    expect(/@|url\(|expression|\\/i.test(cache.slice(end + 3))).toBe(false);
  });
  it("switching back to Original removes the style element and the cache", () => {
    selectTheme("arctic-light"); applyThemeNow();
    selectTheme("original"); applyThemeNow();
    expect(document.getElementById("df-theme-vars")).toBeNull();
    expect(localStorage.getItem(CSS_KEY)).toBeNull();
  });
});

describe("site.html pre-paint bootstrap (the real inline script, run in jsdom)", () => {
  const html = readFileSync(join(__dirname, "..", "..", "site.html"), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  const run = () => new Function(script)();
  const reset = () => {
    document.getElementById("df-theme-vars")?.remove();
    document.getElementById("df-theme-fonts")?.remove();
    document.documentElement.removeAttribute("class");
    document.documentElement.removeAttribute("style");
    document.documentElement.removeAttribute("data-df-theme-id");
    document.documentElement.removeAttribute("data-theme");
  };
  beforeEach(reset);

  it("carries the Motion Studio snippet verbatim", () => {
    expect(script).toContain(MOTION_PREPAINT_SNIPPET);
  });
  it("nothing stored: dark Original, no style element", () => {
    run();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.getElementById("df-theme-vars")).toBeNull();
  });
  it("legacy light stays light", () => {
    localStorage.setItem(LEGACY_KEY, "light");
    run();
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.getElementById("df-theme-vars")).toBeNull();
  });
  it("applies the cached Arctic Light theme (mode, id, CSS) before React, and adds no font link", () => {
    selectTheme("arctic-light");
    applyThemeNow();
    reset();
    run();
    const root = document.documentElement;
    expect(root.classList.contains("light")).toBe(true);
    expect(root.classList.contains("dark")).toBe(false);
    expect(root.dataset.dfThemeId).toBe("arctic-light");
    expect(document.getElementById("df-theme-vars")?.textContent).toContain("--color-surface:244 248 247");
    expect(document.getElementById("df-theme-fonts")).toBeNull();
  });
  it.each([
    ["cache for another theme", (c: string) => c.replace('"id":"arctic-light"', '"id":"ocean-dark"')],
    ["url() in CSS", (c: string) => c + "html{background:url(https://x.example/a.png)}"],
    ["@import in CSS", (c: string) => c + "@import 'x';"],
    ["backslash escape", (c: string) => c + "html{x:\\75rl(1)}"],
    ["broken header", () => "/*df{oops*/html{}"],
    ["not a cache", () => "html{}"],
  ])("ignores a bad cache: %s", (_n, mutate) => {
    selectTheme("arctic-light");
    applyThemeNow();
    localStorage.setItem(CSS_KEY, mutate(localStorage.getItem(CSS_KEY)!));
    reset();
    expect(() => run()).not.toThrow();
    expect(document.getElementById("df-theme-vars")).toBeNull();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
  it("ignores a cache when the prefs are invalid or a future version", () => {
    selectTheme("arctic-light");
    applyThemeNow();
    localStorage.setItem(PREFS_KEY, '{"version":2,"activeId":"arctic-light","customThemes":[]}');
    reset();
    run();
    expect(document.getElementById("df-theme-vars")).toBeNull();
    localStorage.setItem(PREFS_KEY, "{broken");
    expect(() => run()).not.toThrow();
  });
  it("blocked storage never throws", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => run()).not.toThrow();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    get.mockRestore();
  });
});
