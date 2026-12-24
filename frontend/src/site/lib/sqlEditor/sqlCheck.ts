/**
 * The editor's semantic pre-run check, editor-agnostic and pure (no Monaco, no CodeMirror, no DOM, no database import).
 *
 * Before the learner presses Run, each statement that reads or writes rows is sent to PostgreSQL as `PREPARE <name> AS <statement>`
 * and then `DEALLOCATE`d. PREPARE parses and analyses the statement against the real catalog (unknown columns and tables, grouping
 * errors, type errors, wrong function arguments) but never plans or executes it, so it cannot change data. Errors come back with
 * PostgreSQL's position, which is mapped here to a range on the offending token of the editor text.
 *
 * This module decides WHAT to check and HOW to show the result; the caller supplies the executor (lib/prepareCheck.ts for the
 * browser database, a plain PGlite in tests) and the editor glue (languageService.ts for Monaco; a CodeMirror adapter calls the same
 * `checkSql`). Diagnostics are `{ from, to, severity, message }` with 0-based UTF-16 offsets into the editor text, [from, to).
 */
import { explainError, sqlstateOf, withHint, type ErrorContext } from "../errorHelp";
import { lex, type LexToken } from "./lexer";

export interface CheckDiagnostic {
  from: number;
  to: number;
  severity: "error" | "warning" | "info";
  message: string;
  /** SQLSTATE, when known (from the engine, or inferred from PostgreSQL's message). */
  code?: string;
  /** The raw PostgreSQL message, without the hint. */
  raw?: string;
}

/** One statement of the editor text: its range (no trailing `;`, no surrounding comments) and what it starts with. */
export interface SqlStatement {
  from: number;
  to: number;
  sql: string;
  /** First keyword, lower case (after any opening parentheses), or null. */
  keyword: string | null;
  /** Uses $1-style parameters. */
  params: boolean;
  /** Ends inside an unclosed string, quoted identifier or comment (half-typed). */
  open: boolean;
  /** SELECT … INTO new_table (creates a table, so later statements may depend on it). */
  selectInto: boolean;
}

/** Statements whose first keyword is one of these are checked. */
export const CHECKED_KEYWORDS: ReadonlySet<string> = new Set(["select", "with", "insert", "update", "delete", "values", "merge"]);
/** Statements that change neither the schema nor the session: checking continues past them (they are not checked themselves). */
const HARMLESS_KEYWORDS: ReadonlySet<string> = new Set(["explain", "show", "table"]);

const code = (t: LexToken) => t.kind !== "comment";

/** Split editor text into statements at top-level `;` (the lexer keeps `;` inside strings, dollar quotes and comments). */
export function splitStatements(text: string): SqlStatement[] {
  const out: SqlStatement[] = [];
  let cur: LexToken[] = [];
  const flush = () => {
    const all = cur;
    const toks = cur.filter(code);
    cur = [];
    if (!toks.length) return;
    const from = toks[0].start;
    const to = toks[toks.length - 1].end;
    let depth = 0;
    let keyword: string | null = null;
    let selectInto = false;
    let prev: LexToken | null = null;
    for (const t of toks) {
      if (t.kind === "lparen") depth++;
      else if (t.kind === "rparen") depth = Math.max(0, depth - 1);
      else if (t.kind === "ident") {
        keyword ??= t.value;
        if (t.value === "into" && depth === 0 && !(prev?.kind === "ident" && (prev.value === "insert" || prev.value === "merge"))) selectInto = keyword === "select" || keyword === "with";
      }
      prev = t;
    }
    out.push({
      from,
      to,
      sql: text.slice(from, to),
      keyword,
      params: toks.some((t) => t.kind === "param"),
      // A -- comment always "runs to the end of its line"; only an unclosed string, quote or block comment is half-typed.
      open: all.some((t) => t.open === true && !(t.kind === "comment" && t.value.startsWith("--"))),
      selectInto,
    });
  };
  for (const t of lex(text)) {
    if (t.kind === "semi") flush();
    else cur.push(t);
  }
  flush();
  return out;
}

/** A range the parser (libpg-query diagnostics) already reported; only `from`/`to` are read. */
export interface KnownRange { from: number; to: number }

const overlaps = (a: KnownRange, b: KnownRange) => a.from < Math.max(b.to, b.from + 1) && b.from < Math.max(a.to, a.from + 1);

export interface PlanOptions {
  /** Ranges of syntax errors the parser already reported: statements containing one are not checked. */
  parser?: readonly KnownRange[];
  /** At most this many statements per pass (default 12). */
  max?: number;
}

/**
 * The statements to PREPARE, in order. Skip rules:
 * - only SELECT / WITH / INSERT / UPDATE / DELETE / VALUES / MERGE are checked;
 * - statements with $n parameters, half-typed statements (unclosed quote or comment) and statements with a parser syntax error are skipped;
 * - at the first statement that may change the schema or the session (DDL, SET, transaction control, DO, CALL, COPY …, and SELECT INTO)
 *   checking stops: later statements may name objects it creates, which PREPARE cannot see without running it.
 */
export function planChecks(text: string, opts: PlanOptions = {}): SqlStatement[] {
  const max = opts.max ?? 12;
  const out: SqlStatement[] = [];
  for (const s of splitStatements(text)) {
    if (out.length >= max) break;
    // A statement with a syntax error cannot run, so it cannot create anything either: skip it and go on.
    if ((opts.parser ?? []).some((r) => overlaps(r, s))) continue;
    const kw = s.keyword;
    if (!kw || (!CHECKED_KEYWORDS.has(kw) && !HARMLESS_KEYWORDS.has(kw))) break;
    if (!CHECKED_KEYWORDS.has(kw)) continue;
    if (!s.params && !s.open) out.push(s);
    if (s.selectInto) break;
  }
  return out;
}

/** The text sent for one statement, and how many characters precede the statement in it. */
export function prepareText(name: string, stmt: Pick<SqlStatement, "sql">): { sql: string; prefix: number } {
  const head = `PREPARE ${name} AS `;
  return { sql: head + stmt.sql, prefix: head.length };
}

/** Move a PostgreSQL position (1-based, counted in characters of `prepared`) back into the statement: 1-based in `stmt`, or null. */
export function positionInStatement(prepared: string, prefix: number, position: number | undefined): number | null {
  if (!position || position < 1) return null;
  // PostgreSQL counts characters (code points); JavaScript offsets are UTF-16 units. Convert before subtracting the prefix.
  let units = 0;
  let chars = 0;
  for (const ch of prepared) {
    if (++chars >= position) break;
    units += ch.length;
  }
  const at = units - prefix;
  return at >= 0 ? at + 1 : null;
}

/** What an executor reports for one statement: null = it prepared cleanly. `position` is 1-based in the STATEMENT's text. */
export interface PrepareFailure {
  message: string;
  code?: string;
  position?: number | null;
}

/**
 * Runs the checks against the database. Returns one entry per statement (in order), or null when the check was skipped as a whole:
 * the database is not loaded, a run is in flight, or the database lock is busy. It must never execute a statement.
 */
export type PrepareExecutor = (statements: readonly SqlStatement[]) => Promise<(PrepareFailure | null)[] | null>;

/** Errors that say nothing about the learner's SQL: the check itself could not run (aborted transaction left by another tab, …). */
const NOT_ABOUT_THE_SQL = /current transaction is aborted|cannot insert multiple commands into a prepared statement|prepared statement "[^"]*" already exists|terminat|restarted/i;

/** Token-sized range at a 0-based offset of `text`, clipped to [lo, hi). */
function tokenRange(text: string, at: number, lo: number, hi: number): { from: number; to: number } {
  for (const t of lex(text.slice(lo, hi))) {
    const a = lo + t.start;
    const b = lo + t.end;
    if (a <= at && at < b) return { from: a, to: b };
    if (a > at) return { from: a, to: b }; // at whitespace: the next token
  }
  const from = Math.max(lo, Math.min(at, hi - 1));
  return { from, to: Math.min(hi, from + 1) };
}

/** When PostgreSQL gave no position: the one whole-word occurrence of the name the message quotes, else the statement's first token. */
function guessOffset(stmt: SqlStatement, message: string): number {
  const name = message.match(/"([^"]{1,63})"/)?.[1];
  if (name) {
    const re = new RegExp(`(?<![\\w."])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w"])`, "gi");
    const hits = [...stmt.sql.matchAll(re)];
    if (hits.length === 1) return hits[0].index!;
  }
  return 0;
}

export interface DiagnoseOptions {
  /** Catalog, function names …: make the hint specific (errorHelp.ts). The SQL is filled in per statement. */
  hint?: Omit<ErrorContext, "sql">;
}

/** The diagnostic for one failed statement, or null when the failure is not about the learner's SQL. */
export function diagnosticForFailure(text: string, stmt: SqlStatement, fail: PrepareFailure, opts: DiagnoseOptions = {}): CheckDiagnostic | null {
  if (NOT_ABOUT_THE_SQL.test(fail.message)) return null;
  const rel = fail.position && fail.position >= 1 && fail.position - 1 <= stmt.sql.length ? fail.position - 1 : guessOffset(stmt, fail.message);
  const { from, to } = tokenRange(text, stmt.from + rel, stmt.from, stmt.to);
  const help = explainError(fail.message, { ...opts.hint, sql: stmt.sql });
  const codeOf = fail.code ?? help?.code ?? sqlstateOf(fail.message);
  return { from, to, severity: "error", message: withHint(fail.message, help), raw: fail.message, ...(codeOf ? { code: codeOf } : {}) };
}

const isSyntax = (d: CheckDiagnostic) => d.code === "42601" || /^syntax error/i.test(d.raw ?? d.message);

/**
 * Drop what the parser already says. `parser` = the ranges of the parser's syntax diagnostics; `parserActive` = the parser has
 * analysed this text (it is the authority on syntax then, so no syntax error is repeated from PREPARE even where it found none).
 */
export function dedupeAgainstParser(diags: readonly CheckDiagnostic[], parser: readonly KnownRange[], parserActive = parser.length > 0, text?: string): CheckDiagnostic[] {
  const stmts = text !== undefined ? splitStatements(text) : null;
  const stmtOf = (d: KnownRange) => stmts?.find((s) => d.from >= s.from && d.from <= s.to) ?? null;
  return diags.filter((d) => {
    if (isSyntax(d) && parserActive) return false;
    if (parser.some((p) => overlaps(p, d))) return false;
    const s = stmtOf(d);
    if (s && parser.some((p) => overlaps(p, s))) return false; // the statement has a syntax error: its parse is what to fix first
    return true;
  });
}

export interface CheckOptions extends PlanOptions, DiagnoseOptions {
  /** True when the parser has analysed `text` (see `dedupeAgainstParser`). */
  parserActive?: boolean;
  signal?: AbortSignal;
}

/**
 * The whole check for one editor text: plan, prepare through `execute`, map, dedupe. Resolves to the diagnostics, or null when the
 * check did not run (nothing to check, skipped by the executor, or aborted) and the previous diagnostics should be left as they are.
 */
export async function checkSql(text: string, execute: PrepareExecutor, opts: CheckOptions = {}): Promise<CheckDiagnostic[] | null> {
  const stmts = planChecks(text, opts);
  if (opts.signal?.aborted) return null;
  if (!stmts.length) return [];
  const results = await execute(stmts);
  if (!results || opts.signal?.aborted) return null;
  const diags: CheckDiagnostic[] = [];
  stmts.forEach((s, i) => {
    const f = results[i];
    const d = f ? diagnosticForFailure(text, s, f, opts) : null;
    if (d) diags.push(d);
  });
  return dedupeAgainstParser(diags, opts.parser ?? [], opts.parserActive ?? (opts.parser?.length ?? 0) > 0, text);
}
