/**
 * A page that stays open across a deploy still runs the old entry script, and the old entry asks for hashed chunks that the new
 * deploy has removed (Cloudflare serves only the latest assets). The lazy import then fails with "Failed to fetch dynamically
 * imported module", and a feature such as the SQL or Python engine reports "not available here" until the learner reloads by hand.
 *
 * Vite dispatches `vite:preloadError` on `window` when a lazy chunk cannot be loaded. The fix is to reload once: the new HTML
 * names the new chunks. A guard keeps it to one reload per minute, so a chunk that is genuinely missing (a broken deploy, a blocked
 * CDN) shows its normal error instead of looping.
 *
 * The service worker (public/sw.js) acts first: it retries a missing asset once, at once, so many brief failures never get here. A
 * reload is still needed when the file is missing for longer, when it is gone for good (only new HTML names its replacement), and
 * on a page the worker does not control yet.
 *
 * A failure is only a reason to reload while the visitor still wants this page. Firefox and WebKit abort running imports as soon as a
 * navigation to another document starts, long before that document arrives; a reload then would cancel the navigation and keep the
 * visitor on the old page. So nothing is reloaded once the document is leaving, or for a client-side route that was left meanwhile.
 */
export const CHUNK_RELOAD_KEY = "df.chunkReload";
export const CHUNK_RELOAD_WINDOW_MS = 60_000;
/**
 * A failure waits this long before the reload. On history.back() WebKit aborts imports just before it fires `beforeunload` (0-3 ms
 * measured, 40 ms with a busy main thread), and loadPage needs a moment to say which route the failed chunk belonged to.
 */
export const CHUNK_RELOAD_DELAY_MS = 250;

/**
 * "reloading": the one reload is being taken. "gave-up": no reload is allowed, so the real error is left to show.
 * "abandoned": the visitor is already on the way to another page or route, so there is nothing to recover.
 */
export type ChunkRecoveryOutcome = "reloading" | "gave-up" | "abandoned";

export interface ChunkRecoveryDeps {
  reload: () => void;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => number;
  /** The path on screen, to compare with the route a failure belonged to. */
  path?: () => string;
  /** Told what happened to each failure, with the import error when Vite supplies one. Its own errors are ignored. */
  report?: (outcome: ChunkRecoveryOutcome, payload?: unknown) => void;
}

/** True when a reload is allowed now: none was done in the last minute. Storage that cannot be read counts as "none". */
export function mayReload(storage: ChunkRecoveryDeps["storage"], now: number): boolean {
  try {
    const last = Number(storage?.getItem(CHUNK_RELOAD_KEY) ?? 0);
    return !(Number.isFinite(last) && last > 0 && now - last < CHUNK_RELOAD_WINDOW_MS);
  } catch {
    return true;
  }
}

/** Failed route loads, by error: the paths that were waiting for them. */
const failedRoutes = new WeakMap<object, Set<string>>();

/** loadPage (routes.tsx) reports every failed import of a route, so a failure of a route that was left meanwhile does not reload the next one. */
export function noteRouteFailure(error: unknown, path: string): void {
  if (typeof error !== "object" || error === null) return;
  failedRoutes.set(error, (failedRoutes.get(error) ?? new Set<string>()).add(path));
}

/** The parts of the Navigation API used here (not in every browser, nor in TypeScript's DOM types). */
type NavigateEventLike = Event & { destination?: { sameDocument?: boolean }; downloadRequest?: string | null };
type RecoveryTarget = Pick<Window, "addEventListener" | "removeEventListener"> & { navigation?: Pick<EventTarget, "addEventListener" | "removeEventListener"> };

/** Reload once when a lazy chunk fails to load. Returns a function that removes the listeners. */
export function installChunkRecovery(target: Window | RecoveryTarget, deps: ChunkRecoveryDeps): () => void {
  const now = deps.now ?? Date.now;
  const navigation = (target as RecoveryTarget).navigation;
  let waiting: unknown[] = []; // failures seen while the reload waits
  let timer: ReturnType<typeof setTimeout> | undefined;
  let leftAt: number | null = null; // when a navigation to another document started
  let owed = false; // a failure was passed over because the document was leaving

  const report = (outcome: ChunkRecoveryOutcome, payload: unknown) => {
    try { deps.report?.(outcome, payload); } catch { /* reporting must never stop the recovery */ }
  };
  // The signal expires, because a navigation can also end without a new document (a download, "204 No Content", the Stop button).
  const leaving = () => leftAt !== null && now() - leftAt < CHUNK_RELOAD_WINDOW_MS;
  const abandoned = (payload: unknown) => {
    const paths = typeof payload === "object" && payload !== null ? failedRoutes.get(payload) : undefined;
    return Boolean(paths && deps.path && !paths.has(deps.path()));
  };

  const decide = () => {
    const failures = waiting;
    waiting = [];
    if (leaving()) owed = true;
    const wanted = leaving() ? [] : failures.filter((f) => !abandoned(f));
    if (wanted.length === 0) {
      try { deps.storage?.setItem(CHUNK_RELOAD_KEY, "0"); } catch { /* it was written a moment ago */ } // no reload was taken: give it back
      return report("abandoned", failures[0]);
    }
    report("reloading", wanted[0]);
    deps.reload();
  };
  const recover = (payload: unknown) => {
    if (waiting.length > 0) return void waiting.push(payload); // the reload that is waiting answers this one too
    if (!deps.storage) return report("gave-up", payload); // nothing to remember a reload in, so a missing chunk could loop: leave the real error
    const at = now();
    if (!mayReload(deps.storage, at)) return report("gave-up", payload); // reloaded a moment ago and it still fails: let the real error show
    try { deps.storage.setItem(CHUNK_RELOAD_KEY, String(at)); } catch { /* storage blocked: the page reloads once and then the time guard cannot hold, so stop here */ return report("gave-up", payload); }
    waiting = [payload];
    timer = setTimeout(decide, CHUNK_RELOAD_DELAY_MS);
  };

  // The import error is not suppressed (no preventDefault): loadPage needs the real one to name its route, and a prevented import
  // resolves to `undefined`, which only fails a step later with a misleading message.
  const onError = (event: Event) => {
    const { payload } = event as Event & { payload?: unknown };
    if (leaving()) { owed = true; return report("abandoned", payload); }
    recover(payload);
  };
  const onLeave = () => { leftAt = now(); };
  // Safari on iOS never fires `beforeunload` (webkit.org/b/219102); from 26.2 on it has the Navigation API instead.
  const onNavigate = (event: Event) => {
    const { destination, downloadRequest } = event as NavigateEventLike;
    if (destination?.sameDocument === false && downloadRequest == null) onLeave();
  };
  // Back from the back/forward cache, with the imports still aborted: this is the page the visitor wants now, so recover it.
  const onShow = (event: Event) => {
    if (!(event as PageTransitionEvent).persisted) return;
    leftAt = null;
    if (owed) { owed = false; recover(undefined); }
  };

  target.addEventListener("vite:preloadError", onError);
  target.addEventListener("beforeunload", onLeave);
  target.addEventListener("pagehide", onLeave);
  target.addEventListener("pageshow", onShow);
  navigation?.addEventListener("navigate", onNavigate);
  return () => {
    clearTimeout(timer);
    target.removeEventListener("vite:preloadError", onError);
    target.removeEventListener("beforeunload", onLeave);
    target.removeEventListener("pagehide", onLeave);
    target.removeEventListener("pageshow", onShow);
    navigation?.removeEventListener("navigate", onNavigate);
  };
}
