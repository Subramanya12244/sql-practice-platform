/**
 * Result-set comparison for grading — a port of backend/app/utils/result_compare.py
 * so the public site grades in the browser with the same rules.
 *
 * Values are compared by column type when the caller passes PostgreSQL's type ids (`fields[].dataTypeID`, see ColumnTypes):
 * numbers numerically (rounded to 1e-6, so float noise is ignored; integers and very large values exactly), text exactly
 * ('00042' is not 42, ' x' is not 'x'). Without types each value is read by its JavaScript type, and only a string in
 * PostgreSQL's own NUMERIC output form is read as a number.
 */
import type { ResultDiagnosis } from "../../types";

export type { ResultDiagnosis };

export interface ComparisonResult {
  match: boolean;
  message: string;
  feedback: string[];
  yourRowCount: number;
  expectedRowCount: number;
}

/** PostgreSQL type ids of each result's columns (`fields[i].dataTypeID`). Optional everywhere: callers without them keep the untyped rules. */
export interface ColumnTypes {
  user?: (number | undefined)[];
  expected?: (number | undefined)[];
}

const MISMATCH = "Your query runs successfully, but the result does not match the expected result.";
const CORRECT = "Correct! Your query produces the expected result.";

/** int8, int2, int4, oid, float4, float8, numeric. */
const NUMERIC_TYPES = new Set([20, 21, 23, 26, 700, 701, 1700]);
/** text, varchar, "char", name: compared exactly. */
const TEXT_TYPES = new Set([25, 1043, 18, 19]);
/** char(n): PostgreSQL itself ignores its trailing pad spaces when comparing. */
const BPCHAR = 1042;

/** Keys for values that are not ordinary numbers or text (a text cell never starts with NUL). */
const SPECIAL = "\u0000";
/** PostgreSQL's NUMERIC text output: no padding, no leading zeros, no exponent. */
const CANONICAL_DECIMAL = /^-?(0|[1-9]\d*)(\.\d+)?$/;

function numberKey(n: number): unknown {
  if (Number.isNaN(n)) return `${SPECIAL}NaN`;
  if (!Number.isFinite(n)) return `${SPECIAL}${n > 0 ? "" : "-"}Infinity`;
  if (Number.isInteger(n)) return n === 0 ? 0 : n;
  const r = Math.round(n * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

function bigintKey(n: bigint): unknown {
  return n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : `${SPECIAL}${n}`;
}

/** A decimal string: as a number while that is exact enough (|x| < 1e15), otherwise as its exact digits. */
function decimalKey(s: string): unknown {
  const t = s.trim();
  if (/^-?(nan|infinity|inf)$/i.test(t)) return numberKey(Number(t.replace(/^(-?)inf$/i, "$1Infinity").replace(/^nan$/i, "NaN")));
  if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return s;
  const [intPart] = t.replace(/^[-+]/, "").split(".");
  if (intPart.replace(/^0+/, "").length < 16) return numberKey(Number(t));
  const exact = t.replace(/^\+/, "").replace(/^(-?)0+(?=\d)/, "$1");
  return `${SPECIAL}${exact.includes(".") ? exact.replace(/0+$/, "").replace(/\.$/, "") : exact}`;
}

/** Untyped normalization (a value whose column type is unknown). */
export function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return numberKey(value);
  if (typeof value === "bigint") return bigintKey(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? `${SPECIAL}Invalid Date` : value.toISOString();
  if (typeof value === "string") {
    // NUMERIC columns arrive as strings in PostgreSQL's canonical form; only that form is a number, so '00042' and ' 42' stay text.
    if (CANONICAL_DECIMAL.test(value)) return decimalKey(value);
    return value;
  }
  if (Array.isArray(value)) return value.map(normalizeValue);
  return JSON.stringify(value);
}

/** Normalize one cell by its column's PostgreSQL type id (falls back to normalizeValue for other types). */
export function normalizeCell(value: unknown, typeId?: number): unknown {
  if (value === null || value === undefined) return null;
  if (typeId !== undefined) {
    if (NUMERIC_TYPES.has(typeId)) {
      if (typeof value === "number") return numberKey(value);
      if (typeof value === "bigint") return bigintKey(value);
      if (typeof value === "string") return decimalKey(value);
    }
    if (TEXT_TYPES.has(typeId) && typeof value === "string") return value;
    if (typeId === BPCHAR && typeof value === "string") return value.replace(/ +$/, "");
  }
  return normalizeValue(value);
}

function rowKey(row: unknown[], types?: (number | undefined)[]): string {
  return JSON.stringify(row.map((v, i) => normalizeCell(v, types?.[i])));
}

const normalizeColumns = (cols: string[]) => cols.map((c) => c.trim().toLowerCase());

export interface OrderKey {
  column: string;
  desc: boolean;
}

/** Column indexes for ORDER BY keys, or null if any key isn't an output column/ordinal. */
function keyIndexes(columns: string[], keys: OrderKey[]): number[] | null {
  const cols = normalizeColumns(columns);
  const idx = keys.map((k) => (/^\d+$/.test(k.column) ? Number(k.column) - 1 : cols.indexOf(k.column.toLowerCase())));
  return idx.every((i) => i >= 0 && i < cols.length) ? idx : null;
}

/**
 * @param orderBy  the reference query's top-level ORDER BY keys. When given, rows that tie on
 *                 those keys may appear in any order; otherwise ordering is compared strictly.
 * @param types    optional column type ids of both results: values are then compared by column type.
 */
export function compareResults(
  userColumns: string[],
  userRows: unknown[][],
  expectedColumns: string[],
  expectedRows: unknown[][],
  sortRequired = false,
  orderBy: OrderKey[] | null = null,
  types: ColumnTypes = {},
): ComparisonResult {
  const base = { yourRowCount: userRows.length, expectedRowCount: expectedRows.length };
  const u = normalizeColumns(userColumns);
  const e = normalizeColumns(expectedColumns);

  if (u.length !== e.length || u.some((c, i) => c !== e[i])) {
    return {
      ...base,
      match: false,
      message: MISMATCH,
      feedback: [
        "Check your column names and column order.",
        `Your columns: ${userColumns.join(", ") || "(none)"}`,
        `Expected columns: ${expectedColumns.join(", ")}`,
      ],
    };
  }

  if (userRows.length !== expectedRows.length) {
    return {
      ...base,
      match: false,
      message: MISMATCH,
      feedback: [
        `Your query returned: ${userRows.length} rows`,
        `Expected result: ${expectedRows.length} rows`,
        "Check:",
        "• Your filtering conditions",
        "• Your grouping logic",
        "• Whether duplicate rows are being preserved",
      ],
    };
  }

  const userKeys = userRows.map((r) => rowKey(r, types.user));
  const expectedKeys = expectedRows.map((r) => rowKey(r, types.expected));

  const sameMultiset = () => {
    const a = [...userKeys].sort();
    const b = [...expectedKeys].sort();
    return a.every((k, i) => k === b[i]);
  };
  const keyIdx = sortRequired && orderBy?.length ? keyIndexes(expectedColumns, orderBy) : null;

  if (keyIdx) {
    if (!sameMultiset()) {
      return {
        ...base,
        match: false,
        message: MISMATCH,
        feedback: ["Row values do not match.", "Check:", "• Your filtering conditions", "• Your grouping logic", "• Whether duplicate rows are being preserved"],
      };
    }
    // Both results come from PostgreSQL, so their sequences of sort-key values must agree;
    // rows that tie on every key may legitimately appear in either order.
    const seq = (rows: unknown[][], t?: (number | undefined)[]) => rows.map((r) => JSON.stringify(keyIdx.map((i) => normalizeCell(r[i], t?.[i]))));
    const u = seq(userRows, types.user);
    const e = seq(expectedRows, types.expected);
    if (u.some((k, i) => k !== e[i])) {
      const keys = orderBy!.map((k) => `${k.column}${k.desc ? " DESC" : ""}`).join(", ");
      return {
        ...base,
        match: false,
        message: MISMATCH,
        feedback: ["The rows are right, but the order is not.", `Expected order: ORDER BY ${keys}`],
      };
    }
  } else if (sortRequired) {
    if (userKeys.some((k, i) => k !== expectedKeys[i])) {
      return {
        ...base,
        match: false,
        message: MISMATCH,
        feedback: [
          "Results differ — ordering may be required.",
          "Check:",
          "• Your ORDER BY clause",
          "• Your filtering and grouping logic",
          "• Column values and sort direction",
        ],
      };
    }
  } else {
    if (!sameMultiset()) {
      return {
        ...base,
        match: false,
        message: MISMATCH,
        feedback: [
          "Row values do not match.",
          "Check:",
          "• Your filtering conditions",
          "• Your grouping logic",
          "• Whether duplicate rows are being preserved",
        ],
      };
    }
  }

  return { ...base, match: true, message: CORRECT, feedback: [] };
}

/**
 * Multiset difference between two results with the same column count: rows the
 * expected result has that yours lacks, and rows you return that it doesn't.
 */
export function rowDiff(userRows: unknown[][], expectedRows: unknown[][], sample = 5, types: ColumnTypes = {}) {
  const ek = (r: unknown[]) => rowKey(r, types.expected);
  const uk = (r: unknown[]) => rowKey(r, types.user);
  const counts = new Map<string, number>();
  for (const r of expectedRows) counts.set(ek(r), (counts.get(ek(r)) ?? 0) + 1);
  const extra: unknown[][] = [];
  for (const r of userRows) {
    const k = uk(r);
    const n = counts.get(k) ?? 0;
    if (n > 0) counts.set(k, n - 1);
    else extra.push(r);
  }
  const missing: unknown[][] = [];
  const left = new Map(counts);
  for (const r of expectedRows) {
    const k = ek(r);
    const n = left.get(k) ?? 0;
    if (n > 0) {
      missing.push(r);
      left.set(k, n - 1);
    }
  }
  return { missing: missing.slice(0, sample), extra: extra.slice(0, sample), missingCount: missing.length, extraCount: extra.length };
}

/**
 * Explain *why* two results differ, in terms a learner can act on. Every statement is
 * derived from the two result sets; nothing is guessed about the SQL itself.
 */
export function diagnose(
  userColumns: string[],
  userRows: unknown[][],
  expectedColumns: string[],
  expectedRows: unknown[][],
  types: ColumnTypes = {},
): string[] {
  return diagnoseResults(userColumns, userRows, expectedColumns, expectedRows, types).map((d) => d.message);
}

const isNum = (v: unknown): v is number => typeof v === "number";
const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);

/** diagnose() with a `kind` per statement (SubmitResult.diagnosis). */
export function diagnoseResults(
  userColumns: string[],
  userRows: unknown[][],
  expectedColumns: string[],
  expectedRows: unknown[][],
  types: ColumnTypes = {},
): ResultDiagnosis[] {
  const out: ResultDiagnosis[] = [];
  const say = (kind: ResultDiagnosis["kind"], message: string, column?: string) => out.push(column ? { kind, message, column } : { kind, message });
  const u = normalizeColumns(userColumns);
  const e = normalizeColumns(expectedColumns);
  if (u.join() !== e.join()) {
    if (u.length === e.length && [...u].sort().join() === [...e].sort().join()) {
      say("columns", `Same columns, different order — expected: ${expectedColumns.join(", ")}.`);
    } else if (u.length === e.length) {
      const renames = e.map((c, i) => (u[i] !== c ? `${userColumns[i]} → ${expectedColumns[i]}` : null)).filter(Boolean);
      say("columns", `Rename column(s): ${renames.join(", ")} (use AS).`);
    } else {
      const missing = e.filter((c) => !u.includes(c));
      const extra = u.filter((c) => !e.includes(c));
      if (missing.length) say("columns", `Missing column(s): ${missing.join(", ")}.`);
      if (extra.length) say("columns", `Unexpected column(s): ${extra.join(", ")}.`);
    }
    return out;
  }

  // Values compare exactly by type (' Germany' is not 'Germany', text '5' is not 5). When the rows would match under the old loose
  // rules, name the column and the reason instead of a generic "rows differ".
  const loose = looseDiagnosis(userColumns, userRows, expectedRows, types);
  if (loose.length) return loose;

  const un = userRows.map((r) => r.map((v, i) => normalizeCell(v, types.user?.[i])));
  const en = expectedRows.map((r) => r.map((v, i) => normalizeCell(v, types.expected?.[i])));
  const ukeys = un.map((r) => JSON.stringify(r));
  const ekeyList = en.map((r) => JSON.stringify(r));
  const ekeys = new Set(ekeyList);
  const udistinct = new Set(ukeys).size;
  const edistinct = ekeys.size;
  const sameDistinct = udistinct === edistinct && ukeys.every((k) => ekeys.has(k));
  if (udistinct < ukeys.length && sameDistinct && edistinct === expectedRows.length) {
    say(
      "duplicates",
      `Your result has ${ukeys.length - udistinct} duplicate row(s) but otherwise the right rows — a join may be multiplying rows (fan-out), DISTINCT/GROUP BY is missing, or UNION ALL keeps duplicates that UNION removes.`,
    );
    return out;
  }
  if (sameDistinct && ukeys.length < ekeyList.length && udistinct === ukeys.length) {
    say(
      "duplicates",
      `Your result has the right distinct rows but ${ekeyList.length - ukeys.length} fewer duplicate(s) — UNION or DISTINCT removes repeated rows that the expected result keeps (UNION ALL keeps them).`,
    );
    return out;
  }

  const d = rowDiff(userRows, expectedRows, 1000, types);
  if (!d.missingCount && !d.extraCount) {
    if (userRows.length) say("order", "Same rows, wrong order — check your ORDER BY (columns, direction and tie-breaks).");
    return out;
  }

  // Numeric columns: every non-null value on both sides is a number after normalization.
  const cols = expectedColumns.length;
  const numericCol = [...Array(cols).keys()].map((i) => {
    const vals = [...un.map((r) => r[i]), ...en.map((r) => r[i])].filter((v) => v !== null);
    return vals.length > 0 && vals.every(isNum);
  });

  // Same rows apart from small numeric differences: pair rows on their non-numeric cells, then compare the numbers.
  if (userRows.length === expectedRows.length && numericCol.some(Boolean)) {
    const groups = (rows: unknown[][]) => {
      const m = new Map<string, unknown[][]>();
      for (const r of rows) {
        const k = JSON.stringify(r.map((v, i) => (numericCol[i] ? (v === null ? null : "#") : v)));
        m.set(k, [...(m.get(k) ?? []), r]);
      }
      for (const list of m.values()) list.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      return m;
    };
    const gu = groups(un);
    const ge = groups(en);
    let maxDiff = 0;
    // Which numeric columns differ at all: when only one does, the diagnosis names it (`column`, display only).
    const diffCols = new Set<number>();
    let ok = gu.size === ge.size;
    for (const [k, list] of ge) {
      const mine = gu.get(k);
      if (!ok || !mine || mine.length !== list.length) { ok = false; break; }
      list.forEach((r, j) => r.forEach((v, i) => {
        if (numericCol[i] && isNum(v) && isNum(mine[j][i])) {
          const diff = Math.abs(v - (mine[j][i] as number));
          maxDiff = Math.max(maxDiff, diff);
          if (diff > 0) diffCols.add(i);
        }
      }));
    }
    if (ok && maxDiff > 0 && maxDiff <= 0.011) {
      say("rounding", `Right rows, but the numbers differ only by rounding (by at most ${fmt(maxDiff)}) — check rounding and casting (ROUND(…::numeric, 2), integer division, and whether you round before or after aggregating).`, diffCols.size === 1 ? expectedColumns[[...diffCols][0]] : undefined);
      return out;
    }
  }

  const missing = d.missing;
  if (d.missingCount && !d.extraCount) {
    const unmatched = missing.every((r) => r.some((v, i) => {
      const n = normalizeCell(v, types.expected?.[i]);
      return n === null || (numericCol[i] && n === 0);
    }));
    // Missing rows that tie with a returned row on a (non-id) numeric column: ROW_NUMBER / LIMIT kept only one of the tied rows.
    const tieCol = [...Array(cols).keys()].find((i) => numericCol[i] && !/(^|_)id$/i.test(e[i]) && missing.every((r) => {
      const v = normalizeCell(r[i], types.expected?.[i]);
      return isNum(v) && v !== 0 && un.some((x) => x[i] === v);
    }));
    if (unmatched) {
      say(
        "unmatched_rows",
        `${d.missingCount} expected row(s) are missing, and they look like rows with no match (NULL or 0 where a joined value would be) — an INNER JOIN drops them; did you mean LEFT JOIN (or RIGHT / FULL JOIN)?`,
      );
    }
    if (tieCol !== undefined) {
      say(
        "ties",
        `${d.missingCount} expected row(s) are missing that tie with a row you returned on ${expectedColumns[tieCol]} — ROW_NUMBER() or LIMIT keeps only one of tied rows; RANK() / DENSE_RANK() or a filter on the MAX keeps them all.`,
      );
    }
    if (!unmatched && tieCol === undefined) {
      say("missing_rows", `${d.missingCount} expected row(s) are missing — a filter may be too strict, or an INNER JOIN is dropping rows without a match (LEFT JOIN keeps them).`);
    }
    return out;
  }
  if (d.extraCount && !d.missingCount) {
    const allNullish = d.extra.every((r) => r.some((v) => v === null));
    say(
      "extra_rows",
      allNullish
        ? `You return every expected row plus ${d.extraCount} extra, each with a NULL — an outer join keeps unmatched rows the expected result drops (INNER JOIN), or a filter is missing.`
        : `You return every expected row plus ${d.extraCount} extra — a filter is missing or too loose.`,
    );
    return out;
  }

  // Both missing and extra rows: pair rows that agree on every column but one, to name the exact difference.
  let rounding = 0;
  let nullVsZero = 0;
  // Missing rows that pair with an extra row differing in one column only, and which column that was.
  let paired = 0;
  const pairCols = new Set<number>();
  // Extra rows some missing row paired with: what is left over on either side is a separate difference (H2, below).
  const pairedExtra = new Set<number>();
  for (const m of d.missing) {
    for (const [xi, x] of d.extra.entries()) {
      const diffAt = [...Array(cols).keys()].filter((i) => JSON.stringify(normalizeCell(m[i], types.expected?.[i])) !== JSON.stringify(normalizeCell(x[i], types.user?.[i])));
      if (diffAt.length !== 1) continue;
      paired++;
      pairedExtra.add(xi);
      pairCols.add(diffAt[0]);
      const a = normalizeCell(m[diffAt[0]], types.expected?.[diffAt[0]]);
      const b = normalizeCell(x[diffAt[0]], types.user?.[diffAt[0]]);
      if (isNum(a) && isNum(b) && Math.abs(a - b) <= Math.max(0.011, Math.abs(a) * 1e-4)) rounding++;
      else if ((a === 0 && b === null) || (a === null && b === 0)) nullVsZero++;
      break;
    }
  }
  // Every differing row differs in the same single column: name it (display only; the messages are unchanged).
  const oneCol = paired === d.missingCount && paired === d.extraCount && pairCols.size === 1 ? expectedColumns[[...pairCols][0]] : undefined;
  if (rounding) say("rounding", `${rounding} row(s) differ only by rounding — check ROUND(…::numeric, 2) and where you round (before or after aggregating).`, oneCol);
  if (nullVsZero) say("null_vs_zero", `${nullVsZero} row(s) differ only by NULL vs 0 — COALESCE(…, 0) turns a missing aggregate into 0 (or the other way round).`, oneCol);
  // Rows that differ only by rounding or NULL vs 0 can sit next to rows that are missing or extra outright (a filter as well as a
  // rounding difference). Say so, so the lines above are never read as the whole story; then no single clause is blamed
  // (lib/clauseDiff.ts). Only when the full lists were compared (rowDiff above samples up to 1000 rows).
  if ((rounding || nullVsZero) && d.missing.length === d.missingCount && d.extra.length === d.extraCount) {
    const missingLeft = d.missingCount - paired;
    const extraLeft = d.extraCount - pairedExtra.size;
    if (missingLeft > 0) say("missing_rows", `${missingLeft} other expected row(s) are missing from your result as well.`);
    if (extraLeft > 0) say("extra_rows", `${extraLeft} other row(s) in your result are not in the expected result.`);
  }
  if (!rounding && !nullVsZero) say("mismatch", `${d.missingCount} expected row(s) are missing and ${d.extraCount} unexpected row(s) appear — compare the samples below.`, oneCol);
  return out;
}

/** A cell under the loose rules (trimmed text, numeric-looking text read as a number): only to explain an exact mismatch. */
function looseCell(v: unknown, typeId?: number): unknown {
  if (typeof v === "string") {
    const t = v.trim();
    return /^[-+]?\d+(\.\d+)?$/.test(t) ? decimalKey(t) : t;
  }
  return normalizeCell(v, typeId);
}

const multiset = (vals: unknown[]) => vals.map((v) => JSON.stringify(v)).sort().join("\u0001");

/**
 * Same rows under the loose rules but not exactly: per column, "differs only in spaces" or "is text where a number is expected"
 * (or the other way round). Empty when the loose rows differ too, or when nothing loose explains it.
 */
function looseDiagnosis(columns: string[], userRows: unknown[][], expectedRows: unknown[][], types: ColumnTypes): ResultDiagnosis[] {
  if (userRows.length !== expectedRows.length || !userRows.length) return [];
  const lu = userRows.map((r) => JSON.stringify(r.map((v, i) => looseCell(v, types.user?.[i]))));
  const le = expectedRows.map((r) => JSON.stringify(r.map((v, i) => looseCell(v, types.expected?.[i]))));
  if (multiset(lu) !== multiset(le)) return [];
  const out: ResultDiagnosis[] = [];
  columns.forEach((name, i) => {
    const su = userRows.map((r) => normalizeCell(r[i], types.user?.[i]));
    const se = expectedRows.map((r) => normalizeCell(r[i], types.expected?.[i]));
    if (multiset(su) === multiset(se)) return;
    const isNumber = (vals: unknown[]) => vals.some((v) => typeof v === "number");
    const isText = (vals: unknown[]) => vals.some((v) => typeof v === "string" && !v.startsWith(SPECIAL));
    if (isText(su) && isNumber(se) && !isNumber(su)) {
      out.push({ kind: "type", message: `Column ${name} is text but the expected answer is a number — check your cast (or drop the one to text).` });
    } else if (isNumber(su) && isText(se) && !isNumber(se)) {
      out.push({ kind: "type", message: `Column ${name} is a number but the expected answer is text — check your cast (TO_CHAR, ::text, LPAD).` });
    } else {
      out.push({ kind: "spaces", message: `Column ${name} differs only in spaces (leading, trailing or padding) — check TRIM, CHAR(n) padding or how you build the text.` });
    }
  });
  return out;
}
