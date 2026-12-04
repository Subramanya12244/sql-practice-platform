// @vitest-environment node
// Derivation: pure, deterministic, complete, and coherent for ANY colour input. A learner's own colours are never altered.
import { describe, expect, it } from "vitest";
import { auditContrast, deriveFullTokens, derivePalette, deriveTokens, effectiveColors } from "../site/lib/theme/derive";
import { buildThemeCss } from "../site/lib/theme/apply";
import { AA_TEXT, contrastRatio, luminance, parseHex, toHex } from "../site/lib/theme/contrast";
import { PRESETS, originalDefinition } from "../site/lib/theme/presets";
import type { ThemeColors, ThemeDefinition } from "../site/lib/theme/types";

const arctic = PRESETS.find((p) => p.id === "arctic-light")!;

// A tiny deterministic PRNG so the property tests are reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const randHex = (r: () => number, lo: number, hi: number) => {
  // a random colour whose relative luminance is within [lo, hi]
  for (let i = 0; i < 200; i++) {
    const c: [number, number, number] = [r() * 255, r() * 255, r() * 255];
    const l = luminance(c);
    if (l >= lo && l <= hi) return toHex(c);
  }
  return lo < 0.1 ? "#101418" : "#f2f4f6";
};

function randomTheme(seed: number): ThemeDefinition {
  const r = rng(seed);
  const dark = r() < 0.5;
  const surf = () => randHex(r, dark ? 0 : 0.6, dark ? 0.08 : 1);
  const any = () => randHex(r, 0, 1);
  const colors: ThemeColors = {
    primary: any(), secondary: any(), accent: any(), background: surf(), surface: surf(),
    text: randHex(r, dark ? 0.5 : 0, dark ? 1 : 0.15), textMuted: any(), border: any(),
    editorBackground: any(), editorForeground: any(), editorKeyword: any(), editorString: any(), editorNumber: any(), editorComment: any(),
  };
  return { id: `custom-${seed}`, name: "random", mode: dark ? "dark" : "light", colors, builtIn: false };
}

describe("deriveTokens", () => {
  it("returns an empty map for Original, both variants, with no edits", () => {
    expect(deriveTokens(originalDefinition("dark"))).toEqual({});
    expect(deriveTokens(originalDefinition("light"), undefined, undefined)).toEqual({});
    expect(deriveTokens(originalDefinition("light"), {}, {})).toEqual({});
  });

  it("is deterministic and does not mutate its input", () => {
    const before = JSON.stringify(arctic);
    const a = deriveTokens(arctic, { accent: "#112233" }, { bodyScale: 1.1 });
    const b = deriveTokens(arctic, { accent: "#112233" }, { bodyScale: 1.1 });
    expect(a).toEqual(b);
    expect(JSON.stringify(arctic)).toBe(before);
  });

  it("emits every token a component reads, in the right formats", () => {
    const t = deriveTokens(arctic);
    const triples = ["surface", "surface-raised", "surface-overlay", "surface-soft", "accent", "accent-muted", "secondary", "brand", "brand-fg", "on-accent", "success", "warn", "danger", "info", "ink", "ink-muted", "ink-faint", "hover", "cta", "on-cta", "focus", "selected", "steel", "hot", "mark", "mark-ember", "code-bg", "code-fg", "code-keyword", "code-string", "code-number", "code-comment"];
    for (const k of triples) expect(t[`--color-${k}`], k).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/);
    for (const k of ["--color-border", "--color-border-strong", "--bg", "--chart-grid", "--chart-tick", "--chart-tooltip-bg", "--chart-tooltip-border", "--chart-bar-muted", "--chart-bar-accent", "--chart-bar-success", "--chart-1", "--chart-6"]) expect(t[k], k).toMatch(/^#[0-9a-f]{6}$/);
    for (const k of ["--shadow-soft", "--shadow-overlay", "--scrollbar", "--scrollbar-hover"]) expect(t[k], k).toBeTruthy();
  });

  it("never writes a shape token or the flat panel shadows: chamfer, radius, rules and hairline panels stay the ledger's", () => {
    const keys = Object.keys(deriveTokens(arctic));
    expect(keys.filter((k) => /radius|chamfer|rule|--shadow-panel|--shadow-glow/.test(k))).toEqual([]);
  });

  it("copies the learner's colours through untouched", () => {
    const t = deriveTokens(arctic, { accent: "#ffee00", text: "#445566" });
    expect(t["--color-accent"]).toBe("255 238 0");
    expect(t["--color-ink"]).toBe("68 85 102");
  });

  it("ignores invalid override text instead of throwing", () => {
    expect(effectiveColors(arctic, { accent: "not-a-colour" }).accent).toBe(arctic.colors.accent);
    expect(() => deriveTokens(arctic, { accent: "" , text: "#12" })).not.toThrow();
  });

  it("fonts: the ledger's own faces emit nothing; a different face resolves; scale, weights and code size clamp; unknown ids are ignored", () => {
    expect(deriveTokens(arctic, undefined, { heading: "instrument-serif", body: "inter", code: "jetbrains-mono" })["--font-heading"]).toBeUndefined();
    const t = deriveTokens(arctic, undefined, { heading: "system-sans", body: "system-serif", code: "system-mono", headingWeight: 640, bodyWeight: 4000, codeWeight: 500, bodyScale: 3, codeSizePx: 2 });
    expect(t["--font-heading"]).toContain("system-ui");
    expect(t["--font-code"]).toContain("ui-monospace");
    expect(t["--font-weight-heading"]).toBe("600");
    expect(t["--font-weight-body"]).toBe("900");
    expect(t["--font-weight-code"]).toBe("500");
    expect(t["--font-scale"]).toBe("1.2");
    expect(t["--code-size"]).toBe("12px");
    expect(deriveTokens(arctic, undefined, { heading: "no-such-font" })["--font-heading"]).toBeUndefined();
    expect(deriveTokens(arctic, undefined, { heading: "x" }, (id) => (id === "x" ? '"X Font", serif' : undefined))["--font-heading"]).toBe('"X Font", serif');
  });

  it("Original plus a font choice emits only font tokens (colours stay with site.css)", () => {
    const t = deriveTokens(originalDefinition("dark"), undefined, { heading: "system-sans" });
    expect(Object.keys(t)).toEqual(["--font-heading"]);
  });

  it("Original plus a colour edit derives from the variant", () => {
    const t = deriveTokens(originalDefinition("light"), { accent: "#aa0000" });
    expect(t["--color-accent"]).toBe("170 0 0");
    expect(t["--color-surface"]).toBe("246 242 234");
  });

  it("deriveFullTokens derives Original too (for scoped previews)", () => {
    expect(deriveFullTokens(originalDefinition("dark"))["--color-accent"]).toBe("255 111 49");
  });
});

describe("states are coherent for any colour input", () => {
  // Derived values (faint text, muted accent, status colours, focus, chart colours, on-accent) must stay readable against the derived
  // surface ramp whatever the learner picked for accent, secondary, borders and editor colours. Only the learner's own picks may fail.
  it("200 random themes: derived text colours pass AA on every surface; focus and charts pass 3:1", () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const def = randomTheme(seed);
      const p = derivePalette(def);
      const ramp = [p.bg, p.raised, p.overlay, p.soft];
      for (const c of ramp) {
        if (contrastRatio(p.inkFaint, c) < AA_TEXT) bad.push(`${seed} faint`);
        if (contrastRatio(p.accentMuted, c) < AA_TEXT) bad.push(`${seed} accentMuted`);
        for (const k of ["success", "warn", "danger", "info"] as const) if (contrastRatio(p[k], c) < AA_TEXT) bad.push(`${seed} ${k}`);
        if (contrastRatio(p.focus, c) < 3) bad.push(`${seed} focus`);
      }
      if (contrastRatio(p.onAccent, p.accent) < AA_TEXT) bad.push(`${seed} on-accent`);
      if (contrastRatio(p.onCta, p.cta) < AA_TEXT) bad.push(`${seed} on-cta`);
      for (const s of p.chart.series) if (contrastRatio(s, p.raised) < 3 || contrastRatio(s, p.bg) < 3) bad.push(`${seed} chart`);
    }
    expect(bad).toEqual([]);
  });

  it("the audit reports a deliberately unreadable theme (the test would catch a regression)", () => {
    const def = { ...arctic, colors: { ...arctic.colors, text: "#c8d5d3", textMuted: "#d5dedc", accent: "#9fe3d8" } };
    const failed = auditContrast(derivePalette(def)).filter((c) => !c.pass).map((c) => c.id);
    expect(failed).toContain("text/background");
    expect(failed).toContain("muted/surface");
    expect(failed).toContain("accent/background");
  });

  it("dark and light modes use different shadow strength", () => {
    expect(deriveTokens(arctic)["--shadow-soft"]).not.toEqual(deriveTokens(PRESETS.find((p) => p.id === "midnight")!)["--shadow-soft"]);
  });
});

describe("buildThemeCss", () => {
  it("builds one high-specificity rule with color-scheme, and themed extras", () => {
    const css = buildThemeCss(deriveTokens(arctic), "light");
    expect(css.startsWith("html:root:root{color-scheme:light;")).toBe(true);
    expect(css).toContain("--color-accent:26 102 120");
    expect(css).toContain("::selection");
    expect(css).toContain("accent-color");
  });
  it("is empty for an empty map and emits no selection rule for font-only maps", () => {
    expect(buildThemeCss({})).toBe("");
    const css = buildThemeCss(deriveTokens(originalDefinition("dark"), undefined, { heading: "system-sans", headingWeight: 600 }), "dark");
    expect(css).toContain("--font-heading");
    expect(css).not.toContain("::selection");
    expect(css).not.toContain("color-scheme");
    expect(css).toContain("font-weight:var(--font-weight-heading)");
  });
  it("refuses keys and values that could break out of the rule", () => {
    const css = buildThemeCss({ "--ok": "1 2 3", "--bad;x": "1", "--evil": "red;} body{display:none", "--lt": "<style>" }, "dark");
    expect(css).toContain("--ok:1 2 3");
    expect(css).not.toContain("evil");
    expect(css).not.toContain("--lt");
    expect(css).not.toContain("--bad");
  });
  it("accepts parseHex-valid colours only through derive (sanity)", () => {
    expect(parseHex("#63d6c2")).toEqual([99, 214, 194]);
  });
});
