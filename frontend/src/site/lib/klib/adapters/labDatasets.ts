/** Lab datasets (content/datasets/<slug>/dataset.json) → `dataset:<slug>` at /datasets/<slug>. Tags are the table names. */
import type { LibraryEntry } from "../types";
import { clip, entry, src } from "./common";

export interface LabDatasetLite { slug: string; title: string; description: string; tables: string[] }

export function adaptLabDatasets(datasets: readonly LabDatasetLite[], visualNoteIds: ReadonlySet<string>): LibraryEntry[] {
  return datasets.map((d) => entry({
    id: `dataset:${d.slug}`,
    kind: "dataset",
    title: `${d.title} dataset`,
    subject: "sql",
    category: "Lab datasets",
    summary: clip(d.description),
    keywords: [d.slug],
    tags: [...d.tables, "dataset"],
    related: visualNoteIds.has(`vn:dataset:lab-${d.slug}`) ? [`vn:dataset:lab-${d.slug}`] : [],
    source: src("dataset", d.slug, `/datasets/${d.slug}`),
  }));
}
