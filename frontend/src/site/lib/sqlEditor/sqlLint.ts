/**
 * Deterministic SQL lint for the editor (owner `sql-lint`, docs/editor-debug/ARCHITECTURE.md §Quick fixes). Pure: no Monaco, no DOM.
 *
 * One rule today: comparing with NULL (`= NULL`, `<> NULL`, `!= NULL`) is never true in SQL, so the learner gets a warning and an
 * opt-in fix to `IS NULL` / `IS NOT NULL`. It reads the token stream from lexer.ts, never a regex over raw text, so strings, comments
 * and "quoted" identifiers are never flagged. Assignments are left alone: `UPDATE t SET a = NULL`, `ON CONFLICT … DO UPDATE SET`,
 * the `SET name = …` statement, and parameter defaults in `CREATE FUNCTION / PROCEDURE`.
 *
 * Two more rules, each only when the tokens make it certain (PostgreSQL would reject the text as written):
 * - a missing comma between select-list items on separate lines (`SELECT a⏎ b⏎ c`, or `SELECT a⏎ t.b`); `SELECT a⏎ b` alone is
 *   valid SQL (b is an alias of a), so it is never flagged;
 * - a reserved word used as a table name after FROM / JOIN, or alone as a select-list item, when the catalog has a table or column
 *   with exactly that name: the fix quotes it. Needs the catalog (second argument); without it the rule is off.
 * Fixes for what the pre-run PREPARE check reports live in quickFixes.ts (loaded on demand for `PREPARE_FIX_CODES`).
 */
import type { EditorDiagnostic } from "../editor/api";
import { RESERVED, lex, type LexToken } from "./lexer";

export const SQL_LINT_OWNER = "sql-lint";
export const NULL_COMPARE_CODE = "sql-null-compare";
export const MISSING_COMMA_CODE = "sql-missing-comma";
export const RESERVED_NAME_CODE = "sql-reserved-name";
/** SQLSTATEs of pre-run diagnostics that quickFixes.ts may have a fix for (syntax at a reserved word, ambiguous / unknown names). */
export const PREPARE_FIX_CODES: ReadonlySet<string> = new Set(["42601", "42702", "42703", "42P01"]);

/** The part of the editor catalog the reserved-name rule needs (EditorCatalog fits). */
export interface LintCatalog { tables: { name: string; columns: { name: string }[] }[] }
const EXPLANATION = "In SQL, comparing with NULL using = or <> is never true; NULL means unknown. Use IS NULL / IS NOT NULL.";

/** Words that end a SET assignment list at its own parenthesis depth. */
const SET_LIST_END = new Set(["where", "from", "returning", "on", "select", "values"]);

/**
 * Lint `text`. Offsets are 0-based into `text`; the caller stamps `version` before publishing (lib/editor/versioned.ts).
 * Texts over 40,000 characters are not linted (same limit as the parser watcher).
 */
export function lintSql(text: string, catalog?: LintCatalog | null): EditorDiagnostic[] {
  if (!text.trim() || text.length > 40_000) return [];
  const tokens = lex(text).filter((t) => t.kind !== "comment");
  const out: EditorDiagnostic[] = [];
  const lists = selectLists(tokens);
  for (const items of lists) for (const item of items) { const d = missingComma(text, item); if (d) out.push(d); }
  if (catalog?.tables.length) out.push(...reservedNames(tokens, lists, catalog));
  let depth = 0;
  let stmtStart = 0;
  // The paren depth of the SET list we are in (null: not in one), and whether this statement defines a function / procedure.
  let setDepth: number | null = null;
  let routine = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "semi") { depth = 0; stmtStart = i + 1; setDepth = null; routine = false; continue; }
    if (t.kind === "lparen") { depth++; continue; }
    if (t.kind === "rparen") {
      depth = Math.max(0, depth - 1);
      if (setDepth !== null && depth < setDepth) setDepth = null;
      continue;
    }
    if (t.kind === "ident") {
      if (i - stmtStart <= 3 && (t.value === "function" || t.value === "procedure") && tokens[stmtStart]?.value === "create") routine = true;
      if (t.value === "set") setDepth = depth;
      else if (setDepth === depth && SET_LIST_END.has(t.value)) setDepth = null;
      continue;
    }
    if (t.kind !== "op" || (t.value !== "=" && t.value !== "<>" && t.value !== "!=")) continue;
    const nul = tokens[i + 1];
    if (!nul || nul.kind !== "ident" || nul.value !== "null") continue;
    // NULL::type, NULL.x or NULL( … ) is not the bare literal this rule (and its fix) is about.
    const after = tokens[i + 2];
    if (after && (after.kind === "dot" || after.kind === "lparen" || (after.kind === "op" && after.value.startsWith("::")))) continue;
    if (routine) continue;
    if (t.value === "=" && setDepth === depth && isAssignmentTarget(tokens, i)) continue;
    out.push(nullCompare(text, t, nul));
  }
  return out.sort((a, b) => a.from - b.from);
}

/** True when the tokens before the `=` at `eq` are a column reference that directly follows SET or a comma in the SET list. */
function isAssignmentTarget(tokens: LexToken[], eq: number): boolean {
  let j = eq - 1;
  // col, t.col, "Col", col[1] are all assignment targets.
  if (tokens[j]?.kind === "op" && tokens[j].value === "]") {
    while (j >= 0 && !(tokens[j].kind === "op" && tokens[j].value === "[")) j--;
    j--;
  }
  if (!tokens[j] || (tokens[j].kind !== "ident" && tokens[j].kind !== "qident")) return false;
  j--;
  while (tokens[j]?.kind === "dot" && (tokens[j - 1]?.kind === "ident" || tokens[j - 1]?.kind === "qident")) j -= 2;
  const before = tokens[j];
  return !!before && (before.kind === "comma" || (before.kind === "ident" && before.value === "set"));
}

function nullCompare(text: string, op: LexToken, nul: LexToken): EditorDiagnostic {
  const raw = text.slice(nul.start, nul.end);
  const lower = raw === raw.toLowerCase();
  const not = op.value !== "=";
  const words = lower ? (not ? "is not null" : "is null") : not ? "IS NOT NULL" : "IS NULL";
  // `a=NULL`: the operator touches the operand, so the keyword needs a space before it.
  const replacement = op.start > 0 && !/\s/.test(text[op.start - 1]) ? ` ${words}` : words;
  const shown = not ? "IS NOT NULL" : "IS NULL";
  return {
    from: op.start,
    to: nul.end,
    severity: "warning",
    message: `Comparing with NULL using ${op.value} is never true. Use ${shown}.`,
    source: "lint",
    code: NULL_COMPARE_CODE,
    explanation: EXPLANATION,
    fixes: [{ title: `Replace with ${shown}`, edits: [{ from: op.start, to: nul.end, text: replacement }] }],
  };
}

/* ───────────────────────────── select lists ───────────────────────────── */

/** Words that end a select list at its own parenthesis depth (GROUP / ORDER only when BY follows). */
const LIST_END = new Set(["from", "into", "where", "limit", "offset", "fetch", "window", "having", "union", "intersect", "except", "for", "returning"]);

/** Every SELECT's list, split into items (token arrays at the list's own depth, groups included). */
function selectLists(tokens: LexToken[]): LexToken[][][] {
  const lists: LexToken[][][] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].kind !== "ident" || tokens[i].value !== "select") continue;
    const items: LexToken[][] = [[]];
    let depth = 0;
    let j = i + 1;
    while (tokens[j]?.kind === "ident" && (tokens[j].value === "distinct" || tokens[j].value === "all")) j++;
    for (; j < tokens.length; j++) {
      const t = tokens[j];
      if (t.kind === "semi") break;
      if (t.kind === "lparen") depth++;
      else if (t.kind === "rparen" && --depth < 0) break;
      if (depth === 0 && t.kind === "ident" && (LIST_END.has(t.value) || ((t.value === "group" || t.value === "order") && tokens[j + 1]?.value === "by"))) break;
      if (depth === 0 && t.kind === "comma") { items.push([]); continue; }
      items[items.length - 1].push(t);
    }
    lists.push(items.filter((it) => it.length));
  }
  return lists;
}

/**
 * `SELECT a⏎ b⏎ c` or `SELECT a⏎ t.b`: column references on separate lines with nothing between them. PostgreSQL rejects both
 * (`a b c`; `a t.b`), while `SELECT a⏎ b` is valid (an alias), so the rule needs three references or a qualified one after the first.
 */
function missingComma(text: string, item: LexToken[]): EditorDiagnostic | null {
  const groups: { start: number; end: number; qualified: boolean; name: string }[] = [];
  for (let k = 0; k < item.length; k++) {
    const t = item[k];
    if ((t.kind !== "ident" && t.kind !== "qident") || (t.kind === "ident" && RESERVED.has(t.value))) return null;
    const g = { start: t.start, end: t.end, qualified: false, name: text.slice(t.start, t.end) };
    while (item[k + 1]?.kind === "dot") {
      const n = item[k + 2];
      if (!n || (n.kind !== "ident" && n.kind !== "qident")) return null;
      g.end = n.end;
      g.qualified = true;
      k += 2;
    }
    g.name = text.slice(g.start, g.end);
    const prev = groups[groups.length - 1];
    if (prev && !text.slice(prev.end, g.start).includes("\n")) return null;
    groups.push(g);
  }
  if (groups.length < 2 || (groups.length < 3 && !groups[1].qualified)) return null;
  const many = groups.length > 2;
  return {
    from: groups[1].start,
    to: groups[1].end,
    severity: "warning",
    message: many ? "Commas seem to be missing between these select-list items." : `A comma seems to be missing before ${groups[1].name}.`,
    source: "lint",
    code: MISSING_COMMA_CODE,
    explanation: "Select-list items are separated by commas. Without one, PostgreSQL reads the next name as an alias and then stops with a syntax error.",
    fixes: [{ title: many ? "Insert the missing commas" : "Insert the missing comma", edits: groups.slice(0, -1).map((g) => ({ from: g.end, to: g.end, text: "," })) }],
  };
}

/** Reserved words that are valid expressions or FROM items on their own (`SELECT user`, `FROM current_date`): never flagged. */
const EXPRESSION_WORDS = new Set([
  "user", "current_user", "current_role", "current_catalog", "current_date", "current_time", "current_timestamp", "localtime",
  "localtimestamp", "session_user", "system_user", "true", "false", "null", "case", "cast", "array", "not", "distinct", "all", "any",
  "some", "default", "lateral", "only", "select", "with", "values", "table",
]);

/** A reserved word where PostgreSQL needs a name, matching a catalog table (after FROM / JOIN) or column (a whole select item). */
function reservedNames(tokens: LexToken[], lists: LexToken[][][], catalog: LintCatalog): EditorDiagnostic[] {
  const out: EditorDiagnostic[] = [];
  const reserved = (t: LexToken | undefined): t is LexToken => !!t && t.kind === "ident" && RESERVED.has(t.value) && !EXPRESSION_WORDS.has(t.value);
  const diag = (t: LexToken, what: string): EditorDiagnostic => ({
    from: t.start,
    to: t.end,
    severity: "warning",
    message: `"${t.value}" is a reserved word in PostgreSQL. Put it in double quotes to use it as a ${what} name.`,
    source: "lint",
    code: RESERVED_NAME_CODE,
    explanation: `The ${what} is called "${t.value}", which PostgreSQL reads as a key word unless it is quoted.`,
    fixes: [{ title: `Quote "${t.value}" as a name`, edits: [{ from: t.start, to: t.end, text: `"${t.value}"` }] }],
  });
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = tokens[i - 1];
    if (!reserved(t) || prev.kind !== "ident" || (prev.value !== "from" && prev.value !== "join")) continue;
    if (tokens[i + 1]?.kind === "lparen" || tokens[i + 1]?.kind === "dot" || tokens[i - 2]?.value === "distinct") continue;
    if (catalog.tables.some((c) => c.name === t.value)) out.push(diag(t, "table"));
  }
  for (const items of lists) {
    for (const item of items) {
      const t = item[0];
      if (item.length === 1 && reserved(t) && catalog.tables.some((c) => c.columns.some((col) => col.name === t.value))) out.push(diag(t, "column"));
    }
  }
  return out;
}
