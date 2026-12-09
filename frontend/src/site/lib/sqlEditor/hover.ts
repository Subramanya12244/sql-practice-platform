/**
 * Hover facts for the SQL editor: what a table, alias or column refers to, with its type and keys. Pure.
 * Only facts from the catalog and from the query's own text; nothing when the name does not resolve.
 */
import type { ScopeRelation, SourceRange } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import type { ScopeInput } from "./completion";
import { fold, lex, type LexToken } from "./lexer";

export interface HoverInfo { range: SourceRange; lines: string[] }
export type ScopeFn = (sql: string, offset: number) => ScopeInput;

const kindWord = (r: ScopeRelation) => (r.kind === "cte" ? "CTE" : r.kind === "derived" || r.kind === "lateral" ? "subquery" : r.kind === "values" ? "VALUES list" : r.kind === "function" ? "function" : "table");

function keyNote(catalog: EditorCatalog | null, table: string, column: string): string {
  const notes: string[] = [];
  if (catalog?.primaryKeys?.[table]?.includes(column)) notes.push("primary key");
  const fk = catalog?.foreignKeys?.find((f) => f.table === table && f.columns[0] === column);
  if (fk) notes.push(`references ${fk.refTable}.${fk.refColumns[0]}`);
  return notes.length ? ` · ${notes.join(" · ")}` : "";
}

function describeRelation(r: ScopeRelation, catalog: EditorCatalog | null): string[] {
  const head = `${kindWord(r)} \`${r.name || r.alias || ""}\`${r.alias && r.alias !== r.name ? ` AS \`${r.alias}\`` : ""}`;
  const cols = r.columns ? r.columns.map((c) => c.name).join(", ") : "columns not known";
  const src = r.kind === "table" && r.columnsSource === "catalog" ? (catalog?.source === "static" ? " (schema file)" : " (database catalog)") : r.kind === "table" ? " (not in this database)" : "";
  return [head + src, cols];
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
    return r ? { range, lines: describeRelation(r, catalog) } : null;
  }
  // a FROM item name or alias
  for (const l of levels) for (const r of l) {
    if (r.range.start <= tok.start && tok.end <= r.range.end && (r.name === name || r.alias === name)) return { range, lines: describeRelation(r, catalog) };
  }
  // a CTE name at its definition
  const cte = scope.ctes.find((c) => c.name === name && c.range.start === tok.start);
  if (cte) return { range, lines: [`CTE \`${cte.name}\`${cte.recursive ? " (recursive)" : ""}`, cte.columns ? cte.columns.join(", ") : "columns not known"] };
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
  if (t && isRelationPosition(prev)) return { range, lines: [`table \`${t.name}\``, t.columns.map((c) => c.name).join(", ")] };
  return null;
}

function isRelationPosition(prev: LexToken | undefined): boolean {
  return !!prev && ((prev.kind === "ident" && (prev.value === "from" || prev.value === "join")) || prev.kind === "comma");
}
