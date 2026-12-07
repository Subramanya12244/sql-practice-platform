/**
 * Dataset notes provider (Agent B). Works in the browser and in the Node prerender.
 *
 * list(): precomputed NoteMeta (content/vnotes/datasets/generated/dataset-meta.json), kept equal to metaOf(build) by
 *   src/test/vnotesDatasets.test.ts (refresh with VN_UPDATE=1). Only a dataset that is in index.json but not in the stored
 *   meta (a new dataset without authored content) is built on the fly, through the lazy loader.
 * load(key): lazy import of ../datasets/load (builders, authored content per dataset, generated data):
 *   - Northwind schema via loadSchema() (lib/data getJSON; the prerender injects a filesystem fetcher);
 *   - built-in datasets: schema, row counts, sample rows and query results precomputed in generated/<id>.json;
 *   - unknown datasets: DDL read from /data/datasets/<id>.sql and parsed (status "partial").
 * No dataset SQL is bundled and no PGlite runs at page view.
 */
import type { NoteMeta, NoteProvider, VisualNote } from "../types";
import { metaOf } from "../types";
import { getJSON } from "../../data";
import storedMeta from "../../../content/vnotes/datasets/generated/dataset-meta.json";
import labStore from "../../../content/vnotes/datasets/generated/lab.json";
import type { DatasetNoteDeps } from "../datasets/load";
import type { DatasetIndexEntry } from "../datasets/types";

const STORED = storedMeta as NoteMeta[];
/** Lab dataset notes (D-01): `dataset:lab-<slug>`, metadata kept equal to the build by src/test/vnotesLabDatasets.test.ts. */
const LAB_META = (labStore as { meta: NoteMeta[] }).meta;
const core = () => import("../datasets/load");

let overrides: Partial<DatasetNoteDeps> | null = null;
const cache = new Map<string, Promise<VisualNote | null>>();

/** Tests (and a future build step) can swap any dependency. Clears the cache. Pass null to restore the defaults. */
export function configureDatasetNotes(next: Partial<DatasetNoteDeps> | null) {
  overrides = next;
  cache.clear();
}

async function deps(): Promise<DatasetNoteDeps> {
  const { DEFAULT_DATASET_DEPS } = await core();
  return overrides ? { ...DEFAULT_DATASET_DEPS, ...overrides } : DEFAULT_DATASET_DEPS;
}

export function loadDatasetNote(key: string): Promise<VisualNote | null> {
  let hit = cache.get(key);
  if (!hit) {
    hit = key.startsWith("lab-")
      ? import("../datasets/labLoad").then((m) => m.loadLabDatasetNote(key))
      : Promise.all([core(), deps()]).then(([m, d]) => m.loadDatasetNoteWith(key, d));
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
  }
  return hit;
}

export const datasetProvider: NoteProvider = {
  kind: "dataset",
  list: async (): Promise<NoteMeta[]> => {
    // Stored meta is valid only for the default authored content; a test that swaps `authored` builds everything.
    if (overrides?.authored) {
      const { datasetEntries } = await core();
      const notes = await Promise.all((await datasetEntries(await deps())).map((e) => loadDatasetNote(e.id)));
      return notes.filter((n): n is VisualNote => !!n).map(metaOf);
    }
    const index = await (overrides?.index ? overrides.index() : getJSON<DatasetIndexEntry[]>("/data/datasets/index.json").catch(() => []));
    // Keep stored entries only while their dataset is still shipped (Northwind always is).
    const ids = new Set(["northwind", ...index.map((d) => d.id)]);
    const stored = STORED.filter((m) => ids.has(m.datasetId ?? ""));
    const known = new Set(stored.map((m) => m.datasetId));
    const extra = index.filter((d) => !known.has(d.id));
    if (!extra.length) return [...stored, ...LAB_META];
    const built = await Promise.all(extra.map((d) => loadDatasetNote(d.id)));
    return [...stored, ...built.filter((n): n is VisualNote => !!n).map(metaOf), ...LAB_META];
  },
  load: loadDatasetNote,
};
