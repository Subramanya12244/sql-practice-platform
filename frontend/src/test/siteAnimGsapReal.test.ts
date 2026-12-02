// Against the real GSAP 3.15.1 and ScrollTrigger (jsdom): revert restores the static state, ScrollTriggers are killed, and the
// version is the pinned one. Loaded with dynamic import() exactly as the app does.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createGsapLoader } from "../site/lib/anim/gsapLoader";
import { createScene } from "../site/lib/anim/useGsapContext";

// jsdom has no matchMedia; ScrollTrigger needs one when it registers.
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
const loader = createGsapLoader({ core: () => import("gsap"), scroll: () => import("gsap/ScrollTrigger") }, () => true);
afterEach(() => { document.body.innerHTML = ""; });

describe("real GSAP", () => {
  it("package.json pins gsap exactly (no range)", () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies.gsap).toBe("3.15.1");
  });

  it("loads once, registers ScrollTrigger, and reports the pinned version", async () => {
    const kit = await loader.load();
    expect(kit).not.toBeNull();
    expect(kit!.gsap.version).toBe("3.15.1");
    expect(kit!.ScrollTrigger.version).toBe("3.15.1");
    expect(await loader.load()).toBe(kit);
    expect(loader.importCount()).toBe(1);
  });

  it("dispose puts the element back to its static state and kills the scope's ScrollTriggers", async () => {
    const kit = (await loader.load())!;
    const root = document.createElement("section");
    const card = document.createElement("div");
    root.append(card);
    document.body.append(root);
    const before = kit.ScrollTrigger.getAll().length;
    const scene = createScene(kit, ({ gsap }) => {
      gsap.from(card, { opacity: 0, y: 30, duration: 0.5, scrollTrigger: { trigger: card, start: "top 85%" } });
      gsap.to(card, { x: 5, duration: 5, repeat: 0 });
    }, root);
    expect(kit.ScrollTrigger.getAll().length).toBe(before + 1);
    expect(card.style.opacity).toBe("0");
    scene.dispose();
    expect(kit.ScrollTrigger.getAll().length).toBe(before);
    expect(card.style.opacity).toBe("");
    expect(card.style.transform).toBe("");
    scene.dispose();
  });

  it("pause stops a free-running tween and leaves the scroll-driven one alone; resume continues", async () => {
    const kit = (await loader.load())!;
    const root = document.createElement("div");
    const a = document.createElement("div");
    const b = document.createElement("div");
    root.append(a, b);
    document.body.append(root);
    let free!: gsap.core.Tween;
    let scrolled!: gsap.core.Tween;
    const scene = createScene(kit, ({ gsap }) => {
      free = gsap.to(a, { x: 100, duration: 10 });
      scrolled = gsap.to(b, { x: 100, duration: 10, scrollTrigger: { trigger: b, scrub: true } });
    }, root);
    const scrolledPause = vi.spyOn(scrolled, "pause");
    scene.pause();
    expect(free.paused()).toBe(true);
    expect(scrolledPause).not.toHaveBeenCalled();
    scene.resume();
    expect(free.paused()).toBe(false);
    scene.dispose();
  });
});
