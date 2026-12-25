/**
 * Data inspector logic for the Python Debug Studio (docs/editor-debug/briefs/E6_PY_VISUAL.md §5, §6). Pure: no React, engine or
 * runtime import, so it is cheap to test and safe to load inside the lazy debug chunk.
 *
 * Everything here compares two *recorded previews* (lib/visual/pyTrace.ts keeps DataFrames at 10 rows × 8 columns, Series at 12
 * values, ndarrays at 8 × 8 or 12 values). A difference outside the preview cannot be seen, and the UI says so with
 * `previewScope`. The broadcasting explainer applies NumPy's shape rules to shapes that were recorded; it is an explanation from
 * recorded shapes, not a trace of the operation itself.
 */
import type { DebugDataPreview, DebugVariable } from "./types";

/** A variable as the Python adapter fills it in. `size` = the container's real length when the recorder knew it. */
export type InspectVariable = DebugVariable & { size?: number };

/** A recorded snapshot of one variable at an earlier step of the same frame (see `PyInspector.snapshotBefore`). */
export interface PySnapshot {
  step: number;
  line: number;
  file?: string;
  variable: InspectVariable;
  /** The next recorded snapshot of the variable after `step` in the same frame (equals the asked step when they are adjacent). */
  nextStep: number;
  /** Lines that this frame ran from `step` up to (not including) `nextStep`, oldest first, at most 20. */
  ranLines: { line: number; file?: string }[];
  /** Some steps between the two snapshots were sampled away, so other lines may have run in between. */
  gap: boolean;
}

/**
 * Optional extension the Python adapter implements on top of `DebugAdapter` (the shell feature-detects it with `isPyInspector`).
 * It reads the finished recording only; it never runs anything.
 */
export interface PyInspector {
  /**
   * The closest snapshot of `name` before `step` in the same activation of frame `frameId` (default: the innermost frame at
   * `step`). With `changedOnly`, the closest one whose recorded value differs from the value at `step`. Null when none exists.
   */
  snapshotBefore(name: string, step: number, frameId?: string, opts?: { changedOnly?: boolean }): PySnapshot | null;
}

export function isPyInspector(a: unknown): a is PyInspector {
  return !!a && typeof (a as Partial<PyInspector>).snapshotBefore === "function";
}

/* ───────────── preview helpers ───────────── */

/** What part of the data a comparison could see, in plain words. */
export function previewScope(kind: DebugDataPreview["kind"]): string {
  if (kind === "dataframe") return "Compared within the recorded preview (first 10 rows × 8 columns)";
  if (kind === "series") return "Compared within the recorded preview (first 12 values)";
  return "Compared within the recorded preview (first 8 × 8 values; 12 for a 1-D array)";
}

export const formatShape = (shape: number[]) => `(${shape.join(", ")}${shape.length === 1 ? "," : ""})`;

/** Missing cell text as the adapter writes it (pandas NA / NaN / None arrive as `<NA>` or their repr). */
export const isMissingText = (c: string | null | undefined) => c === null || c === undefined || c === "<NA>" || c === "nan" || c === "NaN" || c === "None" || c === "NaT";

function columnsOf(d: DebugDataPreview): string[] {
  if (d.kind === "series") return [d.columns?.[0] ?? "value"];
  if (d.columns) return d.columns;
  return (d.rows?.[0] ?? []).map((_, i) => String(i));
}

function dtypesOf(d: DebugDataPreview): string[] {
  if (d.dtypes) return d.dtypes;
  if (d.dtype) return columnsOf(d).map(() => d.dtype!);
  return [];
}

/**
 * Missing values per column. DataFrames carry whole-column counts from the recorder (`exact: true`); Series only have the preview,
 * so their count covers the preview cells (`exact: false`).
 */
export function missingCounts(d: DebugDataPreview): { counts: number[]; exact: boolean } | null {
  if (d.missing) return { counts: d.missing, exact: true };
  if (d.kind !== "series" || !d.rows) return null;
  return { counts: [d.rows.filter((r) => isMissingText(r[0])).length], exact: false };
}

/* ───────────── DataFrame / Series comparison ───────────── */

export interface DataDiff {
  /** The value changed kind (for example a DataFrame became a Series). */
  kindChanged?: { from: DebugDataPreview["kind"]; to: DebugDataPreview["kind"] };
  shape: { before: number[]; after: number[] };
  /** Row difference (after − before) from the recorded shapes. */
  rowsDelta: number;
  /** Column difference for DataFrames, null otherwise. */
  colsDelta: number | null;
  addedColumns: string[];
  removedColumns: string[];
  dtypeChanges: { column: string; from: string; to: string }[];
  /** Cells whose text differs, matched by index label and column name, within both previews. */
  changedCells: { index: string; column: string; before: string; after: string }[];
  /** Changed cells beyond the cap (counted, not listed). */
  changedCellsMore: number;
  /** Missing counts for columns present on either side, where the count is known on at least one side. */
  missing: { column: string; before: number | null; after: number | null }[];
  missingExact: boolean;
  /** Index labels added / removed within the previews, and whether the shared labels changed order. Null when no index was recorded. */
  index: { added: string[]; removed: string[]; reordered: boolean } | null;
  /** Either preview shows only part of the data. */
  partial: boolean;
  /** Nothing differs that the previews and shapes can show. */
  same: boolean;
}

const sameList = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Compare two recorded DataFrame / Series previews (pure). Duplicate index labels match by first occurrence. */
export function compareData(before: DebugDataPreview, after: DebugDataPreview, cellCap = 50): DataDiff {
  const cb = columnsOf(before);
  const ca = columnsOf(after);
  const tb = dtypesOf(before);
  const ta = dtypesOf(after);
  const addedColumns = ca.filter((c) => !cb.includes(c));
  const removedColumns = cb.filter((c) => !ca.includes(c));
  const dtypeChanges: DataDiff["dtypeChanges"] = [];
  ca.forEach((c, i) => {
    const j = cb.indexOf(c);
    if (j < 0 || tb[j] === undefined || ta[i] === undefined || tb[j] === ta[i]) return;
    dtypeChanges.push({ column: c, from: tb[j], to: ta[i] });
  });

  // Cells: rows matched by index label (position when no index was recorded), columns by name.
  const ib = before.index ?? (before.rows ?? []).map((_, i) => String(i));
  const ia = after.index ?? (after.rows ?? []).map((_, i) => String(i));
  const rowOf = new Map<string, number>();
  ib.forEach((l, i) => { if (!rowOf.has(l)) rowOf.set(l, i); });
  const changedCells: DataDiff["changedCells"] = [];
  let changedCellsMore = 0;
  const seenAfter = new Set<string>();
  ia.forEach((label, ri) => {
    if (seenAfter.has(label)) return;
    seenAfter.add(label);
    const rb = rowOf.get(label);
    if (rb === undefined) return;
    ca.forEach((col, ci) => {
      const cj = cb.indexOf(col);
      if (cj < 0) return;
      const x = before.rows?.[rb]?.[cj];
      const y = after.rows?.[ri]?.[ci];
      if (x === undefined || y === undefined || x === y) return;
      if (isMissingText(x) && isMissingText(y)) return;
      if (changedCells.length < cellCap) changedCells.push({ index: label, column: col, before: x, after: y });
      else changedCellsMore++;
    });
  });

  const mb = missingCounts(before);
  const ma = missingCounts(after);
  const missing: DataDiff["missing"] = [];
  for (const col of [...cb, ...addedColumns]) {
    const b = mb ? mb.counts[cb.indexOf(col)] ?? null : null;
    const a = ma ? ma.counts[ca.indexOf(col)] ?? null : null;
    if (b === null && a === null) continue;
    missing.push({ column: col, before: cb.includes(col) ? b : null, after: ca.includes(col) ? a : null });
  }

  let index: DataDiff["index"] = null;
  if (before.index || after.index) {
    const sb = new Set(ib);
    const sa = new Set(ia);
    const shared = ia.filter((l) => sb.has(l));
    const sharedBefore = ib.filter((l) => sa.has(l));
    index = { added: ia.filter((l) => !sb.has(l)), removed: ib.filter((l) => !sa.has(l)), reordered: !sameList(shared, sharedBefore) };
  }

  const kindChanged = before.kind !== after.kind ? { from: before.kind, to: after.kind } : undefined;
  const rowsDelta = (after.shape[0] ?? 0) - (before.shape[0] ?? 0);
  const colsDelta = before.kind === "dataframe" && after.kind === "dataframe" ? (after.shape[1] ?? 0) - (before.shape[1] ?? 0) : null;
  const missingChanged = missing.some((m) => m.before !== m.after);
  const same = !kindChanged && sameList(before.shape, after.shape) && !addedColumns.length && !removedColumns.length && !dtypeChanges.length
    && !changedCells.length && !changedCellsMore && !missingChanged && !(index && (index.added.length || index.removed.length || index.reordered))
    && sameList(cb, ca);
  return {
    kindChanged, shape: { before: before.shape, after: after.shape }, rowsDelta, colsDelta, addedColumns, removedColumns, dtypeChanges,
    changedCells, changedCellsMore, missing, missingExact: !!(mb?.exact ?? true) && !!(ma?.exact ?? true), index,
    partial: before.truncated || after.truncated, same,
  };
}

/* ───────────── transformation hints ───────────── */

/** pandas methods the inspector names when they appear on the line that ran (brief §5). */
export const TRANSFORM_METHODS = ["dropna", "fillna", "merge", "join", "concat", "groupby", "assign", "query", "sort_values", "astype", "pivot_table", "melt"] as const;
export type TransformMethod = (typeof TRANSFORM_METHODS)[number];

/**
 * The known pandas methods called on a source line, in the order they appear (text match on the line: `.assign(`, `pd.concat(`).
 * Text inside string literals and after `#` is ignored so `df.query("x.merge(1)")` names only `query`.
 */
export function detectTransforms(lineText: string): TransformMethod[] {
  const code = stripStringsAndComment(lineText);
  const out: TransformMethod[] = [];
  const re = /\b([A-Za-z_]\w*)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const name = m[1] as TransformMethod;
    if ((TRANSFORM_METHODS as readonly string[]).includes(name)) {
      const before = code.slice(0, m.index).trimEnd();
      // A method call (`.assign(`) or a pandas function (`pd.concat(`); a bare `join(` of the learner's own is not pandas.
      if (before.endsWith(".")) out.push(name);
    }
  }
  return out;
}

function stripStringsAndComment(s: string): string {
  let out = "";
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === "\\") { out += "  "; i++; continue; }
      if (c === q) { q = null; out += c; continue; }
      out += " ";
      continue;
    }
    if (c === "#") break;
    if (c === "'" || c === '"') { q = c; out += c; continue; }
    out += c;
  }
  return out;
}

/* ───────────── NumPy ───────────── */

export type BroadcastResult =
  | { ok: true; shape: number[] }
  | { ok: false; /** Axis counted from the right (0 = last axis) where the sizes clash. */ axisFromEnd: number; sizes: [number, number]; reason: string };

/**
 * NumPy broadcasting of two shapes: align on the right; each pair of sizes must be equal or one of them 1; a missing leading axis
 * counts as 1. Returns the result shape, or where and why they are incompatible.
 */
export function broadcastShapes(a: number[], b: number[]): BroadcastResult {
  const n = Math.max(a.length, b.length);
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const x = a[a.length - 1 - k] ?? 1;
    const y = b[b.length - 1 - k] ?? 1;
    if (x === y || x === 1 || y === 1) out.unshift(x === 1 ? y : x);
    else return { ok: false, axisFromEnd: k, sizes: [x, y], reason: `sizes ${x} and ${y} on the ${ordinalFromEnd(k)} axis are different and neither is 1` };
  }
  return { ok: true, shape: out };
}

/** Fold `broadcastShapes` over several shapes (left to right). */
export function broadcastAll(shapes: number[][]): BroadcastResult {
  let acc: BroadcastResult = { ok: true, shape: shapes[0] ?? [] };
  for (let i = 1; i < shapes.length && acc.ok; i++) acc = broadcastShapes(acc.shape, shapes[i]);
  return acc;
}

function ordinalFromEnd(k: number): string {
  if (k === 0) return "last";
  if (k === 1) return "second-to-last";
  return `${k + 1}th-from-last`;
}

/** Step-by-step explanation of the broadcasting rule for two shapes (plain sentences, for the explainer). */
export function explainBroadcast(a: number[], b: number[]): string[] {
  const n = Math.max(a.length, b.length);
  const pa = [...Array(n - a.length).fill(1), ...a];
  const pb = [...Array(n - b.length).fill(1), ...b];
  const lines: string[] = [];
  if (a.length !== b.length) lines.push(`Align the shapes on the right: ${formatShape(a)} becomes ${formatShape(pa)} and ${formatShape(b)} becomes ${formatShape(pb)} (missing leading axes count as 1).`);
  for (let i = 0; i < n; i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === y) lines.push(`Axis ${i}: both are ${x}, so it stays ${x}.`);
    else if (x === 1 || y === 1) lines.push(`Axis ${i}: ${x} and ${y}; the size-1 side is stretched to ${x === 1 ? y : x}.`);
    else { lines.push(`Axis ${i}: ${x} and ${y} differ and neither is 1, so NumPy raises "operands could not be broadcast together".`); break; }
  }
  return lines;
}

/** How an array's shape changed between two recorded values. */
export function shapeChange(before: number[], after: number[]): "same" | "reshape" | "transpose" | "resize" {
  if (sameList(before, after)) return "same";
  const size = (s: number[]) => s.reduce((p, x) => p * x, 1);
  if (before.length > 1 && sameList([...before].reverse(), after)) return "transpose";
  return size(before) === size(after) ? "reshape" : "resize";
}

/**
 * Array variables used on the right-hand side of a source line (word match; the assignment target is skipped so `c = a + b`
 * names `a` and `b`). Returns those with a recorded shape.
 */
export function arrayOperands(lineText: string, arrays: { name: string; shape: number[] }[]): { name: string; shape: number[] }[] {
  const code = stripStringsAndComment(lineText);
  const assign = /^\s*[A-Za-z_][\w.,\s[\]]*?(?:\+|-|\*|\/|@|%|\*\*|\/\/)?=(?!=)/.exec(code);
  const rhs = assign ? code.slice(assign[0].length) : code;
  const used: { name: string; shape: number[] }[] = [];
  const words = new Set(rhs.match(/[A-Za-z_]\w*/g) ?? []);
  // An augmented assignment (`a += b`) also reads its target.
  if (assign && /[+\-*/@%]=$/.test(assign[0].trimEnd())) for (const w of assign[0].match(/[A-Za-z_]\w*/g) ?? []) words.add(w);
  for (const a of arrays) if (words.has(a.name)) used.push(a);
  return used;
}
