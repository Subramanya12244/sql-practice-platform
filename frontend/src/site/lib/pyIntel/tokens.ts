/**
 * A small Python tokenizer for editor intelligence (completion, signature help, hover). Pure and forgiving: it never throws, an
 * unterminated string runs to the end of its line (or of the text, for triple quotes), and unbalanced brackets are tolerated.
 * It is not CPython's tokenizer: it only has to be good enough to find names, calls, strings and logical lines while the learner
 * is still typing.
 */

export type TokKind = "name" | "number" | "string" | "op" | "comment" | "newline";

export interface Tok {
  kind: TokKind;
  text: string;
  /** 0-based UTF-16 offsets, `to` exclusive. */
  from: number;
  to: number;
  /** 1-based line of `from`. */
  line: number;
  /** Bracket depth before this token. */
  depth: number;
  /** Strings only: false when the closing quote is missing. */
  closed?: boolean;
}

/** One logical line: the tokens of a statement (no comments, no newline token) and its indentation. */
export interface LogicalLine {
  tokens: Tok[];
  /** Indentation of the first token's physical line (tabs count to the next multiple of 8). */
  indent: number;
  /** Offset where the physical line of the first token starts. */
  lineStart: number;
}

export interface Tokenized {
  tokens: Tok[];
  lines: LogicalLine[];
  /** Offset of the start of each physical line (index 0 = line 1). */
  lineStarts: number[];
}

const OPS3 = ["**=", "//=", ">>=", "<<=", "..."];
const OPS2 = ["->", ":=", "==", "!=", "<=", ">=", "**", "//", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "@=", "<<", ">>"];
const NAME_RE = /[A-Za-z_\p{L}][\w\p{L}\p{N}]*/uy;
const NUM_RE = /(?:0[xXoObB][\da-fA-F_]+|\d[\d_]*\.?[\d_]*(?:[eE][+-]?\d+)?|\.\d[\d_]*(?:[eE][+-]?\d+)?)[jJ]?/y;
const PREFIX_RE = /(?:[rRbBuUfF]{1,2})?(?:'''|"""|'|")/y;

/** Tokenizes Python source. Linear in the length of the text. */
export function tokenize(src: string): Tokenized {
  const tokens: Tok[] = [];
  const lineStarts = [0];
  let i = 0;
  let line = 1;
  let depth = 0;
  const n = src.length;
  const push = (kind: TokKind, from: number, to: number, extra?: Partial<Tok>) => {
    tokens.push({ kind, text: src.slice(from, to), from, to, line, depth, ...extra });
  };
  const newLine = (at: number) => { line++; lineStarts.push(at); };
  while (i < n) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\f") { i++; continue; }
    if (c === "\\" && (src[i + 1] === "\n" || (src[i + 1] === "\r" && src[i + 2] === "\n"))) {
      i += src[i + 1] === "\r" ? 3 : 2;
      newLine(i);
      continue;
    }
    if (c === "\n" || c === "\r") {
      const len = c === "\r" && src[i + 1] === "\n" ? 2 : 1;
      if (depth === 0) push("newline", i, i + len);
      i += len;
      newLine(i);
      continue;
    }
    if (c === "#") {
      let j = i;
      while (j < n && src[j] !== "\n" && src[j] !== "\r") j++;
      push("comment", i, j);
      i = j;
      continue;
    }
    PREFIX_RE.lastIndex = i;
    const pm = PREFIX_RE.exec(src);
    if (pm) {
      const quote = pm[0].replace(/^[rRbBuUfF]+/, "");
      const startLine = line;
      let j = i + pm[0].length;
      let closed = false;
      if (quote.length === 3) {
        while (j < n) {
          if (src[j] === "\\") { j += 2; continue; }
          if (src.startsWith(quote, j)) { j += 3; closed = true; break; }
          if (src[j] === "\n") newLine(j + 1);
          j++;
        }
      } else {
        while (j < n) {
          const d = src[j];
          if (d === "\\") { if (src[j + 1] === "\n") newLine(j + 2); j += 2; continue; }
          if (d === quote) { j++; closed = true; break; }
          if (d === "\n" || d === "\r") break;
          j++;
        }
      }
      j = Math.min(j, n);
      tokens.push({ kind: "string", text: src.slice(i, j), from: i, to: j, line: startLine, depth, closed });
      i = j;
      continue;
    }
    NAME_RE.lastIndex = i;
    const nm = NAME_RE.exec(src);
    if (nm) { push("name", i, i + nm[0].length); i += nm[0].length; continue; }
    if (/[\d.]/.test(c)) {
      NUM_RE.lastIndex = i;
      const num = NUM_RE.exec(src);
      if (num && num[0].length && num[0] !== ".") { push("number", i, i + num[0].length); i += num[0].length; continue; }
    }
    const op = OPS3.find((o) => src.startsWith(o, i)) ?? OPS2.find((o) => src.startsWith(o, i)) ?? c;
    if (op === ")" || op === "]" || op === "}") depth = Math.max(0, depth - 1);
    push("op", i, i + op.length);
    if (op === "(" || op === "[" || op === "{") depth++;
    i += op.length;
  }
  return { tokens, lines: logicalLines(src, tokens, lineStarts), lineStarts };
}

function logicalLines(src: string, tokens: Tok[], lineStarts: number[]): LogicalLine[] {
  const out: LogicalLine[] = [];
  let cur: Tok[] = [];
  const flush = () => {
    if (!cur.length) return;
    const first = cur[0];
    const start = lineStarts[first.line - 1] ?? 0;
    let indent = 0;
    for (let k = start; k < first.from; k++) indent = src[k] === "\t" ? indent + 8 - (indent % 8) : indent + 1;
    out.push({ tokens: cur, indent, lineStart: start });
    cur = [];
  };
  for (const t of tokens) {
    if (t.kind === "comment") continue;
    if (t.kind === "newline") { flush(); continue; }
    cur.push(t);
  }
  flush();
  return out;
}

/** 1-based line of an offset. */
export function lineOf(lineStarts: number[], offset: number): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Index of the last token that starts before `offset` (-1 when none). */
export function tokenIndexBefore(tokens: Tok[], offset: number): number {
  let lo = 0;
  let hi = tokens.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tokens[mid].from < offset) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}

/** The text of a string literal without prefix and quotes (escapes left as written). */
export function stringValue(tok: Tok): string {
  const m = tok.text.match(/^[rRbBuUfF]*('''|"""|'|")/);
  if (!m) return tok.text;
  const q = m[1];
  let body = tok.text.slice(m[0].length);
  if (tok.closed && body.endsWith(q)) body = body.slice(0, -q.length);
  return body;
}

export const PY_KEYWORD_SET = new Set("and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield".split(" "));
