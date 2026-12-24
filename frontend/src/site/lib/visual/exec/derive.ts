/**
 * Stage SQL, derived from B's block model (lib/sqlviz/types.ts). Pure: no database, no React.
 *
 * Rules (contract rules 3 and 5):
 * - Every derived query is assembled from SLICES of the learner's own text, located by the parser's ranges. Nothing is deparsed
 *   or regenerated. The only text added is wrapping (`SELECT * FROM (…)`, `count(*)`, `IS NOT TRUE`, a cursor) whose effect is
 *   stated by the rule the stage cites.
 * - Every derived query cites an equivalence rule (EQUIVALENCE below), proved on Northwind in docs/sqlviz-audit/C_AUDIT.md §4
 *   (P1–P13) and re-checked by src/test/sqlvizExec*.test.ts. No rule, no execution: the stage is illustrative.
 * - GROUP BY keys are the parser's resolved expressions: `GROUP BY 1` and `GROUP BY alias` become the select item they name, which
 *   is what PostgreSQL itself does (fixes C-01).
 * - A stage's label is only ever lowered here (exactness.ts), never raised.
 */
import type {
  BlockId, ClauseKind, ExecutionStage, FromItem, LogicalClause, QueryAnalysis, QueryBlock, SourceRange, StageExec, StageId, StageLabel, StageStep,
} from "../../sqlviz/types";

/**
 * Equivalence rules: learner-facing text (shown with derived stages), so no internal references in the strings.
 * Proofs in docs/sqlviz-audit/C_AUDIT.md §4: cte-select-star P1; subquery-standalone P2, P3, P4; branch-standalone P12; prefix-from P7; prefix-where P8; where-not-true P8; group-keys P9; having-same-groups P10; window-partitions P9, P11; correlated-parameters P6; outer-verdict P5; recursive-iteration-counter P13; join-unmatched-not-exists P7.
 */
export const EQUIVALENCE = {
  "cte-select-star": "A CTE without side effects denotes one relation: `WITH <the same CTEs> SELECT * FROM name` returns exactly its rows, whether PostgreSQL inlines it or not.",
  "subquery-standalone": "A subquery with no outer references is a closed query: run on its own (with the CTEs it can see) it returns exactly the rows its parent receives.",
  "branch-standalone": "A set-operation input is an independent query; the set operation is defined on exactly these rows.",
  "prefix-from": "The FROM clause (and the joins up to this one) as written, selecting every column: the working row set before any filter.",
  "prefix-where": "FROM and WHERE as written: WHERE keeps exactly the rows whose condition is TRUE.",
  "where-not-true": "`(condition) IS NOT TRUE` is exactly the complement of WHERE's TRUE: the rows WHERE removes (FALSE or NULL).",
  "group-keys": "GROUP BY on the same keys (ordinals and aliases replaced by the expression they name, as PostgreSQL does), one row per group with its size.",
  "having-same-groups": "The same grouped query with HAVING as written keeps exactly the groups whose HAVING condition is TRUE.",
  "prefix-through-select": "The block's own SELECT list over its own FROM, WHERE, GROUP BY and HAVING, before DISTINCT, ORDER BY and LIMIT.",
  "window-partitions": "Partition keys evaluated on the rows the window sees, grouped: PARTITION BY and GROUP BY use the same equality (NULLs together).",
  "prefix-through-order": "The block without its LIMIT/OFFSET/FETCH: ORDER BY as written over the same rows.",
  "correlated-parameters": "A correlated subquery is evaluated per outer row with the outer references bound to that row's values; running it with those values as typed parameters is that evaluation.",
  "outer-verdict": "The predicate that hosts the subquery, projected over the outer FROM, is the same expression on the same row bindings.",
  "recursive-iteration-counter": "UNION ALL only: a counter column added to the anchor (0) and the recursive step (+1) changes no other row, so rows grouped by it are the iterations.",
  "join-unmatched-not-exists": "A left row is NULL-padded by an outer join exactly when no right row makes the ON condition TRUE, which is what NOT EXISTS (… WHERE ON-condition) tests.",
} as const;
export type RuleId = keyof typeof EQUIVALENCE;

export type ProbeKind = "rows" | "removed" | "verdicts" | "join-stats" | "partitions" | "iterations";

/** An extra query attached to a stage (rows removed, TRUE/FALSE/NULL counts, join matches, partitions, iterations). */
export interface Probe {
  stageId: StageId;
  kind: ProbeKind;
  sql: string;
  maxRows: number;
  count?: boolean;
  ruleId: RuleId;
}

/** A correlated subquery evaluated for the first N outer rows: one query for the outer rows, then one per row with parameters. */
export interface CorrelatedPlan {
  stageId: StageId;
  blockId: BlockId;
  /** Returns, per sampled outer row: one column per outer reference, then its PostgreSQL type, then (when available) the host verdict. */
  outerSql: string;
  refTexts: string[];
  hasVerdict: boolean;
  /** The subquery text with each outer reference replaced by `$k::<type>` once the types are known. */
  template: { prefix: string; text: string; holes: { start: number; end: number; ref: number }[] };
  sample: number;
}

export interface DerivedPlan {
  stages: ExecutionStage[];
  probes: Probe[];
  correlated: CorrelatedPlan[];
  /** Plain-language caveats per stage (non-determinism etc.), from exactness.ts. */
  notes: Record<StageId, string[]>;
}

export interface DeriveOptions {
  /** Rows shown per stage (the sample); counts are exact. */
  sampleRows?: number;
  /** Outer rows evaluated per correlated subquery. */
  outerRows?: number;
  timeoutMs?: number;
}

const DEFAULTS = { sampleRows: 20, outerRows: 5, timeoutMs: 8000 };

/**
 * The recursive-iteration stage counts the CTE's first ITERATION_ROW_CAP + 1 rows only (R13): a recursive CTE with no stop
 * condition, stopped only by the learner's LIMIT, would otherwise be counted forever.
 */
export const ITERATION_ROW_CAP = 2_000;

/* ───────────────────────────── text helpers ───────────────────────────── */

export class Text {
  constructor(readonly sql: string) {}
  at(r: SourceRange | undefined | null): string {
    return r ? this.sql.slice(r.start, r.end) : "";
  }
}

const clauseOf = (b: QueryBlock, kind: ClauseKind): LogicalClause | undefined => b.clauses.find((c) => c.kind === kind);

/** The FROM list text of a block, up to and including from item `upTo` (all items when omitted). */
function fromText(t: Text, b: QueryBlock, upTo?: number): string | null {
  if (!b.fromItems.length) return null;
  const items = upTo === undefined ? b.fromItems : b.fromItems.slice(0, upTo + 1);
  const start = items[0].range.start;
  const end = Math.max(...items.map((i) => Math.max(i.range.end, i.join?.range?.end ?? 0)));
  return t.sql.slice(start, end);
}

/** The SELECT list as written (items with their aliases), without DISTINCT. */
function selectText(t: Text, b: QueryBlock): string | null {
  const sel = clauseOf(b, "select");
  if (!sel || sel.detail.kind !== "select" || !sel.detail.items.length) return null;
  const items = sel.detail.items;
  return t.sql.slice(items[0].range.start, items[items.length - 1].range.end);
}

function bodyText(t: Text, c: LogicalClause | undefined): string | null {
  if (!c) return null;
  if (c.detail.kind === "where" || c.detail.kind === "having") return t.at(c.detail.predicate.range);
  return c.bodyRange ? t.at(c.bodyRange) : null;
}

/** Resolved GROUP BY keys (ordinal and alias keys replaced by the expression they name). null when not plain grouping. */
function groupKeys(t: Text, b: QueryBlock): { keys: string[]; plain: boolean } | null {
  const g = clauseOf(b, "group-by");
  if (!g || g.detail.kind !== "group-by") return null;
  if (g.detail.grouping === "implicit") return { keys: [], plain: true };
  return { keys: g.detail.keys.map((k) => t.at((k.resolvedExpr ?? k.expr).range)), plain: g.detail.grouping === "plain" };
}

/** `WINDOW w AS (…), …` when the block defines named windows (a SELECT list that uses them needs it). */
function windowDefs(t: Text, b: QueryBlock): string {
  const w = clauseOf(b, "window");
  if (!w || w.detail.kind !== "window" || !w.detail.named.length) return "";
  return `\nWINDOW ${w.detail.named.map((n) => t.at(n.range)).join(", ")}`;
}

/* ───────────────────────────── scope helpers ───────────────────────────── */

function subtree(a: QueryAnalysis, id: BlockId): Set<BlockId> {
  const out = new Set<BlockId>();
  const walk = (x: BlockId) => { out.add(x); a.blocks[x]?.childIds.forEach(walk); };
  walk(id);
  return out;
}

/** True when the block (with everything inside it) references nothing outside itself except top-level CTEs. */
export function isClosed(a: QueryAnalysis, id: BlockId): boolean {
  const inside = subtree(a, id);
  for (const x of inside) for (const r of a.blocks[x]?.outerRefs ?? []) if (!inside.has(r.providerBlockId)) return false;
  // Correlation / LATERAL edges from outside into the subtree mean the same (the analyzer may report only the edge).
  return !a.graph.edges.some((e) => (e.kind === "correlation" || e.kind === "lateral-ref") && inside.has(e.to) && !inside.has(e.from));
}

/** The top-level CTE a block sits in (its body or anything nested in it), or null for blocks under main. */
function topCte(a: QueryAnalysis, id: BlockId): QueryBlock | null {
  let b: QueryBlock | undefined = a.blocks[id];
  while (b) {
    if (b.kind === "cte" && b.parentId === a.rootId) return b;
    b = b.parentId ? a.blocks[b.parentId] : undefined;
  }
  return null;
}

/** True when the block or an ancestor below main has its own WITH clause (nested CTEs: structure-only in the registry). */
function underNestedWith(a: QueryAnalysis, id: BlockId): boolean {
  let b: QueryBlock | undefined = a.blocks[id];
  while (b && b.id !== a.rootId) {
    if (b.kind !== "cte" && clauseOf(b, "with")) return true;
    b = b.parentId ? a.blocks[b.parentId] : undefined;
  }
  return false;
}

/** The top-level CTE blocks in WITH-list order. */
function topCtes(a: QueryAnalysis): QueryBlock[] {
  const root = a.rootId ? a.blocks[a.rootId] : undefined;
  const w = root ? clauseOf(root, "with") : undefined;
  if (!w || w.detail.kind !== "with") return [];
  return w.detail.cteIds.map((id) => a.blocks[id]).filter(Boolean).sort((x, y) => (x.cte?.index ?? 0) - (y.cte?.index ?? 0));
}

/**
 * The WITH prefix a derived query for block `id` needs: the top-level CTEs that block can see, sliced as written
 * (`name AS (…)`). Inside CTE k only CTEs 0..k-1 are visible (k itself too when WITH RECURSIVE), as in PostgreSQL.
 * `replace` swaps one CTE's text (the recursive iteration rewrite).
 */
export function withPrefix(t: Text, a: QueryAnalysis, id: BlockId, replace?: { cteId: BlockId; text: string }): string {
  const root = a.rootId ? a.blocks[a.rootId] : undefined;
  const w = root ? clauseOf(root, "with") : undefined;
  if (!w || w.detail.kind !== "with") return "";
  const recursive = w.detail.recursive;
  const all = topCtes(a);
  const home = topCte(a, id);
  const visible = home ? all.filter((c) => (c.cte?.index ?? 0) < (home.cte?.index ?? 0) || (recursive && c.id === home.id)) : all;
  if (!visible.length) return "";
  const parts = visible.map((c) => (replace && c.id === replace.cteId ? replace.text : t.at(c.outerRange)));
  return `WITH ${recursive ? "RECURSIVE " : ""}${parts.join(",\n")}\n`;
}

/* ───────────────────────────── query assembly ───────────────────────────── */

interface Core {
  select: string;
  from?: string | null;
  where?: string | null;
  groupBy?: string[] | null;
  having?: string | null;
  window?: string;
  orderBy?: string | null;
}

function assemble(c: Core): string {
  return [
    `SELECT ${c.select}`,
    c.from ? `FROM ${c.from}` : "",
    c.where ? `WHERE ${c.where}` : "",
    c.groupBy?.length ? `GROUP BY ${c.groupBy.join(", ")}` : "",
    c.having ? `HAVING ${c.having}` : "",
  ].filter(Boolean).join("\n") + (c.window ?? "") + (c.orderBy ? `\nORDER BY ${c.orderBy}` : "");
}


/* ───────────────────────────── stage building ───────────────────────────── */

const TITLES: Partial<Record<StageStep, string>> = {
  from: "FROM", join: "JOIN", where: "WHERE", "group-by": "GROUP BY", having: "HAVING", window: "Window", select: "SELECT",
  distinct: "DISTINCT", "distinct-on": "DISTINCT ON", "order-by": "ORDER BY", limit: "LIMIT", offset: "OFFSET", fetch: "FETCH",
  setop: "Set operation", values: "VALUES", final: "Result",
};

function blockTitle(b: QueryBlock): string {
  switch (b.kind) {
    case "cte": return `CTE ${b.name ?? ""}`.trim();
    case "subquery-scalar": return "Scalar subquery";
    case "subquery-in": return b.predicate?.negated ? "NOT IN subquery" : "IN subquery";
    case "subquery-exists": return b.predicate?.negated ? "NOT EXISTS subquery" : "EXISTS subquery";
    case "subquery-any": return `${(b.predicate?.quantifier ?? "any").toUpperCase()} subquery`;
    case "subquery-from": return `Derived table ${b.name ?? ""}`.trim();
    case "lateral": return `LATERAL ${b.name ?? ""}`.trim();
    case "setop-branch": return "Set-operation input";
    case "setop": return b.setOp ? `${b.setOp.op.toUpperCase()}${b.setOp.all ? " ALL" : ""}` : "Set operation";
    case "recursive-anchor": return "Recursive CTE anchor";
    case "recursive-step": return "Recursive CTE step";
    default: return "Query";
  }
}

class Builder {
  stages: ExecutionStage[] = [];
  probes: Probe[] = [];
  correlated: CorrelatedPlan[] = [];
  notes: Record<StageId, string[]> = {};
  private logical = 0;
  constructor(readonly a: QueryAnalysis, readonly t: Text, readonly o: typeof DEFAULTS) {}

  id(blockId: BlockId, step: StageStep, n?: number): StageId {
    return `${blockId}#${step}${n !== undefined ? `:${n}` : ""}`;
  }

  push(s: Omit<ExecutionStage, "order" | "caps" | "outputRef" | "inputs"> & { inputs?: ExecutionStage["inputs"]; textual?: number }): ExecutionStage {
    const dup = this.stages.find((x) => x.id === s.id);
    if (dup) return dup; // the same clause reported twice by the analyzer: one stage
    const stage: ExecutionStage = {
      ...s,
      inputs: s.inputs ?? [],
      outputRef: s.id,
      order: { logical: this.logical++, textual: s.textual ?? s.range?.start ?? 0 },
      caps: { rows: this.o.sampleRows, timeoutMs: this.o.timeoutMs },
    };
    delete (stage as { textual?: number }).textual;
    this.stages.push(stage);
    return stage;
  }

  sqlExec(sql: string, rule: RuleId | null): StageExec {
    return { mode: "sql", sql, equivalence: rule ? { ruleId: rule, note: EQUIVALENCE[rule] } : null };
  }

  none(message: string, blockId?: BlockId, clause?: ClauseKind): StageExec {
    return { mode: "none", reason: { reason: { code: "unsupported-feature", feature: "select", range: { start: 0, end: 0 } }, scope: clause ? "clause" : "block", blockId, clause, message } };
  }

  probe(stageId: StageId, kind: ProbeKind, sql: string, ruleId: RuleId, maxRows = this.o.sampleRows, count = true) {
    this.probes.push({ stageId, kind, sql, ruleId, maxRows, count });
  }

  note(stageId: StageId, text: string) {
    (this.notes[stageId] ??= []).push(text);
  }

  /** Visit blocks children-first in pedagogical order: CTEs (dependency order), then subqueries before the clause that uses them. */
  run(): void {
    const a = this.a;
    if (!a.rootId) return;
    const done = new Set<BlockId>();
    for (const id of a.graph.cteOrder) this.block(id, done);
    // A CTE nothing reads is never evaluated by PostgreSQL: one explicit step says so instead of silently showing nothing.
    for (const c of topCtes(a)) {
      if (done.has(c.id) || c.cte?.usedBy.length) continue;
      done.add(c.id);
      this.push({ id: this.id(c.id, "block-result"), blockId: c.id, step: "block-result", exec: this.none(`CTE ${c.name ?? ""} is never read by the query, so PostgreSQL never runs it and it has no rows to show.`, c.id), label: "illustrative", title: blockTitle(c), range: c.outerRange });
    }
    this.block(a.rootId, done);
    // The learner's exact query, run once (never derived).
    const root = a.blocks[a.rootId];
    const stmt = a.statement?.range ?? root.range;
    this.push({ id: this.id(a.rootId, "final"), blockId: a.rootId, step: "final", exec: this.sqlExec(this.t.at(stmt), null), label: "executed", title: TITLES.final!, range: stmt });
  }

  private block(id: BlockId, done: Set<BlockId>): void {
    if (done.has(id)) return;
    done.add(id);
    const a = this.a;
    const b = a.blocks[id];
    if (!b) return;
    // Children first (pedagogical order only; PostgreSQL may run them in any order or not at all).
    for (const c of b.childIds) {
      const cb = a.blocks[c];
      if (!cb || (cb.kind === "cte" && cb.parentId === a.rootId)) continue;
      this.block(c, done);
    }
    if (b.kind === "cte" && b.cte?.recursive) return this.recursive(b);
    if (b.kind === "recursive-step") {
      // Run on its own, the step would join the WHOLE result, not one iteration's rows: that is no stage of the real evaluation.
      this.push({ id: this.id(b.id, "block-result"), blockId: b.id, step: "block-result", exec: this.none("The recursive step runs once per iteration, on the rows the previous iteration added; see the iterations step.", b.id), label: "illustrative", title: blockTitle(b), range: b.range });
      return;
    }
    if (b.kind === "setop" || (b.shape === "setop" && b.setOp)) return this.setop(b);
    if (b.shape === "setop") this.setopTail(b);
    if (b.shape !== "select") return this.result(b);
    if (!isClosed(a, id)) return this.correlatedEval(b);
    this.clauses(b);
    if (id !== a.rootId) this.result(b);
  }

  /** The relation a block produces, run on its own (CTE: by name; others: their own text). */
  private result(b: QueryBlock): void {
    const t = this.t;
    const id = this.id(b.id, "block-result");
    const title = blockTitle(b);
    if (b.id === this.a.rootId) return;
    if (!isClosed(this.a, b.id)) return;
    if (b.kind === "cte" && b.parentId === this.a.rootId) {
      if (b.cte?.dataModifying) { this.push({ id, blockId: b.id, step: "block-result", exec: this.none("A data-changing CTE is never run by the visualizer.", b.id), label: "illustrative", title, range: b.outerRange }); return; }
      const sql = `${withPrefix(t, this.a, this.a.rootId!)}SELECT * FROM ${b.name}`;
      this.push({ id, blockId: b.id, step: "block-result", exec: this.sqlExec(sql, "cte-select-star"), label: "executed", title, range: b.outerRange });
      return;
    }
    if (underNestedWith(this.a, b.id) && b.kind !== "subquery-from") {
      this.push({ id, blockId: b.id, step: "block-result", exec: this.none("This subquery sits inside a nested WITH; it is shown, not run on its own.", b.id), label: "illustrative", title, range: b.outerRange });
      return;
    }
    const prefix = withPrefix(t, this.a, b.id);
    const own = t.at(b.range);
    const sql = /^\s*with\b/i.test(own) && prefix ? `${prefix}SELECT * FROM (\n${own}\n) AS _df_b` : `${prefix}${own}`;
    const rule: RuleId = b.kind === "setop-branch" || b.kind === "recursive-anchor" ? "branch-standalone" : "subquery-standalone";
    this.push({ id, blockId: b.id, step: "block-result", exec: this.sqlExec(sql, rule), label: "executed", title, range: b.outerRange });
  }

  /** A set-operation node: its inputs (already visited as blocks) and the combined result. */
  private setop(b: QueryBlock): void {
    const t = this.t;
    const prefix = withPrefix(t, this.a, b.id);
    if (!isClosed(this.a, b.id)) return this.correlatedEval(b);
    const id = this.id(b.id, "setop");
    const own = t.at(b.range);
    const sql = /^\s*with\b/i.test(own) && prefix ? `${prefix}SELECT * FROM (\n${own}\n) AS _df_b` : `${prefix}${own}`;
    this.push({ id, blockId: b.id, step: "setop", clause: "setop", exec: this.sqlExec(sql, "branch-standalone"), label: "executed", title: blockTitle(b), range: b.setOp?.keywordRange ?? b.range,
      inputs: b.setOp ? [{ kind: "stage", stageId: this.id(b.setOp.leftId, "block-result") }, { kind: "stage", stageId: this.id(b.setOp.rightId, "block-result") }] : [] });
    if (b.id !== this.a.rootId) this.result(b);
  }

  /**
   * ORDER BY and LIMIT / OFFSET / FETCH written after a whole set operation (VZ-D): they apply to the combined result, after
   * every UNION / INTERSECT / EXCEPT, so they follow the last set-operation stage.
   */
  private setopTail(b: QueryBlock): void {
    const a = this.a;
    const t = this.t;
    const tails = b.clauses.filter((c) => c.kind === "order-by" || c.kind === "limit" || c.kind === "offset" || c.kind === "fetch");
    if (!tails.length || !isClosed(a, b.id) || underNestedWith(a, b.id)) return;
    const prefix = withPrefix(t, a, b.id);
    const node = b.childIds.map((x) => a.blocks[x]).find((x) => x?.kind === "setop");
    let prev: StageId | null = node ? this.id(node.id, "setop") : null;
    const tail = limitTail(b);
    const own = t.at(b.range);
    const whole: RuleId | null = b.id === a.rootId ? null : "subquery-standalone";
    let sliced = false;
    for (const c of tails) {
      const step = c.kind as StageStep;
      const sid = this.id(b.id, step);
      const base = { id: sid, blockId: b.id, step, clause: c.kind, title: `${TITLES[step] ?? c.kind}${b.id === a.rootId ? "" : ` · ${blockTitle(b)}`}`, range: c.range, inputs: prev ? [{ kind: "stage" as const, stageId: prev }] : [] };
      if (c.kind === "order-by") {
        const text = tail ? t.sql.slice(b.range.start, tail.start).trimEnd() : own;
        this.push({ ...base, exec: this.sqlExec(withOwn(prefix, text), tail ? "prefix-through-order" : whole), label: "executed" });
      } else {
        // One stage for the whole LIMIT/OFFSET/FETCH tail: the block's own text.
        if (sliced) continue;
        sliced = true;
        this.push({ ...base, exec: this.sqlExec(withOwn(prefix, own), whole), label: "executed" });
      }
      prev = sid;
    }
  }

  /** The logical clauses of one closed SELECT block. */
  private clauses(b: QueryBlock): void {
    const t = this.t;
    const a = this.a;
    const prefix = withPrefix(t, a, b.id);
    const nested = underNestedWith(a, b.id) || Boolean(b.kind !== "cte" && b.id !== a.rootId && clauseOf(b, "with"));
    const from = fromText(t, b);
    const where = bodyText(t, clauseOf(b, "where"));
    const gk = groupKeys(t, b);
    // Derived queries that list the resolved keys first group by POSITION (1, 2 …): a key that resolves to a constant
    // (`SELECT 'x' AS src … GROUP BY 1`) is "non-integer constant in GROUP BY" when written as an expression (VZ-H).
    const byPosition = gk ? gk.keys.map((_, i) => String(i + 1)) : null;
    // Queries over the learner's own SELECT list keep the learner's own GROUP BY text: its ordinals and aliases name the same items.
    const ownGroup = gk && gk.keys.length ? [bodyText(t, clauseOf(b, "group-by")) ?? gk.keys.join(", ")] : null;
    const having = bodyText(t, clauseOf(b, "having"));
    const select = selectText(t, b);
    const win = windowDefs(t, b);
    // Window calls written only in ORDER BY (VZ-M): the window stage shows their values as extra columns.
    const selItems = (() => { const sc = clauseOf(b, "select"); return sc?.detail.kind === "select" ? sc.detail.items : []; })();
    const wcl = clauseOf(b, "window");
    const orderWins = wcl?.detail.kind === "window" ? wcl.detail.calls.filter((w) => !selItems.some((i) => w.call.range.start >= i.range.start && w.call.range.end <= i.range.end)) : [];
    const orderWindowCols = orderWins.map((w, i) => `, ${t.at(w.call.range)} AS order_window_${i + 1}`).join("");
    const orderClause = clauseOf(b, "order-by");
    const order = orderClause && orderClause.detail.kind === "order-by" ? t.at(orderClause.bodyRange) : null;
    const illus = (msg: string) => this.none(msg, b.id);
    let prev: StageId | null = null;
    const input = () => (prev ? [{ kind: "stage" as const, stageId: prev }] : b.tablesRead.map((name) => ({ kind: "table" as const, name })));

    for (const c of b.clauses) {
      const step = c.kind as StageStep;
      const sid = this.id(b.id, step, c.kind === "join" && c.detail.kind === "join" ? c.detail.item : undefined);
      const base = { id: sid, blockId: b.id, step, clause: c.kind, title: `${TITLES[step] ?? c.kind}${b.id === a.rootId ? "" : ` · ${blockTitle(b)}`}`, range: c.range, inputs: input() };
      if (c.kind === "with" || c.kind === "values" || c.kind === "locking") continue;
      if (nested) { this.push({ ...base, exec: illus("Nested WITH: this step is shown, not run (structure only)."), label: "illustrative" }); prev = sid; continue; }
      switch (c.kind) {
        case "from": {
          if (!from) break;
          const first = c.detail.kind === "from" && b.fromItems.some((f) => f.join) ? fromText(t, b, firstJoinIndex(b) - 1) : from;
          const sql = `${prefix}${assemble({ select: "*", from: first })}`;
          this.push({ ...base, exec: this.sqlExec(sql, "prefix-from"), label: "executed" });
          break;
        }
        case "join": {
          if (c.detail.kind !== "join") break;
          const k = c.detail.item;
          const upTo = fromText(t, b, lastIndexOfJoinGroup(b, k));
          const sql = `${prefix}${assemble({ select: "*", from: upTo })}`;
          this.push({ ...base, exec: this.sqlExec(sql, "prefix-from"), label: "executed" });
          this.joinStats(sid, b, k, prefix);
          // `a JOIN b ON …, c`: the comma item after the join is a cross join with everything before it (VZ-I). It has no clause
          // of its own, so it gets its own FROM step here (the step rows multiply by its row count).
          let last = sid;
          for (let j = lastIndexOfJoinGroup(b, k) + 1; j < b.fromItems.length && !b.fromItems[j].join; j++) {
            if (b.fromItems[j].groupId !== undefined) break;
            const cid = this.id(b.id, "join", j);
            this.push({ ...base, id: cid, title: `FROM , ${t.at(b.fromItems[j].range)}${b.id === a.rootId ? "" : ` · ${blockTitle(b)}`}`, range: b.fromItems[j].range, inputs: [{ kind: "stage", stageId: last }],
              exec: this.sqlExec(`${prefix}${assemble({ select: "*", from: fromText(t, b, j) })}`, "prefix-from"), label: "executed" });
            last = cid;
          }
          if (last !== sid) { prev = last; continue; }
          break;
        }
        case "where": {
          const sql = `${prefix}${assemble({ select: "*", from, where })}`;
          this.push({ ...base, exec: this.sqlExec(sql, "prefix-where"), label: "executed" });
          this.probe(sid, "removed", `${prefix}${assemble({ select: "*", from, where: `(${where}) IS NOT TRUE` })}`, "where-not-true", 5);
          this.probe(sid, "verdicts", `${prefix}SELECT count(*) FILTER (WHERE _v IS TRUE) AS kept_true, count(*) FILTER (WHERE _v IS FALSE) AS removed_false, count(*) FILTER (WHERE _v IS NULL) AS removed_null FROM (\n${assemble({ select: `(${where})::boolean AS _v`, from })}\n) AS _df_v`, "where-not-true", 1, false);
          break;
        }
        case "group-by": {
          if (!gk) break;
          if (!gk.plain) { this.push({ ...base, exec: illus("GROUPING SETS / ROLLUP / CUBE: the groups are shown, not run as a separate step."), label: "illustrative" }); break; }
          const sql = gk.keys.length
            ? `${prefix}${assemble({ select: `${gk.keys.map((k, i) => `${k} AS _g${i}`).join(", ")}, count(*) AS rows_in_group`, from, where, groupBy: byPosition })}`
            : `${prefix}${assemble({ select: "count(*) AS rows_in_group", from, where })}`;
          this.push({ ...base, exec: this.sqlExec(sql, "group-keys"), label: "executed" });
          break;
        }
        case "having": {
          if (!gk?.plain) { this.push({ ...base, exec: illus("HAVING over grouping sets is shown, not run as a separate step."), label: "illustrative" }); break; }
          const keys = gk.keys;
          const keyCols = keys.length ? `${keys.map((k, i) => `${k} AS _g${i}`).join(", ")}, ` : "";
          const sel = `${keyCols}count(*) AS rows_in_group`;
          this.push({ ...base, exec: this.sqlExec(`${prefix}${assemble({ select: sel, from, where, groupBy: byPosition, having })}`, "having-same-groups"), label: "executed" });
          this.probe(sid, "removed", `${prefix}${assemble({ select: sel, from, where, groupBy: byPosition, having: `(${having}) IS NOT TRUE` })}`, "having-same-groups", 5);
          this.probe(sid, "verdicts", `${prefix}SELECT count(*) FILTER (WHERE _v IS TRUE) AS kept_true, count(*) FILTER (WHERE _v IS FALSE) AS removed_false, count(*) FILTER (WHERE _v IS NULL) AS removed_null FROM (\n${assemble({ select: `${keyCols}(${having})::boolean AS _v`, from, where, groupBy: byPosition })}\n) AS _df_v`, "having-same-groups", 1, false);
          break;
        }
        case "window": {
          if (!select || c.detail.kind !== "window") break;
          const sql = `${prefix}${assemble({ select: select + orderWindowCols, from, where, groupBy: ownGroup, having, window: win })}`;
          this.push({ ...base, exec: this.sqlExec(sql, "prefix-through-select"), label: "executed" });
          const parts = c.detail.calls[0]?.spec.partitionBy ?? [];
          if (parts.length) {
            // Grouped: the keys lead the list, so GROUP BY can name them by position (a constant key such as 'x' cannot be
            // written as an expression in GROUP BY, VZ-H).
            const lead = gk?.keys.length ? `${gk.keys.map((k, i) => `${k} AS _g${i}`).join(", ")}, ` : "";
            const inner = assemble({ select: lead + parts.map((p, i) => `${t.at(p.range)} AS _p${i}`).join(", "), from, where, groupBy: gk ? byPosition : null, having });
            this.probe(sid, "partitions", `${prefix}SELECT ${parts.map((_, i) => `_p${i}`).join(", ")}, count(*) AS rows_in_partition FROM (\n${inner}\n) AS _df_w GROUP BY ${parts.map((_, i) => `_p${i}`).join(", ")} ORDER BY ${parts.map((_, i) => `_p${i}`).join(", ")}`, "window-partitions");
          }
          break;
        }
        case "select": {
          if (!select) break;
          const sql = `${prefix}${assemble({ select, from, where, groupBy: gk?.plain ? ownGroup : null, having, window: win })}`;
          if (gk && !gk.plain) { this.push({ ...base, exec: illus("Grouping sets: the output is the final result."), label: "illustrative" }); break; }
          this.push({ ...base, exec: this.sqlExec(sql, "prefix-through-select"), label: "executed" });
          break;
        }
        case "distinct":
        case "distinct-on": {
          if (!select || (gk && !gk.plain)) break;
          const head = c.kind === "distinct" ? "DISTINCT " : `DISTINCT ON (${c.detail.kind === "distinct-on" ? c.detail.keys.map((k) => t.at(k.range)).join(", ") : ""}) `;
          const sql = `${prefix}${assemble({ select: head + select, from, where, groupBy: ownGroup, having, window: win, orderBy: c.kind === "distinct-on" ? order : null })}`;
          this.push({ ...base, exec: this.sqlExec(sql, c.kind === "distinct-on" ? "prefix-through-order" : "prefix-through-select"), label: "executed" });
          break;
        }
        case "order-by": {
          const tail = limitTail(b);
          const own = t.at(b.range);
          const text = tail ? t.sql.slice(b.range.start, tail.start).trimEnd() : own;
          this.push({ ...base, exec: this.sqlExec(withOwn(prefix, text), tail ? "prefix-through-order" : null), label: "executed" });
          break;
        }
        case "limit":
        case "offset":
        case "fetch": {
          // One stage for the whole LIMIT/OFFSET/FETCH tail: the block's own text.
          if (b.clauses.some((x) => (x.kind === "limit" || x.kind === "offset" || x.kind === "fetch") && x.logicalIndex < c.logicalIndex)) continue;
          this.push({ ...base, exec: this.sqlExec(withOwn(prefix, t.at(b.range)), b.id === a.rootId ? null : "subquery-standalone"), label: "executed" });
          break;
        }
        default:
          break;
      }
      prev = sid;
    }
  }

  /** Matched and unmatched counts for one join step (ON joins only; USING / NATURAL keep the step rows only). */
  private joinStats(sid: StageId, b: QueryBlock, k: number, prefix: string): void {
    const t = this.t;
    const item = b.fromItems[k];
    const j = item.join;
    if (!j || j.condition.kind !== "on" || item.groupId !== undefined) return;
    const left = fromText(t, b, k - 1);
    if (!left) return;
    const right = t.at(item.range);
    const on = t.at(j.condition.expr.range);
    if (item.source.kind === "derived" && item.source.lateral) return;
    const c = (sql: string) => `(SELECT count(*) FROM ${sql})`;
    this.probe(sid, "join-stats", `${prefix}SELECT ${c(left)} AS left_rows, ${c(right)} AS right_rows, ${c(`${left}\nJOIN ${right} ON ${on}`)} AS matched_pairs, ${c(`${left}\nWHERE NOT EXISTS (SELECT 1 FROM ${right} WHERE ${on})`)} AS unmatched_left, ${c(`${right}\nWHERE NOT EXISTS (SELECT 1 FROM ${left} WHERE ${on})`)} AS unmatched_right`, "join-unmatched-not-exists", 1, false);
  }

  /** Correlated subquery: evaluated for the first N outer rows, with the outer references as parameters (rule correlated-parameters). */
  private correlatedEval(b: QueryBlock): void {
    const a = this.a;
    const t = this.t;
    const sid = this.id(b.id, "subquery-eval");
    const title = blockTitle(b);
    const parent = b.parentId ? a.blocks[b.parentId] : undefined;
    const inside = subtree(a, b.id);
    const refs = [...inside].flatMap((x) => a.blocks[x]?.outerRefs ?? []).filter((r) => !inside.has(r.providerBlockId));
    const why = (m: string) => this.push({ id: sid, blockId: b.id, step: "subquery-eval", exec: this.none(m, b.id), label: "illustrative", title, range: b.outerRange });
    if (!parent || refs.some((r) => r.providerBlockId !== parent.id || r.certainty !== "resolved")) return void why("This subquery refers to a query further out; its values are explained, not computed per row.");
    if (!isClosed(a, parent.id) || underNestedWith(a, b.id)) return void why("The outer query is itself correlated or nested; per-row values are not computed.");
    // A LATERAL item sees the FROM items before it; any other subquery is evaluated against the whole FROM row set.
    const lateralAt = b.kind === "lateral" ? parent.fromItems.findIndex((f) => f.source.kind === "derived" && f.source.blockId === b.id) : -1;
    const from = lateralAt > 0 ? fromText(t, parent, lateralAt - 1) : lateralAt === 0 ? null : fromText(t, parent);
    if (!from) return void why("The outer query has no FROM rows to evaluate against.");
    const prefix = withPrefix(t, a, parent.id);
    const refTexts = [...new Set(refs.map((r) => t.at(r.ref.range)))];
    const host = b.context.hostExpr && (b.context.clause === "where" || b.context.clause === "select") && !clauseOf(parent, "group-by") ? t.at(b.context.hostExpr.range) : null;
    const cols = [...refTexts.map((x, i) => `${x} AS _o${i}`), ...refTexts.map((x, i) => `pg_typeof(${x})::text AS _t${i}`), ...(host ? [`(${host}) AS _verdict`] : [])];
    // One row per distinct (outer reference values, verdict): repeated keys add nothing. For a WHERE host the rows are interleaved by
    // verdict, so kept and removed rows both appear when both exist. Every listed row is still a real outer row, evaluated exactly.
    const keyOrder = refTexts.map((_, i) => `_o${i}`).join(", ");
    const filter = host && b.context.clause === "where";
    const order = filter ? `row_number() OVER (PARTITION BY _verdict ORDER BY ${keyOrder}), _verdict DESC NULLS LAST, ${keyOrder}` : keyOrder;
    // Outside WHERE (SELECT list, ORDER BY …) the subquery only runs for rows WHERE kept: sample those rows only.
    const where = b.context.clause !== "where" && lateralAt < 0 ? bodyText(t, clauseOf(parent, "where")) : null;
    const outerSql = `${prefix}SELECT * FROM (\n${assemble({ select: `DISTINCT ${cols.join(", ")}`, from, where: where ?? undefined })}\n) AS _df_outer\nORDER BY ${order}`;
    const holes = refs.map((r) => ({ start: r.ref.range.start - b.range.start, end: r.ref.range.end - b.range.start, ref: refTexts.indexOf(t.at(r.ref.range)) }))
      .filter((h) => h.start >= 0 && h.end <= b.range.end - b.range.start);
    if (holes.length !== refs.length) return void why("An outer reference could not be located in the subquery text.");
    this.push({ id: sid, blockId: b.id, step: "subquery-eval", exec: this.sqlExec(outerSql, "correlated-parameters"), label: "executed", title, range: b.outerRange,
      perOuterRow: { outerStageId: this.id(parent.id, "from"), sample: this.o.outerRows }, inputs: [{ kind: "outer-row", blockId: parent.id, columns: refTexts }] });
    this.correlated.push({ stageId: sid, blockId: b.id, outerSql, refTexts, hasVerdict: Boolean(host), template: { prefix: withPrefix(t, a, b.id), text: t.at(b.range), holes }, sample: this.o.outerRows });
    this.note(sid, `Evaluated for up to ${this.o.outerRows} outer rows, one per distinct value of ${refTexts.join(", ")}${filter ? ", taking rows the condition keeps and rows it removes in turn" : ""}. Each value is exact for its row.`);
  }

  /** WITH RECURSIVE: the result by name, and (UNION ALL only) the rows per iteration via a counter column. */
  private recursive(b: QueryBlock): void {
    const a = this.a;
    const t = this.t;
    this.result(b);
    const sid = this.id(b.id, "recursive-iteration");
    const title = `${blockTitle(b)} · iterations`;
    const all = (b.setOp ?? b.childIds.map((x) => a.blocks[x]).find((x) => x?.setOp)?.setOp)?.all ?? false;
    const anchor = (b.cte?.anchorIds ?? []).map((x) => a.blocks[x]).filter(Boolean);
    const steps = (b.cte?.stepIds ?? []).map((x) => a.blocks[x]).filter(Boolean);
    const why = (m: string) => this.push({ id: sid, blockId: b.id, step: "recursive-iteration", exec: this.none(m, b.id), label: "illustrative", title, range: b.outerRange });
    if (!all) return void why("UNION (without ALL) removes duplicates between iterations, so the iterations cannot be counted exactly; the final rows are exact.");
    if (anchor.length !== 1 || steps.length !== 1) return void why("Several anchor or step branches: iterations are not shown.");
    // A column list (`chain(employee_id, name, depth)`) names the first columns only; the added counter keeps its own name
    // (PostgreSQL allows fewer names than columns), so the rewrite below works unchanged (VZ-K).
    const step = steps[0];
    const selfItem = step.fromItems.find((f) => f.source.kind === "table" && f.source.cteId === b.id);
    const lastItem = (blk: QueryBlock) => { const s = clauseOf(blk, "select"); return s?.detail.kind === "select" ? s.detail.items : []; };
    const ai = lastItem(anchor[0]);
    const si = lastItem(step);
    if (!selfItem || !ai.length || !si.length || si.some((x) => x.kind === "star") || ai.some((x) => x.kind === "star")) return void why("The recursive step selects * or its self-reference could not be found: iterations are not shown.");
    const iter = "__df_iter";
    const ins = [
      { at: ai[ai.length - 1].range.end, text: `, 0 AS ${iter}` },
      { at: si[si.length - 1].range.end, text: `, ${selfItem.alias}.${iter} + 1` },
    ].sort((x, y) => y.at - x.at);
    let cte = t.at(b.outerRange);
    for (const i of ins) {
      const off = i.at - b.outerRange.start;
      cte = cte.slice(0, off) + i.text + cte.slice(off);
    }
    const prefix = withPrefix(t, a, a.rootId!, { cteId: b.id, text: cte });
    // The CTE is read lazily up to the cap, so a recursion with no stop of its own still ends here (R13).
    const capped = `(SELECT * FROM ${b.name} LIMIT ${ITERATION_ROW_CAP + 1}) AS _df_r`;
    const sql = `${prefix}SELECT ${iter} AS iteration, count(*) AS rows_added FROM ${capped} GROUP BY ${iter} ORDER BY ${iter}`;
    this.push({ id: sid, blockId: b.id, step: "recursive-iteration", exec: this.sqlExec(sql, "recursive-iteration-counter"), label: "executed", title, range: b.outerRange });
    this.probe(sid, "iterations", `${prefix}SELECT * FROM ${capped} ORDER BY ${iter}`, "recursive-iteration-counter", 50, true);
  }
}

/** A block's own text already starts with its WITH (the main query's range includes it): do not add the prefix twice. */
function withOwn(prefix: string, own: string): string {
  if (!prefix) return own;
  return /^\s*with\b/i.test(own) ? own : `${prefix}${own}`;
}

function firstJoinIndex(b: QueryBlock): number {
  const i = b.fromItems.findIndex((f: FromItem) => f.join);
  return i < 0 ? b.fromItems.length : i;
}

/** For a join inside a parenthesised group, include the whole group (a prefix that cuts the group would not parse). */
function lastIndexOfJoinGroup(b: QueryBlock, k: number): number {
  const g = b.fromItems[k].groupId;
  if (g === undefined) return k;
  let last = k;
  b.fromItems.forEach((f, i) => { if (f.groupId === g) last = Math.max(last, i); });
  return last;
}

/** Start of the LIMIT/OFFSET/FETCH tail of a block, when it has one. */
function limitTail(b: QueryBlock): SourceRange | null {
  const tails = b.clauses.filter((c) => (c.kind === "limit" || c.kind === "offset" || c.kind === "fetch") && c.range);
  if (!tails.length) return null;
  const start = Math.min(...tails.map((c) => c.range!.start));
  return { start, end: b.range.end };
}

/** Build the stages (with SQL, rule and label) and their probes for one analysis. */
export function derivePlan(a: QueryAnalysis, opts: DeriveOptions = {}): DerivedPlan {
  const o = { ...DEFAULTS, ...opts };
  const b = new Builder(a, new Text(a.sql), o);
  b.run();
  return { stages: b.stages, probes: b.probes, correlated: b.correlated, notes: b.notes };
}

/** Lower a label (never raise): executed > derived > illustrative. */
export function lowerLabel(current: StageLabel, cap: StageLabel): StageLabel {
  const rank: Record<StageLabel, number> = { illustrative: 0, derived: 1, executed: 2 };
  return rank[cap] < rank[current] ? cap : current;
}
