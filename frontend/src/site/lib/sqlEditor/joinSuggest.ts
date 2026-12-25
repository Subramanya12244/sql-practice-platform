/**
 * Foreign-key join suggestions for the SQL editor. Pure. Predicates come only from declared foreign keys in the catalog (the live
 * database's `getKeys`, or the schema file's fk entries): no name-similarity guesses such as "customer_id looks like a key".
 */
import type { ScopeRelation } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import { RESERVED, lex, quoteIdent } from "./lexer";

const qualOf = (r: ScopeRelation): string | null => (r.alias ?? (r.name || null));

/** `a.col = b.ref` for every declared foreign key between the joined table and an earlier table (both directions). */
export function fkPredicates(target: ScopeRelation, before: ScopeRelation[], catalog: EditorCatalog): string[] {
  const out: string[] = [];
  const qt = qualOf(target);
  if (target.kind !== "table" || !qt) return out;
  for (const b of before) {
    const qb = qualOf(b);
    if (b.kind !== "table" || !qb || qb === qt) continue;
    for (const fk of catalog.foreignKeys ?? []) {
      if (fk.columns.length !== 1) continue;
      const [col] = fk.columns;
      const [ref] = fk.refColumns;
      if (fk.table === target.name && fk.refTable === b.name) out.push(`${quoteIdent(qt)}.${quoteIdent(col)} = ${quoteIdent(qb)}.${quoteIdent(ref)}`);
      if (fk.table === b.name && fk.refTable === target.name) out.push(`${quoteIdent(qt)}.${quoteIdent(ref)} = ${quoteIdent(qb)}.${quoteIdent(col)}`);
    }
  }
  return [...new Set(out)];
}

/**
 * True when the text before `end` finishes a JOIN target: `JOIN t`, `JOIN t x`, `JOIN t AS x`, `JOIN s.t x` (the place where
 * `ON ...` comes next). Lexical and cheap; comments are ignored.
 */
export function endsJoinTarget(sql: string, end: number): boolean {
  const toks = lex(sql.slice(Math.max(0, end - 300), end)).filter((t) => t.kind !== "comment");
  let names = 0;
  let sawAs = false;
  for (let i = toks.length - 1; i >= 0 && i >= toks.length - 7; i--) {
    const t = toks[i];
    if (t.kind === "ident" && t.value === "join") return names > 0 && !(sawAs && names < 2);
    if (t.kind === "ident" && t.value === "as") { if (sawAs) return false; sawAs = true; continue; }
    if (t.kind === "dot") continue;
    if (t.kind === "qident" || (t.kind === "ident" && !RESERVED.has(t.value) && t.value !== "lateral")) { names++; if (names > 3) return false; continue; }
    return false;
  }
  return false;
}
