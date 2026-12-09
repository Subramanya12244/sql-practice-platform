# B interfaces: query structure, scope, registry, stages, explanation input

Owner: agent B. Status: stage-1 proposal, 2026-12-07. Every other agent builds on these types.
- Target file: `frontend/src/site/lib/sqlviz/types.ts`. It is pure TypeScript: no React, no DOM, no Monaco, no PGlite imports.
- Changes go through the coordinator.
- Evidence and rationale: `B_AUDIT.md`. A's request (`A_AUDIT.md` "Interface needed from B") and E's list (`E_AUDIT.md` §6) are reconciled here. Name mappings are given at the end.

## Conventions

- **Offsets.** Offsets are 0-based **UTF-16 code-unit** offsets into the exact text the learner wrote: the editor model text, or the SQL handed to `analyzeSql`. Ranges are half-open `[start, end)`. `sql.slice(r.start, r.end)` is always the learner's own text. Backends that report UTF-8 bytes (`libpg-query`) are converted in the adapter. Consumers never see bytes.
- **Text is sliced, never regenerated.** Every `text` field is `sql.slice(range)`. No `toSql`/deparse output is shown to the learner or executed (contract rule 3).
- **Unknown means `null`.** Columns, types and counts that cannot be determined are `null` with a reason. They are never guessed.
- **Three orders.** `textualIndex` is the order in the text. `logicalIndex` is the pedagogical logical order. The physical plan is never represented here; it belongs to C's EXPLAIN model.
- **Stable ids.** Block ids are path-based (see §2), so an edit inside one block does not rename blocks elsewhere. UI state (selected block, expanded nodes) can survive re-analysis.

```ts
// ───────────────────────────── §0 primitives ─────────────────────────────
export interface SourceRange { start: number; end: number }
/** A's name for the same thing. */
export type SqlRange = SourceRange;
export interface LineCol { line: number; column: number } // 1-based, from toLineCol(sql, offset)

/** A slice of the learner's text plus a structural key for equality (E's G-25 "same expression" checks). */
export interface ExprRef {
  range: SourceRange;
  text: string;
  /** Canonical form from the AST: lower-cased unquoted identifiers, no whitespace, literal values kept. Equal key = same expression. */
  key: string;
}

export type BlockId = string;
export type ScopeId = string;
export type StageId = string;
export type ParserBackendId = "libpg-query" | "pgsql-ast-parser";
```

## §1 Analysis entry points

```ts
export interface SchemaCatalog {
  /** Bumped when the dataset changes; part of the cache key. */
  version: string;
  tables: { name: string; schema?: string; columns: { name: string; type: string | null; nullable?: boolean }[] }[];
  /** Real foreign keys only (A-12 join suggestions, E nullable-side detection). */
  foreignKeys?: { table: string; columns: string[]; refTable: string; refColumns: string[] }[];
}

export interface AnalyzeOptions {
  schema?: SchemaCatalog;
  signal?: AbortSignal;
  /** Above these limits, the analysis returns a "too-complex" fallback rather than a partial tree. Defaults: 40 blocks, depth 8, 20,000 chars. */
  limits?: { maxBlocks?: number; maxDepth?: number; maxChars?: number };
  /** Force a backend (tests, or fallback when the wasm failed to load). */
  backend?: ParserBackendId;
}

export interface QueryAnalysis {
  schemaVersion: 1;
  sql: string;
  /** Cache key: hash(sql) + backend + schema.version. */
  key: string;
  backend: ParserBackendId;
  /**
   * ok: every construct is in the registry as supported.
   * partial: the tree is complete, but some blocks or clauses have fallbacks.
   * unsupported: parsed, but nothing can be visualised (e.g. not a query).
   * error: did not parse.
   */
  status: "ok" | "partial" | "unsupported" | "error";
  /** The one statement analysed; others are listed in `statements`. */
  statement: { range: SourceRange; kind: StatementKind } | null;
  statements: { range: SourceRange; kind: StatementKind }[];
  rootId: BlockId | null;
  blocks: Record<BlockId, QueryBlock>;
  /** Block ids in textual pre-order (by range.start). */
  textualOrder: BlockId[];
  graph: DependencyGraph;
  scopes: Record<ScopeId, Scope>;
  columnRefs: ColumnRefResolution[];
  features: SyntaxUse[];
  fallbacks: Fallback[];
  /** Functions whose value changes between runs (same list as sqlAst.volatileFunctions, detected on AST call nodes). */
  volatile: { name: string; range: SourceRange }[];
  diagnostics: Diagnostic[];
  tokens: Token[];
}

export type StatementKind = "select" | "values" | "setop" | "with" | "explain" | "table" | "dml" | "ddl" | "utility" | "unknown";

export interface Diagnostic {
  severity: "error" | "warning" | "info";
  /** syntax: from the parser. scope: unknown alias/column (only when a schema was given). */
  source: "syntax" | "scope";
  message: string;
  range: SourceRange;
}

export interface Token {
  range: SourceRange;
  kind: "keyword" | "identifier" | "quoted-identifier" | "string" | "number" | "operator" | "punct" | "comment" | "param" | "other";
  /** Lower-case keyword name for keywords (from the scanner, not a regex). */
  keyword?: string;
}

/** Async: may lazy-load the parser backend. Cached (LRU 32) by exact text + backend + schema version. Rejects with AbortError on signal. */
export declare function analyzeSql(sql: string, opts?: AnalyzeOptions): Promise<QueryAnalysis>;
/** Sync cache lookup; null when the text has not been analysed yet. */
export declare function peekAnalysis(sql: string, schemaVersion?: string): QueryAnalysis | null;
/** Starts loading the backend (call on editor focus or idle). Resolves to the backend actually available. */
export declare function preloadParser(): Promise<ParserBackendId>;
export declare function toLineCol(sql: string, offset: number): LineCol;
```

## §2 QueryBlock model

A **block** is one query expression that produces a relation: the main query, a CTE body, a subquery, a derived table, a LATERAL subquery, a set-operation node or branch, or the anchor or step of a recursive CTE.

**Id scheme.**
- `main` is the root. `cte:<name>` is a top-level CTE.
- Nested blocks are `<parentId>/<slot>:<n>`, where slot is one of `with`, `from`, `join`, `where`, `select`, `having`, `order`, `group`, `branch`, `anchor`, `step`, and `n` is the 0-based occurrence within that slot.
- Examples: `main/where:0`, `cte:b/from:1`, `cte:chain/anchor:0`, `cte:chain/step:0`, `main/from:0/with:cte:x`.

```ts
export type BlockKind =
  | "main"
  | "cte"
  | "subquery-scalar"    // (SELECT …) used as a value, in any clause
  | "subquery-in"        // x [NOT] IN (SELECT …), row-value IN included
  | "subquery-exists"    // [NOT] EXISTS (SELECT …)
  | "subquery-any"       // x op ANY|SOME|ALL (SELECT …)
  | "subquery-from"      // derived table in FROM / JOIN
  | "lateral"            // LATERAL derived table (may reference earlier FROM items)
  | "setop"              // a UNION/INTERSECT/EXCEPT node (inner node of the set-operation tree)
  | "setop-branch"       // a leaf input of a set operation
  | "recursive-anchor"   // non-recursive branch(es) of a WITH RECURSIVE CTE
  | "recursive-step";    // branch that references the CTE itself

export interface QueryBlock {
  id: BlockId;
  kind: BlockKind;
  parentId: BlockId | null;
  /** Direct children in textual order. */
  childIds: BlockId[];
  depth: number;
  /** CTE name, derived-table alias, or null. As written (quotes kept); `nameKey` is the PostgreSQL-folded form. */
  name: string | null;
  nameKey: string | null;
  /** The query text only (SELECT … / VALUES … / the set operation), without wrapping parentheses. */
  range: SourceRange;
  /**
   * The whole construct as written: `name AS (…)` for a CTE, `(…) AS t` for a derived table,
   * `NOT EXISTS (…)`, `x IN (…)`, `x > ALL (…)` for predicate subqueries.
   */
  outerRange: SourceRange;
  /** Where the block sits in its parent. */
  context: BlockContext;
  /** select | values | setop: what the block's own text is. */
  shape: "select" | "values" | "setop";

  /** Kind-specific facts. */
  predicate?: { negated: boolean; operator?: string; quantifier?: "any" | "some" | "all"; left?: ExprRef };
  cte?: CteInfo;
  setOp?: { op: "union" | "intersect" | "except"; all: boolean; keywordRange: SourceRange; leftId: BlockId; rightId: BlockId };
  recursive?: { cteId: BlockId; selfRefRanges: SourceRange[] };

  /** Logical clause list, ordered by logicalIndex (see §3). Empty for "setop" nodes except order-by/limit tails. */
  clauses: LogicalClause[];
  /** FROM items in textual order, joins included (see §3 FromItem). */
  fromItems: FromItem[];
  /** Base tables read directly by this block's own FROM (not by children). Folded names. */
  tablesRead: string[];
  /** CTE blocks read directly by this block's own FROM (or by a nested block that has no FROM of its own). */
  ctesRead: BlockId[];
  /** Column references that resolve to an enclosing block's relation (correlation). Empty = uncorrelated. */
  outerRefs: OuterRef[];
  /** Output columns, in order. null = cannot be determined (e.g. `*` over an unknown relation without a schema). */
  output: OutputColumn[] | null;
  scopeId: ScopeId;
  /** Registry verdict for this block (worst of its features). */
  support: SupportVerdict;
}

export interface BlockContext {
  /** Clause of the parent that contains this block; "with" for CTEs; "setop" for branches; "root" for main. */
  clause: ClauseKind | "with" | "setop" | "root";
  role: "root" | "cte-body" | "from-item" | "join-item" | "predicate" | "select-item" | "group-key" | "order-key" | "having" | "join-condition" | "branch" | "anchor" | "step" | "value";
  /** The smallest enclosing expression in the parent, e.g. `o.freight > (SELECT …)`; absent for from-items and CTEs. */
  hostExpr?: ExprRef;
}

export interface CteInfo {
  recursive: boolean;
  columnNames: string[] | null;
  columnNamesRange?: SourceRange;
  materialized: "default" | "materialized" | "not-materialized";
  /** Ordinal in the WITH list. */
  index: number;
  /** Blocks that read this CTE, with the clause the reference is in. Empty = unused (PostgreSQL never evaluates it). */
  usedBy: { blockId: BlockId; clause: ClauseKind; range: SourceRange }[];
  /** For recursive CTEs: the anchor and step blocks. */
  anchorIds?: BlockId[];
  stepIds?: BlockId[];
  /** SEARCH / CYCLE clause text, if written (registry: structure-only). */
  searchCycle?: ExprRef;
}

export interface OuterRef {
  ref: ColumnRefResolution;
  /** Block whose FROM item provides the column. */
  providerBlockId: BlockId;
  providerAlias: string;
  /** 1 = immediate parent scope (PostgreSQL varlevelsup). */
  levelsUp: number;
  /** How it was determined. "assumed-outer": the column was not found in the inner scope and a schema was missing, so it may be outer. */
  certainty: "resolved" | "ambiguous" | "assumed-outer";
}

export interface OutputColumn {
  /** Output name as PostgreSQL would name it (alias, column name, or function name; `?column?` kept as such). */
  name: string;
  expr: ExprRef | null;   // null for columns expanded from `*`
  kind: "column" | "star-expansion" | "aggregate" | "window" | "expression" | "literal" | "case" | "subquery";
  /** Where the column comes from, when it is a plain column. */
  origin?: { relationAlias: string; column: string; table?: string };
  type: string | null;    // from schema/catalog or literal; null when unknown
  aliasRange?: SourceRange;
}
```

## §3 Logical clauses, FROM items, expressions

```ts
export type ClauseKind =
  | "with" | "from" | "join" | "where" | "group-by" | "having" | "window" | "select"
  | "distinct" | "distinct-on" | "order-by" | "limit" | "offset" | "fetch" | "values" | "setop" | "locking";

/**
 * Pedagogical logical order used for logicalIndex (never presented as the physical plan):
 * with → from → join (each, textual order) → where → group-by → having → window → select → distinct|distinct-on
 * → setop (for set operations) → order-by → offset → limit|fetch → locking.
 */
export interface LogicalClause {
  kind: ClauseKind;
  blockId: BlockId;
  logicalIndex: number;
  textualIndex: number;
  /** Clause including its keyword (`WHERE …`, `LEFT JOIN … ON …`). Absent for implicit clauses (e.g. aggregation without GROUP BY). */
  range?: SourceRange;
  /** Clause body without the keyword. */
  bodyRange?: SourceRange;
  implicit: boolean;      // true for "aggregation without GROUP BY" (kind group-by) and default window frames
  /** Blocks nested inside this clause (subqueries), textual order. */
  subqueryIds: BlockId[];
  detail: ClauseDetail;
  support: SupportVerdict;
}

export type ClauseDetail =
  | { kind: "with"; recursive: boolean; cteIds: BlockId[] }
  | { kind: "from"; items: number[] }                                   // indexes into block.fromItems
  | { kind: "join"; item: number; join: JoinInfo }
  | { kind: "where" | "having"; predicate: ExprRef; conjuncts: Conjunct[]; aggregates: AggregateCall[] }
  | { kind: "group-by"; keys: ExprRef[]; grouping: "plain" | "rollup" | "cube" | "grouping-sets" | "implicit"; aggregates: AggregateCall[] }
  | { kind: "window"; calls: WindowCall[]; named: { name: string; spec: WindowSpec; range: SourceRange }[] }
  | { kind: "select"; items: SelectItem[] }
  | { kind: "distinct" }
  | { kind: "distinct-on"; keys: ExprRef[] }
  | { kind: "order-by"; keys: SortKey[] }
  | { kind: "limit" | "offset"; value: ExprRef; literal: number | null }
  | { kind: "fetch"; value: ExprRef | null; withTies: boolean }
  | { kind: "values"; rows: number; columns: number }
  | { kind: "setop"; op: "union" | "intersect" | "except"; all: boolean }
  | { kind: "locking"; mode: string };

export interface FromItem {
  index: number;
  alias: string;          // effective alias (table name when no alias)
  aliasRange?: SourceRange;
  /** Range of the item itself, bare alias included (normalised; see B_AUDIT "Source locations"). */
  range: SourceRange;
  source:
    | { kind: "table"; name: string; schema?: string; cteId?: BlockId }  // cteId set when the name resolves to a visible CTE
    | { kind: "derived"; blockId: BlockId; lateral: boolean }
    | { kind: "function"; call: ExprRef; lateral: boolean; withOrdinality: boolean }
    | { kind: "values"; blockId: BlockId };
  columnAliases?: string[];
  /** Join that attaches this item to the items before it; absent for the first item and for comma items. */
  join?: JoinInfo;
  /** True when this item follows a comma (implicit cross join). */
  comma: boolean;
  /** Parenthesised join groups: the items inside share a groupId. */
  groupId?: number;
}

export interface JoinInfo {
  type: "inner" | "left" | "right" | "full" | "cross";
  natural: boolean;
  lateral: boolean;
  /** Keyword text as written ("LEFT OUTER JOIN"), and its range. */
  keyword: string;
  keywordRange: SourceRange;
  condition:
    | { kind: "on"; expr: ExprRef; conjuncts: Conjunct[]; equiPairs: { left: ColumnRefResolution; right: ColumnRefResolution }[]; residual: boolean }
    | { kind: "using"; columns: string[]; range: SourceRange }
    | { kind: "natural" }
    | { kind: "none" };
  /** Aliases available on the left side at this join (all earlier items in the same group). */
  leftAliases: string[];
  rightAlias: string;
}

export interface Conjunct {
  expr: ExprRef;
  /** The predicate kind of a top-level AND part (OR trees stay one conjunct with kind "or"). */
  kind: "comparison" | "is-null" | "is-not-null" | "in-list" | "in-subquery" | "exists" | "any-all" | "between" | "like" | "is-distinct" | "boolean-column" | "or" | "not" | "other";
  negated: boolean;
  subqueryId?: BlockId;
  columnRefs: ColumnRefResolution[];
}

export interface SelectItem {
  index: number;
  expr: ExprRef;
  alias: string | null;
  aliasRange?: SourceRange;
  outputName: string;
  kind: OutputColumn["kind"] | "star";
  star?: { qualifier: string | null };
  aggregates: AggregateCall[];
  windows: WindowCall[];
  /** Calls whose argument contains a column (E's G-23 "function on a column"). */
  functions: { name: string; call: ExprRef }[];
  subqueryIds: BlockId[];
}

export interface AggregateCall {
  fn: string;             // lower-case
  call: ExprRef;
  args: ExprRef[];
  star: boolean;
  distinct: boolean;
  filter?: ExprRef;       // FILTER (WHERE …) predicate
  orderBy?: SortKey[];    // string_agg(… ORDER BY …) / WITHIN GROUP
  withinGroup: boolean;
}

export interface WindowSpec {
  /** Name of a referenced named window (`OVER w` or `OVER (w ORDER BY …)`). */
  baseName?: string;
  partitionBy: ExprRef[];
  orderBy: SortKey[];
  frame: FrameSpec;
  range?: SourceRange;    // text inside OVER ( … )
}

export interface WindowCall {
  fn: string;
  call: ExprRef;
  args: ExprRef[];
  filter?: ExprRef;
  spec: WindowSpec;
  /** True when an argument contains an aggregate (window over GROUP BY output). */
  overAggregate: boolean;
  /** Ranking functions (rank, dense_rank, row_number, ntile, percent_rank, cume_dist) ignore the frame. */
  frameSensitive: boolean;
}

export interface FrameSpec {
  /** explicit: written by the learner; default: PostgreSQL's default frame (RANGE UNBOUNDED PRECEDING AND CURRENT ROW with ORDER BY, whole partition without). */
  source: "explicit" | "default";
  mode: "rows" | "range" | "groups";
  start: FrameBound;
  end: FrameBound;
  exclude: "no-others" | "current-row" | "group" | "ties";
  range?: SourceRange;
}
export type FrameBound =
  | { kind: "unbounded-preceding" | "current-row" | "unbounded-following" }
  | { kind: "preceding" | "following"; offset: ExprRef };

export interface SortKey {
  expr: ExprRef;
  direction: "asc" | "desc";
  explicitDirection: boolean;
  nulls: "first" | "last";       // effective (PostgreSQL: NULLS LAST for ASC, FIRST for DESC by default)
  explicitNulls: boolean;
  /** When the key is an ordinal or an output alias: the select item it names. */
  selectItemIndex?: number;
  using?: string;                // ORDER BY x USING <
}
```

## §4 Dependency graph

**Edge direction:** `from` is the block that provides rows or values, and `to` is the block that consumes them. Data flows from → to.

```ts
export type DepEdgeKind =
  | "cte-ref"          // CTE → block that reads it in FROM/JOIN
  | "recursive-self"   // recursive CTE → its own step block
  | "subquery"         // subquery/derived/lateral block → parent (its result feeds the parent's clause)
  | "correlation"      // outer block → subquery (outer row values feed the subquery); one edge per (provider, consumer), refs listed
  | "lateral-ref"      // earlier FROM item's block (or the parent, for base tables) → lateral block
  | "setop-input";     // branch / inner setop → setop node

export interface DepEdge {
  id: string;
  kind: DepEdgeKind;
  from: BlockId;
  to: BlockId;
  /** Where the dependency is written (CTE reference, column refs, the subquery itself). */
  ranges: SourceRange[];
  /** For correlation and lateral-ref: the outer column refs. */
  refs?: OuterRef[];
  /** For subquery edges: the clause of `to` that hosts the subquery. */
  clause?: ClauseKind;
}

export interface DependencyGraph {
  nodes: BlockId[];
  edges: DepEdge[];
  /** CTEs in dependency order (dependencies first, then textual order); only CTEs reachable from main. */
  cteOrder: BlockId[];
  unusedCtes: BlockId[];
  correlated: BlockId[];     // blocks with outerRefs.length > 0
}
```

## §5 Scope resolution (A's completion, E's column facts, C's correlation)

```ts
export type RelationKind = "table" | "cte" | "derived" | "function" | "lateral" | "values";

export interface ScopeColumn {
  name: string;
  type: string | null;
  /** Plain column of a base table or CTE column traced to one. */
  origin?: { relation: string; column: string };
  /** Computed in the learner's SQL (expression, aggregate, window). */
  derived: boolean;
}

export interface ScopeRelation {
  kind: RelationKind;
  /** Table or CTE name as written; folded per PostgreSQL rules (unquoted lower-cased, quoted exact). */
  name: string;
  alias: string | null;
  /** Visible columns. null = cannot be determined; never guessed. */
  columns: ScopeColumn[] | null;
  columnsSource: "catalog" | "block-output" | "column-list" | "unknown";
  /** Where it is introduced (the FROM item). */
  range: SourceRange;
  blockId: BlockId;            // block whose FROM introduces it
  targetBlockId?: BlockId;     // CTE / derived / lateral block that produces it
  /** Visible to later LATERAL items only (true for every FROM item before a LATERAL). */
  fromItemIndex: number;
}

export interface Scope {
  id: ScopeId;
  blockId: BlockId;
  parentId: ScopeId | null;
  relations: ScopeRelation[];
  /** CTEs visible here: own WITH and enclosing WITHs, innermost first; a recursive CTE sees itself in its step. */
  ctes: { name: string; blockId: BlockId; columns: string[] | null; recursive: boolean; range: SourceRange }[];
  /** Output aliases of this block's SELECT list: usable in ORDER BY (and GROUP BY by PostgreSQL extension), not in WHERE/HAVING. */
  outputAliases: { name: string; itemIndex: number; range: SourceRange }[];
}

export interface ColumnRefResolution {
  range: SourceRange;
  text: string;
  qualifier: string | null;
  column: string;            // "*" for qualified stars
  blockId: BlockId;          // block where the reference is written
  clause: ClauseKind;
  status: "resolved" | "output-alias" | "ambiguous" | "unknown-column" | "unknown-qualifier" | "unchecked";
  /** "unchecked" when no schema was given and the relation's columns are unknown. */
  resolved?: { scopeId: ScopeId; relationAlias: string; column: string; levelsUp: number; nullableSide: boolean };
  candidates?: { relationAlias: string; column: string }[];
}

/** A's cursor scope (A_AUDIT "Interface needed from B"), kept as A asked. */
export interface CursorScope {
  clause: "select" | "from" | "join-on" | "where" | "group-by" | "having" | "order-by" | "window" | "with" | "values" | "other";
  blockId: BlockId | null;
  /** Relations visible at the cursor, innermost scope first, outer scopes after (correlated references). */
  visible: ScopeRelation[][];
  ctes: Scope["ctes"];
  /** Output aliases usable here (only in ORDER BY / GROUP BY positions). */
  outputAliases: Scope["outputAliases"];
  qualifier: { text: string; resolved: ScopeRelation | null } | null;
  confidence: "parsed" | "repaired" | "last-good" | "lexical";
}

/**
 * Sync and tolerant. If the backend is loaded, it tries the steps below in order; otherwise it goes straight to the lexical fallback (scanner only, confidence "lexical").
 * 1. The text with a placeholder identifier at `offset`.
 * 2. A repaired tail (close open parens, drop a dangling ON/AND/comma).
 * 3. The last good analysis of this model, with offsets shifted by the edit.
 * 4. A lexical fallback.
 */
export declare function scopeAt(sql: string, offset: number, schema?: SchemaCatalog): CursorScope;
/** Statement containing `offset` (run-statement-at-cursor, marker offsets). */
export declare function statementAt(sql: string, offset: number): SourceRange | null;
```

## §6 Supported-syntax registry and fallback reasons

The registry is the **single place** that decides what is visualised. The adapters detect features from AST node types, never from regex. Each detected feature becomes a `SyntaxUse` with a range.

```ts
export type SyntaxFeatureId =
  | "select" | "values" | "table-stmt"
  | "cte" | "cte-multiple" | "cte-chained" | "cte-recursive" | "cte-materialized" | "cte-nested" | "cte-search-cycle" | "cte-data-modifying"
  | "subquery-scalar" | "subquery-in" | "subquery-not-in" | "subquery-exists" | "subquery-not-exists" | "subquery-any-all" | "subquery-correlated" | "subquery-from" | "subquery-nested"
  | "lateral"
  | "join-inner" | "join-left" | "join-right" | "join-full" | "join-cross" | "join-comma" | "join-natural" | "join-using" | "join-self" | "join-multi-condition" | "join-parenthesised"
  | "where" | "group-by" | "group-by-implicit" | "grouping-sets" | "rollup" | "cube" | "having"
  | "aggregate" | "aggregate-distinct" | "aggregate-filter" | "aggregate-ordered" | "within-group"
  | "case" | "case-nested" | "cast"
  | "window" | "window-partition" | "window-order" | "window-frame" | "window-frame-exclude" | "window-named" | "window-over-aggregate"
  | "distinct" | "distinct-on"
  | "union" | "union-all" | "intersect" | "except" | "setop-mixed" | "setop-parenthesised" | "setop-tail"
  | "order-by" | "limit" | "offset" | "fetch" | "fetch-with-ties" | "locking"
  | "set-returning-function" | "volatile-function";

export type SupportLevel =
  | "full"            // structure + executed/derived stages
  | "structure-only"  // block tree, clauses and highlight; stages for it are illustrative
  | "explain-only"    // shown only in the plan view / explanation; no stage
  | "unsupported";    // fallback message

export interface SyntaxFeature {
  id: SyntaxFeatureId;
  label: string;                  // learner-facing name, e.g. "Window frame (ROWS BETWEEN …)"
  level: SupportLevel;
  /** Best label a stage for this feature can carry (C decides per stage, never better than this). */
  stageLabel: StageLabel | "none";
  /** Backends that can detect it. A feature absent from the active backend's list yields "parser-unavailable" (pgsql-ast-parser fallback). */
  backends: ParserBackendId[];
  note?: string;
}

export interface SyntaxUse { feature: SyntaxFeatureId; blockId: BlockId; range: SourceRange }

export interface SupportVerdict {
  level: SupportLevel;
  /** Features that lowered the level, with reasons. */
  reasons: Fallback[];
}

export type FallbackReason =
  | { code: "empty" }
  | { code: "parse-error"; message: string; range?: SourceRange }
  | { code: "multi-statement"; count: number }
  | { code: "not-a-query"; statementKind: StatementKind }
  | { code: "unsupported-feature"; feature: SyntaxFeatureId; range: SourceRange }
  | { code: "parser-unavailable"; feature?: SyntaxFeatureId; backend: ParserBackendId; detail: string }
  | { code: "volatile-function"; names: string[] }
  | { code: "data-modifying"; range: SourceRange }
  | { code: "too-complex"; limit: "blocks" | "depth" | "chars"; value: number; max: number }
  | { code: "unresolved-reference"; ref: string; range: SourceRange }
  | { code: "cancelled" };

export interface Fallback {
  reason: FallbackReason;
  scope: "query" | "block" | "clause";
  blockId?: BlockId;
  clause?: ClauseKind;
  /** Plain, learner-facing sentence (no jargon codes); E may reword from `reason`. */
  message: string;
}

export declare const SYNTAX_REGISTRY: Readonly<Record<SyntaxFeatureId, SyntaxFeature>>;
```

Initial levels proposed by B. C confirms `stageLabel` per feature in stage 2.
- **full:**
  - select and CTEs: `select`, `cte*` (except materialized and nested, which are structure-only);
  - subqueries: every `subquery-*`; the correlated ones are executed per sampled outer row by C;
  - every join except `join-parenthesised`;
  - grouping: `where`, `group-by`, `having`, aggregates, `case`, `cast`;
  - windows: every `window*`;
  - `distinct` and `distinct-on`;
  - set operations;
  - `order-by`, `limit`, `offset`, `fetch`.
- **structure-only:** `grouping-sets`, `rollup`, `cube` (B-16), `cte-materialized`, `cte-search-cycle`, `join-parenthesised`, `fetch-with-ties`, `set-returning-function`, `locking`.
- **unsupported:** `cte-data-modifying`, and anything that is not a query.
- **volatile-function:** `structure-only`. Stages are illustrative, as today: `visualize.ts:124-130`.

## §7 ExecutionStage model (shared with C)

B produces the **stage skeleton** from blocks and clauses: ids, block, clause, inputs, output, range and the *proposed* execution. C owns the SQL text, the equivalence proof, execution and results. C may downgrade a label, never upgrade it beyond the registry's `stageLabel`.

```ts
export type StageLabel = "executed" | "derived" | "illustrative";
/**
 * executed:     `exec.sql` was run in PGlite (read-only, rolled back, capped); its rows ARE this stage's output.
 *               Requires an equivalence rule when exec.sql is not the block's own text.
 * derived:      computed in JS from other executed stages' rows (e.g. rows removed by WHERE = input minus kept, by identity).
 * illustrative: no data claim; structure and text only (unsupported, volatile, or not provably equivalent).
 */

export type StageStep =
  | ClauseKind                 // a logical clause of a block
  | "block-result"             // the relation a block produces (CTE result, subquery result, branch result)
  | "subquery-eval"            // a (correlated) subquery evaluated for sampled outer rows
  | "recursive-iteration"      // one iteration of a recursive CTE (iteration index set)
  | "final";                   // the learner's exact query, run once

export type StageInput =
  | { kind: "stage"; stageId: StageId }
  | { kind: "table"; name: string }
  | { kind: "outer-row"; blockId: BlockId; columns: string[] };

export type StageExec =
  | { mode: "sql"; sql: string; equivalence: EquivalenceRef | null }   // null only when sql === the block's/learner's own text
  | { mode: "derived"; from: StageId[]; derivation: string }           // derivation id, e.g. "where-removed-by-identity"
  | { mode: "none"; reason: Fallback };

export interface EquivalenceRef {
  /** Id of a proof C writes down (C_AUDIT), e.g. "prefix-from-where", "cte-select-star", "branch-standalone". */
  ruleId: string;
  note: string;
}

export interface ExecutionStage {
  id: StageId;                 // `${blockId}#${step}${n ? ":" + n : ""}`, e.g. "main#where", "cte:chain#recursive-iteration:2"
  blockId: BlockId;
  step: StageStep;
  /** The clause this stage teaches, when step is a ClauseKind or a clause-scoped step. */
  clause?: ClauseKind;
  order: { logical: number; textual: number };   // never physical
  inputs: StageInput[];
  /** Relation id this stage produces; consumers (other stages, the block result) refer to it. */
  outputRef: string;
  exec: StageExec;
  label: StageLabel;
  /** Highlight in the editor. */
  range?: SourceRange;
  /** Correlated subquery: which outer stage provides rows, and how many outer rows are sampled. */
  perOuterRow?: { outerStageId: StageId; sample: number };
  iteration?: number;
  /** Short rail title, e.g. "WHERE", "CTE chain", "EXISTS subquery". Wording of explanations is E's. */
  title: string;
  caps: { rows: number; timeoutMs: number };
}

/** C fills this; D renders it; E reads its metadata. */
export interface StageResult {
  stageId: StageId;
  status: "ok" | "error" | "skipped" | "cancelled" | "capped";
  columns: { name: string; type: string | null }[];
  rows: unknown[][];            // capped sample
  rowCount: { value: number; exact: boolean } | null;
  truncated: boolean;
  elapsedMs?: number;           // measured wall time in the worker; never a plan cost
  error?: { message: string; position?: number };
}

/** B builds the skeleton; C completes `exec`/`label`. */
export declare function stageSkeleton(analysis: QueryAnalysis): ExecutionStage[];
```

## §8 Explanation input (for E)

E's `ExplainInput` (E_AUDIT §4.1) takes `blocks: BlockModel`. B's `BlockModel` is the `QueryAnalysis` subset below. Every field in E's §6 "From B" list maps to a field here.

```ts
export type BlockModel = Pick<QueryAnalysis,
  "sql" | "status" | "rootId" | "blocks" | "textualOrder" | "graph" | "scopes" | "columnRefs" | "features" | "fallbacks" | "volatile">;

export interface ExplanationInput {
  sql: string;
  blocks: BlockModel;
  stages: ExecutionStage[];
  /** Absent = parse-only; every item's basis is then "parsed". */
  results?: Record<StageId, Omit<StageResult, "rows"> & { sample?: unknown[][] }>;
  /** From C's EXPLAIN model; `analyze` true only for verified read-only EXPLAIN ANALYZE. */
  plan?: { analyze: boolean; nodes: { type: string; relation?: string; estimatedRows: number; actualRows?: number; loops?: number; subplanOf?: string }[] };
  focus?: { blockId?: BlockId; stageId?: StageId };
}
```

## Name mapping to other agents' drafts

| Other draft | B name | Note |
|---|---|---|
| A `SqlRange` | `SourceRange` (`SqlRange` alias exported) | identical shape |
| A `ScopeRelation`, `ScopeColumn`, `CursorScope`, `RelationKind` | same names (§5) | B adds `columnsSource`, `blockId`, `targetBlockId`, `fromItemIndex`, `outputAliases`; `"values"` added to `RelationKind` |
| A `ClauseKind` (cursor) | `CursorScope["clause"]` | B's `ClauseKind` is the logical-clause list; A's cursor clause set is kept verbatim on `CursorScope` |
| A `analyzeSql(text): SqlAnalysis` (sync) | `analyzeSql(): Promise<QueryAnalysis>` + `peekAnalysis()` sync | the wasm backend loads asynchronously once. `QueryAnalysis.statements`, `.diagnostics` cover `SqlAnalysis.statements` / `.errors` |
| A `scopeAt`, `statementAt` | same (§5) | |
| E `BlockModel` | `BlockModel` (§8) | |
| E block kinds `subquery`, `derived` | `subquery-scalar \| -in \| -exists \| -any`, `subquery-from` | the form is in `kind` and `predicate` (negated, quantifier) |
| E `dependsOn` / `usedBy` | `graph.edges` (kind `cte-ref`) / `cte.usedBy` | |
| E "support-registry verdict per construct with reason" | `QueryBlock.support`, `LogicalClause.support`, `features`, `fallbacks` | |
| E conjuncts, join equi-key pairs, residual flag | `Conjunct`, `JoinInfo.condition.equiPairs` / `.residual` | |
| E structural equality helper | `ExprRef.key` | |
| Coordinator kinds `in / exists / from` | `subquery-in / subquery-exists / subquery-from` | plus `subquery-any` (ANY/ALL/SOME) and `setop` (inner node) |
| Coordinator "SQL to execute or derived" | `StageExec` union (`sql` / `derived` / `none`) | |
