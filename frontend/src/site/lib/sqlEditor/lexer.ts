/**
 * A small PostgreSQL scanner for the editor (completion, hover, markers). Pure: no Monaco, no DOM.
 *
 * It only splits text into tokens with exact offsets (0-based UTF-16, [start, end)). It understands the parts of PostgreSQL's
 * lexical grammar that change token boundaries: '' escapes, E'' strings, $tag$ dollar quotes, "quoted" identifiers, -- and nested
 * block comments, numbers and multi-character operators. Unclosed strings, quotes and comments run to the end of the text, so
 * half-typed SQL never throws.
 */

export type LexKind = "ident" | "qident" | "string" | "number" | "op" | "lparen" | "rparen" | "comma" | "semi" | "dot" | "comment" | "param";

export interface LexToken {
  kind: LexKind;
  start: number;
  end: number;
  /** For ident: lower-cased text. For qident: the name inside the quotes ("" unescaped). Otherwise the raw text. */
  value: string;
  /** The token reaches the end of the text without its closing quote or comment end (or is a -- comment). */
  open?: boolean;
}

const isIdentStart = (c: string) => /[A-Za-z_\u0080-￿]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_$\u0080-￿]/.test(c);
const OP_CHARS = "+-*/<>=~!@#%^&|`?:";

/**
 * Tokenize `sql`. Whitespace is dropped; comments are kept (kind "comment") so callers can tell when the cursor sits in one.
 * `skip` drops every token that lies fully inside the range (used to ignore the word being typed at the cursor).
 */
export function lex(sql: string, skip?: { start: number; end: number }): LexToken[] {
  const out: LexToken[] = [];
  const n = sql.length;
  let i = 0;
  const push = (kind: LexKind, start: number, end: number, value: string, open = false) => {
    if (skip && skip.end > skip.start && start >= skip.start && end <= skip.end) return;
    out.push(open ? { kind, start, end, value, open } : { kind, start, end, value });
  };
  while (i < n) {
    const c = sql[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f") { i++; continue; }
    const start = i;
    // -- comment
    if (c === "-" && sql[i + 1] === "-") {
      while (i < n && sql[i] !== "\n") i++;
      push("comment", start, i, sql.slice(start, i), true);
      continue;
    }
    // /* nested */ comment
    if (c === "/" && sql[i + 1] === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") { depth++; i += 2; }
        else if (sql[i] === "*" && sql[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      push("comment", start, Math.min(i, n), sql.slice(start, i), depth > 0);
      continue;
    }
    // E'..' / e'..' escape strings (backslash escapes), then plain '..' strings
    if ((c === "E" || c === "e") && sql[i + 1] === "'") {
      i += 2;
      let closed = false;
      while (i < n) {
        if (sql[i] === "\\") { i += 2; continue; }
        if (sql[i] === "'") { if (sql[i + 1] === "'") { i += 2; continue; } i++; closed = true; break; }
        i++;
      }
      push("string", start, Math.min(i, n), sql.slice(start, i), !closed);
      continue;
    }
    if (c === "'") {
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === "'") { if (sql[i + 1] === "'") { i += 2; continue; } i++; closed = true; break; }
        i++;
      }
      push("string", start, Math.min(i, n), sql.slice(start, i), !closed);
      continue;
    }
    // $tag$ ... $tag$ dollar quotes; $1 parameters
    if (c === "$") {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 66));
      if (m) {
        const tag = m[0];
        const close = sql.indexOf(tag, i + tag.length);
        i = close < 0 ? n : close + tag.length;
        push("string", start, i, sql.slice(start, i), close < 0);
        continue;
      }
      if (/[0-9]/.test(sql[i + 1] ?? "")) {
        i++;
        while (i < n && /[0-9]/.test(sql[i])) i++;
        push("param", start, i, sql.slice(start, i));
        continue;
      }
    }
    // "quoted identifier"
    if (c === '"') {
      i++;
      let name = "";
      let closed = false;
      while (i < n) {
        if (sql[i] === '"') { if (sql[i + 1] === '"') { name += '"'; i += 2; continue; } i++; closed = true; break; }
        name += sql[i];
        i++;
      }
      push("qident", start, i, name, !closed);
      continue;
    }
    // numbers: 12, 1.5, .5, 1e10
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(sql[i + 1] ?? ""))) {
      while (i < n && /[0-9_]/.test(sql[i])) i++;
      if (sql[i] === "." && sql[i + 1] !== ".") { i++; while (i < n && /[0-9_]/.test(sql[i])) i++; }
      if ((sql[i] === "e" || sql[i] === "E") && /[-+0-9]/.test(sql[i + 1] ?? "")) { i += 2; while (i < n && /[0-9]/.test(sql[i])) i++; }
      push("number", start, i, sql.slice(start, i));
      continue;
    }
    if (isIdentStart(c)) {
      i++;
      while (i < n && isIdentPart(sql[i])) i++;
      push("ident", start, i, sql.slice(start, i).toLowerCase());
      continue;
    }
    if (c === "(") { i++; push("lparen", start, i, c); continue; }
    if (c === ")") { i++; push("rparen", start, i, c); continue; }
    if (c === ",") { i++; push("comma", start, i, c); continue; }
    if (c === ";") { i++; push("semi", start, i, c); continue; }
    if (c === ".") { i++; push("dot", start, i, c); continue; }
    if (c === "[" || c === "]") { i++; push("op", start, i, c); continue; }
    if (OP_CHARS.includes(c)) {
      i++;
      // A trailing - or + only joins a multi-char operator when it contains ~ ! @ # % ^ & | ` ? (PostgreSQL rule); keep it simple: greedy.
      while (i < n && OP_CHARS.includes(sql[i]) && !(sql[i] === "-" && sql[i + 1] === "-") && !(sql[i] === "/" && sql[i + 1] === "*")) i++;
      push("op", start, i, sql.slice(start, i));
      continue;
    }
    i++;
    push("op", start, i, c);
  }
  return out;
}

/** True when `offset` sits inside a comment or a string literal (no completion there). */
export function inCommentOrString(sql: string, offset: number): boolean {
  for (const t of lex(sql)) {
    if (t.start >= offset) break;
    if (t.kind !== "comment" && t.kind !== "string") continue;
    if (offset < t.end || (offset === t.end && t.open)) return true;
  }
  return false;
}

/** The identifier characters immediately before `offset` (the word being typed), as [start, offset). */
export function wordBefore(sql: string, offset: number): { start: number; text: string } {
  let s = offset;
  while (s > 0 && isIdentPart(sql[s - 1])) s--;
  // A leading digit-run is not a word start (e.g. "1e"): keep only if the word starts with an identifier char.
  while (s < offset && !isIdentStart(sql[s])) s++;
  return { start: s, text: sql.slice(s, offset) };
}

/** Fold an identifier the way PostgreSQL does: unquoted lower-case, quoted exact. */
export const fold = (t: LexToken) => (t.kind === "qident" ? t.value : t.value.toLowerCase());

/** Quote a name for insertion when it would not survive folding (upper case, spaces, keywords that are reserved). */
export function quoteIdent(name: string): string {
  return /^[a-z_][a-z0-9_$]*$/.test(name) && !RESERVED.has(name) ? name : `"${name.replace(/"/g, '""')}"`;
}

/** PostgreSQL reserved key words (Appendix C, "reserved" in PostgreSQL column): these cannot be used as bare identifiers. */
export const RESERVED = new Set([
  "all", "analyse", "analyze", "and", "any", "array", "as", "asc", "asymmetric", "both", "case", "cast", "check", "collate", "column",
  "constraint", "create", "current_catalog", "current_date", "current_role", "current_time", "current_timestamp", "current_user",
  "default", "deferrable", "desc", "distinct", "do", "else", "end", "except", "false", "fetch", "for", "foreign", "from", "grant",
  "group", "having", "in", "initially", "intersect", "into", "lateral", "leading", "limit", "localtime", "localtimestamp", "not",
  "null", "offset", "on", "only", "or", "order", "placing", "primary", "references", "returning", "select", "session_user", "some",
  "symmetric", "system_user", "table", "then", "to", "trailing", "true", "union", "unique", "user", "using", "variadic", "when",
  "where", "window", "with",
]);
