/**
 * Hover facts for the SQL editor: what a table, alias, CTE or column refers to (type, source relation, nullability, keys), what
 * a built-in function does, and one plain sentence for keywords learners trip on (HAVING, DISTINCT ON, window frames). Pure, and
 * the same text in Monaco and CodeMirror. Only facts from the catalog and from the query's own text; nothing when a name does not
 * resolve.
 */
import type { ScopeRelation, SourceRange } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import type { ScopeInput } from "./completion";
import { findFunction } from "./keywords";
import { fold, lex, type LexToken } from "./lexer";
import { scopeFor } from "./service";

export interface HoverInfo { range: SourceRange; lines: string[] }
export type ScopeFn = (sql: string, offset: number) => ScopeInput;

const kindWord = (r: ScopeRelation) => (r.kind === "cte" ? "CTE" : r.kind === "derived" || r.kind === "lateral" ? "subquery" : r.kind === "values" ? "VALUES list" : r.kind === "function" ? "function" : "table");

function keyNote(catalog: EditorCatalog | null, table: string, column: string): string {
  const notes: string[] = [];
  if (catalog?.primaryKeys?.[table]?.includes(column)) notes.push("primary key");
  const fk = catalog?.foreignKeys?.find((f) => f.table === table && f.columns[0] === column);
  if (fk) notes.push(`references ${fk.refTable}.${fk.refColumns[0]}`);
  const nullable = catalog?.tables.find((t) => t.name === table)?.columns.find((c) => c.name === column)?.nullable;
  if (nullable === false) notes.push("NOT NULL");
  else if (nullable === true) notes.push("nullable");
  return notes.length ? ` · ${notes.join(" · ")}` : "";
}

/** Primary and foreign keys of a catalog table, as one line ("" when the catalog declares none). */
function tableKeys(catalog: EditorCatalog | null, table: string): string {
  const parts: string[] = [];
  const pk = catalog?.primaryKeys?.[table];
  if (pk?.length) parts.push(`primary key (${pk.join(", ")})`);
  const fks = (catalog?.foreignKeys ?? []).filter((f) => f.table === table).map((f) => `${f.columns.join(", ")} → ${f.refTable}.${f.refColumns.join(", ")}`);
  if (fks.length) parts.push(`foreign keys: ${fks.join("; ")}`);
  return parts.join(" · ");
}

function describeRelation(r: ScopeRelation, catalog: EditorCatalog | null, sql: string, ctes: ScopeInput["ctes"]): string[] {
  const head = `${kindWord(r)} \`${r.name || r.alias || ""}\`${r.alias && r.alias !== r.name ? ` AS \`${r.alias}\`` : ""}`;
  const cols = r.columns ? `${r.columns.length} column${r.columns.length === 1 ? "" : "s"}: ${r.columns.map((c) => c.name).join(", ")}` : "columns not known";
  const src = r.kind === "table" && r.columnsSource === "catalog" ? (catalog?.source === "static" ? " (schema file)" : " (database catalog)") : r.kind === "table" ? " (not in this database)" : "";
  const lines = [head + src, cols];
  if (r.kind === "table") { const k = tableKeys(catalog, r.name); if (k) lines.push(k); }
  if (r.kind === "cte") {
    const def = ctes.find((c) => c.name === r.name);
    if (def) lines.push(...ctePreview(sql, def.range.start));
  }
  return lines;
}

/** The first lines of a CTE's body (`name [(cols)] AS [NOT] [MATERIALIZED] ( body )`), as preview lines; [] when not found. */
export function ctePreview(sql: string, nameStart: number, maxLines = 3): string[] {
  const toks = lex(sql.slice(nameStart)).filter((t) => t.kind !== "comment");
  let i = 1;
  const skipParens = () => { let d = 0; for (; i < toks.length; i++) { if (toks[i].kind === "lparen") d++; else if (toks[i].kind === "rparen" && --d === 0) { i++; return; } } };
  if (toks[i]?.kind === "lparen") skipParens();
  if (!(toks[i]?.kind === "ident" && toks[i].value === "as")) return [];
  i++;
  while (toks[i]?.kind === "ident" && (toks[i].value === "not" || toks[i].value === "materialized")) i++;
  if (toks[i]?.kind !== "lparen") return [];
  const open = toks[i];
  let d = 0;
  let end = sql.length - nameStart;
  for (; i < toks.length; i++) {
    if (toks[i].kind === "lparen") d++;
    else if (toks[i].kind === "rparen" && --d === 0) { end = toks[i].start; break; }
  }
  const body = sql.slice(nameStart + open.end, nameStart + end).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!body.length) return [];
  const shown = body.slice(0, maxLines).map((l) => (l.length > 80 ? `${l.slice(0, 79)}…` : l));
  if (body.length > maxLines) shown[shown.length - 1] += " …";
  return [`\`${shown.join(" ⏎ ")}\``];
}

/**
 * One sentence for the keywords learners most often misread. Keys are lower-case single words, or two words for phrases whose
 * meaning differs from the first word alone (`distinct on`, `is distinct`).
 */
export const KEYWORD_DOCS: Record<string, string> = {
  having: "HAVING filters groups after GROUP BY and aggregation; WHERE filters rows before grouping, so aggregates belong in HAVING.",
  distinct: "DISTINCT removes duplicate result rows, comparing every selected column (NULLs count as equal here).",
  "distinct on": "DISTINCT ON (expr) keeps the first row of each group of equal expr values; ORDER BY must start with expr to choose which row.",
  "is distinct": "IS DISTINCT FROM compares like <> but treats NULL as a value: NULL IS DISTINCT FROM 1 is true, never NULL.",
  over: "OVER turns a function into a window function: it sees a window of related rows without collapsing them into one.",
  partition: "PARTITION BY splits rows into independent windows; the window function restarts for each partition.",
  rows: "ROWS frames count physical rows around the current row (ROWS BETWEEN 2 PRECEDING AND CURRENT ROW = this row and the two before).",
  range: "RANGE frames use values of the ORDER BY column: rows tied with the current row are all inside the frame (the default frame).",
  groups: "GROUPS frames count groups of tied ORDER BY values (peer groups) instead of single rows.",
  unbounded: "UNBOUNDED PRECEDING / FOLLOWING extends the frame to the first / last row of the partition.",
  preceding: "n PRECEDING starts (or ends) the frame n rows, values or groups before the current row.",
  following: "n FOLLOWING ends (or starts) the frame n rows, values or groups after the current row.",
  exclude: "EXCLUDE removes the current row, its peers (GROUP) or only its peers (TIES) from the window frame.",
  lateral: "LATERAL lets a subquery or function in FROM refer to columns of the FROM items listed before it (run once per row).",
  filter: "FILTER (WHERE ...) after an aggregate counts only the rows that pass the condition, e.g. COUNT(*) FILTER (WHERE paid).",
  within: "WITHIN GROUP (ORDER BY ...) gives an ordered-set aggregate such as PERCENTILE_CONT the order it needs.",
  union: "UNION stacks the rows of two queries with matching columns and removes duplicates; UNION ALL keeps them (and is faster).",
  intersect: "INTERSECT keeps only rows that both queries return.",
  except: "EXCEPT keeps rows of the first query that the second query does not return.",
  recursive: "WITH RECURSIVE lets a CTE refer to itself: an anchor query UNION [ALL] a step query, repeated until no new rows appear.",
  materialized: "MATERIALIZED computes the CTE once and reuses the result; NOT MATERIALIZED lets the planner inline it into the query.",
  exists: "EXISTS (subquery) is true when the subquery returns at least one row; its select list is never evaluated.",
  using: "JOIN ... USING (col) joins on equal columns of the same name and outputs that column once.",
  natural: "NATURAL JOIN joins on every column name the two tables share; risky, because adding a column changes the join.",
  rollup: "ROLLUP (a, b) adds subtotal rows for (a) and a grand total row to the grouped result.",
  cube: "CUBE (a, b) adds subtotal rows for every combination of the listed columns.",
  grouping: "GROUPING SETS lists the exact groupings to compute in one pass; GROUPING(col) tells subtotal rows apart.",
  nulls: "NULLS FIRST / NULLS LAST sets where NULLs sort; by default they come last in ascending and first in descending order.",
  window: "WINDOW w AS (...) names a window specification so several functions can share it with OVER w.",
  ilike: "ILIKE is LIKE without case sensitivity (a PostgreSQL extension).",
};

function keywordDoc(tok: LexToken, prev: LexToken | undefined, next: LexToken | undefined): string | null {
  if (tok.kind !== "ident") return null;
  const word = (t: LexToken | undefined) => (t && t.kind === "ident" ? t.value : "");
  if (tok.value === "distinct" && (word(prev) === "is" || word(prev) === "not")) return KEYWORD_DOCS["is distinct"];
  if (tok.value === "distinct" && word(next) === "on") return KEYWORD_DOCS["distinct on"];
  if (tok.value === "on" && word(prev) === "distinct") return KEYWORD_DOCS["distinct on"];
  return KEYWORD_DOCS[tok.value] ?? null;
}

/** Hover facts at `offset` with the editor's usual scope lookup (parser-backed when loaded, lexical otherwise). Both engines show this. */
export function hoverInfo(sql: string, offset: number, catalog: EditorCatalog | null): HoverInfo | null {
  return hoverAt(sql, offset, (s, o) => scopeFor(s, o, catalog), catalog);
}

export function hoverAt(sql: string, offset: number, scopeFn: ScopeFn, catalog: EditorCatalog | null): HoverInfo | null {
  const toks = lex(sql).filter((t) => t.kind !== "comment");
  const idx = toks.findIndex((t) => t.start <= offset && offset < t.end);
  const tok = toks[idx];
  if (!tok || (tok.kind !== "ident" && tok.kind !== "qident")) return null;
  const range = { start: tok.start, end: tok.end };
  const name = fold(tok);
  const prev = toks[idx - 1];
  const next = toks[idx + 1];
  // Scope at the token's start: the word is not skipped, a qualifier before it is detected.
  const scope = scopeFn(sql, tok.start);
  const levels = scope.visible;
  const findQual = (q: string) => { for (const l of levels) { const r = l.find((x) => (x.alias ?? x.name) === q); if (r) return r; } return null; };

  // q.column
  if (prev?.kind === "dot" && scope.qualifier) {
    const r = scope.qualifier.resolved;
    const c = r?.columns?.find((x) => x.name === name);
    if (!r || !c) return null;
    const origin = c.origin && (c.origin.relation !== r.name || c.origin.column !== c.name) ? ` · from ${c.origin.relation}.${c.origin.column}` : "";
    return { range, lines: [`column \`${scope.qualifier.text}.${c.name}\`${c.type ? ` : ${c.type}` : ""}${r.kind === "table" ? keyNote(catalog, r.name, c.name) : ""}`, `${kindWord(r)} ${r.name || r.alias}${c.derived ? " · computed in this query" : ""}${origin}`] };
  }
  // qualifier itself (x in x.col)
  if (next?.kind === "dot") {
    const r = findQual(name);
    return r ? { range, lines: describeRelation(r, catalog, sql, scope.ctes) } : null;
  }
  // a built-in function call: signature and what it does
  if (tok.kind === "ident" && next?.kind === "lparen") {
    const fn = findFunction(tok.value);
    if (fn) return { range, lines: [`\`${fn.signature}\` · ${fn.kind === "scalar" ? "function" : `${fn.kind} function`}`, fn.doc] };
  }
  // a FROM item name or alias
  for (const l of levels) for (const r of l) {
    if (r.range.start <= tok.start && tok.end <= r.range.end && (r.name === name || r.alias === name)) return { range, lines: describeRelation(r, catalog, sql, scope.ctes) };
  }
  // a CTE name at its definition
  const cte = scope.ctes.find((c) => c.name === name && c.range.start === tok.start);
  if (cte) return { range, lines: [`CTE \`${cte.name}\`${cte.recursive ? " (recursive)" : ""}`, cte.columns ? cte.columns.join(", ") : "columns not known", ...ctePreview(sql, cte.range.start)] };
  // an unqualified column: unique in the innermost level that has it
  for (const l of levels) {
    const hits = l.flatMap((r) => (r.columns ?? []).filter((c) => c.name === name).map((c) => ({ r, c })));
    if (hits.length === 1) {
      const { r, c } = hits[0];
      return { range, lines: [`column \`${c.name}\`${c.type ? ` : ${c.type}` : ""}${r.kind === "table" ? keyNote(catalog, r.name, c.name) : ""}`, `${kindWord(r)} ${r.name || r.alias}${l !== levels[0] ? " · outer query" : ""}`] };
    }
    if (hits.length > 1) return { range, lines: [`\`${name}\` is in ${hits.map((h) => h.r.alias ?? h.r.name).join(", ")}: qualify it to choose one`] };
  }
  // a table of the schema named anywhere
  const t = catalog?.tables.find((x) => x.name === name);
  if (t && isRelationPosition(prev)) {
    const keys = tableKeys(catalog, t.name);
    return { range, lines: [`table \`${t.name}\``, `${t.columns.length} columns: ${t.columns.map((c) => c.name).join(", ")}`, ...(keys ? [keys] : [])] };
  }
  // a keyword learners often misread: one plain sentence
  const doc = keywordDoc(tok, prev, next);
  return doc ? { range, lines: [`\`${tok.value.toUpperCase()}\``, doc] } : null;
}

function isRelationPosition(prev: LexToken | undefined): boolean {
  return !!prev && ((prev.kind === "ident" && (prev.value === "from" || prev.value === "join")) || prev.kind === "comma");
}
