/**
 * SQL Debug Studio view-models (pure). The SQL panels (components/debug/sql) draw only what these functions return, and these
 * functions read only real stage data: the units and details lib/debug/sqlStages.ts built from a finished stage run, and the
 * physical plan the adapter normalised. When a fact cannot be derived exactly from the rows that ran (a window frame whose
 * order is ambiguous, a key that is not an output column), the result says so instead of guessing.
 *
 * No React, no engine import: everything here is unit tested against independent PGlite queries.
 */
import type { DebugPlanNode, DebugRelation, DebugUnit } from "./types";
import type { CteGraphData, FrameBoundView, SqlDebugUnit, WindowCallView } from "./sqlStages";

/* ───────────────────────────── stage list ───────────────────────────── */

export interface FlowBar {
  input: number | null;
  output: number | null;
  /** Bar widths as fractions (0..1) of the largest count in the list; null when the count was not measured. */
  inFrac: number | null;
  outFrac: number | null;
}

/** Rows in and out per checkpoint, scaled to the largest measured count so bars compare across the whole list. */
export function flowBars(units: Pick<DebugUnit, "inputRows" | "outputRows">[]): FlowBar[] {
  let max = 0;
  for (const u of units) max = Math.max(max, u.inputRows ?? 0, u.outputRows ?? 0);
  const frac = (n: number | null | undefined) => (n === null || n === undefined ? null : max > 0 ? n / max : 0);
  return units.map((u) => ({ input: u.inputRows ?? null, output: u.outputRows ?? null, inFrac: frac(u.inputRows), outFrac: frac(u.outputRows) }));
}

export interface UnitGroup {
  /** The unit's block label (sqlStages blockLabel): "main", a CTE name, or "cte › subquery". */
  block: string;
  kind: "cte" | "main" | "subquery";
  title: string;
  items: { unit: DebugUnit; index: number }[];
}

/** Consecutive units of the same block, with a plain heading: CTE outputs, the main query, subqueries. */
export function groupUnits(units: DebugUnit[]): UnitGroup[] {
  const out: UnitGroup[] = [];
  units.forEach((unit, index) => {
    const block = unit.block ?? "main";
    const last = out[out.length - 1];
    if (last && last.block === block) { last.items.push({ unit, index }); return; }
    const v = (unit as SqlDebugUnit).visual;
    const bk = v?.blockKind;
    const kind: UnitGroup["kind"] = block === "main" || bk === "main" ? "main" : bk === "cte" || bk === "recursive-anchor" || bk === "recursive-step" ? "cte" : "subquery";
    const title = kind === "main" ? "Main query" : kind === "cte" ? `CTE ${block}` : subqueryTitle(bk, block);
    out.push({ block, kind, title, items: [{ unit, index }] });
  });
  return out;
}

function subqueryTitle(kind: string | undefined, block: string): string {
  switch (kind) {
    case "subquery-exists": return "EXISTS subquery";
    case "subquery-in": return "IN subquery";
    case "subquery-any": return "ANY / ALL subquery";
    case "subquery-scalar": return "Scalar subquery";
    case "subquery-from": return `Derived table ${block}`;
    case "lateral": return `LATERAL subquery ${block}`;
    case "setop": case "setop-branch": return "Set operation input";
    default: return `Subquery ${block}`;
  }
}

export interface GraphLayout {
  columns: { id: string; name: string; recursive: boolean; firstUnit: number }[][];
  edges: { from: string; to: string }[];
}

/**
 * Columns for the CTE dependency graph: a node sits one column right of the deepest CTE it reads (longest path), so every edge
 * points rightwards and `main query` ends up last. Cycles cannot occur (PostgreSQL rejects them; recursion is a self edge,
 * which the graph data does not include).
 */
export function layoutCteGraph(g: CteGraphData): GraphLayout {
  const layer = new Map<string, number>();
  const into = (id: string) => g.edges.filter((e) => e.to === id).map((e) => e.from);
  const depth = (id: string, guard = 0): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    if (guard > g.nodes.length) return 0;
    const d = into(id).reduce((m, f) => Math.max(m, depth(f, guard + 1) + 1), 0);
    layer.set(id, d);
    return d;
  };
  g.nodes.forEach((n) => depth(n.id));
  const cols: GraphLayout["columns"] = [];
  for (const n of g.nodes) {
    const d = layer.get(n.id) ?? 0;
    (cols[d] ??= []).push(n);
  }
  return { columns: cols.filter(Boolean), edges: g.edges };
}

/* ───────────────────────────── JOIN ───────────────────────────── */

export interface JoinDiagram {
  type: "inner" | "left" | "right" | "full" | "cross" | "semi" | "anti";
  left: { total: number; matched: number; unmatched: number };
  right: { total: number; matched: number; unmatched: number };
  matchedPairs: number;
  /** Rows the join step outputs: pairs plus the NULL-extended unmatched rows its type keeps. */
  output: number;
  /** Unmatched rows kept with NULLs (LEFT: left rows, RIGHT: right rows, FULL: both). */
  nullExtendedLeft: number;
  nullExtendedRight: number;
  /** Fractions (0..1) of the widest bar, for proportional drawing. */
  scale: number;
  /** One or more left rows matched several right rows (pairs exceed left rows). */
  fanOut: boolean;
  /** Plain one-line formula of how the output count arises. */
  formula: string;
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** The numbers of a two-bar join diagram, from the measured counts only. CROSS: output = left × right. */
export function joinDiagram(join: { leftRows: number; rightRows: number; matchedPairs: number; unmatchedLeft: number; unmatchedRight: number }, type: JoinDiagram["type"], outputRows?: number | null): JoinDiagram {
  const left = { total: join.leftRows, unmatched: join.unmatchedLeft, matched: Math.max(0, join.leftRows - join.unmatchedLeft) };
  const right = { total: join.rightRows, unmatched: join.unmatchedRight, matched: Math.max(0, join.rightRows - join.unmatchedRight) };
  const keepsLeft = type === "left" || type === "full";
  const keepsRight = type === "right" || type === "full";
  const nullExtendedLeft = keepsLeft ? join.unmatchedLeft : 0;
  const nullExtendedRight = keepsRight ? join.unmatchedRight : 0;
  let output: number;
  let formula: string;
  if (type === "cross") {
    output = join.leftRows * join.rightRows;
    formula = `${fmt(join.leftRows)} × ${fmt(join.rightRows)} = ${fmt(output)} rows (every left row with every right row)`;
  } else if (type === "semi" || type === "anti") {
    output = type === "semi" ? left.matched : left.unmatched;
    formula = type === "semi" ? `${fmt(left.matched)} kept (had a match), ${fmt(left.unmatched)} dropped` : `${fmt(left.unmatched)} kept (no match), ${fmt(left.matched)} dropped`;
  } else {
    output = join.matchedPairs + nullExtendedLeft + nullExtendedRight;
    const parts = [`${fmt(join.matchedPairs)} matched pair${join.matchedPairs === 1 ? "" : "s"}`];
    if (keepsLeft) parts.push(`${fmt(nullExtendedLeft)} unmatched left row${nullExtendedLeft === 1 ? "" : "s"} with NULLs`);
    if (keepsRight) parts.push(`${fmt(nullExtendedRight)} unmatched right row${nullExtendedRight === 1 ? "" : "s"} with NULLs`);
    formula = `${parts.join(" + ")} = ${fmt(output)} rows`;
  }
  if (outputRows !== null && outputRows !== undefined && type !== "semi" && type !== "anti") output = outputRows;
  return {
    type, left, right, matchedPairs: join.matchedPairs, output, nullExtendedLeft, nullExtendedRight,
    scale: Math.max(1, join.leftRows, join.rightRows, type === "cross" ? 0 : output),
    fanOut: join.matchedPairs > join.leftRows, formula,
  };
}

/**
 * Which side of each output row was NULL-extended by an outer join: "right" when every column of the right item is NULL in a
 * LEFT/FULL join, "left" when every left column is NULL in a RIGHT/FULL join. Only for ON joins whose left column count is known;
 * otherwise null for every row (nothing is highlighted when the data does not say).
 */
export function nullExtendedSides(rel: DebugRelation, type: string, leftColumns: number | null | undefined): ("left" | "right" | null)[] {
  const n = rel.columns.length;
  if (!leftColumns || leftColumns <= 0 || leftColumns >= n) return rel.rows.map(() => null);
  const allNull = (r: unknown[], from: number, to: number) => { for (let i = from; i < to; i++) if (r[i] !== null && r[i] !== undefined) return false; return true; };
  return rel.rows.map((r) => {
    if ((type === "left" || type === "full") && allNull(r, leftColumns, n)) return "right";
    if ((type === "right" || type === "full") && allNull(r, 0, leftColumns)) return "left";
    return null;
  });
}

/* ───────────────────────────── WHERE / HAVING ───────────────────────────── */

export interface VerdictSplit {
  total: number;
  kept: number;
  removed: number;
  frac: { true: number; false: number; null: number };
}

export function verdictSplit(v: { true: number; false: number; null: number }): VerdictSplit {
  const total = v.true + v.false + v.null;
  const f = (n: number) => (total > 0 ? n / total : 0);
  return { total, kept: v.true, removed: v.false + v.null, frac: { true: f(v.true), false: f(v.false), null: f(v.null) } };
}

/* ───────────────────────────── GROUP BY ───────────────────────────── */

export interface GroupStats {
  groups: number | null;
  /** Group key columns as written, aligned with the stage's _g0, _g1, … columns. */
  keys: { column: string; text: string }[];
  /** rows_in_group over the groups in the preview: smallest, largest, median, and a small histogram. */
  sizes: { min: number; max: number; median: number; shown: number; buckets: { from: number; to: number; groups: number }[] } | null;
  /** The preview holds only some of the groups. */
  partial: boolean;
}

export function groupStats(rel: DebugRelation | null | undefined, groupKeys: string[] | undefined): GroupStats | null {
  if (!rel) return null;
  const keys = rel.columns
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => /^_g\d+$/.test(c.name))
    .map(({ c }) => ({ column: c.name, text: groupKeys?.[Number(c.name.slice(2))] ?? c.name }));
  const col = rel.columns.findIndex((c) => c.name === "rows_in_group");
  let sizes: GroupStats["sizes"] = null;
  if (col >= 0 && rel.rows.length) {
    const xs = rel.rows.map((r) => Number(r[col])).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
    if (xs.length) {
      const min = xs[0];
      const max = xs[xs.length - 1];
      const median = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
      const nb = Math.min(6, max - min + 1);
      const width = Math.max(1, Math.ceil((max - min + 1) / nb));
      const buckets: { from: number; to: number; groups: number }[] = [];
      for (let lo = min; lo <= max; lo += width) buckets.push({ from: lo, to: Math.min(max, lo + width - 1), groups: 0 });
      for (const x of xs) buckets[Math.min(buckets.length - 1, Math.floor((x - min) / width))].groups++;
      sizes = { min, max, median, shown: xs.length, buckets };
    }
  }
  return { groups: rel.exact ? rel.rowCount : null, keys, sizes, partial: rel.truncated || (rel.rowCount !== null && rel.rows.length < rel.rowCount) };
}

/* ───────────────────────────── window frames ───────────────────────────── */

export interface FrameResult {
  /** ok: frame rows are exact. partition-only: the partition is exact but the frame is not determinable. unknown: not even the partition. */
  status: "ok" | "partition-only" | "unknown" | "not-applicable";
  /** Row indexes (into rel.rows) of the selected row's partition, in the window's ORDER BY order when known. */
  partition: number[];
  /** Row indexes inside the frame (empty unless status is ok and the function uses a frame). */
  frame: number[];
  /** Rows tied with the selected row on every ORDER BY key (the row itself included). */
  peers: number[];
  /** LAG / LEAD: the row whose value is read, null when it falls outside the partition, undefined when not exact. */
  offsetTarget?: number | null;
  /** Plain words: why a frame could not be shown, or a caveat. */
  reason?: string;
  /** The preview does not hold every row, so partitions and frames are computed over the shown rows only. */
  partial: boolean;
  /** Frame as words, e.g. "RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW (default with ORDER BY)". */
  frameText: string;
}

const NUMERIC_TYPE = /^(smallint|integer|bigint|int[248]?|numeric|decimal|real|double precision|float[48]?|money|oid)(\(|$)/i;

/** A comparable form of a cell: numbers for numeric columns and numeric values, epoch ms for dates, strings otherwise. */
function sortValue(v: unknown, numeric: boolean): number | string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.getTime();
  if (numeric) { const n = Number(v); return Number.isFinite(n) ? n : String(v); }
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

/** Equality used by PARTITION BY and peer groups: NULLs equal each other. */
function same(a: unknown, b: unknown, numeric: boolean): boolean {
  const x = sortValue(a, numeric);
  const y = sortValue(b, numeric);
  return x === y;
}

function cmp(a: number | string | null, b: number | string | null, desc: boolean, nullsFirst: boolean): number {
  if (a === null || b === null) {
    if (a === b) return 0;
    return (a === null) === nullsFirst ? -1 : 1;
  }
  // Code-point order for text: PGlite (the site's database) uses the C collation.
  const c = typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
  return desc ? -c : c;
}

function boundText(b: FrameBoundView): string {
  switch (b.kind) {
    case "unbounded-preceding": return "UNBOUNDED PRECEDING";
    case "unbounded-following": return "UNBOUNDED FOLLOWING";
    case "current-row": return "CURRENT ROW";
    default: return `${b.offsetText ?? "?"} ${b.kind.toUpperCase()}`;
  }
}

/** The frame as PostgreSQL would read it, with the default spelled out. */
export function describeFrame(w: WindowCallView): string {
  if (!w.frameSensitive) return w.offset ? `${w.fn.toUpperCase()} ignores the frame: it reads the row ${w.offset.rows ?? "?"} ${w.offset.direction === "back" ? "before" : "after"} this one in the partition's order` : `${w.fn}() ignores the frame`;
  const f = w.frame;
  if (f.source === "default") {
    return w.order.length ? "RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW (the default with ORDER BY: up to this row and its ties)" : "the whole partition (the default without ORDER BY)";
  }
  const ex = f.exclude === "no-others" ? "" : ` EXCLUDE ${f.exclude === "current-row" ? "CURRENT ROW" : f.exclude.toUpperCase()}`;
  return f.text || `${f.mode.toUpperCase()} BETWEEN ${boundText(f.start)} AND ${boundText(f.end)}${ex}`;
}

/**
 * The selected row's partition, peers and frame, computed from the window stage's real output rows (PostgreSQL semantics):
 * default frame with ORDER BY = RANGE UNBOUNDED PRECEDING to CURRENT ROW including peers; without ORDER BY = whole partition;
 * explicit ROWS / RANGE / GROUPS with literal offsets and EXCLUDE. A ROWS frame (or LAG/LEAD) whose membership depends on the
 * undefined order of tied rows, a RANGE offset on a non-numeric key, or a key that is not an output column gives
 * "partition-only" or "unknown" with the reason, never a guess.
 */
export function windowFrame(rel: DebugRelation, w: WindowCallView, row: number): FrameResult {
  const partial = rel.truncated || (rel.rowCount !== null && rel.rows.length < rel.rowCount);
  const frameText = describeFrame(w);
  const base = { partial, frameText, frame: [] as number[], peers: [] as number[] };
  if (row < 0 || row >= rel.rows.length) return { ...base, status: "unknown", partition: [], reason: "Select a row of the output." };
  const missingPart = w.partition.find((p) => p.column === null);
  if (missingPart) return { ...base, status: "unknown", partition: [], reason: `The partition key ${missingPart.text} is not a column of this step's output, so the partition cannot be shown from these rows.` };
  const numeric = (col: number) => NUMERIC_TYPE.test(rel.columns[col]?.type ?? "") || typeof rel.rows.find((r) => r[col] !== null && r[col] !== undefined)?.[col] === "number";
  const cur = rel.rows[row];
  const pcols = w.partition.map((p) => p.column as number);
  const members = rel.rows.map((_, i) => i).filter((i) => pcols.every((c) => same(rel.rows[i][c], cur[c], numeric(c))));
  const missingOrder = w.order.find((o) => o.column === null);
  if (missingOrder) {
    return { ...base, status: "partition-only", partition: members, reason: `The ORDER BY key ${missingOrder.text} is not a column of this step's output, so the order inside the partition (and the frame) cannot be shown from these rows.` };
  }
  const keys = w.order.map((o) => ({ col: o.column as number, desc: o.desc, nullsFirst: o.nullsFirst, numeric: numeric(o.column as number) }));
  const keyOf = (i: number) => keys.map((k) => sortValue(rel.rows[i][k.col], k.numeric));
  const compare = (a: number, b: number) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    for (let j = 0; j < keys.length; j++) { const c = cmp(ka[j], kb[j], keys[j].desc, keys[j].nullsFirst); if (c) return c; }
    return 0;
  };
  // Stable sort: ties keep the preview order, but nothing below relies on how ties are ordered unless it says so.
  const sorted = keys.length ? [...members].sort((a, b) => compare(a, b) || a - b) : members;
  // Peer groups: runs of rows equal on every ORDER BY key (without ORDER BY, the whole partition is one peer group).
  const groups: number[][] = [];
  for (const i of sorted) {
    const g = groups[groups.length - 1];
    if (g && compare(g[0], i) === 0) g.push(i); else groups.push([i]);
  }
  const gi = groups.findIndex((g) => g.includes(row));
  const peers = groups[gi] ?? [row];
  const res: FrameResult = { ...base, status: "ok", partition: sorted, peers };
  const AMBIGUOUS = "Rows tie on the ORDER BY value, and PostgreSQL does not define the order of tied rows, so which of them fall inside this frame is not determined. The partition and the tied rows are shown.";

  if (!w.frameSensitive) {
    if (w.offset) {
      // LAG / LEAD read the row `rows` positions away in the partition's order.
      const n = w.offset.rows;
      if (n === null) return { ...res, status: "partition-only", offsetTarget: undefined, reason: "The offset is not a number literal, so the row read is not computed here." };
      if (!keys.length && members.length > 1) return { ...res, status: "partition-only", offsetTarget: undefined, reason: "Without ORDER BY in OVER the row order is not defined, so the row LAG/LEAD reads is not determined." };
      const pos = sorted.indexOf(row);
      const target = w.offset.direction === "back" ? pos - n : pos + n;
      if (peers.length > 1) return { ...res, status: "partition-only", offsetTarget: undefined, reason: AMBIGUOUS };
      if (target < 0 || target >= sorted.length) return { ...res, status: "not-applicable", offsetTarget: null, reason: "No row that far away in this partition: the function returns its default (NULL unless given)." };
      const tg = groups.find((g) => g.includes(sorted[target]));
      if (tg && tg.length > 1) return { ...res, status: "partition-only", offsetTarget: undefined, reason: AMBIGUOUS };
      return { ...res, status: "not-applicable", offsetTarget: sorted[target] };
    }
    return { ...res, status: "not-applicable", reason: w.peerBased ? "Ranking functions ignore the frame; tied rows (peers) get the same rank." : "This function numbers rows and ignores the frame." };
  }

  const f = w.frame;
  // Default frames.
  if (f.source === "default") {
    if (!keys.length) return { ...res, frame: sorted };
    return { ...res, frame: groups.slice(0, gi + 1).flat() };
  }
  const start = f.start;
  const end = f.end;
  let frame: number[];
  if (f.mode === "rows") {
    const unb = start.kind === "unbounded-preceding" && end.kind === "unbounded-following";
    if (unb) frame = sorted;
    else {
      if (!keys.length && members.length > 1) return { ...res, status: "partition-only", reason: "A ROWS frame without ORDER BY in OVER depends on an undefined row order, so it is not shown." };
      const off = (b: FrameBoundView) => (b.kind === "preceding" || b.kind === "following" ? b.offset : 0);
      if (off(start) === null || off(end) === null) return { ...res, status: "partition-only", reason: "A frame offset is not a number literal, so the frame is not computed here." };
      if (peers.length > 1) return { ...res, status: "partition-only", reason: AMBIGUOUS };
      const pos = sorted.indexOf(row);
      const at = (b: FrameBoundView, isStart: boolean) => {
        switch (b.kind) {
          case "unbounded-preceding": return 0;
          case "unbounded-following": return sorted.length - 1;
          case "current-row": return pos;
          case "preceding": return pos - (b.offset as number);
          default: return isStart ? pos + (b.offset as number) : pos + (b.offset as number);
        }
      };
      const lo = Math.max(0, at(start, true));
      const hi = Math.min(sorted.length - 1, at(end, false));
      // The frame's edges must not cut through a group of tied rows, or which tied row is inside is undefined.
      const cuts = (idx: number, edge: "lo" | "hi") => {
        if (idx < 0 || idx >= sorted.length) return false;
        const g = groups.find((gg) => gg.includes(sorted[idx]));
        if (!g || g.length < 2) return false;
        const first = sorted.indexOf(g[0]);
        const last = first + g.length - 1;
        return edge === "lo" ? idx !== first : idx !== last;
      };
      if (lo <= hi && (cuts(lo, "lo") || cuts(hi, "hi"))) return { ...res, status: "partition-only", reason: AMBIGUOUS };
      frame = lo <= hi ? sorted.slice(lo, hi + 1) : [];
    }
  } else if (f.mode === "groups") {
    const off = (b: FrameBoundView) => (b.kind === "preceding" || b.kind === "following" ? b.offset : 0);
    if (off(start) === null || off(end) === null) return { ...res, status: "partition-only", reason: "A frame offset is not a number literal, so the frame is not computed here." };
    const at = (b: FrameBoundView) => {
      switch (b.kind) {
        case "unbounded-preceding": return 0;
        case "unbounded-following": return groups.length - 1;
        case "current-row": return gi;
        case "preceding": return gi - (b.offset as number);
        default: return gi + (b.offset as number);
      }
    };
    const lo = Math.max(0, at(start));
    const hi = Math.min(groups.length - 1, at(end));
    frame = lo <= hi ? groups.slice(lo, hi + 1).flat() : [];
  } else {
    // RANGE.
    const hasOffset = start.kind === "preceding" || start.kind === "following" || end.kind === "preceding" || end.kind === "following";
    if (!hasOffset) {
      const lo = start.kind === "unbounded-preceding" ? 0 : start.kind === "current-row" ? gi : groups.length;
      const hi = end.kind === "unbounded-following" ? groups.length - 1 : end.kind === "current-row" ? gi : -1;
      frame = lo <= hi ? groups.slice(lo, hi + 1).flat() : [];
    } else {
      const k = keys[0];
      if (keys.length !== 1 || !k.numeric) return { ...res, status: "partition-only", reason: "RANGE with an offset is computed here only for one numeric ORDER BY key; this frame is not shown." };
      const offs = [start, end].filter((b) => b.kind === "preceding" || b.kind === "following");
      if (offs.some((b) => b.offset === null || b.offset === undefined)) return { ...res, status: "partition-only", reason: "A RANGE offset is not a number literal (for example an interval), so the frame is not computed here." };
      const v = sortValue(cur[k.col], true);
      if (v === null || typeof v !== "number") {
        // A NULL key: offsets measure from NULL, so the frame is the NULL peers (plus unbounded ends).
        const lo = start.kind === "unbounded-preceding" ? 0 : gi;
        const hi = end.kind === "unbounded-following" ? groups.length - 1 : gi;
        frame = groups.slice(lo, hi + 1).flat();
      } else {
        // "n PRECEDING" means n before in the sort direction: smaller values for ASC, larger for DESC.
        const sign = k.desc ? -1 : 1;
        const lowOk = (x: number) => {
          switch (start.kind) {
            case "unbounded-preceding": return true;
            case "current-row": return sign * (x - v) >= 0;
            case "preceding": return sign * (x - (v - sign * (start.offset as number))) >= 0;
            case "following": return sign * (x - (v + sign * (start.offset as number))) >= 0;
            default: return false;
          }
        };
        const highOk = (x: number) => {
          switch (end.kind) {
            case "unbounded-following": return true;
            case "current-row": return sign * (x - v) <= 0;
            case "preceding": return sign * (x - (v - sign * (end.offset as number))) <= 0;
            case "following": return sign * (x - (v + sign * (end.offset as number))) <= 0;
            default: return false;
          }
        };
        frame = sorted.filter((i) => {
          const x = sortValue(rel.rows[i][k.col], true);
          if (x === null || typeof x !== "number") {
            // NULL keys sit at one end; only an unbounded side reaches them.
            const nullAtStart = k.nullsFirst;
            return nullAtStart ? start.kind === "unbounded-preceding" : end.kind === "unbounded-following";
          }
          return lowOk(x) && highOk(x);
        });
      }
    }
  }
  if (f.exclude === "current-row") frame = frame.filter((i) => i !== row);
  else if (f.exclude === "group") frame = frame.filter((i) => !peers.includes(i));
  else if (f.exclude === "ties") frame = frame.filter((i) => i === row || !peers.includes(i));
  return { ...res, frame };
}

/* ───────────────────────────── correlated subqueries ───────────────────────────── */

export interface VerdictCounts {
  kept: number; dropped: number; unknown: number; total: number;
  /** Counted over the sampled outer rows shown only (the stage evaluated a sample, not every outer row). */
  sampled: boolean;
}

/**
 * EXISTS / IN kept-or-dropped counts from the subquery-eval stage's verdict column (one row per evaluated outer row). When the
 * stage shows only a sample, the counts cover the sample and say so. Null when there is no verdict column or no row.
 */
export function outerVerdicts(rel: DebugRelation | null | undefined): VerdictCounts | null {
  if (!rel || !rel.rows.length) return null;
  const col = rel.columns.findIndex((c) => c.name === "verdict");
  if (col < 0) return null;
  let kept = 0, dropped = 0, unknown = 0;
  for (const r of rel.rows) {
    const v = r[col];
    if (v === true || v === "t" || v === "true") kept++;
    else if (v === null || v === undefined) unknown++;
    else dropped++;
  }
  const sampled = rel.truncated || !rel.exact || rel.rowCount === null || rel.rows.length < rel.rowCount;
  return { kept, dropped, unknown, total: rel.rows.length, sampled };
}

/* ───────────────────────────── recursive CTE ───────────────────────────── */

export interface IterationRow { iteration: number; rowsAdded: number; total: number; frac: number }

/** Rows added per iteration with the running total, scaled to the largest iteration. */
export function iterationTable(its: { iteration: number; rowsAdded: number }[]): IterationRow[] {
  const max = Math.max(1, ...its.map((i) => i.rowsAdded));
  let total = 0;
  return its.map((i) => { total += i.rowsAdded; return { iteration: i.iteration, rowsAdded: i.rowsAdded, total, frac: i.rowsAdded / max }; });
}

/* ───────────────────────────── plan ───────────────────────────── */

export interface PlanRow {
  node: DebugPlanNode;
  depth: number;
  parent: string | null;
  /** totalCost as a fraction of the root's totalCost (cumulative, children included); null without costs. */
  costFrac: number | null;
  /** "Estimated vs actual" ratio, only when ANALYZE measured actual rows. >1: more rows than estimated. */
  mismatch: { ratio: number; direction: "more" | "fewer" } | null;
}

/** Ratio from which estimated against actual rows is flagged (a factor of 10 either way, and at least 10 rows involved). */
export const MISMATCH_FACTOR = 10;

export function planMismatch(n: DebugPlanNode): PlanRow["mismatch"] {
  if (n.actualRows === undefined) return null;
  const est = Math.max(n.estimatedRows, 0);
  const act = Math.max(n.actualRows, 0);
  if (Math.max(est, act) < 10) return null;
  const ratio = Math.max(est, 1) > Math.max(act, 1) ? Math.max(est, 1) / Math.max(act, 1) : Math.max(act, 1) / Math.max(est, 1);
  if (ratio < MISMATCH_FACTOR) return null;
  return { ratio, direction: act > est ? "more" : "fewer" };
}

/** Depth-first rows of the visible plan tree (children of collapsed nodes skipped). */
export function planRows(root: DebugPlanNode | null, collapsed: ReadonlySet<string> = new Set()): PlanRow[] {
  if (!root) return [];
  const rootCost = root.totalCost && root.totalCost > 0 ? root.totalCost : null;
  const out: PlanRow[] = [];
  const walk = (n: DebugPlanNode, depth: number, parent: string | null) => {
    out.push({ node: n, depth, parent, costFrac: rootCost !== null && n.totalCost !== undefined ? Math.min(1, n.totalCost / rootCost) : null, mismatch: planMismatch(n) });
    if (!collapsed.has(n.id)) n.children.forEach((c) => walk(c, depth + 1, n.id));
  };
  walk(root, 0, null);
  return out;
}

export type TreeKey = "ArrowDown" | "ArrowUp" | "ArrowRight" | "ArrowLeft" | "Home" | "End";

/**
 * WAI-ARIA tree keyboard model over the visible rows: Down/Up move, Right expands a collapsed node or enters its first child,
 * Left collapses an open node or moves to the parent, Home/End jump. Returns the new focused id and a toggle request.
 */
export function treeKey(rows: PlanRow[], focused: string, key: TreeKey, collapsed: ReadonlySet<string>): { focus: string; toggle?: string } {
  const i = Math.max(0, rows.findIndex((r) => r.node.id === focused));
  const r = rows[i];
  if (!r) return { focus: focused };
  switch (key) {
    case "ArrowDown": return { focus: rows[Math.min(rows.length - 1, i + 1)].node.id };
    case "ArrowUp": return { focus: rows[Math.max(0, i - 1)].node.id };
    case "Home": return { focus: rows[0].node.id };
    case "End": return { focus: rows[rows.length - 1].node.id };
    case "ArrowRight":
      if (!r.node.children.length) return { focus: r.node.id };
      if (collapsed.has(r.node.id)) return { focus: r.node.id, toggle: r.node.id };
      return { focus: r.node.children[0].id };
    case "ArrowLeft":
      if (r.node.children.length && !collapsed.has(r.node.id)) return { focus: r.node.id, toggle: r.node.id };
      return { focus: r.parent ?? r.node.id };
  }
}

/* ───────────────────────────── cells ───────────────────────────── */

/** Short text for a cell (long values cut; the full text goes in a title). */
export function cellText(v: unknown, max = 80): { text: string; full: string | null } {
  const s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > max ? { text: `${s.slice(0, max - 1)}…`, full: s } : { text: s, full: null };
}
