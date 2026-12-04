// @vitest-environment node
// The cinematic tier sits next to MOTION and must not change it; its CSS twin in styles/anim.css must agree with it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EASE, MOTION } from "../site/lib/motion";
import { CINEMATIC, CINEMATIC_FLOOR_MS, CINEMATIC_LIMITS, cinematicStaggerMs, sec } from "../site/lib/anim/tokens";

const animCss = readFileSync(join(__dirname, "..", "site", "styles", "anim.css"), "utf8");
const siteCss = readFileSync(join(__dirname, "..", "site", "site.css"), "utf8");

describe("cinematic tier", () => {
  it("leaves the everyday MOTION tokens exactly as they were", () => {
    expect(MOTION).toEqual({ instant: 100, fast: 140, base: 180, enter: 220, slow: 280 });
    expect(EASE.out).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    for (const [k, v] of Object.entries(MOTION)) expect(siteCss).toContain(`--motion-${k}: calc(${v}ms * var(--motion-scale, 1));`);
  });

  it("every cinematic speed is slower than the slowest everyday speed, and the scale is ordered", () => {
    expect(CINEMATIC_FLOOR_MS).toBe(MOTION.slow);
    const v = [CINEMATIC.settle, CINEMATIC.reveal, CINEMATIC.scene, CINEMATIC.hero];
    for (const n of v) expect(n).toBeGreaterThan(MOTION.slow);
    expect([...v].sort((a, b) => a - b)).toEqual(v);
  });

  it("styles/anim.css custom properties equal the TypeScript tokens", () => {
    for (const [name, value] of Object.entries(CINEMATIC)) expect(animCss, name).toContain(`--cine-${name}: calc(${value}ms * var(--motion-scale, 1));`);
    expect(animCss).toContain(`--df-persp: ${CINEMATIC_LIMITS.tiltPerspectivePx}px;`);
    expect(animCss).toContain(`--df-lift: ${CINEMATIC_LIMITS.focusLiftPx}px;`);
  });

  it("limits keep scenes short: a hero intro under 1.5 s, pins under 2 viewports, stacked below tablet width", () => {
    expect(CINEMATIC.hero).toBeLessThanOrEqual(1500);
    expect(CINEMATIC_LIMITS.pinMaxViewports).toBeLessThanOrEqual(2);
    expect(CINEMATIC_LIMITS.stackBelowPx).toBeGreaterThanOrEqual(640);
    expect(CINEMATIC_LIMITS.tiltMaxDeg).toBeLessThanOrEqual(10);
  });

  it("sec() converts to seconds and a stagger is capped so the last item is never far behind", () => {
    expect(sec("reveal")).toBe(0.6);
    expect(cinematicStaggerMs(1)).toBe(CINEMATIC.reveal);
    expect(cinematicStaggerMs(1000)).toBe(cinematicStaggerMs(CINEMATIC_LIMITS.staggerMaxItems));
    expect(cinematicStaggerMs(1000)).toBeLessThanOrEqual(2000);
  });
});

describe("anim.css animates only compositor properties", () => {
  const transitions = [...animCss.matchAll(/transition(?:-property)?:\s*([^;}]+)[;}]/g)].map((m) => m[1]);
  it("every transition names transform, opacity, visibility (paired with opacity), or SVG paint (stroke, fill)", () => {
    expect(transitions.length).toBeGreaterThan(5);
    for (const t of transitions) {
      if (/^none/.test(t.trim()) || /^var\(/.test(t.trim())) continue;
      for (const part of t.split(/,(?![^(]*\))/).map((p) => p.trim().split(/\s+/)[0])) {
        expect(["transform", "opacity", "visibility", "stroke", "fill"], `transition of "${part}"`).toContain(part);
      }
    }
  });
  it("never animates layout properties or loops", () => {
    expect(animCss).not.toMatch(/transition[^;]*\b(width|height|top|left|margin|padding)\b/);
    expect(animCss).not.toMatch(/animation-iteration-count:\s*infinite|\binfinite\b/);
    expect(animCss).not.toMatch(/@keyframes/);
  });
});
