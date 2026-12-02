import { describe, expect, it } from "vitest";
import { revealOnScroll } from "../site/components/home/scrollReveal";
import type { GsapKit } from "../site/lib/anim";

type Cfg = { trigger: Element; start: string; end: string; onUpdate: (s: { progress: number }) => void; onRefresh: (s: { progress: number }) => void; scrub?: unknown; once?: boolean };

/** A fake kit: records ScrollTrigger.create and kill, linear ease. The scroll position is set by calling the callbacks. */
function fakeKit(initialProgress = 0) {
  let cfg!: Cfg;
  const state = { killed: false };
  const kit = {
    gsap: { parseEase: () => (t: number) => t },
    ScrollTrigger: { create: (c: Cfg) => { cfg = c; return { progress: initialProgress, kill: () => { state.killed = true; } }; } },
  } as unknown as GsapKit;
  return { kit, cfg: () => cfg, state };
}
const els = (n: number) => Array.from({ length: n }, () => document.createElement("li"));
const ops = (list: HTMLElement[]) => list.map((e) => e.style.opacity);

describe("home scroll reveal is a pure function of scroll position", () => {
  it("has no once, scrub or toggle state: a trigger, a short range and two callbacks", () => {
    const f = fakeKit();
    const trigger = document.createElement("div");
    revealOnScroll(f.kit, els(2), trigger);
    expect(f.cfg().trigger).toBe(trigger);
    expect([f.cfg().start, f.cfg().end]).toEqual(["top 90%", "top 62%"]);
    expect(f.cfg().once).toBeUndefined();
    expect(f.cfg().scrub).toBeUndefined();
  });
  it("starts hidden at progress 0 (opacity 0, offset) and clears every inline style at progress 1", () => {
    const f = fakeKit();
    const list = els(3);
    revealOnScroll(f.kit, list, document.createElement("div"), { y: 34, stagger: 0.05 });
    expect(ops(list)).toEqual(["0", "0", "0"]);
    expect(list[0].style.transform).toBe("translate(0px, 34px)");
    f.cfg().onUpdate({ progress: 1 });
    for (const e of list) { expect(e.getAttribute("style") ?? "").toBe(""); }
  });
  it("lands on the final state after a jump past the range and after a refresh, whatever came before", () => {
    const f = fakeKit();
    const list = els(2);
    revealOnScroll(f.kit, list, document.createElement("div"), { x: -22, y: 0 });
    f.cfg().onUpdate({ progress: 0.4 });
    f.cfg().onUpdate({ progress: 0 });
    f.cfg().onUpdate({ progress: 1 });
    f.cfg().onRefresh({ progress: 1 });
    for (const e of list) expect(e.getAttribute("style") ?? "").toBe("");
    f.cfg().onRefresh({ progress: 0 });
    for (const e of list) { expect(e.style.opacity).toBe("0"); expect(e.style.transform).toBe("translate(-22px, 0px)"); }
  });
  it("is already visible when created below the trigger's range (page opened scrolled down)", () => {
    const f = fakeKit(1);
    const list = els(2);
    revealOnScroll(f.kit, list, document.createElement("div"));
    for (const e of list) expect(e.getAttribute("style") ?? "").toBe("");
  });
  it("staggers: an earlier target is further along than a later one at the same progress", () => {
    const f = fakeKit();
    const list = els(4);
    revealOnScroll(f.kit, list, document.createElement("div"), { stagger: 0.1 });
    f.cfg().onUpdate({ progress: 0.5 });
    const o = ops(list).map(Number);
    expect(o[0]).toBeGreaterThan(o[3]);
    expect([...o].sort((a, b) => b - a)).toEqual(o);
  });
  it("cleanup kills the trigger and removes the inline styles (unmount, or Reduce motion switched on)", () => {
    const f = fakeKit();
    const list = els(2);
    const cleanup = revealOnScroll(f.kit, list, document.createElement("div"));
    expect(list[0].style.opacity).toBe("0");
    cleanup();
    expect(f.state.killed).toBe(true);
    for (const e of list) expect(e.getAttribute("style") ?? "").toBe("");
  });
  it("accepts one element or a list, and does nothing without a trigger or targets", () => {
    const f = fakeKit();
    const one = document.createElement("p");
    revealOnScroll(f.kit, one, document.createElement("div"));
    expect(one.style.opacity).toBe("0");
    const g = fakeKit();
    revealOnScroll(g.kit, els(2), null)();
    revealOnScroll(g.kit, [], document.createElement("div"))();
    expect(g.cfg()).toBeUndefined();
  });
});
