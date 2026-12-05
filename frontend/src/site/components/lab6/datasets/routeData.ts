/**
 * Route data for /datasets and /datasets/:slug, behind the thin loaders in DatasetRoutes.tsx (this module is its own chunk).
 * Only metadata goes into page data, and so into the prerendered HTML; rows load after mount.
 */
import type { PageData } from "../../../types";
import { datasetSlugs, loadDataset } from "../../../lib/lab/datasets/loader";
import { datasetMeta, datasetPath, indexEntry, type WithDatasets } from "./meta";

/**
 * The index embeds every dataset's summary when prerendering. On client navigation it does not: that would fetch every dataset
 * before the page could switch, so the page loads the summaries after mount instead.
 */
export async function indexData(base: () => Promise<PageData>, prerender: boolean): Promise<PageData> {
  const data = await base();
  if (!prerender) return data;
  const docs = await Promise.all(datasetSlugs().map((s) => loadDataset(s)));
  const page: WithDatasets = { ...data, labDatasets: docs.map(indexEntry) };
  return page;
}

/** Null for an unknown slug, which the router turns into the site's 404 page. */
export async function detailData(base: () => Promise<PageData>, slug: string | undefined): Promise<PageData | null> {
  if (!slug || !datasetSlugs().includes(slug)) return null;
  const [data, doc] = await Promise.all([base(), loadDataset(slug)]);
  const page: WithDatasets = { ...data, labDataset: datasetMeta(doc) };
  return page;
}

export const detailPaths = (): string[] => datasetSlugs().map(datasetPath);
