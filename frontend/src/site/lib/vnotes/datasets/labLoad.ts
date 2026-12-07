/**
 * Lab dataset note loading (D-01), imported lazily by providers/datasets.ts on load() of a `lab-<slug>` key only: it pulls the
 * dataset file (rows included), the query parser and the builder, none of which the hub needs.
 */
import type { VisualNote } from "../types";
import { getJSON, loadIndex } from "../../data";
import { buildGraphs, type GraphResult } from "../../queryGraph";
import { datasetSlugs, loadDataset } from "../../lab/datasets/loader";
import { parsableSql } from "../problems/sqlSyntax";
import { buildLabDatasetNote, labSlugOf, type LabStore } from "./lab";
import type { DatasetIndexEntry } from "./types";
import store from "../../../content/vnotes/datasets/generated/lab.json";

export const LAB_STORE = store as LabStore;

export async function loadLabDatasetNote(key: string): Promise<VisualNote | null> {
  const slug = labSlugOf(key);
  if (!slug || !datasetSlugs().includes(slug)) return null;
  const [doc, practiceIndex, questions] = await Promise.all([
    loadDataset(slug),
    getJSON<DatasetIndexEntry[]>("/data/datasets/index.json").catch(() => [] as DatasetIndexEntry[]),
    loadIndex().catch(() => []),
  ]);
  const graphs: Record<string, GraphResult | null> = {};
  for (const o of doc.outcomes) graphs[o.id] = await buildGraphs(parsableSql(o.sql)).catch(() => null);
  const p = practiceIndex.find((d) => d.id === slug);
  return buildLabDatasetNote({
    doc,
    generated: LAB_STORE.datasets[slug] ?? null,
    graphs,
    practice: p ? { id: p.id, title: p.title } : null,
    questions: questions.map((q) => ({ number: q.number, slug: q.slug, title: q.title })),
  });
}
