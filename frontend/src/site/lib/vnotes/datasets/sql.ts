/** SQL helpers shared by the dataset content tests and generator (pure). */
import type { Cell } from "../types";
import type { DatasetSample } from "./types";

export const sampleSql = (s: DatasetSample) =>
  `SELECT ${s.columns.join(", ")} FROM ${s.table}${s.where ? ` WHERE ${s.where}` : ""} ORDER BY ${s.orderBy} LIMIT ${s.limit}`;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * PGlite values → note cells, the way the result grid shows them: dates as YYYY-MM-DD, timestamps as YYYY-MM-DD HH:MM:SS
 * (PGlite returns timestamp-without-time-zone as a UTC Date), numeric stays the exact decimal string, bigint becomes a number.
 */
export function toCell(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) {
    const d = `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    const h = v.getUTCHours(), m = v.getUTCMinutes(), s = v.getUTCSeconds();
    return h || m || s ? `${d} ${pad(h)}:${pad(m)}:${pad(s)}` : d;
  }
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  return JSON.stringify(v);
}
