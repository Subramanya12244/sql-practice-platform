/**
 * Shared types of the SQL editor and visualizer upgrade (docs/sqlviz-audit/B_INTERFACES.md). Owner: agent B.
 * Other agents code against these types; changes go through the coordinator. Pure TypeScript: no React, DOM, Monaco or PGlite.
 *
 * Conventions
 * - Offsets are 0-based UTF-16 code-unit offsets into the exact text given to analyzeSql (the editor model text). Ranges are [start, end).
 *   `sql.slice(r.start, r.end)` is always the learner's own text. Backends that report UTF-8 bytes are converted in the adapter.
 * - Every `text` field is sliced from the source, never regenerated (no deparse output is shown or executed).
 * - Unknown is `null` (with a reason where useful); nothing is guessed.
 * - Three orders are kept apart: textualIndex (text order), logicalIndex (pedagogical logical order). The physical plan is not here.
 * - Block ids are path based (see QueryBlock.id), so an edit inside one block does not rename blocks elsewhere.
 */

/* ───────────────────────────── §0 primitives ───────────────────────────── */

export interface SourceRange {
  start: number;
  end: number;
}
/** A's name for the same thing. */
export type SqlRange = SourceRange;
/** 1-based line and column (from toLineCol). */
export interface LineCol {
  line: number;
  column: number;
}

/** A slice of the learner's text plus a structural key for equality checks. */
export interface ExprRef {
  range: SourceRange;
  text: string;
  /** Canonical form: whitespace removed, unquoted identifiers and keywords lower-cased, string literals kept as written. Equal key = same expression. */
  key: string;
}

export type BlockId = string;
export type ScopeId = string;
export type StageId = string;
export type ParserBackendId = "libpg-query" | "pgsql-ast-parser";

/**
 * Where a displayed fact comes from. Every stage and explanation item carries one.
 * - executed: rows/counts from running SQL in PGlite.
 * - derived: computed in JS from executed rows.
 * - illustrative: no data claim (structure or text only).
 * - plan: from PostgreSQL EXPLAIN (estimates) or EXPLAIN ANALYZE (actuals; say which).
 * - parsed: read from the query text by the parser (no execution).
 * - authored: written by a person (question pitfalls, notes).
 */
export type SourceLabel = "executed" | "derived" | "illustrative" | "plan" | "parsed" | "authored";
/** Labels an execution stage can carry. C may downgrade a stage label but never upgrade it. */
export type StageLabel = Extract<SourceLabel, "executed" | "derived" | "illustrative">;

/* ───────────────────────────── §1 analysis ───────────────────────────── */

export interface SchemaCatalog {
  /** Bumped when the dataset changes; part of the cache key. */
  version: string;
  tables: { name: string; schema?: string; columns: { name: string; type: string | null; nullable?: boolean }[] }[];
  /** Real foreign keys only. */
  foreignKeys?: { table: string; columns: string[]; refTable: string; refColumns: string[] }[];
}

export interface AnalyzeOptions {
  schema?: SchemaCatalog;
  signal?: AbortSignal;
  /** Above these limits the analysis returns a "too-complex" fallback. Defaults: 60 blocks, depth 10, 40,000 chars. */
  limits?: { maxBlocks?: number; maxDepth?: number; maxChars?: number };
  /** Force a backend (tests, or the fallback when the wasm failed to load). */
  backend?: ParserBackendId;
}

export type StatementKind = "select" | "values" | "setop" | "with" | "explain" | "table" | "dml" | "ddl" | "utility" | "unknown";

/** Read-only verdict for the safety policies (viz execution, EXPLAIN ANALYZE). Decided from the parse tree, never from regex. */
export interface ReadOnlyVerdict {
  readOnly: boolean;
  reasons: { code: "dml" | "ddl" | "utility" | "data-modifying-cte" | "locking" | "select-into" | "volatile-function" | "multi-statement" | "parse-error"; detail: string; range?: SourceRange }[];
}

export interface StatementInfo {
  range: SourceRange;
  kind: StatementKind;
  readOnly: ReadOnlyVerdict;
}

export interface Diagnostic {
  severity: "error" | "warning" | "info";
  /** syntax: from the parser. scope: unknown alias/column (only with a schema). structure: limited analysis (fallback backend, limits). */
  source: "syntax" | "scope" | "structure";
  code?: string;
  message: string;
  range: SourceRange;
}

export interface Token {
  range: SourceRange;
  kind: "keyword" | "identifier" | "quoted-identifier" | "string" | "number" | "operator" | "punct" | "comment" | "param" | "other";
  /** Lower-case keyword (from the scanner). */
  keyword?: string;
}

export interface QueryAnalysis {
  schemaVersion: 1;
  sql: string;
  /** Cache key: sql + backend + schema.version. */
  key: string;
  backend: ParserBackendId;
  /**
   * ok: every construct is supported. partial: the tree is complete but some blocks/clauses have fallbacks.
   * limited: the fallback parser was used; structure may be incomplete (see diagnostics).
   * unsupported: parsed but nothing can be visualised (e.g. not a query). error: did not parse.
   */
  status: "ok" | "partial" | "limited" | "unsupported" | "error";
  /** The statement analysed (the only one, or the first). */
  statement: StatementInfo | null;
  statements: StatementInfo[];
  rootId: BlockId | null;
  blocks: Record<BlockId, QueryBlock>;
  /** Block ids in textual pre-order (by range.start). */
  textualOrder: BlockId[];
  graph: DependencyGraph;
  scopes: Record<ScopeId, Scope>;
  columnRefs: ColumnRefResolution[];
  features: SyntaxUse[];
  fallbacks: Fallback[];
  /** Functions whose value changes between runs, detected on call nodes. */
  volatile: { name: string; range: SourceRange }[];
  diagnostics: Diagnostic[];
  tokens: Token[];
}

/* ───────────────────────────── §2 blocks ───────────────────────────── */

export type BlockKind =
  | "main"
  | "cte"
  | "subquery-scalar" // (SELECT …) used as a value
  | "subquery-in" // x [NOT] IN (SELECT …)
  | "subquery-exists" // [NOT] EXISTS (SELECT …)
  | "subquery-any" // x op ANY|SOME|ALL (SELECT …)
  | "subquery-from" // derived table in FROM / JOIN
  | "lateral" // LATERAL derived table
  | "setop" // a UNION/INTERSECT/EXCEPT node
  | "setop-branch" // a leaf input of a set operation
  | "recursive-anchor" // non-recursive branch of a WITH RECURSIVE CTE
  | "recursive-step"; // branch that references the CTE itself

/**
 * Id scheme: `main` is the root; `cte:<name>` is a top-level CTE; nested blocks are `<parentId>/<slot>:<n>` where slot is
 * with | from | join | where | select | having | order | group | branch | anchor | step | on | value, and n is the 0-based occurrence
 * within that slot (for `with`, n is the CTE name). Examples: `main/where:0`, `cte:b/from:1`, `cte:chain/anchor:0`.
 */
export interface QueryBlock {
  id: BlockId;
  kind: BlockKind;
  parentId: BlockId | null;
  /** Direct children in textual order. */
  childIds: BlockId[];
  depth: number;
  /** CTE name or derived-table alias as written; nameKey is the PostgreSQL-folded form. */
  name: string | null;
  nameKey: string | null;
  /** The query text only, without wrapping parentheses. */
  range: SourceRange;
  /** The whole construct: `name AS (…)`, `(…) AS t`, `NOT EXISTS (…)`, `x IN (…)`, `x > ALL (…)`. */
  outerRange: SourceRange;
  context: BlockContext;
  shape: "select" | "values" | "setop";

  predicate?: { negated: boolean; operator?: string; quantifier?: "any" | "some" | "all"; left?: ExprRef };
  cte?: CteInfo;
  setOp?: { op: "union" | "intersect" | "except"; all: boolean; keywordRange?: SourceRange; leftId: BlockId; rightId: BlockId };
  recursive?: { cteId: BlockId; selfRefRanges: SourceRange[] };

  /** Logical clause list ordered by logicalIndex. */
  clauses: LogicalClause[];
  /** FROM items in textual order (joins included). */
  fromItems: FromItem[];
  /** Base tables read directly by this block's own FROM. Folded names. */
  tablesRead: string[];
  /** CTE blocks read directly by this block's own FROM. */
  ctesRead: BlockId[];
  /** Column references resolving to an enclosing block's relation (correlation). Empty = uncorrelated. */
  outerRefs: OuterRef[];
  /** Output columns in order. null = unknown (e.g. `*` over an unknown relation without a schema). */
  output: OutputColumn[] | null;
  scopeId: ScopeId;
  /** Registry verdict for this block (worst of its features). */
  support: SupportVerdict;
}

export interface BlockContext {
  clause: ClauseKind | "with" | "setop" | "root";
  role: "root" | "cte-body" | "from-item" | "join-item" | "predicate" | "select-item" | "group-key" | "order-key" | "having" | "join-condition" | "branch" | "anchor" | "step" | "value";
  /** The smallest enclosing expression in the parent, e.g. `o.freight > (SELECT …)`. */
  hostExpr?: ExprRef;
}

export interface CteInfo {
  recursive: boolean;
  columnNames: string[] | null;
  materialized: "default" | "materialized" | "not-materialized";
  index: number;
  /** Blocks that read this CTE. Empty = unused (PostgreSQL never evaluates it). */
  usedBy: { blockId: BlockId; clause: ClauseKind; range: SourceRange }[];
  anchorIds?: BlockId[];
  stepIds?: BlockId[];
  /** True when the body is INSERT/UPDATE/DELETE/MERGE. */
  dataModifying: boolean;
}

export interface OuterRef {
  ref: ColumnRefResolution;
  providerBlockId: BlockId;
  providerAlias: string;
  /** 1 = immediate parent scope (PostgreSQL varlevelsup). */
  levelsUp: number;
  /** assumed-outer: not found inside and columns unknown, but the qualifier names an outer relation only. */
  certainty: "resolved" | "ambiguous" | "assumed-outer";
}

export interface OutputColumn {
  name: string;
  expr: ExprRef | null;
  kind: "column" | "star-expansion" | "aggregate" | "window" | "expression" | "literal" | "case" | "subquery";
  origin?: { relationAlias: string; column: string; table?: string };
  type: string | null;
  aliasRange?: SourceRange;
}

/* ───────────────────────────── §3 clauses ───────────────────────────── */

export type ClauseKind =
  | "with" | "from" | "join" | "where" | "group-by" | "having" | "window" | "select"
  | "distinct" | "distinct-on" | "order-by" | "limit" | "offset" | "fetch" | "values" | "setop" | "locking";

/**
 * Pedagogical logical order (never presented as the physical plan):
 * with, from, join (textual order), where, group-by, having, window, select, distinct | distinct-on, setop, order-by, offset, limit | fetch, locking.
 */
export const LOGICAL_ORDER: readonly ClauseKind[] = ["with", "from", "join", "where", "group-by", "having", "window", "select", "distinct", "distinct-on", "values", "setop", "order-by", "offset", "limit", "fetch", "locking"];

export interface LogicalClause {
  kind: ClauseKind;
  blockId: BlockId;
  logicalIndex: number;
  textualIndex: number;
  /** Clause including its keyword. Absent for implicit clauses. */
  range?: SourceRange;
  /** Body without the keyword. */
  bodyRange?: SourceRange;
  /** True for aggregation without GROUP BY (kind group-by). */
  implicit: boolean;
  subqueryIds: BlockId[];
  detail: ClauseDetail;
  support: SupportVerdict;
}

export type ClauseDetail =
  | { kind: "with"; recursive: boolean; cteIds: BlockId[] }
  | { kind: "from"; items: number[] }
  | { kind: "join"; item: number; join: JoinInfo }
  | { kind: "where" | "having"; predicate: ExprRef; conjuncts: Conjunct[]; aggregates: AggregateCall[] }
  | { kind: "group-by"; keys: GroupKey[]; grouping: "plain" | "rollup" | "cube" | "grouping-sets" | "implicit"; aggregates: AggregateCall[] }
  | { kind: "window"; calls: WindowCall[]; named: { name: string; spec: WindowSpec; range: SourceRange }[] }
  | { kind: "select"; items: SelectItem[] }
  | { kind: "distinct" }
  | { kind: "distinct-on"; keys: ExprRef[] }
  | { kind: "order-by"; keys: SortKey[] }
  | { kind: "limit" | "offset"; value: ExprRef | null; literal: number | null }
  | { kind: "fetch"; value: ExprRef | null; withTies: boolean }
  | { kind: "values"; rows: number; columns: number }
  | { kind: "setop"; op: "union" | "intersect" | "except"; all: boolean }
  | { kind: "locking"; mode: string };

export interface GroupKey {
  expr: ExprRef;
  /**
   * The expression PostgreSQL groups by, when it is certain. ordinal (`GROUP BY 1`) and alias: the select item's expression;
   * input: a bare name that is an input column (PostgreSQL prefers it over an output alias of the same name), resolvedExpr = expr.
   * Absent when it cannot be proven (input columns unknown, or the name is ambiguous between input relations).
   */
  selectItemIndex?: number;
  resolvedExpr?: ExprRef;
  via?: "ordinal" | "alias" | "input";
  /**
   * A bare name that matches an output alias while the input columns are unknown (no schema). PostgreSQL uses the alias only
   * when no input column has that name, i.e. exactly when the key run as written fails with "column … does not exist".
   */
  aliasCandidate?: { selectItemIndex: number; expr: ExprRef };
}

export interface FromItem {
  index: number;
  /** Effective alias (table name when no alias). */
  alias: string;
  aliasRange?: SourceRange;
  /** The item itself, bare alias included. */
  range: SourceRange;
  source:
    | { kind: "table"; name: string; schema?: string; cteId?: BlockId }
    | { kind: "derived"; blockId: BlockId; lateral: boolean }
    | { kind: "function"; call: ExprRef; lateral: boolean; withOrdinality: boolean }
    | { kind: "values"; blockId: BlockId };
  columnAliases?: string[];
  /** Join attaching this item to the items before it; absent for the first item and comma items. */
  join?: JoinInfo;
  /** True when this item follows a comma (implicit cross join). */
  comma: boolean;
  /** Items inside one parenthesised join group share a groupId. */
  groupId?: number;
}

export interface JoinInfo {
  type: "inner" | "left" | "right" | "full" | "cross";
  natural: boolean;
  lateral: boolean;
  /** Keyword as written ("LEFT OUTER JOIN") and its range, when found. */
  keyword: string;
  keywordRange?: SourceRange;
  /** Whole join clause range: keyword through the end of the condition. */
  range?: SourceRange;
  condition:
    | { kind: "on"; expr: ExprRef; conjuncts: Conjunct[]; equiPairs: { left: ColumnRefResolution; right: ColumnRefResolution }[]; residual: boolean }
    | { kind: "using"; columns: string[]; range?: SourceRange }
    | { kind: "natural" }
    | { kind: "none" };
  leftAliases: string[];
  rightAlias: string;
}

export interface Conjunct {
  expr: ExprRef;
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
  /** Item range including the alias. */
  range: SourceRange;
  outputName: string;
  kind: OutputColumn["kind"] | "star";
  star?: { qualifier: string | null };
  aggregates: AggregateCall[];
  windows: WindowCall[];
  /** Calls whose argument contains a column. */
  functions: { name: string; call: ExprRef }[];
  subqueryIds: BlockId[];
}

export interface AggregateCall {
  fn: string;
  call: ExprRef;
  args: ExprRef[];
  star: boolean;
  distinct: boolean;
  filter?: ExprRef;
  orderBy?: SortKey[];
  withinGroup: boolean;
}

export interface WindowSpec {
  /** Referenced named window (`OVER w`, or `OVER (w ORDER BY …)`). */
  baseName?: string;
  partitionBy: ExprRef[];
  orderBy: SortKey[];
  frame: FrameSpec;
  /** Text inside OVER ( … ), or the WINDOW definition's parentheses. */
  range?: SourceRange;
}

export interface WindowCall {
  fn: string;
  call: ExprRef;
  args: ExprRef[];
  filter?: ExprRef;
  /** The effective spec (named window merged in). */
  spec: WindowSpec;
  overAggregate: boolean;
  /** Ranking functions ignore the frame. */
  frameSensitive: boolean;
}

export interface FrameSpec {
  /** default: PostgreSQL's default frame (RANGE UNBOUNDED PRECEDING AND CURRENT ROW with ORDER BY, the whole partition without). */
  source: "explicit" | "default";
  mode: "rows" | "range" | "groups";
  start: FrameBound;
  end: FrameBound;
  exclude: "no-others" | "current-row" | "group" | "ties";
  range?: SourceRange;
}
export type FrameBound =
  | { kind: "unbounded-preceding" | "current-row" | "unbounded-following" }
  | { kind: "preceding" | "following"; offset: ExprRef | null };

export interface SortKey {
  expr: ExprRef;
  direction: "asc" | "desc";
  explicitDirection: boolean;
  /** Effective (PostgreSQL default: NULLS LAST for ASC, FIRST for DESC). */
  nulls: "first" | "last";
  explicitNulls: boolean;
  /** When the key is an ordinal or an output alias: the select item it names. */
  selectItemIndex?: number;
  using?: string;
}

/* ───────────────────────────── §4 dependency graph ───────────────────────────── */

/** Edge direction: `from` provides rows or values, `to` consumes them. */
export type DepEdgeKind =
  | "cte-ref" // CTE → block that reads it
  | "recursive-self" // recursive CTE → its own step block
  | "subquery" // subquery/derived/lateral block → parent
  | "correlation" // outer block → subquery (outer row values feed it)
  | "lateral-ref" // block providing an earlier FROM item → lateral block
  | "setop-input"; // branch / inner setop → setop node

export interface DepEdge {
  id: string;
  kind: DepEdgeKind;
  from: BlockId;
  to: BlockId;
  ranges: SourceRange[];
  refs?: OuterRef[];
  clause?: ClauseKind;
}

export interface DependencyGraph {
  nodes: BlockId[];
  edges: DepEdge[];
  /** CTEs in dependency order (dependencies first, then textual order); only CTEs reachable from main. */
  cteOrder: BlockId[];
  unusedCtes: BlockId[];
  correlated: BlockId[];
}

/* ───────────────────────────── §5 scope ───────────────────────────── */

export type RelationKind = "table" | "cte" | "derived" | "function" | "lateral" | "values";

export interface ScopeColumn {
  name: string;
  type: string | null;
  origin?: { relation: string; column: string };
  /** Computed in the learner's SQL. */
  derived: boolean;
}

export interface ScopeRelation {
  kind: RelationKind;
  /** Table or CTE name, folded (unquoted lower-cased, quoted exact). */
  name: string;
  alias: string | null;
  /** null = cannot be determined; never guessed. */
  columns: ScopeColumn[] | null;
  columnsSource: "catalog" | "block-output" | "column-list" | "unknown";
  range: SourceRange;
  blockId: BlockId;
  targetBlockId?: BlockId;
  fromItemIndex: number;
}

export interface Scope {
  id: ScopeId;
  blockId: BlockId;
  parentId: ScopeId | null;
  relations: ScopeRelation[];
  /** CTEs visible here, innermost first; a recursive CTE sees itself. */
  ctes: { name: string; blockId: BlockId; columns: string[] | null; recursive: boolean; range: SourceRange }[];
  /** Output aliases of this block's SELECT list (usable in ORDER BY / GROUP BY, not WHERE/HAVING). */
  outputAliases: { name: string; itemIndex: number; range: SourceRange }[];
}

export interface ColumnRefResolution {
  range: SourceRange;
  text: string;
  qualifier: string | null;
  column: string;
  blockId: BlockId;
  clause: ClauseKind;
  /** unchecked: columns of the candidate relations are unknown (no schema). */
  status: "resolved" | "output-alias" | "ambiguous" | "unknown-column" | "unknown-qualifier" | "unchecked";
  resolved?: { scopeId: ScopeId; relationAlias: string; column: string; levelsUp: number; nullableSide: boolean };
  candidates?: { relationAlias: string; column: string }[];
}

export interface CursorScope {
  clause: "select" | "from" | "join-on" | "where" | "group-by" | "having" | "order-by" | "window" | "with" | "values" | "other";
  blockId: BlockId | null;
  /** Relations visible at the cursor, innermost scope first, outer scopes after. */
  visible: ScopeRelation[][];
  ctes: Scope["ctes"];
  outputAliases: Scope["outputAliases"];
  qualifier: { text: string; resolved: ScopeRelation | null } | null;
  confidence: "parsed" | "repaired" | "last-good" | "lexical";
}

/* ───────────────────────────── §6 registry ───────────────────────────── */

export type SyntaxFeatureId =
  | "select" | "values" | "table-stmt"
  | "cte" | "cte-multiple" | "cte-chained" | "cte-recursive" | "cte-materialized" | "cte-nested" | "cte-search-cycle" | "cte-data-modifying"
  | "subquery-scalar" | "subquery-in" | "subquery-not-in" | "subquery-exists" | "subquery-not-exists" | "subquery-any-all" | "subquery-correlated" | "subquery-from" | "subquery-nested"
  | "lateral"
  | "join-inner" | "join-left" | "join-right" | "join-full" | "join-cross" | "join-comma" | "join-natural" | "join-using" | "join-self" | "join-multi-condition" | "join-parenthesised"
  | "where" | "group-by" | "group-by-implicit" | "group-by-ordinal" | "group-by-alias" | "grouping-sets" | "rollup" | "cube" | "having"
  | "aggregate" | "aggregate-distinct" | "aggregate-filter" | "aggregate-ordered" | "within-group"
  | "case" | "case-nested" | "cast"
  | "window" | "window-partition" | "window-order" | "window-frame" | "window-frame-exclude" | "window-named"
  | "distinct" | "distinct-on"
  | "union" | "union-all" | "intersect" | "except" | "setop-mixed" | "setop-parenthesised" | "setop-tail"
  | "order-by" | "limit" | "offset" | "fetch" | "fetch-with-ties" | "locking"
  | "set-returning-function" | "volatile-function"
  | "dml" | "ddl" | "utility";

/** Test status of a registry entry. Every entry names the test that backs it. */
export type SupportStatus = "tested" | "partial" | "unsupported";

export type SupportLevel =
  | "full" // structure + executed/derived stages
  | "structure-only" // block tree, clauses and highlight; stages are illustrative
  | "explain-only" // plan view / explanation only
  | "unsupported"; // fallback message

export interface SyntaxFeature {
  id: SyntaxFeatureId;
  label: string;
  level: SupportLevel;
  status: SupportStatus;
  /** Best label a stage for this feature can carry (C decides per stage, never better). */
  stageLabel: StageLabel | "none";
  /** Backends that understand it. Absent from the active backend → "parser-unavailable". */
  backends: ParserBackendId[];
  /** The test file and case that back the status. */
  test: string;
  note?: string;
}

export interface SyntaxUse {
  feature: SyntaxFeatureId;
  blockId: BlockId | null;
  range: SourceRange;
}

export interface SupportVerdict {
  level: SupportLevel;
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
  /** Plain learner-facing sentence. */
  message: string;
}

/* ───────────────────────────── §7 execution stages (shared with C) ───────────────────────────── */

export type StageStep =
  | ClauseKind
  | "block-result" // the relation a block produces
  | "subquery-eval" // a (correlated) subquery evaluated for sampled outer rows
  | "recursive-iteration"
  | "final"; // the learner's exact query, run once

export type StageInput =
  | { kind: "stage"; stageId: StageId }
  | { kind: "table"; name: string }
  | { kind: "outer-row"; blockId: BlockId; columns: string[] };

export interface EquivalenceRef {
  /** Id of a proof C writes down, e.g. "prefix-from-where", "cte-select-star", "branch-standalone". */
  ruleId: string;
  note: string;
}

export type StageExec =
  | { mode: "sql"; sql: string; equivalence: EquivalenceRef | null } // null only when sql is the learner's own text
  | { mode: "derived"; from: StageId[]; derivation: string }
  | { mode: "none"; reason: Fallback };

export interface ExecutionStage {
  /** `${blockId}#${step}${n ? ":" + n : ""}`, e.g. "main#where", "cte:chain#recursive-iteration:2". */
  id: StageId;
  blockId: BlockId;
  step: StageStep;
  clause?: ClauseKind;
  order: { logical: number; textual: number };
  inputs: StageInput[];
  outputRef: string;
  exec: StageExec;
  label: StageLabel;
  range?: SourceRange;
  perOuterRow?: { outerStageId: StageId; sample: number };
  iteration?: number;
  title: string;
  caps: { rows: number; timeoutMs: number };
}

export interface StageResult {
  stageId: StageId;
  status: "ok" | "error" | "skipped" | "cancelled" | "capped";
  columns: { name: string; type: string | null }[];
  rows: unknown[][];
  rowCount: { value: number; exact: boolean } | null;
  truncated: boolean;
  elapsedMs?: number;
  error?: { message: string; position?: number };
}

/* ───────────────────────────── §8 explanation input (for E) ───────────────────────────── */

export type BlockModel = Pick<QueryAnalysis, "sql" | "status" | "rootId" | "blocks" | "textualOrder" | "graph" | "scopes" | "columnRefs" | "features" | "fallbacks" | "volatile">;

export interface ExplanationInput {
  sql: string;
  blocks: BlockModel;
  stages: ExecutionStage[];
  results?: Record<StageId, Omit<StageResult, "rows"> & { sample?: unknown[][] }>;
  plan?: { analyze: boolean; nodes: { type: string; relation?: string; estimatedRows: number; actualRows?: number; loops?: number; subplanOf?: string }[] };
  focus?: { blockId?: BlockId; stageId?: StageId };
}
