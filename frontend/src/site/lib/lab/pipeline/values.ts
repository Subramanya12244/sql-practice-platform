/**
 * Value rules shared by Validate (raw text) and Load (transform output). One definition of "readable as int / money / date",
 * so the two stages cannot disagree. Canonical text follows CANONICAL_RULES (lib/lab/contract.ts) via loader.canonCell.
 */
import type { Cell, ColumnType } from "../contract";
import { canonCell } from "../datasets/loader";

const INT = /^-?\d+$/;
const MONEY = /^-?\d+(\.\d{1,2})?$/;
const MONEY_COMMA = /^-?\d+,\d{1,2}$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in YYYY-MM-DD. */
export function isIsoDate(s: string): boolean {
  const m = ISO.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

export type RawVerdict =
  | { kind: "null" }
  | { kind: "ok"; value: string; whitespace: boolean; decimalComma: boolean }
  | { kind: "type" | "bad-date"; whitespace: boolean };

/**
 * Classify one raw cell. Empty or blank = null. Surrounding spaces and (money only) a decimal comma are repairable: the
 * repaired canonical text is returned. Anything else that does not read as the type is a type error (dates: bad-date).
 */
export function readRaw(raw: string | null | undefined, type: ColumnType): RawVerdict {
  if (raw === null || raw === undefined) return { kind: "null" };
  const t = raw.trim();
  if (t === "") return { kind: "null" };
  const whitespace = t !== raw;
  switch (type) {
    case "int":
      return INT.test(t) ? { kind: "ok", value: String(Number(t)), whitespace, decimalComma: false } : { kind: "type", whitespace };
    case "money":
      if (MONEY.test(t)) return { kind: "ok", value: Number(t).toFixed(2), whitespace, decimalComma: false };
      if (MONEY_COMMA.test(t)) return { kind: "ok", value: Number(t.replace(",", ".")).toFixed(2), whitespace, decimalComma: true };
      return { kind: "type", whitespace };
    case "date":
      return isIsoDate(t) ? { kind: "ok", value: t, whitespace, decimalComma: false } : { kind: "bad-date", whitespace };
    default:
      return { kind: "ok", value: t, whitespace, decimalComma: false };
  }
}

/**
 * Strict typing of a transform output cell for Load: no repairs (a raw " 42" or "12,50" is a type violation; the Transform
 * should have cleaned it). Returns canonical text, null for NULL / "", or undefined when the value is not of the type.
 * Numbers from SQL (int) or pandas (int, float with an integral or two-decimal value) are accepted.
 */
export function typedCell(v: Cell | boolean | undefined, type: ColumnType): string | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return undefined;
    if (type === "int") return Number.isInteger(v) ? String(v) : undefined;
    if (type === "money") return Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? v.toFixed(2) : undefined;
    if (type === "text") return String(v);
    return undefined;
  }
  if (typeof v !== "string") return type === "text" ? String(v) : undefined;
  switch (type) {
    case "int":
      return INT.test(v) ? String(Number(v)) : /^-?\d+\.0+$/.test(v) ? String(Number(v)) : undefined;
    case "money":
      return MONEY.test(v) ? Number(v).toFixed(2) : undefined;
    case "date":
      return isIsoDate(v) ? v : undefined;
    default:
      return v;
  }
}

/** Integer cents of canonical money text, exact (no float sums). */
export function cents(money: string): bigint {
  const neg = money.startsWith("-");
  const [w, f = ""] = money.replace("-", "").split(".");
  const c = BigInt(w) * 100n + BigInt((f + "00").slice(0, 2));
  return neg ? -c : c;
}

export function moneyText(c: bigint): string {
  const neg = c < 0n;
  const a = neg ? -c : c;
  return `${neg ? "-" : ""}${a / 100n}.${String(a % 100n).padStart(2, "0")}`;
}

/** SQL literal of canonical text for a column type (values were typed first, so only text needs quoting). */
export function sqlLiteral(v: string | null, type: ColumnType): string {
  if (v === null) return "NULL";
  if (type === "int") return String(Number(v));
  return `'${v.replace(/'/g, "''")}'`;
}

export { canonCell };
