/**
 * analyzeSql: the one entry point of the structure analyzer. Lazy-loads the parser, caches by exact text + backend + schema
 * version (LRU), honours AbortSignal, and never throws for bad SQL (status "error" with a located diagnostic instead).
 */
import type {
  AnalyzeOptions, BlockId, DependencyGraph, Diagnostic, Fallback, FallbackReason, LineCol, ParserBackendId, QueryAnalysis, QueryBlock, ReadOnlyVerdict,
  SourceRange, StatementInfo, StatementKind,
} from "./types";
import { loadedPgParser, loadPgParser, parserLoadError, pgErrorOf, type PgParser } from "./backend";
import { buildStatement, unwrap, type BuildOutput } from "./build";
import { byteToUtf16, code, lineColOf, publicTokens, statementRanges, tokenize, type Tok } from "./text";
import { featureLevel, fallbackMessage, withMessage, worstLevel } from "./registry";

const CACHE_MAX = 32;
const cache = new Map<string, QueryAnalysis>();
const DEFAULT_LIMITS = { maxBlocks: 60, maxDepth: 10, maxChars: 40_000 };

const keyOf = (sql: string, backend: ParserBackendId, schemaVersion?: string) => `${backend}\u0000${schemaVersion ?? ""}\u0000${sql}`;

function remember(a: QueryAnalysis) {
  cache.delete(a.key);
  cache.set(a.key, a);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

function abortError(): Error {
  const e = new Error("The analysis was cancelled.");
  e.name = "AbortError";
  return e;
}

/** Async: may lazy-load the parser backend. Cached (LRU 32). Rejects with an AbortError when the signal is aborted. */
export async function analyzeSql(sql: string, opts: AnalyzeOptions = {}): Promise<QueryAnalysis> {
  if (opts.signal?.aborted) throw abortError();
  const wanted = opts.backend;
  let parser: PgParser | null = null;
  if (wanted !== "pgsql-ast-parser") parser = await loadPgParser();
  if (opts.signal?.aborted) throw abortError();
  const backend: ParserBackendId = parser ? "libpg-query" : "pgsql-ast-parser";
  const key = keyOf(sql, backend, opts.schema?.version);
  const hit = cache.get(key);
  if (hit) { remember(hit); return hit; }
  const a = parser ? analyzeWith(parser, sql, key, opts) : await analyzeFallback(sql, key, wanted === "pgsql-ast-parser" ? null : parserLoadError());
  if (opts.signal?.aborted) throw abortError();
  remember(a);
  return a;
}

/** Sync analysis with the already-loaded parser (null if it has not loaded yet). Used by scopeAt. */
export function analyzeLoaded(sql: string, opts: AnalyzeOptions = {}): QueryAnalysis | null {
  const parser = loadedPgParser();
  if (!parser) return null;
  const key = keyOf(sql, "libpg-query", opts.schema?.version);
  const hit = cache.get(key);
  if (hit) return hit;
  const a = analyzeWith(parser, sql, key, opts);
  remember(a);
  return a;
}

/** Sync cache lookup; null when the text has not been analysed yet. */
export function peekAnalysis(sql: string, schemaVersion?: string): QueryAnalysis | null {
  return cache.get(keyOf(sql, "libpg-query", schemaVersion)) ?? cache.get(keyOf(sql, "pgsql-ast-parser", schemaVersion)) ?? null;
}

/** Starts loading the parser (call on editor focus or idle). Resolves to the backend actually available. */
export async function preloadParser(): Promise<ParserBackendId> {
  return (await loadPgParser()) ? "libpg-query" : "pgsql-ast-parser";
}

export function toLineCol(sql: string, offset: number): LineCol {
  return lineColOf(sql, offset);
}

/* ───────────── libpg-query path ───────────── */

function emptyGraph(): DependencyGraph {
  return { nodes: [], edges: [], cteOrder: [], unusedCtes: [], correlated: [] };
}

function base(sql: string, key: string, backend: ParserBackendId, all: Tok[]): QueryAnalysis {
  return {
    schemaVersion: 1, sql, key, backend, status: "ok", statement: null, statements: [], rootId: null, blocks: {}, textualOrder: [], graph: emptyGraph(),
    scopes: {}, columnRefs: [], features: [], fallbacks: [], volatile: [], diagnostics: [], tokens: publicTokens(all),
  };
}

function fail(a: QueryAnalysis, reason: FallbackReason, status: QueryAnalysis["status"]): QueryAnalysis {
  a.status = status;
  a.fallbacks.push({ reason, scope: "query", message: fallbackMessage(reason) });
  return a;
}

const SELECTISH: StatementKind[] = ["select", "values", "setop", "with", "table"];

function analyzeWith(parser: PgParser, sql: string, key: string, opts: AnalyzeOptions): QueryAnalysis {
  const all = tokenize(sql);
  const toks = code(all);
  const a = base(sql, key, "libpg-query", all);
  const limits = { ...DEFAULT_LIMITS, ...opts.limits };
  if (!toks.length) return fail(a, { code: "empty" }, "unsupported");
  if (sql.length > limits.maxChars) return fail(a, { code: "too-complex", limit: "chars", value: sql.length, max: limits.maxChars }, "unsupported");
  const b2u = byteToUtf16(sql);
  let tree: ReturnType<PgParser["parse"]>;
  try {
    tree = parser.parse(sql);
  } catch (e) {
    const err = pgErrorOf(e);
    const at = err.cursorPosition !== undefined ? b2u(err.cursorPosition) : toks[toks.length - 1].e;
    const tok = toks.find((t) => t.s <= at && at < t.e);
    const range: SourceRange = tok ? { start: tok.s, end: tok.e } : { start: Math.min(at, sql.length), end: Math.min(at, sql.length) };
    a.diagnostics.push({ severity: "error", source: "syntax", message: err.message, range });
    a.statements = statementRanges(sql).map((r) => ({ range: r, kind: "unknown", readOnly: { readOnly: false, reasons: [{ code: "parse-error", detail: err.message, range }] } }));
    a.statement = a.statements[0] ?? null;
    return fail(a, { code: "parse-error", message: err.message, range }, "error");
  }
  const stmts = tree.stmts ?? [];
  a.statements = stmts.map((s) => statementInfo(s.stmt, stmtRange(sql, toks, b2u, s.stmt_location ?? 0, s.stmt_len)));
  a.statement = a.statements[0] ?? null;
  if (!stmts.length) return fail(a, { code: "empty" }, "unsupported");
  if (!SELECTISH.includes(a.statements[0].kind)) return notAQuery(a, a.statements[0], stmts.length);

  let out: BuildOutput;
  try {
    out = buildStatement({ sql, toks, b2u, stmt: stmts[0].stmt, stmtRange: a.statements[0].range, schema: opts.schema, limits });
  } catch (e) {
    a.diagnostics.push({ severity: "warning", source: "structure", message: `The structure analyzer could not read this statement (${(e as Error).message}).`, range: a.statements[0].range });
    return fail(a, { code: "parse-error", message: (e as Error).message }, "unsupported");
  }
  if (out.tooComplex) return fail(a, { code: "too-complex", ...out.tooComplex }, "unsupported");
  Object.assign(a, {
    rootId: out.rootId, blocks: out.blocks, textualOrder: out.textualOrder, scopes: out.scopes, columnRefs: out.columnRefs, features: dedupeFeatures(out.features),
    volatile: out.volatile, diagnostics: [...a.diagnostics, ...out.diagnostics],
  });
  a.fallbacks = dedupeFallbacks(out.fallbacks.map(withMessage));
  a.graph = graphOf(out.blocks, out.edges);

  // Status.
  const st = a.statements[0];
  if (stmts.length > 1) return fail(a, { code: "multi-statement", count: stmts.length }, "unsupported");
  const dm = st.readOnly.reasons.find((r) => r.code === "data-modifying-cte");
  if (dm) return fail(a, { code: "data-modifying", range: dm.range ?? st.range }, "unsupported");
  if (a.volatile.length) a.fallbacks.push({ reason: { code: "volatile-function", names: [...new Set(a.volatile.map((v) => `${v.name}()`))] }, scope: "query", message: fallbackMessage({ code: "volatile-function", names: [...new Set(a.volatile.map((v) => `${v.name}()`))] }) });
  let level: ReturnType<typeof featureLevel> = "full";
  for (const f of a.features) level = worstLevel(level, featureLevel(f.feature));
  a.status = level === "unsupported" ? "unsupported" : level === "full" ? "ok" : "partial";
  return a;
}

/** A statement that is not a query: record it as a dml/ddl/utility feature use so the registry verdict names it. */
function notAQuery(a: QueryAnalysis, st: StatementInfo, count: number): QueryAnalysis {
  const feature = st.kind === "dml" || st.kind === "ddl" ? st.kind : "utility";
  a.features = [...a.features, { feature, blockId: null, range: st.range }];
  if (count > 1) return fail(a, { code: "multi-statement", count }, "unsupported");
  return fail(a, { code: "not-a-query", statementKind: st.kind }, "unsupported");
}

function dedupeFeatures(list: QueryAnalysis["features"]): QueryAnalysis["features"] {
  const seen = new Set<string>();
  return list.filter((f) => { const k = `${f.feature}|${f.blockId}|${f.range.start}|${f.range.end}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
function dedupeFallbacks(list: Fallback[]): Fallback[] {
  const seen = new Set<string>();
  return list.filter((f) => { const k = `${JSON.stringify(f.reason)}|${f.blockId}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Statement range from libpg-query's byte location/length, trimmed to its first and last code token. */
function stmtRange(sql: string, toks: Tok[], b2u: (b: number) => number, loc: number, len: number | undefined): SourceRange {
  const s = b2u(loc);
  const e = len === undefined ? sql.length : b2u(loc + len);
  const inside = toks.filter((t) => t.s >= s && t.e <= e && !(t.t === "punct" && t.v === ";"));
  return inside.length ? { start: inside[0].s, end: inside[inside.length - 1].e } : { start: s, end: e };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

const DML = new Set(["InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"]);

/** Statement kind and read-only verdict from the parse tree. */
export function statementInfo(stmt: Raw, range: SourceRange): StatementInfo {
  const [t, b] = unwrap(stmt);
  const reasons: ReadOnlyVerdict["reasons"] = [];
  let kind: StatementKind;
  if (t === "SelectStmt") kind = b.withClause ? "with" : b.op && b.op !== "SETOP_NONE" ? "setop" : b.valuesLists?.length ? "values" : "select";
  else if (t === "ExplainStmt") kind = "explain";
  else if (t && DML.has(t)) { kind = "dml"; reasons.push({ code: "dml", detail: t.replace(/Stmt$/, "").toUpperCase() }); }
  else if (t && /^(Create|Alter|Drop|Truncate|Rename|Grant|Comment|Index|Reindex|Cluster|Refresh|Define|CompositeType|CreateTableAs)/.test(t)) { kind = "ddl"; reasons.push({ code: "ddl", detail: t }); }
  else { kind = t ? "utility" : "unknown"; reasons.push({ code: "utility", detail: t ?? "unknown" }); }
  // Walk the whole tree: data-modifying CTEs at any depth, SELECT INTO, FOR UPDATE/SHARE.
  const visit = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(visit); return; }
    const [nt, nb] = unwrap(x);
    if (nt === "CommonTableExpr") {
      const [qt] = unwrap(nb.ctequery);
      if (qt && DML.has(qt)) reasons.push({ code: "data-modifying-cte", detail: `${String(nb.ctename)}: ${qt.replace(/Stmt$/, "").toUpperCase()}` });
    }
    if ((nt === "SelectStmt" || nt === null) && nb.intoClause) reasons.push({ code: "select-into", detail: "SELECT INTO creates a table" });
    if ((nt === "SelectStmt" || nt === null) && nb.lockingClause?.length) reasons.push({ code: "locking", detail: "FOR UPDATE / FOR SHARE locks rows" });
    for (const v of Object.values(nb)) if (v && typeof v === "object") visit(v);
  };
  visit(b);
  if (t === "ExplainStmt") {
    const [qt] = unwrap(b.query);
    if (qt && DML.has(qt)) reasons.push({ code: "dml", detail: `EXPLAIN of ${qt.replace(/Stmt$/, "").toUpperCase()}` });
  }
  const unique = reasons.filter((r, i) => reasons.findIndex((x) => x.code === r.code && x.detail === r.detail) === i);
  for (const r of unique) if (!r.range) r.range = range;
  return { range, kind, readOnly: { readOnly: unique.length === 0, reasons: unique } };
}

/** Dependency graph: CTE order (dependencies first), unused CTEs, correlated blocks. */
function graphOf(blocks: Record<BlockId, QueryBlock>, edges: QueryAnalysis["graph"]["edges"]): DependencyGraph {
  const nodes = Object.keys(blocks);
  const ctes = Object.values(blocks).filter((b) => b.kind === "cte").sort((x, y) => x.range.start - y.range.start);
  const owner = (id: BlockId): BlockId | null => {
    let cur: BlockId | null = id;
    while (cur) { if (blocks[cur]?.kind === "cte") return cur; cur = blocks[cur]?.parentId ?? null; }
    return null;
  };
  // Reachability from the main query (blocks outside CTE bodies).
  const used = new Set<BlockId>();
  const queue: (BlockId | null)[] = [null];
  const seen = new Set<string>();
  while (queue.length) {
    const from = queue.shift()!;
    const key = from ?? "<main>";
    if (seen.has(key)) continue;
    seen.add(key);
    for (const e of edges) {
      if (e.kind !== "cte-ref") continue;
      if (owner(e.to) !== from && !(from === null && owner(e.to) === null)) continue;
      if (!used.has(e.from)) { used.add(e.from); queue.push(e.from); }
    }
  }
  const order: BlockId[] = [];
  const visiting = new Set<BlockId>();
  const visit = (c: BlockId) => {
    if (order.includes(c) || visiting.has(c)) return;
    visiting.add(c);
    for (const e of edges) if (e.kind === "cte-ref" && owner(e.to) === c && e.from !== c) visit(e.from);
    visiting.delete(c);
    order.push(c);
  };
  for (const c of ctes) if (used.has(c.id)) visit(c.id);
  return {
    nodes, edges, cteOrder: order, unusedCtes: ctes.filter((c) => !used.has(c.id)).map((c) => c.id),
    correlated: Object.values(blocks).filter((b) => b.outerRefs.length > 0).map((b) => b.id),
  };
}

/* ───────────── fallback path (pgsql-ast-parser) ───────────── */

async function analyzeFallback(sql: string, key: string, loadError: string | null): Promise<QueryAnalysis> {
  const all = tokenize(sql);
  const toks = code(all);
  const a = base(sql, key, "pgsql-ast-parser", all);
  if (!toks.length) return fail(a, { code: "empty" }, "unsupported");
  const ranges = statementRanges(sql);
  const { maskComments } = await import("../sqlClauses");
  const { parse } = await import("pgsql-ast-parser");
  let stmts: Raw[];
  try {
    stmts = parse(maskComments(sql), { locationTracking: true }) as unknown as Raw[];
  } catch (e) {
    const msg = (e as Error).message.split("\n")[0];
    const m = /line (\d+) col (\d+)/i.exec(msg);
    let at = toks[toks.length - 1].e;
    if (m) {
      const lines = sql.split("\n");
      at = lines.slice(0, Number(m[1]) - 1).reduce((n, l) => n + l.length + 1, 0) + Number(m[2]) - 1;
    }
    const tok = toks.find((t) => t.s <= at && at < t.e);
    const range = tok ? { start: tok.s, end: tok.e } : { start: at, end: at };
    // The fallback parser rejects some valid PostgreSQL; say the structure is limited rather than "your SQL is wrong".
    a.diagnostics.push({ severity: "warning", source: "structure", message: `Limited structure: the fallback parser could not read this query (${msg}).`, range });
    a.statements = ranges.map((r) => ({ range: r, kind: "unknown", readOnly: { readOnly: false, reasons: [{ code: "parse-error", detail: msg, range }] } }));
    a.statement = a.statements[0] ?? null;
    return fail(a, { code: "parser-unavailable", backend: "pgsql-ast-parser", detail: loadError ?? msg }, "limited");
  }
  a.statements = stmts.map((s, i) => {
    const range = ranges[i] ?? { start: 0, end: sql.length };
    const t = String(s.type ?? "");
    const kind: StatementKind = t === "select" ? "select" : t === "with" || t === "with recursive" ? "with" : /^(union|intersect|except)/.test(t) ? "setop" : t === "values" ? "values" : ["insert", "update", "delete"].includes(t) ? "dml" : /^(create|alter|drop|truncate)/.test(t) ? "ddl" : "utility";
    const reasons: ReadOnlyVerdict["reasons"] = [];
    if (kind === "dml") reasons.push({ code: "dml", detail: t.toUpperCase(), range });
    if (kind === "ddl") reasons.push({ code: "ddl", detail: t.toUpperCase(), range });
    if (kind === "utility") reasons.push({ code: "utility", detail: t, range });
    for (const b of (s.bind as Raw[] | undefined) ?? []) {
      const bt = String(b.statement?.type ?? "");
      if (["insert", "update", "delete"].includes(bt)) reasons.push({ code: "data-modifying-cte", detail: `${String(b.alias?.name)}: ${bt.toUpperCase()}`, range });
    }
    return { range, kind, readOnly: { readOnly: reasons.length === 0, reasons } };
  });
  a.statement = a.statements[0] ?? null;
  const st = a.statement!;
  const main: QueryBlock = {
    id: "main", kind: "main", parentId: null, childIds: [], depth: 0, name: null, nameKey: null, range: st.range, outerRange: st.range, context: { clause: "root", role: "root" },
    shape: st.kind === "setop" ? "setop" : st.kind === "values" ? "values" : "select", clauses: [], fromItems: [], tablesRead: [], ctesRead: [], outerRefs: [], output: null, scopeId: "s:main",
    support: { level: "structure-only", reasons: [] },
  };
  a.blocks = { main };
  a.rootId = "main";
  a.textualOrder = ["main"];
  a.scopes = { "s:main": { id: "s:main", blockId: "main", parentId: null, relations: [], ctes: [], outputAliases: [] } };
  a.graph = { ...emptyGraph(), nodes: ["main"] };
  const d: Diagnostic = { severity: "warning", source: "structure", code: "limited-structure", message: "Limited structure: the full SQL parser could not load, so only the statement outline is shown.", range: st.range };
  a.diagnostics.push(d);
  if (stmts.length > 1) return fail(a, { code: "multi-statement", count: stmts.length }, "unsupported");
  if (!SELECTISH.includes(st.kind)) return notAQuery(a, st, stmts.length);
  if (st.readOnly.reasons.some((r) => r.code === "data-modifying-cte")) return fail(a, { code: "data-modifying", range: st.range }, "unsupported");
  return fail(a, { code: "parser-unavailable", backend: "pgsql-ast-parser", detail: loadError ?? "fallback backend requested" }, "limited");
}
