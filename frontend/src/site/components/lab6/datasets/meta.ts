/**
 * Dataset metadata for the /datasets pages: everything a page may prerender (titles, context, objectives, licence, table names
 * and row counts), and nothing that is row data. Derived from the canonical DatasetDoc (lib/lab/contract.ts), never authored.
 * Pure and type-only on the contract, so it is safe in the entry chunk.
 */
import type { DatasetDoc } from "../../../lib/lab/contract";
import type { PageData } from "../../../types";

export interface DatasetTableSummary {
  name: string;
  description: string;
  rows: number;
  columns: number;
}

/** One row of the /datasets index. */
export interface DatasetIndexEntry {
  id: string;
  title: string;
  description: string;
  licence: DatasetDoc["licence"]["kind"];
  tables: DatasetTableSummary[];
  outcomes: number;
}

/** The prerendered head of a detail page. */
export interface DatasetMeta extends DatasetIndexEntry {
  context: string;
  objectives: string[];
  licenceText: string;
  licenceSource?: string;
  provenance: DatasetDoc["provenance"];
}

/**
 * Page data the dataset routes add. PageData (types.ts) is owned elsewhere, so these optional fields ride on it through a cast;
 * one optional field on PageData would remove the cast (left to the integration owner).
 */
export interface DatasetsPageData {
  labDatasets?: DatasetIndexEntry[];
  labDataset?: DatasetMeta;
}
export type WithDatasets = PageData & DatasetsPageData;

export function indexEntry(doc: DatasetDoc): DatasetIndexEntry {
  return {
    id: doc.id,
    title: doc.title,
    description: doc.description,
    licence: doc.licence.kind,
    tables: doc.tables.map((t) => ({ name: t.name, description: t.description, rows: t.rows.length, columns: t.columns.length })),
    outcomes: doc.outcomes.length,
  };
}

export function datasetMeta(doc: DatasetDoc): DatasetMeta {
  return {
    ...indexEntry(doc),
    context: doc.context,
    objectives: [...doc.objectives],
    licenceText: doc.licence.text,
    ...(doc.licence.source ? { licenceSource: doc.licence.source } : {}),
    provenance: { ...doc.provenance },
  };
}

export const totalRows = (e: Pick<DatasetIndexEntry, "tables">) => e.tables.reduce((n, t) => n + t.rows, 0);

/** "1,234" in a fixed locale, so server and browser print the same digits. */
export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

export const datasetPath = (slug: string) => `/datasets/${slug}`;
