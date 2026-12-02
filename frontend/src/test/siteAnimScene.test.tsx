// useGsapContext and createScene: nothing runs under reduced motion, cleanup is guaranteed (context revert, ScrollTrigger kill),
// StrictMode double-mounts leave exactly one live scene, and scenes pause while hidden or while heavy work runs.
import { act, render } from "@testing-library/react";
import { StrictMode, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GsapKit } from "../site/lib/anim/gsapLoader";

const mocks = vi.hoisted(() => ({ loadGsap: vi.fn() }));
vi.mock("../site/lib/anim/gsapLoader", () => ({ loadGsap: mocks.loadGsap, peekGsap: () => null }));

import { createScene, useGsapContext } from "../site/lib/anim/useGsapContext";
import { markHeavyWork, resetHeavyWork } from "../site/lib/anim/heavyWork";
import { writeMotionPref } from "../site/lib/visual/motion";

type FakeTween = { pause: () => void; play: () => void; paused: () => boolean; scrollTrigger?: unknown };
function tween(paused = false, scrollTrigger?: unknown): FakeTween {
  let p = paused;
  return { pause: vi.fn(() => { p = true; }), play: vi.fn(() => { p = false; }), paused: () => p, scrollTrigger };
}

/** A fake GSAP kit whose context records what was created and exposes revert/kill spies. */
function fakeKit(triggers: { trigger: Element | null; kill: () => void }[] = []) {
  const contexts: { data: FakeTween[]; revert: ReturnType<typeof vi.fn> }[] = [];
  const kit = {
    gsap: {
      context: vi.fn((fn: (self: unknown) => void, scope?: Element) => {
        const ctx = { data: [] as FakeTween[], revert: vi.fn(), scope };
        contexts.push(ctx);
        fn(ctx);
        return ctx;
      }),
    },
    ScrollTrigger: { getAll: () => triggers },
  } as unknown as GsapKit;
  return { kit, contexts };
}

beforeEach(() => {
  localStorage.clear();
  mocks.loadGsap.mockReset();
  resetHeavyWork();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe("createScene", () => {
  it("runs setup once inside a context scoped to the element", () => {
    const { kit, contexts } = fakeKit();
    const el = document.createElement("div");
    const setup = vi.fn();
    createScene(kit, setup, el);
    expect(setup).toHaveBeenCalledTimes(1);
    expect(contexts[0]).toMatchObject({ scope: el });
  });

  it("dispose reverts the context and kills only ScrollTriggers whose trigger is inside the scope; idempotent", () => {
    const scope = document.createElement("section");
    const inside = document.createElement("div");
    scope.append(inside);
    const outside = document.createElement("div");
    const a = { trigger: inside as Element | null, kill: vi.fn() };
    const b = { trigger: outside as Element | null, kill: vi.fn() };
    const c = { trigger: null as Element | null, kill: vi.fn() };
    const { kit, contexts } = fakeKit([a, b, c]);
    const scene = createScene(kit, () => {}, scope);
    scene.dispose();
    scene.dispose();
    expect(contexts[0].revert).toHaveBeenCalledTimes(1);
    expect(a.kill).toHaveBeenCalledTimes(1);
    expect(b.kill).not.toHaveBeenCalled();
    expect(c.kill).not.toHaveBeenCalled();
  });

  it("pause stops only free-running tweens, never scroll-driven ones or already-paused ones; resume restores exactly those", () => {
    const { kit, contexts } = fakeKit();
    const scene = createScene(kit, () => {}, null);
    const free = tween();
    const scrolled = tween(false, {});
    const alreadyPaused = tween(true);
    contexts[0].data.push(free, scrolled, alreadyPaused);
    scene.pause();
    scene.pause();
    expect(free.pause).toHaveBeenCalledTimes(1);
    expect(scrolled.pause).not.toHaveBeenCalled();
    expect(alreadyPaused.pause).not.toHaveBeenCalled();
    scene.resume();
    expect(free.play).toHaveBeenCalledTimes(1);
    expect(alreadyPaused.play).not.toHaveBeenCalled();
    scene.resume();
    expect(free.play).toHaveBeenCalledTimes(1);
  });

  it("after dispose, pause and resume do nothing", () => {
    const { kit, contexts } = fakeKit();
    const scene = createScene(kit, () => {}, null);
    const t = tween();
    contexts[0].data.push(t);
    scene.dispose();
    scene.pause();
    expect(t.pause).not.toHaveBeenCalled();
  });
});

function Host({ onSetup }: { onSetup: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useGsapContext(ref, () => onSetup(), []);
  return <div ref={ref} data-testid="host">content</div>;
}

describe("useGsapContext", () => {
  it("never asks for GSAP under reduced motion (in-app switch), and content is simply present", async () => {
    writeMotionPref("reduce");
    const onSetup = vi.fn();
    const { getByTestId } = render(<Host onSetup={onSetup} />);
    await act(async () => { await Promise.resolve(); });
    expect(mocks.loadGsap).not.toHaveBeenCalled();
    expect(onSetup).not.toHaveBeenCalled();
    expect(getByTestId("host").textContent).toBe("content");
  });

  it("never asks for GSAP when the system asks for reduced motion", async () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: /reduced-motion/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    render(<Host onSetup={() => {}} />);
    await act(async () => { await Promise.resolve(); });
    expect(mocks.loadGsap).not.toHaveBeenCalled();
  });

  it("loads after mount, runs setup once, and reverts the scene on unmount", async () => {
    const { kit, contexts } = fakeKit();
    mocks.loadGsap.mockResolvedValue(kit);
    const onSetup = vi.fn();
    const { unmount } = render(<Host onSetup={onSetup} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(mocks.loadGsap).toHaveBeenCalledTimes(1);
    expect(onSetup).toHaveBeenCalledTimes(1);
    expect(contexts).toHaveLength(1);
    expect(contexts[0].revert).not.toHaveBeenCalled();
    unmount();
    expect(contexts[0].revert).toHaveBeenCalledTimes(1);
  });

  it("a scene whose library arrives after unmount is never created", async () => {
    const { kit, contexts } = fakeKit();
    let resolve!: (k: GsapKit) => void;
    mocks.loadGsap.mockReturnValue(new Promise<GsapKit>((r) => { resolve = r; }));
    const onSetup = vi.fn();
    const { unmount } = render(<Host onSetup={onSetup} />);
    await act(async () => { await Promise.resolve(); });
    unmount();
    await act(async () => { resolve(kit); await Promise.resolve(); await Promise.resolve(); });
    expect(onSetup).not.toHaveBeenCalled();
    expect(contexts).toHaveLength(0);
  });

  it("a null kit (loader said no, or the chunk failed) leaves the page static without error", async () => {
    mocks.loadGsap.mockResolvedValue(null);
    const onSetup = vi.fn();
    render(<Host onSetup={onSetup} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(onSetup).not.toHaveBeenCalled();
  });

  it("StrictMode double-mount leaves exactly one live scene; every other one is reverted", async () => {
    const { kit, contexts } = fakeKit();
    mocks.loadGsap.mockResolvedValue(kit);
    const onSetup = vi.fn();
    const { unmount } = render(<StrictMode><Host onSetup={onSetup} /></StrictMode>);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    const live = contexts.filter((c) => c.revert.mock.calls.length === 0);
    expect(live).toHaveLength(1);
    unmount();
    for (const c of contexts) expect(c.revert).toHaveBeenCalledTimes(1);
  });

  it("switching Reduce motion on while the scene is live reverts it (content returns to its static state)", async () => {
    const { kit, contexts } = fakeKit();
    mocks.loadGsap.mockResolvedValue(kit);
    render(<Host onSetup={() => {}} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(contexts[0].revert).not.toHaveBeenCalled();
    act(() => writeMotionPref("reduce"));
    expect(contexts[0].revert).toHaveBeenCalledTimes(1);
  });

  it("pauses free-running tweens while heavy work runs and resumes afterwards (IntersectionObserver absent: counts as in view)", async () => {
    const { kit, contexts } = fakeKit();
    mocks.loadGsap.mockResolvedValue(kit);
    render(<Host onSetup={() => {}} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const t = tween();
    contexts[0].data.push(t);
    act(() => markHeavyWork("sql-run", true));
    expect(t.pause).toHaveBeenCalledTimes(1);
    act(() => markHeavyWork("sql-run", false));
    expect(t.play).toHaveBeenCalledTimes(1);
  });
});
