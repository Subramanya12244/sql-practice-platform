/**
 * Block model builder: turns one PostgreSQL raw parse tree (libpg-query, protobuf JSON) into QueryBlocks, logical clauses, scopes,
 * column resolutions, the dependency graph and syntax features (types.ts). Pure and synchronous.
 *
 * Structure comes from the parse tree only. The token stream (text.ts) is used to turn the parser's start-only byte locations into
 * exact UTF-16 ranges: clause keywords, list separators, aliases and closing parentheses are located among the tokens of the node
 * the parser identified. When the token layout does not match the tree (it should not happen for text PostgreSQL accepted), the
 * builder falls back to the node's own subtree span and records a "structure" diagnostic instead of guessing.
 */
import type {
  AggregateCall, BlockContext, BlockId, BlockKind, ClauseDetail, ClauseKind, ColumnRefResolution, Conjunct, DepEdge, Diagnostic, ExprRef, Fallback,
  FrameBound, FrameSpec, FromItem, GroupKey, JoinInfo, LogicalClause, OuterRef, OutputColumn, QueryBlock, SchemaCatalog, Scope, ScopeRelation,
  SelectItem, SortKey, SourceRange, SupportVerdict, SyntaxFeatureId, SyntaxUse, WindowCall, WindowSpec,
} from "./types";
import { LOGICAL_ORDER } from "./types";
import { canonicalKey, foldIdent, type Tok } from "./text";
import { featureLevel, worstLevel } from "./registry";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

// now() is STABLE, not volatile: inside the visualizer's one transaction it has one value for every stage (VZ-G).
export const VOLATILE_FUNCTIONS = new Set(["random", "clock_timestamp", "statement_timestamp", "timeofday", "nextval", "setval", "setseed", "gen_random_uuid", "uuid_generate_v4", "txid_current", "pg_sleep"]);
export const AGGREGATES = new Set(["count", "sum", "avg", "min", "max", "string_agg", "array_agg", "json_agg", "jsonb_agg", "json_object_agg", "jsonb_object_agg", "bool_and", "bool_or", "every", "stddev", "stddev_pop", "stddev_samp", "variance", "var_pop", "var_samp", "percentile_cont", "percentile_disc", "mode", "corr", "covar_pop", "covar_samp", "regr_slope", "regr_intercept", "regr_count", "regr_r2", "regr_avgx", "regr_avgy", "regr_sxx", "regr_syy", "regr_sxy", "bit_and", "bit_or", "bit_xor", "xmlagg", "range_agg", "range_intersect_agg", "any_value"]);
const RANKING = new Set(["rank", "dense_rank", "row_number", "ntile", "percent_rank", "cume_dist", "lag", "lead"]);

/** [type, body] of a wrapped node ({ SelectStmt: {...} }); [null, x] for a bare typed field. */
export function unwrap(x: unknown): [string | null, Raw] {
  if (x && typeof x === "object" && !Array.isArray(x)) {
    const keys = Object.keys(x as Raw);
    if (keys.length === 1 && /^[A-Z]/.test(keys[0]) && typeof (x as Raw)[keys[0]] === "object") return [keys[0], (x as Raw)[keys[0]]];
    return [null, x as Raw];
  }
  return [null, {} as Raw];
}
const bodyOf = (x: unknown): Raw => unwrap(x)[1];
const typeOf = (x: unknown): string | null => unwrap(x)[0];
const strs = (list: unknown): string[] => (Array.isArray(list) ? list.map((s) => String(bodyOf(s).sval ?? "")) : []);
const constInt = (x: unknown): number | null => {
  const [t, b] = unwrap(x);
  if (t !== "A_Const" || !b.ival) return null;
  return Number(b.ival.ival ?? 0);
};

export interface BuildInput {
  sql: string;
  toks: Tok[]; // code tokens (no comments), whole text
  b2u: (byte: number) => number;
  stmt: Raw; // wrapped statement node
  stmtRange: SourceRange;
  schema?: SchemaCatalog;
  limits: { maxBlocks: number; maxDepth: number };
}

export interface BuildOutput {
  rootId: BlockId | null;
  blocks: Record<BlockId, QueryBlock>;
  textualOrder: BlockId[];
  scopes: Record<string, Scope>;
  columnRefs: ColumnRefResolution[];
  features: SyntaxUse[];
  fallbacks: Fallback[];
  volatile: { name: string; range: SourceRange }[];
  diagnostics: Diagnostic[];
  edges: DepEdge[];
  tooComplex?: { limit: "blocks" | "depth"; value: number; max: number };
}

interface CteVis { name: string; blockId: BlockId; columns: string[] | null; recursive: boolean; range: SourceRange }

/** Per-block internal state not exposed in QueryBlock. */
interface Internal {
  /** How many of the parent block's relations this block can see (Infinity: all, 0: none, k: the first k FROM items). */
  parentVisible: number;
  ctes: CteVis[];
  /** True when this block is a query level (select/values shaped). Set-operation containers and nodes are not. */
  level: boolean;
}

class TooComplex extends Error {
  constructor(readonly limit: "blocks" | "depth", readonly value: number, readonly max: number) { super("too complex"); }
}

export function buildStatement(input: BuildInput): BuildOutput {
  return new Builder(input).run();
}

const KW_TAIL = new Set(["order", "limit", "offset", "fetch", "for"]);
const SETOP_KW = new Set(["union", "intersect", "except"]);

class Builder {
  private sql: string;
  private toks: Tok[];
  private b2u: (b: number) => number;
  private schema?: SchemaCatalog;
  private blocks: Record<BlockId, QueryBlock> = {};
  private internal = new Map<BlockId, Internal>();
  private scopes: Record<string, Scope> = {};
  /** The ColumnRef body that is a whole GROUP BY / ORDER BY key: only a bare name may name an output alias (PostgreSQL). */
  private bareKey: unknown = null;
  private columnRefs: ColumnRefResolution[] = [];
  private features: SyntaxUse[] = [];
  private fallbacks: Fallback[] = [];
  private volatile: { name: string; range: SourceRange }[] = [];
  private diagnostics: Diagnostic[] = [];
  private edges: DepEdge[] = [];
  private seq = new Map<string, number>();
  private groupSeq = 0;

  constructor(private input: BuildInput) {
    this.sql = input.sql;
    this.toks = input.toks;
    this.b2u = input.b2u;
    this.schema = input.schema;
  }

  run(): BuildOutput {
    const [type, body] = unwrap(this.input.stmt);
    let rootId: BlockId | null = null;
    try {
      if (type === "SelectStmt") rootId = this.buildQuery(body, { id: "main", kind: "main", parentId: null, context: { clause: "root", role: "root" }, parentVisible: 0, ctes: [], name: null, depth: 0 });
      else if (type === "ExplainStmt") {
        const [qt, qb] = unwrap(body.query);
        if (qt === "SelectStmt") rootId = this.buildQuery(qb, { id: "main", kind: "main", parentId: null, context: { clause: "root", role: "root" }, parentVisible: 0, ctes: [], name: null, depth: 0 });
      }
    } catch (e) {
      if (e instanceof TooComplex) return { ...this.out(null), tooComplex: { limit: e.limit, value: e.value, max: e.max } };
      throw e;
    }
    this.finishGraph();
    return this.out(rootId);
  }

  private out(rootId: BlockId | null): BuildOutput {
    const textualOrder = Object.values(this.blocks).sort((a, b) => a.range.start - b.range.start || a.depth - b.depth).map((b) => b.id);
    return { rootId, blocks: this.blocks, textualOrder, scopes: this.scopes, columnRefs: this.columnRefs, features: this.features, fallbacks: this.fallbacks, volatile: this.volatile, diagnostics: this.diagnostics, edges: this.edges };
  }

  /* ───────────── tokens ───────────── */

  private loc(b: Raw): number | undefined {
    return typeof b?.location === "number" && b.location >= 0 ? this.b2u(b.location) : undefined;
  }
  /** Index of the token starting at (or the first token after) a UTF-16 offset. */
  private tokAt(off: number): number {
    let lo = 0;
    let hi = this.toks.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.toks[mid].e <= off) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  private range(k1: number, k2: number): SourceRange {
    const a = this.toks[Math.max(0, Math.min(k1, this.toks.length - 1))];
    const b = this.toks[Math.max(0, Math.min(k2 - 1, this.toks.length - 1))];
    return k2 <= k1 ? { start: a.s, end: a.s } : { start: a.s, end: b.e };
  }
  private ref(k1: number, k2: number): ExprRef {
    const r = this.range(k1, k2);
    return { range: r, text: this.sql.slice(r.start, r.end), key: canonicalKey(this.sql, r) };
  }
  private refOfRange(r: SourceRange): ExprRef {
    return { range: r, text: this.sql.slice(r.start, r.end), key: canonicalKey(this.sql, r) };
  }
  private isW(k: number, ...v: string[]): boolean {
    const t = this.toks[k];
    return Boolean(t && t.t === "word" && v.includes(t.v));
  }
  private isP(k: number, v: string): boolean {
    const t = this.toks[k];
    return Boolean(t && t.t === "punct" && t.v === v);
  }
  /** Token span of a node's subtree (min location to max location), widened over unbalanced parentheses and CASE … END. */
  private subtreeSpan(node: unknown): [number, number] | null {
    let min = Infinity;
    let max = -Infinity;
    const cases: number[] = [];
    const visit = (x: unknown) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) { x.forEach(visit); return; }
      const [t, b] = unwrap(x);
      const l = this.loc(b);
      if (l !== undefined && (t !== null || "location" in b)) {
        min = Math.min(min, l);
        max = Math.max(max, l);
        if (t === "CaseExpr") cases.push(l);
      }
      for (const v of Object.values(b)) if (v && typeof v === "object") visit(v);
    };
    visit(node);
    if (min === Infinity) return null;
    let k1 = this.tokAt(min);
    let k2 = this.tokAt(max) + 1;
    for (const c of cases) {
      const k = this.tokAt(c);
      let depth = 0;
      for (let j = k; j < this.toks.length; j++) {
        if (this.toks[j].d !== this.toks[k].d) continue;
        if (this.isW(j, "case")) depth++;
        else if (this.isW(j, "end") && --depth === 0) { k2 = Math.max(k2, j + 1); break; }
      }
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (let j = k1; j < k2; j++) {
        const t = this.toks[j];
        if (t.m < 0) continue;
        if ((t.v === "(" || t.v === "[") && t.m >= k2) { k2 = t.m + 1; changed = true; }
        if ((t.v === ")" || t.v === "]") && t.m < k1) { k1 = t.m; changed = true; }
      }
    }
    return [k1, k2];
  }
  /** Split [a, b) at commas of depth d. */
  private splitCommas(a: number, b: number, d: number): [number, number][] {
    const out: [number, number][] = [];
    let start = a;
    for (let j = a; j < b; j++) if (this.toks[j].d === d && this.isP(j, ",")) { out.push([start, j]); start = j + 1; }
    if (b > a) out.push([start, b]);
    return out;
  }
  private trimParens(a: number, b: number): [number, number] {
    while (b - a >= 2 && this.isP(a, "(") && this.toks[a].m === b - 1) { a++; b--; }
    return [a, b];
  }

  /* ───────────── spans of query expressions ───────────── */

  /** First token of a SELECT/VALUES/TABLE statement (its keyword, or WITH). */
  private queryStart(stmt: Raw): number {
    if (stmt.withClause) {
      const first = bodyOf(stmt.withClause.ctes?.[0]);
      const at = this.loc(first);
      if (at !== undefined) {
        for (let j = this.tokAt(at); j >= 0; j--) if (this.isW(j, "with") && this.toks[j].d <= this.toks[this.tokAt(at)].d) return j;
      }
    }
    if (stmt.op && stmt.op !== "SETOP_NONE") return this.outerSpanOf(stmt.larg)[0];
    let anchor: number | undefined;
    if (stmt.targetList?.length) anchor = this.loc(bodyOf(stmt.targetList[0]));
    else if (stmt.valuesLists?.length) {
      const items = bodyOf(stmt.valuesLists[0]).items;
      const sp = items?.length ? this.subtreeSpan(items[0]) : null;
      if (sp) anchor = this.toks[sp[0]].s;
    } else if (stmt.fromClause?.length) {
      const sp = this.subtreeSpan(stmt.fromClause[0]);
      if (sp) anchor = this.toks[sp[0]].s;
    }
    if (anchor === undefined) {
      const sp = this.subtreeSpan(stmt);
      anchor = sp ? this.toks[sp[0]].s : 0;
    }
    const k = this.tokAt(anchor);
    const d = this.toks[k]?.d ?? 0;
    for (let j = k; j >= 0; j--) if (this.isW(j, "select", "values", "table") && this.toks[j].d <= d) return j;
    return k;
  }

  /** [start, end) tokens of a query expression; leaf: a set-operation input (stops at the operator and the set's trailing clauses). */
  private spanOf(stmt: Raw, leaf = false): [number, number] {
    if (stmt.op && stmt.op !== "SETOP_NONE" && leaf) {
      const l = this.outerSpanOf(stmt.larg);
      const r = this.outerSpanOf(stmt.rarg);
      return [l[0], r[1]];
    }
    const s = this.queryStart(stmt);
    const d = this.toks[s]?.d ?? 0;
    const inParens = s > 0 && this.isP(s - 1, "(");
    let j = s;
    for (; j < this.toks.length; j++) {
      const t = this.toks[j];
      if (t.d < d || (t.d === d && this.isP(j, ";"))) break;
      if (leaf && t.d === d && j > s) {
        if (this.isW(j, ...SETOP_KW)) break;
        if (!inParens && this.isW(j, ...KW_TAIL) && (t.v !== "order" || this.isW(j + 1, "by")) && (t.v !== "for" || this.isW(j + 1, "update", "share", "no", "key"))) break;
      }
    }
    return [s, j];
  }

  /** Span of a set-operation input including its own wrapping parentheses. */
  private outerSpanOf(stmt: Raw): [number, number] {
    let [a, b] = this.spanOf(stmt, true);
    while (a > 0 && this.isP(a - 1, "(") && this.toks[a - 1].m === b) { a--; b++; }
    return [a, b];
  }

  /* ───────────── blocks ───────────── */

  private newId(parentId: BlockId | null, slot: string): BlockId {
    if (!parentId) return slot;
    const key = `${parentId}/${slot}`;
    const n = this.seq.get(key) ?? 0;
    this.seq.set(key, n + 1);
    return `${key}:${n}`;
  }

  private addFeature(feature: SyntaxFeatureId, blockId: BlockId | null, range: SourceRange) {
    this.features.push({ feature, blockId, range });
  }

  private makeBlock(id: BlockId, kind: BlockKind, parentId: BlockId | null, depth: number, range: SourceRange, outerRange: SourceRange, context: BlockContext, shape: QueryBlock["shape"], name: string | null): QueryBlock {
    if (Object.keys(this.blocks).length >= this.input.limits.maxBlocks) throw new TooComplex("blocks", Object.keys(this.blocks).length + 1, this.input.limits.maxBlocks);
    if (depth > this.input.limits.maxDepth) throw new TooComplex("depth", depth, this.input.limits.maxDepth);
    const b: QueryBlock = {
      id, kind, parentId, childIds: [], depth, name, nameKey: name ? foldIdent(name) : null, range, outerRange, context, shape,
      clauses: [], fromItems: [], tablesRead: [], ctesRead: [], outerRefs: [], output: null, scopeId: `s:${id}`, support: { level: "full", reasons: [] },
    };
    this.blocks[id] = b;
    if (parentId && this.blocks[parentId]) this.blocks[parentId].childIds.push(id);
    return b;
  }

  /**
   * Build a query expression (SELECT, VALUES, set operation) as a block and its descendants. Returns the block id.
   * For a set operation the block is a container (main, cte, subquery …) with one child "setop" node holding the branches,
   * except recursive CTEs, whose block holds the anchor and recursive-step branches directly.
   */
  private buildQuery(stmt: Raw, o: { id: BlockId; kind: BlockKind; parentId: BlockId | null; context: BlockContext; parentVisible: number; ctes: CteVis[]; name: string | null; depth: number; outer?: SourceRange; leaf?: boolean; recursiveCte?: { name: string; id: BlockId } }): BlockId {
    const [s, e] = this.spanOf(stmt, o.leaf);
    const range = this.range(s, e);
    let outer = o.outer ?? range;
    if (!o.outer && s > 0 && this.isP(s - 1, "(") && this.toks[s - 1].m === e) outer = this.range(s - 1, e + 1);
    const isSet = Boolean(stmt.op && stmt.op !== "SETOP_NONE");
    const shape: QueryBlock["shape"] = isSet ? "setop" : stmt.valuesLists?.length ? "values" : "select";
    const block = this.makeBlock(o.id, o.kind, o.parentId, o.depth, range, outer, o.context, shape, o.name);
    this.internal.set(o.id, { parentVisible: o.parentVisible, ctes: o.ctes, level: !isSet || o.kind === "cte" });
    const d = this.toks[s]?.d ?? 0;
    const kws = this.clauseKeywords(s, e, d);

    // WITH (own CTEs) first: visible to everything below.
    let ctes = o.ctes;
    if (stmt.withClause) {
      ctes = this.buildWith(stmt.withClause, block, kws, s, d);
      this.internal.get(o.id)!.ctes = ctes;
    }

    if (isSet) {
      if (o.recursiveCte && o.kind === "cte") this.buildRecursiveBranches(stmt, block, ctes, o.recursiveCte);
      else {
        const nodeId = this.newId(block.id, "branch");
        this.buildSetNode(stmt, nodeId, block.id, o.depth + 1, ctes, "setop", undefined);
        const node = this.blocks[nodeId];
        this.addClause(block, { kind: "setop", range: node.outerRange, bodyRange: node.range, detail: { kind: "setop", op: node.setOp!.op, all: node.setOp!.all } });
      }
      // Trailing ORDER BY / LIMIT apply to the whole set operation.
      const tailStart = this.blocks[block.childIds[block.childIds.length - 1]]?.outerRange.end ?? range.end;
      const tailKws = kws.filter((k) => this.toks[k.at].s >= tailStart);
      if (tailKws.length) this.addFeature("setop-tail", block.id, this.range(tailKws[0].at, e));
      this.buildTail(stmt, block, tailKws, e);
      this.finishBlockSupport(block);
      this.makeScope(block, [], ctes);
      return block.id;
    }

    if (shape === "values") {
      this.addFeature("values", block.id, range);
      const rows = stmt.valuesLists.length;
      const cols = bodyOf(stmt.valuesLists[0]).items?.length ?? 0;
      const vk = kws.find((k) => k.kind === "values");
      this.addClause(block, { kind: "values", range: vk ? this.range(vk.at, vk.end) : range, bodyRange: vk ? this.range(vk.at + 1, vk.end) : range, detail: { kind: "values", rows, columns: cols } });
      block.output = Array.from({ length: cols }, (_, i) => ({ name: `column${i + 1}`, expr: null, kind: "expression" as const, type: null }));
      this.makeScope(block, [], ctes);
      for (const row of stmt.valuesLists) for (const item of bodyOf(row).items ?? []) this.visitExpr(item, block, "values", undefined);
      this.buildTail(stmt, block, kws.filter((k) => k.kind !== "values" && k.kind !== "with"), e);
      this.finishBlockSupport(block);
      return block.id;
    }

    // `TABLE name` parses as SELECT * FROM name; the keyword tells them apart.
    const firstTok = this.toks.findIndex((t) => t.s >= range.start);
    this.addFeature(this.isW(firstTok, "table") ? "table-stmt" : "select", block.id, range);
    // FROM first: relations must exist before expressions are resolved.
    const fromKw = kws.find((k) => k.kind === "from");
    const relations: ScopeRelation[] = [];
    // The scope exists before FROM is read: ON conditions and LATERAL items resolve against the items to their left.
    const scope = this.makeScope(block, relations, ctes);
    if (stmt.fromClause?.length && fromKw) this.buildFrom(stmt.fromClause, block, fromKw, d, relations, ctes);

    // SELECT list and DISTINCT.
    const selKw = kws.find((k) => k.kind === "select");
    const items = this.buildSelectList(stmt, block, selKw, d);
    scope.outputAliases = items.filter((i) => i.alias).map((i) => ({ name: i.alias!, itemIndex: i.index, range: i.aliasRange ?? i.range }));

    if (stmt.whereClause) {
      const k = kws.find((x) => x.kind === "where");
      this.addFeature("where", block.id, k ? this.range(k.at, k.end) : range);
      this.addPredicateClause(block, "where", stmt.whereClause, k);
    }
    this.buildGroupBy(stmt, block, kws, items);
    if (stmt.havingClause) {
      const k = kws.find((x) => x.kind === "having");
      this.addFeature("having", block.id, k ? this.range(k.at, k.end) : range);
      this.addPredicateClause(block, "having", stmt.havingClause, k);
    }
    this.buildWindowClause(stmt, block, kws, items);
    this.buildTail(stmt, block, kws, e, items);
    if (stmt.lockingClause?.length) {
      const k = kws.find((x) => x.kind === "locking");
      this.addFeature("locking", block.id, k ? this.range(k.at, k.end) : range);
      this.addClause(block, { kind: "locking", range: k ? this.range(k.at, k.end) : undefined, detail: { kind: "locking", mode: String(bodyOf(stmt.lockingClause[0]).strength ?? "") } });
    }
    block.output = this.outputColumns(items, relations);
    this.finishBlockSupport(block);
    return block.id;
  }

  /** Clause keywords at depth d inside [s, e). */
  private clauseKeywords(s: number, e: number, d: number): { kind: ClauseKind; at: number; body: number; end: number }[] {
    const marks: { kind: ClauseKind; at: number; body: number }[] = [];
    for (let j = s; j < e; j++) {
      const t = this.toks[j];
      if (t.d !== d || t.t !== "word") continue;
      const prev = this.toks[j - 1];
      const prev2 = this.toks[j - 2];
      switch (t.v) {
        case "with": if (j === s) marks.push({ kind: "with", at: j, body: j + 1 }); break;
        case "select": marks.push({ kind: "select", at: j, body: j + 1 }); break;
        case "values": marks.push({ kind: "values", at: j, body: j + 1 }); break;
        case "from": {
          const isDistinctFrom = prev?.v === "distinct" && (prev2?.v === "is" || (prev2?.v === "not" && this.toks[j - 3]?.v === "is"));
          if (!isDistinctFrom) marks.push({ kind: "from", at: j, body: j + 1 });
          break;
        }
        case "where": marks.push({ kind: "where", at: j, body: j + 1 }); break;
        case "group": if (prev?.v !== "within" && this.isW(j + 1, "by")) marks.push({ kind: "group-by", at: j, body: j + 2 }); break;
        case "having": marks.push({ kind: "having", at: j, body: j + 1 }); break;
        case "window": marks.push({ kind: "window", at: j, body: j + 1 }); break;
        case "order": if (this.isW(j + 1, "by")) marks.push({ kind: "order-by", at: j, body: j + 2 }); break;
        case "limit": marks.push({ kind: "limit", at: j, body: j + 1 }); break;
        case "offset": marks.push({ kind: "offset", at: j, body: j + 1 }); break;
        case "fetch": marks.push({ kind: "fetch", at: j, body: j + 1 }); break;
        case "for": if (this.isW(j + 1, "update", "share", "no", "key")) marks.push({ kind: "locking", at: j, body: j + 1 }); break;
        case "union": case "intersect": case "except": marks.push({ kind: "setop", at: j, body: j + 1 }); break;
        default: break;
      }
    }
    // A WITH clause ends where the main query starts: the first SELECT/VALUES/TABLE or "(" at depth d after it.
    return marks.map((m, i) => {
      let end = i + 1 < marks.length ? marks[i + 1].at : e;
      if (m.kind === "with") {
        for (let j = m.body; j < e; j++) {
          const t = this.toks[j];
          if (t.d === d && (this.isW(j, "select", "values", "table") || (this.isP(j, "(") && this.isP(j - 1, ")")) || (this.isP(j, "(") && this.isW(j - 1, "with") === false && this.toks[j - 1]?.t === "punct" && this.toks[j - 1].v === ")"))) { end = j; break; }
        }
      }
      return { ...m, end };
    });
  }

  private addClause(block: QueryBlock, c: { kind: ClauseKind; range?: SourceRange; bodyRange?: SourceRange; detail: ClauseDetail; implicit?: boolean; subqueryIds?: BlockId[] }) {
    const clause: LogicalClause = {
      kind: c.kind, blockId: block.id, logicalIndex: 0, textualIndex: 0, range: c.range, bodyRange: c.bodyRange, implicit: Boolean(c.implicit),
      subqueryIds: c.subqueryIds ?? [], detail: c.detail, support: { level: "full", reasons: [] },
    };
    block.clauses.push(clause);
  }

  private finishBlockSupport(block: QueryBlock) {
    // Logical order (stable for joins: textual) and textual order.
    const rank = (k: ClauseKind) => LOGICAL_ORDER.indexOf(k);
    const byText = [...block.clauses].sort((a, b) => (a.range?.start ?? Infinity) - (b.range?.start ?? Infinity));
    byText.forEach((c, i) => { c.textualIndex = i; });
    block.clauses.sort((a, b) => rank(a.kind) - rank(b.kind) || (a.range?.start ?? 0) - (b.range?.start ?? 0));
    block.clauses.forEach((c, i) => { c.logicalIndex = i; });
    // Subqueries per clause.
    for (const childId of block.childIds) {
      const child = this.blocks[childId];
      const clause = block.clauses.find((c) => c.range && c.range.start <= child.outerRange.start && child.outerRange.end <= c.range.end && c.kind === child.context.clause)
        ?? block.clauses.find((c) => c.range && c.range.start <= child.outerRange.start && child.outerRange.end <= c.range.end);
      if (clause && child.kind !== "cte") clause.subqueryIds.push(childId);
    }
    // Support: worst level of the features used directly in this block.
    const reasons: Fallback[] = [];
    let level: SupportVerdict["level"] = "full";
    for (const f of this.features) {
      if (f.blockId !== block.id) continue;
      const lv = featureLevel(f.feature);
      if (lv !== "full") {
        reasons.push({ reason: lv === "unsupported" ? { code: "unsupported-feature", feature: f.feature, range: f.range } : { code: "unsupported-feature", feature: f.feature, range: f.range }, scope: "block", blockId: block.id, message: "" });
        level = worstLevel(level, lv);
      }
    }
    block.support = { level, reasons };
    for (const c of block.clauses) {
      const inClause = reasons.filter((r) => r.reason.code === "unsupported-feature" && c.range && c.range.start <= r.reason.range.start && r.reason.range.end <= c.range.end);
      if (inClause.length) c.support = { level: inClause.reduce<SupportVerdict["level"]>((acc, r) => worstLevel(acc, featureLevel((r.reason as { feature: SyntaxFeatureId }).feature)), "full"), reasons: inClause };
    }
  }

  /* ───────────── WITH ───────────── */

  private buildWith(wc: Raw, block: QueryBlock, kws: { kind: ClauseKind; at: number; end: number }[], s: number, d: number): CteVis[] {
    const withKw = kws.find((k) => k.kind === "with");
    const recursive = Boolean(wc.recursive);
    const parentCtes = this.internal.get(block.id)!.ctes;
    const defs = (wc.ctes ?? []).map((c: unknown) => bodyOf(c));
    const nested = block.kind !== "main";
    // Visible list: own CTEs (innermost first) then outer ones.
    const own: CteVis[] = [];
    const cteIds: BlockId[] = [];
    defs.forEach((def: Raw, i: number) => {
      const name: string = def.ctename;
      const at = this.loc(def);
      const nameTok = at !== undefined ? this.tokAt(at) : s;
      // Body: the parenthesis after AS [NOT] MATERIALIZED.
      let open = -1;
      for (let j = nameTok + 1; j < this.toks.length; j++) {
        if (this.toks[j].d !== this.toks[nameTok].d) continue;
        if (this.isW(j, "as")) { for (let k = j + 1; k < this.toks.length; k++) if (this.isP(k, "(")) { open = k; break; } break; }
      }
      const close = open >= 0 ? this.toks[open].m : -1;
      const id = block.kind === "main" && block.parentId === null ? `cte:${name}` : `${block.id}/with:${name}`;
      const written = this.sql.slice(this.toks[nameTok].s, this.toks[nameTok].e);
      const columnNames = def.aliascolnames ? strs(def.aliascolnames) : null;
      const [qt, qb] = unwrap(def.ctequery);
      const selfRef = recursive && qt === "SelectStmt" && this.referencesName(qb, name);
      const visible: CteVis[] = recursive
        ? [...defs.map((x: Raw) => ({ name: x.ctename as string, blockId: block.kind === "main" && block.parentId === null ? `cte:${x.ctename}` : `${block.id}/with:${x.ctename}`, columns: x.aliascolnames ? strs(x.aliascolnames) : null, recursive: false, range: { start: 0, end: 0 } })), ...parentCtes]
        : [...own.slice().reverse(), ...parentCtes];
      const outer = close >= 0 ? this.range(nameTok, close + 1) : this.range(nameTok, nameTok + 1);
      if (qt === "SelectStmt") {
        this.buildQuery(qb, {
          id, kind: "cte", parentId: block.id, context: { clause: "with", role: "cte-body" }, parentVisible: 0, ctes: visible, name: written, depth: block.depth + 1,
          outer, recursiveCte: selfRef ? { name, id } : undefined,
        });
      } else {
        // Data-modifying CTE: not analysed further.
        const inner = open >= 0 ? this.range(open + 1, close) : outer;
        this.makeBlock(id, "cte", block.id, block.depth + 1, inner, outer, { clause: "with", role: "cte-body" }, "select", written);
        this.internal.set(id, { parentVisible: 0, ctes: visible, level: true });
        this.addFeature("cte-data-modifying", id, inner);
        this.makeScope(this.blocks[id], [], visible);
        this.blocks[id].support = { level: "unsupported", reasons: [] };
      }
      const cb = this.blocks[id];
      cb.cte = {
        recursive: selfRef, columnNames, index: i, usedBy: [], dataModifying: qt !== "SelectStmt",
        materialized: def.ctematerialized === "CTEMaterializeAlways" ? "materialized" : def.ctematerialized === "CTEMaterializeNever" ? "not-materialized" : "default",
        ...(selfRef ? { anchorIds: cb.childIds.filter((c) => this.blocks[c].kind === "recursive-anchor"), stepIds: cb.childIds.filter((c) => this.blocks[c].kind === "recursive-step") } : {}),
      };
      if (columnNames && cb.output) cb.output = cb.output.map((oc, k) => ({ ...oc, name: columnNames[k] ?? oc.name }));
      else if (columnNames && !cb.output) cb.output = columnNames.map((n) => ({ name: n, expr: null, kind: "expression" as const, type: null }));
      own.push({ name, blockId: id, columns: columnNames ?? cb.output?.map((c) => c.name) ?? null, recursive: selfRef, range: outer });
      cteIds.push(id);
      this.addFeature("cte", id, outer);
      if (selfRef) this.addFeature("cte-recursive", id, outer);
      if (cb.cte.materialized !== "default") this.addFeature("cte-materialized", id, outer);
      if (def.search_clause || def.cycle_clause) this.addFeature("cte-search-cycle", id, outer);
      if (nested) this.addFeature("cte-nested", id, outer);
    });
    if (defs.length > 1) this.addFeature("cte-multiple", block.id, withKw ? this.range(withKw.at, withKw.end) : block.range);
    this.addClause(block, { kind: "with", range: withKw ? this.range(withKw.at, withKw.end) : undefined, bodyRange: withKw ? this.range(withKw.at + 1, withKw.end) : undefined, detail: { kind: "with", recursive, cteIds } });
    void d;
    return [...own.slice().reverse(), ...parentCtes];
  }

  /** True when a FROM item anywhere inside `stmt` names `name` (unqualified), i.e. a recursive self-reference. */
  private referencesName(stmt: unknown, name: string): boolean {
    let found = false;
    const visit = (x: unknown) => {
      if (found || !x || typeof x !== "object") return;
      if (Array.isArray(x)) { x.forEach(visit); return; }
      const [t, b] = unwrap(x);
      if (t === "RangeVar" && !b.schemaname && b.relname === name) { found = true; return; }
      for (const v of Object.values(b)) if (v && typeof v === "object") visit(v);
    };
    visit(stmt);
    return found;
  }

  private buildRecursiveBranches(stmt: Raw, block: QueryBlock, ctes: CteVis[], rec: { name: string; id: BlockId }) {
    block.setOp = { op: this.setKind(stmt.op), all: Boolean(stmt.all), leftId: "", rightId: "" };
    const leaves: Raw[] = [];
    const flatten = (n: Raw) => {
      if (n.op && n.op !== "SETOP_NONE" && n.op === stmt.op) { flatten(n.larg); flatten(n.rarg); } else leaves.push(n);
    };
    flatten(stmt);
    const ids: BlockId[] = [];
    for (const leaf of leaves) {
      const self = this.referencesName(leaf, rec.name);
      const id = this.newId(block.id, self ? "step" : "anchor");
      const [a, b] = this.outerSpanOf(leaf);
      this.buildQuery(leaf, { id, kind: self ? "recursive-step" : "recursive-anchor", parentId: block.id, context: { clause: "setop", role: self ? "step" : "anchor" }, parentVisible: 0, ctes, name: null, depth: block.depth + 1, outer: this.range(a, b), leaf: true });
      ids.push(id);
      if (self) {
        this.blocks[id].recursive = { cteId: rec.id, selfRefRanges: [] };
        this.edges.push({ id: `e${this.edges.length}`, kind: "recursive-self", from: rec.id, to: id, ranges: [] });
      }
    }
    block.setOp.leftId = ids[0];
    block.setOp.rightId = ids[ids.length - 1];
    const kw = this.setKeywordBetween(this.blocks[ids[0]].outerRange.end, this.blocks[ids[ids.length - 1]].outerRange.start);
    if (kw) block.setOp.keywordRange = kw;
    this.addClause(block, { kind: "setop", range: block.range, bodyRange: block.range, detail: { kind: "setop", op: block.setOp.op, all: block.setOp.all } });
    this.addFeature(block.setOp.op === "union" ? (block.setOp.all ? "union-all" : "union") : block.setOp.op, block.id, kw ?? block.range);
  }

  private setKind(op: string): "union" | "intersect" | "except" {
    return op === "SETOP_INTERSECT" ? "intersect" : op === "SETOP_EXCEPT" ? "except" : "union";
  }

  private setKeywordBetween(from: number, to: number): SourceRange | undefined {
    for (let j = this.tokAt(from); j < this.toks.length && this.toks[j].s < to; j++) {
      if (this.isW(j, ...SETOP_KW)) return this.range(j, this.isW(j + 1, "all", "distinct") ? j + 2 : j + 1);
    }
    return undefined;
  }

  /** A set-operation node (kind "setop") and its inputs. */
  private buildSetNode(stmt: Raw, id: BlockId, parentId: BlockId, depth: number, ctes: CteVis[], kind: BlockKind, outer: SourceRange | undefined): void {
    const [a, b] = this.outerSpanOf(stmt);
    const range = this.range(a, b);
    const block = this.makeBlock(id, kind, parentId, depth, range, outer ?? range, { clause: "setop", role: kind === "setop" && this.blocks[parentId].kind === "setop" ? "branch" : "value" }, "setop", null);
    this.internal.set(id, { parentVisible: 0, ctes, level: false });
    const op = this.setKind(stmt.op);
    const ids: BlockId[] = [];
    for (const side of [stmt.larg, stmt.rarg] as Raw[]) {
      const cid = this.newId(id, "branch");
      const [x, y] = this.outerSpanOf(side);
      if (side.op && side.op !== "SETOP_NONE") {
        this.buildSetNode(side, cid, id, depth + 1, ctes, "setop", this.range(x, y));
        if (this.isP(x, "(")) this.addFeature("setop-parenthesised", cid, this.range(x, y));
        if (this.setKind(side.op) !== op) this.addFeature("setop-mixed", id, range);
      } else {
        this.buildQuery(side, { id: cid, kind: "setop-branch", parentId: id, context: { clause: "setop", role: "branch" }, parentVisible: 0, ctes, name: null, depth: depth + 1, outer: this.range(x, y), leaf: true });
        if (this.isP(x, "(")) this.addFeature("setop-parenthesised", cid, this.range(x, y));
      }
      ids.push(cid);
    }
    const kw = this.setKeywordBetween(this.blocks[ids[0]].outerRange.end, this.blocks[ids[1]].outerRange.start);
    block.setOp = { op, all: Boolean(stmt.all), leftId: ids[0], rightId: ids[1], ...(kw ? { keywordRange: kw } : {}) };
    this.addClause(block, { kind: "setop", range, bodyRange: range, detail: { kind: "setop", op, all: Boolean(stmt.all) } });
    this.addFeature(op === "union" ? (stmt.all ? "union-all" : "union") : op, id, kw ?? range);
    for (const c of ids) this.edges.push({ id: `e${this.edges.length}`, kind: "setop-input", from: c, to: id, ranges: [this.blocks[c].outerRange] });
    this.finishBlockSupport(block);
    this.makeScope(block, [], ctes);
  }

  /* ───────────── FROM ───────────── */

  private buildFrom(fromClause: unknown[], block: QueryBlock, kw: { at: number; body: number; end: number }, d: number, relations: ScopeRelation[], ctes: CteVis[]) {
    const regions = this.splitCommas(kw.body, kw.end, d);
    const exact = regions.length === fromClause.length;
    const itemsIdx: number[] = [];
    fromClause.forEach((entry, i) => {
      const reg = exact ? regions[i] : this.subtreeSpan(entry) ?? [kw.body, kw.end];
      if (!exact && i === 0) this.diag("FROM list layout did not match the parse tree; ranges are approximate.", this.range(kw.at, kw.end));
      const before = block.fromItems.length;
      this.flattenJoin(entry, reg[0], reg[1], this.toks[reg[0]]?.d ?? d, block, relations, ctes, i > 0, undefined);
      if (i > 0 && block.fromItems[before]) {
        block.fromItems[before].comma = true;
        this.addFeature("join-comma", block.id, block.fromItems[before].range);
      }
      for (let k = before; k < block.fromItems.length; k++) itemsIdx.push(k);
    });
    this.addClause(block, { kind: "from", range: this.range(kw.at, kw.end), bodyRange: this.range(kw.body, kw.end), detail: { kind: "from", items: itemsIdx } });
    // Self join: one table twice.
    const names = block.fromItems.filter((f) => f.source.kind === "table").map((f) => (f.source as { name: string }).name);
    if (new Set(names).size < names.length) this.addFeature("join-self", block.id, this.range(kw.at, kw.end));
  }

  /** Join keyword groups at depth d in [a, b): [keywordStart, joinTokenIndex]. */
  private joinKeywords(a: number, b: number, d: number): [number, number][] {
    const out: [number, number][] = [];
    for (let j = a; j < b; j++) {
      if (this.toks[j].d !== d || !this.isW(j, "join")) continue;
      let k = j;
      while (k - 1 >= a && this.toks[k - 1].d === d && this.isW(k - 1, "inner", "left", "right", "full", "outer", "cross", "natural")) k--;
      out.push([k, j]);
    }
    return out;
  }

  private flattenJoin(node: unknown, a: number, b: number, d: number, block: QueryBlock, relations: ScopeRelation[], ctes: CteVis[], _comma: boolean, groupId: number | undefined) {
    void _comma;
    const joins = this.joinKeywords(a, b, d);
    // The left-deep spine of joins written at this depth.
    const spine: Raw[] = [];
    let base: unknown = node;
    for (let k = 0; k < joins.length; k++) {
      const [t, bd] = unwrap(base);
      if (t !== "JoinExpr") break;
      spine.unshift(bd);
      base = bd.larg;
    }
    if (spine.length !== joins.length) {
      this.diag("Join layout did not match the parse tree; ranges are approximate.", this.range(a, b));
    }
    const seg0End = joins.length ? joins[0][0] : b;
    this.addFromItem(base, a, seg0End, d, block, relations, ctes, undefined, groupId);
    spine.forEach((j, k) => {
      const [kwStart, joinTok] = joins[k] ?? [a, a];
      const segEnd = k + 1 < joins.length ? joins[k + 1][0] : b;
      let condAt = -1;
      for (let x = joinTok + 1; x < segEnd; x++) if (this.toks[x].d === d && this.isW(x, "on", "using")) { condAt = x; break; }
      const itemEnd = condAt >= 0 ? condAt : segEnd;
      const leftAliases = block.fromItems.filter((f) => f.groupId === groupId).map((f) => f.alias);
      const info = this.joinInfo(j, kwStart, joinTok, condAt, segEnd, d, block, leftAliases);
      const before = block.fromItems.length;
      this.addFromItem(j.rarg, joinTok + 1, itemEnd, d, block, relations, ctes, info, groupId);
      const item = block.fromItems[before];
      if (item) {
        info.rightAlias = item.alias;
        item.join = info;
        // Resolve the ON condition now that the right side is in scope.
        if (j.quals) this.resolveJoinCondition(j.quals, info, block, condAt, segEnd, d);
      }
    });
  }

  private joinInfo(j: Raw, kwStart: number, joinTok: number, condAt: number, segEnd: number, d: number, block: QueryBlock, leftAliases: string[]): JoinInfo {
    void d;
    const natural = Boolean(j.isNatural);
    const using = j.usingClause ? strs(j.usingClause) : null;
    const type: JoinInfo["type"] = j.jointype === "JOIN_LEFT" ? "left" : j.jointype === "JOIN_RIGHT" ? "right" : j.jointype === "JOIN_FULL" ? "full" : (j.quals || using || natural) ? "inner" : "cross";
    const keywordRange = this.range(kwStart, joinTok + 1);
    const info: JoinInfo = {
      type, natural, lateral: false, keyword: this.sql.slice(keywordRange.start, keywordRange.end).replace(/\s+/g, " ").toUpperCase(), keywordRange,
      range: this.range(kwStart, segEnd),
      condition: natural ? { kind: "natural" } : using ? { kind: "using", columns: using, range: condAt >= 0 ? this.range(condAt, segEnd) : undefined } : { kind: "none" },
      leftAliases, rightAlias: "",
    };
    const feat: SyntaxFeatureId = type === "left" ? "join-left" : type === "right" ? "join-right" : type === "full" ? "join-full" : type === "cross" ? "join-cross" : "join-inner";
    this.addFeature(feat, block.id, info.range!);
    if (natural) this.addFeature("join-natural", block.id, info.range!);
    if (using) this.addFeature("join-using", block.id, info.range!);
    return info;
  }

  private resolveJoinCondition(quals: unknown, info: JoinInfo, block: QueryBlock, condAt: number, segEnd: number, d: number) {
    const a = condAt + 1;
    const expr = this.ref(a, segEnd);
    const conjuncts = this.conjuncts(quals, a, segEnd, d, block, "join", expr);
    const equiPairs: { left: ColumnRefResolution; right: ColumnRefResolution }[] = [];
    let residual = false;
    for (const c of conjuncts) {
      const pair = c.kind === "comparison" && c.columnRefs.length === 2 && /^[^<>!]*=$/.test(c.expr.text.replace(/[^=<>!]/g, "")) ? c.columnRefs : null;
      if (pair) equiPairs.push({ left: pair[0], right: pair[1] });
      else residual = true;
    }
    info.condition = { kind: "on", expr, conjuncts, equiPairs, residual };
    if (conjuncts.length > 1) this.addFeature("join-multi-condition", block.id, expr.range);
    const clauseRange = info.range!;
    // addFromItem already emitted this join's clause while its condition was still "none": complete that clause, never add a second.
    const existing = block.clauses.find((c) => c.kind === "join" && c.detail.kind === "join" && c.detail.join === info);
    if (existing) { existing.range = clauseRange; existing.bodyRange = expr.range; return; }
    this.addClause(block, { kind: "join", range: clauseRange, bodyRange: expr.range, detail: { kind: "join", item: block.fromItems.length - 1, join: info } });
  }

  private addFromItem(node: unknown, a: number, b: number, d: number, block: QueryBlock, relations: ScopeRelation[], ctes: CteVis[], join: JoinInfo | undefined, groupId: number | undefined) {
    const [t, n] = unwrap(node);
    const index = block.fromItems.length;
    if (t === "JoinExpr") {
      // Parenthesised join group.
      const [ia, ib] = this.trimParens(a, b);
      const gid = ++this.groupSeq;
      this.addFeature("join-parenthesised", block.id, this.range(a, b));
      this.flattenJoin(node, ia, ib, this.toks[ia]?.d ?? d + 1, block, relations, ctes, false, gid);
      if (join && block.fromItems[index]) block.fromItems[index].join = join;
      if (join) this.addClauseForJoinWithoutOn(block, join, index);
      return;
    }
    const alias: string | undefined = n.alias?.aliasname;
    const colnames = n.alias?.colnames ? strs(n.alias.colnames) : undefined;
    const aliasRange = alias ? this.findAlias(a, b, alias) : undefined;
    const range = this.range(a, b);
    let item: FromItem;
    let rel: ScopeRelation;
    if (t === "RangeVar") {
      const name: string = n.relname;
      const cte = !n.schemaname ? ctes.find((c) => c.name === name) : undefined;
      item = { index, alias: alias ?? name, aliasRange, range, source: { kind: "table", name, ...(n.schemaname ? { schema: n.schemaname } : {}), ...(cte ? { cteId: cte.blockId } : {}) }, comma: false, ...(colnames ? { columnAliases: colnames } : {}), ...(groupId ? { groupId } : {}) };
      const nameRange = (() => { const at = this.loc(n); return at !== undefined ? this.range(this.tokAt(at), this.tokAt(at) + (n.schemaname ? 3 : 1)) : range; })();
      let columns: ScopeRelation["columns"] = null;
      let columnsSource: ScopeRelation["columnsSource"] = "unknown";
      if (cte) {
        const cteBlock = this.blocks[cte.blockId];
        const out = cte.columns ?? cteBlock?.output?.map((c) => c.name) ?? null;
        columns = out ? out.map((c) => ({ name: c, type: cteBlock?.output?.find((o) => o.name === c)?.type ?? null, derived: true })) : null;
        columnsSource = cte.columns && cteBlock?.cte?.columnNames ? "column-list" : columns ? "block-output" : "unknown";
        // CTE reference: edge and usedBy (the recursive self-reference is a recursive-self edge, not a dependency).
        const isSelf = this.isWithinBlock(block.id, cte.blockId);
        if (!isSelf) {
          this.edges.push({ id: `e${this.edges.length}`, kind: "cte-ref", from: cte.blockId, to: block.id, ranges: [nameRange], clause: join ? "join" : "from" });
          if (cteBlock?.cte) cteBlock.cte.usedBy.push({ blockId: block.id, clause: join ? "join" : "from", range: nameRange });
          if (!block.ctesRead.includes(cte.blockId)) block.ctesRead.push(cte.blockId);
          const owner = this.cteOwner(block.id);
          if (owner && owner !== cte.blockId) this.addFeature("cte-chained", owner, nameRange);
        } else {
          const step = this.blocks[block.id].kind === "recursive-step" ? block.id : this.ancestorOfKind(block.id, "recursive-step");
          if (step && this.blocks[step].recursive) this.blocks[step].recursive!.selfRefRanges.push(nameRange);
          const e = this.edges.find((x) => x.kind === "recursive-self" && x.to === step);
          if (e) e.ranges.push(nameRange);
        }
      } else {
        const table = this.schema?.tables.find((x) => x.name.toLowerCase() === name.toLowerCase() && (!n.schemaname || !x.schema || x.schema === n.schemaname));
        if (table) { columns = table.columns.map((c) => ({ name: c.name, type: c.type, origin: { relation: table.name, column: c.name }, derived: false })); columnsSource = "catalog"; }
        if (!block.tablesRead.includes(name)) block.tablesRead.push(name);
      }
      if (colnames && columns) columns = columns.map((c, k) => ({ ...c, name: colnames[k] ?? c.name }));
      rel = { kind: cte ? "cte" : "table", name, alias: alias ?? null, columns, columnsSource, range, blockId: block.id, ...(cte ? { targetBlockId: cte.blockId } : {}), fromItemIndex: index };
    } else if (t === "RangeSubselect") {
      const lateral = Boolean(n.lateral);
      const id = this.newId(block.id, join ? "join" : "from");
      const [qt, qb] = unwrap(n.subquery);
      let open = a;
      if (this.isW(open, "lateral")) open++;
      const outer = range;
      if (qt === "SelectStmt") {
        this.buildQuery(qb, { id, kind: lateral ? "lateral" : "subquery-from", parentId: block.id, context: { clause: join ? "join" : "from", role: join ? "join-item" : "from-item" }, parentVisible: lateral ? index : 0, ctes, name: alias ?? null, depth: block.depth + 1, outer });
      }
      const child = this.blocks[id];
      item = { index, alias: alias ?? "", aliasRange, range, source: qb.valuesLists?.length && !qb.targetList ? { kind: "values", blockId: id } : { kind: "derived", blockId: id, lateral }, comma: false, ...(colnames ? { columnAliases: colnames } : {}), ...(groupId ? { groupId } : {}) };
      let out = child?.output ?? null;
      if (colnames && out) out = out.map((c, k) => ({ ...c, name: colnames[k] ?? c.name }));
      rel = { kind: lateral ? "lateral" : child?.shape === "values" ? "values" : "derived", name: alias ?? "", alias: alias ?? null, columns: out ? out.map((c) => ({ name: c.name, type: c.type, derived: true, ...(c.origin ? { origin: { relation: c.origin.table ?? c.origin.relationAlias, column: c.origin.column } } : {}) })) : colnames ? colnames.map((c) => ({ name: c, type: null, derived: true })) : null, columnsSource: out ? "block-output" : colnames ? "column-list" : "unknown", range, blockId: block.id, targetBlockId: id, fromItemIndex: index };
      this.addFeature(lateral ? "lateral" : "subquery-from", id, outer);
      this.edges.push({ id: `e${this.edges.length}`, kind: "subquery", from: id, to: block.id, ranges: [outer], clause: join ? "join" : "from" });
      void open;
    } else if (t === "RangeFunction") {
      const fn = bodyOf(bodyOf(n.functions?.[0]).items?.[0]);
      const sp = this.subtreeSpan(fn);
      const call = sp ? this.ref(sp[0], this.callEnd(sp[0])) : this.ref(a, b);
      const lateral = Boolean(n.lateral);
      item = { index, alias: alias ?? strs(fn.funcname).pop() ?? "", aliasRange, range, source: { kind: "function", call, lateral, withOrdinality: Boolean(n.ordinality) }, comma: false, ...(colnames ? { columnAliases: colnames } : {}), ...(groupId ? { groupId } : {}) };
      this.addFeature("set-returning-function", block.id, range);
      this.visitExpr(fn, block, join ? "join" : "from", undefined);
      const cols = colnames ?? (alias ? [alias] : null);
      rel = { kind: "function", name: item.alias, alias: alias ?? null, columns: cols ? cols.map((c) => ({ name: c, type: null, derived: true })) : null, columnsSource: colnames ? "column-list" : "unknown", range, blockId: block.id, fromItemIndex: index };
    } else {
      this.diag(`FROM item of type ${t ?? "unknown"} is not analysed.`, range);
      item = { index, alias: alias ?? "", range, source: { kind: "table", name: alias ?? "" }, comma: false };
      rel = { kind: "table", name: alias ?? "", alias: alias ?? null, columns: null, columnsSource: "unknown", range, blockId: block.id, fromItemIndex: index };
    }
    if (join) item.join = join;
    block.fromItems.push(item);
    relations.push(rel);
    if (join && !join.condition || (join && join.condition.kind !== "on")) this.addClauseForJoinWithoutOn(block, join!, index);
  }

  private addClauseForJoinWithoutOn(block: QueryBlock, join: JoinInfo, index: number) {
    if (join.condition.kind === "on") return;
    if (block.clauses.some((c) => c.kind === "join" && c.detail.kind === "join" && c.detail.join === join)) return;
    this.addClause(block, { kind: "join", range: join.range, bodyRange: join.condition.kind === "using" ? join.condition.range : undefined, detail: { kind: "join", item: index, join } });
  }

  private isWithinBlock(blockId: BlockId, ancestor: BlockId): boolean {
    let cur: BlockId | null = blockId;
    while (cur) { if (cur === ancestor) return true; cur = this.blocks[cur]?.parentId ?? null; }
    return false;
  }
  private ancestorOfKind(blockId: BlockId, kind: BlockKind): BlockId | null {
    let cur: BlockId | null = blockId;
    while (cur) { if (this.blocks[cur]?.kind === kind) return cur; cur = this.blocks[cur]?.parentId ?? null; }
    return null;
  }
  /** The CTE block a block belongs to (itself or an ancestor), or null for the main query. */
  private cteOwner(blockId: BlockId): BlockId | null {
    return this.ancestorOfKind(blockId, "cte");
  }

  /** Range of an alias token in [a, b): the last word/quoted identifier that folds to `alias`. */
  private findAlias(a: number, b: number, alias: string): SourceRange | undefined {
    const d = this.toks[a]?.d;
    for (let j = b - 1; j >= a; j--) {
      const t = this.toks[j];
      if (t.d !== d) continue;
      if ((t.t === "word" || t.t === "qident") && foldIdent(this.sql.slice(t.s, t.e)) === alias) return { start: t.s, end: t.e };
    }
    return undefined;
  }

  /** End (exclusive token index) of a function call starting at token k: name, (args), WITHIN GROUP (…), FILTER (…), OVER (…) | OVER name. */
  private callEnd(k: number): number {
    let j = k;
    while (j < this.toks.length && !this.isP(j, "(")) j++;
    if (j >= this.toks.length || this.toks[j].m < 0) return k + 1;
    j = this.toks[j].m + 1;
    if (this.isW(j, "within") && this.isW(j + 1, "group") && this.isP(j + 2, "(")) j = this.toks[j + 2].m + 1;
    if (this.isW(j, "filter") && this.isP(j + 1, "(")) j = this.toks[j + 1].m + 1;
    if (this.isW(j, "over")) j = this.isP(j + 1, "(") ? this.toks[j + 1].m + 1 : j + 2;
    return j;
  }

  /* ───────────── SELECT list ───────────── */

  private buildSelectList(stmt: Raw, block: QueryBlock, selKw: { at: number; body: number; end: number } | undefined, d: number): SelectItem[] {
    if (!selKw) return [];
    let bodyStart = selKw.body;
    // DISTINCT / DISTINCT ON (…) / ALL
    if (this.isW(bodyStart, "all")) bodyStart++;
    if (this.isW(bodyStart, "distinct")) {
      const dk = bodyStart;
      if (this.isW(dk + 1, "on") && this.isP(dk + 2, "(")) {
        const close = this.toks[dk + 2].m;
        const keys = this.splitCommas(dk + 3, close, this.toks[dk + 3]?.d ?? d + 1).map(([x, y]) => this.ref(x, y));
        this.addClause(block, { kind: "distinct-on", range: this.range(dk, close + 1), bodyRange: this.range(dk + 3, close), detail: { kind: "distinct-on", keys } });
        this.addFeature("distinct-on", block.id, this.range(dk, close + 1));
        (stmt.distinctClause ?? []).forEach((k: unknown) => this.visitExpr(k, block, "distinct-on", undefined));
        bodyStart = close + 1;
      } else {
        this.addClause(block, { kind: "distinct", range: this.range(dk, dk + 1), detail: { kind: "distinct" } });
        this.addFeature("distinct", block.id, this.range(dk, dk + 1));
        bodyStart = dk + 1;
      }
    }
    const targets: Raw[] = (stmt.targetList ?? []).map((x: unknown) => bodyOf(x));
    const regions = this.splitCommas(bodyStart, selKw.end, d);
    const exact = regions.length === targets.length;
    if (!exact && targets.length) this.diag("SELECT list layout did not match the parse tree; ranges are approximate.", this.range(selKw.at, selKw.end));
    const items: SelectItem[] = targets.map((rt, i) => {
      const reg = exact ? regions[i] : this.subtreeSpan(rt) ?? [bodyStart, selKw.end];
      let exprEnd = reg[1];
      let aliasRange: SourceRange | undefined;
      if (rt.name) {
        const last = reg[1] - 1;
        const t = this.toks[last];
        if (t && (t.t === "word" || t.t === "qident") && foldIdent(this.sql.slice(t.s, t.e)) === rt.name && last > reg[0]) {
          aliasRange = { start: t.s, end: t.e };
          exprEnd = this.isW(last - 1, "as") ? last - 1 : last;
        }
      }
      const expr = this.ref(reg[0], exprEnd);
      const [vt, vb] = unwrap(rt.val);
      const isStar = vt === "ColumnRef" && (vb.fields ?? []).some((f: unknown) => typeOf(f) === "A_Star");
      const item: SelectItem = {
        index: i, expr, alias: rt.name ?? null, ...(aliasRange ? { aliasRange } : {}), range: this.range(reg[0], reg[1]), outputName: rt.name ?? this.figureName(rt.val),
        kind: isStar ? "star" : this.exprKind(rt.val), aggregates: [], windows: [], functions: [], subqueryIds: [],
        ...(isStar ? { star: { qualifier: (vb.fields ?? []).length > 1 ? String(bodyOf(vb.fields[0]).sval) : null } } : {}),
      };
      const collected = this.visitExpr(rt.val, block, "select", expr);
      item.aggregates = collected.aggregates;
      item.windows = collected.windows;
      item.functions = collected.functions;
      item.subqueryIds = collected.subqueries;
      return item;
    });
    this.addClause(block, { kind: "select", range: this.range(selKw.at, selKw.end), bodyRange: this.range(bodyStart, selKw.end), detail: { kind: "select", items } });
    return items;
  }

  private exprKind(x: unknown): OutputColumn["kind"] {
    const [t, b] = unwrap(x);
    if (t === "ColumnRef") return "column";
    if (t === "A_Const") return "literal";
    if (t === "CaseExpr") return "case";
    if (t === "SubLink") return "subquery";
    if (t === "FuncCall") return b.over ? "window" : this.isAggregate(b) ? "aggregate" : "expression";
    if (t === "TypeCast") return this.exprKind(b.arg) === "column" ? "column" : "expression";
    return "expression";
  }

  /** PostgreSQL's output column name for an unaliased expression (FigureColname). */
  private figureName(x: unknown): string {
    const [t, b] = unwrap(x);
    switch (t) {
      case "ColumnRef": { const f = b.fields ?? []; const last = bodyOf(f[f.length - 1]); return typeOf(f[f.length - 1]) === "A_Star" ? "*" : String(last.sval ?? "?column?"); }
      case "FuncCall": return strs(b.funcname).pop() ?? "?column?";
      case "TypeCast": { const inner = this.figureName(b.arg); return inner !== "?column?" ? inner : (strs(b.typeName?.names).pop() ?? "?column?"); }
      case "CaseExpr": return "case";
      case "CoalesceExpr": return "coalesce";
      case "MinMaxExpr": return b.op === "IS_LEAST" ? "least" : "greatest";
      case "NullIfExpr": return "nullif";
      case "A_ArrayExpr": return "array";
      case "SubLink": {
        if (b.subLinkType === "EXISTS_SUBLINK") return "exists";
        if (b.subLinkType === "ARRAY_SUBLINK") return "array";
        if (b.subLinkType === "EXPR_SUBLINK") { const st = bodyOf(b.subselect); const rt = bodyOf(st.targetList?.[0]); return rt.name ?? this.figureName(rt.val); }
        return "?column?";
      }
      case "SQLValueFunction": return String(b.op ?? "").replace(/^SVFOP_/, "").toLowerCase() || "?column?";
      default: return "?column?";
    }
  }

  private outputColumns(items: SelectItem[], relations: ScopeRelation[]): OutputColumn[] | null {
    const out: OutputColumn[] = [];
    for (const it of items) {
      if (it.kind === "star") {
        const rels = it.star?.qualifier ? relations.filter((r) => (r.alias ?? r.name) === foldIdent(it.star!.qualifier!)) : relations;
        if (!rels.length || rels.some((r) => !r.columns)) return null;
        for (const r of rels) for (const c of r.columns!) out.push({ name: c.name, expr: null, kind: "star-expansion", type: c.type, origin: { relationAlias: r.alias ?? r.name, column: c.name, ...(r.kind === "table" ? { table: r.name } : {}) } });
        continue;
      }
      const ref = it.kind === "column" ? this.columnRefs.find((c) => c.range.start >= it.expr.range.start && c.range.end <= it.expr.range.end) : undefined;
      const rel = ref?.resolved ? relations.find((r) => (r.alias ?? r.name) === ref.resolved!.relationAlias) : undefined;
      const type = ref?.resolved && rel?.columns ? rel.columns.find((c) => c.name === ref.resolved!.column)?.type ?? null : null;
      out.push({
        name: it.outputName, expr: it.expr, kind: it.kind as OutputColumn["kind"], type, ...(it.aliasRange ? { aliasRange: it.aliasRange } : {}),
        ...(ref?.resolved ? { origin: { relationAlias: ref.resolved.relationAlias, column: ref.resolved.column, ...(rel?.kind === "table" ? { table: rel.name } : {}) } } : {}),
      });
    }
    return out;
  }

  /* ───────────── WHERE / HAVING / conjuncts ───────────── */

  private addPredicateClause(block: QueryBlock, kind: "where" | "having", node: unknown, kw: { at: number; body: number; end: number } | undefined) {
    const d = kw ? this.toks[kw.at].d : 0;
    const sp = kw ? ([kw.body, kw.end] as [number, number]) : this.subtreeSpan(node) ?? [0, 0];
    const predicate = this.ref(sp[0], sp[1]);
    const conjuncts = this.conjuncts(node, sp[0], sp[1], d, block, kind, predicate);
    const aggregates = conjuncts.flatMap(() => []) as AggregateCall[];
    const aggs = this.lastAggregates.splice(0);
    this.addClause(block, { kind, range: kw ? this.range(kw.at, kw.end) : predicate.range, bodyRange: predicate.range, detail: { kind, predicate, conjuncts, aggregates: kind === "having" ? aggs : aggregates } });
  }

  private lastAggregates: AggregateCall[] = [];

  /** Top-level AND parts of a predicate, each with its exact range and kind; visits each part (sublinks, column refs). */
  private conjuncts(node: unknown, a: number, b: number, d: number, block: QueryBlock, clause: ClauseKind, whole: ExprRef): Conjunct[] {
    const [t, n] = unwrap(node);
    const parts: unknown[] = t === "BoolExpr" && n.boolop === "AND_EXPR" ? n.args : [node];
    let regions: [number, number][] = [];
    if (parts.length > 1) {
      // Split at AND tokens of depth d, skipping the AND of BETWEEN … AND ….
      const cuts: number[] = [];
      let pendingBetween = 0;
      for (let j = a; j < b; j++) {
        if (this.toks[j].d !== d) continue;
        if (this.isW(j, "between")) pendingBetween++;
        else if (this.isW(j, "and")) { if (pendingBetween) pendingBetween--; else cuts.push(j); }
      }
      if (cuts.length === parts.length - 1) {
        let s = a;
        for (const c of cuts) { regions.push([s, c]); s = c + 1; }
        regions.push([s, b]);
      } else regions = [];
    }
    if (!regions.length) regions = parts.length === 1 ? [this.trimEmpty(a, b)] : parts.map((p) => this.subtreeSpan(p) ?? [a, b]);
    this.lastAggregates = [];
    return parts.map((p, i) => {
      const [ra, rb] = regions[i];
      const expr = this.ref(ra, rb);
      const before = this.columnRefs.length;
      const collected = this.visitExpr(p, block, clause, parts.length > 1 ? expr : whole);
      this.lastAggregates.push(...collected.aggregates);
      const refs = this.columnRefs.slice(before).filter((r) => r.blockId === block.id);
      const [kind, negated, subqueryId] = this.conjunctKind(p, collected.subqueries);
      return { expr, kind, negated, ...(subqueryId ? { subqueryId } : {}), columnRefs: refs };
    });
  }

  private trimEmpty(a: number, b: number): [number, number] {
    return [a, Math.max(a, b)];
  }

  private conjunctKind(node: unknown, subs: BlockId[]): [Conjunct["kind"], boolean, BlockId | undefined] {
    const [t, n] = unwrap(node);
    if (t === "BoolExpr") {
      if (n.boolop === "OR_EXPR") return ["or", false, undefined];
      if (n.boolop === "NOT_EXPR") {
        const [k, , s] = this.conjunctKind(n.args[0], subs);
        return k === "exists" || k === "in-subquery" || k === "in-list" || k === "like" || k === "between" ? [k, true, s] : ["not", true, s];
      }
    }
    if (t === "NullTest") return [n.nulltesttype === "IS_NOT_NULL" ? "is-not-null" : "is-null", false, undefined];
    if (t === "SubLink") {
      const s = subs[0];
      if (n.subLinkType === "EXISTS_SUBLINK") return ["exists", false, s];
      if (n.subLinkType === "ANY_SUBLINK" && !n.operName) return ["in-subquery", false, s];
      if (n.subLinkType === "ANY_SUBLINK" || n.subLinkType === "ALL_SUBLINK") return ["any-all", false, s];
      return ["other", false, s];
    }
    if (t === "A_Expr") {
      switch (n.kind) {
        case "AEXPR_OP": return ["comparison", false, subs[0]];
        case "AEXPR_IN": return ["in-list", strs(n.name)[0] === "<>", undefined];
        case "AEXPR_LIKE": case "AEXPR_ILIKE": case "AEXPR_SIMILAR": return ["like", strs(n.name)[0]?.startsWith("!") ?? false, undefined];
        case "AEXPR_BETWEEN": case "AEXPR_BETWEEN_SYM": return ["between", false, undefined];
        case "AEXPR_NOT_BETWEEN": case "AEXPR_NOT_BETWEEN_SYM": return ["between", true, undefined];
        case "AEXPR_DISTINCT": return ["is-distinct", false, undefined];
        case "AEXPR_NOT_DISTINCT": return ["is-distinct", true, undefined];
        case "AEXPR_OP_ANY": case "AEXPR_OP_ALL": return ["any-all", false, undefined];
        default: return ["other", false, undefined];
      }
    }
    if (t === "ColumnRef") return ["boolean-column", false, undefined];
    return ["other", false, subs[0]];
  }

  /* ───────────── expressions ───────────── */

  private isAggregate(f: Raw): boolean {
    if (f.over) return false;
    const name = (strs(f.funcname).pop() ?? "").toLowerCase();
    return AGGREGATES.has(name) || Boolean(f.agg_star || f.agg_distinct || f.agg_order || f.agg_filter || f.agg_within_group);
  }

  /**
   * Visit an expression of `block` in `clause`: resolves column references, builds subquery blocks, collects aggregate and window calls,
   * functions on columns, volatile calls and features. Does not descend into subquery bodies (they are their own blocks).
   */
  private visitExpr(node: unknown, block: QueryBlock, clause: ClauseKind, host: ExprRef | undefined): { aggregates: AggregateCall[]; windows: WindowCall[]; functions: { name: string; call: ExprRef }[]; subqueries: BlockId[] } {
    const acc = { aggregates: [] as AggregateCall[], windows: [] as WindowCall[], functions: [] as { name: string; call: ExprRef }[], subqueries: [] as BlockId[] };
    const visit = (x: unknown, negated: boolean, caseDepth: number) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) { x.forEach((y) => visit(y, false, caseDepth)); return; }
      const [t, n] = unwrap(x);
      switch (t) {
        case "ColumnRef": this.resolveColumn(n, block, clause); return;
        case "SubLink": {
          const id = this.buildSubLink(n, block, clause, host, negated);
          if (id) acc.subqueries.push(id);
          if (n.testexpr) visit(n.testexpr, false, caseDepth);
          return;
        }
        case "BoolExpr":
          if (n.boolop === "NOT_EXPR" && n.args?.length === 1 && typeOf(n.args[0]) === "SubLink") { visit(n.args[0], true, caseDepth); return; }
          break;
        case "CaseExpr": {
          const sp = this.subtreeSpan(x);
          if (sp) this.addFeature(caseDepth > 0 ? "case-nested" : "case", block.id, this.range(sp[0], sp[1]));
          if (caseDepth > 0 && sp) this.addFeature("case", block.id, this.range(sp[0], sp[1]));
          for (const v of Object.values(n)) if (v && typeof v === "object") visit(v, false, caseDepth + 1);
          return;
        }
        case "TypeCast": {
          const sp = this.subtreeSpan(x);
          if (sp) this.addFeature("cast", block.id, this.range(sp[0], sp[1]));
          break;
        }
        case "GroupingFunc": break;
        case "FuncCall": {
          const at = this.loc(n);
          const k = at !== undefined ? this.tokAt(at) : -1;
          const end = k >= 0 ? this.callEnd(k) : -1;
          const call = k >= 0 ? this.ref(k, end) : this.refOfRange(block.range);
          const name = (strs(n.funcname).pop() ?? "").toLowerCase();
          if (VOLATILE_FUNCTIONS.has(name)) {
            this.volatile.push({ name, range: call.range });
            this.addFeature("volatile-function", block.id, call.range);
          }
          const args = this.callArgs(k, n);
          if (n.over) {
            const w = this.windowCall(n, name, call, args, k, block);
            acc.windows.push(w);
            // Arguments, FILTER, PARTITION BY / ORDER BY are expressions of this block too.
            visit(n.args, false, caseDepth);
            if (n.agg_filter) visit(n.agg_filter, false, caseDepth);
            visit(n.over.partitionClause, false, caseDepth);
            visit((n.over.orderClause ?? []).map((s: unknown) => bodyOf(s).node), false, caseDepth);
            if (w.overAggregate) this.addFeature("aggregate", block.id, call.range);
            return;
          }
          if (this.isAggregate(n)) {
            const agg: AggregateCall = {
              fn: name, call, args, star: Boolean(n.agg_star), distinct: Boolean(n.agg_distinct), withinGroup: Boolean(n.agg_within_group),
              ...(n.agg_filter ? { filter: this.filterRef(k, n.agg_filter) } : {}),
              ...(n.agg_order ? { orderBy: this.sortKeysFromNodes(n.agg_order, this.aggOrderRegion(k)) } : {}),
            };
            acc.aggregates.push(agg);
            this.addFeature("aggregate", block.id, call.range);
            if (agg.distinct) this.addFeature("aggregate-distinct", block.id, call.range);
            if (agg.filter) this.addFeature("aggregate-filter", block.id, call.range);
            if (agg.withinGroup) this.addFeature("within-group", block.id, call.range);
            else if (agg.orderBy) this.addFeature("aggregate-ordered", block.id, call.range);
          } else if (this.containsColumn(n.args)) acc.functions.push({ name, call });
          visit(n.args, false, caseDepth);
          if (n.agg_filter) visit(n.agg_filter, false, caseDepth);
          if (n.agg_order) visit((n.agg_order ?? []).map((s: unknown) => bodyOf(s).node), false, caseDepth);
          return;
        }
        default: break;
      }
      for (const v of Object.values(n)) if (v && typeof v === "object") visit(v, false, caseDepth);
    };
    visit(node, false, 0);
    return acc;
  }

  private containsColumn(x: unknown): boolean {
    let found = false;
    const visit = (y: unknown) => {
      if (found || !y || typeof y !== "object") return;
      if (Array.isArray(y)) { y.forEach(visit); return; }
      const [t, b] = unwrap(y);
      if (t === "ColumnRef") { found = true; return; }
      if (t === "SubLink") return;
      for (const v of Object.values(b)) if (v && typeof v === "object") visit(v);
    };
    visit(x);
    return found;
  }

  /** Argument ranges of a call whose name starts at token k. */
  private callArgs(k: number, n: Raw): ExprRef[] {
    if (k < 0 || n.agg_star) return [];
    let open = k;
    while (open < this.toks.length && !this.isP(open, "(")) open++;
    if (open >= this.toks.length || this.toks[open].m < 0) return [];
    let a = open + 1;
    let b = this.toks[open].m;
    const d = this.toks[open].d + 1;
    if (this.isW(a, "distinct", "all")) a++;
    for (let j = a; j < b; j++) if (this.toks[j].d === d && this.isW(j, "order") && this.isW(j + 1, "by")) { b = j; break; }
    const regions = this.splitCommas(a, b, d);
    return regions.filter(([x, y]) => y > x).map(([x, y]) => this.ref(x, y));
  }

  private filterRef(k: number, filterNode: unknown): ExprRef {
    let j = k;
    while (j < this.toks.length && !this.isP(j, "(")) j++;
    j = this.toks[j]?.m + 1;
    if (this.isW(j, "within") && this.isP(j + 2, "(")) j = this.toks[j + 2].m + 1;
    if (this.isW(j, "filter") && this.isP(j + 1, "(")) {
      const open = j + 1;
      const a = this.isW(open + 1, "where") ? open + 2 : open + 1;
      return this.ref(a, this.toks[open].m);
    }
    const sp = this.subtreeSpan(filterNode);
    return sp ? this.ref(sp[0], sp[1]) : this.ref(k, k + 1);
  }

  /** Region of ORDER BY inside an aggregate call (string_agg(x ORDER BY y)) or of WITHIN GROUP (ORDER BY …). */
  private aggOrderRegion(k: number): [number, number] | null {
    let open = k;
    while (open < this.toks.length && !this.isP(open, "(")) open++;
    const close = this.toks[open]?.m;
    if (close === undefined || close < 0) return null;
    const d = this.toks[open].d + 1;
    for (let j = open + 1; j < close; j++) if (this.toks[j].d === d && this.isW(j, "order") && this.isW(j + 1, "by")) return [j + 2, close];
    if (this.isW(close + 1, "within") && this.isW(close + 2, "group") && this.isP(close + 3, "(")) {
      const o2 = close + 3;
      if (this.isW(o2 + 1, "order") && this.isW(o2 + 2, "by")) return [o2 + 3, this.toks[o2].m];
    }
    return null;
  }

  private sortKeysFromNodes(nodes: unknown[], region: [number, number] | null, items?: SelectItem[]): SortKey[] {
    const regions = region ? this.splitCommas(region[0], region[1], this.toks[region[0]]?.d ?? 0) : [];
    const exact = regions.length === nodes.length;
    return nodes.map((s, i) => {
      const sb = bodyOf(s);
      let [a, b] = exact ? regions[i] : this.subtreeSpan(sb.node) ?? [0, 1];
      // Strip trailing ASC/DESC, NULLS FIRST/LAST, USING op.
      let explicitNulls = false;
      let explicitDirection = false;
      for (;;) {
        if (this.isW(b - 2, "nulls") && this.isW(b - 1, "first", "last")) { b -= 2; explicitNulls = true; continue; }
        if (this.isW(b - 1, "asc", "desc")) { b -= 1; explicitDirection = true; continue; }
        if (this.isW(b - 2, "using")) { b -= 2; explicitDirection = true; continue; }
        break;
      }
      const direction: SortKey["direction"] = sb.sortby_dir === "SORTBY_DESC" ? "desc" : "asc";
      const nulls: SortKey["nulls"] = sb.sortby_nulls === "SORTBY_NULLS_FIRST" ? "first" : sb.sortby_nulls === "SORTBY_NULLS_LAST" ? "last" : direction === "desc" ? "first" : "last";
      const key: SortKey = { expr: this.ref(a, b), direction, explicitDirection, nulls, explicitNulls, ...(sb.useOp ? { using: strs(sb.useOp).join("") } : {}) };
      if (items) {
        const ord = constInt(sb.node);
        const [nt, nb] = unwrap(sb.node);
        if (ord !== null && ord >= 1 && ord <= items.length) key.selectItemIndex = ord - 1;
        else if (nt === "ColumnRef" && (nb.fields ?? []).length === 1 && typeOf(nb.fields[0]) === "String") {
          const nm = String(bodyOf(nb.fields[0]).sval);
          const hit = items.find((it) => it.outputName === nm);
          if (hit) key.selectItemIndex = hit.index;
        }
      }
      return key;
    });
  }

  /* ───────────── windows ───────────── */

  private namedWindows = new Map<string, Map<string, { spec: WindowSpec; range: SourceRange }>>();

  private windowCall(n: Raw, fn: string, call: ExprRef, args: ExprRef[], k: number, block: QueryBlock): WindowCall {
    const over = n.over as Raw;
    // OVER token and its parenthesis (if any).
    let j = k;
    while (j < this.toks.length && !this.isP(j, "(")) j++;
    j = (this.toks[j]?.m ?? j) + 1;
    if (this.isW(j, "filter") && this.isP(j + 1, "(")) j = this.toks[j + 1].m + 1;
    let own: WindowSpec;
    if (this.isW(j, "over") && this.isP(j + 1, "(")) own = this.windowSpecIn(over, j + 1);
    else own = { baseName: over.name, partitionBy: [], orderBy: [], frame: this.decodeFrame(over, undefined) };
    if (over.name && !this.isP(j + 1, "(")) own.baseName = over.name;
    const spec = this.mergeNamed(own, block);
    this.addFeature("window", block.id, call.range);
    if (spec.partitionBy.length) this.addFeature("window-partition", block.id, call.range);
    if (spec.orderBy.length) this.addFeature("window-order", block.id, call.range);
    if (spec.frame.source === "explicit") this.addFeature("window-frame", block.id, spec.frame.range ?? call.range);
    if (spec.frame.exclude !== "no-others") this.addFeature("window-frame-exclude", block.id, spec.frame.range ?? call.range);
    if (own.baseName) this.addFeature("window-named", block.id, call.range);
    return {
      fn, call, args, ...(n.agg_filter ? { filter: this.filterRef(k, n.agg_filter) } : {}), spec,
      overAggregate: this.containsAggregate(n.args), frameSensitive: !RANKING.has(fn),
    };
  }

  private containsAggregate(x: unknown): boolean {
    let found = false;
    const visit = (y: unknown) => {
      if (found || !y || typeof y !== "object") return;
      if (Array.isArray(y)) { y.forEach(visit); return; }
      const [t, b] = unwrap(y);
      if (t === "FuncCall" && this.isAggregate(b)) { found = true; return; }
      if (t === "SubLink") return;
      for (const v of Object.values(b)) if (v && typeof v === "object") visit(v);
    };
    visit(x);
    return found;
  }

  /** Spec written inside the parenthesis at token `open` (OVER (…) or WINDOW w AS (…)). */
  private windowSpecIn(def: Raw, open: number): WindowSpec {
    const close = this.toks[open].m;
    const d = this.toks[open].d + 1;
    let partAt = -1;
    let orderAt = -1;
    let frameAt = -1;
    for (let j = open + 1; j < close; j++) {
      if (this.toks[j].d !== d) continue;
      if (this.isW(j, "partition") && this.isW(j + 1, "by")) partAt = j;
      else if (this.isW(j, "order") && this.isW(j + 1, "by")) orderAt = j;
      else if (this.isW(j, "rows", "range", "groups") && frameAt < 0 && j > Math.max(partAt, orderAt)) frameAt = j;
    }
    const endOf = (from: number) => [partAt, orderAt, frameAt, close].filter((x) => x > from).reduce((m, x) => Math.min(m, x), close);
    const partitionBy = partAt >= 0 ? this.splitCommas(partAt + 2, endOf(partAt), d).map(([x, y]) => this.ref(x, y)) : [];
    const orderBy = orderAt >= 0 ? this.sortKeysFromNodes(def.orderClause ?? [], [orderAt + 2, endOf(orderAt)]) : [];
    const frame = this.decodeFrame(def, frameAt >= 0 ? [frameAt, close] : undefined);
    const firstWord = this.toks[open + 1];
    const baseName = def.refname ?? (firstWord && firstWord.d === d && (firstWord.t === "word" || firstWord.t === "qident") && !["partition", "order", "rows", "range", "groups"].includes(firstWord.v) ? foldIdent(this.sql.slice(firstWord.s, firstWord.e)) : undefined);
    return { ...(baseName ? { baseName } : {}), partitionBy, orderBy, frame, range: this.range(open + 1, close) };
  }

  private decodeFrame(def: Raw, region: [number, number] | undefined): FrameSpec {
    const o = Number(def.frameOptions ?? 1058);
    const explicit = Boolean(o & 0x1);
    const mode: FrameSpec["mode"] = o & 0x4 ? "rows" : o & 0x8 ? "groups" : "range";
    const offset = (node: unknown): ExprRef | null => { const sp = node ? this.subtreeSpan(node) : null; return sp ? this.ref(sp[0], sp[1]) : null; };
    const start: FrameBound = o & 0x20 ? { kind: "unbounded-preceding" } : o & 0x80 ? { kind: "unbounded-following" } : o & 0x200 ? { kind: "current-row" } : o & 0x800 ? { kind: "preceding", offset: offset(def.startOffset) } : o & 0x2000 ? { kind: "following", offset: offset(def.startOffset) } : { kind: "unbounded-preceding" };
    const end: FrameBound = o & 0x10
      ? (o & 0x100 ? { kind: "unbounded-following" } : o & 0x40 ? { kind: "unbounded-preceding" } : o & 0x400 ? { kind: "current-row" } : o & 0x1000 ? { kind: "preceding", offset: offset(def.endOffset) } : o & 0x4000 ? { kind: "following", offset: offset(def.endOffset) } : { kind: "current-row" })
      : { kind: "current-row" };
    const exclude: FrameSpec["exclude"] = o & 0x8000 ? "current-row" : o & 0x10000 ? "group" : o & 0x20000 ? "ties" : "no-others";
    return { source: explicit ? "explicit" : "default", mode, start, end, exclude, ...(region && explicit ? { range: this.range(region[0], region[1]) } : {}) };
  }

  private mergeNamed(own: WindowSpec, block: QueryBlock): WindowSpec {
    if (!own.baseName) return own;
    const base = this.namedWindows.get(block.id)?.get(own.baseName);
    if (!base) return own;
    return {
      ...own,
      partitionBy: own.partitionBy.length ? own.partitionBy : base.spec.partitionBy,
      orderBy: own.orderBy.length ? own.orderBy : base.spec.orderBy,
      frame: own.frame.source === "explicit" ? own.frame : base.spec.frame,
    };
  }

  private buildWindowClause(stmt: Raw, block: QueryBlock, kws: { kind: ClauseKind; at: number; body: number; end: number }[], items: SelectItem[]) {
    const kw = kws.find((k) => k.kind === "window");
    const named: { name: string; spec: WindowSpec; range: SourceRange }[] = [];
    if (kw && stmt.windowClause?.length) {
      const defs: Raw[] = stmt.windowClause.map((w: unknown) => bodyOf(w));
      for (const def of defs) {
        const at = this.loc(def);
        let k = at !== undefined ? this.tokAt(at) : kw.body;
        while (k < kw.end && !this.isP(k, "(")) k++;
        if (k >= kw.end) continue;
        const spec = this.windowSpecIn(def, k);
        // The definition's location is its "(": the clause text is `name AS (…)`, so start at the name before AS.
        const nameTok = k - 2 >= kw.body && this.isW(k - 1, "as") ? k - 2 : at !== undefined ? this.tokAt(at) : k;
        named.push({ name: def.name, spec, range: this.range(nameTok, this.toks[k].m + 1) });
        (def.partitionClause ?? []).forEach((p: unknown) => this.visitExpr(p, block, "window", undefined));
        (def.orderClause ?? []).forEach((s: unknown) => this.visitExpr(bodyOf(s).node, block, "window", undefined));
      }
      const map = new Map(named.map((x) => [x.name, { spec: x.spec, range: x.range }]));
      this.namedWindows.set(block.id, map);
      // Window calls were read before the WINDOW clause: merge named definitions now.
      for (const it of items) it.windows = it.windows.map((w) => ({ ...w, spec: this.mergeNamed(w.spec, block) }));
      for (const w of items.flatMap((i) => i.windows)) {
        if (w.spec.partitionBy.length && !this.features.some((f) => f.feature === "window-partition" && f.blockId === block.id)) this.addFeature("window-partition", block.id, w.call.range);
        if (w.spec.orderBy.length && !this.features.some((f) => f.feature === "window-order" && f.blockId === block.id)) this.addFeature("window-order", block.id, w.call.range);
        if (w.spec.frame.source === "explicit" && !this.features.some((f) => f.feature === "window-frame" && f.blockId === block.id)) this.addFeature("window-frame", block.id, w.spec.frame.range ?? w.call.range);
      }
    }
    const calls = items.flatMap((i) => i.windows);
    if (calls.length || named.length) {
      this.addClause(block, { kind: "window", range: kw ? this.range(kw.at, kw.end) : undefined, bodyRange: kw ? this.range(kw.body, kw.end) : undefined, detail: { kind: "window", calls, named } });
    }
  }

  /* ───────────── GROUP BY ───────────── */

  private buildGroupBy(stmt: Raw, block: QueryBlock, kws: { kind: ClauseKind; at: number; body: number; end: number }[], items: SelectItem[]) {
    const kw = kws.find((k) => k.kind === "group-by");
    const aggs = items.flatMap((i) => i.aggregates);
    if (!stmt.groupClause?.length) {
      const havingAggs = stmt.havingClause ? this.containsAggregate(stmt.havingClause) : false;
      if (aggs.length || havingAggs) {
        this.addClause(block, { kind: "group-by", implicit: true, detail: { kind: "group-by", keys: [], grouping: "implicit", aggregates: aggs } });
        this.addFeature("group-by-implicit", block.id, block.range);
      }
      return;
    }
    const d = kw ? this.toks[kw.at].d : 0;
    const regions = kw ? this.splitCommas(kw.body, kw.end, d) : [];
    const nodes: unknown[] = stmt.groupClause;
    const exact = regions.length === nodes.length;
    let grouping: "plain" | "rollup" | "cube" | "grouping-sets" = "plain";
    const keys: GroupKey[] = [];
    nodes.forEach((g, i) => {
      const [t, n] = unwrap(g);
      const reg = exact ? regions[i] : this.subtreeSpan(g) ?? [kw?.body ?? 0, kw?.end ?? 0];
      if (t === "GroupingSet") {
        const kind = n.kind === "GROUPING_SET_ROLLUP" ? "rollup" : n.kind === "GROUPING_SET_CUBE" ? "cube" : "grouping-sets";
        grouping = kind;
        this.addFeature(kind, block.id, this.range(reg[0], reg[1]));
        keys.push({ expr: this.ref(reg[0], reg[1]) });
        this.visitExpr(n.content, block, "group-by", undefined);
        return;
      }
      const key: GroupKey = { expr: this.ref(reg[0], reg[1]) };
      const ord = constInt(g);
      if (ord !== null && ord >= 1 && ord <= items.length) {
        Object.assign(key, { selectItemIndex: ord - 1, resolvedExpr: items[ord - 1].expr, via: "ordinal" as const });
        this.addFeature("group-by-ordinal", block.id, key.expr.range);
      } else if (t === "ColumnRef" && (n.fields ?? []).length === 1 && typeOf(n.fields[0]) === "String") {
        // PostgreSQL resolves a bare GROUP BY name to an input column of this level first, then to an output alias
        // (findTargetlistEntrySQL92). Only what is provable is resolved.
        const nm = String(bodyOf(n.fields[0]).sval);
        const rels = this.scopes[block.scopeId]?.relations ?? [];
        const hits = rels.filter((r) => r.columns?.some((c) => c.name === nm)).length;
        const allKnown = rels.length > 0 && rels.every((r) => r.columns);
        const aliasItem = items.find((it) => it.alias === nm);
        if (hits === 1) {
          // An input column of that name exists: it wins over any alias (an unknown relation could only make it ambiguous: an error).
          Object.assign(key, { resolvedExpr: key.expr, via: "input" as const });
        } else if (hits === 0 && allKnown && aliasItem) {
          Object.assign(key, { selectItemIndex: aliasItem.index, resolvedExpr: aliasItem.expr, via: "alias" as const });
          this.addFeature("group-by-alias", block.id, key.expr.range);
        } else if (hits === 0 && !allKnown && aliasItem) {
          key.aliasCandidate = { selectItemIndex: aliasItem.index, expr: aliasItem.expr };
        }
        // hits > 1: ambiguous between input relations (PostgreSQL rejects it); the column reference says "ambiguous".
        this.visitKey(g, block, "group-by"); // column ref: resolved / output-alias / ambiguous, or "unchecked" when columns are unknown
      } else this.visitKey(g, block, "group-by");
      keys.push(key);
    });
    if (kw) this.addFeature("group-by", block.id, this.range(kw.at, kw.end));
    if (grouping !== "plain") this.addFeature("grouping-sets", block.id, kw ? this.range(kw.at, kw.end) : block.range);
    this.addClause(block, { kind: "group-by", range: kw ? this.range(kw.at, kw.end) : undefined, bodyRange: kw ? this.range(kw.body, kw.end) : undefined, detail: { kind: "group-by", keys, grouping, aggregates: aggs } });
  }

  /* ───────────── ORDER BY / LIMIT / OFFSET / FETCH ───────────── */

  private buildTail(stmt: Raw, block: QueryBlock, kws: { kind: ClauseKind; at: number; body: number; end: number }[], e: number, items?: SelectItem[]) {
    void e;
    if (stmt.sortClause?.length) {
      const kw = kws.find((k) => k.kind === "order-by");
      const keys = this.sortKeysFromNodes(stmt.sortClause, kw ? [kw.body, kw.end] : null, items);
      const orderWindows: WindowCall[] = [];
      (stmt.sortClause as unknown[]).forEach((s, i) => {
        if (keys[i]?.selectItemIndex === undefined || constInt(bodyOf(s).node) === null) orderWindows.push(...this.visitKey(bodyOf(s).node, block, "order-by").windows);
      });
      // A window function written only in ORDER BY is evaluated in the window step like one in the SELECT list (VZ-M).
      if (items && orderWindows.length) {
        const wc = block.clauses.find((c) => c.kind === "window");
        if (wc && wc.detail.kind === "window") wc.detail.calls.push(...orderWindows);
        else this.addClause(block, { kind: "window", detail: { kind: "window", calls: orderWindows, named: [] } });
      }
      this.addFeature("order-by", block.id, kw ? this.range(kw.at, kw.end) : block.range);
      this.addClause(block, { kind: "order-by", range: kw ? this.range(kw.at, kw.end) : undefined, bodyRange: kw ? this.range(kw.body, kw.end) : undefined, detail: { kind: "order-by", keys } });
    }
    if (stmt.limitOffset) {
      const kw = kws.find((k) => k.kind === "offset");
      let b = kw ? kw.end : 0;
      if (kw && this.isW(b - 1, "row", "rows")) b--;
      this.addFeature("offset", block.id, kw ? this.range(kw.at, kw.end) : block.range);
      this.addClause(block, { kind: "offset", range: kw ? this.range(kw.at, kw.end) : undefined, bodyRange: kw ? this.range(kw.body, b) : undefined, detail: { kind: "offset", value: kw ? this.ref(kw.body, b) : null, literal: constInt(stmt.limitOffset) } });
    }
    if (stmt.limitCount || stmt.limitOption === "LIMIT_OPTION_WITH_TIES") {
      const fetch = kws.find((k) => k.kind === "fetch");
      const limit = kws.find((k) => k.kind === "limit");
      if (fetch) {
        const withTies = stmt.limitOption === "LIMIT_OPTION_WITH_TIES";
        const sp = stmt.limitCount ? this.subtreeSpan(stmt.limitCount) : null;
        this.addFeature("fetch", block.id, this.range(fetch.at, fetch.end));
        if (withTies) this.addFeature("fetch-with-ties", block.id, this.range(fetch.at, fetch.end));
        this.addClause(block, { kind: "fetch", range: this.range(fetch.at, fetch.end), bodyRange: this.range(fetch.body, fetch.end), detail: { kind: "fetch", value: sp ? this.ref(sp[0], sp[1]) : null, withTies } });
      } else if (limit) {
        const isAll = this.isW(limit.body, "all");
        if (!isAll) this.addFeature("limit", block.id, this.range(limit.at, limit.end));
        this.addClause(block, { kind: "limit", range: this.range(limit.at, limit.end), bodyRange: this.range(limit.body, limit.end), detail: { kind: "limit", value: this.ref(limit.body, limit.end), literal: constInt(stmt.limitCount) } });
      }
    }
  }

  /* ───────────── subqueries in expressions ───────────── */

  private buildSubLink(n: Raw, block: QueryBlock, clause: ClauseKind, host: ExprRef | undefined, negated: boolean): BlockId | null {
    const [qt, qb] = unwrap(n.subselect);
    if (qt !== "SelectStmt") return null;
    const type: string = n.subLinkType;
    const kind: BlockKind = type === "EXISTS_SUBLINK" ? "subquery-exists" : type === "ANY_SUBLINK" && !n.operName ? "subquery-in" : type === "ANY_SUBLINK" || type === "ALL_SUBLINK" ? "subquery-any" : "subquery-scalar";
    const slot = clause === "select" ? "select" : clause === "where" ? "where" : clause === "having" ? "having" : clause === "order-by" ? "order" : clause === "group-by" ? "group" : clause === "join" ? "on" : "value";
    const id = this.newId(block.id, slot);
    const role: BlockContext["role"] = clause === "select" ? "select-item" : clause === "where" ? "predicate" : clause === "having" ? "having" : clause === "order-by" ? "order-key" : clause === "group-by" ? "group-key" : clause === "join" ? "join-condition" : "value";
    // Outer range: from NOT / EXISTS / the left operand to the closing parenthesis.
    const [s, e] = this.spanOf(qb);
    let close = e;
    let open = s - 1;
    while (open >= 0 && !this.isP(open, "(")) open--;
    if (open >= 0 && this.toks[open].m >= e) close = this.toks[open].m;
    let startTok = open >= 0 ? open : s;
    const at = this.loc(n);
    const atTok = at !== undefined ? this.tokAt(at) : startTok;
    let left: ExprRef | undefined;
    let quantifier: "any" | "some" | "all" | undefined;
    if (n.testexpr) {
      const sp = this.subtreeSpan(n.testexpr);
      if (sp) {
        const leftEnd = negated && this.isW(atTok, "not") ? atTok : this.isW(atTok - 1, "not") && kind === "subquery-in" && negated ? atTok - 1 : atTok;
        left = this.ref(sp[0], Math.max(sp[0] + 1, Math.min(leftEnd, sp[1] > leftEnd ? leftEnd : sp[1])));
        startTok = Math.min(startTok, sp[0]);
      }
      for (let j = atTok; j < open; j++) if (this.isW(j, "any", "some", "all")) quantifier = this.toks[j].v as "any" | "some" | "all";
    } else if (kind === "subquery-exists") {
      startTok = Math.min(startTok, atTok);
      if (negated) for (let j = startTok - 1; j >= 0 && j >= startTok - 2; j--) if (this.isW(j, "not")) { startTok = j; break; }
    }
    const outer = this.range(startTok, close + 1);
    this.buildQuery(qb, { id, kind, parentId: block.id, context: { clause, role, ...(host ? { hostExpr: host } : {}) }, parentVisible: Infinity, ctes: this.internal.get(block.id)!.ctes, name: null, depth: block.depth + 1, outer });
    const child = this.blocks[id];
    child.predicate = { negated, ...(n.operName ? { operator: strs(n.operName).join("") } : {}), ...(quantifier ? { quantifier } : {}), ...(left ? { left } : {}) };
    const feat: SyntaxFeatureId = kind === "subquery-exists" ? (negated ? "subquery-not-exists" : "subquery-exists") : kind === "subquery-in" ? (negated ? "subquery-not-in" : "subquery-in") : kind === "subquery-any" ? "subquery-any-all" : "subquery-scalar";
    this.addFeature(feat, id, outer);
    if (feat === "subquery-not-in") this.addFeature("subquery-in", id, outer);
    if (block.kind.startsWith("subquery-") || block.kind === "lateral") this.addFeature("subquery-nested", id, outer);
    this.edges.push({ id: `e${this.edges.length}`, kind: "subquery", from: id, to: block.id, ranges: [outer], clause });
    return id;
  }

  /* ───────────── scope and column resolution ───────────── */

  private makeScope(block: QueryBlock, relations: ScopeRelation[], ctes: CteVis[]): Scope {
    const parentScope = block.parentId ? this.blocks[block.parentId]?.scopeId ?? null : null;
    const scope: Scope = { id: block.scopeId, blockId: block.id, parentId: parentScope, relations, ctes: ctes.map((c) => ({ ...c })), outputAliases: [] };
    this.scopes[scope.id] = scope;
    return scope;
  }

  /** Relations visible from `blockId` going outward: [{ blockId, relations, levelsUp }], innermost first. */
  private scopeChain(blockId: BlockId): { blockId: BlockId; relations: ScopeRelation[]; levelsUp: number }[] {
    const out: { blockId: BlockId; relations: ScopeRelation[]; levelsUp: number }[] = [];
    let cur: BlockId | null = blockId;
    let visible = Infinity;
    let levels = 0;
    let first = true;
    while (cur) {
      const b: QueryBlock | undefined = this.blocks[cur];
      if (!b) break;
      const inner = this.internal.get(cur);
      const scope = this.scopes[b.scopeId];
      const rels = (scope?.relations ?? []).filter((r) => first || r.fromItemIndex < visible);
      if (inner?.level !== false || first) {
        if (rels.length || first) out.push({ blockId: cur, relations: rels, levelsUp: levels });
        if (!first || inner?.level !== false) levels++;
      }
      first = false;
      visible = inner?.parentVisible ?? 0;
      cur = b.parentId;
    }
    // levelsUp counts query levels: the first entry is 0.
    return out.map((x, i) => ({ ...x, levelsUp: i === 0 ? 0 : x.levelsUp }));
  }

  private visitKey(node: unknown, block: QueryBlock, clause: "group-by" | "order-by"): ReturnType<Builder["visitExpr"]> {
    const [t, n] = unwrap(node);
    const prev = this.bareKey;
    this.bareKey = t === "ColumnRef" ? n : null;
    try { return this.visitExpr(node, block, clause, undefined); } finally { this.bareKey = prev; }
  }

  private resolveColumn(n: Raw, block: QueryBlock, clause: ClauseKind) {
    const fields: unknown[] = n.fields ?? [];
    const at = this.loc(n);
    if (at === undefined) return;
    const k = this.tokAt(at);
    // Tokens of the reference: name (. name)* (. *)?
    let end = k + 1;
    for (let j = 1; j < fields.length; j++) if (this.isP(end, ".")) end += 2;
    const range = this.range(k, end);
    const names = fields.map((f) => (typeOf(f) === "A_Star" ? "*" : String(bodyOf(f).sval ?? "")));
    const column = names[names.length - 1];
    const qualifier = names.length >= 2 ? names[names.length - 2] : null;
    const res: ColumnRefResolution = { range, text: this.sql.slice(range.start, range.end), qualifier, column, blockId: block.id, clause, status: "unchecked" };
    const chain = this.scopeChain(block.id);
    if (qualifier) {
      for (const lvl of chain) {
        const rel = lvl.relations.find((r) => (r.alias ?? r.name) === qualifier);
        if (!rel) continue;
        if (rel.columns && column !== "*" && !rel.columns.some((c) => c.name === column)) res.status = "unknown-column";
        else res.status = rel.columns || column === "*" ? "resolved" : "unchecked";
        res.resolved = { scopeId: this.blocks[lvl.blockId].scopeId, relationAlias: rel.alias ?? rel.name, column, levelsUp: lvl.levelsUp, nullableSide: this.nullable(lvl.blockId, rel) };
        if (lvl.levelsUp > 0) this.addOuterRef(res, block.id, lvl.blockId, rel, "resolved");
        this.columnRefs.push(res);
        return;
      }
      res.status = "unknown-qualifier";
      this.columnRefs.push(res);
      return;
    }
    if (column === "*") { res.status = "resolved"; this.columnRefs.push(res); return; }
    const bare = this.bareKey === n && !qualifier;
    // ORDER BY: a bare name is an output column first, then an input column. Inside an expression it is an input column only.
    if (clause === "order-by" && bare) {
      const scope = this.scopes[block.scopeId];
      const alias = scope?.outputAliases.find((a) => a.name === column);
      if (alias) { res.status = "output-alias"; this.columnRefs.push(res); return; }
    }
    for (const lvl of chain) {
      // GROUP BY bare name: PostgreSQL tries local input columns, then output aliases, then outer levels (findTargetlistEntrySQL92).
      if (clause === "group-by" && bare && lvl.levelsUp > 0 && this.scopes[block.scopeId]?.outputAliases.some((a) => a.name === column)) {
        res.status = "output-alias";
        this.columnRefs.push(res);
        return;
      }
      const known = lvl.relations.filter((r) => r.columns);
      const hits = known.filter((r) => r.columns!.some((c) => c.name === column));
      const unknown = lvl.relations.some((r) => !r.columns);
      if (hits.length === 1 && !unknown) {
        res.status = "resolved";
        res.resolved = { scopeId: this.blocks[lvl.blockId].scopeId, relationAlias: hits[0].alias ?? hits[0].name, column, levelsUp: lvl.levelsUp, nullableSide: this.nullable(lvl.blockId, hits[0]) };
        if (lvl.levelsUp > 0) this.addOuterRef(res, block.id, lvl.blockId, hits[0], "resolved");
        this.columnRefs.push(res);
        return;
      }
      if (hits.length > 1) {
        res.status = "ambiguous";
        res.candidates = hits.map((h) => ({ relationAlias: h.alias ?? h.name, column }));
        this.columnRefs.push(res);
        return;
      }
      if (hits.length === 1 && unknown) {
        res.status = "unchecked";
        res.candidates = [{ relationAlias: hits[0].alias ?? hits[0].name, column }];
        this.columnRefs.push(res);
        return;
      }
      if (unknown) { this.columnRefs.push(res); return; } // cannot decide: columns unknown here
      // Not here and every relation is known: look outward (output aliases of GROUP BY handled by buildGroupBy).
    }
    const scope = this.scopes[block.scopeId];
    if (bare && scope?.outputAliases.some((a) => a.name === column) && (clause === "group-by" || clause === "order-by")) res.status = "output-alias";
    else res.status = chain.some((l) => l.relations.length) ? "unknown-column" : "unchecked";
    this.columnRefs.push(res);
  }

  private nullable(blockId: BlockId, rel: ScopeRelation): boolean {
    const item = this.blocks[blockId]?.fromItems[rel.fromItemIndex];
    if (!item) return false;
    const b = this.blocks[blockId];
    if (item.join?.type === "left" && false) return false;
    // The right side of a LEFT join, the left side of a RIGHT join, either side of a FULL join.
    for (const f of b.fromItems) {
      if (!f.join || f.groupId !== item.groupId) continue;
      if (f.join.type === "full") return true;
      if (f.join.type === "left" && f.index === item.index) return true;
      if (f.join.type === "right" && f.index > item.index) return true;
    }
    return false;
  }

  private addOuterRef(res: ColumnRefResolution, fromBlock: BlockId, providerBlock: BlockId, rel: ScopeRelation, certainty: OuterRef["certainty"]) {
    // Every query level between the reference and the provider depends on the outer row.
    let cur: BlockId | null = fromBlock;
    let lv = res.resolved!.levelsUp;
    while (cur && cur !== providerBlock) {
      const b: QueryBlock = this.blocks[cur];
      const inner = this.internal.get(cur);
      if (inner?.level !== false) {
        b.outerRefs.push({ ref: res, providerBlockId: providerBlock, providerAlias: rel.alias ?? rel.name, levelsUp: lv, certainty });
        lv--;
      }
      cur = b.parentId;
    }
  }

  private finishGraph() {
    // Correlation edges: provider → each block with outer refs (lateral: lateral-ref).
    for (const b of Object.values(this.blocks)) {
      const byProvider = new Map<BlockId, OuterRef[]>();
      for (const r of b.outerRefs) byProvider.set(r.providerBlockId, [...(byProvider.get(r.providerBlockId) ?? []), r]);
      for (const [p, refs] of byProvider) {
        const kind = b.kind === "lateral" && b.parentId === p ? "lateral-ref" : "correlation";
        this.edges.push({ id: `e${this.edges.length}`, kind, from: p, to: b.id, ranges: refs.map((r) => r.ref.range), refs });
        if (kind === "correlation" || kind === "lateral-ref") this.addFeature("subquery-correlated", b.id, b.outerRange);
      }
    }
    // Plain-language fallback messages for structure-only features.
    for (const f of this.features) {
      const lv = featureLevel(f.feature);
      if (lv === "full") continue;
      this.fallbacks.push({ reason: { code: "unsupported-feature", feature: f.feature, range: f.range }, scope: "block", ...(f.blockId ? { blockId: f.blockId } : {}), message: "" });
    }
  }

  private diag(message: string, range: SourceRange) {
    this.diagnostics.push({ severity: "info", source: "structure", message, range });
  }
}
