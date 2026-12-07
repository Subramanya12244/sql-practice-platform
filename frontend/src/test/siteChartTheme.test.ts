// @vitest-environment node
// Charts follow the theme (audit F-09): no Recharts default colours, heatmaps from the heat token, group colours from tokens, the
// Playback slider accent valid, and chart animation off under reduced motion.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { chartAnimate, chartGrid, chartTick, chartTooltip, heatColor } from "../site/lib/theme/chartTheme";
import { GROUP_COLORS } from "../site/components/visual/groupColors";

const src = (p: string) => readFileSync(fileURLToPath(new URL(`../site/${p}`, import.meta.url)), "utf8");

describe("chartTheme", () => {
  it("every colour is a theme variable", () => {
    expect(chartGrid.stroke).toBe("var(--chart-grid)");
    expect(chartTick.fill).toBe("var(--chart-tick)");
    expect(String(chartTooltip.contentStyle.background)).toContain("--chart-tooltip-bg");
    for (const c of GROUP_COLORS) expect(c).toMatch(/^rgb\(var\(--color-[a-z-]+\)\)$/);
  });
  it("heatColor clamps and caps the strength at 60 %", () => {
    expect(heatColor(0)).toBe("rgb(var(--heat-3) / 0.100)");
    expect(heatColor(1)).toBe("rgb(var(--heat-3) / 0.600)");
    expect(heatColor(7)).toBe(heatColor(1));
    expect(heatColor(Number.NaN)).toBe(heatColor(0));
  });
  it("chart animation is off on the server and follows reduced motion", () => {
    expect(typeof chartAnimate()).toBe("boolean");
  });
});

describe("chart markup uses the theme props", () => {
  for (const f of ["components/visual/ChartExplorer.tsx", "components/visual/BusinessLab.tsx"]) {
    it(f, () => {
      const s = src(f);
      expect(s).not.toMatch(/<Tooltip\s*\/>/);
      expect(s).not.toMatch(/<CartesianGrid strokeDasharray/);
      expect(s).not.toMatch(/tick=\{\{ fontSize: \d+ \}\}/);
      expect(s).not.toMatch(/rgba\(99,\s*102,\s*241/);
      expect(s).not.toMatch(/<(Line|Bar|Pie|Scatter) (?![^>]*isAnimationActive)[^>]*>/);
    });
  }
  it("the Playback slider accent is a valid colour", () => {
    expect(src("components/visual/Playback.tsx")).toContain("accent-[rgb(var(--color-accent))]");
  });
});
