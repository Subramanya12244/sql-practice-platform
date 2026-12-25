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
 */
export const CHUNK_RELOAD_KEY = "df.chunkReload";
export const CHUNK_RELOAD_WINDOW_MS = 60_000;

/** "reloading": the one reload is being taken. "gave-up": no reload is allowed, so the real error is left to show. */
export type ChunkRecoveryOutcome = "reloading" | "gave-up";

export interface ChunkRecoveryDeps {
  reload: () => void;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => number;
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

/** Reload once when a lazy chunk fails to load. Returns a function that removes the listener. */
export function installChunkRecovery(target: Pick<Window, "addEventListener" | "removeEventListener">, deps: ChunkRecoveryDeps): () => void {
  const onError = (event: Event) => {
    const report = (outcome: ChunkRecoveryOutcome) => {
      try { deps.report?.(outcome, (event as Event & { payload?: unknown }).payload); } catch { /* reporting must never stop the recovery */ }
    };
    if (!deps.storage) return report("gave-up"); // nothing to remember a reload in, so a missing chunk could loop: leave the real error
    const now = (deps.now ?? Date.now)();
    if (!mayReload(deps.storage, now)) return report("gave-up"); // reloaded a moment ago and it still fails: let the real error show
    try { deps.storage?.setItem(CHUNK_RELOAD_KEY, String(now)); } catch { /* storage blocked: the page reloads once and then the time guard cannot hold, so stop here */ return report("gave-up"); }
    event.preventDefault(); // the import error would otherwise be thrown while the page is going away
    report("reloading");
    deps.reload();
  };
  target.addEventListener("vite:preloadError", onError);
  return () => target.removeEventListener("vite:preloadError", onError);
}
