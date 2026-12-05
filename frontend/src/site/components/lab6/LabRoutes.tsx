/**
 * Entry-chunk side of the Phase 6 lab pages (/lab/cases, /lab/cases/:id, /lab/debug, /lab/debug/:id, /lab/pipeline): thin route
 * elements and their loaders, nothing else. Pages, content and route data are separate chunks.
 *
 * Same pattern as components/lab6/datasets/DatasetRoutes.tsx (see its header): the loader preloads the page chunk, so prerender and
 * client navigation render the page synchronously with its metadata; on the first load of a prerendered page the route element keeps
 * the server HTML verbatim until the chunk arrives (suspending there makes React drop the server HTML, error #421).
 */
import { useEffect, useState, type ComponentType } from "react";
import type { PageData } from "../../types";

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
      pending = null;
      throw e;
    });
    return pending;
  };
  return { preload, ready: () => ready };
}

const casesPage = chunk(() => import("../../pages/LabCasesPage").then((m) => m.LabCasesPage));
const casePage = chunk(() => import("../../pages/LabCasePage").then((m) => m.LabCasePage));
const debugIndexPage = chunk(() => import("../../pages/LabDebugIndexPage").then((m) => m.LabDebugIndexPage));
const debugPage = chunk(() => import("../../pages/LabDebugPage").then((m) => m.LabDebugPage));
const pipelinePage = chunk(() => import("../../pages/LabPipelinePage").then((m) => m.LabPipelinePage));

const HOST_ID = "lab6-page";

function ChunkPage({ page }: { page: Chunk }) {
  const [Page, setPage] = useState<ComponentType | null>(() => page.ready());
  const [serverHtml] = useState(() => (Page || typeof document === "undefined" ? "" : document.getElementById(HOST_ID)?.innerHTML ?? ""));
  useEffect(() => {
    if (Page) return;
    let live = true;
    page.preload().then((c) => live && setPage(() => c)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [Page, page]);
  return Page ? <div id={HOST_ID}><Page /></div> : <div id={HOST_ID} dangerouslySetInnerHTML={{ __html: serverHtml }} suppressHydrationWarning />;
}

export const LabCasesRoute = () => <ChunkPage page={casesPage} />;
export const LabCaseRoute = () => <ChunkPage page={casePage} />;
export const LabDebugIndexRoute = () => <ChunkPage page={debugIndexPage} />;
export const LabDebugRoute = () => <ChunkPage page={debugPage} />;
export const LabPipelineRoute = () => <ChunkPage page={pipelinePage} />;

const routeData = () => import("./shared/routeData");

export async function labCasesLoad(base: () => Promise<PageData>): Promise<PageData> {
  const [r] = await Promise.all([routeData(), casesPage.preload()]);
  return r.casesIndexData(base);
}
export async function labCaseLoad(base: () => Promise<PageData>, id: string | undefined): Promise<PageData | null> {
  const [r] = await Promise.all([routeData(), casePage.preload()]);
  return r.caseData(base, id);
}
export async function labDebugIndexLoad(base: () => Promise<PageData>): Promise<PageData> {
  const [r] = await Promise.all([routeData(), debugIndexPage.preload()]);
  return r.debugIndexData(base);
}
export async function labDebugLoad(base: () => Promise<PageData>, id: string | undefined): Promise<PageData | null> {
  const [r] = await Promise.all([routeData(), debugPage.preload()]);
  return r.debugData(base, id);
}
export async function labPipelineLoad(base: () => Promise<PageData>): Promise<PageData> {
  const [data] = await Promise.all([base(), pipelinePage.preload()]);
  return data;
}
export const labCasePaths = async () => (await routeData()).casePaths();
export const labDebugPaths = async () => (await routeData()).debugPaths();
