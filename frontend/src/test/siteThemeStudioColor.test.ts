import { describe, expect, it } from "vitest";
import { COLOR_KEYS, contrastWarnings, evaluateContrast, normalizeColor, sanitizeColors, sanitizeOverrides, validateHex } from "../site/lib/theme/color";
import { PRESETS } from "../site/lib/theme/presets";
import { FONT_CATALOG } from "../site/lib/theme/fonts";
import { DEFAULT_FONTS, ORIGINAL_FONTS, nearestWeight, getFont, resolveFonts, sanitizeFonts, isOriginalFonts } from "../site/lib/theme/fonts";
import { studioThemeData } from "../site/lib/monacoTheme";
import type { ThemeColors } from "../site/lib/theme/types";

const arctic = PRESETS.find((p) => p.id === "arctic-light")!.colors;

describe("HEX validation", () => {
  it.each([["#247d91", "#247d91"], ["#FFF", "#ffffff"], ["abc", "#aabbcc"], ["  #153C4A ", "#153c4a"]])("accepts %s", (input, hex) => {
    expect(validateHex(input)).toEqual({ ok: true, hex });
  });
  it.each(["", "   ", "#12", "#1234", "#12345", "#1234567", "#12345678", "#ggg", "red", "rgb(1,2,3)", "#12 456", "<script>", "#fff;", "0x123456", null, undefined, 42])("rejects %j", (input) => {
    const r = validateHex(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message.length).toBeGreaterThan(5);
  });
  it("normalizeColor returns null for junk", () => {
    expect(normalizeColor("nope")).toBeNull();
    expect(normalizeColor("#ABC")).toBe("#aabbcc");
  });
  it("sanitizeColors needs all 14 valid colours", () => {
    expect(sanitizeColors(arctic)).toEqual(arctic);
    expect(sanitizeColors({ ...arctic, text: "zzz" })).toBeNull();
    const partial: Partial<ThemeColors> = { ...arctic };
    delete partial.border;
    expect(sanitizeColors(partial)).toBeNull();
    expect(sanitizeColors(null)).toBeNull();
    expect(sanitizeColors([])).toBeNull();
  });
  it("sanitizeOverrides keeps valid keys only", () => {
    expect(sanitizeOverrides({ text: "#FFF", accent: "zzz", nope: "#000" })).toEqual({ text: "#ffffff" });
    expect(sanitizeOverrides({ accent: "zzz" })).toBeUndefined();
    expect(COLOR_KEYS).toHaveLength(14);
  });
});

describe("contrast warnings", () => {
  it("no warnings for shipped presets' core pairs", () => {
    for (const p of PRESETS.filter((x) => x.id !== "original")) {
      const w = contrastWarnings(p.colors, p.mode).filter((x) => x.severity !== "info");
      expect(w, p.name).toEqual([]);
    }
  });
  it("flags text on background with ratio, both colours, and a focus target", () => {
    const bad = { ...arctic, text: "#e8f0ee" };
    const w = contrastWarnings(bad, "light");
    const hit = w.find((x) => x.id === "text-background")!;
    expect(hit.severity).toBe("error");
    expect(hit.ratio).toBeLessThan(1.5);
    expect(hit.message).toMatch(/Text on Background/);
    expect(hit.message).toMatch(/\d\.\d\d:1/);
    expect(hit.colors).toEqual(["text", "background"]);
    expect(hit.focus).toBe("text");
  });
  it("muted below AA but above floor is a warning, not an error", () => {
    const w = contrastWarnings({ ...arctic, textMuted: "#8a9b99" }, "light").find((x) => x.id === "textMuted-background")!;
    expect(w.severity).toBe("warning");
  });
  it("covers accent vs surface, editor fg vs bg and border visibility", () => {
    const ids = evaluateContrast(arctic).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["accent-surface", "editorForeground-editorBackground", "border-surface", "text-surface", "textMuted-background"]));
    const w = contrastWarnings({ ...arctic, border: arctic.surface }, "light");
    expect(w.find((x) => x.id === "border-surface")?.severity).toBe("info");
    expect(contrastWarnings({ ...arctic, editorForeground: arctic.editorBackground }, "light").some((x) => x.id === "editorForeground-editorBackground" && x.severity === "error")).toBe(true);
  });
  it("flags a mode mismatch and sorts worst first", () => {
    const w = contrastWarnings({ ...arctic, background: "#000000", surface: "#0a0a0a" }, "light");
    expect(w.some((x) => x.id === "mode-background")).toBe(true);
    const sev = w.map((x) => x.severity);
    expect(sev.indexOf("info")).toBeGreaterThan(sev.lastIndexOf("error"));
  });
  it("never mutates the colours it checks", () => {
    const copy = { ...arctic, text: "#e8f0ee" };
    const before = JSON.stringify(copy);
    contrastWarnings(copy, "light");
    expect(JSON.stringify(copy)).toBe(before);
  });
});

describe("fonts", () => {
  it("defaults are the ledger's own faces: Instrument Serif / Inter / JetBrains Mono, for Original and for presets", () => {
    expect([ORIGINAL_FONTS.heading, ORIGINAL_FONTS.body, ORIGINAL_FONTS.code]).toEqual(["instrument-serif", "inter", "jetbrains-mono"]);
    expect(DEFAULT_FONTS).toEqual(ORIGINAL_FONTS);
    expect(isOriginalFonts(ORIGINAL_FONTS)).toBe(true);
    expect(isOriginalFonts({ ...ORIGINAL_FONTS, codeSizePx: 16 })).toBe(false);
  });
  it("sanitizeFonts drops unknown ids, wrong roles and out-of-range numbers", () => {
    expect(sanitizeFonts({ heading: "comic-sans", body: "system-mono", code: "system-mono", bodyScale: 9, codeSizePx: 2, headingWeight: 650 })).toEqual({ code: "system-mono", bodyScale: 1.2, codeSizePx: 12, headingWeight: 700 });
    expect(sanitizeFonts("x")).toBeUndefined();
    expect(sanitizeFonts({ bodyScale: NaN })).toBeUndefined();
  });
  it("snaps weights to what the family supports", () => {
    expect(nearestWeight(getFont("inter"), 900, 400)).toBe(700);
    expect(resolveFonts(DEFAULT_FONTS, { heading: "system-sans", headingWeight: 350 }).headingWeight).toBe(400);
  });
  it("needs no download: every face is self-hosted or a system stack, and none names a font host", () => {
    for (const f of FONT_CATALOG) {
      expect(f.stack).not.toMatch(/https?:|googleapis|gstatic/);
      expect(f.system || ["Instrument Serif", "Inter", "JetBrains Mono"].includes(f.family), f.id).toBe(true);
    }
  });
});

describe("Monaco theme from colours", () => {
  it("uses the editor colours and the mode's base", () => {
    const d = studioThemeData(arctic, "light");
    expect(d.base).toBe("vs");
    expect(d.colors["editor.background"]).toBe(arctic.editorBackground);
    expect(d.colors["editor.foreground"]).toBe(arctic.editorForeground);
    expect(d.rules.find((r) => r.token === "keyword")?.foreground).toBe(arctic.editorKeyword.slice(1));
    for (const v of Object.values(d.colors)) expect(v).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
    expect(studioThemeData(arctic, "dark").base).toBe("vs-dark");
  });
});
