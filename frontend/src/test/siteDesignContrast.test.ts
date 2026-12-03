// Phase 4B design system: WCAG 2.x AA contrast for every text and UI token pair, in dark and light, computed from the CSS variables
// in src/site/site.css (so a changed token fails here, not in a reviewer's eyes). Text pairs need 4.5:1, UI components and
// graphical objects need 3:1 (WCAG 1.4.3 and 1.4.11).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// @ts-expect-error the Tailwind config is plain JavaScript and has no type declarations
import tailwind from "../../tailwind.config.js";

const css = readFileSync(join(__dirname, "..", "site", "site.css"), "utf8");

/** The opacity the Tailwind -dim classes paint (tailwind.config.js), so the tint test follows the real value. */
function dimAlpha(token: string): number {
  const colors = (tailwind.theme!.extend as { colors: Record<string, { dim?: string }> }).colors;
  const name = token.replace("--color-", "");
  const v = colors[name]?.dim;
  const m = v?.match(/\/\s*([\d.]+)\)$/);
  if (!m) throw new Error(`no dim colour for ${name}`);
  return Number(m[1]);
}

type RGB = [number, number, number];
type Theme = "light" | "dark";

/** The declarations of the first rule whose selector starts with `selector`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("\n}", open);
  return css.slice(open + 1, close);
}

function vars(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block(selector).matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].replace(/\/\*.*?\*\//g, "").trim();
  return out;
}

const THEMES: Record<Theme, Record<string, string>> = { light: vars(":root,\nhtml.light"), dark: vars("html.dark") };

function parse(value: string): { rgb: RGB; alpha: number } {
  const triple = value.match(/^(\d+) (\d+) (\d+)$/);
  if (triple) return { rgb: [Number(triple[1]), Number(triple[2]), Number(triple[3])], alpha: 1 };
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (rgba) return { rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])], alpha: Number(rgba[4]) };
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return { rgb: [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as RGB, alpha: 1 };
  throw new Error(`cannot parse colour "${value}"`);
}

/** Composite a colour with alpha over an opaque background. */
function over(fg: { rgb: RGB; alpha: number }, bg: RGB): RGB {
  return fg.rgb.map((c, i) => Math.round(c * fg.alpha + bg[i] * (1 - fg.alpha))) as RGB;
}

function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function colour(theme: Theme, name: string, surface?: RGB): RGB {
  const v = THEMES[theme][name];
  if (v === undefined) throw new Error(`${theme} has no ${name}`);
  const p = parse(v);
  return p.alpha < 1 ? over(p, surface ?? colour(theme, "--color-surface")) : p.rgb;
}

/** A token at a given opacity over a surface: what bg-success-dim, bg-accent/14 and friends paint. */
function tint(theme: Theme, name: string, alpha: number, surface: RGB): RGB {
  return over({ rgb: colour(theme, name), alpha }, surface);
}

const SURFACES = ["--color-surface", "--color-surface-raised", "--color-surface-overlay", "--color-surface-soft"] as const;

describe.each(["dark", "light"] as const)("%s theme contrast", (theme) => {
  const surfaces = SURFACES.map((s) => [s, colour(theme, s)] as const);

  describe("text, 4.5:1", () => {
    const TEXT = ["--color-ink", "--color-ink-muted", "--color-ink-faint", "--color-accent", "--color-accent-muted", "--color-secondary", "--color-steel", "--color-success", "--color-warn", "--color-danger", "--color-info"];
    for (const t of TEXT) {
      for (const [sName, s] of surfaces) {
        it(`${t} on ${sName}`, () => {
          expect(contrast(colour(theme, t), s)).toBeGreaterThanOrEqual(4.5);
        });
      }
    }

    // Tinted fills: bg-*-dim with text-* (Badge, Difficulty, status notes) sits on the page, a raised panel or a menu. (Not on the
    // soft hover surface: put a badge on a hovered row and use the neutral tone.)
    for (const t of ["--color-accent", "--color-secondary", "--color-success", "--color-warn", "--color-danger", "--color-info"]) {
      for (const sName of ["--color-surface", "--color-surface-raised", "--color-surface-overlay"] as const) {
        it(`${t} on its -dim tint over ${sName}`, () => {
          const s = colour(theme, sName);
          expect(contrast(colour(theme, t), tint(theme, t, dimAlpha(t), s))).toBeGreaterThanOrEqual(4.5);
        });
      }
    }

    // Filled status and accent surfaces use --color-on-accent for their label.
    for (const fill of ["--color-accent", "--color-success", "--color-warn", "--color-danger", "--color-info"]) {
      it(`--color-on-accent on a filled ${fill}`, () => {
        expect(contrast(colour(theme, "--color-on-accent"), colour(theme, fill))).toBeGreaterThanOrEqual(4.5);
      });
    }

    // The primary button is bone on charcoal (charcoal on paper): bg-ink, text-surface. Its hover is ink at 85%.
    it("primary button: surface text on ink, and on ink at 85%", () => {
      const ink = colour(theme, "--color-ink");
      const surface = colour(theme, "--color-surface");
      expect(contrast(surface, ink)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(surface, tint(theme, "--color-ink", 0.85, surface))).toBeGreaterThanOrEqual(4.5);
    });

    // Chart text.
    it("chart ticks on the raised surface and the tooltip", () => {
      expect(contrast(colour(theme, "--chart-tick"), colour(theme, "--color-surface-raised"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colour(theme, "--chart-tick"), colour(theme, "--color-surface"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colour(theme, "--color-ink"), colour(theme, "--chart-tooltip-bg"))).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe("UI components and graphics, 3:1", () => {
    it.each(surfaces)("the focus ring (ink) on %s", (_n, s) => {
      expect(contrast(colour(theme, "--color-ink"), s)).toBeGreaterThanOrEqual(3);
    });
    it.each(surfaces)("the control edge (--color-border-strong) on %s", (_n, s) => {
      expect(contrast(colour(theme, "--color-border-strong", s), s)).toBeGreaterThanOrEqual(3);
    });
    for (const t of ["--color-accent", "--color-steel", "--color-secondary", "--color-mark", "--color-mark-ember"]) {
      it.each(surfaces)(`${t} on %s`, (_n, s) => {
        expect(contrast(colour(theme, t), s)).toBeGreaterThanOrEqual(3);
      });
    }
    // The heat ramp: levels 1 to 4 are drawn on the page or a raised panel. Level 0 means "nothing yet" and is drawn by the outline
    // and the length, never by hue alone.
    for (const level of [1, 2, 3, 4]) {
      for (const s of ["--color-surface", "--color-surface-raised"] as const) {
        it(`--heat-${level} on ${s}`, () => {
          expect(contrast(colour(theme, `--heat-${level}`), colour(theme, s))).toBeGreaterThanOrEqual(3);
        });
      }
    }
    it("--color-hot (the hot end of the ramp) on the page and a raised panel", () => {
      expect(contrast(colour(theme, "--color-hot"), colour(theme, "--color-surface"))).toBeGreaterThanOrEqual(3);
      expect(contrast(colour(theme, "--color-hot"), colour(theme, "--color-surface-raised"))).toBeGreaterThanOrEqual(3);
    });
    it("chart series on the raised surface", () => {
      for (const c of ["--chart-bar-accent", "--chart-bar-success"]) {
        expect(contrast(colour(theme, c), colour(theme, "--color-surface-raised"))).toBeGreaterThanOrEqual(3);
      }
    });
  });

  describe("the ramp is ordered", () => {
    it("heat 1 to 4 are four different colours, and level 0 is not any of them", () => {
      const levels = [0, 1, 2, 3, 4].map((l) => THEMES[theme][`--heat-${l}`]);
      expect(new Set(levels).size).toBe(5);
    });
    it("the ramp ends match the named tokens (steel, ember, hot)", () => {
      expect(THEMES[theme]["--heat-2"]).toBe(THEMES[theme]["--color-steel"]);
      expect(THEMES[theme]["--heat-3"]).toBe(THEMES[theme]["--color-accent"]);
      expect(THEMES[theme]["--heat-4"]).toBe(THEMES[theme]["--color-hot"]);
    });
  });
});

describe("the two themes define the same tokens", () => {
  it("every colour token in one theme exists in the other", () => {
    expect(Object.keys(THEMES.dark).sort()).toEqual(Object.keys(THEMES.light).sort());
  });
});

describe("the contrast helper itself", () => {
  it("matches the WCAG reference values", () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 1);
    expect(contrast([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5);
  });
});
