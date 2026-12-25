/**
 * "What is this?" for a receiver expression, limited to what the curated table knows: an imported pandas / NumPy module, a
 * DataFrame / Series / GroupBy / ndarray built by a known call (`pd.read_csv(...)`, `df.groupby(...)`, `np.array(...)`), a
 * stdlib module, or one of the learner's own functions. Anything else is unknown, and unknown means no member suggestions:
 * this is not type inference, only following assignments and known return types.
 */
import { PY_MODULES } from "../workspace";
import { API, lookup, returnOf, type ApiEntry } from "./pandasApi";
import { matchClose, resolve, splitTop, type Analysis, type Binding } from "./scope";
import { stringValue, type Tok } from "./tokens";
import type { RuntimeColumnMap } from "./runtimeColumns";

export type PyType =
  | { kind: "api"; owner: string; base?: string }
  | { kind: "callable"; owner: string; entry: ApiEntry }
  | { kind: "module"; name: string }
  | { kind: "userfn"; binding: Binding };

const MAX_DEPTH = 8;
const CHAIN_OPS = new Set([".", "(", ")", "[", "]"]);

/** Type for a module path: pandas / NumPy tables, else a stdlib module from lib/workspace. */
export function moduleType(path: string): PyType | null {
  if (API[path] && (path === "pandas" || path.startsWith("numpy"))) return { kind: "api", owner: path };
  if (PY_MODULES[path]) return { kind: "module", name: path };
  return null;
}

const typeFromName = (name: string | undefined, base?: string): PyType | null =>
  name === "Indexer" ? { kind: "api", owner: "Indexer", base } : name && API[name] ? { kind: "api", owner: name } : null;

export interface InferCtx {
  a: Analysis;
  /** Recorded runtime columns: a variable with columns is a DataFrame even when the code does not say so. */
  runtime?: RuntimeColumnMap | null;
}

/** Type of the expression in `toks[from, to)` (a name followed by `.attr`, `(...)` and `[...]` trailers). */
export function exprType(ctx: InferCtx, toks: Tok[], from: number, to: number, depth = 0): PyType | null {
  if (depth > MAX_DEPTH || from >= to) return null;
  if (toks[from].text === "(" && matchClose(toks, from) === to - 1) return exprType(ctx, toks, from + 1, to - 1, depth + 1);
  const base = toks[from].depth;
  for (let k = from; k < to; k++) {
    const t = toks[k];
    if (t.depth === base && (t.kind === "op" ? !CHAIN_OPS.has(t.text) : k > from && toks[k - 1].text !== ".")) return null;
  }
  const head = toks[from];
  if (head.kind !== "name") return null;
  let t = nameType(ctx, head, depth);
  let k = from + 1;
  while (t && k < to) {
    const tk = toks[k];
    if (tk.text === ".") {
      const nm = toks[k + 1];
      if (!nm || nm.kind !== "name" || k + 1 >= to) return null;
      t = attrType(t, nm.text);
      k += 2;
    } else if (tk.text === "(" || tk.text === "[") {
      const close = matchClose(toks, k);
      if (close < 0 || close >= to) return null;
      t = tk.text === "(" ? callType(t) : subscriptType(t, toks, k, close);
      k = close + 1;
    } else return null;
  }
  return t;
}

function nameType(ctx: InferCtx, head: Tok, depth: number): PyType | null {
  const b = resolve(ctx.a, head.text, head.from);
  const runtimeFrame = (): PyType | null => (b && ctx.runtime?.[head.text] ? { kind: "api", owner: "DataFrame" } : null);
  if (!b) {
    const mod = PY_MODULES[head.text] ? moduleType(head.text) : null;
    if (mod) return mod;
    const bi = lookup("builtins", head.text);
    return bi ? { kind: "callable", owner: "builtins", entry: bi } : null;
  }
  if (b.kind === "import") {
    if (b.member) {
      const mod = moduleType(b.module ?? "");
      return mod ? attrType(mod, b.member) : moduleType(`${b.module}.${b.member}`);
    }
    return moduleType(b.module ?? b.name);
  }
  if (b.kind === "function" || b.kind === "class") return { kind: "userfn", binding: b };
  if (b.kind === "variable" && b.value?.length) {
    const v = b.value;
    const t = exprType(ctx, v, 0, v.length, depth + 1);
    if (t) return t;
  }
  return runtimeFrame();
}

function attrType(t: PyType, name: string): PyType | null {
  if (t.kind !== "api") return null;
  const e = lookup(t.owner, name);
  if (!e) return t.owner.startsWith("numpy") || t.owner === "pandas" ? moduleType(`${t.owner}.${name}`) : null;
  if (e.kind === "property") return typeFromName(e.returns, t.owner);
  return { kind: "callable", owner: t.owner, entry: e };
}

function callType(t: PyType): PyType | null {
  if (t.kind !== "callable") return null;
  return typeFromName(returnOf(t.entry, t.owner));
}

function subscriptType(t: PyType, toks: Tok[], open: number, close: number): PyType | null {
  if (t.kind !== "api") return null;
  const inner = toks[open + 1];
  const parts = splitTop(toks, open + 1, close, toks[open].depth + 1);
  switch (t.owner) {
    case "DataFrame":
      return { kind: "api", owner: inner?.kind === "string" && close === open + 2 ? "Series" : "DataFrame" };
    case "DataFrameGroupBy":
      return { kind: "api", owner: inner?.kind === "string" && close === open + 2 ? "SeriesGroupBy" : "DataFrameGroupBy" };
    case "Series":
    case "ndarray":
    case "Index":
      return { kind: "api", owner: t.owner };
    case "Indexer": {
      if (t.base !== "DataFrame") return t.base === "Series" ? { kind: "api", owner: "Series" } : null;
      const scalar = (p: Tok[]) => p.length === 1 && (p[0].kind === "string" || p[0].kind === "number");
      if (parts.length >= 2) return scalar(parts[1]) ? (scalar(parts[0]) ? null : { kind: "api", owner: "Series" }) : scalar(parts[0]) ? { kind: "api", owner: "Series" } : { kind: "api", owner: "DataFrame" };
      return scalar(parts[0]) ? { kind: "api", owner: "Series" } : { kind: "api", owner: "DataFrame" };
    }
    default:
      return null;
  }
}

/** Start index of the receiver chain that ends at `toks[end]` (a name, `)` or `]`), or -1. */
export function chainStart(toks: Tok[], end: number): number {
  let k = end;
  while (k >= 0) {
    const t = toks[k];
    if (t.kind === "op" && (t.text === ")" || t.text === "]")) {
      const want = t.text === ")" ? "(" : "[";
      let j = k - 1;
      while (j >= 0 && !(toks[j].kind === "op" && toks[j].text === want && toks[j].depth === t.depth)) j--;
      if (j < 0) return -1;
      k = j - 1;
      // `(a + b).x` has no name before the bracket: the bracket is the head.
      if (k < 0 || !(toks[k].kind === "name" || toks[k].text === ")" || toks[k].text === "]")) return j;
      continue;
    }
    if (t.kind !== "name") return -1;
    if (k > 0 && toks[k - 1].text === "." && toks[k - 1].depth === t.depth) { k -= 2; continue; }
    return k;
  }
  return -1;
}

export interface ColumnSource { columns: string[]; source: "run" | "code" }

/**
 * Columns of the DataFrame a variable holds at `offset`: the last run's columns when recorded for a variable this code assigns,
 * else the literal keys of `pd.DataFrame({"a": ...})` (directly, or through a variable holding the dict literal). Never guessed.
 */
export function columnsOf(ctx: InferCtx, name: string, offset: number): ColumnSource | null {
  const b = resolve(ctx.a, name, offset);
  if (!b) return null;
  const run = ctx.runtime?.[name];
  if (run?.length) return { columns: run, source: "run" };
  const keys = literalFrameKeys(ctx, b, 0);
  return keys.length ? { columns: keys, source: "code" } : null;
}

function literalFrameKeys(ctx: InferCtx, b: Binding, depth: number): string[] {
  const v = b.value;
  if (!v?.length || depth > 2) return [];
  const open = v.findIndex((t) => t.text === "(" && t.depth === v[0].depth);
  if (open < 1) return [];
  const callee = exprType(ctx, v, 0, open);
  if (!(callee?.kind === "callable" && callee.owner === "pandas" && callee.entry.name === "DataFrame")) return [];
  const first = v[open + 1];
  if (first?.text === "{") return dictKeys(v, open + 1);
  if (first?.kind === "name" && (v[open + 2]?.text === ")" || v[open + 2]?.text === ",")) {
    const d = resolve(ctx.a, first.text, first.from);
    if (d?.value?.[0]?.text === "{") return dictKeys(d.value, 0);
  }
  return [];
}

function dictKeys(toks: Tok[], open: number): string[] {
  const close = matchClose(toks, open);
  const end = close < 0 ? toks.length : close;
  const keys: string[] = [];
  for (const part of splitTop(toks, open + 1, end, toks[open].depth + 1)) {
    if (part.length >= 2 && part[0].kind === "string" && part[1].text === ":") keys.push(stringValue(part[0]));
  }
  return keys;
}

/** Short description of a type for labels and hover. */
export function typeLabel(t: PyType | null): string | null {
  if (!t) return null;
  if (t.kind === "api") return t.owner === "pandas" ? "pandas module" : t.owner.startsWith("numpy") ? `${t.owner} module` : t.owner === "Indexer" ? "indexer" : t.owner;
  if (t.kind === "module") return `${t.name} module`;
  return null;
}
