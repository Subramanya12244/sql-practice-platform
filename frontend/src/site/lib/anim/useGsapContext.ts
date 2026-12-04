/**
 * `useGsapContext`: run a GSAP scene inside a `gsap.context()` scoped to one element, with cleanup that cannot be forgotten.
 *
 *   const root = useRef<HTMLDivElement>(null);
 *   useGsapContext(root, ({ gsap, ScrollTrigger }) => { gsap.from(".card", { opacity: 0, y: 24 }); ... }, []);
 *
 * What it guarantees:
 *  - Nothing runs until after mount, and only when `useReducedMotionGate().canAnimate` and the scene's Motion Studio effect is on
 *    (so the server HTML and first render are the final static layout, and reduced-motion visitors never download GSAP).
 *  - On unmount, when a dependency changes, or when motion is switched off: `ctx.revert()` (every tween and timeline created
 *    inside is killed and inline styles go back to the static state) and every ScrollTrigger whose trigger lives inside the
 *    scope is killed.
 *  - Under React StrictMode (effect runs twice) a scene whose chunk arrives after cleanup is never created.
 *  - While the scene is off screen, the tab is hidden or heavy work (a query or Python run) is in progress, free-running
 *    tweens are paused and resumed afterwards. ScrollTrigger-driven tweens are left alone: they only move when the user scrolls.
 */
import { useEffect, useRef, type DependencyList, type RefObject } from "react";
import { loadGsap, type GsapCore, type GsapKit } from "./gsapLoader";
import { useReducedMotionGate, type MotionGate } from "./motionGate";
import type { MotionEffectKey } from "../motion-studio/types";
import { useInViewActive } from "./visibility";

type Ctx = ReturnType<GsapCore["context"]>;
type Pausable = { pause: () => unknown; play: () => unknown; paused: () => boolean; progress?: () => number; totalProgress?: () => number; scrollTrigger?: unknown };

/** A tween that has run to its end. `progress()` alone is not enough: a zero-duration tween (a `set`) reports 0 when it is complete, and play() on a completed tween restarts it. */
const isFinished = (t: Pausable) => (typeof t.progress === "function" && t.progress() >= 1) || (typeof t.totalProgress === "function" && t.totalProgress() >= 1);

export type Scene = {
  ctx: Ctx;
  /** Pause free-running animations created by the scene (not scroll-driven ones). Idempotent. */
  pause: () => void;
  /** Resume exactly the animations `pause` stopped. Idempotent. */
  resume: () => void;
  /** Revert the context and kill the scope's ScrollTriggers. Idempotent. */
  dispose: () => void;
};

const isPausable = (x: unknown): x is Pausable => !!x && typeof (x as Pausable).pause === "function" && typeof (x as Pausable).paused === "function" && typeof (x as Pausable).play === "function";

/** Create a scene: `setup` runs once inside a context scoped to `scopeEl`. Exported (with a fake kit) for tests. */
export function createScene(kit: GsapKit, setup: (kit: GsapKit, ctx: Ctx) => void, scopeEl: Element | null): Scene {
  const ctx = kit.gsap.context((self) => { setup(kit, self as Ctx); }, (scopeEl ?? undefined) as Element | undefined);
  let paused: Pausable[] = [];
  let disposed = false;
  return {
    ctx,
    pause() {
      if (disposed || paused.length) return;
      const items: unknown[] = (ctx as unknown as { data?: unknown[] }).data ?? [];
      // Only tweens that are still to run. A finished tween (a `gsap.set`, or one that ran to its end) is left alone: play() on it
      // would re-render its start values and leave content hidden after a fast scroll jump.
      paused = items.filter(isPausable).filter((t) => !t.scrollTrigger && !t.paused() && !isFinished(t));
      paused.forEach((t) => t.pause());
    },
    resume() {
      if (disposed) return;
      paused.forEach((t) => t.play());
      paused = [];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      paused = [];
      ctx.revert();
      if (scopeEl) {
        for (const st of kit.ScrollTrigger.getAll()) {
          const trigger = st.trigger;
          if (trigger && scopeEl.contains(trigger)) st.kill();
        }
      }
    },
  };
}

export type GsapContextOptions = {
  /** Turn the scene off without unmounting (e.g. below a breakpoint where the layout stacks). Default true. */
  enabled?: boolean;
  /** Pause free-running tweens while off screen, tab hidden or heavy work. Default true. */
  pauseWhenInactive?: boolean;
  /**
   * The Motion Studio switch this scene belongs to. The scene only runs while that effect is on (and motion is not reduced).
   * Default "scrollStory" (scrubbed and pinned scenes); a plain scroll-in reveal passes "scrollReveal". `false` opts out
   * (a scene that must run whenever motion is allowed at all). The scene is rebuilt when the effect or the speed changes.
   */
  effect?: MotionEffectKey | false;
};

/** See the file comment. `deps` re-creates the scene when they change (like useEffect deps). Returns the gate. */
export function useGsapContext(
  scope: RefObject<HTMLElement | null>,
  setup: (kit: GsapKit, ctx: Ctx) => void,
  deps: DependencyList,
  options: GsapContextOptions = {},
): MotionGate {
  const gate = useReducedMotionGate();
  const { enabled = true, pauseWhenInactive = true, effect = "scrollStory" } = options;
  const setupRef = useRef(setup);
  setupRef.current = setup;
  const sceneRef = useRef<Scene | null>(null);
  const active = useInViewActive(scope, { rootMargin: "100px 0px" });
  const activeRef = useRef(active);
  activeRef.current = active;
  const speedRef = useRef(gate.speedScale);
  speedRef.current = gate.speedScale;
  const pauseRef = useRef(pauseWhenInactive);
  pauseRef.current = pauseWhenInactive;
  const effectOn = effect === false ? true : gate.fx[effect];
  const run = enabled && gate.canAnimate && effectOn;

  useEffect(() => {
    if (!run) return;
    let cancelled = false;
    let scene: Scene | null = null;
    void loadGsap().then((kit) => {
      if (cancelled || !kit) return;
      // Motion Studio speed for time-based tweens: one global time scale (Slow 1.6 -> 1/1.6), set before the scene is built. Scrubbed
      // tweens follow the scroll position, not the clock, so they are not affected. Normal speed sets 1, which is GSAP's default.
      (kit.gsap as unknown as { globalTimeline?: { timeScale?: (v: number) => unknown } }).globalTimeline?.timeScale?.(1 / (speedRef.current || 1));
      scene = createScene(kit, (k, c) => setupRef.current(k, c), scope.current);
      sceneRef.current = scene;
      if (pauseRef.current && !activeRef.current) scene.pause();
    });
    return () => {
      cancelled = true;
      scene?.dispose();
      if (sceneRef.current === scene) sceneRef.current = null;
    };
    // `deps` is the caller's own list; scope is a stable ref object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, scope, gate.speedScale, ...deps]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !pauseWhenInactive) return;
    if (active) scene.resume();
    else scene.pause();
  }, [active, pauseWhenInactive]);

  return gate;
}
