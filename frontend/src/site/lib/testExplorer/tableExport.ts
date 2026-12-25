/**
 * Text forms of a result preview for InlineResults' Copy (TSV, pastes into a spreadsheet) and Export CSV (RFC 4180 quoting).
 * NULL becomes an empty field in both, so it is never confused with the text "NULL". Pure functions.
 */

/** One cell as plain text: NULL → "", objects as JSON, dates as ISO. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString();
  if (typeof v === "object") { try { return JSON.stringify(v); } catch { return String(v); } }
  return String(v);
}

/** Tab-separated, one line per row; tabs and line breaks inside a value become spaces. */
export function toTsv(columns: string[], rows: unknown[][]): string {
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ");
  return [columns.map(clean).join("\t"), ...rows.map((r) => columns.map((_, i) => clean(cellText(r[i]))).join("\t"))].join("\n");
}

/** Comma-separated with RFC 4180 quoting (comma, quote, CR or LF inside a value), CRLF line ends. */
export function toCsv(columns: string[], rows: unknown[][]): string {
  const q = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [columns.map(q).join(","), ...rows.map((r) => columns.map((_, i) => q(cellText(r[i]))).join(","))].join("\r\n");
}
