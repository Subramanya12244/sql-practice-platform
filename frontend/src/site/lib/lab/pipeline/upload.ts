/**
 * Learner CSV upload. Caps are checked before anything is parsed (bytes) and right after (rows). Parsing reuses the site's one
 * CSV reader (lab/etl.ts parseCsv; csvProfile.ts headerNames for repeated column names). Nothing is sent anywhere.
 */
import { headerNames } from "../../csvProfile";
import { parseCsv } from "../etl";
import { VFS_LIMITS } from "../../virtualFs";
import type { LoadedScenario, PipelineSource } from "./types";

/**
 * maxBytes: one Python data file (VFS_LIMITS.MAX_DATA_FILE_BYTES, 256 KB), so an upload also fits the Python transform.
 * maxRows: the Phase 6 per-table row budget (PHASE6_CONTRACT.md "Budgets": keep a table under ~5k rows).
 */
export const UPLOAD_LIMITS = { maxBytes: VFS_LIMITS.MAX_DATA_FILE_BYTES, maxRows: 5000 } as const;

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

/** A learner CSV as the scenario's source. Missing columns are not refused here: Validate reports them (and fails). */
export function parseUpload(loaded: LoadedScenario, text: string, name = "upload.csv"): PipelineSource {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > UPLOAD_LIMITS.maxBytes) throw new UploadError(`The file is ${Math.ceil(bytes / 1024)} KB; the limit is ${UPLOAD_LIMITS.maxBytes / 1024} KB.`);
  // Count physical lines first so a huge file is refused before the parser builds objects for every row.
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== "").length;
  if (lines - 1 > UPLOAD_LIMITS.maxRows * 2) throw new UploadError(`The file has more than ${UPLOAD_LIMITS.maxRows.toLocaleString("en-US")} rows; the limit is ${UPLOAD_LIMITS.maxRows.toLocaleString("en-US")}.`);
  let objs: Record<string, unknown>[];
  try {
    objs = parseCsv(text);
  } catch (e) {
    throw new UploadError(e instanceof Error ? e.message : "The CSV could not be read.");
  }
  const columns = headerNames(text);
  if (!columns.length || columns.every((c) => c === "")) throw new UploadError("The first line must be a header with the column names.");
  if (new Set(columns).size !== columns.length) throw new UploadError("Two columns have the same name in the header. Rename one and try again.");
  if (objs.length === 0) throw new UploadError("No data rows found. The first line must be the header, followed by at least one row.");
  if (objs.length > UPLOAD_LIMITS.maxRows) throw new UploadError(`The file has ${objs.length.toLocaleString("en-US")} rows; the limit is ${UPLOAD_LIMITS.maxRows.toLocaleString("en-US")}.`);
  const rows = objs.map((o) => columns.map((c) => {
    const v = String(o[c] ?? "");
    return v === "" ? null : v;
  }));
  return { kind: "upload", scenario: loaded.scenario.id, name, columns, rows, bytes };
}
