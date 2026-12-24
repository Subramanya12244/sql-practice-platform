/**
 * Python error markers, editor-agnostic (audit A-19: mark the token that failed, not the whole line).
 *
 * Python reports where an error is in two ways (verified against Pyodide 0.29.5, CPython 3.13):
 *  - a runtime error: each traceback frame has `lineno`/`end_lineno` (1-based) and `colno`/`end_colno`, which are 0-based
 *    offsets in the line's UTF-8 BYTES (`co_positions`);
 *  - a SyntaxError (also IndentationError, TabError): `lineno`/`end_lineno` and `offset`/`end_offset`, which are 1-based offsets
 *    in CODE POINTS. `end_offset` is often 0 or -1 (unknown), or equal to `offset`.
 * Editors count columns in UTF-16 code units (Monaco columns, CodeMirror offsets), so every column is converted with the line's
 * real text. A tab is one column in all three.
 *
 * Nothing here touches Monaco, CodeMirror, React or the worker. The worker picks the location (`pickErrorLocation`), the page
 * converts it with the source it ran (`locationToRange`, `locationToDiagnostic`), and a thin editor glue sets the marker.
 */
import { friendlyPyError } from "./pyErrors";

/** A location Python reported, normalised: lines 1-based, columns 0-based in `unit`, `null` when Python did not say. */
export interface PyErrorLocation {
  /** Workspace file (e.g. "helpers.py", "pkg/mod.py"), or null for the code that was run itself (Python calls it "<exec>"). */
  file: string | null;
  line: number;
  endLine: number | null;
  col: number | null;
  endCol: number | null;
  /** What the columns count: traceback frames count UTF-8 bytes, SyntaxError offsets count code points. */
  unit: "utf8" | "codepoint";
  kind: "runtime" | "syntax";
}

/** An editor range: lines 1-based, columns 1-based in UTF-16 code units, end exclusive (the Monaco `IRange` convention). */
export interface PyRange {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

/** A diagnostic as character offsets into the document (UTF-16 code units, end exclusive): the CodeMirror `Diagnostic` shape. */
export interface PyDiagnostic {
  from: number;
  to: number;
  severity: "error" | "warning";
  message: string;
  /** Who made it: a run's traceback, or the syntax check while typing. */
  source: "python-run" | "python-syntax";
}

/** One traceback frame as the worker reads it (`traceback.walk_tb` + `extract_tb`). */
export interface PyRawFrame {
  filename: string;
  line: number | null;
  endLine?: number | null;
  /** 0-based UTF-8 byte offsets, as `FrameSummary.colno` / `end_colno`. */
  col?: number | null;
  endCol?: number | null;
  /** False for an "<exec>" frame that is not the learner's code (the tests also run as "<exec>"). Default true. */
  own?: boolean;
}

/** SyntaxError fields as Python has them (offsets 1-based code points). */
export interface PyRawSyntax {
  filename: string | null;
  line: number | null;
  offset?: number | null;
  endLine?: number | null;
  endOffset?: number | null;
}

/** What the worker reads from the exception after a failed run. */
export interface PyRawErrorInfo {
  /** Set when the exception is a SyntaxError (or subclass) that carries a location. */
  syntax?: PyRawSyntax | null;
  /** Outermost first, as `traceback.extract_tb` lists them. */
  frames: PyRawFrame[];
}

export interface PickOptions {
  /** The run's temporary directory (the worker writes the workspace files there): frames under it are workspace files. */
  runDir?: string | null;
  /** Workspace file names; a frame under `runDir` counts only when it names one of these. Omit to accept any. */
  files?: readonly string[];
  /** "tests": a SyntaxError in "<exec>" is then the tests' own source, never the learner's. Default "code". */
  phase?: "code" | "tests";
}

const EXEC = "<exec>";

/** The learner file a Python filename names: null for the code that was run, a workspace file name, or undefined (library, internal). */
export function learnerFileOf(filename: string | null | undefined, opts: PickOptions = {}): string | null | undefined {
  if (!filename) return undefined;
  if (filename === EXEC) return null;
  const dirs = opts.runDir ? [opts.runDir.replace(/\/+$/, "")] : [];
  for (const dir of dirs) {
    if (!filename.startsWith(`${dir}/`)) continue;
    const rel = filename.slice(dir.length + 1);
    if (!rel || rel.split("/").includes("..")) return undefined;
    if (opts.files && !opts.files.includes(rel)) return undefined;
    return rel;
  }
  return undefined;
}

const intOrNull = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.trunc(n) : null);

/** A SyntaxError's fields as a location (offsets become 0-based; an unknown end becomes null). Null when there is no line. */
export function syntaxToLocation(s: PyRawSyntax, file: string | null): PyErrorLocation | null {
  const line = intOrNull(s.line);
  if (!line || line < 1) return null;
  const offset = intOrNull(s.offset);
  const endLine = intOrNull(s.endLine);
  const endOffset = intOrNull(s.endOffset);
  const col = offset !== null && offset >= 1 ? offset - 1 : null;
  const endCol = endOffset !== null && endOffset >= 1 ? endOffset - 1 : null;
  return { file, line, endLine: endLine && endLine >= line ? endLine : null, col, endCol, unit: "codepoint", kind: "syntax" };
}

/**
 * Where the learner's code failed: a SyntaxError's own location when it is in learner code, otherwise the DEEPEST traceback frame
 * that is learner code ("<exec>", or a workspace file under the run directory). Library and Pyodide frames are skipped.
 */
export function pickErrorLocation(info: PyRawErrorInfo | null | undefined, opts: PickOptions = {}): PyErrorLocation | null {
  if (!info) return null;
  const s = info.syntax;
  if (s) {
    const file = learnerFileOf(s.filename, opts);
    const usable = file !== undefined && !(file === null && opts.phase === "tests");
    if (usable) {
      const loc = syntaxToLocation(s, file);
      if (loc) return loc;
    }
  }
  for (let k = info.frames.length - 1; k >= 0; k--) {
    const f = info.frames[k];
    const file = learnerFileOf(f.filename, opts);
    if (file === undefined || f.own === false) continue;
    const line = intOrNull(f.line);
    if (!line || line < 1) continue;
    const endLine = intOrNull(f.endLine);
    const col = intOrNull(f.col);
    const endCol = intOrNull(f.endCol);
    return {
      file,
      line,
      endLine: endLine && endLine >= line ? endLine : null,
      col: col !== null && col >= 0 ? col : null,
      endCol: endCol !== null && endCol >= 0 ? endCol : null,
      unit: "utf8",
      kind: "runtime",
    };
  }
  return null;
}

/** Lines as Python splits source (\n, \r\n, \r), with each line's start offset in the string. */
export function pyLines(source: string): { start: number; text: string }[] {
  const out: { start: number; text: string }[] = [];
  const re = /\r\n|\r|\n/g;
  let start = 0;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    out.push({ start, text: source.slice(start, m.index) });
    start = m.index + m[0].length;
  }
  out.push({ start, text: source.slice(start) });
  return out;
}

/** A 0-based column in `unit` to a 0-based UTF-16 column of `text`. Clamped to the line; a byte inside a character rounds down. */
export function toUtf16Col(text: string, col: number, unit: PyErrorLocation["unit"]): number {
  if (col <= 0) return 0;
  let counted = 0;
  let i = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const w = unit === "codepoint" ? 1 : cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (counted + w > col) return i;
    counted += w;
    i += ch.length;
    if (counted === col) return i;
  }
  return text.length;
}

const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch);
const isSpace = (ch: string | undefined) => ch === " " || ch === "\t" || ch === "\f";

/** First non-blank column (0-based) and the length of `text` without trailing blanks. */
function trimmedBounds(text: string): [number, number] {
  const first = text.search(/[^ \t\f]/);
  if (first < 0) return [0, text.length];
  return [first, text.replace(/[ \t\f]+$/, "").length];
}

/**
 * The editor range of a location in `source` (the text that ran). Rules when Python is vague:
 *  - no column: the line from its first non-blank character to its last;
 *  - no usable end (unknown, before the start, or empty): the word at the start, or the run of indentation at the start, or one
 *    character; past the end of the line: the line's last character (or the line, when it is blank).
 * Null when the line does not exist in `source`.
 */
export function locationToRange(source: string, loc: PyErrorLocation): PyRange | null {
  const lines = pyLines(source);
  if (loc.line < 1 || loc.line > lines.length) {
    // "unexpected EOF" style errors can name the line after the last one: mark the end of the last non-blank line.
    if (loc.kind !== "syntax" || loc.line !== lines.length + 1) return null;
    for (let n = lines.length; n >= 1; n--) {
      const [a, b] = trimmedBounds(lines[n - 1].text);
      if (b > a) return { line: n, col: Math.max(a, b - 1) + 1, endLine: n, endCol: b + 1 };
    }
    return null;
  }
  const text = lines[loc.line - 1].text;
  if (loc.col === null) {
    const [a, b] = trimmedBounds(text);
    return { line: loc.line, col: a + 1, endLine: loc.line, endCol: Math.max(a, b) + 1 };
  }
  const start = toUtf16Col(text, loc.col, loc.unit);
  let endLine = loc.endLine ?? loc.line;
  let end: number | null = null;
  if (loc.endCol !== null && endLine <= lines.length) {
    const e = toUtf16Col(lines[endLine - 1].text, loc.endCol, loc.unit);
    if (endLine > loc.line || e > start) end = e;
  }
  if (end === null) {
    endLine = loc.line;
    if (start >= text.length) {
      const [a, b] = trimmedBounds(text);
      return b > a ? { line: loc.line, col: b, endLine: loc.line, endCol: b + 1 } : { line: loc.line, col: 1, endLine: loc.line, endCol: text.length + 1 };
    }
    let j = start;
    if (isWord(text[j])) while (j < text.length && isWord(text[j])) j++;
    else if (isSpace(text[j])) while (j < text.length && isSpace(text[j])) j++;
    else j += text.codePointAt(j)! > 0xffff ? 2 : 1;
    end = j;
  }
  return { line: loc.line, col: start + 1, endLine, endCol: end + 1 };
}

/** Character offsets (UTF-16, end exclusive) of a range in `source`. Columns past a line's end are clamped to it. */
export function rangeToOffsets(source: string, r: PyRange): { from: number; to: number } {
  const lines = pyLines(source);
  const at = (line: number, col: number) => {
    const l = lines[Math.min(Math.max(line, 1), lines.length) - 1];
    return l.start + Math.min(Math.max(col - 1, 0), l.text.length);
  };
  const from = at(r.line, r.col);
  return { from, to: Math.max(from, at(r.endLine, r.endCol)) };
}

/** The range (1-based lines and columns) of character offsets in `source`. */
export function offsetsToRange(source: string, from: number, to: number): PyRange {
  const lines = pyLines(source);
  const pos = (off: number) => {
    let k = lines.length - 1;
    while (k > 0 && lines[k].start > off) k--;
    return { line: k + 1, col: Math.min(Math.max(off - lines[k].start, 0), lines[k].text.length) + 1 };
  };
  const a = pos(from), b = pos(Math.max(from, to));
  return { line: a.line, col: a.col, endLine: b.line, endCol: b.col };
}

/** The friendly marker text: the exception line from a (cleaned) traceback, plus its plain-language hint when there is one. */
export function pyMarkerMessage(errorText: string | null | undefined): string {
  const text = friendlyPyError(errorText ?? "");
  const [body, hint] = text.split(/\n\n(?=Hint: )/);
  const lines = (body ?? "").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  const exc = [...lines].reverse().find((l) => /^[A-Za-z_][\w.]*(Error|Exception|Exit|Interrupt|Warning)\b/.test(l)) ?? lines[lines.length - 1] ?? "Error";
  return hint ? `${exc}\n${hint}` : exc;
}

/** A location in `source` as a document diagnostic (offsets), or null when the location is not in `source`. */
export function locationToDiagnostic(source: string, loc: PyErrorLocation, message: string, severity: PyDiagnostic["severity"] = "error"): PyDiagnostic | null {
  const r = locationToRange(source, loc);
  if (!r) return null;
  const { from, to } = rangeToOffsets(source, r);
  return { from, to, severity, message, source: loc.kind === "syntax" ? "python-syntax" : "python-run" };
}

/** A range plus what kind of error put it there (a fixed SyntaxError's marker can then be cleared by the syntax check). */
export type PyMarkRange = PyRange & { kind?: PyErrorLocation["kind"] };

/** Where to mark a failed run in a (multi-file) workspace: the file, its 1-based line, the exact range when known, the message. */
export interface PyErrorMark {
  file: string;
  line: number;
  range?: PyMarkRange;
  message?: string;
}

/**
 * The marker for a failed run: the exact range from `errorLocation` in the file it names (null = `ranFile`, the code that was run),
 * converted with that file's text in `sources`; else the whole `errorLine` of `ranFile`; else null.
 */
export function errorMarkOf(
  r: { error?: string; errorLine?: number; errorLocation?: PyErrorLocation },
  ctx: { ranFile: string; sources: Readonly<Record<string, string>> },
): PyErrorMark | null {
  const message = r.error ? pyMarkerMessage(r.error) : undefined;
  const loc = r.errorLocation;
  if (loc) {
    const file = loc.file ?? ctx.ranFile;
    const src = ctx.sources[file];
    const range = src !== undefined ? locationToRange(src, loc) : null;
    if (range) return { file, line: range.line, range: { ...range, kind: loc.kind }, message };
  }
  return r.errorLine ? { file: ctx.ranFile, line: r.errorLine, message } : null;
}
