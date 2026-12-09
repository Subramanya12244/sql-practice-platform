/**
 * View model of the SQL Practice visualizer (agent D). Pure data: no React, no DOM, no database.
 *
 * The classic UI renders from these shapes only. Two adapters fill them:
 * - `*FromLegacy`: today's pipeline (`visualize()` stages, the teach cards, `sqlAst.analyze` structure). Always available.
 * - `*FromPipeline`: the new pipeline (B's `QueryAnalysis` and `ExecutionStage[]`, C's `StageResult`s). Used when it is available.
 *
 * Rules kept here, so every view inherits them:
 * - Every item carries a `SourceLabel` (executed, derived, illustrative, plan, parsed, authored). A label is copied from its producer
 *   (C's stage label, the legacy provenance), never upgraded here.
 * - Numbers are copied, never computed to look right. A count that is not known is `undefined`, not 0.
 * - The three orders stay apart: timeline = pedagogical logical order; ranges = text order; plan rows = PostgreSQL's physical plan.
 */
import type { Stage, Visualization } from "../../visualize";
import type { Structure } from "../../sqlAst";
import type { TeachCard } from "./contract";
import type {
  BlockId, BlockKind, ExecutionStage, FrameBound, FrameSpec, QueryAnalysis, QueryBlock, SourceLabel, SourceRange, StageResult, WindowCall,
} from "../../sqlviz/types";

export type Range = [number, number];
export type { SourceLabel };

/* ───────────────────────────── source labels ───────────────────────────── */

export const SOURCE_TEXT: Record<SourceLabel, { label: string; title: string }> = {
  executed: { label: "Executed", title: "Real rows from running SQL in this browser's PostgreSQL (read-only, rolled back). Logical order, not the physical plan." },
  derived: { label: "Derived", title: "Computed from other executed results in this browser (for example: input rows minus kept rows)." },
  illustrative: { label: "Illustrative", title: "No data claim: structure and wording only, because this part could not be run exactly." },
  plan: { label: "Plan", title: "From PostgreSQL's EXPLAIN. Estimates unless marked actual (EXPLAIN ANALYZE)." },
  parsed: { label: "Parsed", title: "Read from the query text by the parser. Nothing was run for this." },
  authored: { label: "Authored", title: "Written by a person (the question's notes or pitfalls), not generated from your run." },
};

/* ───────────────────────────── timeline ───────────────────────────── */

export type TimelineBlockKind = "main" | "cte" | "subquery" | "branch" | "setop" | "recursive";

export interface TimelineItem {
  /** Playback index (0-based). */
  index: number;
  stageId: string;
  blockId: string;
  /** Short rail label: FROM, JOIN, WHERE, UNION ALL, CTE … */
  label: string;
  /** Longer title for the tooltip and the live text. */
  title: string;
  /** Primary highlight range in the visualized SQL. */
  range?: Range;
  rowsIn?: number;
  rowsOut?: number;
  /** True when rowsOut is exact (a count, not a capped sample length). */
  exact?: boolean;
  source: SourceLabel;
  /** Why the label is not "executed" (C's reason, a fallback message). */
  reason?: string;
  error?: boolean;
}

export interface TimelineGroup {
  blockId: string;
  kind: TimelineBlockKind;
  /** e.g. "CTE order_totals", "main query", "subquery in WHERE". */
  label: string;
  depth: number;
  /** Indexes into `items`, in playback order. */
  items: number[];
  rows?: number;
}

export interface TimelineModel {
  items: TimelineItem[];
  groups: TimelineGroup[];
}

const SETOP_CLAUSES = new Set<Stage["clause"]>(["union", "intersect", "except"]);

/** The rail label of a legacy stage. Fixes D-03: a UNION ALL stage was labelled "UNION". */
export function legacyLabel(stage: Stage, cardLabel: string | undefined): string {
  if (SETOP_CLAUSES.has(stage.clause)) return `${stage.clause.toUpperCase()}${stage.setOp?.all ? " ALL" : ""}`;
  return cardLabel || stage.clause.toUpperCase();
}

export const ERROR_TITLE = "Your query has an error";

/** Timeline from today's pipeline: one group (the main query or the set operation), one item per `viz.stages[i]`. */
export function timelineFromLegacy(viz: Visualization, cards: readonly TeachCard[], range?: (s: Stage) => Range | undefined): TimelineModel {
  const items: TimelineItem[] = viz.stages.map((s, i) => {
    const error = s.title === ERROR_TITLE;
    const card = cards[i];
    const source: SourceLabel = error ? "illustrative" : (card?.provenance ?? s.source ?? "parsed");
    return {
      index: i, stageId: `legacy#${i}`, blockId: "main",
      label: error ? "ERROR" : legacyLabel(s, card?.label),
      title: s.title,
      range: range?.(s),
      rowsIn: card?.rowsIn ?? s.rowsIn,
      rowsOut: card?.rowsOut ?? s.rowsOut,
      exact: s.rowsOut !== undefined,
      source,
      reason: s.error,
      error,
    };
  });
  const setop = viz.stages.some((s) => SETOP_CLAUSES.has(s.clause));
  return { items, groups: items.length ? [{ blockId: "main", kind: setop ? "setop" : "main", label: setop ? "set operation" : "main query", depth: 0, items: items.map((x) => x.index), rows: viz.final?.rowCount }] : [] };
}

const toRange = (r?: SourceRange): Range | undefined => (r ? [r.start, r.end] : undefined);

const CLAUSE_LABEL: Record<string, string> = {
  with: "WITH", from: "FROM", join: "JOIN", where: "WHERE", "group-by": "GROUP BY", having: "HAVING", window: "WINDOW", select: "SELECT",
  distinct: "DISTINCT", "distinct-on": "DISTINCT ON", "order-by": "ORDER BY", limit: "LIMIT", offset: "OFFSET", fetch: "FETCH", values: "VALUES",
  setop: "SET OP", locking: "FOR UPDATE", "block-result": "RESULT", "subquery-eval": "PER ROW", "recursive-iteration": "ITERATION", final: "RESULT",
};

export function blockGroupKind(kind: BlockKind): TimelineBlockKind {
  if (kind === "main") return "main";
  if (kind === "cte") return "cte";
  if (kind === "setop") return "setop";
  if (kind === "setop-branch") return "branch";
  if (kind === "recursive-anchor" || kind === "recursive-step") return "recursive";
  return "subquery";
}

const SUBQUERY_WORD: Partial<Record<BlockKind, string>> = {
  "subquery-scalar": "scalar subquery", "subquery-in": "IN subquery", "subquery-exists": "EXISTS subquery", "subquery-any": "ANY/ALL subquery",
  "subquery-from": "derived table", lateral: "LATERAL subquery", "setop-branch": "branch", setop: "set operation",
  "recursive-anchor": "recursive anchor", "recursive-step": "recursive step",
};

/**
 * A learner-facing name for a block: "main query", "CTE order_totals", "branch 1 · customers", "scalar subquery in WHERE of CTE
 * big_orders". Branches are numbered in the order they are written and named after the first table they read.
 */
export function blockLabel(analysis: Pick<QueryAnalysis, "blocks">, id: BlockId): string {
  const b = analysis.blocks[id];
  if (!b) return id;
  if (b.kind === "main") return "main query";
  if (b.kind === "cte") return `CTE ${b.name ?? "?"}`;
  const parent = b.parentId ? analysis.blocks[b.parentId] : undefined;
  if (b.kind === "setop-branch") {
    const n = parent ? parent.childIds.filter((c) => analysis.blocks[c]?.kind === "setop-branch").indexOf(b.id) + 1 : 0;
    const from = b.tablesRead[0] ?? (b.ctesRead[0] ? analysis.blocks[b.ctesRead[0]]?.name : undefined);
    return `branch${n > 0 ? ` ${n}` : ""}${from ? ` · ${from}` : ""}`;
  }
  if (b.kind === "setop") return b.setOp ? `${b.setOp.op.toUpperCase()}${b.setOp.all ? " ALL" : ""} of the branches` : "set operation";
  const word = SUBQUERY_WORD[b.kind] ?? "subquery";
  const where = b.context.clause && b.context.clause !== "root" && b.context.clause !== "setop" && b.context.clause !== "with" ? ` in ${CLAUSE_LABEL[b.context.clause] ?? b.context.clause}` : "";
  const named = b.name ? ` ${b.name}` : "";
  const of = parent && parent.kind !== "main" ? ` of ${blockLabel(analysis, parent.id)}` : "";
  return `${word}${named}${where}${of}`;
}

/** The short rail label of a pipeline step: the clause (FROM, WHERE …), the set operation (UNION ALL), RESULT for a block's result, FINAL. */
export function stepLabel(analysis: Pick<QueryAnalysis, "blocks">, s: Pick<ExecutionStage, "step" | "blockId" | "title">): string {
  if (s.step === "setop") { const op = analysis.blocks[s.blockId]?.setOp; return op ? `${op.op.toUpperCase()}${op.all ? " ALL" : ""}` : "SET OP"; }
  if (s.step === "block-result") return "RESULT";
  if (s.step === "final") return "FINAL";
  return CLAUSE_LABEL[s.step] ?? s.title;
}

/** Map a C result onto a label: a failed or skipped stage can only be illustrative (downgrade, never upgrade). */
export function resultLabel(stage: ExecutionStage, result?: StageResult): { source: SourceLabel; reason?: string } {
  if (stage.exec.mode === "none") return { source: "illustrative", reason: stage.exec.reason.message };
  if (!result) return { source: stage.label, reason: undefined };
  if (result.status === "error") return { source: "illustrative", reason: result.error?.message ?? "This stage could not be run." };
  if (result.status === "skipped" || result.status === "cancelled") return { source: "illustrative", reason: result.status === "skipped" ? "Not run." : "Cancelled." };
  return { source: stage.label };
}

/**
 * Timeline from the new pipeline. Items follow C's playback order (the order of `stages`, which is logical order with each block's
 * stages together). Groups are consecutive runs of the same block, so a CTE's steps sit under its header.
 */
export function timelineFromPipeline(analysis: QueryAnalysis, stages: readonly ExecutionStage[], results: Readonly<Record<string, StageResult>> = {}): TimelineModel {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const items: TimelineItem[] = stages.map((s, i) => {
    const r = results[s.id];
    const { source, reason } = resultLabel(s, r);
    const firstInput = s.inputs.find((x) => x.kind === "stage");
    const inR = firstInput && firstInput.kind === "stage" && byId.has(firstInput.stageId) ? results[firstInput.stageId] : undefined;
    return {
      index: i, stageId: s.id, blockId: s.blockId,
      label: stepLabel(analysis, s),
      title: `${blockLabel(analysis, s.blockId)} · ${stepLabel(analysis, s)}`,
      range: toRange(s.range),
      rowsIn: inR?.rowCount?.value,
      rowsOut: r?.rowCount?.value,
      exact: r?.rowCount?.exact,
      source, reason,
      error: r?.status === "error",
    };
  });
  const groups: TimelineGroup[] = [];
  for (const it of items) {
    const last = groups[groups.length - 1];
    if (last && last.blockId === it.blockId) { last.items.push(it.index); continue; }
    const b = analysis.blocks[it.blockId];
    groups.push({ blockId: it.blockId, kind: b ? blockGroupKind(b.kind) : "main", label: blockLabel(analysis, it.blockId), depth: b?.depth ?? 0, items: [it.index] });
  }
  for (const g of groups) {
    const lastItem = items[g.items[g.items.length - 1]];
    if (lastItem?.rowsOut !== undefined) g.rows = lastItem.rowsOut;
  }
  return { items, groups };
}

/* ───────────────────────────── structure tree ───────────────────────────── */

export interface TreeNode {
  id: string;
  /** "main", "cte", "subquery", "branch", "clause", "table" … */
  kind: string;
  label: string;
  /** One line of the learner's own text (sliced, never regenerated). */
  detail?: string;
  range?: Range;
  rows?: number;
  source: SourceLabel;
  /** Playback index of the first stage of this block, when it has one. */
  firstStage?: number;
  /** Outer references of a correlated subquery, as written (`p.category_id`). */
  outerRefs?: string[];
  /** Why this node is not visualized (registry fallback). */
  fallback?: string;
  children: TreeNode[];
}

const oneLine = (s: string, max = 80) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

/** The block tree (main first, then CTEs in dependency order) with each block's clauses, from B's analysis. */
export function treeFromAnalysis(analysis: QueryAnalysis, stages: readonly ExecutionStage[] = [], results: Readonly<Record<string, StageResult>> = {}): TreeNode[] {
  const firstStage = new Map<string, number>();
  stages.forEach((s, i) => { if (!firstStage.has(s.blockId)) firstStage.set(s.blockId, i); });
  const lastRows = new Map<string, number>();
  stages.forEach((s) => { const v = results[s.id]?.rowCount?.value; if (v !== undefined) lastRows.set(s.blockId, v); });
  const sql = analysis.sql;
  const seen = new Set<string>();
  const node = (b: QueryBlock): TreeNode => {
    seen.add(b.id);
    const clauses: TreeNode[] = b.clauses.filter((c) => c.range && !c.implicit).map((c) => ({
      id: `${b.id}@${c.kind}:${c.textualIndex}`, kind: "clause", label: CLAUSE_LABEL[c.kind] ?? c.kind,
      detail: oneLine(sql.slice(c.range!.start, c.range!.end)), range: toRange(c.range), source: "parsed" as SourceLabel,
      fallback: c.support.level === "unsupported" ? c.support.reasons[0]?.message : undefined,
      children: c.subqueryIds.map((id) => analysis.blocks[id]).filter((x): x is QueryBlock => Boolean(x) && !seen.has(x!.id)).map(node),
    }));
    // children that no clause claims (CTEs of a nested WITH, set-op branches)
    const claimed = new Set(b.clauses.flatMap((c) => c.subqueryIds));
    const extra = b.childIds.filter((id) => !claimed.has(id) && !seen.has(id)).map((id) => analysis.blocks[id]).filter((x): x is QueryBlock => Boolean(x)).map(node);
    return {
      id: b.id, kind: blockGroupKind(b.kind), label: blockLabel(analysis, b.id), detail: oneLine(sql.slice(b.range.start, b.range.end), 60),
      // the block's own query text (a CTE's body, a subquery inside its parentheses): what the editor highlights
      range: [b.range.start, b.range.end], rows: lastRows.get(b.id), source: lastRows.has(b.id) ? "executed" : "parsed",
      firstStage: firstStage.get(b.id),
      outerRefs: b.outerRefs.length ? [...new Set(b.outerRefs.map((r) => r.ref.text))] : undefined,
      fallback: b.support.level === "unsupported" ? b.support.reasons[0]?.message : undefined,
      children: [...clauses, ...extra],
    };
  };
  const roots: TreeNode[] = [];
  const main = analysis.rootId ? analysis.blocks[analysis.rootId] : undefined;
  const ctes = [...analysis.graph.cteOrder, ...analysis.graph.unusedCtes].map((id) => analysis.blocks[id]).filter((x): x is QueryBlock => Boolean(x));
  if (main) roots.push(node(main));
  for (const c of ctes) if (!seen.has(c.id)) roots.push(node(c));
  return roots;
}

/** Text ranges read from the parse tree (legacyParse.ts) until B's analysis lands. */
export interface LegacyRanges { ctes: { name: string; range: Range; bodyRange: Range }[]; mainRange: Range }

/** The innermost block (not clause) whose range contains `offset` (editor caret, visualized-SQL offsets): A's editor-to-tree contract. */
export function nodeAt(nodes: readonly TreeNode[], offset: number): TreeNode | null {
  for (const n of nodes) {
    const deeper = nodeAt(n.children, offset);
    if (deeper) return deeper;
    if (n.kind !== "clause" && n.range && n.range[0] <= offset && offset <= n.range[1]) return n;
  }
  return null;
}

/** A coarse tree from today's structure analysis: statement, joins, branches, CTEs; ranges when the parse tree gave them. */
export function treeFromLegacy(st: Structure, counts: { ctes: Record<string, number | string>; branches: (number | string)[] }, ranges?: LegacyRanges | null): TreeNode[] {
  const cteRange = (name: string) => ranges?.ctes.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const num = (v: number | string | undefined) => (typeof v === "number" ? v : undefined);
  const main: TreeNode = {
    id: "main", kind: "main", label: `main query · ${st.statement}`, range: ranges?.mainRange, source: "parsed", children: [
      ...st.joins.map((j, i) => ({ id: `main@join:${i}`, kind: "clause", label: j.type, detail: `${j.table}${j.on ? ` ON ${j.on}` : ""}`, source: "parsed" as SourceLabel, children: [] })),
      ...(st.subqueries ? [{ id: "main@subqueries", kind: "subquery", label: `${st.subqueries} nested subquer${st.subqueries === 1 ? "y" : "ies"}`, source: "parsed" as SourceLabel, fallback: "Subqueries are listed here but not stepped through on this path.", children: [] }] : []),
      ...st.branches.map((b, i) => ({ id: `main@branch:${i}`, kind: "branch", label: b.op ? `${b.op} branch ${i + 1}` : `branch ${i + 1}`, detail: oneLine(b.sql), rows: num(counts.branches[i]), source: (num(counts.branches[i]) !== undefined ? "executed" : "parsed") as SourceLabel, children: [] })),
    ],
  };
  const ctes: TreeNode[] = st.ctes.map((c) => ({ id: `cte:${c.name}`, kind: "cte", label: `CTE ${c.name}`, detail: c.dependsOn.length ? `reads ${c.dependsOn.join(", ")}` : undefined, range: cteRange(c.name)?.bodyRange, rows: num(counts.ctes[c.name]), source: (num(counts.ctes[c.name]) !== undefined ? "executed" : "parsed") as SourceLabel, children: [] }));
  return [main, ...ctes];
}

/* ───────────────────────────── CTE dependency graph ───────────────────────────── */

export interface CteNode {
  id: string;
  name: string;
  /** Ids of the nodes this one reads. */
  dependsOn: string[];
  recursive: boolean;
  unused: boolean;
  rows?: number;
  source: SourceLabel;
  range?: Range;
  firstStage?: number;
  /** Layer (0 = reads no CTE) and row inside the layer, from `layoutCteGraph`. */
  layer: number;
  row: number;
}

export interface CteGraph { nodes: CteNode[]; mainId: string }

/** Longest-path layering: each node sits one layer to the right of its deepest dependency. Pure and cycle-safe. */
export function layoutCteGraph(nodes: Omit<CteNode, "layer" | "row">[]): CteNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const layer = new Map<string, number>();
  const depth = (id: string, stack = new Set<string>()): number => {
    if (layer.has(id)) return layer.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    const n = byId.get(id);
    const d = n ? Math.max(-1, ...n.dependsOn.filter((x) => x !== id && byId.has(x)).map((x) => depth(x, stack))) + 1 : 0;
    stack.delete(id);
    layer.set(id, d);
    return d;
  };
  nodes.forEach((n) => depth(n.id));
  const rowsUsed = new Map<number, number>();
  return nodes.map((n) => {
    const l = layer.get(n.id) ?? 0;
    const r = rowsUsed.get(l) ?? 0;
    rowsUsed.set(l, r + 1);
    return { ...n, layer: l, row: r };
  });
}

export function cteGraphFromAnalysis(analysis: QueryAnalysis, stages: readonly ExecutionStage[] = [], results: Readonly<Record<string, StageResult>> = {}): CteGraph | null {
  const cteIds = [...analysis.graph.cteOrder, ...analysis.graph.unusedCtes];
  if (!cteIds.length || !analysis.rootId) return null;
  const firstStage = new Map<string, number>();
  stages.forEach((s, i) => { if (!firstStage.has(s.blockId)) firstStage.set(s.blockId, i); });
  const resultRows = new Map<string, number>();
  for (const s of stages) if (s.step === "block-result" || s.step === "final") { const v = results[s.id]?.rowCount?.value; if (v !== undefined) resultRows.set(s.blockId, v); }
  const reads = new Map<string, Set<string>>();
  // cte-ref edges point from the CTE to the block that reads it; climb that block to its CTE (or main).
  const ownerOf = (id: string): string => { let b = analysis.blocks[id]; while (b && b.kind !== "cte" && b.parentId) b = analysis.blocks[b.parentId]; return b?.id ?? id; };
  for (const e of analysis.graph.edges) if (e.kind === "cte-ref") {
    const to = ownerOf(e.to);
    if (to === e.from) continue; // a recursive CTE reading itself is a loop, not a dependency
    if (!reads.has(to)) reads.set(to, new Set());
    reads.get(to)!.add(e.from);
  }
  const unused = new Set(analysis.graph.unusedCtes);
  const nodes = cteIds.map((id) => {
    const b = analysis.blocks[id];
    return {
      id, name: b?.name ?? id, dependsOn: [...(reads.get(id) ?? [])], recursive: Boolean(b?.cte?.recursive), unused: unused.has(id),
      rows: resultRows.get(id), source: (resultRows.has(id) ? "executed" : "parsed") as SourceLabel, range: b ? [b.outerRange.start, b.outerRange.end] as Range : undefined, firstStage: firstStage.get(id),
    };
  });
  const mainId = analysis.rootId;
  nodes.push({ id: mainId, name: "main query", dependsOn: [...(reads.get(mainId) ?? [])], recursive: false, unused: false, rows: resultRows.get(mainId), source: resultRows.has(mainId) ? "executed" : "parsed", range: undefined, firstStage: firstStage.get(mainId) });
  return { nodes: layoutCteGraph(nodes), mainId };
}

/** From today's structure analysis: CTE names, "reads" lists and the counts the host ran (`SELECT COUNT(*) FROM cte`). */
export function cteGraphFromLegacy(st: Structure, counts: Record<string, number | string>, ranges?: LegacyRanges | null): CteGraph | null {
  if (!st.ctes.length) return null;
  const names = new Set(st.ctes.map((c) => c.name));
  const usedByOthers = new Set(st.ctes.flatMap((c) => c.dependsOn));
  const mainReads = st.tables.map((t) => t.name).filter((n) => names.has(n));
  const nodes = st.ctes.map((c) => ({
    id: `cte:${c.name}`, name: c.name, dependsOn: c.dependsOn.filter((d) => names.has(d)).map((d) => `cte:${d}`), recursive: Boolean(c.recursive),
    unused: !usedByOthers.has(c.name) && !mainReads.includes(c.name) && st.source === "ast",
    rows: typeof counts[c.name] === "number" ? (counts[c.name] as number) : undefined,
    source: (typeof counts[c.name] === "number" ? "executed" : "parsed") as SourceLabel,
    range: ranges?.ctes.find((r) => r.name.toLowerCase() === c.name)?.bodyRange,
  }));
  nodes.push({ id: "main", name: "main query", dependsOn: mainReads.map((n) => `cte:${n}`), recursive: false, unused: false, rows: undefined, source: "parsed", range: ranges?.mainRange });
  return { nodes: layoutCteGraph(nodes), mainId: "main" };
}

/* ───────────────────────────── window frames ───────────────────────────── */

const boundText = (b: FrameBound, sql: string): string => {
  switch (b.kind) {
    case "unbounded-preceding": return "UNBOUNDED PRECEDING";
    case "unbounded-following": return "UNBOUNDED FOLLOWING";
    case "current-row": return "CURRENT ROW";
    default: return `${b.offset ? sql.slice(b.offset.range.start, b.offset.range.end) || b.offset.text : "?"} ${b.kind.toUpperCase()}`;
  }
};

/** The frame in words, spelling out PostgreSQL's default when the learner wrote none. */
export function frameText(frame: FrameSpec, sql: string, hasOrderBy: boolean): string {
  const core = `${frame.mode.toUpperCase()} BETWEEN ${boundText(frame.start, sql)} AND ${boundText(frame.end, sql)}`;
  if (frame.source === "explicit") return frame.exclude !== "no-others" ? `${core} EXCLUDE ${frame.exclude.replace("-", " ").toUpperCase()}` : core;
  return hasOrderBy
    ? "default frame: RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW (rows up to this one, including rows that tie on the window ORDER BY)"
    : "default frame: the whole partition (no ORDER BY inside OVER)";
}

export interface WindowFnModel {
  fn: string;
  /** Learner's own text of the call. */
  call: string;
  partitionBy: string[];
  orderBy: string[];
  frame: string;
  /** Ranking functions ignore the frame. */
  frameSensitive: boolean;
  range?: Range;
}

export function windowFns(calls: readonly WindowCall[], sql: string): WindowFnModel[] {
  return calls.map((c) => ({
    fn: c.fn, call: c.call.text, partitionBy: c.spec.partitionBy.map((p) => p.text), orderBy: c.spec.orderBy.map((o) => `${o.expr.text}${o.explicitDirection ? ` ${o.direction.toUpperCase()}` : ""}`),
    frame: c.frameSensitive ? frameText(c.spec.frame, sql, c.spec.orderBy.length > 0) : "ranking function: the frame does not apply",
    frameSensitive: c.frameSensitive, range: toRange(c.call.range),
  }));
}

/* ───────────────────────────── join matched / unmatched ───────────────────────────── */

export interface RowSet { columns: string[]; rows: unknown[][]; total?: number }

export interface JoinViewModel {
  kind: string;
  right: string;
  on?: string;
  leftRows?: number;
  rightRows?: number;
  matchedPairs?: number;
  unmatchedLeft?: number;
  unmatchedRight?: number;
  resultRows?: number;
  /** Whether unmatched rows on each side are kept (with NULLs) or dropped, from the join type. */
  keepsLeft: boolean;
  keepsRight: boolean;
  fanOut: boolean;
  /** Rows after the join (matched pairs plus kept unmatched rows), when there is exactly one join in the step. */
  result?: RowSet;
  unmatchedLeftRows?: RowSet;
  unmatchedRightRows?: RowSet;
  source: SourceLabel;
}

export function joinViewsFromLegacy(stage: Stage): JoinViewModel[] {
  const joins = stage.joins ?? [];
  return joins.map((j) => {
    const k = j.kind.toUpperCase();
    return {
      kind: j.kind, right: j.right, on: j.on,
      leftRows: j.leftRows, rightRows: j.rightRows, matchedPairs: j.matchedPairs, unmatchedLeft: j.unmatchedLeft, unmatchedRight: j.unmatchedRight, resultRows: j.resultRows,
      keepsLeft: k.includes("LEFT") || k.includes("FULL"), keepsRight: k.includes("RIGHT") || k.includes("FULL"),
      fanOut: Boolean(j.leftRows && j.matchedPairs && j.matchedPairs > j.leftRows),
      result: joins.length === 1 && stage.sample?.columns.length ? { columns: stage.sample.columns, rows: stage.sample.rows, total: stage.rowsOut } : undefined,
      unmatchedLeftRows: j.unmatchedLeftSample ? { columns: j.unmatchedLeftSample.columns, rows: j.unmatchedLeftSample.rows, total: j.unmatchedLeft } : undefined,
      unmatchedRightRows: j.unmatchedRightSample ? { columns: j.unmatchedRightSample.columns, rows: j.unmatchedRightSample.rows, total: j.unmatchedRight } : undefined,
      source: stage.source ?? "parsed",
    };
  });
}

/* ───────────────────────────── correlated, per outer row ───────────────────────────── */

export interface PerOuterRow {
  /** The outer row (sample), with its column names. */
  outer: { columns: string[]; values: unknown[] };
  /** The values the outer references took for this row (`p.category_id = 2`). */
  bindings: { ref: string; value: unknown }[];
  /** The inner result for this row: one value (scalar), the found rows (IN/EXISTS), or none. */
  inner: RowSet;
  /** The predicate verdict for this outer row, when the subquery sits in WHERE/HAVING. */
  verdict?: "true" | "false" | "null";
  /** PostgreSQL's error for this outer row, if the subquery failed on it. */
  error?: string;
}

export interface CorrelatedModel {
  subquery: string;
  outerRefs: string[];
  rows: PerOuterRow[];
  /** How the sample was chosen, in words (C's rule). */
  selection: string;
  outerTotal?: number;
  source: SourceLabel;
}

/** The part of C's `StageCapture` (lib/visual/exec/stageRunner.ts) the correlated view reads. */
export interface PerOuterRowCapture {
  label?: SourceLabel;
  notes?: string[];
  rowCount?: { value: number; exact: boolean } | null;
  perOuterRow?: { outer: Record<string, unknown>; verdict?: boolean | null; value?: { columns: { name: string }[]; rows: unknown[][]; rowCount: number | null }; error?: string }[];
}

/**
 * C's per-outer-row capture for a `subquery-eval` stage: for each sampled outer row, the values its outer references took, the
 * subquery's own result for that row, and the hosting predicate's verdict. Null when nothing was captured (the view says so).
 */
export function correlatedFromCapture(capture: PerOuterRowCapture | undefined, subquery: string, outerTotal?: number): CorrelatedModel | null {
  const per = capture?.perOuterRow;
  if (!per?.length) return null;
  const refs = [...new Set(per.flatMap((p) => Object.keys(p.outer)))];
  const rows: PerOuterRow[] = per.map((p) => ({
    outer: { columns: refs, values: refs.map((r) => p.outer[r]) },
    bindings: refs.map((ref) => ({ ref, value: p.outer[ref] })),
    inner: p.value ? { columns: p.value.columns.map((c) => c.name), rows: p.value.rows, total: p.value.rowCount ?? undefined } : { columns: [], rows: [] },
    verdict: p.verdict === true ? "true" : p.verdict === false ? "false" : p.verdict === null ? "null" : undefined,
    error: p.error,
  }));
  // C's note is a full sentence; the view appends its own period (guest edit, agent C).
  const note = capture?.notes?.find((n) => /outer row/i.test(n))?.replace(/\.\s*$/, "");
  return { subquery, outerRefs: refs, rows, selection: note ?? `${rows.length} outer row${rows.length === 1 ? "" : "s"} sampled`, outerTotal, source: capture?.label ?? "executed" };
}

/* ───────────────────────────── plan ledger ───────────────────────────── */

/** The fields of PostgreSQL's EXPLAIN (FORMAT JSON) node that the ledger reads. */
export interface PlanNodeLike {
  "Node Type": string;
  "Relation Name"?: string;
  Alias?: string;
  "Join Type"?: string;
  "Index Name"?: string;
  "CTE Name"?: string;
  "Subplan Name"?: string;
  "Parent Relationship"?: string;
  "Total Cost"?: number;
  "Plan Rows"?: number;
  "Actual Rows"?: number;
  "Actual Loops"?: number;
  "Actual Total Time"?: number;
  Filter?: string;
  "Hash Cond"?: string;
  "Merge Cond"?: string;
  "Index Cond"?: string;
  "Join Filter"?: string;
  "Sort Key"?: string[];
  "Group Key"?: string[];
  Plans?: PlanNodeLike[];
}

export interface PlanRow {
  depth: number;
  nodeType: string;
  label: string;
  detail?: string;
  /** "SubPlan 1", "InitPlan 1 (returns $0)", "CTE order_totals". */
  tag?: string;
  estRows?: number;
  estCost?: number;
  /** PostgreSQL 18 reports actual rows as an average per loop. */
  actualRowsPerLoop?: number;
  loops?: number;
  actualMs?: number;
}

export function planRows(root: PlanNodeLike | null | undefined): PlanRow[] {
  const out: PlanRow[] = [];
  const visit = (n: PlanNodeLike, depth: number) => {
    const parts = [n["Join Type"] ? `${n["Join Type"]} ${n["Node Type"]}` : n["Node Type"]];
    if (n["Relation Name"]) parts.push(`on ${n["Relation Name"]}${n.Alias && n.Alias !== n["Relation Name"] ? ` ${n.Alias}` : ""}`);
    if (n["CTE Name"]) parts.push(`on ${n["CTE Name"]}${n.Alias && n.Alias !== n["CTE Name"] ? ` ${n.Alias}` : ""}`);
    if (n["Index Name"]) parts.push(`using ${n["Index Name"]}`);
    const cond = n["Hash Cond"] ?? n["Merge Cond"] ?? n["Index Cond"] ?? n["Join Filter"] ?? n.Filter;
    const detail = cond ?? (n["Sort Key"] ? `by ${n["Sort Key"].join(", ")}` : n["Group Key"] ? `by ${n["Group Key"].join(", ")}` : undefined);
    const tag = n["Subplan Name"] ?? (n["Parent Relationship"] === "InitPlan" ? "InitPlan" : n["Parent Relationship"] === "SubPlan" ? "SubPlan" : undefined);
    out.push({
      depth, nodeType: n["Node Type"], label: parts.join(" "), detail, tag,
      estRows: n["Plan Rows"], estCost: n["Total Cost"], actualRowsPerLoop: n["Actual Rows"], loops: n["Actual Loops"], actualMs: n["Actual Total Time"],
    });
    n.Plans?.forEach((c) => visit(c, depth + 1));
  };
  if (root) visit(root, 0);
  return out;
}

/* ───────────────────────────── refusal (honest fallback) ───────────────────────────── */

export interface Refusal { title: string; message: string; planAllowed: boolean }

/**
 * Whether the Learning visualizer must refuse this statement (S3): DML, DDL, utility statements and data-changing CTEs are never run
 * stage by stage. Decided from B's parse tree (`statement.readOnly`), never from a regex.
 */
export function refusalFromAnalysis(analysis: Pick<QueryAnalysis, "statement" | "statements" | "status">): Refusal | null {
  const st = analysis.statement;
  if (!st) return null;
  if (analysis.statements.length > 1) return { title: "One statement at a time", message: `This text holds ${analysis.statements.length} statements. The visualizer steps through one query; run them one at a time.`, planAllowed: false };
  if (st.readOnly.readOnly) return null;
  const r = st.readOnly.reasons[0];
  const what = r?.code === "data-modifying-cte" ? "a WITH clause that changes data" : r?.code === "dml" ? "a statement that changes data (INSERT, UPDATE, DELETE or MERGE)" : r?.code === "ddl" ? "a statement that changes the schema" : r?.code === "select-into" ? "SELECT INTO, which creates a table" : r?.code === "locking" ? "a locking clause (FOR UPDATE / FOR SHARE)" : "a statement that is not a read-only query";
  return {
    title: "Not visualized in Learning mode",
    message: `This is ${what}. Learning mode runs each step of a query on its own, which would repeat the change, so it only steps through read-only queries. The Database plan view can still show PostgreSQL's plan (EXPLAIN, estimates only, nothing is executed).`,
    planAllowed: st.kind === "dml" || r?.code === "data-modifying-cte",
  };
}

/* ───────────────────────────── pipeline step ↔ original stage ───────────────────────────── */

const LEGACY_CLAUSE: Partial<Record<string, Stage["clause"]>> = {
  where: "where", "group-by": "group by", having: "having", window: "window", select: "select", distinct: "distinct", "distinct-on": "distinct",
  "order-by": "order by", limit: "limit", offset: "limit", fetch: "limit",
};

/**
 * For each pipeline step (C's `runStages`, the source of the Learning view), the index of the original `visualize()` stage that shows the
 * same rows, or -1. Only main-query clause steps map; that lets the original row board and teach card stay on those steps, while CTE,
 * subquery, branch, recursive and result steps render from C's capture. FROM maps only when the block has no join (the original FROM
 * stage is the joined relation, which is the last JOIN step).
 */
export function legacyStageMap(analysis: Pick<QueryAnalysis, "rootId" | "blocks">, stages: readonly ExecutionStage[], viz: Visualization | null): number[] {
  if (!viz || viz.unsupported || !analysis.rootId) return stages.map(() => -1);
  const main = analysis.rootId;
  const used = new Set<number>();
  const take = (clause: Stage["clause"]) => {
    const i = viz.stages.findIndex((s, k) => !used.has(k) && s.clause === clause && s.title !== ERROR_TITLE);
    if (i >= 0) used.add(i);
    return i;
  };
  let lastJoin = -1;
  stages.forEach((s, i) => { if (s.blockId === main && s.step === "join") lastJoin = i; });
  const op = analysis.blocks[main]?.setOp?.op;
  return stages.map((s, i) => {
    if (s.blockId !== main) return -1;
    if (s.step === "join") return i === lastJoin ? take("from") : -1;
    if (s.step === "from") return lastJoin < 0 ? take("from") : -1;
    if (s.step === "setop") return op ? take(op) : -1;
    const c = LEGACY_CLAUSE[s.step];
    return c ? take(c) : -1;
  });
}

const BOARD_CLAUSE: Partial<Record<string, Stage["clause"]>> = { from: "from", join: "from", ...LEGACY_CLAUSE };

/**
 * An original-shaped `Stage` built from C's capture, so the row board draws every pipeline step (a CTE body, a branch, a block result)
 * from C's own rows. Counts and rows are copied; a step that did not run carries C's reason and draws no rows.
 */
export function boardStage(analysis: Pick<QueryAnalysis, "blocks">, s: ExecutionStage, cap: (StageResult & { label?: SourceLabel; removed?: { columns: { name: string }[]; rows: unknown[][]; rowCount: number | null }; reason?: string }) | undefined, prev?: StageResult): Stage {
  const op = analysis.blocks[s.blockId]?.setOp?.op;
  const clause: Stage["clause"] = s.step === "setop" && op ? op : BOARD_CLAUSE[s.step] ?? "select";
  const ran = cap && cap.status !== "error" && cap.status !== "skipped" && cap.status !== "cancelled" && cap.label !== "illustrative";
  return {
    clause,
    title: `${blockLabel(analysis, s.blockId)} · ${stepLabel(analysis, s)}`,
    explanation: "",
    source: ran ? "executed" : "parsed",
    rowsIn: prev?.rowCount?.value,
    rowsOut: cap?.rowCount?.value,
    sample: ran ? { columns: cap.columns.map((c) => c.name), rows: cap.rows } : undefined,
    removed: ran && cap.removed ? { columns: cap.removed.columns.map((c) => c.name), rows: cap.removed.rows } : undefined,
    error: cap?.status === "error" ? cap.error?.message ?? "This step could not be run." : undefined,
  };
}
