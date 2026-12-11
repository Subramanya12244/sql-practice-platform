/**
 * Route elements for /visual-notes and /visual-notes/:kind/:key (in the entry bundle: keep this file tiny).
 *
 * The pages themselves (hub, note viewer, Player, the note design system) are one lazy chunk, pages/VisualNotesPages.tsx.
 * Unlike the Theme/Motion Studio wrappers, the note must be in the prerendered HTML (SEO, no-JS, "SSR ⇒ complete notes"), so:
 *   - the route's load() awaits `loadVisualNotesPages()`; the module is cached here, so the server render and every client
 *     navigation render the real page synchronously (no Suspense, no #419);
 *   - both route elements carry `preload` (read by routePreload), so entry-client.tsx fetches the chunk BEFORE hydrateRoot and the
 *     first client render is the real page: it hydrates in place. (F3-02: the chunk used to load after hydration and a re-keyed
 *     host replaced the server HTML, wiping text typed into the hub search and dropping early clicks.)
 *   - `fromServer` tells the note page that its prerendered HTML was already on screen (no autoplay that would blank it). It is
 *     decided by an explicit hydration flag: the first render of a prerendered document, before SiteApp marks
 *     `<html data-hydrated>`, is the hydration render; any later render is a client navigation.
 *   - only if the chunk could not be fetched before hydration (chunkRecovery reloads once) is the host rendered with an empty
 *     dangerouslySetInnerHTML + suppressHydrationWarning, which keeps the server HTML as it is until a later attempt succeeds.
 */
import { useEffect, useState } from "react";
import { usePage } from "../../../SiteApp";

type PagesModule = typeof import("../../../pages/VisualNotesPages");
let mod: PagesModule | null = null;
let pending: Promise<PagesModule> | null = null;

export function loadVisualNotesPages(): Promise<PagesModule> {
  pending ??= import("../../../pages/VisualNotesPages").then((m) => (mod = m)).catch((e) => { pending = null; throw e; });
  return pending;
}

/**
 * Explicit hydration flag: true only while the first render of a prerendered document runs (embedded `__PAGE__` and SiteApp has
 * not yet set `<html data-hydrated>` in its mount effect). False on the server, in the dev server and on client navigations.
 */
export function isHydrationRender(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.hydrated !== "true" && !!document.getElementById("__PAGE__");
}

/** The path whose prerendered HTML was on screen when the app hydrated (only the first page of a visit can be one). */
let serverPath: string | null = null;

function useLivePages(path: string): PagesModule | null {
  const [m, setM] = useState(() => {
    if (isHydrationRender()) serverPath = path;
    return mod;
  });
  useEffect(() => {
    if (m) return;
    let live = true;
    loadVisualNotesPages().then((x) => { if (live) setM(x); }).catch(() => undefined);
    return () => { live = false; };
  }, [m]);
  return m;
}

function Host({ which }: { which: "hub" | "note" }) {
  const { path } = usePage();
  const m = useLivePages(path);
  const fromServer = serverPath === path;
  if (!m) return <div key="ssr" data-vn-host={which} dangerouslySetInnerHTML={{ __html: "" }} suppressHydrationWarning />;
  return (
    <div key="live" data-vn-host={which}>
      {which === "hub" ? <m.VisualNotesHubPage /> : <m.VisualNotePage fromServer={fromServer} />}
    </div>
  );
}

// `preload` makes routePreload (routes.tsx) and entry-client.tsx load the chunk before hydration (F3-02).
export const VisualNotesHubRoute = Object.assign(() => <Host which="hub" />, { preload: loadVisualNotesPages });
export const VisualNoteRoute = Object.assign(() => <Host which="note" />, { preload: loadVisualNotesPages });
