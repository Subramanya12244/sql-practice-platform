/**
 * Lexical layer of the SQL structure analyzer: a PostgreSQL-compatible tokenizer over UTF-16 offsets, parenthesis depth and
 * matching, byte to UTF-16 offset conversion, and canonical expression keys. Pure; no parser, no DOM.
 *
 * The tokenizer only locates clause boundaries, list separators and aliases for nodes the parser already identified. It never
 * decides what the query means: structure comes from the PostgreSQL parse tree (libpg-query). It works on incomplete text too
 * (unterminated strings and comments run to the end), which the cursor-scope fallback needs.
 */
import type { SourceRange, Token } from "./types";

export type TokKind = "word" | "qident" | "string" | "number" | "op" | "punct" | "comment" | "param";

export interface Tok {
  s: number;
  e: number;
  t: TokKind;
  /** Lower-case text for words; raw text otherwise. */
  v: string;
  /** Parenthesis/bracket depth before this token ("(" has the outer depth, its contents depth + 1). */
  d: number;
  /** For "(" / "[" and ")" / "]": index of the matching token, or -1. */
  m: number;
}

const isIdentStart = (c: string) => /[A-Za-z_\u0080-￿]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_$\u0080-￿]/.test(c);
const OP_CHARS = "+-*/<>=~!@#%^&|`?";

/** Tokenize SQL. Comments are tokens (kind "comment") but take no part in depth; `code()` filters them out. */
export function tokenize(sql: string): Tok[] {
  const out: Tok[] = [];
  const stack: number[] = [];
  let i = 0;
  const n = sql.length;
  const push = (s: number, e: number, t: TokKind, v: string) => {
    const tok: Tok = { s, e, t, v, d: stack.length, m: -1 };
    if (t === "punct" && (v === "(" || v === "[")) {
      stack.push(out.length);
    } else if (t === "punct" && (v === ")" || v === "]")) {
      const open = stack.pop();
      if (open !== undefined) {
        out[open].m = out.length;
        tok.m = open;
        tok.d = stack.length;
      } else tok.d = 0;
    }
    out.push(tok);
  };
  while (i < n) {
    const c = sql[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f") { i++; continue; }
    if (c === "-" && sql[i + 1] === "-") {
      let j = sql.indexOf("\n", i);
      if (j < 0) j = n;
      push(i, j, "comment", sql.slice(i, j));
      i = j;
      continue;
    }
    if (c === "/" && sql[i + 1] === "*") {
      // PostgreSQL block comments nest.
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (sql[j] === "/" && sql[j + 1] === "*") { depth++; j += 2; } else if (sql[j] === "*" && sql[j + 1] === "/") { depth--; j += 2; } else j++;
      }
      push(i, j, "comment", sql.slice(i, j));
      i = j;
      continue;
    }
    if (c === "'" || ((c === "E" || c === "e" || c === "B" || c === "b" || c === "X" || c === "x" || c === "N" || c === "n") && sql[i + 1] === "'") || ((c === "U" || c === "u") && sql[i + 1] === "&" && sql[i + 2] === "'")) {
      let j = c === "'" ? i : sql.indexOf("'", i);
      const backslash = c === "E" || c === "e";
      j++;
      while (j < n) {
        if (backslash && sql[j] === "\\") { j += 2; continue; }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      push(i, Math.min(j, n), "string", sql.slice(i, Math.min(j, n)));
      i = Math.min(j, n);
      continue;
    }
    if (c === '"' || ((c === "U" || c === "u") && sql[i + 1] === "&" && sql[i + 2] === '"')) {
      let j = sql.indexOf('"', i) + 1;
      while (j < n) {
        if (sql[j] === '"') {
          if (sql[j + 1] === '"') { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      push(i, Math.min(j, n), "qident", sql.slice(i, Math.min(j, n)));
      i = Math.min(j, n);
      continue;
    }
    if (c === "$") {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 64));
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        const j = end < 0 ? n : end + tag[0].length;
        push(i, j, "string", sql.slice(i, j));
        i = j;
        continue;
      }
      const p = /^\$\d+/.exec(sql.slice(i, i + 12));
      if (p) { push(i, i + p[0].length, "param", p[0]); i += p[0].length; continue; }
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(sql[i + 1] ?? ""))) {
      const m = /^(?:0[xX][0-9A-Fa-f_]+|0[oO][0-7_]+|0[bB][01_]+|(?:[0-9][0-9_]*)?\.?[0-9_]*(?:[eE][+-]?[0-9]+)?)/.exec(sql.slice(i));
      const len = Math.max(1, m ? m[0].length : 1);
      push(i, i + len, "number", sql.slice(i, i + len));
      i += len;
      continue;
    }
    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < n && isIdentPart(sql[j])) j++;
      push(i, j, "word", sql.slice(i, j).toLowerCase());
      i = j;
      continue;
    }
    if (c === ":" && sql[i + 1] === ":") { push(i, i + 2, "op", "::"); i += 2; continue; }
    if ("(),;[].:".includes(c)) { push(i, i + 1, "punct", c); i++; continue; }
    if (OP_CHARS.includes(c)) {
      let j = i + 1;
      while (j < n && OP_CHARS.includes(sql[j]) && !(sql[j] === "-" && sql[j + 1] === "-") && !(sql[j] === "/" && sql[j + 1] === "*")) j++;
      push(i, j, "op", sql.slice(i, j));
      i = j;
      continue;
    }
    push(i, i + 1, "op", c);
    i++;
  }
  return out;
}

/** Code tokens only (no comments). Matching indexes are recomputed for the filtered list. */
export function code(all: Tok[]): Tok[] {
  const map = new Map<number, number>();
  const out: Tok[] = [];
  all.forEach((t, k) => { if (t.t !== "comment") { map.set(k, out.length); out.push({ ...t }); } });
  for (const t of out) if (t.m >= 0) t.m = map.get(t.m) ?? -1;
  return out;
}

const RESERVED = new Set("all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral leading limit localtime localtimestamp not null offset on only or order placing primary references returning select session_user some symmetric system_user table then to trailing true union unique user using variadic when where window with join left right full inner outer cross natural by partition over rows range groups between preceding following unbounded current row exclude ties others filter within recursive materialized values exists is like ilike similar escape nulls first last interval".split(" "));

/** Public tokens for editors (A). */
export function publicTokens(all: Tok[]): Token[] {
  return all.map((t) => {
    const kind: Token["kind"] = t.t === "word" ? (RESERVED.has(t.v) ? "keyword" : "identifier") : t.t === "qident" ? "quoted-identifier" : t.t === "op" ? "operator" : t.t === "punct" ? "punct" : t.t;
    return kind === "keyword" ? { range: { start: t.s, end: t.e }, kind, keyword: t.v } : { range: { start: t.s, end: t.e }, kind };
  });
}

/** Map from UTF-8 byte offsets (libpg-query locations) to UTF-16 offsets. Identity for ASCII text. */
export function byteToUtf16(sql: string): (byte: number) => number {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(sql)) return (b) => b;
  const map: number[] = [];
  let b = 0;
  for (let i = 0; i < sql.length; i++) {
    const cp = sql.codePointAt(i)!;
    const bytes = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    for (let k = 0; k < bytes; k++) map[b + k] = i;
    b += bytes;
    if (cp >= 0x10000) i++;
  }
  map[b] = sql.length;
  return (byte) => (byte <= 0 ? 0 : byte >= map.length ? sql.length : map[byte]);
}

/** Canonical key of a piece of SQL: words lower-cased, quoted identifiers and strings kept, whitespace and comments dropped. */
export function canonicalKey(sql: string, r: SourceRange): string {
  return code(tokenize(sql.slice(r.start, r.end))).map((t) => (t.t === "word" ? t.v : sql.slice(r.start + t.s, r.start + t.e))).join(" ");
}

/** 1-based line and column of an offset. */
export function lineColOf(sql: string, offset: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < Math.min(offset, sql.length); i++) if (sql[i] === "\n") { line++; last = i; }
  return { line, column: offset - last };
}

/** Identifier text as PostgreSQL folds it: unquoted lower-cased, quoted exact. */
export function foldIdent(text: string): string {
  return text.startsWith('"') ? text.slice(1, -1).replace(/""/g, '"') : text.toLowerCase();
}

/** Statement ranges, split at top-level semicolons (comments and trailing whitespace trimmed). */
export function statementRanges(sql: string): SourceRange[] {
  const toks = code(tokenize(sql));
  const out: SourceRange[] = [];
  let first = -1;
  let last = -1;
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.t === "punct" && t.v === ";" && t.d === 0) {
      if (first >= 0) out.push({ start: toks[first].s, end: toks[last].e });
      first = -1;
      continue;
    }
    if (first < 0) first = k;
    last = k;
  }
  if (first >= 0) out.push({ start: toks[first].s, end: toks[last].e });
  return out;
}
