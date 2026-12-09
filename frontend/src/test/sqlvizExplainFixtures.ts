/**
 * Hand-built BlockModel fixtures for the explanation engine tests (agent E), written against B's types.ts before B's analyzer lands.
 * Ranges are found in the SQL text, so every `text` really is a slice of the query. When `analyzeSql` exists, the F_CASES sweep
 * (sqlvizExplainCases.test.ts) runs the engine on real analyses as well.
 */
import { LOGICAL_ORDER } from "../site/lib/sqlviz/types";
import type {
  AggregateCall, BlockId, BlockKind, BlockModel, ClauseDetail, ClauseKind, ColumnRefResolution, Conjunct, ExecutionStage, ExprRef,
  FromItem, JoinInfo, LogicalClause, OuterRef, OutputColumn, QueryBlock, SelectItem, SortKey, SourceRange, StageLabel, WindowCall,
} from "../site/lib/sqlviz/types";
import type { ExecInput, StageMetrics } from "../site/lib/visual/classic/explain";

/** Canonical key as B defines it: whitespace removed and lower-cased outside string literals. */
export function keyOf(text: string): string {
  let out = "";
  let inStr = false;
  for (const ch of text) {
    if (ch === "'") { inStr = !inStr; out += ch; continue; }
    if (inStr) { out += ch; continue; }
    if (/\s/.test(ch)) continue;
    out += ch.toLowerCase();
  }
  return out;
}

export class Fx {
  blocks: Record<BlockId, QueryBlock> = {};
  constructor(public sql: string) {}
  r(text: string, nth = 0, from = 0): SourceRange {
    let i = this.sql.indexOf(text, from);
    for (let k = 0; k < nth && i >= 0; k++) i = this.sql.indexOf(text, i + 1);
    if (i < 0) throw new Error(`fixture: "${text}" not in sql`);
    return { start: i, end: i + text.length };
  }
  e(text: string, nth = 0): ExprRef { const range = this.r(text, nth); return { range, text, key: keyOf(text) }; }
  col(text: string, blockId: BlockId, clause: ClauseKind, opts: { nullableSide?: boolean; levelsUp?: number; nth?: number } = {}): ColumnRefResolution {
    const [q, c] = text.includes(".") ? text.split(".") : [null, text];
    return { range: this.r(text, opts.nth ?? 0), text, qualifier: q, column: c, blockId, clause, status: "resolved", resolved: { scopeId: `s:${blockId}`, relationAlias: q ?? "", column: c, levelsUp: opts.levelsUp ?? 0, nullableSide: Boolean(opts.nullableSide) } };
  }
  agg(text: string, fn: string, opts: Partial<AggregateCall> = {}, nth = 0): AggregateCall {
    return { fn, call: this.e(text, nth), args: [], star: false, distinct: false, withinGroup: false, ...opts };
  }
  sort(text: string, dir: "asc" | "desc" = "asc", nth = 0): SortKey {
    return { expr: this.e(text, nth), direction: dir, explicitDirection: dir === "desc", nulls: dir === "asc" ? "last" : "first", explicitNulls: false };
  }
  win(text: string, fn: string, spec: { partitionBy?: string[]; orderBy?: SortKey[]; overAggregate?: boolean; frameSensitive?: boolean }): WindowCall {
    return {
      fn, call: this.e(text), args: [],
      spec: { partitionBy: (spec.partitionBy ?? []).map((p) => this.e(p)), orderBy: spec.orderBy ?? [], frame: { source: "default", mode: "range", start: { kind: "unbounded-preceding" }, end: { kind: "current-row" }, exclude: "no-others" } },
      overAggregate: Boolean(spec.overAggregate), frameSensitive: spec.frameSensitive ?? !["row_number", "rank", "dense_rank", "lag", "lead"].includes(fn),
    };
  }
  conj(text: string, kind: Conjunct["kind"], refs: ColumnRefResolution[] = [], negated = false, subqueryId?: BlockId): Conjunct {
    return { expr: this.e(text), kind, negated, columnRefs: refs, subqueryId };
  }
  sel(text: string, outputName: string, kind: SelectItem["kind"], extra: Partial<SelectItem> = {}, index = 0): SelectItem {
    const expr = this.e(text);
    return { index, expr, alias: null, range: expr.range, outputName, kind, aggregates: [], windows: [], functions: [], subqueryIds: [], ...extra };
  }
  table(name: string, alias: string, index: number, opts: { join?: JoinInfo; cteId?: BlockId; text?: string; comma?: boolean } = {}): FromItem {
    return { index, alias, range: this.r(opts.text ?? (alias === name ? name : `${name} ${alias}`)), source: { kind: "table", name, cteId: opts.cteId }, join: opts.join, comma: Boolean(opts.comma) };
  }
  join(type: JoinInfo["type"], keyword: string, onText: string | null, left: string[], right: string, equi: [ColumnRefResolution, ColumnRefResolution][] = [], conjuncts: Conjunct[] = []): JoinInfo {
    const kwRange = this.r(keyword);
    return {
      type, natural: false, lateral: false, keyword, keywordRange: kwRange, range: onText ? { start: kwRange.start, end: this.r(onText).end } : kwRange,
      condition: onText ? { kind: "on", expr: this.e(onText), conjuncts, equiPairs: equi.map(([l, r]) => ({ left: l, right: r })), residual: false } : { kind: "none" },
      leftAliases: left, rightAlias: right,
    };
  }
  clause(blockId: BlockId, kind: ClauseKind, text: string | null, detail: ClauseDetail, extra: Partial<LogicalClause> = {}): LogicalClause {
    const range = text ? this.r(text) : undefined;
    return { kind, blockId, logicalIndex: 0, textualIndex: 0, range, implicit: !text, subqueryIds: [], detail, support: { level: "full", reasons: [] }, ...extra };
  }
  block(b: {
    id: BlockId; kind: BlockKind; parentId?: BlockId | null; name?: string; text: string; outerText?: string; clauses: LogicalClause[]; fromItems?: FromItem[];
    outerRefs?: OuterRef[]; output?: OutputColumn[] | null; tablesRead?: string[]; ctesRead?: BlockId[]; predicate?: QueryBlock["predicate"];
    context?: QueryBlock["context"]; setOp?: QueryBlock["setOp"]; cte?: Partial<NonNullable<QueryBlock["cte"]>>;
  }): QueryBlock {
    const range = this.r(b.text);
    // Logical order: LOGICAL_ORDER rank, joins in text order. Textual order: by range start.
    const clauses = [...b.clauses].sort((p, q) => LOGICAL_ORDER.indexOf(p.kind) - LOGICAL_ORDER.indexOf(q.kind) || (p.range?.start ?? 0) - (q.range?.start ?? 0));
    clauses.forEach((c, i) => { c.logicalIndex = i; });
    [...clauses].sort((p, q) => (p.range?.start ?? Infinity) - (q.range?.start ?? Infinity)).forEach((c, i) => { c.textualIndex = i; });
    const parent = b.parentId ? this.blocks[b.parentId] : undefined;
    const qb: QueryBlock = {
      id: b.id, kind: b.kind, parentId: b.parentId ?? null, childIds: [], depth: parent ? parent.depth + 1 : 0,
      name: b.name ?? null, nameKey: b.name ? b.name.toLowerCase() : null, range, outerRange: b.outerText ? this.r(b.outerText) : range,
      context: b.context ?? (b.kind === "main" ? { clause: "root", role: "root" } : b.kind === "cte" ? { clause: "with", role: "cte-body" } : { clause: "where", role: "predicate" }),
      shape: b.setOp ? "setop" : "select", predicate: b.predicate, setOp: b.setOp,
      cte: b.kind === "cte" ? { recursive: false, columnNames: null, materialized: "default", index: 0, usedBy: [], dataModifying: false, ...b.cte } : undefined,
      clauses, fromItems: b.fromItems ?? [], tablesRead: b.tablesRead ?? [], ctesRead: b.ctesRead ?? [], outerRefs: b.outerRefs ?? [],
      output: b.output === undefined ? [] : b.output, scopeId: `s:${b.id}`, support: { level: "full", reasons: [] },
    };
    this.blocks[b.id] = qb;
    if (parent) parent.childIds.push(b.id);
    return qb;
  }
  outerRef(text: string, blockId: BlockId, provider: BlockId, alias: string, nth = 0): OuterRef {
    return { ref: this.col(text, blockId, "where", { levelsUp: 1, nth }), providerBlockId: provider, providerAlias: alias, levelsUp: 1, certainty: "resolved" };
  }
  model(status: BlockModel["status"] = "ok", rootId: BlockId | null = "main"): BlockModel {
    const ids = Object.keys(this.blocks).sort((a, b) => this.blocks[a].range.start - this.blocks[b].range.start);
    for (const b of Object.values(this.blocks)) b.childIds.sort((p, q) => this.blocks[p].range.start - this.blocks[q].range.start);
    const ctes = ids.filter((id) => this.blocks[id].kind === "cte");
    const unused = ctes.filter((id) => !(this.blocks[id].cte?.usedBy.length));
    return {
      sql: this.sql, status, rootId, blocks: this.blocks, textualOrder: ids,
      graph: { nodes: ids, edges: [], cteOrder: ctes.filter((c) => !unused.includes(c)), unusedCtes: unused, correlated: ids.filter((id) => this.blocks[id].outerRefs.length) },
      scopes: {}, columnRefs: [], features: [], fallbacks: [], volatile: [],
    };
  }
}

export const out = (name: string, kind: OutputColumn["kind"] = "column", expr: ExprRef | null = null, origin?: OutputColumn["origin"]): OutputColumn => ({ name, kind, expr, type: null, origin });

/** Stage + result builder. `count` null = the stage did not run. */
export function stages(list: { id: string; blockId: BlockId; step: ExecutionStage["step"]; clause?: ClauseKind; logical: number; count?: number | null; exact?: boolean; label?: StageLabel; columns?: string[]; sample?: unknown[][]; perOuterRow?: number; metrics?: StageMetrics; range?: SourceRange; error?: string }[]): ExecInput {
  const ex: ExecInput = { stages: [], results: {}, metrics: {} };
  for (const s of list) {
    ex.stages.push({
      id: s.id, blockId: s.blockId, step: s.step, clause: s.clause, order: { logical: s.logical, textual: s.logical }, inputs: [], outputRef: s.id,
      exec: s.count === null ? { mode: "none", reason: { reason: { code: "cancelled" }, scope: "block", message: "not run" } } : { mode: "sql", sql: "-- fixture", equivalence: null },
      label: s.label ?? "executed", range: s.range, title: s.id, caps: { rows: 200, timeoutMs: 2000 },
      perOuterRow: s.perOuterRow !== undefined ? { outerStageId: "main#from", sample: s.perOuterRow } : undefined,
    });
    if (s.error) ex.results![s.id] = { stageId: s.id, status: "error", columns: [], rowCount: null, truncated: false, error: { message: s.error } };
    else if (s.count !== null && s.count !== undefined) ex.results![s.id] = { stageId: s.id, status: "ok", columns: (s.columns ?? []).map((name) => ({ name, type: null })), rowCount: { value: s.count, exact: s.exact ?? true }, truncated: false, sample: s.sample };
    if (s.metrics) ex.metrics![s.id] = s.metrics;
  }
  return ex;
}

/* ───────────── scenarios ───────────── */

export const Q207_SQL = `SELECT s.supplier_id, s.company_name
FROM suppliers s
WHERE NOT EXISTS (
    SELECT 1
    FROM products p
    JOIN order_details d ON d.product_id = p.product_id
    JOIN orders o ON o.order_id = d.order_id
    WHERE p.supplier_id = s.supplier_id
      AND o.order_date >= DATE '1998-06-01'
)
ORDER BY s.supplier_id;`;

/** q207: NOT EXISTS, correlated, with two joins inside. */
export function q207() {
  const f = new Fx(Q207_SQL);
  const subText = Q207_SQL.slice(Q207_SQL.indexOf("SELECT 1"), Q207_SQL.indexOf("'1998-06-01'") + "'1998-06-01'".length);
  const existsText = Q207_SQL.slice(Q207_SQL.indexOf("NOT EXISTS"), Q207_SQL.indexOf(")\nORDER BY") + 1);
  f.block({
    id: "main", kind: "main", text: Q207_SQL.slice(0, -1),
    fromItems: [f.table("suppliers", "s", 0)], tablesRead: ["suppliers"],
    clauses: [
      f.clause("main", "from", "FROM suppliers s", { kind: "from", items: [0] }),
      f.clause("main", "where", `WHERE ${existsText}`, { kind: "where", predicate: f.e(existsText), conjuncts: [f.conj(existsText, "exists", [], true, "main/where:0")], aggregates: [] }, { subqueryIds: ["main/where:0"] }),
      f.clause("main", "select", "SELECT s.supplier_id, s.company_name", { kind: "select", items: [f.sel("s.supplier_id", "supplier_id", "column"), f.sel("s.company_name", "company_name", "column", {}, 1)] }),
      f.clause("main", "order-by", "ORDER BY s.supplier_id", { kind: "order-by", keys: [f.sort("s.supplier_id", "asc", 2)] }),
    ],
    output: [out("supplier_id", "column", f.e("s.supplier_id"), { relationAlias: "s", column: "supplier_id", table: "suppliers" }), out("company_name", "column", f.e("s.company_name"), { relationAlias: "s", column: "company_name", table: "suppliers" })],
  });
  const j1 = f.join("inner", "JOIN order_details d", "d.product_id = p.product_id", ["p"], "d", [[f.col("d.product_id", "main/where:0", "join"), f.col("p.product_id", "main/where:0", "join")]]);
  j1.keyword = "JOIN";
  const j2 = f.join("inner", "JOIN orders o", "o.order_id = d.order_id", ["p", "d"], "o", [[f.col("o.order_id", "main/where:0", "join"), f.col("d.order_id", "main/where:0", "join")]]);
  j2.keyword = "JOIN";
  f.block({
    id: "main/where:0", kind: "subquery-exists", parentId: "main", text: subText, outerText: existsText, predicate: { negated: true },
    context: { clause: "where", role: "predicate" },
    fromItems: [f.table("products", "p", 0), f.table("order_details", "d", 1, { join: j1 }), f.table("orders", "o", 2, { join: j2 })], tablesRead: ["products", "order_details", "orders"],
    outerRefs: [f.outerRef("s.supplier_id", "main/where:0", "main", "s", 1)],
    clauses: [
      f.clause("main/where:0", "from", "FROM products p", { kind: "from", items: [0] }),
      f.clause("main/where:0", "join", "JOIN order_details d ON d.product_id = p.product_id", { kind: "join", item: 1, join: j1 }),
      f.clause("main/where:0", "join", "JOIN orders o ON o.order_id = d.order_id", { kind: "join", item: 2, join: j2 }),
      f.clause("main/where:0", "where", "WHERE p.supplier_id = s.supplier_id\n      AND o.order_date >= DATE '1998-06-01'", { kind: "where", predicate: f.e("p.supplier_id = s.supplier_id\n      AND o.order_date >= DATE '1998-06-01'"), conjuncts: [f.conj("p.supplier_id = s.supplier_id", "comparison"), f.conj("o.order_date >= DATE '1998-06-01'", "comparison")], aggregates: [] }),
      f.clause("main/where:0", "select", "SELECT 1", { kind: "select", items: [f.sel("1", "?column?", "literal")] }),
    ],
    output: [out("?column?", "literal")],
  });
  return f;
}

/** Real counts for q207 from the stage-1 dump (E_AUDIT §3.5) and its real EXPLAIN estimates (E_AUDIT E-01). */
export function q207Exec() {
  return stages([
    { id: "main#from", blockId: "main", step: "from", clause: "from", logical: 1, count: 29 },
    { id: "main#where", blockId: "main", step: "where", clause: "where", logical: 2, count: 7 },
    { id: "main#select", blockId: "main", step: "select", clause: "select", logical: 3, count: 7 },
    { id: "main#order-by", blockId: "main", step: "order-by", clause: "order-by", logical: 4, count: 7 },
    { id: "main#final", blockId: "main", step: "final", logical: 5, count: 7, columns: ["supplier_id", "company_name"], sample: [[1, "Exotic Liquids"]] },
  ]);
}
export const Q207_PLAN = {
  analyze: false,
  nodes: [
    { type: "Sort", estimatedRows: 1 },
    { type: "Hash Join", joinType: "Right Anti", estimatedRows: 1 },
    { type: "Hash Join", estimatedRows: 459 },
    { type: "Hash Join", estimatedRows: 459 },
    { type: "Seq Scan", relation: "order_details", estimatedRows: 1360 },
    { type: "Hash", estimatedRows: 27 },
    { type: "Seq Scan", relation: "orders", estimatedRows: 27 },
    { type: "Hash", estimatedRows: 200 },
    { type: "Seq Scan", relation: "products", estimatedRows: 200 },
    { type: "Hash", estimatedRows: 60 },
    { type: "Seq Scan", relation: "suppliers", estimatedRows: 60 },
  ],
};

export const C08_SQL = `SELECT p.product_id, p.product_name, p.category_id, p.unit_price
FROM products p
WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id)
ORDER BY p.category_id, p.unit_price DESC, p.product_id`;

/** C08: correlated scalar subquery in WHERE, over the same table. */
export function c08() {
  const f = new Fx(C08_SQL);
  const subText = "SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id";
  const whereText = `p.unit_price > (${subText})`;
  f.block({
    id: "main", kind: "main", text: C08_SQL, fromItems: [f.table("products", "p", 0)], tablesRead: ["products"],
    clauses: [
      f.clause("main", "from", "FROM products p", { kind: "from", items: [0] }),
      f.clause("main", "where", `WHERE ${whereText}`, { kind: "where", predicate: f.e(whereText), conjuncts: [f.conj(whereText, "comparison", [f.col("p.unit_price", "main", "where", { nth: 1 })], false, "main/where:0")], aggregates: [] }, { subqueryIds: ["main/where:0"] }),
      f.clause("main", "select", "SELECT p.product_id, p.product_name, p.category_id, p.unit_price", { kind: "select", items: [f.sel("p.product_id", "product_id", "column")] }),
      f.clause("main", "order-by", "ORDER BY p.category_id, p.unit_price DESC, p.product_id", { kind: "order-by", keys: [f.sort("p.category_id", "asc", 2), f.sort("p.unit_price", "desc", 2), f.sort("p.product_id", "asc", 1)] }),
    ],
    output: ["product_id", "product_name", "category_id", "unit_price"].map((n) => out(n, "column", f.e(`p.${n}`), { relationAlias: "p", column: n, table: "products" })),
  });
  f.block({
    id: "main/where:0", kind: "subquery-scalar", parentId: "main", text: subText, outerText: `(${subText})`, context: { clause: "where", role: "predicate" },
    fromItems: [f.table("products", "p2", 0)], tablesRead: ["products"], outerRefs: [f.outerRef("p.category_id", "main/where:0", "main", "p", 1)],
    clauses: [
      f.clause("main/where:0", "from", "FROM products p2", { kind: "from", items: [0] }),
      f.clause("main/where:0", "where", "WHERE p2.category_id = p.category_id", { kind: "where", predicate: f.e("p2.category_id = p.category_id"), conjuncts: [f.conj("p2.category_id = p.category_id", "comparison")], aggregates: [] }),
      f.clause("main/where:0", "group-by", null, { kind: "group-by", keys: [], grouping: "implicit", aggregates: [f.agg("AVG(p2.unit_price)", "avg")] }),
      f.clause("main/where:0", "select", "SELECT AVG(p2.unit_price)", { kind: "select", items: [f.sel("AVG(p2.unit_price)", "avg", "aggregate", { aggregates: [f.agg("AVG(p2.unit_price)", "avg")] })] }),
    ],
    output: [out("avg", "aggregate", f.e("AVG(p2.unit_price)"))],
  });
  return f;
}
export function c08Exec(withNullKey = false) {
  return stages([
    { id: "main#from", blockId: "main", step: "from", clause: "from", logical: 1, count: 77 },
    { id: "main#where", blockId: "main", step: "where", clause: "where", logical: 2, count: 27 },
    { id: "main/where:0#subquery-eval", blockId: "main/where:0", step: "subquery-eval", logical: 1, count: 3, perOuterRow: 3, label: "derived", columns: ["category_id", "avg"], sample: [[1, "37.98"], [2, "23.06"], [3, "25.16"]], metrics: withNullKey ? { label: "executed", nulls: { "p.category_id": 1 } } : undefined },
    { id: "main#final", blockId: "main", step: "final", logical: 9, count: 27, columns: ["product_id", "product_name", "category_id", "unit_price"] },
  ]);
}

export const LEFT_SQL = `SELECT c.customer_id, COUNT(*) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.freight > 10
GROUP BY c.customer_id
ORDER BY c.customer_id
LIMIT 5`;

/** LEFT JOIN undone by WHERE on the nullable side, plus COUNT(*) over the outer join. `isNull` swaps the WHERE for an anti-join test. */
export function leftJoin(isNull = false) {
  const sql = isNull ? LEFT_SQL.replace("o.freight > 10", "o.order_id IS NULL") : LEFT_SQL;
  const f = new Fx(sql);
  const w = isNull ? "o.order_id IS NULL" : "o.freight > 10";
  const j = f.join("left", "LEFT JOIN", "o.customer_id = c.customer_id", ["c"], "o", [[f.col("o.customer_id", "main", "join", { nullableSide: true }), f.col("c.customer_id", "main", "join", { nth: 1 })]]);
  const star = f.agg("COUNT(*)", "count", { star: true });
  f.block({
    id: "main", kind: "main", text: sql, fromItems: [f.table("customers", "c", 0), f.table("orders", "o", 1, { join: j })], tablesRead: ["customers", "orders"],
    clauses: [
      f.clause("main", "from", "FROM customers c", { kind: "from", items: [0] }),
      f.clause("main", "join", "LEFT JOIN orders o ON o.customer_id = c.customer_id", { kind: "join", item: 1, join: j }),
      f.clause("main", "where", `WHERE ${w}`, { kind: "where", predicate: f.e(w), conjuncts: [f.conj(w, isNull ? "is-null" : "comparison", [f.col(isNull ? "o.order_id" : "o.freight", "main", "where", { nullableSide: true })])], aggregates: [] }),
      f.clause("main", "group-by", "GROUP BY c.customer_id", { kind: "group-by", keys: [{ expr: f.e("c.customer_id", 2) }], grouping: "plain", aggregates: [] }),
      f.clause("main", "select", "SELECT c.customer_id, COUNT(*) AS orders", { kind: "select", items: [f.sel("c.customer_id", "customer_id", "column"), f.sel("COUNT(*)", "orders", "aggregate", { aggregates: [star] }, 1)] }),
      f.clause("main", "order-by", "ORDER BY c.customer_id", { kind: "order-by", keys: [f.sort("c.customer_id", "asc", 3)] }),
      f.clause("main", "limit", "LIMIT 5", { kind: "limit", value: f.e("5"), literal: 5 }),
    ],
    output: [out("customer_id", "column", f.e("c.customer_id")), out("orders", "aggregate", f.e("COUNT(*)"))],
  });
  return f;
}

export const CTE_SQL = `WITH days AS (SELECT order_date, COUNT(*) AS n FROM orders GROUP BY order_date),
flagged AS (SELECT order_date, n, LAG(order_date) OVER (ORDER BY order_date) AS prev, SUM(n) OVER (ORDER BY order_date) AS running FROM days),
spare AS (SELECT 1 AS x)
SELECT order_date, running FROM flagged ORDER BY order_date`;

/** Two chained CTEs with LAG and a running SUM (default frame), plus an unused CTE. */
export function cteWindows() {
  const f = new Fx(CTE_SQL);
  const daysBody = "SELECT order_date, COUNT(*) AS n FROM orders GROUP BY order_date";
  const flaggedBody = "SELECT order_date, n, LAG(order_date) OVER (ORDER BY order_date) AS prev, SUM(n) OVER (ORDER BY order_date) AS running FROM days";
  const mainText = "SELECT order_date, running FROM flagged ORDER BY order_date";
  f.block({
    id: "main", kind: "main", text: mainText, fromItems: [f.table("flagged", "flagged", 0, { cteId: "cte:flagged", text: "FROM flagged" })], ctesRead: ["cte:flagged"],
    clauses: [
      f.clause("main", "from", "FROM flagged", { kind: "from", items: [0] }),
      f.clause("main", "select", "SELECT order_date, running", { kind: "select", items: [f.sel("running", "running", "column")] }),
      f.clause("main", "order-by", "ORDER BY order_date", { kind: "order-by", keys: [f.sort("order_date", "asc", 7)] }, { range: f.r("ORDER BY order_date", 2) }),
    ],
    output: [out("order_date"), out("running")],
  });
  const cnt = f.agg("COUNT(*)", "count", { star: true });
  f.block({
    id: "cte:days", kind: "cte", parentId: "main", name: "days", text: daysBody, outerText: `days AS (${daysBody})`, fromItems: [f.table("orders", "orders", 0)], tablesRead: ["orders"],
    cte: { usedBy: [{ blockId: "cte:flagged", clause: "from", range: f.r("FROM days") }] },
    clauses: [
      f.clause("cte:days", "from", "FROM orders", { kind: "from", items: [0] }),
      f.clause("cte:days", "group-by", "GROUP BY order_date", { kind: "group-by", keys: [{ expr: f.e("order_date", 1) }], grouping: "plain", aggregates: [] }),
      f.clause("cte:days", "select", "SELECT order_date, COUNT(*) AS n", { kind: "select", items: [f.sel("COUNT(*)", "n", "aggregate", { aggregates: [cnt] })] }),
    ],
    output: [out("order_date"), out("n", "aggregate")],
  });
  const lag = f.win("LAG(order_date) OVER (ORDER BY order_date)", "lag", { orderBy: [f.sort("order_date", "asc", 4)] });
  const run = f.win("SUM(n) OVER (ORDER BY order_date)", "sum", { orderBy: [f.sort("order_date", "asc", 5)] });
  f.block({
    id: "cte:flagged", kind: "cte", parentId: "main", name: "flagged", text: flaggedBody, outerText: `flagged AS (${flaggedBody})`, fromItems: [f.table("days", "days", 0, { cteId: "cte:days", text: "FROM days" })], ctesRead: ["cte:days"],
    cte: { usedBy: [{ blockId: "main", clause: "from", range: f.r("FROM flagged") }] },
    clauses: [
      f.clause("cte:flagged", "from", "FROM days", { kind: "from", items: [0] }),
      f.clause("cte:flagged", "window", null, { kind: "window", calls: [lag, run], named: [] }),
      f.clause("cte:flagged", "select", flaggedBody.replace(" FROM days", ""), { kind: "select", items: [] }),
    ],
    output: [out("order_date"), out("n"), out("prev", "window"), out("running", "window")],
  });
  f.block({ id: "cte:spare", kind: "cte", parentId: "main", name: "spare", text: "SELECT 1 AS x", outerText: "spare AS (SELECT 1 AS x)", clauses: [f.clause("cte:spare", "select", "SELECT 1 AS x", { kind: "select", items: [] })], output: [out("x", "literal")] });
  return f;
}

export const UNION_SQL = "SELECT country FROM customers UNION SELECT country FROM suppliers";
export function unionNoAll() {
  const f = new Fx(UNION_SQL);
  f.block({ id: "main", kind: "setop", text: UNION_SQL, setOp: { op: "union", all: false, keywordRange: f.r("UNION"), leftId: "main/branch:0", rightId: "main/branch:1" }, context: { clause: "root", role: "root" }, clauses: [f.clause("main", "setop", "UNION", { kind: "setop", op: "union", all: false })], output: [out("country")] });
  for (const [i, t] of ["SELECT country FROM customers", "SELECT country FROM suppliers"].entries()) {
    const id = `main/branch:${i}`;
    const tbl = i ? "suppliers" : "customers";
    f.block({ id, kind: "setop-branch", parentId: "main", text: t, context: { clause: "setop", role: "branch" }, fromItems: [f.table(tbl, tbl, 0)], tablesRead: [tbl], clauses: [f.clause(id, "from", `FROM ${tbl}`, { kind: "from", items: [0] }), f.clause(id, "select", i ? "SELECT country FROM suppliers".slice(0, 14) : "SELECT country", { kind: "select", items: [] }, { range: f.r("SELECT country", i) })], output: [out("country")] });
  }
  return f;
}

export const NOT_IN_SQL = "SELECT product_id FROM products WHERE product_id NOT IN (SELECT product_id FROM order_details)";
export function notIn() {
  const f = new Fx(NOT_IN_SQL);
  const sub = "SELECT product_id FROM order_details";
  const w = `product_id NOT IN (${sub})`;
  f.block({ id: "main", kind: "main", text: NOT_IN_SQL, fromItems: [f.table("products", "products", 0)], tablesRead: ["products"], clauses: [
    f.clause("main", "from", "FROM products", { kind: "from", items: [0] }),
    f.clause("main", "where", `WHERE ${w}`, { kind: "where", predicate: f.e(w), conjuncts: [f.conj(w, "in-subquery", [], true, "main/where:0")], aggregates: [] }),
    f.clause("main", "select", "SELECT product_id", { kind: "select", items: [] }),
  ], output: [out("product_id")] });
  f.block({ id: "main/where:0", kind: "subquery-in", parentId: "main", text: sub, outerText: w, predicate: { negated: true }, fromItems: [f.table("order_details", "order_details", 0)], tablesRead: ["order_details"], clauses: [
    f.clause("main/where:0", "from", "FROM order_details", { kind: "from", items: [0] }),
    f.clause("main/where:0", "select", "SELECT product_id", { kind: "select", items: [] }, { range: f.r("SELECT product_id", 1) }),
  ], output: [out("product_id")] });
  return f;
}
