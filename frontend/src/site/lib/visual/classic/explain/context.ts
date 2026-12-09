/**
 * Shared helpers for the explanation rules: number and code formatting, block names, stage lookup and row counts.
 * Pure and deterministic: fixed en-US number formatting, no clock, no randomness.
 */
import type { BlockId, BlockModel, ClauseDetail, ClauseKind, GroupKey, SortKey, ExecutionStage, LogicalClause, QueryBlock, SourceLabel, SourceRange, StageId } from "../../../sqlviz/types";
import type { ExecInput, ExplainItem, ItemRef, StageMetrics } from "./types";

/** The clause detail variant(s) whose kind includes K (works for the shared where/having and limit/offset variants). */
export type DetailOf<K extends ClauseDetail["kind"]> = ClauseDetail extends infer D ? (D extends { kind: infer DK } ? (K extends DK ? D : never) : never) : never;

/** Upper-case the first letter (block labels start sentences). Backtick-led text is left alone. */
export const cap = (s: string) => (s && s[0] !== "`" ? s[0].toUpperCase() + s.slice(1) : s);

export const num = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** Learner text as inline code: whitespace collapsed, long text clipped. Backticks inside are replaced so the span stays one span. */
export function code(text: string, max = 80): string {
  const t = text.replace(/\s+/g, " ").trim().replace(/`/g, "'");
  return `\`${t.length > max ? `${t.slice(0, max - 1)}…` : t}\``;
}

export const slice = (sql: string, r: SourceRange | undefined) => (r ? sql.slice(r.start, r.end) : "");

/** 1-based line of an offset. */
export function lineOf(sql: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < sql.length; i++) if (sql.charCodeAt(i) === 10) line++;
  return line;
}

export function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export const CLAUSE_WORD: Record<ClauseKind, string> = {
  with: "WITH", from: "FROM", join: "JOIN", where: "WHERE", "group-by": "GROUP BY", having: "HAVING", window: "window functions",
  select: "SELECT", distinct: "DISTINCT", "distinct-on": "DISTINCT ON", "order-by": "ORDER BY", limit: "LIMIT", offset: "OFFSET",
  fetch: "FETCH", values: "VALUES", setop: "set operation", locking: "locking clause",
};

const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

export function blockLabel(b: QueryBlock, blocks: BlockModel["blocks"]): string {
  const where = b.context.clause !== "root" && b.context.clause !== "with" && b.context.clause !== "setop" ? ` in ${CLAUSE_WORD[b.context.clause as ClauseKind] ?? b.context.clause}` : "";
  const neg = b.predicate?.negated ? "NOT " : "";
  switch (b.kind) {
    case "main": return "main query";
    case "cte": return `CTE ${code(b.name ?? "?")}`;
    case "subquery-scalar": return `scalar subquery${where}`;
    case "subquery-in": return `${neg}IN subquery${where}`;
    case "subquery-exists": return `${neg}EXISTS subquery${where}`;
    case "subquery-any": return `${(b.predicate?.quantifier ?? "any").toUpperCase()} subquery${where}`;
    case "subquery-from": return `derived table${b.name ? ` ${code(b.name)}` : ""}`;
    case "lateral": return `LATERAL subquery${b.name ? ` ${code(b.name)}` : ""}`;
    case "setop": return b.setOp ? `${b.setOp.op.toUpperCase()}${b.setOp.all ? " ALL" : ""}` : "set operation";
    case "setop-branch": {
      const parent = b.parentId ? blocks[b.parentId] : undefined;
      const idx = parent?.childIds.filter((c) => blocks[c]?.kind === "setop-branch" || blocks[c]?.kind === "setop").indexOf(b.id) ?? -1;
      return idx >= 0 ? `${ORDINAL[idx] ?? "later"} branch of the set operation` : "set-operation branch";
    }
    case "recursive-anchor": return "recursive CTE anchor";
    case "recursive-step": return "recursive CTE step";
  }
}

/**
 * Blocks in dependency order: for each CTE in `graph.cteOrder`, then the main query, its nested non-CTE blocks first
 * (post-order: a block comes after the blocks it reads). Never presented as execution order.
 */
export function dependencyOrder(m: BlockModel): BlockId[] {
  const out: BlockId[] = [];
  const seen = new Set<BlockId>();
  const visit = (id: BlockId) => {
    const b = m.blocks[id];
    if (!b || seen.has(id)) return;
    seen.add(id);
    for (const c of b.childIds) if (m.blocks[c] && m.blocks[c].kind !== "cte") visit(c);
    out.push(id);
  };
  for (const id of m.graph.cteOrder) visit(id);
  if (m.rootId) visit(m.rootId);
  // Unused CTEs (and anything unreachable) last, in textual order, so every block is listed once.
  for (const id of m.textualOrder) if (m.blocks[id]?.kind === "cte") visit(id);
  for (const id of m.textualOrder) visit(id);
  return out;
}

/** Execution facts for one block or clause. */
export interface Count {
  value: number;
  exact: boolean;
  label: SourceLabel;
  stageId: StageId;
}

export class Exec {
  private byBlock = new Map<BlockId, ExecutionStage[]>();
  constructor(private input: ExecInput | undefined) {
    for (const s of input?.stages ?? []) {
      const l = this.byBlock.get(s.blockId) ?? [];
      l.push(s);
      this.byBlock.set(s.blockId, l);
    }
    for (const l of this.byBlock.values()) l.sort((a, b) => a.order.logical - b.order.logical || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  get has() { return Boolean(this.input?.stages.length); }
  stagesOf(blockId: BlockId): ExecutionStage[] { return this.byBlock.get(blockId) ?? []; }
  all(): ExecutionStage[] { return this.input?.stages ?? []; }
  result(id: StageId) { return this.input?.results?.[id]; }
  metrics(id: StageId): StageMetrics | undefined { return this.input?.metrics?.[id]; }

  /** The stage of a clause: same block and clause; with several (joins), the n-th, or the one whose range matches. */
  stageOf(c: LogicalClause, nth = 0): ExecutionStage | undefined {
    const l = this.stagesOf(c.blockId).filter((s) => s.clause === c.kind || s.step === c.kind);
    if (c.range) {
      const hit = l.find((s) => s.range && s.range.start === c.range!.start);
      if (hit) return hit;
    }
    return l[nth];
  }
  blockResult(blockId: BlockId): ExecutionStage | undefined {
    const l = this.stagesOf(blockId);
    return l.find((s) => s.step === "block-result") ?? l.find((s) => s.step === "final");
  }
  finalStage(): ExecutionStage | undefined { return this.all().find((s) => s.step === "final"); }
  perOuterRow(blockId: BlockId): ExecutionStage[] { return this.stagesOf(blockId).filter((s) => s.step === "subquery-eval"); }

  /** Output row count of a stage, only when it ran without error. */
  count(s: ExecutionStage | undefined): Count | undefined {
    if (!s || s.exec.mode === "none") return undefined;
    const r = this.result(s.id);
    if (!r || (r.status !== "ok" && r.status !== "capped") || !r.rowCount) return undefined;
    return { value: r.rowCount.value, exact: r.rowCount.exact, label: s.label, stageId: s.id };
  }
}

/** "1,234 rows", or "at least 1,000 rows" when the count is not exact. */
export function rowsText(c: Count, one = "row", many?: string): string {
  return c.exact ? plural(c.value, one, many) : `at least ${plural(c.value, one, many)}`;
}

/** Weakest label of several (an item built from parsed text plus an executed count is as strong as its weakest part). */
const RANK: Record<SourceLabel, number> = { executed: 5, derived: 4, plan: 3, parsed: 2, authored: 2, illustrative: 1 };
export function weakest(...labels: (SourceLabel | undefined)[]): SourceLabel {
  const l = labels.filter(Boolean) as SourceLabel[];
  return l.length ? l.reduce((a, b) => (RANK[b] < RANK[a] ? b : a)) : "parsed";
}

export function item(id: string, rule: string, text: string, label: SourceLabel, refs: ItemRef[], extra: Partial<ExplainItem> = {}): ExplainItem {
  return { id, rule, text, label, refs, ...extra };
}

export function describeRow(columns: string[], row: unknown[], max = 4): string {
  return row.slice(0, max).map((v, i) => `${columns[i] ?? `column ${i + 1}`} = ${cell(v)}`).join(", ") + (row.length > max ? ", …" : "");
}

/** A value as the learner would see it; numbers inside are data from a stage, so the caller wraps the whole thing in backticks. */
export function cell(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString().slice(0, 10);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export interface Ctx {
  m: BlockModel;
  sql: string;
  exec: Exec;
  plan?: import("./types").PlanInput;
  q?: import("../../../questionFacts").QuestionFacts;
  opts: import("./types").ExplainOptions;
  /** Blocks in dependency order. */
  order: BlockId[];
  label: (id: BlockId) => string;
}

/**
 * A GROUP BY or ORDER BY key as code, with what it names when it is an ordinal (`GROUP BY 1`) or an output alias:
 * "`1` (`country`)". GROUP BY uses B's resolvedExpr (absent when unproven); ORDER BY uses the select item it names.
 */
export function keyCode(b: QueryBlock, k: GroupKey | SortKey, max = 40): string {
  const written = code(k.expr.text, max);
  if ("via" in k || "resolvedExpr" in k) {
    const g = k as GroupKey;
    return (g.via === "ordinal" || g.via === "alias") && g.resolvedExpr && g.resolvedExpr.text !== k.expr.text ? `${written} (${code(g.resolvedExpr.text, max)})` : written;
  }
  if (k.selectItemIndex === undefined || !/^\d+$/.test(k.expr.text.trim())) return written;
  const sel = b.clauses.find((c) => c.detail.kind === "select")?.detail;
  const it = sel && sel.kind === "select" ? sel.items[k.selectItemIndex] : undefined;
  return it ? `${written} (${code(it.alias ?? it.expr.text, max)})` : written;
}

