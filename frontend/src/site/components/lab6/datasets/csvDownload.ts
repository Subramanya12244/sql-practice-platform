/**
 * Client-side CSV download: the text comes from the one loader's toCsv (RFC 4180, NULL as an empty cell), the file name from
 * datasetCsvName (the same name the Python virtual FS uses). No server: a Blob and an object URL.
 */
import type { DatasetDoc } from "../../../lib/lab/contract";
import { toCsv } from "../../../lib/lab/datasets/loader";
import { datasetCsvName } from "../../../lib/pyDatasets";

export interface CsvFile {
  name: string;
  text: string;
}

export function csvFile(doc: DatasetDoc, table: string): CsvFile {
  return { name: datasetCsvName(doc.id, table), text: toCsv(doc, table) };
}

export interface DownloadEnv {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
  document: Document;
}

const browserEnv = (): DownloadEnv => ({
  createObjectURL: (b) => URL.createObjectURL(b),
  revokeObjectURL: (u) => URL.revokeObjectURL(u),
  document,
});

/** Builds the CSV, clicks a temporary download link, and frees the object URL. Returns the file it offered. */
export function downloadCsv(doc: DatasetDoc, table: string, env: DownloadEnv = browserEnv()): CsvFile {
  const file = csvFile(doc, table);
  const url = env.createObjectURL(new Blob([file.text], { type: "text/csv;charset=utf-8" }));
  const a = env.document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.rel = "noopener";
  a.style.display = "none";
  env.document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    // Revoke on the next task: some browsers start the download asynchronously after the click.
    setTimeout(() => env.revokeObjectURL(url), 0);
  }
  return file;
}
