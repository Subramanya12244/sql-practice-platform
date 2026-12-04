// Phase 4B design system: the structural promises of the tokens, shapes and fonts (radius 0 to 2 px, the chamfer, rule weights,
// self-hosted fonts with size-adjusted fallbacks and no render-blocking request, no looping motion). Colour contrast is in
// siteDesignContrast.test.ts.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error the Tailwind config is plain JavaScript and has no type declarations
import tailwind from "../../tailwind.config.js";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const siteCss = read("src/site/site.css");
const fontsCss = read("src/site/styles/fonts.css");
const ledgerCss = read("src/site/styles/ledger.css");

describe("shape: radius 0 to 2 px", () => {
  it("every radius token in site.css is at most 2 px", () => {
    const radii = [...siteCss.matchAll(/--radius[\w-]*:\s*([\d.]+)px;/g)].map((m) => Number(m[1]));
    expect(radii.length).toBeGreaterThanOrEqual(9);
    for (const r of radii) expect(r).toBeLessThanOrEqual(2);
  });

  it("the Tailwind radius keys read those tokens, with Tailwind's own sizes as fallback so the local workspace is unchanged", () => {
    const r = tailwind.theme.extend.borderRadius as Record<string, string>;
    for (const key of ["sm", "DEFAULT", "md", "lg", "xl", "2xl", "3xl", "card", "control"]) {
      expect(r[key], key).toMatch(/^var\(--radius[\w-]*, [\d.]+(rem|px)\)$/);
    }
    expect(r.xl).toBe("var(--radius-xl, 0.75rem)");
    expect(r.full).toBeUndefined(); // rounded-full stays a true circle (status dots, radio buttons)
  });

  it("site.css and ledger.css set no radius above 2 px (circles for the completion burst excepted)", () => {
    for (const [name, css] of [["site.css", siteCss], ["ledger.css", ledgerCss]] as const) {
      for (const m of css.matchAll(/border-radius:\s*([^;}]+)[;}]/g)) {
        const v = m[1].trim();
        if (v === "9999px" || v === "inherit" || /^var\(/.test(v) || v === "0") continue;
        for (const n of v.matchAll(/([\d.]+)(px|rem)/g)) expect(Number(n[1]) * (n[2] === "rem" ? 16 : 1), `${name}: ${m[0]}`).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe("the chamfer and the rule weights", () => {
  it("four corner classes, each a polygon that cuts exactly one corner by --c", () => {
    for (const cls of [".chamfer", ".chamfer-tl", ".chamfer-br", ".chamfer-bl"]) {
      const m = ledgerCss.match(new RegExp(`\\${cls} \\{\\s*clip-path: polygon\\(([^;]+)\\);`));
      expect(m, cls).not.toBeNull();
      const points = m![1].split(/,(?![^(]*\))/); // split on commas outside calc()
      expect(points, cls).toHaveLength(5); // a pentagon: a square with one corner cut
      expect(m![1].match(/var\(--c\)/g)!.length, cls).toBe(2);
    }
  });

  it("a focused chamfered element drops its clip so the focus ring is never cut off", () => {
    expect(ledgerCss).toMatch(/:is\(\.chamfer, \.chamfer-tl, \.chamfer-br, \.chamfer-bl\):is\(:focus-visible, :has\(:focus-visible\)\) \{\s*clip-path: none;/);
  });

  it("the diagonal edge exists for all four corners", () => {
    for (const dir of ["to top right", "to top left", "to bottom right", "to bottom left"]) expect(ledgerCss).toContain(`linear-gradient(${dir}`);
  });

  it("rule weights: 3 px heavy, 1 px row", () => {
    expect(siteCss).toMatch(/--rule-heavy: 3px;/);
    expect(siteCss).toMatch(/--rule-row: 1px;/);
    expect(ledgerCss).toMatch(/\.rule-heavy \{[^}]*var\(--rule-heavy, 3px\)/);
    expect(ledgerCss).toMatch(/\.rule-row \{[^}]*var\(--rule-row, 1px\)/);
  });

  it("nothing glows: the glow and panel shadow tokens are none in both themes", () => {
    expect([...siteCss.matchAll(/--shadow-glow: ([^;]+);/g)].map((m) => m[1].split(" ")[0])).toEqual(["none", "none"]);
    expect([...siteCss.matchAll(/--shadow-panel: ([^;]+);/g)].map((m) => m[1])).toEqual(["none", "none"]);
  });
});

describe("fonts: self-hosted, size-adjusted, one preload, no render-blocking request", () => {
  const faces = [...fontsCss.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => m[1]);
  const family = (f: string) => f.match(/font-family: "([^"]+)"/)![1];

  it("three web faces, each swap, each from a file that exists, a Latin subset, within the size budget", () => {
    const web = faces.filter((f) => /url\(/.test(f));
    expect(web.map(family).sort()).toEqual(["Inter", "Instrument Serif", "JetBrains Mono"].sort());
    let total = 0;
    for (const f of web) {
      expect(f).toMatch(/font-display: swap;/);
      expect(f).toMatch(/unicode-range: U\+0000-00FF/);
      const file = f.match(/url\("\.\.\/fonts\/([^"]+)"\)/)![1];
      const path = join(root, "src/site/fonts", file);
      expect(existsSync(path), file).toBe(true);
      total += statSync(path).size;
    }
    // Google served 48 KB of Inter and 31 KB of JetBrains Mono for the same weights, plus a render-blocking stylesheet.
    expect(total).toBeLessThanOrEqual(80 * 1024);
    expect(statSync(join(root, "src/site/fonts/instrument-serif-latin-400.woff2")).size).toBeLessThanOrEqual(16 * 1024); // the one preloaded file
  });

  it("every web face has a size-adjusted local fallback with ascent, descent and line-gap overrides (so the swap moves no line)", () => {
    for (const name of ["Inter", "JetBrains Mono", "Instrument Serif"]) {
      const fb = faces.find((f) => family(f) === `${name} Fallback`);
      expect(fb, name).toBeDefined();
      expect(fb).toMatch(/src: local\(/);
      const sa = Number(fb!.match(/size-adjust: ([\d.]+)%/)![1]);
      expect(sa).toBeGreaterThan(75);
      expect(sa).toBeLessThan(115);
      for (const o of ["ascent-override", "descent-override", "line-gap-override"]) expect(fb, `${name} ${o}`).toContain(`${o}:`);
    }
  });

  it("Tailwind and site.css put the fallback second in every stack", () => {
    const f = tailwind.theme.extend.fontFamily as Record<string, string[]>;
    // Theme Studio: each Tailwind family reads the Studio variable and falls back to the same stack, fallback face second.
    expect(f.sans[0]).toMatch(/^var\(--font-body, "Inter", "Inter Fallback"/);
    expect(f.mono[0]).toMatch(/^var\(--font-code, "JetBrains Mono", "JetBrains Mono Fallback"/);
    expect(f.display[0]).toMatch(/^var\(--font-body, "Inter", "Inter Fallback"/); // font-display stays the UI heading face; the serif is font-serif
    expect(f.serif[0]).toMatch(/^var\(--font-heading, "Instrument Serif", "Instrument Serif Fallback"/);
    expect(siteCss).toMatch(/--font-serif: "Instrument Serif", "Instrument Serif Fallback"/);
    expect(siteCss).toMatch(/body \{\s*font-family: var\(--font-body\);/);
  });

  it("the serif sizes are one weight, never synthesised bold, never tighter than the serif can take", () => {
    expect(siteCss).toMatch(/html \.text-display,\s*html \.text-h1 \{[^}]*font-weight: 400;[^}]*font-synthesis-weight: none;/);
  });

  it("the public page loads no Google Fonts and preloads exactly one font file (the display serif)", () => {
    const html = read("site.html");
    expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    const preloads = [...html.matchAll(/<link rel="preload"[^>]*>/g)].map((m) => m[0]);
    expect(preloads).toHaveLength(1);
    expect(preloads[0]).toContain("instrument-serif-latin-400.woff2");
    expect(preloads[0]).toContain('as="font"');
    expect(preloads[0]).toContain("crossorigin");
    expect(read("scripts/build-site.mjs")).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  });

  it("the Instrument Serif licence ships with the font", () => {
    expect(read("src/site/fonts/INSTRUMENT-SERIF-OFL.txt")).toContain("SIL Open Font License");
  });
});

describe("motion: the design system adds none that loops, and reduced motion removes what it adds", () => {
  it("fonts.css and ledger.css have no @keyframes and no infinite animation", () => {
    for (const css of [fontsCss, ledgerCss]) {
      expect(css).not.toMatch(/@keyframes/);
      expect(css).not.toMatch(/infinite/);
    }
  });
  it("the heat fill transition is off under reduced motion (system and in-app switch)", () => {
    expect(ledgerCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.heat-bar\[data-settled="true"\] \.heat-bar__fill \{ transition: none; \}/);
    expect(ledgerCss).toMatch(/:root\[data-df-motion="reduce"\] \.heat-bar\[data-settled="true"\] \.heat-bar__fill/);
  });
  it("the hero banner is flat now (no gradient, no pan)", () => {
    const hero = siteCss.match(/\.hero-gradient \{[^}]*\}/)![0];
    expect(hero).not.toMatch(/gradient\(/);
    expect(siteCss).not.toMatch(/--bg-glow-1: rgba?\(\d/);
  });
});

describe("the logo mark is recoloured through tokens, with a one-line revert", () => {
  const brandMark = read("src/components/BrandMark.tsx");
  it("both themes define the mark tokens, the brand blue tokens are untouched", () => {
    expect([...siteCss.matchAll(/--color-mark: ([\d ]+);/g)].map((m) => m[1])).toEqual(["28 25 22", "238 232 220"]); // charcoal on paper, bone on charcoal
    expect(siteCss.match(/--color-mark-ember: [\d ]+;/g)).toHaveLength(2);
    expect(siteCss.match(/--color-brand: [\d ]+;/g)).toHaveLength(2);
  });
  it("the component reads the tokens and keeps one switch to restore the blue mark", () => {
    expect(brandMark).toContain("const USE_BRAND_BLUE = false;");
    expect(brandMark).toContain("fill-mark forced-colors:fill-current");
    expect(brandMark).toContain("fill-mark-ember forced-colors:fill-current");
    expect(brandMark).toContain("fill-brand forced-colors:fill-current"); // the revert target still exists
    const colors = tailwind.theme.extend.colors;
    expect(colors.mark.DEFAULT).toContain("--color-mark");
    expect(colors.mark.ember).toContain("--color-mark-ember");
  });
});
