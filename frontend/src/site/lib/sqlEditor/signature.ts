/**
 * Signature help for the SQL editor: which built-in PostgreSQL function call holds the caret, and which argument is being typed.
 * Pure (text + offset in, facts out), so Monaco's signature help provider (languageService.ts) and the CodeMirror tooltip
 * (lib/editor/cm/sql.ts `sqlExtras`) show the same text. Unknown or user-defined functions get nothing: no guessed signatures.
 */
import { findFunction, type FnInfo } from "./keywords";
import { lex, type LexToken } from "./lexer";

/** `CAST(expr AS type)` is syntax, not a function in PG_FUNCTIONS, but learners read it like one. */
const CAST_FN: FnInfo = { name: "CAST", kind: "scalar", signature: "CAST(expr AS type)", params: ["expr", "type"], doc: "Converts expr to the given type (same as expr::type).", kwSeps: ["as"] };

/** A paren preceded by one of these words is not a function call (IN list, window spec, subquery, FILTER clause, ...). */
const NOT_A_CALL = new Set(["in", "over", "exists", "any", "all", "some", "values", "as", "using", "filter", "within", "from", "join", "on", "where", "and", "or", "not", "select", "by", "lateral", "window", "having", "then", "else", "when", "case", "recursive", "materialized", "partition"]);
/** A paren whose first word is one of these opens a subquery: signature help never reaches across it. */
const QUERY_START = new Set(["select", "with", "values", "table"]);

export interface CallSite {
  fn: FnInfo;
  /** Offset of the function name and of its opening parenthesis. */
  nameStart: number;
  open: number;
  /** 0-based argument index at the caret (commas, plus the function's keyword separators, at the call's own depth). */
  argIndex: number;
}

/** The innermost built-in function call whose parentheses hold `offset`, or null (comment, subquery, unknown function, no call). */
export function callAt(sql: string, offset: number): CallSite | null {
  let toks: LexToken[];
  try {
    // Only the text before the caret matters; a comment or string cut at the caret comes back `open`.
    toks = lex(sql.slice(0, offset));
  } catch {
    return null;
  }
  const stack: number[] = [];
  let i = 0;
  for (; i < toks.length; i++) {
    const t = toks[i];
    if (t.start >= offset) break;
    if (t.kind === "comment" && (offset < t.end || (offset === t.end && t.open))) return null;
    if (t.end > offset) break; // the caret sits inside this token (a string argument, a word): arguments before it still count
    if (t.kind === "lparen") stack.push(i);
    else if (t.kind === "rparen") stack.pop();
  }
  for (let s = stack.length - 1; s >= 0; s--) {
    const p = stack[s];
    const next = toks[p + 1];
    if (next && next.kind === "ident" && QUERY_START.has(next.value) && next.start < offset) return null;
    const prev = toks[p - 1];
    if (prev && (prev.kind === "ident" || prev.kind === "qident")) {
      if (prev.kind === "ident" && NOT_A_CALL.has(prev.value)) return null;
      const fn = prev.kind === "ident" && prev.value === "cast" ? CAST_FN : findFunction(prev.value);
      if (!fn) return null; // a user function or an unknown name: never guessed
      return { fn, nameStart: prev.start, open: toks[p].start, argIndex: argIndexOf(toks, p, offset, fn) };
    }
    // A grouping paren `(a + b`: the call, if any, is further out.
  }
  return null;
}

function argIndexOf(toks: LexToken[], open: number, offset: number, fn: FnInfo): number {
  let depth = 0;
  let idx = 0;
  const seps = new Set(fn.kwSeps ?? []);
  for (let i = open + 1; i < toks.length; i++) {
    const t = toks[i];
    if (t.end > offset) break;
    if (t.kind === "lparen") depth++;
    else if (t.kind === "rparen") depth--;
    else if (depth === 0 && (t.kind === "comma" || (t.kind === "ident" && seps.has(t.value)))) idx++;
  }
  return idx;
}

export interface SignatureParam { label: string; /** [start, end) inside SignatureInfo.label. */ start: number; end: number }

export interface SignatureInfo {
  name: string;
  label: string;
  doc: string;
  params: SignatureParam[];
  /** Index into params, or -1 when the caret is past the last parameter. */
  activeParameter: number;
  /** Offset of the call's opening parenthesis (the CodeMirror tooltip anchors there and resets its Escape dismissal per call). */
  open: number;
}

/** Each parameter's range inside the signature text, searched left to right after the opening parenthesis. */
export function paramRanges(fn: FnInfo): SignatureParam[] {
  const out: SignatureParam[] = [];
  let from = fn.signature.indexOf("(") + 1;
  for (const p of fn.params) {
    const at = fn.signature.indexOf(p, from);
    if (at < 0) continue;
    out.push({ label: p, start: at, end: at + p.length });
    from = at + p.length;
  }
  return out;
}

/** Signature help at `offset`: the call's signature, one-line doc and active parameter (variadic tails repeat their last name). */
export function signatureAt(sql: string, offset: number): SignatureInfo | null {
  const call = callAt(sql, offset);
  if (!call) return null;
  const { fn } = call;
  const params = paramRanges(fn);
  const variadic = fn.params[fn.params.length - 1] === "...";
  let active = call.argIndex;
  if (variadic && active >= fn.params.length - 1) active = Math.max(0, fn.params.length - 2);
  if (active >= params.length) active = -1;
  return { name: fn.name, label: fn.signature, doc: fn.doc, params, activeParameter: active, open: call.open };
}
