/**
 * Quick fixes for what PostgreSQL itself reported before a run (the `df-prepare` check, sqlCheck.ts). Pure: no Monaco, no DOM.
 * Loaded on demand by the two watchers (lib/editor/prepareWatch.ts for CodeMirror, `watchPrepareChecks` in languageService.ts for
 * Monaco) when a diagnostic has one of the codes in `PREPARE_FIX_CODES` (sqlLint.ts), so it never sits in an editor chunk.
 *
 * Every fix is deterministic and opt-in (docs/editor-debug/ARCHITECTURE.md §Quick fixes): it is offered only when the SQLSTATE, the
 * tokens (lexer.ts) and the catalog agree; when in doubt nothing is offered. Fixes that change which data is read carry
 * `confirm: true` so the editor asks first:
 * - 42601 at a reserved word that the catalog has as a table or column name: quote it (`order` → `"order"`);
 * - 42702 ambiguous column: one fix per FROM item whose table has the column ("changes which table the column is read from");
 * - 42703 unknown column / 42P01 unknown table: the closest catalog name (or CTE name) within edit distance 2.
 */
import type { QuickFix } from "../editor/api";
import { RESERVED, fold, lex, quoteIdent, type LexToken } from "./lexer";
import { cteNames, relationsAt } from "./navigation";

/** The part of the editor catalog the fixes need (EditorCatalog and errorHelp's ErrorContext catalog both fit). */
export interface CatalogNames { tables: { name: string; columns: { name: string }[] }[] }

export interface PrepareDiagnosticLike {
  from: number;
  to: number;
  message: string;
  code?: string;
  /** PostgreSQL's message without the learner hint. */
  raw?: string;
}

const isName = (t: LexToken | undefined): t is LexToken => !!t && (t.kind === "ident" || t.kind === "qident");

/** Levenshtein distance, giving up (returning max + 1) once it is certain to exceed `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** The name token PostgreSQL pointed at: the token at `from`, or one of the next few (a qualified `p.nmae` is reported at `p`). */
function nameToken(toks: LexToken[], from: number, name: string): LexToken | null {
  const i = toks.findIndex((t) => t.end > from);
  if (i < 0) return null;
  for (let k = i; k < Math.min(toks.length, i + 4); k++) if (isName(toks[k]) && fold(toks[k]) === name) return toks[k];
  return null;
}

/** The candidates closest to `name` (distance 1 or 2), best first, at most three. */
function closest(name: string, candidates: Iterable<string>): string[] {
  const scored = [...new Set(candidates)].map((c) => ({ c, d: editDistance(name, c) })).filter((x) => x.d > 0 && x.d <= 2);
  if (!scored.length) return [];
  const best = Math.min(...scored.map((x) => x.d));
  return scored.filter((x) => x.d === best).map((x) => x.c).sort().slice(0, 3);
}

const tableOf = (catalog: CatalogNames, name: string | null) => (name ? catalog.tables.find((t) => t.name === name) ?? null : null);

/** Quick fixes for one pre-run diagnostic. Empty when nothing is certain. */
export function fixesForPrepare(d: PrepareDiagnosticLike, text: string, catalog: CatalogNames | null | undefined): QuickFix[] {
  if (!catalog || !d.code) return [];
  const raw = (d.raw ?? d.message).split("\n")[0];
  const toks = lex(text).filter((t) => t.kind !== "comment");
  const prevOf = (t: LexToken) => toks[toks.indexOf(t) - 1];
  const nextOf = (t: LexToken) => toks[toks.indexOf(t) + 1];

  if (d.code === "42601") {
    const word = /syntax error at or near "([^"]+)"/.exec(raw)?.[1]?.toLowerCase();
    if (!word || !RESERVED.has(word)) return [];
    const known = catalog.tables.some((t) => t.name === word || t.columns.some((c) => c.name === word));
    const tok = known ? nameToken(toks, d.from, word) : null;
    if (!tok || tok.kind !== "ident" || prevOf(tok)?.kind === "dot") return [];
    const next = nextOf(tok);
    if ((word === "order" || word === "group") && next?.kind === "ident" && next.value === "by") return [];
    return [{ title: `Quote "${word}" as a name`, edits: [{ from: tok.start, to: tok.end, text: `"${word}"` }] }];
  }

  if (d.code === "42702") {
    const col = /column reference "([^"]+)" is ambiguous/.exec(raw)?.[1];
    const tok = col ? nameToken(toks, d.from, col) : null;
    if (!col || !tok || prevOf(tok)?.kind === "dot") return [];
    return relationsAt(text, tok.start)
      .filter((r) => tableOf(catalog, r.name)?.columns.some((c) => c.name === col))
      .map((r) => ({
        title: `Read "${col}" from ${r.alias ? `${r.name} (${r.qualifier})` : r.name}`,
        edits: [{ from: tok.start, to: tok.start, text: `${r.alias ? r.qualifier : quoteIdent(r.name!)}.` }],
        confirm: true,
      }));
  }

  if (d.code === "42703") {
    const m = /column (?:"([^"]+)"|(\S+)) does not exist/.exec(raw);
    if (!m) return [];
    let qualifier: string | null = null;
    let col = m[1] ?? m[2];
    if (!m[1] && col.includes(".")) { qualifier = col.slice(0, col.lastIndexOf(".")); col = col.slice(col.lastIndexOf(".") + 1); }
    const tok = nameToken(toks, d.from, col);
    if (!tok) return [];
    const rels = relationsAt(text, tok.start).filter((r) => !qualifier || r.qualifier.toLowerCase() === qualifier.toLowerCase() || r.alias === qualifier || r.name === qualifier);
    const tables = rels.map((r) => tableOf(catalog, r.name)).filter((t): t is CatalogNames["tables"][number] => !!t);
    if (!tables.length) return [];
    const where = new Map<string, string[]>();
    for (const t of tables) for (const c of t.columns) where.set(c.name, [...(where.get(c.name) ?? []), t.name]);
    return closest(col, where.keys()).map((c) => ({
      title: tables.length > 1 ? `Change to "${c}" (${where.get(c)!.join(", ")})` : `Change to "${c}"`,
      edits: [{ from: tok.start, to: tok.end, text: quoteIdent(c) }],
      confirm: true,
    }));
  }

  if (d.code === "42P01") {
    let name = /relation "([^"]+)" does not exist/.exec(raw)?.[1];
    if (!name) return [];
    if (name.includes(".")) name = name.slice(name.lastIndexOf(".") + 1);
    const tok = nameToken(toks, d.from, name);
    if (!tok) return [];
    return closest(name, [...catalog.tables.map((t) => t.name), ...cteNames(text)]).map((t) => ({
      title: `Change to "${t}"`,
      edits: [{ from: tok.start, to: tok.end, text: quoteIdent(t) }],
      confirm: true,
    }));
  }
  return [];
}

/** The same diagnostics, each with its fixes attached when there are some. */
export function withPrepareFixes<T extends PrepareDiagnosticLike>(list: readonly T[], text: string, catalog: CatalogNames | null | undefined): (T & { fixes?: QuickFix[] })[] {
  return list.map((d) => {
    const fixes = fixesForPrepare(d, text, catalog);
    return fixes.length ? { ...d, fixes } : d;
  });
}
