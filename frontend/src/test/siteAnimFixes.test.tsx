// Regression tests for two foundation bugs found while building the route scenes:
// 1. createScene.pause()/resume() must not touch finished tweens (play() on a finished `gsap.set` re-applies its start values
//    and left content hidden after a fast scroll jump).
// 2. PipelineNode positions itself on an outer group, so the CSS lift transform on hover/focus cannot replace the position.
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GsapKit } from "../site/lib/anim/gsapLoader";
import { createScene } from "../site/lib/anim/useGsapContext";
import { PipelineNode } from "../site/components/anim/PipelineNode";

type T = { pause: () => void; play: () => void; paused: () => boolean; progress: () => number };
const tween = (progress: number): T => { let p = false; return { pause: vi.fn(() => { p = true; }), play: vi.fn(() => { p = false; }), paused: () => p, progress: () => progress }; };

describe("createScene pause and resume", () => {
  it("leaves finished tweens alone and resumes only what it paused", () => {
    const running = tween(0.4), notStarted = tween(0), finishedSet = tween(1);
    const kit = { gsap: { context: (fn: (s: unknown) => void) => { const ctx = { data: [running, notStarted, finishedSet], revert: vi.fn() }; fn(ctx); return ctx; } }, ScrollTrigger: { getAll: () => [] } } as unknown as GsapKit;
    const scene = createScene(kit, () => {}, null);
    scene.pause();
    expect(running.pause).toHaveBeenCalled();
    expect(notStarted.pause).toHaveBeenCalled();
    expect(finishedSet.pause).not.toHaveBeenCalled();
    scene.resume();
    expect(running.play).toHaveBeenCalled();
    expect(notStarted.play).toHaveBeenCalled();
    expect(finishedSet.play).not.toHaveBeenCalled();
  });
});

describe("PipelineNode transforms", () => {
  it("puts the position on an outer group and no transform attribute on the lifted group", () => {
    const { container } = render(<svg><PipelineNode id="a" x={40} y={20} label="Load" kind="store" detail="Writes rows" /></svg>);
    const lift = container.querySelector(".df-pnode__lift")!;
    expect(lift.hasAttribute("transform")).toBe(false);
    expect(lift.parentElement!.getAttribute("transform")).toBe("translate(40 20)");
  });
});
