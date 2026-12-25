/**
 * SQL Debug Studio: the stage runner's result (lib/visual/exec/stageRunner.ts `StageRun`) as Debug Studio units.
 *
 * Every unit is a logical inspection checkpoint: one stage of the query's logical processing order (FROM, JOIN, WHERE, GROUP BY,
 * HAVING, window, SELECT, DISTINCT, ORDER BY, LIMIT), whose relation came from a real query rebuilt from the learner's text
 * (label "executed"), was computed from executed stages ("derived"), or was not run at all ("illustrative", with the reason).
 * It is never presented as PostgreSQL's physical plan; that is the separate EXPLAIN view.
 *
 * Rules kept here:
 *  - Counts come from the captures only. A count that was not measured is null, never estimated.
 *  - Warnings need evidence from the run: a join fan-out warning needs matchedPairs > leftRows and an aggregate after the join in
 *    the same block; a NULL note needs a NULL verdict count above zero. Facts that hold for every query (NULLS LAST is the default
 *    for ASC) are explanations, not warnings.
 *  - Previews are bounded to PREVIEW_ROWS rows.
 *
 * Pure module: types only from the engine, no runtime import.
 */
import type { BlockId, ExecutionStage, FromItem, LogicalClause, QueryAnalysis, QueryBlock, SortKey, SourceRange, WindowCall } from "../sqlviz/types";
import type { Relation, StageCapture, StageRun } from "../visual/exec/stageRunner";
import { PREVIEW_ROWS, type DebugLocation, type DebugRelation, type DebugStageDetail, type DebugUnit } from "./types";

export interface SqlDebugModel {
  units: SqlDebugUnit[];
  details: SqlStageDetail[];
  /** The stage each unit came from (same index as `units`). */
  stages: ExecutionStage[];
}

/* ───────────────────────────── visual extras (E5) ─────────────────────────────
 * Facts the Debug Studio's SQL panels (components/debug/sql) draw from, added under an optional `visual` key so the shared
 * contract (types.ts) stays as it is. Everything here is copied from the run (captures) or the analysis (what the text says);
 * nothing is computed from guesses. The panels' pure view-models live in sqlVisual.ts.
 */

/** Rows the recursive-iteration count looks at (lib/visual/exec/derive.ts ITERATION_ROW_CAP; a test checks they agree). */
export const ITERATION_COUNT_CAP = 2_000;

/** A frame bound with its offset, when the offset is a plain number literal (null when written as something else). */
export interface FrameBoundView {
  kind: "unbounded-preceding" | "preceding" | "current-row" | "following" | "unbounded-following";
  offset?: number | null;
  offsetText?: string;
}

/** One window call as the panels need it: which output columns hold its partition keys, order keys and value. */
export interface WindowCallView {
  key: string;
  text: string;
  fn: string;
  /** False for ranking and offset functions (row_number, rank, lag, …): they ignore the frame. */
  frameSensitive: boolean;
  /** rank / dense_rank / percent_rank / cume_dist: ties (peers) share a value. */
  peerBased: boolean;
  /** Output column holding this call's value, or null when it is not a column of the stage's output. */
  valueColumn: number | null;
  partition: { text: string; column: number | null }[];
  order: { text: string; column: number | null; desc: boolean; nullsFirst: boolean }[];
  frame: { source: "default" | "explicit"; mode: "rows" | "range" | "groups"; start: FrameBoundView; end: FrameBoundView; exclude: "no-others" | "current-row" | "group" | "ties"; text: string };
  /** LAG / LEAD: how many rows back or ahead (null when the offset is not a literal). */
  offset?: { direction: "back" | "ahead"; rows: number | null };
}

export interface OuterRowView {
  outer: Record<string, unknown>;
  verdict?: boolean | null;
  value?: DebugRelation | null;
  error?: string;
}

/** A node of the CTE dependency graph (`main` for the main query); firstUnit is the unit index its block starts at. */
export interface CteGraphNode { id: string; name: string; recursive: boolean; firstUnit: number }
export interface CteGraphData { nodes: CteGraphNode[]; edges: { from: string; to: string }[] }

export interface SqlUnitVisual {
  blockId: string;
  blockKind?: string;
  step: string;
  /** Shared by every unit of a query with two or more CTEs. */
  graph?: CteGraphData;
}

export interface SqlStageVisual {
  step: string;
  blockKind?: string;
  join?: {
    type: "inner" | "left" | "right" | "full" | "cross";
    comma: boolean;
    self: boolean;
    condition: "on" | "using" | "natural" | "none";
    rightName: string;
    /** Columns of the left input at the start of each output row (ON joins only; null when not known from the captures). */
    leftColumns: number | null;
  };
  /** EXISTS / IN / ANY subqueries: a semi-join (kept when it matches) or an anti-join (NOT …). */
  semi?: { kind: "exists" | "in" | "any"; negated: boolean };
  /** GROUP BY / HAVING: the key expressions behind the stage's _g0, _g1, … columns. */
  groupKeys?: string[];
  /** Window stage: the partition expressions behind the partitions relation's _p0, _p1, … columns (first call). */
  partitionKeys?: string[];
  windows?: WindowCallView[];
  perOuterRow?: OuterRowView[];
  /** Uncorrelated scalar subquery: its one value (null when it returned no row). */
  scalar?: { value: unknown; rows: number };
  iterationRows?: DebugRelation | null;
  /** Recursive iteration counting stopped at the cap (the recursion was still adding rows). */
  iterationCapped?: boolean;
  iterationCap?: number;
}

export type SqlDebugUnit = DebugUnit & { visual?: SqlUnitVisual };
export type SqlStageDetail = DebugStageDetail & { visual?: SqlStageVisual };

/** Text of the fan-out warning (also used by tests). */
export const FAN_OUT_WARNING = "Rows were multiplied by this join before aggregation; SUM/COUNT may count a row more than once. If that is intended, ignore this.";

/* ───────────────────────────── locations ───────────────────────────── */

function lineAt(sql: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, sql.length);
  for (let i = 0; i < end; i++) if (sql.charCodeAt(i) === 10) line++;
  return line;
}

/** A source range of the learner's text as a DebugLocation: 0-based offsets (`to` exclusive) and 1-based lines. */
export function locate(sql: string, range: SourceRange): DebugLocation {
  const from = Math.max(0, Math.min(range.start, sql.length));
  const to = Math.max(from, Math.min(range.end, sql.length));
  return { line: lineAt(sql, from), endLine: lineAt(sql, Math.max(from, to - 1)), from, to };
}

/** A 1-based character position (PostgreSQL's error position) as a one-character location. */
export function locatePosition(sql: string, position: number): DebugLocation {
  const from = Math.max(0, Math.min(position - 1, sql.length));
  return { line: lineAt(sql, from), endLine: lineAt(sql, from), from, to: Math.min(from + 1, sql.length) };
}

/** Does the unit's line span contain this 1-based line? */
export function unitHasLine(unit: DebugUnit, line: number): boolean {
  const loc = unit.location;
  return Boolean(loc && line >= loc.line && line <= (loc.endLine ?? loc.line));
}

/* ───────────────────────────── blocks ───────────────────────────── */

/** The top-level CTE a block belongs to (itself or an ancestor), or null for the main query's own blocks. */
function topCte(a: QueryAnalysis, id: BlockId): BlockId | null {
  let b: QueryBlock | undefined = a.blocks[id];
  while (b && b.parentId && b.parentId !== a.rootId) b = a.blocks[b.parentId];
  return b && b.kind === "cte" && b.parentId === a.rootId ? b.id : null;
}

/** Is `id` the block `ancestor` or nested inside it? */
export function withinBlock(a: QueryAnalysis | null, id: BlockId, ancestor: BlockId): boolean {
  if (!a) return id === ancestor;
  let b: QueryBlock | undefined = a.blocks[id];
  for (let guard = 0; b && guard < 256; guard++) {
    if (b.id === ancestor) return true;
    b = b.parentId ? a.blocks[b.parentId] : undefined;
  }
  return false;
}

/**
 * Stages in logical execution order: top-level CTEs first in dependency order (analysis.graph.cteOrder; a CTE nothing reads comes
 * after the used ones), then the main query. Inside one group, by the stage's logical order (children before the clause using them).
 */
export function orderStages(run: StageRun): ExecutionStage[] {
  const a = run.analysis;
  const cteOrder = a?.graph.cteOrder ?? [];
  const rank = (s: ExecutionStage): number => {
    if (!a?.rootId) return 0;
    const top = topCte(a, s.blockId);
    if (!top) return cteOrder.length + 1;
    const i = cteOrder.indexOf(top);
    return i >= 0 ? i : cteOrder.length;
  };
  return run.stages
    .map((s, i) => ({ s, i, r: rank(s) }))
    .sort((x, y) => x.r - y.r || x.s.order.logical - y.s.order.logical || x.i - y.i)
    .map((x) => x.s);
}

/** The logical clause a stage shows (join stages: the clause of their FROM item). */
function clauseFor(b: QueryBlock | undefined, s: ExecutionStage): LogicalClause | undefined {
  if (!b || !s.clause) return undefined;
  if (s.step === "join") {
    const k = joinItemIndex(s);
    return b.clauses.find((c) => c.kind === "join" && c.detail.kind === "join" && c.detail.item === k);
  }
  return b.clauses.find((c) => c.kind === s.clause);
}

function joinItemIndex(s: ExecutionStage): number {
  const m = /#join:(\d+)$/.exec(s.id);
  return m ? Number(m[1]) : -1;
}

function firstJoinIndex(b: QueryBlock): number {
  const i = b.fromItems.findIndex((f) => f.join);
  return i < 0 ? b.fromItems.length : i;
}

/**
 * The CTE and subquery blocks a stage reads (what "step into" enters): FROM items that are CTEs or derived tables, and the
 * subqueries written inside the stage's clause. Empty for stages that read only tables.
 */
export function readsFrom(a: QueryAnalysis | null, s: ExecutionStage): BlockId[] {
  if (!a) return [];
  const b = a.blocks[s.blockId];
  if (!b) return [];
  const out: BlockId[] = [];
  const fromItem = (f: FromItem | undefined) => {
    if (!f) return;
    if (f.source.kind === "table" && f.source.cteId) out.push(f.source.cteId);
    else if (f.source.kind === "derived" || f.source.kind === "values") out.push(f.source.blockId);
  };
  if (s.step === "from") b.fromItems.slice(0, firstJoinIndex(b)).forEach(fromItem);
  else if (s.step === "join") fromItem(b.fromItems[joinItemIndex(s)]);
  else if (s.step === "block-result" || s.step === "subquery-eval") {
    // A block's own result reads what its FROM reads.
    b.fromItems.forEach(fromItem);
  }
  const clause = clauseFor(b, s);
  if (clause) out.push(...clause.subqueryIds);
  return [...new Set(out)].filter((id) => id !== s.blockId && a.blocks[id]);
}

/* ───────────────────────────── relations and counts ───────────────────────────── */

function preview(columns: DebugRelation["columns"], rows: unknown[][], rowCount: number | null, exact: boolean, truncated: boolean): DebugRelation {
  return { columns, rows: rows.slice(0, PREVIEW_ROWS), rowCount, exact, truncated: truncated || rows.length > PREVIEW_ROWS };
}

function fromRelation(r: Relation | undefined): DebugRelation | null {
  if (!r) return null;
  return preview(r.columns, r.rows, r.rowCount, r.rowCount !== null, r.truncated);
}

/** The relation a stage captured, or null when nothing ran (illustrative, error, cancelled). */
function outputOf(c: StageCapture | undefined): DebugRelation | null {
  if (!c || c.status === "error" || c.status === "skipped" || c.status === "cancelled" || c.label === "illustrative") return null;
  const exact = Boolean(c.rowCount?.exact);
  const count = c.rowCount ? c.rowCount.value : c.truncated ? null : c.rows.length;
  return preview(c.columns, c.rows, count, exact || (!c.rowCount && !c.truncated), c.truncated);
}

/** Exact output rows of a stage, or null when not measured. */
function countOf(c: StageCapture | undefined): number | null {
  const r = outputOf(c);
  return r && r.exact ? r.rowCount : null;
}

const fmt = (n: number) => n.toLocaleString("en-US");
const rows = (n: number | null | undefined, noun = "row") => (n === null || n === undefined ? `an unmeasured number of ${noun}s` : `${fmt(n)} ${noun}${n === 1 ? "" : "s"}`);
const list = (xs: string[], max = 6) => (xs.length > max ? `${xs.slice(0, max).join(", ")} and ${xs.length - max} more` : xs.join(", "));

/* ───────────────────────────── explanations ───────────────────────────── */

interface Ctx {
  run: StageRun;
  a: QueryAnalysis | null;
  s: ExecutionStage;
  c: StageCapture | undefined;
  b: QueryBlock | undefined;
  clause: LogicalClause | undefined;
  input: number | null;
  output: number | null;
  warnings: string[];
  notes: string[];
}

function sortKeyText(k: SortKey): string {
  const dir = k.direction.toUpperCase();
  const nulls = k.explicitNulls ? ` NULLS ${k.nulls.toUpperCase()}` : ` (NULLS ${k.nulls.toUpperCase()} by default for ${dir})`;
  return `${k.expr.text} ${dir}${nulls}`;
}

function itemName(f: FromItem): string {
  if (f.source.kind === "table") {
    const name = f.source.name;
    const what = f.source.cteId ? `the CTE ${name}` : name;
    return f.alias && f.alias.toLowerCase() !== name.toLowerCase() ? `${what} (as ${f.alias})` : what;
  }
  if (f.source.kind === "derived") return `the derived table ${f.alias}`;
  if (f.source.kind === "function") return `the function ${f.source.call.text}`;
  return `the VALUES list ${f.alias}`;
}

function explainFrom(x: Ctx): string {
  const b = x.b;
  if (!b) return `FROM reads the input rows: ${rows(x.output)}.`;
  const items = b.fromItems.slice(0, firstJoinIndex(b));
  const names = items.map(itemName);
  if (items.length > 1) return `FROM lists ${list(names)} separated by commas: every combination of their rows (a cross join), ${rows(x.output)} before any filter.`;
  return `FROM reads ${names[0] ?? "the input"}: ${rows(x.output)}. This is the working row set before any join or filter.`;
}

function isSelfJoin(b: QueryBlock, k: number): string | null {
  const f = b.fromItems[k];
  if (!f || f.source.kind !== "table" || f.source.cteId) return null;
  const name = f.source.name.toLowerCase();
  const twin = b.fromItems.slice(0, k).some((g) => g.source.kind === "table" && !g.source.cteId && g.source.name.toLowerCase() === name);
  return twin ? f.source.name : null;
}

function explainJoin(x: Ctx, detail: Partial<DebugStageDetail>): string {
  const b = x.b;
  const k = joinItemIndex(x.s);
  const f = b?.fromItems[k];
  if (!b || !f) return `This join combines rows: ${rows(x.output)}.`;
  const type = f.join?.type ?? "cross";
  const right = itemName(f);
  const self = isSelfJoin(b, k);
  const parts: string[] = [];
  if (self) parts.push(`This is a self-join: ${self} is joined with itself, and the aliases tell the two copies apart.`);
  const how = f.join?.condition.kind === "using" ? `USING (${f.join.condition.columns.join(", ")})` : f.join?.natural ? "NATURAL (every column name both sides share)" : "the ON condition";
  switch (type) {
    case "inner": parts.push(`INNER JOIN ${right} keeps only the row pairs where ${how} is TRUE; rows with no match on either side are dropped.`); break;
    case "left": parts.push(`LEFT JOIN ${right} keeps every left row. A left row with no match is kept once, with NULL in every column of ${right}.`); break;
    case "right": parts.push(`RIGHT JOIN ${right} keeps every row of ${right}. A row of ${right} with no match is kept once, with NULL in the left side's columns.`); break;
    case "full": parts.push(`FULL JOIN ${right} keeps matched pairs plus the unmatched rows of both sides, padded with NULLs.`); break;
    default: parts.push(`${f.comma ? "A comma before" : "CROSS JOIN"} ${right} pairs every row so far with every row of ${right} (no condition), so the row count multiplies.`);
  }
  const j = x.c?.join;
  if (j) {
    detail.join = { ...j, kind: self ? `${type} (self-join)` : type };
    parts.push(`Measured: left side ${rows(j.leftRows)}, ${right} ${rows(j.rightRows)}, ${rows(j.matchedPairs, "matching pair")}; ${rows(j.unmatchedLeft, "left row")} and ${rows(j.unmatchedRight, "right row")} had no match.`);
    if (type === "inner" && j.unmatchedLeft > 0) parts.push(`The ${rows(j.unmatchedLeft, "unmatched left row")} ${j.unmatchedLeft === 1 ? "is" : "are"} not in the output.`);
    if ((type === "left" || type === "full") && j.unmatchedLeft > 0) parts.push(`The ${rows(j.unmatchedLeft, "unmatched left row")} ${j.unmatchedLeft === 1 ? "is" : "are"} kept with NULLs.`);
    if ((type === "right" || type === "full") && j.unmatchedRight > 0) parts.push(`The ${rows(j.unmatchedRight, "unmatched right row")} ${j.unmatchedRight === 1 ? "is" : "are"} kept with NULLs.`);
    // Evidence-based fan-out: some left row matched several right rows, and an aggregate runs later in this block.
    if (j.matchedPairs > j.leftRows && hasAggregate(b)) x.warnings.push(FAN_OUT_WARNING);
  } else if (type !== "cross" && f.join && f.join.condition.kind !== "on") {
    x.notes.push("Match counts are measured for ON joins only; this step shows the joined rows.");
  }
  return parts.join(" ");
}

function hasAggregate(b: QueryBlock): boolean {
  if (b.clauses.some((c) => c.kind === "group-by")) return true;
  const sel = b.clauses.find((c) => c.kind === "select");
  return sel?.detail.kind === "select" ? sel.detail.items.some((i) => i.aggregates.length > 0) : false;
}

function verdictText(x: Ctx, what: "row" | "group"): string {
  const v = x.c?.verdicts;
  if (!v) return "";
  if (v.null > 0) {
    x.warnings.push(`${rows(v.null, what)} ${v.null === 1 ? "was" : "were"} removed because the condition was NULL (unknown), not FALSE.`);
  }
  return ` Kept ${rows(v.true, what)} where it was TRUE; removed ${fmt(v.false)} where it was FALSE and ${fmt(v.null)} where it was NULL.`;
}

function explainWhere(x: Ctx): string {
  const cond = x.clause?.detail.kind === "where" ? ` (${x.clause.detail.predicate.text})` : "";
  return `WHERE${cond} keeps only the rows whose condition is TRUE; FALSE and NULL both remove a row. ${rows(x.input)} came in, ${rows(x.output)} went on.${verdictText(x, "row")}`;
}

function explainGroup(x: Ctx): string {
  const d = x.clause?.detail;
  if (d?.kind === "group-by" && (d.grouping === "implicit" || !d.keys.length)) {
    return `Aggregates without GROUP BY: all ${rows(x.input)} form one group, so the query returns one row (even when no row came in).`;
  }
  const keys = d?.kind === "group-by" ? d.keys.map((k) => k.expr.text) : [];
  return `GROUP BY ${list(keys)} puts rows with equal values into one group (NULL values form one group together). ${rows(x.input)} became ${rows(x.output, "group")}. From here on each row is a group: a column not in GROUP BY can only appear inside an aggregate. The rows_in_group column shows each group's size.`;
}

function explainHaving(x: Ctx): string {
  const cond = x.clause?.detail.kind === "having" ? ` (${x.clause.detail.predicate.text})` : "";
  return `HAVING${cond} filters groups after the aggregates are computed (WHERE filters rows before grouping). ${rows(x.input, "group")} came in, ${rows(x.output, "group")} kept.${verdictText(x, "group")}`;
}

function frameText(x: Ctx, w: WindowCall): string {
  if (!w.frameSensitive) return `${w.fn}() ranks or numbers rows and ignores the frame.`;
  const f = w.spec.frame;
  if (f.source === "default") {
    return w.spec.orderBy.length
      ? "Default frame with ORDER BY: RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, i.e. from the partition's first row up to this row, including rows that tie with it on the ORDER BY value (a running total)."
      : "No ORDER BY in OVER: the frame is the whole partition, so every row of a partition gets the same value.";
  }
  const text = f.range ? x.run.sql.slice(f.range.start, f.range.end) : `${f.mode.toUpperCase()} frame`;
  return `Frame as written: ${text}.`;
}

function explainWindow(x: Ctx, detail: Partial<DebugStageDetail>): string {
  const d = x.clause?.detail;
  const calls = d?.kind === "window" ? d.calls : [];
  const seen = new Set<string>();
  const parts = [`Window functions compute a value per row over a set of related rows, and keep every row (${rows(x.output)}).`];
  const partitions = x.c?.partitions;
  if (partitions) detail.partitions = fromRelation(partitions);
  for (const w of calls) {
    if (seen.has(w.call.key) || seen.size >= 3) continue;
    seen.add(w.call.key);
    const p = w.spec.partitionBy.map((e) => e.text);
    const pText = p.length
      ? `PARTITION BY ${list(p)} splits the rows into ${partitions && partitions.rowCount !== null ? rows(partitions.rowCount, "partition") : "partitions"}.`
      : "No PARTITION BY: all rows form one partition.";
    const o = w.spec.orderBy.length ? ` ORDER BY ${w.spec.orderBy.map(sortKeyText).join(", ")} orders rows inside each partition.` : "";
    parts.push(`${w.call.text}: ${pText}${o} ${frameText(x, w)}`);
  }
  return parts.join(" ");
}

function explainSelect(x: Ctx): string {
  const d = x.clause?.detail;
  const items = d?.kind === "select" ? d.items : [];
  const names = items.map((i) => (i.kind === "star" ? `${i.star?.qualifier ? `${i.star.qualifier}.` : ""}*` : i.outputName));
  const aggs = [...new Set(items.flatMap((i) => i.aggregates.map((g) => `${g.fn.toUpperCase()}${g.star ? "(*)" : ""}`)))];
  const grouped = x.b ? hasAggregate(x.b) : false;
  let text = `SELECT computes the output columns${names.length ? ` (${list(names, 8)})` : ""} for each ${grouped ? "group" : "row"}: ${rows(x.output)}.`;
  if (aggs.length) {
    text += ` Aggregates here: ${list(aggs)}. COUNT(*) counts rows; COUNT(column), SUM, AVG, MIN and MAX skip NULLs.`;
    if (items.some((i) => i.aggregates.some((g) => g.distinct))) text += " DISTINCT inside an aggregate counts each value once.";
  }
  return text;
}

function explainDistinct(x: Ctx): string {
  if (x.s.step === "distinct-on") {
    const keys = x.clause?.detail.kind === "distinct-on" ? x.clause.detail.keys.map((k) => k.text) : [];
    const ordered = x.b?.clauses.some((c) => c.kind === "order-by");
    if (!ordered) x.notes.push("DISTINCT ON without ORDER BY: which row of each group is kept is not defined.");
    return `DISTINCT ON (${list(keys)}) keeps the first row of each group of equal keys, in ORDER BY order: ${rows(x.input)} became ${rows(x.output)}.`;
  }
  const removed = x.input !== null && x.output !== null ? ` (${rows(x.input - x.output, "duplicate")} removed)` : "";
  return `DISTINCT removes duplicate rows (NULLs count as equal here): ${rows(x.input)} became ${rows(x.output)}${removed}.`;
}

function explainOrder(x: Ctx): string {
  const keys = x.clause?.detail.kind === "order-by" ? x.clause.detail.keys.map(sortKeyText) : [];
  return `ORDER BY sorts the rows by ${list(keys)}. Rows that tie on every key may come back in any order. ${rows(x.output)}.`;
}

function explainLimit(x: Ctx): string {
  const b = x.b;
  const parts: string[] = [];
  for (const c of b?.clauses ?? []) {
    if (c.detail.kind === "limit") parts.push(c.detail.literal !== null ? `LIMIT ${c.detail.literal} keeps at most the first ${fmt(c.detail.literal)} rows` : `LIMIT ${c.detail.value?.text ?? ""} caps the rows`);
    if (c.detail.kind === "offset") parts.push(c.detail.literal !== null ? `OFFSET ${c.detail.literal} skips the first ${fmt(c.detail.literal)} rows` : `OFFSET ${c.detail.value?.text ?? ""} skips rows`);
    if (c.detail.kind === "fetch") parts.push(`FETCH FIRST ${c.detail.value?.text ?? "1"} ROWS${c.detail.withTies ? " WITH TIES (also rows tied with the last one)" : ""} keeps the first rows`);
  }
  // The analysis says there is no ORDER BY in this block: which rows are kept is not defined.
  if (b && !b.clauses.some((c) => c.kind === "order-by")) {
    x.warnings.push("LIMIT/OFFSET without ORDER BY: which rows are kept is not defined, and another run may return different rows.");
  }
  return `${parts.length ? parts.join("; ") : "LIMIT/OFFSET keeps part of the rows"}: ${rows(x.input)} came in, ${rows(x.output)} went out.`;
}

function explainSetop(x: Ctx): string {
  const op = x.b?.setOp;
  if (!op) return `The set operation combines its inputs: ${rows(x.output)}.`;
  const name = `${op.op.toUpperCase()}${op.all ? " ALL" : ""}`;
  const what = op.op === "union"
    ? op.all ? "appends the rows of both inputs and keeps duplicates" : "appends the rows of both inputs, then removes duplicate rows"
    : op.op === "intersect" ? `keeps rows that appear in both inputs${op.all ? " (as many times as in both)" : ", once"}` : `keeps rows of the left input that are not in the right input${op.all ? " (counting duplicates)" : ", once"}`;
  return `${name} ${what}. Inputs together: ${rows(x.input)}; result: ${rows(x.output)}. Columns are matched by position, not by name.`;
}

function explainBlock(x: Ctx): string {
  const b = x.b;
  if (!b) return `This block produces ${rows(x.output)}.`;
  const neg = Boolean(b.predicate?.negated);
  switch (b.kind) {
    case "cte":
      return b.cte?.recursive
        ? `WITH RECURSIVE ${b.name}: the anchor part runs once, then the recursive part runs again and again on the rows the previous round added, until a round adds no rows. Result: ${rows(x.output)}.`
        : `WITH ${b.name}: the rows this CTE produces (${rows(x.output)}). Later steps read them by name. PostgreSQL may inline the CTE into the main query; the rows are the same.`;
    case "subquery-exists":
      return neg
        ? `NOT EXISTS works like an anti-join: an outer row is kept only when this subquery returns no row for it. The columns it selects do not matter.`
        : `EXISTS works like a semi-join: an outer row is kept once when this subquery returns at least one row for it. The columns it selects do not matter.`;
    case "subquery-in": {
      if (!neg) return `IN (subquery) works like a semi-join: an outer row is kept once when its value equals one of these ${rows(x.output, "value")}. Duplicates here do not multiply outer rows.`;
      // Evidence: a NULL among the values actually returned makes NOT IN never TRUE.
      const hasNull = (x.c?.rows ?? []).some((r) => r[0] === null);
      if (hasNull && x.c?.label !== "illustrative") x.warnings.push("This subquery returned a NULL, so NOT IN is never TRUE for any outer row and the condition keeps no rows. NOT EXISTS, or WHERE … IS NOT NULL inside the subquery, avoids this.");
      return `NOT IN (subquery) works like an anti-join: an outer row is kept only when its value differs from every one of these ${rows(x.output, "value")}. If the list holds a NULL, NOT IN is never TRUE.`;
    }
    case "subquery-any":
      return `${b.predicate?.operator ?? ""} ${(b.predicate?.quantifier ?? "any").toUpperCase()} compares the outer value with each of these ${rows(x.output, "value")}: ANY/SOME needs one comparison to be TRUE, ALL needs every one.`.trim();
    case "subquery-scalar":
      return `A scalar subquery is used as one value: it must return at most one row of one column (more is an error), and no row gives NULL. Here: ${rows(x.output)}.`;
    case "subquery-from":
      return `A derived table: the outer FROM reads the rows this subquery produces (${rows(x.output)}) like a table.`;
    case "lateral":
      return `LATERAL: this subquery runs once per row of the FROM items before it and may use their columns.`;
    case "setop-branch":
      return `One input of the set operation: ${rows(x.output)}.`;
    case "recursive-anchor":
      return `The anchor of the recursive CTE: it runs once and gives iteration 0 (${rows(x.output)}).`;
    case "recursive-step":
      return "The recursive step runs once per iteration, on the rows the previous iteration added.";
    default:
      return `This block produces ${rows(x.output)}.`;
  }
}

function explainCorrelated(x: Ctx): string {
  const evals = x.c?.perOuterRow?.length ?? 0;
  const kind = x.b ? explainBlock({ ...x, warnings: [], notes: [] }) : "";
  return `This subquery refers to columns of the outer query (correlated), so PostgreSQL evaluates it for each outer row. ${evals ? `Shown for ${rows(evals, "sampled outer row")}; each value is exact for its row.` : "No outer row was evaluated."} ${kind}`.trim();
}

function explainIterations(x: Ctx, detail: Partial<DebugStageDetail>): string {
  const it = x.c?.iterations;
  if (!it?.length) return "The rows each iteration of the recursive CTE added. Iteration 0 is the anchor.";
  detail.iterations = it;
  const shown = it.slice(0, 10).map((i) => `${i.iteration}: ${fmt(i.rowsAdded)}`).join(", ");
  return `Iteration 0 is the anchor (${rows(it[0]?.rowsAdded)}); each later iteration ran the recursive part on the rows the previous one added. Rows added per iteration: ${shown}${it.length > 10 ? ", …" : ""}. ${rows(it.length, "iteration")} produced rows.`;
}

function explainStage(x: Ctx, detail: Partial<DebugStageDetail>): string {
  switch (x.s.step) {
    case "from": return explainFrom(x);
    case "join": return explainJoin(x, detail);
    case "where": return explainWhere(x);
    case "group-by": return explainGroup(x);
    case "having": return explainHaving(x);
    case "window": return explainWindow(x, detail);
    case "select": return explainSelect(x);
    case "distinct": case "distinct-on": return explainDistinct(x);
    case "order-by": return explainOrder(x);
    case "limit": case "offset": case "fetch": return explainLimit(x);
    case "setop": return explainSetop(x);
    case "values": return `VALUES lists literal rows: ${rows(x.output)}.`;
    case "block-result": return explainBlock(x);
    case "subquery-eval": return explainCorrelated(x);
    case "recursive-iteration": return explainIterations(x, detail);
    case "final": return `Your query exactly as written, run once: ${rows(x.output)}. This is the real result; the checkpoints before it are logical steps rebuilt from your text.`;
    default: return x.s.title;
  }
}

/* ───────────────────────────── units ───────────────────────────── */

function unitKind(s: ExecutionStage, b: QueryBlock | undefined): DebugUnit["kind"] {
  switch (s.step) {
    case "from": return "from";
    case "join": return "join";
    case "where": return "where";
    case "group-by": return "group";
    case "having": return "having";
    case "window": return "window";
    case "select": return "select";
    case "distinct": case "distinct-on": return "distinct";
    case "order-by": return "order";
    case "limit": case "offset": case "fetch": return "limit";
    case "setop": return "setop";
    case "values": return "values";
    case "final": return "final";
    case "recursive-iteration": return "cte";
    case "subquery-eval": return "subquery";
    case "block-result":
      if (b?.kind === "cte" || b?.kind === "recursive-anchor" || b?.kind === "recursive-step") return "cte";
      if (b?.kind === "setop" || b?.kind === "setop-branch") return "setop";
      return "subquery";
    default: return "other";
  }
}

function blockLabel(a: QueryAnalysis | null, id: BlockId): string {
  if (!a) return id;
  if (id === a.rootId) return "main";
  const top = topCte(a, id);
  const b = a.blocks[id];
  if (top === id) return b?.name ?? id;
  return b?.name ? b.name : top ? `${a.blocks[top]?.name ?? top} › ${id.split("/").pop()}` : id;
}

/** Input rows: the exact outputs of the stages listed as inputs (null when any input is a table, an outer row or unmeasured). */
function inputCount(s: ExecutionStage, captures: StageRun["results"], ordered: ExecutionStage[], at: number): number | null {
  if (s.step === "final") {
    // The learner's whole query reads what the main query's last checkpoint produced.
    for (let i = at - 1; i >= 0; i--) {
      const p = ordered[i];
      if (p.blockId === s.blockId && p.step !== "final") return countOf(captures[p.id]);
    }
    return null;
  }
  if (!s.inputs.length || s.inputs.some((i) => i.kind !== "stage")) return null;
  let sum = 0;
  for (const i of s.inputs) {
    if (i.kind !== "stage") return null;
    const v = countOf(captures[i.stageId]);
    if (v === null) return null;
    sum += v;
  }
  return sum;
}

/** Implicit clauses have no keyword range: a window step without a WINDOW clause points at its window calls instead. */
function implicitRange(x: Ctx): SourceRange | undefined {
  const d = x.clause?.detail;
  if (d?.kind === "window" && d.calls.length) {
    return { start: Math.min(...d.calls.map((w) => w.call.range.start)), end: Math.max(...d.calls.map((w) => w.call.range.end)) };
  }
  return undefined;
}

/* ───────────────────────────── visual extras ───────────────────────────── */

const RANKING = new Set(["rank", "dense_rank", "percent_rank", "cume_dist"]);
const bare = (key: string) => key.replace(/^.*\./, "").replace(/^"|"$/g, "").toLowerCase();

/**
 * The output column an expression is in: a select item written as exactly this expression (by its canonical key), else a single
 * output column with the same bare name for a plain column reference. Null when it is not (uniquely) in the output.
 */
function columnOf(columns: { name: string }[], items: { expr: { key: string }; outputName: string; kind: string }[], key: string): number | null {
  const byName = (name: string) => {
    const hits = columns.map((c, i) => (c.name.toLowerCase() === name.toLowerCase() ? i : -1)).filter((i) => i >= 0);
    return hits.length === 1 ? hits[0] : null;
  };
  const item = items.find((i) => i.kind !== "star" && i.expr.key === key);
  if (item) return byName(item.outputName);
  return /^[a-z_][a-z0-9_$]*(\.[a-z_][a-z0-9_$]*)?$/.test(key) ? byName(bare(key)) : null;
}

function literalInt(text: string | undefined): number | null {
  if (!text) return null;
  const t = text.trim();
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

function boundView(sql: string, b: WindowCall["spec"]["frame"]["start"]): FrameBoundView {
  if (b.kind !== "preceding" && b.kind !== "following") return { kind: b.kind };
  const text = b.offset ? sql.slice(b.offset.range.start, b.offset.range.end) : undefined;
  return { kind: b.kind, offset: literalInt(text), ...(text ? { offsetText: text } : {}) };
}

function windowViews(x: Ctx, columns: { name: string }[]): WindowCallView[] {
  const d = x.clause?.detail;
  if (d?.kind !== "window") return [];
  const sel = x.b?.clauses.find((c) => c.kind === "select")?.detail;
  const items = sel?.kind === "select" ? sel.items : [];
  // Window calls written only in ORDER BY appear as order_window_N columns (derive.ts), in call order.
  const inSelect = (w: WindowCall) => items.some((i) => w.call.range.start >= i.range.start && w.call.range.end <= i.range.end);
  const orderOnly = d.calls.filter((w) => !inSelect(w));
  const seen = new Set<string>();
  const out: WindowCallView[] = [];
  for (const w of d.calls) {
    if (seen.has(w.call.key)) continue;
    seen.add(w.call.key);
    const fn = w.fn.toLowerCase();
    const oi = orderOnly.indexOf(w);
    const valueColumn = oi >= 0 ? columnOf(columns, [], `order_window_${oi + 1}`) : columnOf(columns, items, w.call.key);
    const f = w.spec.frame;
    const view: WindowCallView = {
      key: w.call.key,
      text: w.call.text,
      fn,
      frameSensitive: w.frameSensitive,
      peerBased: RANKING.has(fn),
      valueColumn,
      partition: w.spec.partitionBy.map((e) => ({ text: e.text, column: columnOf(columns, items, e.key) })),
      order: w.spec.orderBy.map((k) => ({ text: k.expr.text, column: columnOf(columns, items, k.expr.key), desc: k.direction === "desc", nullsFirst: k.nulls === "first" })),
      frame: { source: f.source, mode: f.mode, start: boundView(x.run.sql, f.start), end: boundView(x.run.sql, f.end), exclude: f.exclude, text: f.range ? x.run.sql.slice(f.range.start, f.range.end) : "" },
    };
    if (fn === "lag" || fn === "lead") view.offset = { direction: fn === "lag" ? "back" : "ahead", rows: w.args.length < 2 ? 1 : literalInt(w.args[1]?.text) };
    out.push(view);
  }
  return out;
}

function outerRowView(e: NonNullable<StageCapture["perOuterRow"]>[number]): OuterRowView {
  return {
    outer: e.outer,
    ...(e.verdict !== undefined ? { verdict: e.verdict } : {}),
    ...(e.value ? { value: fromRelation(e.value) } : {}),
    ...(e.error ? { error: e.error } : {}),
  };
}

/** The visual extras of one stage (see SqlStageVisual). Only facts present in the capture or the analysis are copied. */
function visualFor(x: Ctx, run: StageRun): SqlStageVisual {
  const v: SqlStageVisual = { step: x.s.step, ...(x.b ? { blockKind: x.b.kind } : {}) };
  const c = x.c;
  const ran = Boolean(c && c.label !== "illustrative" && c.status !== "error" && c.status !== "skipped" && c.status !== "cancelled");
  if (x.s.step === "join" && x.b) {
    const k = joinItemIndex(x.s);
    const f = x.b.fromItems[k];
    if (f) {
      const type = f.join?.type ?? "cross";
      const condition = f.join ? (f.join.natural ? "natural" : f.join.condition.kind) : "none";
      // With ON, `SELECT *` over the join lists the left input's columns first, then the right item's.
      const leftInput = x.s.inputs[0]?.kind === "stage" ? run.results[x.s.inputs[0].stageId] : undefined;
      const leftColumns = condition === "on" && ran && leftInput && leftInput.columns.length < (c?.columns.length ?? 0) ? leftInput.columns.length : null;
      v.join = { type, comma: f.comma, self: Boolean(isSelfJoin(x.b, k)), condition, rightName: itemName(f), leftColumns };
    }
  }
  const kind = x.b?.kind;
  if ((x.s.step === "block-result" || x.s.step === "subquery-eval") && (kind === "subquery-exists" || kind === "subquery-in" || kind === "subquery-any")) {
    v.semi = { kind: kind === "subquery-exists" ? "exists" : kind === "subquery-in" ? "in" : "any", negated: Boolean(x.b?.predicate?.negated) };
  }
  if ((x.s.step === "group-by" || x.s.step === "having") && x.clause?.detail.kind === "group-by") v.groupKeys = x.clause.detail.keys.map((k) => k.expr.text);
  if (x.s.step === "having") {
    const g = x.b?.clauses.find((cl) => cl.kind === "group-by")?.detail;
    if (g?.kind === "group-by") v.groupKeys = g.keys.map((k) => k.expr.text);
  }
  if (x.s.step === "window" && ran && c) {
    v.windows = windowViews(x, c.columns);
    const first = x.clause?.detail.kind === "window" ? x.clause.detail.calls[0] : undefined;
    if (first?.spec.partitionBy.length) v.partitionKeys = first.spec.partitionBy.map((e) => e.text);
  }
  if (c?.perOuterRow?.length) v.perOuterRow = c.perOuterRow.slice(0, PREVIEW_ROWS).map(outerRowView);
  if (x.s.step === "block-result" && kind === "subquery-scalar" && ran && c && !c.truncated && c.rows.length <= 1 && !x.b?.outerRefs.length) {
    v.scalar = { value: c.rows[0]?.[0] ?? null, rows: c.rows.length };
  }
  if (x.s.step === "recursive-iteration") {
    v.iterationCap = ITERATION_COUNT_CAP;
    if (c?.iterationRows) {
      v.iterationRows = fromRelation(c.iterationRows);
      v.iterationCapped = c.iterationRows.rowCount !== null && c.iterationRows.rowCount > ITERATION_COUNT_CAP;
    }
  }
  return v;
}

/** The CTE dependency graph (CTEs reachable from the main query, plus `main`), when the query has at least two CTEs. */
function cteGraph(a: QueryAnalysis | null, ordered: ExecutionStage[]): CteGraphData | undefined {
  if (!a?.rootId || a.graph.cteOrder.length < 2) return undefined;
  const root = a.rootId;
  const ids = [...a.graph.cteOrder, root];
  const owner = (id: BlockId): BlockId => topCte(a, id) ?? root;
  const nodes: CteGraphNode[] = ids.map((id) => ({
    id,
    name: id === root ? "main query" : a.blocks[id]?.name ?? id,
    recursive: Boolean(a.blocks[id]?.cte?.recursive),
    firstUnit: Math.max(0, ordered.findIndex((s) => (id === root ? !topCte(a, s.blockId) : withinBlock(a, s.blockId, id)))),
  }));
  const edges = new Map<string, { from: string; to: string }>();
  for (const e of a.graph.edges) {
    if (e.kind !== "cte-ref") continue;
    const to = owner(e.to);
    if (!ids.includes(e.from) || to === e.from) continue;
    edges.set(`${e.from}>${to}`, { from: e.from, to });
  }
  return { nodes, edges: [...edges.values()] };
}

/** StageRun → units, in logical order, with bounded previews, counts, explanations and evidence-based warnings. */
export function buildSqlModel(run: StageRun): SqlDebugModel {
  const a = run.analysis;
  const ordered = orderStages(run);
  const units: SqlDebugUnit[] = [];
  const details: SqlStageDetail[] = [];
  const graph = cteGraph(a, ordered);
  ordered.forEach((s, at) => {
    const c = run.results[s.id];
    const b = a?.blocks[s.blockId];
    const label = c?.label ?? s.label;
    const output = s.step === "subquery-eval" || s.step === "recursive-iteration" ? null : countOf(c);
    const input = s.step === "subquery-eval" || s.step === "recursive-iteration" ? null : inputCount(s, run.results, ordered, at);
    const x: Ctx = { run, a, s, c, b, clause: clauseFor(b, s), input, output, warnings: [], notes: [] };
    const extra: Partial<DebugStageDetail> = {};
    const explanation = explainStage(x, extra);
    const range = s.range ?? implicitRange(x);
    let reason = c?.reason ?? (s.exec.mode === "none" ? s.exec.reason.message : undefined);
    if (label === "illustrative" && !reason && c?.error) reason = `The checkpoint query failed, so it carries no rows: ${c.error.message}`;
    if (label === "illustrative" && !reason) reason = "This checkpoint was not run.";
    const unit: SqlDebugUnit = {
      id: s.id,
      title: s.title,
      kind: unitKind(s, b),
      label,
      ...(range ? { location: locate(run.sql, range) } : {}),
      ...(c?.sql ? { sql: c.sql } : s.exec.mode === "sql" ? { sql: s.exec.sql } : {}),
      ...(label === "illustrative" ? { reason } : {}),
      inputRows: input,
      outputRows: output,
      block: blockLabel(a, s.blockId),
      visual: { blockId: s.blockId, ...(b ? { blockKind: b.kind } : {}), step: s.step, ...(graph ? { graph } : {}) },
    };
    const notes = [...(c?.notes ?? []), ...x.notes];
    if (c?.rule && label !== "illustrative") notes.push(`Why this checkpoint matches your query: ${c.rule.note}`);
    if (c?.cached) notes.push("Reused from an identical earlier run on the same dataset.");
    if (label === "illustrative") x.warnings.length = 0; // no rows ran, so no measured evidence either
    const detail: SqlStageDetail = {
      unitId: s.id,
      output: outputOf(c),
      ...(c?.removed ? { removed: fromRelation(c.removed) } : {}),
      ...(c?.verdicts ? { verdicts: c.verdicts } : {}),
      ...extra,
      explanation,
      warnings: x.warnings,
      notes,
      ...(c?.error ? { error: c.error.message } : {}),
      visual: visualFor(x, run),
    };
    units.push(unit);
    details.push(detail);
  });
  return { units, details, stages: ordered };
}
