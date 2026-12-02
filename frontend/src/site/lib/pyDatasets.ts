/**
 * PY-020: turn one table of a site dataset into CSV text for the Python workspace.
 * The workspace holds a data file up to VFS_LIMITS.MAX_DATA_FILE_BYTES, so a large table is sampled: the first rows that fit
 * (deterministic, so the same table always gives the same file and results can be compared between sessions).
 */
import type { SqlDb } from "./sqlRunner";

export interface TableCsv {
  csv: string;
  rowsIncluded: number;
  rowsTotal: number;
  truncated: boolean;
}

const enc = new TextEncoder();
const bytes = (s: string) => enc.encode(s).length;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (v instanceof Date) {
    const iso = v.toISOString();
    s = iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  } else if (typeof v === "object") s = JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x));
  else s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV with a header row. At most `maxBytes` (UTF-8) are written; the header is always kept. */
export function tableToCsv(columns: string[], rows: unknown[][], maxBytes: number): TableCsv {
  let csv = `${columns.map(cell).join(",")}\n`;
  let size = bytes(csv);
  let included = 0;
  for (const row of rows) {
    const line = `${row.map(cell).join(",")}\n`;
    const n = bytes(line);
    if (size + n > maxBytes) break;
    csv += line;
    size += n;
    included++;
  }
  return { csv, rowsIncluded: included, rowsTotal: rows.length, truncated: included < rows.length };
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Never read more rows than a data file could ever hold: the cap is a few thousand rows even for narrow tables. */
const SCAN_ROWS = 20000;

/** Read one table (a plain identifier, never free text) and return it as sampled CSV. `rowsTotal` is the real row count. */
export async function fetchTableCsv(db: SqlDb, table: string, maxBytes: number): Promise<TableCsv> {
  if (!IDENT.test(table)) throw new Error(`"${table}" is not a valid table name.`);
  const [count] = await db.exec(`SELECT count(*) FROM "${table}"`, { rowMode: "array" });
  const total = Number((count.rows[0] as unknown[])[0]);
  const [data] = await db.exec(`SELECT * FROM "${table}" LIMIT ${SCAN_ROWS}`, { rowMode: "array" });
  const r = tableToCsv(data.fields.map((f) => f.name), data.rows as unknown[][], maxBytes);
  return { ...r, rowsTotal: Number.isFinite(total) ? total : r.rowsTotal, truncated: r.truncated || r.rowsIncluded < total };
}

/** `hr` + `employees` gives `hr_employees.csv`. */
export const datasetCsvName = (dataset: string, table: string) => `${dataset}_${table}.csv`;
