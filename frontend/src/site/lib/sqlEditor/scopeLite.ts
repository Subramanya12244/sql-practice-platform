/**
 * Tolerant, lexical cursor scope for the editor: what is visible at the cursor (tables, CTEs, derived tables, aliases, outer
 * levels for correlated references) in the shape of B's `CursorScope` (lib/sqlviz/types.ts §5).
 *
 * Why a lexical pass: completion runs while the learner types, so the text is usually not valid SQL (`SELECT p. FROM products p`).
 * This pass works on tokens and parentheses only, never throws, and costs well under a millisecond on question-sized SQL.
 * B's parser-backed `scopeAt` (lib/sqlviz/scope.ts) is preferred when it is loaded; this is the fallback it describes as
 * "lexical", and every result here says `confidence: "lexical"`.
 *
 * Nothing is guessed. Columns come from the catalog (real tables), from an explicit column list, or from the learner's own
 * SELECT list (CTE and derived-table outputs). When they cannot be determined (`SELECT *` over something unknown, an
 * expression without a name) the relation's `columns` is null, or the unnamed item is left out.
 */
import type { CursorScope, SchemaCatalog, Scope, ScopeColumn, ScopeRelation } from "../sqlviz/types";
import { fold, lex, wordBefore, type LexToken } from "./lexer";

type Tok = LexToken;
interface Group { kind: "group"; start: number; end: number; open: boolean; units: Unit[] }
type Unit = Tok | Group;

const isGroup = (u: Unit | undefined): u is Group => !!u && u.kind === "group";
const isWord = (u: Unit | undefined, ...words: string[]): boolean => !!u && u.kind === "ident" && (words.length === 0 || words.includes((u as Tok).value));
const isName = (u: Unit | undefined): u is Tok => !!u && (u.kind === "ident" || u.kind === "qident");

/** Build the parenthesis tree. An unclosed group runs to the end of the text. */
function tree(tokens: Tok[], textEnd: number): Unit[] {
  const root: Unit[] = [];
  const stack: { group: Group | null; units: Unit[] }[] = [{ group: null, units: root }];
  for (const t of tokens) {
    if (t.kind === "comment") continue;
    const top = stack[stack.length - 1];
    if (t.kind === "lparen") {
      const g: Group = { kind: "group", start: t.start, end: textEnd, open: true, units: [] };
      top.units.push(g);
      stack.push({ group: g, units: g.units });
    } else if (t.kind === "rparen") {
      if (stack.length > 1) {
        const g = top.group!;
        g.end = t.end;
        g.open = false;
        stack.pop();
      }
    } else top.units.push(t);
  }
  return root;
}

const unitStart = (u: Unit) => u.start;
const unitEnd = (u: Unit) => u.end;
/** Offset strictly inside a group's parentheses (after "(" and up to ")"). */
const inside = (g: Group, offset: number) => offset > g.start && (g.open ? true : offset < g.end);

/** A parenthesised query: (SELECT ...), (WITH ...), (VALUES ...), or ((SELECT ...)). */
function isQueryGroup(g: Group): boolean {
  const first = g.units[0];
  if (isWord(first, "select", "with", "values", "table")) return true;
  return isGroup(first) && g.units.length >= 1 && isQueryGroup(first) && g.units.slice(1).every((u) => isWord(u, "union", "intersect", "except", "all", "distinct") || isGroup(u) || isWord(u, "order", "by", "limit", "offset"));
}

/* ───────────────────────────── query structure ───────────────────────────── */

interface CteDef { name: string; cols: string[] | null; body: Group | null; range: { start: number; end: number }; recursive: boolean }
type ClauseName = "select" | "from" | "where" | "group-by" | "having" | "window" | "order-by" | "other";
interface Clause { kind: ClauseName; start: number; units: Unit[] }
interface FromItem {
  kind: "table" | "derived" | "function" | "values";
  name: string | null;
  alias: string | null;
  colAliases: string[] | null;
  body: Group | null;
  lateral: boolean;
  range: { start: number; end: number };
  index: number;
  on: { start: number; end: number } | null;
}
interface Branch { start: number; end: number; units: Unit[]; clauses: Clause[]; from: FromItem[]; selectItems: Unit[][]; valuesRow: Group | null; wrapped: Group | null }
interface QueryInfo { ctes: CteDef[]; recursive: boolean; withEnd: number; branches: Branch[] }

const CLAUSE_STARTS = new Set(["select", "from", "where", "group", "having", "window", "order", "limit", "offset", "fetch", "for", "into", "returning"]);
const SETOPS = new Set(["union", "intersect", "except"]);
const JOIN_WORDS = new Set(["join", "inner", "left", "right", "full", "outer", "cross", "natural"]);
const ALIAS_STOP = new Set([
  "on", "using", "join", "inner", "left", "right", "full", "outer", "cross", "natural", "where", "group", "having", "window", "order",
  "limit", "offset", "fetch", "for", "union", "intersect", "except", "lateral", "tablesample", "returning", "set", "as", "into", "with",
  "select", "from", "values",
]);

function splitComma(units: Unit[]): Unit[][] {
  const parts: Unit[][] = [[]];
  for (const u of units) {
    if (u.kind === "comma") parts.push([]);
    else parts[parts.length - 1].push(u);
  }
  return parts;
}

function namesOf(g: Group): string[] {
  return splitComma(g.units).map((p) => p.find(isName)).filter((t): t is Tok => !!t).map(fold);
}

function analyzeQuery(units: Unit[], end: number): QueryInfo {
  let i = 0;
  const ctes: CteDef[] = [];
  let recursive = false;
  let withEnd = units[0]?.start ?? end;
  if (isWord(units[0], "with")) {
    i = 1;
    if (isWord(units[i], "recursive")) { recursive = true; i++; }
    while (i < units.length) {
      const nameTok = units[i];
      if (!isName(nameTok)) break;
      const def: CteDef = { name: fold(nameTok), cols: null, body: null, range: { start: nameTok.start, end: nameTok.end }, recursive };
      i++;
      if (isGroup(units[i]) && !isWord(units[i - 1], "as")) { def.cols = namesOf(units[i] as Group); i++; }
      if (isWord(units[i], "as")) i++;
      if (isWord(units[i], "not")) i++;
      if (isWord(units[i], "materialized")) i++;
      if (isGroup(units[i])) { def.body = units[i] as Group; def.range.end = units[i].end; i++; }
      ctes.push(def);
      // SEARCH / CYCLE clauses of recursive CTEs: skip to the next comma at this level.
      while (i < units.length && units[i].kind !== "comma" && !isWord(units[i], "select", "values", "table") && !isGroup(units[i])) i++;
      if (units[i]?.kind === "comma") { i++; continue; }
      break;
    }
    withEnd = units[i]?.start ?? end;
  }
  const rest = units.slice(i);
  // Set operations split branches at this level.
  const branchUnits: Unit[][] = [[]];
  for (let k = 0; k < rest.length; k++) {
    const u = rest[k];
    if (isWord(u, ...SETOPS)) {
      branchUnits.push([]);
      if (isWord(rest[k + 1], "all", "distinct")) k++;
      continue;
    }
    branchUnits[branchUnits.length - 1].push(u);
  }
  const branches = branchUnits.map((bu, idx) => {
    const start = bu[0]?.start ?? (idx === 0 ? withEnd : end);
    const nextStart = branchUnits[idx + 1]?.[0]?.start;
    return analyzeBranch(bu, start, nextStart ?? end);
  });
  return { ctes, recursive, withEnd, branches };
}

function analyzeBranch(units: Unit[], start: number, end: number): Branch {
  const clauses: Clause[] = [];
  let cur: Clause | null = null;
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (u.kind === "ident" && CLAUSE_STARTS.has((u as Tok).value)) {
      const v = (u as Tok).value;
      const kind: ClauseName = v === "select" ? "select" : v === "from" ? "from" : v === "where" ? "where" : v === "group" ? "group-by"
        : v === "having" ? "having" : v === "window" ? "window" : v === "order" ? "order-by" : "other";
      // FROM inside SELECT items such as EXTRACT(YEAR FROM x) is inside a group, so never seen here.
      if (v === "for" && !isWord(units[k + 1], "update", "share", "no", "key")) { cur?.units.push(u); continue; }
      cur = { kind, start: u.start, units: [] };
      clauses.push(cur);
      if ((v === "group" || v === "order") && isWord(units[k + 1], "by")) k++;
      continue;
    }
    if (!cur) { cur = { kind: "other", start: u.start, units: [] }; clauses.push(cur); }
    cur.units.push(u);
  }
  const fromClause = clauses.find((c) => c.kind === "from");
  const selClause = clauses.find((c) => c.kind === "select");
  let selectItems: Unit[][] = [];
  if (selClause) {
    let su = selClause.units;
    if (isWord(su[0], "distinct")) su = isWord(su[1], "on") && isGroup(su[2]) ? su.slice(3) : su.slice(1);
    else if (isWord(su[0], "all")) su = su.slice(1);
    selectItems = splitComma(su).filter((p) => p.length > 0);
  }
  const valuesRow = isWord(units[0], "values") && isGroup(units[1]) ? (units[1] as Group) : null;
  const wrapped = units.length >= 1 && isGroup(units[0]) && isQueryGroup(units[0] as Group) && !selClause ? (units[0] as Group) : null;
  return { start, end, units, clauses, from: fromClause ? parseFrom(fromClause.units, end) : [], selectItems, valuesRow, wrapped };
}

function parseFrom(units: Unit[], clauseEnd: number): FromItem[] {
  const items: FromItem[] = [];
  let expect = true;
  let lateral = false;
  for (let i = 0; i < units.length;) {
    const u = units[i];
    if (u.kind === "comma") { expect = true; i++; continue; }
    if (isWord(u) && JOIN_WORDS.has((u as Tok).value)) { if ((u as Tok).value === "join") expect = true; i++; continue; }
    if (isWord(u, "lateral")) { lateral = true; i++; continue; }
    if (isWord(u, "only")) { i++; continue; }
    if (isWord(u, "on")) {
      let j = i + 1;
      while (j < units.length && units[j].kind !== "comma" && !(isWord(units[j]) && JOIN_WORDS.has((units[j] as Tok).value))) j++;
      const last = items[items.length - 1];
      if (last) last.on = { start: u.start, end: j < units.length ? units[j].start : clauseEnd };
      i = j;
      continue;
    }
    if (isWord(u, "using")) { i += isGroup(units[i + 1]) ? 2 : 1; continue; }
    if (!expect) { i++; continue; }
    const startAt = u.start;
    let item: FromItem | null = null;
    if (isGroup(u)) {
      if (isQueryGroup(u)) {
        item = { kind: "derived", name: null, alias: null, colAliases: null, body: u, lateral, range: { start: startAt, end: u.end }, index: 0, on: null };
        i++;
      } else {
        // ( a JOIN b ON ... ) : a nested join list; its items are visible at this level.
        for (const inner of parseFrom(u.units, u.end)) items.push({ ...inner, index: items.length });
        i++;
        expect = false;
        lateral = false;
        continue;
      }
    } else if (isWord(u, "values") && isGroup(units[i + 1])) {
      item = { kind: "values", name: null, alias: null, colAliases: null, body: null, lateral, range: { start: startAt, end: units[i + 1].end }, index: 0, on: null };
      i += 2;
      while (units[i]?.kind === "comma" && isGroup(units[i + 1])) i += 2;
    } else if (isName(u)) {
      let nameTok: Tok = u;
      i++;
      while (units[i]?.kind === "dot" && isName(units[i + 1])) { nameTok = units[i + 1] as Tok; i += 2; }
      if (isGroup(units[i])) {
        item = { kind: "function", name: fold(nameTok), alias: null, colAliases: null, body: null, lateral, range: { start: startAt, end: units[i].end }, index: 0, on: null };
        i++;
      } else {
        item = { kind: "table", name: fold(nameTok), alias: null, colAliases: null, body: null, lateral, range: { start: startAt, end: nameTok.end }, index: 0, on: null };
      }
    } else { i++; continue; }
    if (isWord(units[i], "as")) i++;
    const a = units[i];
    if (isName(a) && !(a.kind === "ident" && ALIAS_STOP.has(a.value))) {
      item.alias = fold(a);
      item.range.end = a.end;
      i++;
      if (isGroup(units[i])) { item.colAliases = namesOf(units[i] as Group); item.range.end = units[i].end; i++; }
    }
    item.index = items.length;
    items.push(item);
    expect = false;
    lateral = false;
  }
  return items;
}

/* ───────────────────────────── resolution ───────────────────────────── */

type CteVis = Scope["ctes"][number] & { def: CteDef };
interface Env { outer: ScopeRelation[][]; ctes: CteVis[]; depth: number; computing: Set<string> }

const blockIdOf = (start: number) => `lex:${start}`;

function catalogTable(catalog: SchemaCatalog | undefined, name: string) {
  return catalog?.tables.find((t) => t.name.toLowerCase() === name.toLowerCase() || t.name === name) ?? null;
}

function relationsOf(branch: Branch, env: Env, catalog: SchemaCatalog | undefined): ScopeRelation[] {
  return branch.from.map((f) => relationOf(f, branch, env, catalog));
}

function relationOf(f: FromItem, branch: Branch, env: Env, catalog: SchemaCatalog | undefined): ScopeRelation {
  const base = { alias: f.alias, range: f.range, blockId: blockIdOf(branch.start), fromItemIndex: f.index };
  const renamed = (cols: ScopeColumn[] | null): ScopeColumn[] | null => {
    if (!f.colAliases || !cols) return f.colAliases && !cols ? f.colAliases.map((name) => ({ name, type: null, derived: false })) : cols;
    return cols.map((c, k) => (k < f.colAliases!.length ? { ...c, name: f.colAliases![k] } : c));
  };
  if (f.kind === "table" && f.name) {
    const cte = env.ctes.find((c) => c.name === f.name);
    if (cte) {
      const cols = cteColumns(cte, env, catalog);
      return { ...base, kind: "cte", name: f.name, columns: renamed(cols), columnsSource: cte.def.cols ? "column-list" : cols ? "block-output" : "unknown", targetBlockId: cte.blockId };
    }
    const t = catalogTable(catalog, f.name);
    const cols = t ? t.columns.map((c) => ({ name: c.name, type: c.type, origin: { relation: t.name, column: c.name }, derived: false })) : null;
    return { ...base, kind: "table", name: f.name, columns: renamed(cols), columnsSource: t ? "catalog" : f.colAliases ? "column-list" : "unknown" };
  }
  if (f.kind === "derived" && f.body) {
    const cols = env.depth > 8 ? null : queryOutputs(f.body, { ...env, outer: f.lateral ? env.outer : env.outer, depth: env.depth + 1 }, catalog);
    return { ...base, kind: f.lateral ? "lateral" : "derived", name: f.alias ?? "", columns: renamed(cols), columnsSource: f.colAliases ? "column-list" : cols ? "block-output" : "unknown", targetBlockId: blockIdOf(f.body.start) };
  }
  if (f.kind === "values") {
    return { ...base, kind: "values", name: f.alias ?? "", columns: f.colAliases ? f.colAliases.map((name) => ({ name, type: null, derived: false })) : null, columnsSource: f.colAliases ? "column-list" : "unknown" };
  }
  // Set-returning function: columns only from an explicit alias list (never guessed from the function).
  return { ...base, kind: "function", name: f.name ?? "", columns: f.colAliases ? f.colAliases.map((name) => ({ name, type: null, derived: false })) : null, columnsSource: f.colAliases ? "column-list" : "unknown" };
}

function cteColumns(cte: CteVis, env: Env, catalog: SchemaCatalog | undefined): ScopeColumn[] | null {
  if (cte.def.cols) return cte.def.cols.map((name) => ({ name, type: null, derived: false }));
  if (!cte.def.body || env.computing.has(cte.blockId) || env.depth > 8) return null;
  const computing = new Set(env.computing).add(cte.blockId);
  // A CTE body sees the CTEs defined before it (and itself when recursive), never the main query's FROM.
  const idx = env.ctes.indexOf(cte);
  const visible = env.ctes.slice(idx + (cte.recursive ? 0 : 1));
  return queryOutputs(cte.def.body, { outer: [], ctes: visible, depth: env.depth + 1, computing }, catalog);
}

/** Output columns of a parenthesised query: the first set-op branch's SELECT list. null when they cannot be determined. */
function queryOutputs(g: Group, env: Env, catalog: SchemaCatalog | undefined): ScopeColumn[] | null {
  const q = analyzeQuery(g.units, g.end);
  const ctes = [...cteVisList(q), ...env.ctes];
  const first = q.branches[0];
  if (!first) return null;
  const inner: Env = { ...env, ctes };
  if (first.wrapped) return queryOutputs(first.wrapped, inner, catalog);
  if (first.valuesRow) return splitComma(first.valuesRow.units).map((_, k) => ({ name: `column${k + 1}`, type: null, derived: true }));
  const rels = relationsOf(first, inner, catalog);
  const out: ScopeColumn[] = [];
  for (const item of first.selectItems) {
    const r = itemColumns(item, rels);
    if (r === null) return null;
    out.push(...r);
  }
  return out;
}

const NAME_FUNCS_INNER = new Set(["cast"]);
/** Words after which an identifier cannot be an implicit column alias. */
const NO_ALIAS_AFTER = new Set(["and", "or", "not", "is", "in", "like", "ilike", "similar", "between", "else", "then", "when", "case", "distinct", "over", "filter", "as", "select", "by", "from", "interval", "array", "exists", "any", "all", "some", "at", "zone"]);
/** Words that end an expression but are never an alias themselves. */
const KEYWORD_TAIL = new Set(["end", "null", "true", "false", "desc", "asc", "and", "or", "not", "from", "where", "select", "unknown"]);

/** Columns one SELECT item contributes. `[]` = an unnamed expression (PostgreSQL calls it ?column?; not referable, left out). null = unknown star. */
function itemColumns(item: Unit[], rels: ScopeRelation[]): ScopeColumn[] | null {
  const n = item.length;
  if (n === 0) return [];
  const last = item[n - 1];
  if (n >= 2 && isName(last) && !(last.kind === "ident" && KEYWORD_TAIL.has(last.value))) {
    const prev = item[n - 2];
    const explicit = isWord(prev, "as");
    const implicit = !explicit && prev.kind !== "dot" && prev.kind !== "op" && prev.kind !== "comma"
      && (isGroup(prev) || prev.kind === "qident" || prev.kind === "number" || prev.kind === "string" || (prev.kind === "ident" && !NO_ALIAS_AFTER.has((prev as Tok).value)));
    if (explicit || implicit) {
      const expr = item.slice(0, explicit ? n - 2 : n - 1);
      return [{ name: fold(last), type: typeOfExpr(expr, rels), origin: originOf(expr, rels), derived: !isPlainRef(expr) }];
    }
  }
  // * and t.*
  if (n === 1 && last.kind === "op" && (last as Tok).value === "*") {
    const cols: ScopeColumn[] = [];
    for (const r of rels) { if (!r.columns) return null; cols.push(...r.columns); }
    return cols;
  }
  if (n === 3 && isName(item[0]) && item[1].kind === "dot" && item[2].kind === "op" && (item[2] as Tok).value === "*") {
    return findRel(rels, fold(item[0] as Tok))?.columns ?? null;
  }
  // plain column reference: col, t.col, s.t.col
  if (isPlainRef(item)) return [{ name: fold(last as Tok), type: typeOfExpr(item, rels), origin: originOf(item, rels), derived: false }];
  // x::type takes the name of x (PostgreSQL FigureColname)
  const castAt = item.findIndex((u) => u.kind === "op" && (u as Tok).value === "::");
  if (castAt > 0) return (itemColumns(item.slice(0, castAt), rels) ?? []).map((c) => ({ name: c.name, type: null, derived: true }));
  // function call: name(...) [FILTER (...)] [OVER ...] -> the function name; CAST(x AS t) -> the name of x
  if (isName(item[0]) && isGroup(item[1])) {
    const fname = fold(item[0] as Tok);
    if (NAME_FUNCS_INNER.has(fname)) {
      const g = item[1] as Group;
      const asAt = g.units.findIndex((u) => isWord(u, "as"));
      const inner = asAt > 0 ? g.units.slice(0, asAt) : [];
      return isPlainRef(inner) ? [{ name: fold(inner[inner.length - 1] as Tok), type: null, derived: true }] : [];
    }
    const rest = item.slice(2);
    const ok = rest.every((u) => isWord(u, "filter", "over", "within", "group") || isGroup(u) || isName(u));
    return ok && fname !== "exists" ? [{ name: fname, type: null, derived: true }] : [];
  }
  if (isWord(item[0], "case") && isWord(last, "end")) return [{ name: "case", type: null, derived: true }];
  return [];
}

function isPlainRef(u: Unit[]): boolean {
  if (u.length === 1) return isName(u[0]) && !(u[0].kind === "ident" && KEYWORD_TAIL.has((u[0] as Tok).value));
  if (u.length === 3) return isName(u[0]) && u[1].kind === "dot" && isName(u[2]);
  if (u.length === 5) return isName(u[0]) && u[1].kind === "dot" && isName(u[2]) && u[3].kind === "dot" && isName(u[4]);
  return false;
}

function findRel(rels: ScopeRelation[], q: string): ScopeRelation | null {
  return rels.find((r) => (r.alias ?? r.name) === q) ?? null;
}

function refTarget(item: Unit[], rels: ScopeRelation[]): { rel: ScopeRelation; col: ScopeColumn } | null {
  if (!isPlainRef(item)) return null;
  const col = fold(item[item.length - 1] as Tok);
  if (item.length >= 3) {
    const r = findRel(rels, fold(item[item.length - 3] as Tok));
    const c = r?.columns?.find((x) => x.name === col);
    return r && c ? { rel: r, col: c } : null;
  }
  const hits = rels.flatMap((r) => (r.columns ?? []).filter((c) => c.name === col).map((c) => ({ rel: r, col: c })));
  return hits.length === 1 ? hits[0] : null;
}

function typeOfExpr(item: Unit[], rels: ScopeRelation[]): string | null {
  return refTarget(item, rels)?.col.type ?? null;
}
function originOf(item: Unit[], rels: ScopeRelation[]): ScopeColumn["origin"] {
  const t = refTarget(item, rels);
  return t ? t.col.origin ?? { relation: t.rel.name, column: t.col.name } : undefined;
}

function cteVisList(q: QueryInfo): CteVis[] {
  // Innermost first: later CTEs listed before earlier ones, so a lookup by name finds the nearest definition.
  return q.ctes.map((def) => ({ name: def.name, blockId: blockIdOf(def.body?.start ?? def.range.start), columns: def.cols, recursive: def.recursive, range: def.range, def })).reverse();
}

/* ───────────────────────────── cursor scope ───────────────────────────── */

export interface LiteScope extends CursorScope {
  /** The relation whose ON condition holds the cursor (join-on), and the relations joined before it. */
  join?: { target: ScopeRelation; before: ScopeRelation[] } | null;
  /** The previous significant token before the word being typed (lower-cased ident value, or punctuation). */
  prev: string | null;
  /** True when the cursor sits where a FROM item (table, CTE, subquery) is expected. */
  expectsRelation: boolean;
}

const EMPTY: Omit<LiteScope, "prev" | "expectsRelation"> = { clause: "other", blockId: null, visible: [], ctes: [], outputAliases: [], qualifier: null, confidence: "lexical" };

/** The qualifier immediately before the word at the cursor: `p.|`, `p.na|`, `"Order".|`. */
export function qualifierBefore(sql: string, offset: number): { text: string; start: number } | null {
  const w = wordBefore(sql, offset);
  let k = w.start - 1;
  if (sql[k] !== ".") return null;
  k--;
  if (sql[k] === '"') {
    const open = sql.lastIndexOf('"', k - 1);
    if (open < 0) return null;
    return { text: sql.slice(open + 1, k).replace(/""/g, '"'), start: open };
  }
  const end = k + 1;
  while (k >= 0 && /[A-Za-z0-9_$\u0080-￿]/.test(sql[k])) k--;
  const text = sql.slice(k + 1, end);
  if (!text || /^[0-9]/.test(text)) return null;
  return { text: text.toLowerCase(), start: k + 1 };
}

export function liteScopeAt(sql: string, offset: number, catalog?: SchemaCatalog): LiteScope {
  const word = wordBefore(sql, offset);
  const qual = qualifierBefore(sql, offset);
  const skipStart = qual ? qual.start : word.start;
  const tokens = lex(sql, { start: skipStart, end: offset });
  const prevTok = [...tokens].reverse().find((t) => t.end <= skipStart && t.kind !== "comment");
  const prev = prevTok ? (prevTok.kind === "ident" ? prevTok.value : prevTok.kind === "qident" ? `"${prevTok.value}"` : prevTok.value) : null;
  const root = tree(tokens, sql.length);
  // Statement containing the cursor (split on top-level semicolons).
  let stmt: Unit[] = [];
  let stmtEnd = sql.length;
  let curStmt: Unit[] = [];
  for (const u of root) {
    if (u.kind === "semi") {
      if (u.start >= offset) { stmt = curStmt; stmtEnd = u.start; curStmt = []; break; }
      curStmt = [];
      continue;
    }
    curStmt.push(u);
  }
  if (curStmt.length || !stmt.length) stmt = curStmt;
  const env: Env = { outer: [], ctes: [], depth: 0, computing: new Set() };
  const found = locate(stmt, stmtEnd, offset, env, catalog, -1);
  const base: LiteScope = found ?? { ...EMPTY, prev, expectsRelation: false };
  base.prev = prev;
  if (qual) {
    let resolved: ScopeRelation | null = null;
    for (const level of base.visible) { resolved = findRel(level, qual.text); if (resolved) break; }
    base.qualifier = { text: qual.text, resolved };
  }
  base.expectsRelation = base.clause === "from" && !qual && (prev === "from" || prev === "join" || prev === "," || prev === "lateral");
  return base;
}

function locate(units: Unit[], end: number, offset: number, env: Env, catalog: SchemaCatalog | undefined, blockStart: number): LiteScope | null {
  const q = analyzeQuery(units, end);
  const own = cteVisList(q);
  const ctes = [...own, ...env.ctes];
  // CTE columns: the explicit list, else the body's output names (never guessed; null when unknown).
  const strip = (c: CteVis): Scope["ctes"][number] => ({
    name: c.name, blockId: c.blockId, recursive: c.recursive, range: c.range,
    columns: c.columns ?? cteColumns(c, { ...env, ctes }, catalog)?.map((x) => x.name) ?? null,
  });
  // Inside a CTE body?
  for (let k = 0; k < q.ctes.length; k++) {
    const def = q.ctes[k];
    if (def.body && inside(def.body, offset)) {
      const vis = own.slice(own.length - 1 - k + (def.recursive ? 0 : 1));
      return locate(def.body.units, def.body.end, offset, { outer: env.outer, ctes: [...vis, ...env.ctes], depth: env.depth + 1, computing: env.computing }, catalog, def.body.start);
    }
  }
  if (q.ctes.length && offset <= q.withEnd && (q.branches[0]?.units.length ?? 0) > 0 && offset < (q.branches[0].units[0]?.start ?? Infinity)) {
    return { ...EMPTY, clause: "with", ctes: ctes.map(strip), blockId: blockIdOf(blockStart), prev: null, expectsRelation: false };
  }
  // Branch holding the cursor: the last branch that starts before it.
  let branch = q.branches[0];
  for (const b of q.branches) if (b.units.length && b.units[0].start <= offset) branch = b;
  if (!branch) return null;
  const benv: Env = { ...env, ctes };
  if (branch.wrapped && inside(branch.wrapped, offset)) return locate(branch.wrapped.units, branch.wrapped.end, offset, benv, catalog, branch.wrapped.start);
  const rels = relationsOf(branch, benv, catalog);
  const levels = [rels, ...env.outer];
  // A FROM-item subquery: sees outer levels only (plus earlier items when LATERAL).
  for (const f of branch.from) {
    if (f.kind === "derived" && f.body && inside(f.body, offset)) {
      const outer = f.lateral ? [rels.filter((r) => r.fromItemIndex < f.index), ...env.outer] : env.outer;
      return locate(f.body.units, f.body.end, offset, { ...benv, outer, depth: env.depth + 1 }, catalog, f.body.start);
    }
  }
  // Any other nested query (scalar subquery, IN (...), EXISTS (...)) sees this level as its outer scope.
  const nested = findNestedQuery(branch.units, offset);
  if (nested) return locate(nested.units, nested.end, offset, { ...benv, outer: levels, depth: env.depth + 1 }, catalog, nested.start);
  // Clause at the cursor.
  let clause: CursorScope["clause"] = branch.valuesRow ? "values" : "other";
  let current: Clause | null = null;
  for (const c of branch.clauses) if (c.start < offset) current = c;
  if (current) clause = current.kind === "from" ? "from" : current.kind === "select" ? "select" : current.kind === "where" ? "where" : current.kind === "group-by" ? "group-by" : current.kind === "having" ? "having" : current.kind === "window" ? "window" : current.kind === "order-by" ? "order-by" : "other";
  let join: LiteScope["join"] = null;
  if (clause === "from") {
    const f = branch.from.find((x) => x.on && offset > x.on.start + 1 && offset <= x.on.end);
    if (f) {
      clause = "join-on";
      const target = rels[f.index];
      join = { target, before: rels.filter((r) => r.fromItemIndex < f.index) };
    }
  }
  const outputAliases = clause === "order-by" || clause === "group-by"
    ? branch.selectItems.flatMap((item, itemIndex) => {
      const n = item.length;
      const last = item[n - 1];
      return n >= 2 && isName(last) && (isWord(item[n - 2], "as") || item[n - 2].kind === "rparen" || isGroup(item[n - 2]) || isName(item[n - 2]) && item[n - 2].kind !== "dot")
        && !isPlainRef(item) ? [{ name: fold(last), itemIndex, range: { start: last.start, end: last.end } }] : [];
    })
    : [];
  return { clause, blockId: blockIdOf(blockStart), visible: levels, ctes: ctes.map(strip), outputAliases, qualifier: null, confidence: "lexical", join, prev: null, expectsRelation: false };
}


function findNestedQuery(units: Unit[], offset: number): Group | null {
  for (const u of units) {
    if (!isGroup(u) || !inside(u, offset)) continue;
    if (isQueryGroup(u)) return u;
    const deeper = findNestedQuery(u.units, offset);
    if (deeper) return deeper;
    return null;
  }
  return null;
}

export const __test = { tree, analyzeQuery, unitStart, unitEnd };
