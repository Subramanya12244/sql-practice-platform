// @vitest-environment node
// Every built-in preset is audited from its data: WCAG AA for text, muted and faint text, accent as text, text on filled accent,
// primary-button and status fills, code colours, status colours as text, focus ring and chart colours. Fails on a palette regression.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditContrast, derivePalette, deriveTokens } from "../site/lib/theme/derive";
import { contrastHex, formatRatio, normalizeHex, parseHex, toTriple } from "../site/lib/theme/contrast";
import { ARCTIC, ORIGINAL_VARIANTS, PRESETS, PRESET_IDS, originalDefinition } from "../site/lib/theme/presets";
import type { ThemeColors } from "../site/lib/theme/types";

const css = readFileSync(join(__dirname, "..", "site", "site.css"), "utf8");

describe("preset catalogue", () => {
  it("has Original plus six built-ins with the contract ids", () => {
    expect(PRESET_IDS).toEqual(["original", "arctic-light", "ocean-dark", "forest-technical", "minimal-light", "midnight", "forge-ember"]);
    for (const p of PRESETS) expect(p.builtIn).toBe(true);
  });

  it("every colour is a valid lower-case #rrggbb", () => {
    for (const p of PRESETS) {
      const sets: ThemeColors[] = p.variants ? [p.variants.dark, p.variants.light] : [p.colors];
      for (const colors of sets) for (const [k, v] of Object.entries(colors)) expect(v, `${p.id}.${k}`).toBe(normalizeHex(v));
    }
  });

  it("Arctic Light uses the exact owner palette", () => {
    expect(ARCTIC).toEqual({ deepPetrol: "#153c4a", oceanTeal: "#247d91", signalMint: "#63d6c2", paleIce: "#dcefeb", cloud: "#f4f8f7" });
    const a = PRESETS.find((p) => p.id === "arctic-light")!;
    expect(a.mode).toBe("light");
    expect(a.colors.background).toBe("#f4f8f7");
    expect(a.colors.text).toBe("#153c4a");
    expect(a.colors.primary).toBe("#247d91");
    expect(a.highlight).toBe("#63d6c2");
    expect(a.ramp?.soft).toBe("#dcefeb");
    expect(a.colors.surface).toBe("#ffffff");
    // Signal Mint is a highlight: it is never a text colour.
    for (const k of ["text", "textMuted", "accent", "secondary", "editorForeground", "editorKeyword", "editorString", "editorNumber", "editorComment"] as const) expect(a.colors[k]).not.toBe("#63d6c2");
  });

  it("forge-ember is orange on warm charcoal", () => {
    const f = PRESETS.find((p) => p.id === "forge-ember")!;
    expect(f.colors.primary).toBe("#ff7a2f");
    const bg = parseHex(f.colors.background)!;
    expect(bg[0]).toBeGreaterThan(bg[2]); // warm: red above blue
    expect(Math.max(...bg)).toBeLessThan(40);
  });
});

describe("WCAG AA, computed from the preset data", () => {
  const targets = PRESETS.flatMap((p) => (p.variants ? [{ name: `${p.id}/dark`, def: originalDefinition("dark") }, { name: `${p.id}/light`, def: originalDefinition("light") }] : [{ name: p.id, def: p }]));
  for (const { name, def } of targets) {
    it(`${name}: every audited pair passes`, () => {
      const checks = auditContrast(derivePalette(def));
      const failures = checks.filter((c) => !c.pass).map((c) => `${c.label} ${formatRatio(c.ratio)} < ${c.min}`);
      expect(failures).toEqual([]);
    });
    it(`${name}: the learner's own colours are used as chosen (never altered)`, () => {
      const p = derivePalette(def);
      const c = def.colors;
      expect(p.ink).toEqual(parseHex(c.text));
      expect(p.inkMuted).toEqual(parseHex(c.textMuted));
      expect(p.accent).toEqual(parseHex(c.accent));
      expect(p.secondary).toEqual(parseHex(c.secondary));
      expect(p.bg).toEqual(parseHex(c.background));
      expect(p.code.bg).toEqual(parseHex(c.editorBackground));
    });
  }

  it("new presets draw borders at least 1.3:1 against their surface (Original ships at about 1.2)", () => {
    for (const p of PRESETS.filter((x) => !x.variants)) expect(contrastHex(p.colors.border, p.colors.surface), p.id).toBeGreaterThanOrEqual(1.3);
  });

  it("headline ratios are what the docs say", () => {
    // text on background, per preset (documented in docs/DATAFORGE_DESIGN_SYSTEM.md)
    for (const p of PRESETS.filter((x) => !x.variants)) expect(contrastHex(p.colors.text, p.colors.background), p.id).toBeGreaterThanOrEqual(7);
  });
});

describe("Original matches site.css exactly", () => {
  const block = (sel: RegExp) => {
    const m = sel.exec(css);
    if (!m) throw new Error("block not found");
    return m[1];
  };
  const light = block(/:root,\s*html\.light \{([^}]*)\}/);
  const dark = block(/html\.dark \{([^}]*)\}/);
  const get = (b: string, name: string) => new RegExp(`--${name}: ([^;]+);`).exec(b)?.[1].trim();
  const cases: [string, string, keyof ThemeColors][] = [
    ["color-surface", "background", "background"],
    ["color-surface-raised", "surface", "surface"],
    ["color-accent", "accent", "accent"],
    ["color-secondary", "secondary", "secondary"],
    ["color-ink", "text", "text"],
    ["color-ink-muted", "textMuted", "textMuted"],
  ];
  for (const [mode, b] of [["dark", dark], ["light", light]] as const) {
    for (const [cssName, , key] of cases) {
      it(`${mode} ${cssName}`, () => {
        const triple = get(b, cssName)!;
        expect(toTriple(parseHex(ORIGINAL_VARIANTS[mode][key])!), `${mode}.${key}`).toBe(triple);
      });
    }
  }
  it("deriveTokens(original) is the empty map", () => {
    expect(deriveTokens(originalDefinition("dark"))).toEqual({});
    expect(deriveTokens(originalDefinition("light"), {})).toEqual({});
  });
});
