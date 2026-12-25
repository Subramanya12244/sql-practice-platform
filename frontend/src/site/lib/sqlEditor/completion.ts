/**
 * Schema-, alias-, CTE- and scope-aware SQL completion. Pure: text + cursor scope + catalog in, entries out. No Monaco types,
 * so it is unit-tested directly (src/test/sqlEditorCompletion.test.ts).
 *
 * The one rule (decision S13): never offer a name that is not in the active schema or in the query's own CTEs, aliases and
 * output names. Qualified names use the qualifier PostgreSQL accepts at that point: the alias when the relation has one
 * (`p.product_name` under `FROM products p`, never `products.product_name`).
 */
import type { CursorScope, ScopeRelation } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import { fkPredicates, endsJoinTarget } from "./joinSuggest";
import { CAST_TYPES, FRAME_BOUNDS, FRAME_WORDS, PG_FUNCTIONS, PG_KEYWORDS, PG_OPERATORS, keywordsFor } from "./keywords";
import { inCommentOrString, lex, quoteIdent, wordBefore } from "./lexer";
import { callAt } from "./signature";

export { fkPredicates } from "./joinSuggest";

/**
 * `ambiguous`: a bare column name that more than one in-scope relation has. It is offered (so the learner sees why it is not
 * enough) next to the qualified `o.col` / `c.col` entries, with a detail that names the relations; `type`: a PostgreSQL type name.
 */
export type EntryKind = "column" | "table" | "cte" | "alias" | "keyword" | "function" | "join" | "ambiguous" | "type";

export interface CompletionEntry {
  label: string;
  insertText: string;
  kind: EntryKind;
  detail: string;
  /** Lower sorts first. */
  sortText: string;
  documentation?: string;
}

/** Scope as given by B's `scopeAt` or the lexical fallback (which adds `join`). */
export type ScopeInput = CursorScope & { join?: { target: ScopeRelation; before: ScopeRelation[] } | null };

/** PostgreSQL names an unnamed expression "?column?": real, but only usable quoted, so never offered. */
const offerable = (cols: ScopeRelation["columns"]) => (cols ?? []).filter((c) => c.name !== "?column?");
const qualOf = (r: ScopeRelation): string | null => (r.alias ?? (r.name || null));
const relLabel = (r: ScopeRelation) => {
  const what = r.kind === "cte" ? "CTE" : r.kind === "derived" || r.kind === "lateral" ? "subquery" : r.kind === "values" ? "VALUES" : r.kind === "function" ? "function" : "table";
  return r.alias && r.name && r.alias !== r.name ? `${what} ${r.name} AS ${r.alias}` : r.name ? `${what} ${r.name}` : `${what} ${r.alias ?? ""}`.trim();
};

/** The previous significant token before the word being typed (lower-cased ident, `"quoted"`, or punctuation), and whether the statement is empty before it. */
function context(sql: string, offset: number) {
  const w = wordBefore(sql, offset);
  let before = w.start;
  // A qualifier `x.` belongs to the word.
  if (sql[before - 1] === ".") return { prev: ".", startOfStatement: false, word: w };
  const toks = lex(sql.slice(0, before)).filter((t) => t.kind !== "comment");
  const last = toks[toks.length - 1];
  const prev = last ? (last.kind === "ident" ? last.value : last.kind === "qident" ? `"${last.value}"` : last.value) : null;
  const startOfStatement = !last || last.kind === "semi";
  return { prev, startOfStatement, word: w, prevKind: last?.kind ?? null };
}

const AGG_OK = new Set<CursorScope["clause"]>(["select", "having", "order-by"]);
const EXPR_CLAUSES = new Set<CursorScope["clause"]>(["select", "where", "group-by", "having", "order-by", "window", "join-on", "values", "other"]);
const NOT_AN_ALIAS_POSITION = new Set(["as"]);

export function complete(sql: string, offset: number, scope: ScopeInput, catalog: EditorCatalog | null): CompletionEntry[] {
  if (inCommentOrString(sql, offset)) return [];
  const ctx = context(sql, offset);
  const lowerCase = ctx.word.text.length > 0 && ctx.word.text === ctx.word.text.toLowerCase();
  const kw = (k: string) => (lowerCase ? k.toLowerCase() : k);
  const out: CompletionEntry[] = [];
  const seen = new Set<string>();
  const add = (e: CompletionEntry) => { const key = `${e.kind}:${e.label}`; if (!seen.has(key)) { seen.add(key); out.push(e); } };
  const keywords = (list: string[], sort = "5") => list.forEach((k) => add({ label: kw(k), insertText: kw(k), kind: "keyword", detail: "keyword", sortText: `${sort}${k}` }));

  // 0. Type positions: `expr::|` and `CAST(expr AS |`. Lower case after `::` unless the learner types upper case.
  if (ctx.prev === "::" || (ctx.prev === "as" && callAt(sql, ctx.word.start)?.fn.name === "CAST")) {
    const upper = ctx.word.text.length > 0 ? !lowerCase : ctx.prev !== "::";
    for (const t of CAST_TYPES) add({ label: upper ? t : t.toLowerCase(), insertText: upper ? t : t.toLowerCase(), kind: "type", detail: "PostgreSQL type", sortText: `0${t}` });
    return out;
  }

  // 1. After a qualifier: only that relation's columns. Unbound qualifier: nothing (never a look-alike table).
  if (scope.qualifier) {
    const r = scope.qualifier.resolved;
    for (const c of offerable(r?.columns ?? null)) {
      add({ label: c.name, insertText: quoteIdent(c.name), kind: "column", detail: `${scope.qualifier.text}.${c.name}${c.type ? ` : ${c.type}` : ""}`, sortText: `1${c.name}`, documentation: relLabel(r!) });
    }
    return out;
  }
  if (ctx.startOfStatement) { keywords(keywordsFor("start"), "1"); return out; }
  if (ctx.prev && NOT_AN_ALIAS_POSITION.has(ctx.prev)) return out; // naming something new: nothing to suggest

  const level0 = scope.visible[0] ?? [];
  const outer = scope.visible.slice(1);

  // 2. FROM item position: tables of the schema and visible CTEs.
  const expectsRelation = scope.clause === "from" && (ctx.prev === "from" || ctx.prev === "join" || ctx.prev === "," || ctx.prev === "lateral");
  if (expectsRelation) {
    for (const c of scope.ctes) {
      add({ label: c.name, insertText: quoteIdent(c.name), kind: "cte", detail: `CTE${c.recursive ? " (recursive)" : ""}`, documentation: c.columns ? `columns: ${c.columns.join(", ")}` : "columns not known yet", sortText: `0${c.name}` });
    }
    for (const t of catalog?.tables ?? []) {
      if (scope.ctes.some((c) => c.name === t.name)) continue; // a CTE hides the table of the same name
      add({ label: t.name, insertText: quoteIdent(t.name), kind: "table", detail: `table · ${t.columns.length} columns`, documentation: t.columns.map((c) => c.name).join(", "), sortText: `1${t.name}` });
    }
    if (ctx.prev !== "lateral") keywords(["LATERAL"], "6");
    return out;
  }
  if (scope.clause === "from") {
    // After a FROM item: its alias position or the next keyword. Right after `JOIN t [alias]`, also `ON` + real foreign-key predicates.
    const w = ctx.word.text.toLowerCase();
    if (catalog?.foreignKeys?.length && "on".startsWith(w) && endsJoinTarget(sql, ctx.word.start)) {
      const join = scope.join ?? deriveJoin(level0, offset);
      if (join) {
        for (const p of fkPredicates(join.target, join.before, catalog)) {
          const text = `${kw("ON")} ${p}`;
          add({ label: text, insertText: text, kind: "join", detail: "foreign key join", documentation: `Joins on the declared foreign key ${p}.`, sortText: `0${p}` });
        }
      }
    }
    keywords(keywordsFor("after-relation"));
    return out;
  }

  // 3. JOIN ... ON: predicates from real foreign keys between the joined relation and the ones before it.
  if (scope.clause === "join-on") {
    const join = scope.join ?? deriveJoin(level0, offset);
    if (join && catalog?.foreignKeys?.length) {
      for (const p of fkPredicates(join.target, join.before, catalog)) add({ label: p, insertText: p, kind: "join", detail: "foreign key", sortText: `0${p}` });
    }
  }

  if (EXPR_CLAUSES.has(scope.clause) || scope.clause === "with") {
    // 4. Columns in scope, with the qualifier PostgreSQL accepts.
    const counts = new Map<string, number>();
    const owners = new Map<string, string[]>();
    for (const r of level0) for (const c of offerable(r.columns)) {
      counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
      const q = qualOf(r);
      if (q) owners.set(c.name, [...(owners.get(c.name) ?? []), q]);
    }
    const single = level0.length === 1;
    for (const r of level0) {
      const q = qualOf(r);
      for (const c of offerable(r.columns)) {
        const type = c.type ? ` : ${c.type}` : "";
        if (single || counts.get(c.name) === 1 || !q) {
          add({ label: c.name, insertText: quoteIdent(c.name), kind: "column", detail: `${q ? `${q}.` : ""}${c.name}${type}`, documentation: relLabel(r), sortText: `1${c.name}` });
        }
        else if (q && !seen.has(`ambiguous:${c.name}`)) {
          // In more than one relation: PostgreSQL would reject the bare name ("column reference is ambiguous").
          const where = [...new Set(owners.get(c.name) ?? [])].join(", ");
          add({ label: c.name, insertText: quoteIdent(c.name), kind: "ambiguous", detail: `ambiguous: in ${where}`, documentation: `Several relations have ${c.name}: pick a qualified entry (${(owners.get(c.name) ?? []).map((o) => `${o}.${c.name}`).join(", ")}).`, sortText: `8${c.name}` });
        }
        if (!single && q) add({ label: `${q}.${c.name}`, insertText: `${quoteIdent(q)}.${quoteIdent(c.name)}`, kind: "column", detail: `${c.name}${type}`, documentation: relLabel(r), sortText: `2${q}.${c.name}` });
      }
      if (q) add({ label: q, insertText: quoteIdent(q), kind: "alias", detail: relLabel(r), sortText: `3${q}` });
    }
    // Correlated references: outer relations, always qualified.
    for (const level of outer) for (const r of level) {
      const q = qualOf(r);
      if (!q) continue;
      add({ label: q, insertText: quoteIdent(q), kind: "alias", detail: `outer query · ${relLabel(r)}`, sortText: `3${q}` });
      for (const c of offerable(r.columns)) add({ label: `${q}.${c.name}`, insertText: `${quoteIdent(q)}.${quoteIdent(c.name)}`, kind: "column", detail: `outer query${c.type ? ` : ${c.type}` : ""}`, documentation: relLabel(r), sortText: `4${q}.${c.name}` });
    }
    // Nothing in FROM yet (SELECT written first): the schema's columns, unqualified, with the tables that have them.
    if (level0.length === 0 && outer.length === 0 && scope.clause === "select") {
      const owners = new Map<string, string[]>();
      for (const t of catalog?.tables ?? []) for (const c of t.columns) owners.set(c.name, [...(owners.get(c.name) ?? []), t.name]);
      for (const [name, tables] of owners) add({ label: name, insertText: quoteIdent(name), kind: "column", detail: `in ${tables.join(", ")}`, sortText: `6${name}` });
    }
    // Output names of this SELECT (ORDER BY / GROUP BY only).
    for (const a of scope.outputAliases) add({ label: a.name, insertText: quoteIdent(a.name), kind: "alias", detail: "output column of this SELECT", sortText: `1${a.name}` });
    // Inside `OVER (` (a window specification): frame words first, no aggregates or window functions, no clause keywords.
    const before = sql.slice(Math.max(0, offset - 400), ctx.word.start);
    const inOver = /\bover\s*\([^()]*$/i.test(before);
    // 5. Functions, by clause (no aggregates in WHERE / JOIN ON / GROUP BY; window functions only in SELECT and ORDER BY).
    for (const f of PG_FUNCTIONS) {
      if (f.kind === "aggregate" && (!AGG_OK.has(scope.clause) || inOver)) continue;
      if (f.kind === "window" && ((scope.clause !== "select" && scope.clause !== "order-by") || inOver)) continue;
      add({ label: kw(f.name), insertText: kw(f.name), kind: "function", detail: f.kind === "scalar" ? "function" : `${f.kind} function`, documentation: `${f.signature}\n${f.doc}`, sortText: `7${f.name}` });
    }
    // 6. Keywords for this clause.
    if (inOver || scope.clause === "window") {
      if (/\b(rows|range|groups)\s+between\s+(\w+\s+)*$/i.test(before) && !/\band\s+\w+\s+\w+\s*$/i.test(before)) keywords(FRAME_BOUNDS, "0");
      keywords(FRAME_WORDS, "0");
      if (inOver) return out;
    }
    // Operators after an operand (a column, a literal, a closing parenthesis), only when nothing is typed yet.
    if (!ctx.word.text && OPERAND_KINDS.has(ctx.prevKind ?? "") && !(ctx.prevKind === "ident" && KEYWORD_SET.has(ctx.prev ?? ""))) {
      for (const o of PG_OPERATORS) add({ label: o.op, insertText: o.op, kind: "keyword", detail: `operator · ${o.doc}`, sortText: `8${o.op}` });
    }
    keywords(keywordsFor(scope.clause));
  }
  return out;
}

const OPERAND_KINDS = new Set(["ident", "qident", "number", "string", "rparen"]);
const KEYWORD_SET = new Set<string>(PG_KEYWORDS.map((k) => k.toLowerCase()));

/** In JOIN ... ON: the relation whose ON holds the cursor is the last FROM item starting before the cursor. */
function deriveJoin(level0: ScopeRelation[], offset: number): { target: ScopeRelation; before: ScopeRelation[] } | null {
  const started = level0.filter((r) => r.range.start < offset).sort((a, b) => a.fromItemIndex - b.fromItemIndex);
  const target = started[started.length - 1];
  return target ? { target, before: started.slice(0, -1) } : null;
}
