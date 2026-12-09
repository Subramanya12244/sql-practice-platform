/**
 * Cursor scope for the editor's completion (A): which relations, aliases, CTEs and output aliases are visible at an offset.
 * Sync and tolerant of incomplete SQL. Tries, in order (CursorScope.confidence says which one answered):
 *   parsed    the text with a placeholder identifier at the cursor, parsed by PostgreSQL's grammar;
 *   repaired  the same after closing open parentheses and dropping a dangling AND/OR/ON/comma at the cursor;
 *   last-good the last successful analysis, when the text before the cursor is unchanged;
 *   lexical   tokens only (FROM/JOIN names and aliases, WITH names). Labelled so the UI can be honest.
 * Columns are only ever taken from the schema catalog or from the query's own derived relations; nothing is invented.
 */
import type { BlockId, CursorScope, QueryAnalysis, QueryBlock, SchemaCatalog, ScopeRelation, SourceRange } from "./types";
import { analyzeLoaded } from "./analyze";
import { code, foldIdent, statementRanges, tokenize, type Tok } from "./text";

const PH = "df_cursor_";

let lastGood: { sql: string; analysis: QueryAnalysis; prefixStart: number; pos: number } | null = null;

/** Statement containing `offset` (run-statement-at-cursor, marker offsets), or null. */
export function statementAt(sql: string, offset: number): SourceRange | null {
  const ranges = statementRanges(sql);
  return ranges.find((r) => r.start <= offset && offset <= r.end) ?? null;
}

export function scopeAt(sql: string, offset: number, schema?: SchemaCatalog): CursorScope {
  let st = statementAt(sql, offset) ?? nearestStatement(sql, offset);
  // Statement ranges stop at the last token; a cursor in the whitespace after it still belongs to that statement.
  if (st && offset > st.end && /^\s*$/.test(sql.slice(st.end, offset))) st = { start: st.start, end: offset };
  const text = st ? sql.slice(st.start, st.end) : sql;
  const base = st ? st.start : 0;
  const pos = Math.max(0, Math.min(offset - base, text.length));
  // Start of the identifier being typed at the cursor.
  let prefixStart = pos;
  while (prefixStart > 0 && /[A-Za-z0-9_$]/.test(text[prefixStart - 1])) prefixStart--;
  const head = text.slice(0, prefixStart);
  const tail = text.slice(pos);
  // Every candidate is head + PH + (a prefix of tail, possibly with closing parentheses), so positions map back simply.
  const attempts: { sql: string; confidence: CursorScope["confidence"] }[] = [{ sql: head + PH + tail, confidence: "parsed" }];
  // An unfinished clause later in the text (`… WHERE` at the end) must not hide the scope at the cursor.
  const cutTail = stripDangling(tail);
  if (cutTail !== tail) attempts.push({ sql: head + PH + cutTail, confidence: "repaired" });
  for (const t of [tail, cutTail]) {
    const open = unclosed(head + PH + t);
    if (open > 0) attempts.push({ sql: head + PH + t + ")".repeat(open), confidence: "repaired" });
  }
  attempts.push({ sql: head + PH, confidence: "repaired" });
  if (unclosed(head + PH) > 0) attempts.push({ sql: head + PH + ")".repeat(unclosed(head + PH)), confidence: "repaired" });
  const toSql = mapper(prefixStart, pos, text.length, base);
  for (const at of attempts) {
    const a = analyzeLoaded(at.sql, schema ? { schema } : {});
    if (!a || a.status === "error" || !a.rootId) continue;
    if (at.confidence === "parsed") lastGood = { sql: text, analysis: a, prefixStart, pos };
    return mapRanges(fromAnalysis(a, prefixStart, head, at.confidence, schema), toSql);
  }
  if (lastGood && lastGood.analysis.rootId) {
    // The earlier text is unchanged up to the cursor: positions before it are the same in both texts.
    if (prefixStart <= commonPrefix(lastGood.sql, text) && prefixStart <= lastGood.prefixStart) {
      const lg = lastGood;
      return mapRanges(fromAnalysis(lg.analysis, prefixStart, head, "last-good", schema), mapper(lg.prefixStart, lg.pos, lg.sql.length, base, text.length));
    }
  }
  return mapRanges(lexical(text, prefixStart, head, schema), (x) => base + x);
}

/** Candidate-text offset to an offset in the caller's full SQL. Offsets past the text (added parentheses) clamp to its end. */
function mapper(prefixStart: number, pos: number, textLen: number, base: number, clampLen = textLen): (x: number) => number {
  return (x) => {
    let y: number;
    if (x <= prefixStart) y = x;
    else if (x < prefixStart + PH.length) y = pos;
    else y = pos + (x - prefixStart - PH.length);
    return base + Math.min(y, textLen, clampLen);
  };
}

function mapRanges<T>(value: T, f: (x: number) => number): T {
  const seen = new Set<unknown>();
  const walk = (v: unknown): unknown => {
    if (!v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(walk);
    const o = v as Record<string, unknown>;
    if (typeof o.start === "number" && typeof o.end === "number" && Object.keys(o).length === 2) return { start: f(o.start), end: f(o.end) };
    if (seen.has(v)) return v;
    seen.add(v);
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = walk(x);
    return out;
  };
  return walk(value) as T;
}

const DANGLING = /(?:\s*(?:\b(?:where|and|or|on|having|group\s+by|order\s+by|partition\s+by|by|join|from|limit|offset|union(?:\s+all)?|intersect|except|not|in|like|between)\b|,|=|<>|<=|>=|<|>|\+|-|\*|\/))+\s*$/i;
function stripDangling(tail: string): string {
  return tail.replace(DANGLING, "");
}

function nearestStatement(sql: string, offset: number): SourceRange | null {
  const ranges = statementRanges(sql);
  let best: SourceRange | null = null;
  for (const r of ranges) if (r.start <= offset) best = r;
  return best;
}

function unclosed(sql: string): number {
  let open = 0;
  for (const t of code(tokenize(sql))) {
    if (t.t === "punct" && t.v === "(") open++;
    else if (t.t === "punct" && t.v === ")") open = Math.max(0, open - 1);
  }
  return open;
}

function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

const isPh = (name: string | null | undefined) => Boolean(name && name.toLowerCase().startsWith(PH));

function qualifierBefore(head: string): string | null {
  const toks = code(tokenize(head));
  const last = toks[toks.length - 1];
  const prev = toks[toks.length - 2];
  if (last && last.t === "punct" && last.v === "." && last.e === head.length && prev && (prev.t === "word" || prev.t === "qident")) return foldIdent(head.slice(prev.s, prev.e));
  return null;
}

function fromAnalysis(a: QueryAnalysis, pos: number, head: string, confidence: CursorScope["confidence"], schema?: SchemaCatalog): CursorScope {
  const blocks = Object.values(a.blocks);
  // Innermost block (smallest range) containing the cursor; set-operation nodes are not scopes of their own.
  const containing = blocks.filter((b) => b.range.start <= pos && pos <= b.range.end && b.shape !== "setop").sort((x, y) => (x.range.end - x.range.start) - (y.range.end - y.range.start));
  const block: QueryBlock | undefined = containing[0] ?? (a.rootId ? a.blocks[a.rootId] : undefined);
  if (!block) return lexical(a.sql, pos, head, schema);
  const clauseAt = [...block.clauses].filter((c) => c.range && c.range.start <= pos).sort((x, y) => y.range!.start - x.range!.start)[0];
  let clause: CursorScope["clause"] = "other";
  if (clauseAt) {
    switch (clauseAt.kind) {
      case "select": case "distinct": case "distinct-on": clause = "select"; break;
      case "from": clause = "from"; break;
      case "join": {
        const body = clauseAt.detail.kind === "join" && clauseAt.detail.join.condition.kind === "on" ? clauseAt.detail.join.condition.expr.range : clauseAt.bodyRange;
        clause = body && pos >= body.start ? "join-on" : "from";
        break;
      }
      case "where": clause = "where"; break;
      case "group-by": clause = "group-by"; break;
      case "having": clause = "having"; break;
      case "order-by": clause = "order-by"; break;
      case "window": clause = "window"; break;
      case "with": clause = "with"; break;
      case "values": clause = "values"; break;
      default: clause = "other";
    }
  }
  const visible: ScopeRelation[][] = [];
  let cur: QueryBlock | undefined = block;
  let limit = Infinity;
  let first = true;
  while (cur) {
    const scope = a.scopes[cur.scopeId];
    if (cur.shape !== "setop" || first) {
      const rels = (scope?.relations ?? []).filter((r) => !isPh(r.name) && !isPh(r.alias) && (first || r.fromItemIndex < limit));
      if (rels.length) visible.push(rels.map((r) => withCatalog(r, schema)));
    }
    first = false;
    const parent: QueryBlock | undefined = cur.parentId ? a.blocks[cur.parentId] : undefined;
    if (!parent) break;
    // What of the parent this block can see: subqueries in expressions see all of it; LATERAL sees the items to its left;
    // derived tables, CTE bodies and set-operation inputs see none of it (but still see the levels above).
    if (cur.kind.startsWith("subquery-") && cur.kind !== "subquery-from") limit = Infinity;
    else if (cur.kind === "lateral") limit = parent.fromItems.findIndex((f) => f.source.kind === "derived" && f.source.blockId === cur!.id);
    else limit = 0;
    cur = parent;
  }
  const scope = a.scopes[block.scopeId];
  const ctes = (scope?.ctes ?? []).filter((c) => !isPh(c.name));
  const q = qualifierBefore(head);
  const qualifier = q ? { text: q, resolved: visible.flat().find((r) => (r.alias ?? r.name) === q) ?? null } : null;
  return {
    clause, blockId: block.id as BlockId, visible, ctes,
    outputAliases: clause === "order-by" || clause === "group-by" ? (scope?.outputAliases ?? []).filter((x) => !isPh(x.name)) : [],
    qualifier, confidence,
  };
}

function withCatalog(r: ScopeRelation, schema?: SchemaCatalog): ScopeRelation {
  if (r.columns || r.kind !== "table" || !schema) return r;
  const t = schema.tables.find((x) => x.name.toLowerCase() === r.name.toLowerCase());
  return t ? { ...r, columns: t.columns.map((c) => ({ name: c.name, type: c.type, origin: { relation: t.name, column: c.name }, derived: false })), columnsSource: "catalog" } : r;
}

/** Tokens-only scope: FROM/JOIN relations and WITH names. Used when nothing parses. */
function lexical(text: string, pos: number, head: string, schema?: SchemaCatalog): CursorScope {
  const toks = code(tokenize(text));
  const rels: ScopeRelation[] = [];
  const ctes: CursorScope["ctes"] = [];
  const isName = (t: Tok | undefined) => Boolean(t && (t.t === "qident" || (t.t === "word" && !STOP.has(t.v))));
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.t === "word" && (t.v === "from" || t.v === "join")) {
      let j = k + 1;
      for (;;) {
        if (toks[j]?.t === "word" && toks[j].v === "lateral") j++;
        if (!isName(toks[j])) break;
        let name = foldIdent(text.slice(toks[j].s, toks[j].e));
        let end = j + 1;
        if (toks[end]?.v === "." && isName(toks[end + 1])) { name = foldIdent(text.slice(toks[end + 1].s, toks[end + 1].e)); end += 2; }
        // A word right after the name is its alias, unless it is the word being typed at the cursor.
        let alias: string | null = null;
        if (toks[end]?.t === "word" && toks[end].v === "as") end++;
        if (isName(toks[end]) && !(toks[end].s <= pos && pos <= toks[end].e)) { alias = foldIdent(text.slice(toks[end].s, toks[end].e)); end++; }
        if (!isPh(name)) rels.push(withCatalog({ kind: "table", name, alias, columns: null, columnsSource: "unknown", range: { start: toks[j].s, end: toks[end - 1].e }, blockId: "main", fromItemIndex: rels.length }, schema));
        if (toks[end]?.t === "punct" && toks[end].v === "," && t.v === "from") { j = end + 1; continue; }
        break;
      }
    }
    if ((t.t === "word" && t.v === "with") || (t.t === "punct" && t.v === "," && t.d === 0)) {
      let j = k + 1;
      if (toks[j]?.v === "recursive") j++;
      if (isName(toks[j]) && toks[j + 1]?.t === "word" && toks[j + 1].v === "as") ctes.push({ name: foldIdent(text.slice(toks[j].s, toks[j].e)), blockId: "main", columns: null, recursive: false, range: { start: toks[j].s, end: toks[j].e } });
      else if (isName(toks[j]) && toks[j + 1]?.v === "(" && toks[toks[j + 1].m + 1]?.v === "as") ctes.push({ name: foldIdent(text.slice(toks[j].s, toks[j].e)), blockId: "main", columns: null, recursive: false, range: { start: toks[j].s, end: toks[j].e } });
    }
  }
  const cteNames = new Set(ctes.map((c) => c.name));
  for (const r of rels) if (cteNames.has(r.name)) r.kind = "cte";
  let clause: CursorScope["clause"] = "other";
  for (const t of toks) {
    if (t.s >= pos) break;
    if (t.t !== "word") continue;
    if (t.v === "select") clause = "select";
    else if (t.v === "from" || t.v === "join") clause = "from";
    else if (t.v === "on") clause = "join-on";
    else if (t.v === "where") clause = "where";
    else if (t.v === "having") clause = "having";
    else if (t.v === "order") clause = "order-by";
    else if (t.v === "group") clause = "group-by";
  }
  const q = qualifierBefore(head);
  return { clause, blockId: null, visible: rels.length ? [rels] : [], ctes, outputAliases: [], qualifier: q ? { text: q, resolved: rels.find((r) => (r.alias ?? r.name) === q) ?? null } : null, confidence: "lexical" };
}

const STOP = new Set(["select", "from", "where", "join", "inner", "left", "right", "full", "outer", "cross", "natural", "on", "using", "group", "order", "by", "having", "limit", "offset", "union", "intersect", "except", "as", "lateral", "with", "recursive", "and", "or", "not", "window", "fetch", "for", "values"]);
