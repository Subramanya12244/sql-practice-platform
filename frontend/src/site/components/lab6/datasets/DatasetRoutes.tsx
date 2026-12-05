/**
 * Entry-chunk side of /datasets and /datasets/:slug: two thin route elements and their route data, nothing else. The pages are
 * separate chunks, and so are the loader and the dataset JSON.
 *
 * How a lazy page still prerenders (React.lazy cannot: a lazy component that suspends inside renderToString leaves a failed
 * Suspense marker, React error #419):
 *  - The route loader preloads the page chunk. The prerender, a client navigation and the dev server all await the loader before
 *    rendering, so the page module is there and renders synchronously, metadata and all.
 *  - On the first load of a prerendered page the chunk is not there yet when the app hydrates. The route element then keeps the
 *    server HTML as it is (same markup, so nothing to patch) and swaps in the page once the chunk arrives. Suspending instead
 *    does not work here: the app's providers update context right after hydration, and an update that reaches a still-dehydrated
 *    Suspense boundary makes React drop the server HTML and client-render the fallback (React error #421, seen in the browser).
 */
import { useEffect, useState, type ComponentType } from "react";
import type { PageData } from "../../../types";

interface Chunk {
  preload: () => Promise<ComponentType>;
  ready: () => ComponentType | null;
}

function chunk(load: () => Promise<ComponentType>): Chunk {
  let ready: ComponentType | null = null;
  let pending: Promise<ComponentType> | null = null;
  const preload = () => {
    if (ready) return Promise.resolve(ready);
    pending ??= load().then((c) => (ready = c), (e: unknown) => {
      pending = null; // let the next attempt retry a failed chunk request
      throw e;
    });
    return pending;
  };
  return { preload, ready: () => ready };
}

const indexPage = chunk(() => import("../../../pages/DatasetsPage").then((m) => m.DatasetsPage));
const detailPage = chunk(() => import("../../../pages/DatasetDetailPage").then((m) => m.DatasetDetailPage));

const HOST_ID = "lab6-datasets-page";

function ChunkPage({ page }: { page: Chunk }) {
  const [Page, setPage] = useState<ComponentType | null>(() => page.ready());
  // Before the chunk is in (first load only): the server HTML, read from the DOM that is being hydrated, kept verbatim.
  const [serverHtml] = useState(() => (Page || typeof document === "undefined" ? "" : document.getElementById(HOST_ID)?.innerHTML ?? ""));
  useEffect(() => {
    if (Page) return;
    let live = true;
    page.preload().then((c) => live && setPage(() => c)).catch(() => undefined); // a failed chunk leaves the server HTML in place
    return () => {
      live = false;
    };
  }, [Page, page]);
  return Page ? <div id={HOST_ID}><Page /></div> : <div id={HOST_ID} dangerouslySetInnerHTML={{ __html: serverHtml }} suppressHydrationWarning />;
}

export function DatasetsRoute() {
  return <ChunkPage page={indexPage} />;
}

export function DatasetDetailRoute() {
  return <ChunkPage page={detailPage} />;
}

const routeData = () => import("./routeData");

/** Prerender: embeds the summary of every dataset. Client navigation: no summaries (the page loads them after mount). */
export async function datasetsIndexLoad(base: () => Promise<PageData>, prerender: boolean = import.meta.env.SSR): Promise<PageData> {
  const [r] = await Promise.all([routeData(), indexPage.preload()]);
  return r.indexData(base, prerender);
}

/** Metadata of one dataset; null for an unknown slug (the router's 404). */
export async function datasetDetailLoad(base: () => Promise<PageData>, slug: string | undefined): Promise<PageData | null> {
  const [r] = await Promise.all([routeData(), detailPage.preload()]);
  return r.detailData(base, slug);
}

export async function datasetDetailPaths(): Promise<string[]> {
  return (await routeData()).detailPaths();
}
