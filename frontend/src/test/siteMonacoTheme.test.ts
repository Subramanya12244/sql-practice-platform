// Phase 4B (agent Q): the Monaco editor theme uses the charcoal / bone / ember palette, keeps every text colour readable on its own
// editor background (WCAG AA, 4.5:1), carries no ember (ember means earned, never syntax) and no leftover navy or teal.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORGE_EDITOR_OPTIONS, FORGE_PALETTE, FORGE_THEMES, defineForgeThemes, studioThemeData } from "../site/lib/monacoTheme";
import { ORIGINAL_VARIANTS, PRESETS } from "../site/lib/theme/presets";
import type { ThemeColors, ThemeMode } from "../site/lib/theme/types";

const lum = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// defineForgeThemes registers once per page, so register once here and inspect the calls.
const defineTheme = vi.fn();
defineForgeThemes({ editor: { defineTheme } } as never);

describe("forge Monaco theme", () => {
  for (const mode of ["dark", "light"] as const) {
    const p = FORGE_PALETTE[mode];
    it(`${mode}: every text colour is AA on the editor background and on the highlighted line`, () => {
      for (const k of ["foreground", "lineNumber", "lineNumberActive", "keyword", "string", "number", "comment", "predefined", "operator"] as const) {
        expect(ratio(p[k], p.background), `${mode} ${k} on background`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p[k], p.lineHighlight), `${mode} ${k} on line highlight`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it("dark uses the page charcoal and bone, paper uses the raised paper tone and charcoal ink", () => {
    expect(FORGE_PALETTE.dark.background).toBe("#11100f"); // --color-surface 17 16 15
    expect(FORGE_PALETTE.dark.foreground).toBe("#eee8dc"); // --color-ink 238 232 220
    expect(FORGE_PALETTE.light.background).toBe("#fcfaf5"); // --color-surface-raised 252 250 245
    expect(FORGE_PALETTE.light.foreground).toBe("#1c1916"); // --color-ink 28 25 22
  });

  it("registers both themes, no ember, no navy, no teal", () => {
    const names = defineTheme.mock.calls.map((c) => c[0]);
    expect(names).toEqual([FORGE_THEMES.dark, FORGE_THEMES.light]);
    const dump = JSON.stringify(defineTheme.mock.calls).toLowerCase();
    for (const old of ["0b1120", "2dd4bf", "0f766e", "a78bfa", "6d28d9", "ffffff", "ff6f31", "be3a08"]) expect(dump, old).not.toContain(old);
  });

  it("keywords are bold and comments italic, so weight carries meaning as well as hue", () => {
    const rules = defineTheme.mock.calls[0][1].rules as { token: string; fontStyle?: string }[];
    expect(rules.find((r) => r.token === "keyword")?.fontStyle).toBe("bold");
    expect(rules.find((r) => r.token === "comment")?.fontStyle).toBe("italic");
  });

  it("nothing animates while typing: solid caret, no smooth caret, no smooth scroll", () => {
    expect(FORGE_EDITOR_OPTIONS.cursorBlinking).toBe("solid");
    expect(FORGE_EDITOR_OPTIONS.cursorSmoothCaretAnimation).toBe("off");
    expect(FORGE_EDITOR_OPTIONS.smoothScrolling).toBe(false);
  });

  it("the SQL editor spreads the forge options AFTER its own keys, so they win (the caret and scroll stay still)", () => {
    const src = readFileSync(join(__dirname, "..", "components", "SqlEditor.tsx"), "utf8");
    expect(src.lastIndexOf("...(themes ? FORGE_EDITOR_OPTIONS")).toBeGreaterThan(src.indexOf('cursorSmoothCaretAnimation: "on"'));
    expect(src.lastIndexOf("...(themes ? FORGE_EDITOR_OPTIONS")).toBeGreaterThan(src.indexOf("smoothScrolling: true"));
    const code = readFileSync(join(__dirname, "..", "site", "components", "CodeEditor.tsx"), "utf8");
    expect(code.lastIndexOf("...FORGE_EDITOR_OPTIONS")).toBeGreaterThan(code.indexOf("matchBrackets"));
    expect(code).not.toContain('cursorSmoothCaretAnimation: "on"');
  });
});

// A-05: bracket-pair and bracket-match colours come from the theme, not Monaco's default gold / orchid / blue.
const LEVELS = ["editorBracketHighlight.foreground1", "editorBracketHighlight.foreground2", "editorBracketHighlight.foreground3"] as const;
function expectReadableBrackets(colors: Record<string, string>, label: string) {
  const bg = colors["editor.background"];
  const line = colors["editor.lineHighlightBackground"];
  for (const k of [...LEVELS, "editorBracketHighlight.unexpectedBracket.foreground"]) {
    const c = colors[k];
    expect(c, `${label} ${k}`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(c, bg), `${label} ${k} on background`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c, line), `${label} ${k} on line highlight`).toBeGreaterThanOrEqual(4.5);
  }
  // The three nesting levels must be told apart, so no two are the same colour.
  expect(new Set(LEVELS.map((k) => colors[k].toLowerCase())).size, `${label} distinct levels`).toBe(3);
  // Monaco cycles through the non-transparent levels only: 4-6 are cleared so the cycle stays within the palette.
  for (const n of [4, 5, 6]) expect(colors[`editorBracketHighlight.foreground${n}`]).toBe("#00000000");
  // The matching pair: a border of 3:1 (a UI cue, WCAG 1.4.11) and a translucent wash.
  expect(ratio(colors["editorBracketMatch.border"], bg), `${label} match border`).toBeGreaterThanOrEqual(3);
  expect(colors["editorBracketMatch.background"]).toMatch(/^#[0-9a-f]{8}$/i);
}

describe("bracket colours (A-05)", () => {
  it("forge dark and paper set every bracket key, readable and in the palette", () => {
    for (const [i, mode] of (["dark", "light"] as const).entries()) {
      const colors = defineTheme.mock.calls[i][1].colors as Record<string, string>;
      expectReadableBrackets(colors, `forge ${mode}`);
      // No Monaco defaults (gold ffd700, orchid da70d6, blue 179fff / 0431fa / 319331 / 7b3814) and no ember.
      const dump = JSON.stringify(colors).toLowerCase();
      for (const d of ["ffd700", "da70d6", "179fff", "0431fa", "319331", "7b3814", "ff6f31", "be3a08"]) expect(dump, d).not.toContain(d);
    }
  });

  const studio: [string, ThemeColors, ThemeMode][] = [
    ...PRESETS.map((p) => [p.id, p.colors, p.mode] as [string, ThemeColors, ThemeMode]),
    ["original-light", ORIGINAL_VARIANTS.light, "light"],
    // A learner's low-contrast choice: the derived bracket colours still reach the floor.
    ["muddy-dark", { ...ORIGINAL_VARIANTS.dark, editorBackground: "#333333", editorForeground: "#888888", editorKeyword: "#555566", editorString: "#665544", editorNumber: "#556655", editorComment: "#4a4a4a" }, "dark"],
    ["muddy-light", { ...ORIGINAL_VARIANTS.light, editorBackground: "#dddddd", editorForeground: "#999999", editorKeyword: "#aaaacc", editorString: "#ccbbaa", editorNumber: "#aaccaa", editorComment: "#bbbbbb" }, "light"],
  ];
  it.each(studio)("Studio theme %s: bracket colours derived from its own editor colours and readable", (id, colors, mode) => {
    expectReadableBrackets(studioThemeData(colors, mode).colors as Record<string, string>, id);
  });
});
