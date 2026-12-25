/**
 * SQL navigation model for the editors (go to definition, find references, rename, outline). Pure: no Monaco, no CodeMirror, no DOM.
 * Used by navMonaco.ts (Monaco providers), lib/editor/cm/navigation.ts (CodeMirror keys and panels), editorTools/navCommands.ts
 * (palette) and quickFixes.ts (which relations a statement reads). Loaded on first use, never in an entry chunk.
 *
 * It reads the token stream from lexer.ts, never a regex over raw text, so strings, comments and "quoted" identifiers are handled
 * exactly. What it knows, by scope:
 * - CTE names: visible in the whole WITH query after their own body (from the start in WITH RECURSIVE), and in nested queries
 *   unless an inner CTE of the same name shadows them;
 * - table aliases (and unaliased table names used as qualifiers): visible in their SELECT branch and in subqueries nested in it,
 *   unless an inner FROM item of the same name shadows them; UNION branches do not see each other's aliases;
 * - output-column aliases of a select list: visible in that branch's ORDER BY (PostgreSQL also accepts them in GROUP BY when no
 *   input column has the name; without the columns of every table that cannot be decided from tokens, so GROUP BY is left out);
 * - explicit column lists (`WITH c(a, b) AS …`, `FROM (…) AS d(a, b)`) and the output names of a CTE or derived table's first
 *   SELECT, reached through `alias.column`.
 * Limits (documented, not guessed): a parenthesised join (`FROM (a JOIN b ON …) j`) is not opened; a derived table sees the aliases
 * of the FROM list it sits in (only correct for LATERAL, harmless for valid SQL); columns of real tables are not resolved here.
 */
import { RESERVED, fold, lex, type LexToken } from "./lexer";

export type SqlDefKind = "cte" | "alias" | "output" | "column-list" | "column";

export interface SqlDefinition {
  kind: SqlDefKind;
  /** The name as PostgreSQL folds it (unquoted lower-cased, quoted exact). */
  name: string;
  /** The name as written (with quotes when quoted). */
  text: string;
  from: number;
  to: number;
  /** 1-based line. */
  line: number;
  /** Aliases, CTE names, output aliases and column-list names can be renamed; a plain column of a select list cannot. */
  renamable: boolean;
}

export interface SqlReference {
  from: number;
  to: number;
  line: number;
  isDefinition: boolean;
}

export interface SqlSymbol {
  name: string;
  kind: "cte" | "query" | "subquery";
  /** Short description, e.g. "CTE", "SELECT", "derived table". */
  detail: string;
  from: number;
  to: number;
  line: number;
  /** 0 for a statement's CTEs and main query, +1 per nesting level. */
  depth: number;
}

export interface TextEdit { from: number; to: number; text: string }

export type RenameResult = { edits: TextEdit[]; definition: SqlDefinition } | { error: string };

/** A FROM item of the SELECT branch at an offset (quickFixes.ts). `name` is null for a derived table or a function. */
export interface SqlRelation { name: string | null; alias: string | null; qualifier: string }

/* ───────────────────────────── model ───────────────────────────── */

type Role = "table-ref" | "qualifier" | "qualified-col" | "order-ref";
type Target = { kind: "query"; query: Query } | { kind: "table"; name: string; tok: number } | { kind: "other" };

interface Def {
  kind: SqlDefKind;
  name: string;
  tok: number;
  renamable: boolean;
  /** CTEs: the first offset where the name is visible. */
  visibleFrom: number;
  target: Target | null;
  /** Explicit column list (`c(a, b)`), when written. */
  columns: Def[] | null;
  /** The list this definition lives in (collision checks on rename). */
  siblings: () => string[];
}

interface Query {
  kind: "query";
  start: number;
  end: number;
  parent: Branch | Query | null;
  ctes: Def[];
  branches: Branch[];
  /** Set when the query is a derived table with an alias. */
  alias: string | null;
}

interface Branch {
  kind: "branch";
  start: number;
  end: number;
  query: Query;
  aliases: Def[];
  unaliased: { name: string; tok: number; target: Target }[];
  outputs: Def[];
  /** Subqueries written inside this branch (not CTE bodies), in source order. */
  subqueries: Query[];
}

interface Model {
  text: string;
  toks: LexToken[];
  match: number[];
  role: (Role | undefined)[];
  owner: (Branch | Query | undefined)[];
  defAt: Map<number, Def>;
  qualifierOf: Map<number, number>;
  statements: Query[];
}

const isName = (t: LexToken | undefined): t is LexToken => !!t && (t.kind === "ident" || t.kind === "qident");
const SETOPS = new Set(["union", "intersect", "except"]);
const QUERY_START = new Set(["select", "with", "values"]);
/** Words that can never be a table alias (they continue the FROM clause or start the next one). */
const ALIAS_STOP = new Set([
  "on", "using", "join", "inner", "left", "right", "full", "outer", "cross", "natural", "where", "group", "having", "window", "order",
  "limit", "offset", "fetch", "for", "union", "intersect", "except", "lateral", "tablesample", "returning", "set", "as", "into", "with",
  "select", "from", "values",
]);
/** Words after which a trailing name is part of the expression, not an implicit output alias (`x AT TIME ZONE tz`, `INTERVAL x`). */
const NOT_ALIAS_AFTER = new Set(["zone", "interval", "varying", "precision", "time", "timestamp", "array", "row", "exists", "is", "like", "ilike", "similar", "between", "escape", "over", "filter", "by", "distinct"]);
const ORDER_WORDS = new Set(["asc", "desc", "nulls", "first", "last", "using"]);

let cache: Model | null = null;

function model(text: string): Model {
  if (cache?.text === text) return cache;
  const toks = text.length > 40_000 ? [] : lex(text).filter((t) => t.kind !== "comment");
  const match = new Array<number>(toks.length).fill(-1);
  const stack: number[] = [];
  toks.forEach((t, i) => {
    if (t.kind === "lparen") stack.push(i);
    else if (t.kind === "rparen" && stack.length) match[stack.pop()!] = i;
  });
  for (const i of stack) match[i] = toks.length;
  const m: Model = { text, toks, match, role: [], owner: [], defAt: new Map(), qualifierOf: new Map(), statements: [] };
  let s = 0;
  let depth = 0;
  for (let i = 0; i <= toks.length; i++) {
    const t = toks[i];
    if (t?.kind === "lparen") depth++;
    else if (t?.kind === "rparen") depth = Math.max(0, depth - 1);
    if (i === toks.length || (t.kind === "semi" && depth === 0)) {
      if (i > s) m.statements.push(parseQuery(m, s, i, null));
      s = i + 1;
    }
  }
  cache = m;
  return m;
}

const isWord = (m: Model, i: number, ...words: string[]) => m.toks[i]?.kind === "ident" && words.includes(m.toks[i].value);

/** The group starting at token `i` (inside parentheses) is a query: SELECT, WITH, VALUES, or another parenthesised query. */
function startsQuery(m: Model, i: number, end: number): boolean {
  const t = m.toks[i];
  if (!t || i >= end) return false;
  if (t.kind === "ident") return QUERY_START.has(t.value);
  return t.kind === "lparen" && startsQuery(m, i + 1, Math.min(m.match[i], end));
}

function mkDef(kind: SqlDefKind, m: Model, tok: number, siblings: () => string[]): Def {
  return { kind, name: fold(m.toks[tok]), tok, renamable: kind !== "column", visibleFrom: m.toks[tok].start, target: null, columns: null, siblings };
}

/** A column list `(a, b)` starting at the `(` at `open`: one definition per name. */
function columnList(m: Model, open: number, end: number, owner: Branch | Query): Def[] {
  const close = Math.min(m.match[open], end);
  const out: Def[] = [];
  const names = () => out.map((d) => d.name);
  for (let k = open; k <= close && k < m.toks.length; k++) {
    m.owner[k] = owner;
    const t = m.toks[k];
    if (isName(t) && (m.toks[k - 1]?.kind === "lparen" || m.toks[k - 1]?.kind === "comma") && k > open) {
      const d = mkDef("column-list", m, k, names);
      out.push(d);
      m.defAt.set(k, d);
    }
  }
  return out;
}

function parseQuery(m: Model, a: number, b: number, parent: Branch | Query | null): Query {
  const { toks } = m;
  const q: Query = { kind: "query", start: toks[a]?.start ?? 0, end: toks[Math.min(b, toks.length) - 1]?.end ?? 0, parent, ctes: [], branches: [], alias: null };
  if (parent?.kind === "branch") parent.subqueries.push(q);
  let i = a;
  if (isWord(m, i, "with")) {
    m.owner[i] = q;
    i++;
    let recursive = false;
    if (isWord(m, i, "recursive")) { m.owner[i] = q; recursive = true; i++; }
    const names = () => q.ctes.map((d) => d.name);
    while (i < b && isName(toks[i])) {
      m.owner[i] = q;
      const def = mkDef("cte", m, i, names);
      m.defAt.set(i, def);
      i++;
      if (toks[i]?.kind === "lparen" && i < b) {
        def.columns = columnList(m, i, b, q);
        i = Math.min(m.match[i], b) + 1;
      }
      while (i < b && isWord(m, i, "as", "not", "materialized")) { m.owner[i] = q; i++; }
      if (toks[i]?.kind === "lparen" && i < b) {
        const close = Math.min(m.match[i], b);
        m.owner[i] = q;
        def.target = { kind: "query", query: parseQuery(m, i + 1, close, q) };
        if (close < b) m.owner[close] = q;
        def.visibleFrom = recursive ? q.start : close < toks.length ? toks[close].end : q.end;
        i = close + 1;
      } else def.visibleFrom = recursive ? q.start : toks[def.tok].end;
      q.ctes.push(def);
      // SEARCH / CYCLE clauses of recursive CTEs: skip to the next comma at this level.
      while (i < b && toks[i].kind !== "comma" && !isWord(m, i, "select", "values", "insert", "update", "delete", "table") && toks[i].kind !== "lparen") { m.owner[i] = q; i++; }
      if (toks[i]?.kind === "comma" && i < b) { m.owner[i] = q; i++; continue; }
      break;
    }
  }
  // Set operations split branches at this level.
  let s = i;
  for (let k = i; k < b; k++) {
    if (toks[k].kind === "lparen") { k = m.match[k]; continue; }
    if (isWord(m, k, ...SETOPS)) {
      parseBranch(m, s, k, q);
      m.owner[k] = q;
      let n = k + 1;
      if (isWord(m, n, "all", "distinct")) { m.owner[n] = q; n++; }
      s = n;
      k = n - 1;
    }
  }
  parseBranch(m, s, b, q);
  return q;
}

/** After a FROM item at `i`: optional AS, alias, optional column list. Returns the index after them. */
function readAlias(m: Model, br: Branch, i: number, e: number, target: Target, first: number): number {
  const { toks } = m;
  let j = i;
  const hasAs = isWord(m, j, "as") && j < e;
  if (hasAs) { m.owner[j] = br; j++; }
  const a = toks[j];
  const ok = j < e && a && (a.kind === "qident" || (a.kind === "ident" && !ALIAS_STOP.has(a.value) && (hasAs || !RESERVED.has(a.value)))) && toks[j + 1]?.kind !== "dot";
  if (ok) {
    m.owner[j] = br;
    m.role[j] = undefined;
    const def = mkDef("alias", m, j, () => [...br.aliases.map((d) => d.name), ...br.unaliased.map((u) => u.name)]);
    def.target = target;
    br.aliases.push(def);
    m.defAt.set(j, def);
    if (target.kind === "query") target.query.alias = def.name;
    j++;
    if (toks[j]?.kind === "lparen" && j < e) {
      def.columns = columnList(m, j, e, br);
      j = Math.min(m.match[j], e) + 1;
    }
  } else br.unaliased.push({ name: target.kind === "table" ? target.name : "", tok: first, target });
  return j;
}

/** The output name of one select-list item [a, b), if it has one that can be known from tokens. */
function outputOf(m: Model, br: Branch, a: number, b: number) {
  const { toks } = m;
  if (b <= a) return;
  const last = toks[b - 1];
  if (!isName(last)) return;
  const prev = b - 2 >= a ? toks[b - 2] : undefined;
  const names = () => br.outputs.map((d) => d.name);
  let def: Def | null = null;
  if (prev && isWord(m, b - 2, "as")) def = mkDef("output", m, b - 1, names);
  else if (!prev) {
    if (last.kind === "qident" || !RESERVED.has(last.value)) def = mkDef("column", m, b - 1, names);
  } else if (prev.kind === "dot") {
    if (b - a === 3 && isName(toks[a])) def = mkDef("column", m, b - 1, names);
  } else if (last.kind === "qident" || !RESERVED.has(last.value)) {
    const prevOk = prev.kind === "qident" || prev.kind === "rparen" || prev.kind === "number" || prev.kind === "string" || (prev.kind === "op" && prev.value === "]")
      || (prev.kind === "ident" && (!RESERVED.has(prev.value) || prev.value === "end") && !NOT_ALIAS_AFTER.has(prev.value));
    if (prevOk) def = mkDef("output", m, b - 1, names);
  }
  if (!def) return;
  br.outputs.push(def);
  if (def.renamable) { m.defAt.set(b - 1, def); m.role[b - 1] = undefined; m.qualifierOf.delete(b - 1); }
}

function parseBranch(m: Model, s: number, e: number, q: Query): Branch {
  const { toks } = m;
  const br: Branch = { kind: "branch", start: toks[s]?.start ?? q.end, end: toks[e - 1]?.end ?? q.end, query: q, aliases: [], unaliased: [], outputs: [], subqueries: [] };
  q.branches.push(br);
  let clause = "other";
  let expect = false;
  let depth = 0;
  let itemStart = -1;
  const items: [number, number][] = [];
  const endItem = (k: number) => { if (itemStart >= 0 && k > itemStart) items.push([itemStart, k]); itemStart = -1; };
  // A function in FROM (`generate_series(1, 3) AS g`): its alias is read when its `)` closes.
  let pending: { close: number; first: number } | null = null;
  for (let k = s; k < e; k++) {
    const t = toks[k];
    m.owner[k] = br;
    if (t.kind === "lparen") {
      const close = Math.min(m.match[k], e);
      if (startsQuery(m, k + 1, close)) {
        const child = parseQuery(m, k + 1, close, br);
        if (close < e) m.owner[close] = br;
        if (depth === 0 && clause === "from" && expect) { k = readAlias(m, br, close + 1, e, { kind: "query", query: child }, k) - 1; expect = false; }
        else k = close;
        continue;
      }
      if (depth === 0 && clause === "select" && isWord(m, k - 1, "on") && isWord(m, k - 2, "distinct")) itemStart = close + 1;
      depth++;
      continue;
    }
    if (t.kind === "rparen") {
      depth = Math.max(0, depth - 1);
      if (pending && k === pending.close) {
        const first = pending.first;
        pending = null;
        k = readAlias(m, br, k + 1, e, { kind: "other" }, first) - 1;
        expect = false;
      }
      continue;
    }
    if (isName(t) && toks[k + 1]?.kind === "dot" && toks[k - 1]?.kind !== "dot" && k + 1 < e) {
      m.role[k] = "qualifier";
      if (isName(toks[k + 2]) && k + 2 < e) { m.role[k + 2] = "qualified-col"; m.qualifierOf.set(k + 2, k); }
    }
    if (depth > 0) continue;
    if (t.kind === "comma") {
      if (clause === "from" || clause === "on") { clause = "from"; expect = true; }
      else if (clause === "select") { endItem(k); itemStart = k + 1; }
      continue;
    }
    if (clause === "from" && expect && isName(t) && !(t.kind === "ident" && (ALIAS_STOP.has(t.value) || t.value === "only"))) {
      let n = k;
      while (toks[n + 1]?.kind === "dot" && isName(toks[n + 2]) && n + 2 < e) n += 2;
      for (let j = k; j <= n; j++) { m.owner[j] = br; m.role[j] = undefined; m.qualifierOf.delete(j); }
      if (toks[n + 1]?.kind === "lparen" && n + 1 < e) {
        pending = { close: Math.min(m.match[n + 1], e), first: k };
        k = n;
        continue;
      }
      if (n === k) m.role[k] = "table-ref";
      k = readAlias(m, br, n + 1, e, { kind: "table", name: fold(toks[n]), tok: n }, k) - 1;
      expect = false;
      continue;
    }
    if (t.kind !== "ident") {
      if (clause === "order" && isName(t) && toks[k - 1]?.kind !== "dot" && toks[k + 1]?.kind !== "dot") m.role[k] ??= "order-ref";
      continue;
    }
    switch (t.value) {
      case "select": endItem(k); clause = "select"; itemStart = k + 1; continue;
      case "distinct": case "all": if (clause === "select" && itemStart === k) itemStart = k + 1; break;
      case "from":
        if (isWord(m, k - 1, "distinct")) break; // IS DISTINCT FROM
        endItem(k); clause = "from"; expect = true; continue;
      case "join": clause = "from"; expect = true; continue;
      case "lateral": case "inner": case "left": case "right": case "full": case "outer": case "cross": case "natural": if (clause === "from" || clause === "on") { clause = "from"; continue; } break;
      case "on": if (clause === "from") { clause = "on"; continue; } break;
      case "using":
        if (clause === "from" || clause === "on") { clause = "from"; expect = toks[k + 1]?.kind !== "lparen"; continue; }
        break;
      case "where": case "having": case "window": case "limit": case "offset": case "fetch": case "returning": case "for":
        endItem(k); clause = t.value; continue;
      case "group": if (isWord(m, k + 1, "by")) { endItem(k); clause = "group"; continue; } break;
      case "order": if (isWord(m, k + 1, "by")) { endItem(k); clause = "order"; m.owner[k + 1] = br; k++; continue; } break;
      case "update": if (k === s) { clause = "from"; expect = true; continue; } break;
      case "set": if (clause === "from" || clause === "other") { clause = "set"; continue; } break;
      case "into": if (isWord(m, k - 1, "insert")) { clause = "from"; expect = true; continue; } break;
      case "values": endItem(k); clause = "values"; continue;
    }
    if (clause === "order" && !ORDER_WORDS.has(t.value) && toks[k - 1]?.kind !== "dot" && toks[k + 1]?.kind !== "dot" && toks[k + 1]?.kind !== "lparen") m.role[k] ??= "order-ref";
  }
  if (clause === "select") endItem(e);
  for (const [a, b] of items) outputOf(m, br, a, b);
  return br;
}

/* ───────────────────────────── resolution ───────────────────────────── */

function lookupCte(m: Model, name: string, tok: number): Def | null {
  const offset = m.toks[tok].start;
  let cur: Branch | Query | null = m.owner[tok] ?? null;
  while (cur) {
    if (cur.kind === "query") {
      for (let i = cur.ctes.length - 1; i >= 0; i--) {
        const d = cur.ctes[i];
        if (d.name === name && offset >= d.visibleFrom && offset <= cur.end) return d;
      }
      cur = cur.parent;
    } else cur = cur.query;
  }
  return null;
}

function lookupQualifier(m: Model, tok: number): Def | null {
  const name = fold(m.toks[tok]);
  let cur: Branch | Query | null = m.owner[tok] ?? null;
  while (cur) {
    if (cur.kind === "branch") {
      const a = cur.aliases.find((d) => d.name === name);
      if (a) return a;
      const u = cur.unaliased.find((x) => x.name === name);
      if (u) return u.target.kind === "table" ? lookupCte(m, u.target.name, u.target.tok) : null;
      cur = cur.query.parent;
    } else cur = cur.parent;
  }
  return null;
}

/** The definition of column `col` of the relation `d` stands for (explicit column list first, else its query's first SELECT). */
function columnOf(m: Model, d: Def, col: string, seen = 0): Def | null {
  if (seen > 8) return null;
  if (d.columns) return d.columns.find((c) => c.name === col) ?? null;
  const t = d.target;
  if (t?.kind === "table") {
    const cte = lookupCte(m, t.name, t.tok);
    return cte ? columnOf(m, cte, col, seen + 1) : null;
  }
  if (t?.kind === "query") return t.query.branches[0]?.outputs.find((o) => o.name === col) ?? null;
  return null;
}

function resolve(m: Model, k: number): Def | null {
  const own = m.defAt.get(k);
  if (own) return own;
  const t = m.toks[k];
  if (!isName(t)) return null;
  switch (m.role[k]) {
    case "table-ref": return lookupCte(m, fold(t), k);
    case "qualifier": return lookupQualifier(m, k);
    case "qualified-col": {
      const q = m.qualifierOf.get(k);
      const d = q === undefined ? null : lookupQualifier(m, q);
      return d ? columnOf(m, d, fold(t)) : null;
    }
    case "order-ref": {
      const br = m.owner[k];
      if (br?.kind !== "branch") return null;
      const name = fold(t);
      const pick = (b: Branch | undefined) => b?.outputs.find((o) => o.kind === "output" && o.name === name) ?? null;
      return pick(br) ?? (br !== br.query.branches[0] ? pick(br.query.branches[0]) : null);
    }
    default: return null;
  }
}

/** The name token at (or touching) `offset`: a caret right after a word still means that word. */
function tokenAt(m: Model, offset: number): number {
  let best = -1;
  for (let i = 0; i < m.toks.length; i++) {
    const t = m.toks[i];
    if (t.start > offset) break;
    if (offset <= t.end && isName(t)) best = i;
    if (t.start <= offset && offset < t.end) return isName(t) ? i : best;
  }
  return best;
}

function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function toDefinition(m: Model, d: Def): SqlDefinition {
  const t = m.toks[d.tok];
  return { kind: d.kind, name: d.name, text: m.text.slice(t.start, t.end), from: t.start, to: t.end, line: lineOf(m.text, t.start), renamable: d.renamable };
}

function referenceTokens(m: Model, d: Def): number[] {
  const out: number[] = [];
  for (let k = 0; k < m.toks.length; k++) if (k === d.tok || (isName(m.toks[k]) && resolve(m, k) === d)) out.push(k);
  return out;
}

/* ───────────────────────────── public API ───────────────────────────── */

/** Where the alias, CTE or output name under `offset` is defined (itself when the caret is on the definition). */
export function definitionAt(text: string, offset: number): SqlDefinition | null {
  const m = model(text);
  const k = tokenAt(m, offset);
  const d = k < 0 ? null : resolve(m, k);
  return d ? toDefinition(m, d) : null;
}

/** Every place that names the same alias, CTE or output name as `offset`, the definition included, in source order. */
export function referencesAt(text: string, offset: number): SqlReference[] {
  const m = model(text);
  const k = tokenAt(m, offset);
  const d = k < 0 ? null : resolve(m, k);
  if (!d) return [];
  return referenceTokens(m, d).map((i) => ({ from: m.toks[i].start, to: m.toks[i].end, line: lineOf(text, m.toks[i].start), isDefinition: i === d.tok }));
}

/** Parse a new name: a plain identifier (kept as typed, PostgreSQL folds it) or a "quoted" one. Null when it is not valid. */
function parseName(raw: string): { text: string; folded: string } | null {
  const s = raw.trim();
  if (/^[A-Za-z_][A-Za-z0-9_$]*$/.test(s)) return RESERVED.has(s.toLowerCase()) ? null : { text: s, folded: s.toLowerCase() };
  const q = /^"((?:[^"]|"")+)"$/.exec(s);
  return q ? { text: s, folded: q[1].replace(/""/g, '"') } : null;
}

/**
 * Edits that rename the alias, CTE, output name or column-list name at `offset` everywhere it is used, within its scope only.
 * Refused (with a plain-words reason) when the caret is not on one, the new name is not a valid identifier, it is already used
 * in the same list, or the rename would make another reference resolve differently (shadowing).
 */
export function renameEdits(text: string, offset: number, newName: string): RenameResult {
  const m = model(text);
  const k = tokenAt(m, offset);
  const d = k < 0 ? null : resolve(m, k);
  if (!d) return { error: "Put the cursor on a table alias, a CTE name or an output alias to rename it." };
  if (!d.renamable) return { error: `"${d.name}" is a table column. Only aliases, CTE names and output aliases can be renamed here.` };
  const next = parseName(newName);
  if (!next) return { error: `"${newName.trim()}" is not a valid name. Use letters, digits and _ (not starting with a digit), or put it in double quotes.` };
  if (next.folded === d.name) return { error: "The new name is the same as the current one." };
  if (d.siblings().some((n) => n === next.folded)) return { error: `"${next.folded}" is already used in this scope.` };
  const definition = toDefinition(m, d);
  const toks = referenceTokens(m, d);
  const edits = toks.map((i) => ({ from: m.toks[i].start, to: m.toks[i].end, text: next.text }));
  // Verify on the renamed text: exactly the edited places (and nothing else) must name the renamed definition.
  let out = "";
  let pos = 0;
  const starts: number[] = [];
  let defStart = 0;
  for (const e of edits) {
    out += text.slice(pos, e.from);
    if (e.from === definition.from) defStart = out.length;
    starts.push(out.length);
    out += e.text;
    pos = e.to;
  }
  out += text.slice(pos);
  const m2 = model(out);
  const k2 = tokenAt(m2, defStart);
  const d2 = k2 < 0 ? null : resolve(m2, k2);
  const after = d2 ? referenceTokens(m2, d2).map((i) => m2.toks[i].start) : [];
  model(text); // keep the original text cached for the next call
  if (!d2 || after.length !== starts.length || after.some((s, i) => s !== starts[i])) {
    return { error: `Renaming to "${next.folded}" would change what another name in the query refers to.` };
  }
  return { edits, definition };
}

/** The outline: each statement's CTEs, its main query and the subqueries inside, in source order. */
export function symbols(text: string): SqlSymbol[] {
  const m = model(text);
  const out: SqlSymbol[] = [];
  const add = (name: string, kind: SqlSymbol["kind"], detail: string, from: number, to: number, depth: number) =>
    out.push({ name, kind, detail, from, to, line: lineOf(text, from), depth });
  const walk = (q: Query, depth: number, main: string | null) => {
    for (const c of q.ctes) {
      const t = m.toks[c.tok];
      add(text.slice(t.start, t.end), "cte", "CTE", t.start, c.target?.kind === "query" ? c.target.query.end : t.end, depth);
      if (c.target?.kind === "query") walk(c.target.query, depth + 1, null);
    }
    const first = q.branches[0];
    if (main !== null && first && first.start < first.end) {
      const word = m.text.slice(first.start).match(/^[A-Za-z]+/)?.[0]?.toUpperCase() ?? "query";
      add(main, "query", word, first.start, q.end, depth);
    }
    for (const b of q.branches) {
      for (const sub of b.subqueries) {
        add(sub.alias ? `${sub.alias}` : "Subquery", "subquery", sub.alias ? "derived table" : "subquery", sub.start, sub.end, depth + (main !== null ? 1 : 0));
        walk(sub, depth + (main !== null ? 2 : 1), null);
      }
    }
  };
  m.statements.forEach((q, i) => walk(q, 0, m.statements.length > 1 ? `Statement ${i + 1}` : "Main query"));
  return out;
}

/** The FROM items of the SELECT branch at `offset` (for quick fixes that qualify or correct a column). */
export function relationsAt(text: string, offset: number): SqlRelation[] {
  const m = model(text);
  let k = m.toks.findIndex((t) => t.end >= offset);
  if (k < 0) k = m.toks.length - 1;
  let cur = k < 0 ? undefined : m.owner[k];
  while (cur && cur.kind === "query") cur = cur.branches[0] ?? (cur.parent ?? undefined);
  if (!cur) return [];
  const br = cur as Branch;
  const tableName = (t: Target | null) => (t?.kind === "table" ? t.name : null);
  return [
    ...br.aliases.map((d) => ({ name: tableName(d.target), alias: d.name, qualifier: m.text.slice(m.toks[d.tok].start, m.toks[d.tok].end) })),
    ...br.unaliased.filter((u) => u.target.kind === "table").map((u) => ({ name: u.name, alias: null, qualifier: u.name })),
  ];
}

/** CTE names visible anywhere in the text (quick fixes may suggest one for a misspelt relation). */
export function cteNames(text: string): string[] {
  const m = model(text);
  const out: string[] = [];
  const walk = (q: Query) => {
    for (const c of q.ctes) { out.push(c.name); if (c.target?.kind === "query") walk(c.target.query); }
    for (const b of q.branches) b.subqueries.forEach(walk);
  };
  m.statements.forEach(walk);
  return out;
}
