/**
 * Dataset note loading (Agent B), imported lazily by providers/datasets.ts on load() only, so the hub's list() never pulls
 * the builders, the authored content or lib/datasets (PGlite runner) into its chunk.
 */
import type { VisualNote } from "../types";
import { getJSON, loadSchema } from "../../data";
import { NORTHWIND_INFO } from "../../datasets";
import { buildDatasetNote } from "./build";
import { fromSchemaJson, parseDdl, type SchemaJsonTable } from "./schema";
import type { DatasetContent, DatasetGenerated, DatasetIndexEntry } from "./types";
import { AUTHORED_DATASETS } from "../../../content/vnotes/datasets";
import labStore from "../../../content/vnotes/datasets/generated/lab.json";

/** Lab dataset with the same id as a practice dataset, from the stored lab metadata (D-02). */
function labNamesake(id: string): { key: string; title: string } | null {
  const m = (labStore as { meta: { id: string; title: string }[] }).meta.find((x) => x.id === `dataset:lab-${id}`);
  return m ? { key: `lab-${id}`, title: m.title.replace(/ \(lab dataset\)$/, "") } : null;
}

export interface DatasetNoteDeps {
  /** Entries of public/data/datasets/index.json (Northwind is added by the loader). */
  index(): Promise<DatasetIndexEntry[]>;
  northwindSchema(): Promise<SchemaJsonTable[]>;
  /** Text of public/data/datasets/<id>.sql. */
  sqlText(id: string): Promise<string>;
  authored: Record<string, () => Promise<{ content: DatasetContent; generated: DatasetGenerated }>>;
}

export const NORTHWIND_ENTRY: DatasetIndexEntry = {
  id: NORTHWIND_INFO.id, title: NORTHWIND_INFO.title, description: NORTHWIND_INFO.description, tables: NORTHWIND_INFO.tables,
};

/** Read a public file as text: fetch in the browser; in Node (prerender, tests) read public/ or the built site directory. */
async function defaultSqlText(id: string): Promise<string> {
  const path = `/data/datasets/${id}.sql`;
  const proc = (globalThis as { process?: { cwd(): string; env: Record<string, string | undefined> } }).process;
  if (typeof window === "undefined" && proc) {
    const fsName = "node:fs/promises";
    const { readFile } = (await import(/* @vite-ignore */ fsName)) as { readFile(p: string, enc: string): Promise<string> };
    for (const root of ["public", proc.env.DF_DIST || "dist-site"]) {
      try {
        return await readFile(`${proc.cwd()}/${root}${path}`, "utf8");
      } catch {
        /* try the next root */
      }
    }
    throw new Error(`Cannot read ${path}`);
  }
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path} (${res.status})`);
  return res.text();
}

export const DEFAULT_DATASET_DEPS: DatasetNoteDeps = {
  index: () => getJSON<DatasetIndexEntry[]>("/data/datasets/index.json").catch(() => []),
  northwindSchema: () => loadSchema() as Promise<SchemaJsonTable[]>,
  sqlText: defaultSqlText,
  authored: AUTHORED_DATASETS,
};

export async function datasetEntries(deps: DatasetNoteDeps): Promise<DatasetIndexEntry[]> {
  const list = await deps.index();
  return [NORTHWIND_ENTRY, ...list.filter((d) => d.id !== NORTHWIND_ENTRY.id)];
}

export async function buildDatasetEntry(entry: DatasetIndexEntry, deps: DatasetNoteDeps): Promise<VisualNote> {
  const authored = deps.authored[entry.id] ? await deps.authored[entry.id]() : null;
  if (entry.id === NORTHWIND_ENTRY.id) {
    return buildDatasetNote({ entry, tables: fromSchemaJson(await deps.northwindSchema()), schemaSource: "public/data/schema.json", content: authored?.content, generated: authored?.generated });
  }
  const schemaSource = `the DDL of public/data/datasets/${entry.id}.sql`;
  const namesake = labNamesake(entry.id);
  if (authored?.generated.schema) {
    return buildDatasetNote({ entry, tables: authored.generated.schema, schemaSource, content: authored.content, generated: authored.generated, labNamesake: namesake });
  }
  let tables: ReturnType<typeof parseDdl> = [];
  try {
    tables = parseDdl(await deps.sqlText(entry.id));
  } catch {
    tables = [];
  }
  return buildDatasetNote({ entry, tables, schemaSource, content: authored?.content, generated: authored?.generated, labNamesake: namesake });
}

export async function loadDatasetNoteWith(key: string, deps: DatasetNoteDeps): Promise<VisualNote | null> {
  const entry = (await datasetEntries(deps)).find((d) => d.id === key);
  return entry ? buildDatasetEntry(entry, deps) : null;
}
