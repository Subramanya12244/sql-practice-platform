/**
 * Route elements for /visual-notes and /visual-notes/:kind/:key (in the entry bundle: keep this file tiny).
 *
 * The pages themselves (hub, note viewer, Player, the note design system) are one lazy chunk, pages/VisualNotesPages.tsx.
 * Unlike the Theme/Motion Studio wrappers, the note must be in the prerendered HTML (SEO, no-JS, "SSR ⇒ complete notes"), so:
 *   - the route's load() awaits `loadVisualNotesPages()`; the module is cached here, so the server render and every client
 *     navigation render the real page synchronously (no Suspense, no #419);
 *   - on the first (hydration) render of a prerendered page the chunk is not loaded yet. The host <div> is then rendered with an
 *     empty dangerouslySetInnerHTML + suppressHydrationWarning, which makes React keep the server HTML as it is (it does not
 *     hydrate or patch the children). After mount the chunk loads and a differently keyed host replaces it with the live page.
 *     `fromServer` tells the page that the prerendered note was already on screen (no autoplay that would blank it).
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

/** The path whose prerendered HTML was kept during hydration (only the first page of a visit can be one). */
let serverPath: string | null = null;

function useLivePages(path: string): PagesModule | null {
  const [m, setM] = useState(() => {
    if (!mod) serverPath = path;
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

export const VisualNotesHubRoute = () => <Host which="hub" />;
export const VisualNoteRoute = () => <Host which="note" />;
