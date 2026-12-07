/**
 * Recharts and heatmap colours from the theme tokens (audit F-09). Recharts falls back to fixed colours (a light grey grid, grey ticks, a
 * white tooltip) when none are given, so every chart passes these props. The values are CSS variables, so a theme switch restyles the
 * charts with no re-render. Tokens: site.css (Original) and lib/theme/derive.ts (every other preset) define --chart-grid,
 * --chart-tick, --chart-tooltip-bg, --chart-tooltip-border (full colours) and --heat-0..4 (RGB triplets).
 */
import type { CSSProperties } from "react";
import { getMotionConfig, useMotionConfig } from "../motion-studio/config";

/** `<CartesianGrid {...chartGrid} />` */
export const chartGrid = { strokeDasharray: "3 3", stroke: "var(--chart-grid)" } as const;

/** `<XAxis tick={chartTick} stroke={chartAxisStroke} />` */
export const chartTick = { fontSize: 10, fill: "var(--chart-tick)" } as const;
export const chartAxisStroke = "var(--chart-grid)";

/** `<Tooltip {...chartTooltip} />` */
export const chartTooltip: { contentStyle: CSSProperties; labelStyle: CSSProperties; itemStyle: CSSProperties; cursor: { fill: string; stroke: string } } = {
  contentStyle: { background: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: 2, color: "rgb(var(--color-ink))", fontSize: 12 },
  labelStyle: { color: "rgb(var(--color-ink))" },
  itemStyle: { color: "rgb(var(--color-ink-muted))" },
  cursor: { fill: "rgb(var(--color-ink) / 0.06)", stroke: "var(--chart-grid)" },
};

/**
 * Background of a heatmap cell for `t` in 0..1: the theme's hot heat colour (--heat-3) at 10 % to 60 % strength over the surface.
 * Capped at 60 % so the cell's ink text keeps 4.5:1 in the light and dark Original variants (checked: about 5.8:1 and 5.0:1 at full
 * strength). `t` outside 0..1 is clamped; NaN is the weakest step.
 */
export function heatColor(t: number): string {
  const x = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return `rgb(var(--heat-3) / ${(0.1 + 0.5 * x).toFixed(3)})`;
}

/** Recharts `isAnimationActive`: off when the learner or the system asked for reduced motion. */
export function useChartAnimation(): boolean {
  return !useMotionConfig().reduced;
}

/** Non-hook form for chart markup inside loops and callbacks: read at render time. Recharts charts do not render on the server. */
export const chartAnimate = (): boolean => !getMotionConfig().reduced;
