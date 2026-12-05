/**
 * CSV for the pipeline: written with the existing pyDatasets.tableToCsv (RFC 4180, NULL = empty cell) and read with the
 * existing lab/etl.ts parseCsv + csvProfile.ts headerNames (the one CSV parser the site already uses for uploads).
 */
import { tableToCsv } from "../../pyDatasets";
import { VFS_LIMITS } from "../../virtualFs";

/** CSV text of raw rows; throws when it would not fit one Python data file (VFS_LIMITS.MAX_DATA_FILE_BYTES). */
export function rowsToCsv(columns: string[], rows: (string | number | null)[][]): string {
  const r = tableToCsv(columns, rows, VFS_LIMITS.MAX_DATA_FILE_BYTES);
  if (r.truncated) throw new Error(`The data is larger than ${VFS_LIMITS.MAX_DATA_FILE_BYTES / 1024} KB, the limit of one Python data file.`);
  return r.csv;
}

/** UTF-8 size of the rows written as CSV (no cap). */
export function sourceBytes(columns: string[], rows: (string | null)[][]): number {
  return new TextEncoder().encode(tableToCsv(columns, rows, Number.MAX_SAFE_INTEGER).csv).length;
}
