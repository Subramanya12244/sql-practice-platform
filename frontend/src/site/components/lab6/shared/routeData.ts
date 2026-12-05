/**
 * Route data for /lab/cases, /lab/cases/:id, /lab/debug and /lab/debug/:id, behind the thin loaders in LabRoutes.tsx (this module
 * is its own chunk). Only metadata (shared/meta.ts) goes into page data, and so into the prerendered HTML. The content files are
 * small (a few KB each), so the index always embeds the list, on prerender and on client navigation alike.
 */
import type { PageData } from "../../../types";
import { caseIds, debugIds, loadCase, loadDebug } from "../../../lib/lab/content";
import { caseIndexEntry, caseMeta, casePath, debugIndexEntry, debugMeta, debugPath, type WithLab } from "./meta";

export async function casesIndexData(base: () => Promise<PageData>): Promise<PageData> {
  const [data, docs] = await Promise.all([base(), Promise.all(caseIds().map((id) => loadCase(id)))]);
  const page: WithLab = { ...data, labCases: docs.map(caseIndexEntry) };
  return page;
}

/** Null for an unknown id, which the router turns into the site's 404 page. */
export async function caseData(base: () => Promise<PageData>, id: string | undefined): Promise<PageData | null> {
  if (!id || !caseIds().includes(id)) return null;
  const [data, doc] = await Promise.all([base(), loadCase(id)]);
  const page: WithLab = { ...data, labCase: caseMeta(doc) };
  return page;
}

export async function debugIndexData(base: () => Promise<PageData>): Promise<PageData> {
  const [data, docs] = await Promise.all([base(), Promise.all(debugIds().map((id) => loadDebug(id)))]);
  const page: WithLab = { ...data, labDebugs: docs.map(debugIndexEntry) };
  return page;
}

export async function debugData(base: () => Promise<PageData>, id: string | undefined): Promise<PageData | null> {
  if (!id || !debugIds().includes(id)) return null;
  const [data, doc] = await Promise.all([base(), loadDebug(id)]);
  const page: WithLab = { ...data, labDebug: debugMeta(doc) };
  return page;
}

export const casePaths = (): string[] => caseIds().map(casePath);
export const debugPaths = (): string[] => debugIds().map(debugPath);
