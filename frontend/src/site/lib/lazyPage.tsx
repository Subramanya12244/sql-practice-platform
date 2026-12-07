/**
 * Route-level code splitting that keeps the prerender (audit F-01). Each page module becomes its own chunk instead of sitting in the
 * entry bundle that every visitor downloads, parses and hydrates.
 *
 * React.lazy cannot be used for a prerendered page: a lazy component that suspends inside renderToString leaves a failed Suspense
 * marker (React #419), and an update that reaches a dehydrated Suspense boundary drops the server HTML (#421). So, as in
 * components/lab6/datasets/DatasetRoutes.tsx and components/vnotes/hub/LazyVisualNotes.tsx:
 *  - every route of a lazy page has `preload`; `loadPage` awaits it together with the route data, so the prerender and every client
 *    navigation render the page synchronously, head tags and all;
 *  - entry-client.tsx awaits the current route's `preload` before it hydrates, so the first render of a prerendered page is the real
 *    page and hydration matches;
 *  - only if that chunk could not be fetched (chunkRecovery reloads once; after that the request keeps failing) does the element keep
 *    the server HTML as it is, untouched, and swap in the page if a later attempt succeeds.
 *
 * The host is a `display: contents` div, so it adds no box and changes no layout; it is rendered the same way on the server and the
 * client, so it never causes a mismatch.
 */
import { createElement, useEffect, useState, type ComponentType } from "react";

export interface LazyPage<P = object> {
  /** Load the chunk (cached; a failed attempt is forgotten so the next call retries). */
  preload: () => Promise<ComponentType<P>>;
  /** The route element's component. */
  Page: ComponentType<P>;
}

const HOST = "data-df-page";

/**
 * `lazyPage(() => import("../pages/X"), (m) => m.X)`. Use one per exported page component; pages from the same module share the
 * chunk (the import is cached by the bundler).
 */
export function lazyPage<M, P extends object = object>(load: () => Promise<M>, pick: (m: M) => ComponentType<P>): LazyPage<P> {
  let ready: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  const preload = () => {
    if (ready) return Promise.resolve(ready);
    pending ??= load().then(
      (m) => (ready = pick(m)),
      (e: unknown) => {
        pending = null;
        throw e;
      },
    );
    return pending;
  };

  function Page(props: P) {
    const [Comp, setComp] = useState<ComponentType<P> | null>(() => ready);
    // Only reached when the chunk failed before hydration: keep the prerendered markup verbatim.
    const [serverHtml] = useState(() => (Comp || typeof document === "undefined" ? "" : document.querySelector(`[${HOST}]`)?.innerHTML ?? ""));
    useEffect(() => {
      if (Comp) return;
      let live = true;
      preload().then((c) => live && setComp(() => c)).catch(() => undefined);
      return () => {
        live = false;
      };
    }, [Comp]);
    return Comp
      ? createElement("div", { [HOST]: "", style: { display: "contents" } }, createElement(Comp, props))
      : createElement("div", { [HOST]: "", style: { display: "contents" }, dangerouslySetInnerHTML: { __html: serverHtml }, suppressHydrationWarning: true });
  }
  return { preload, Page };
}

/** A route element component that carries its own `preload` (read by `routePreload` in routes.tsx). */
export type LazyRouteComponent<P = object> = ComponentType<P> & { preload: () => Promise<unknown> };

/** `lazyPage` for a route table: the component itself, with `preload` attached, so a route entry stays `element: <XPage />`. */
export function lazyRoute<M, P extends object = object>(load: () => Promise<M>, pick: (m: M) => ComponentType<P>): LazyRouteComponent<P> {
  const { preload, Page } = lazyPage(load, pick);
  return Object.assign(Page, { preload });
}
