/**
 * Lazy GSAP + ScrollTrigger. Nothing here imports GSAP at module load: the library arrives through dynamic `import()` the
 * first time a scene asks for it, in its own chunk, and only when motion is allowed. One shared promise serves every caller,
 * so a page with ten scenes loads it once. A visitor with reduced motion (system or in-app switch) never downloads it.
 *
 * `loadGsap()` resolves to `null` (never rejects) when motion is not allowed or the chunk fails to load: callers treat null
 * as "stay static", which is the same state the page was server-rendered in.
 */
import { canAnimateNow } from "./motionGate";

export type GsapCore = typeof import("gsap").gsap;
export type ScrollTriggerPlugin = typeof import("gsap/ScrollTrigger").ScrollTrigger;
export type GsapKit = { gsap: GsapCore; ScrollTrigger: ScrollTriggerPlugin };

type Importers = { core: () => Promise<{ gsap: GsapCore }>; scroll: () => Promise<{ ScrollTrigger: ScrollTriggerPlugin }> };

export type GsapLoader = {
  /** Resolve the kit, or null when motion is not allowed or loading failed. Same promise for every concurrent caller. */
  load: () => Promise<GsapKit | null>;
  /** The kit if it has already been loaded, else null. Synchronous; never starts a load. */
  peek: () => GsapKit | null;
  /** How many times the importers were actually called (for tests and diagnostics). */
  importCount: () => number;
};

/** Build a loader. `allowed` decides whether motion may run; `importers` are the two dynamic imports. Exported for tests. */
export function createGsapLoader(importers: Importers, allowed: () => boolean = canAnimateNow): GsapLoader {
  let shared: Promise<GsapKit | null> | null = null;
  let kit: GsapKit | null = null;
  let imports = 0;
  return {
    load() {
      if (kit) return allowed() ? Promise.resolve(kit) : Promise.resolve(null);
      if (!allowed()) return Promise.resolve(null);
      if (!shared) {
        imports += 1;
        shared = Promise.all([importers.core(), importers.scroll()])
          .then(([core, scroll]) => {
            core.gsap.registerPlugin(scroll.ScrollTrigger);
            kit = { gsap: core.gsap, ScrollTrigger: scroll.ScrollTrigger };
            return kit;
          })
          .catch(() => {
            shared = null; // a failed chunk (offline, deploy in between) may be retried by the next scene
            return null;
          });
      }
      return shared;
    },
    peek: () => kit,
    importCount: () => imports,
  };
}

const defaultLoader = createGsapLoader({
  core: () => import("gsap"),
  scroll: () => import("gsap/ScrollTrigger"),
});

export const loadGsap = (): Promise<GsapKit | null> => defaultLoader.load();
export const peekGsap = (): GsapKit | null => defaultLoader.peek();
