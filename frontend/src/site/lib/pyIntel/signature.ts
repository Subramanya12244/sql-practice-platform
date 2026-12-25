/**
 * Signature help for the call around the caret: built-ins and curated pandas / NumPy calls (pandasApi.ts), and the learner's
 * own `def` / class (`__init__` without `self`). The active parameter follows commas at the call's own bracket level and
 * `name=` keywords. Pure: both editors render the result.
 */
import { OWNER_LABEL } from "./pandasApi";
import { analyze, type Param } from "./scope";
import { tokenIndexBefore, PY_KEYWORD_SET, type Tok } from "./tokens";
import { chainStart, exprType, type InferCtx } from "./infer";
import { MAX_INTEL_CHARS, type IntelOptions } from "./complete";

export interface PySignature {
  /** e.g. `DataFrame.merge(right, how='inner', on=None)`. */
  label: string;
  /** Each parameter's range inside `label` (`end` exclusive). */
  params: { label: string; start: number; end: number }[];
  /** Index into `params`, or -1 when the caret is past the last one. */
  active: number;
  doc?: string;
  /** Where the facts come from: `built-in`, `pandas`, `NumPy`, `your code`. */
  source: string;
  /** Offset of the call's `(`. */
  open: number;
}

const paramName = (text: string) => text.replace(/^\*+/, "").split(/[:=\s]/)[0];

function build(prefix: string, params: (Param | string)[], suffix = ""): Pick<PySignature, "label" | "params"> {
  let label = `${prefix}(`;
  const out: PySignature["params"] = [];
  params.forEach((p, k) => {
    const text = typeof p === "string" ? p : p.text;
    const marker = typeof p === "string" ? p === "/" || p === "*" : !!p.marker;
    if (k) label += ", ";
    if (!marker) out.push({ label: text, start: label.length, end: label.length + text.length });
    label += text;
  });
  return { label: `${label})${suffix}`, params: out };
}

/** The signature for the innermost call whose parentheses hold `offset`, or null. */
export function pySignatureAt(src: string, offset: number, opts: IntelOptions = {}): PySignature | null {
  if (src.length > MAX_INTEL_CHARS) return null;
  const a = opts.analysis ?? analyze(src);
  const toks = a.tok.tokens;
  const last = tokenIndexBefore(toks, offset);
  if (last >= 0 && toks[last].kind === "comment" && offset <= toks[last].to) return null;
  type Open = { idx: number; commas: number; seg: number };
  let stack: Open[] = [];
  for (let k = 0; k <= last; k++) {
    const t = toks[k];
    if (t.kind === "newline") { stack = []; continue; }
    if (t.kind !== "op") continue;
    if (t.to > offset) break;
    if (t.text === "(" || t.text === "[" || t.text === "{") stack.push({ idx: k, commas: 0, seg: k + 1 });
    else if (t.text === ")" || t.text === "]" || t.text === "}") stack.pop();
    else if (t.text === "," && stack.length && t.depth === toks[stack[stack.length - 1].idx].depth + 1) {
      const top = stack[stack.length - 1];
      top.commas++;
      top.seg = k + 1;
    }
  }
  let call: Open | undefined;
  for (let s = stack.length - 1; s >= 0; s--) if (toks[stack[s].idx].text === "(") { call = stack[s]; break; }
  if (!call) return null;
  const open = toks[call.idx];
  const before = toks[call.idx - 1];
  if (!before || !(before.kind === "name" ? !PY_KEYWORD_SET.has(before.text) : before.text === ")" || before.text === "]")) return null;
  const pre = toks[call.idx - 2];
  if (pre && pre.kind === "name" && (pre.text === "def" || pre.text === "class")) return null;
  const start = chainStart(toks, call.idx - 1);
  if (start < 0) return null;
  const ctx: InferCtx = { a, runtime: opts.runtime };
  const t = exprType(ctx, toks, start, call.idx);
  let sig: Omit<PySignature, "active" | "open"> | null = null;
  if (t?.kind === "callable") {
    const e = t.entry;
    const prefix = t.owner === "builtins" ? e.name : `${OWNER_LABEL[t.owner] ?? t.owner}.${e.name}`;
    const ret = e.returns && !/^(SELF|AGG|SELFROWS)$/.test(e.returns) ? ` -> ${e.returns}` : "";
    sig = { ...build(prefix, e.params, ret), doc: e.doc, source: t.owner === "builtins" ? "built-in" : t.owner.startsWith("numpy") || t.owner === "ndarray" || t.owner === "Generator" ? "NumPy" : "pandas" };
  } else if (t?.kind === "userfn") {
    const b = t.binding;
    let params = b.params ?? [];
    // `obj.method(...)` on the learner's own class is not resolved; a bare call shows every parameter.
    if (b.kind === "function" && b.scope.kind === "class") params = params.slice(1);
    sig = { ...build(b.name, params, b.returns ? ` -> ${b.returns}` : ""), doc: b.doc, source: "your code" };
  }
  if (!sig) return null;
  return { ...sig, active: activeParam(toks, call, last, offset, sig.params.map((p) => p.label)), open: open.from };
}

function activeParam(toks: Tok[], call: { idx: number; commas: number; seg: number }, last: number, offset: number, params: string[]): number {
  const depth = toks[call.idx].depth + 1;
  const seg = toks.slice(call.seg, last + 1).filter((t) => t.depth === depth && t.from < offset);
  if (seg.length >= 2 && seg[0].kind === "name" && seg[1].text === "=") {
    const k = params.findIndex((p) => paramName(p) === seg[0].text);
    if (k >= 0) return k;
    const kw = params.findIndex((p) => p.startsWith("**"));
    return kw;
  }
  const n = call.commas;
  if (n < params.length && !params[n].startsWith("**")) {
    const star = params.findIndex((p) => p.startsWith("*") && !p.startsWith("**"));
    return star >= 0 && n > star ? star : n;
  }
  const star = params.findIndex((p) => p.startsWith("*") && !p.startsWith("**"));
  return star >= 0 && n >= star ? star : -1;
}
