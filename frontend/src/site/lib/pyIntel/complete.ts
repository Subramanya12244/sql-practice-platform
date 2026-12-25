/**
 * Python completion, engine-agnostic (Monaco and CodeMirror both map these items): names in scope at the caret, keywords,
 * built-ins with signatures, stdlib modules, pandas / NumPy members after a known alias or DataFrame, and DataFrame columns
 * (from the last run, or from a literal `pd.DataFrame({...})`). Unknown receivers get no member list rather than a guess.
 */
import { PY_BUILTINS, PY_KEYWORDS, PY_MODULES } from "../workspace";
import { API, members, OWNER_LABEL, type ApiEntry } from "./pandasApi";
import { analyze, namesAt, type Analysis, type Binding } from "./scope";
import { stringValue, tokenIndexBefore, type Tok } from "./tokens";
import { chainStart, columnsOf, exprType, type ColumnSource, type InferCtx } from "./infer";
import type { RuntimeColumnMap } from "./runtimeColumns";

export type PyItemKind = "keyword" | "function" | "method" | "property" | "module" | "variable" | "class" | "parameter" | "column";

export interface PyCompletion {
  label: string;
  kind: PyItemKind;
  /** Short right-hand detail (a signature, "parameter", "column · from your last run"). */
  detail?: string;
  /** Longer text for the info panel. */
  doc?: string;
  /** Text to insert when different from the label. */
  insert?: string;
  /** Lower sorts first. */
  rank: number;
}

export interface PyCompletionResult {
  /** Replace `[from, to)` with the chosen item. */
  from: number;
  to: number;
  items: PyCompletion[];
  /** `general` items should only open on a typed word or an explicit request. */
  context: "general" | "member" | "column" | "column-string" | "import";
}

export interface IntelOptions {
  /** Recorded runtime columns (lib/pyIntel/runtimeColumns.ts). */
  runtime?: RuntimeColumnMap | null;
  /** Reuse an analysis of the same text. */
  analysis?: Analysis;
}

export const MAX_INTEL_CHARS = 200_000;
const IDENT = /^[A-Za-z_]\w*$/;
const shortSig = (e: ApiEntry) => {
  const s = `(${e.params.join(", ")})`;
  return s.length > 42 ? `${s.slice(0, 40)}…)` : s;
};
const runLabel = (src: ColumnSource) => `column · ${src.source === "run" ? "from your last run" : "from this code"}`;

/** Documentation text for a curated entry: `Owner.name(params) -> Ret` and the doc line. */
export function entryDoc(e: ApiEntry, ownerPrefix = true): string {
  const prefix = ownerPrefix && e.owner !== "builtins" ? `${OWNER_LABEL[e.owner] ?? e.owner}.` : "";
  const head = e.kind === "function" ? `${prefix}${e.name}(${e.params.join(", ")})` : `${prefix}${e.name}`;
  const ret = e.returns && !/^(SELF|AGG|SELFROWS)$/.test(e.returns) ? ` -> ${e.returns}` : "";
  return `${head}${ret}\n${e.doc}`;
}

function bindingItem(b: Binding): PyCompletion {
  switch (b.kind) {
    case "function": return { label: b.name, kind: "function", detail: `def ${b.name}(${(b.params ?? []).map((p) => p.text).join(", ")})`, doc: b.doc, rank: 0 };
    case "class": return { label: b.name, kind: "class", detail: "class in this file", doc: b.doc, rank: 0 };
    case "import": return { label: b.name, kind: "module", detail: b.member ? `from ${b.module} import ${b.member}` : `import ${b.module}`, rank: 0 };
    case "parameter": return { label: b.name, kind: "parameter", detail: b.owner === "lambda" ? "lambda parameter" : `parameter of ${b.owner}()`, rank: 0 };
    case "comprehension": return { label: b.name, kind: "variable", detail: "comprehension variable", rank: 0 };
    default: return { label: b.name, kind: "variable", detail: `line ${b.line}`, rank: 0 };
  }
}

function memberItems(owner: string): PyCompletion[] {
  return members(owner).map((e) => ({
    label: e.name,
    kind: e.kind === "function" ? "method" : "property",
    detail: e.kind === "function" ? shortSig(e) : (e.returns ? `${e.returns}` : OWNER_LABEL[owner]),
    doc: entryDoc(e),
    rank: 1,
  }));
}

/** Completion at `offset` (0-based) in `src`; null when nothing should open (comments, plain strings, unknown receivers). */
export function pyCompletionsAt(src: string, offset: number, opts: IntelOptions = {}): PyCompletionResult | null {
  if (src.length > MAX_INTEL_CHARS) return null;
  const a = opts.analysis ?? analyze(src);
  const ctx: InferCtx = { a, runtime: opts.runtime };
  const toks = a.tok.tokens;
  const i = tokenIndexBefore(toks, offset);
  const cur: Tok | undefined = i >= 0 ? toks[i] : undefined;
  if (cur?.kind === "comment" && offset <= cur.to) return null;
  if (cur?.kind === "string" && (offset < cur.to || !cur.closed)) return columnInString(ctx, toks, i, offset);
  if (cur?.kind === "number" && offset <= cur.to) return null;

  let from = offset;
  let wi = i;
  if (cur?.kind === "name" && cur.to === offset) { from = cur.from; wi = i - 1; }
  const prev = wi >= 0 ? toks[wi] : undefined;

  if (prev?.kind === "op" && prev.text === ".") {
    const start = wi >= 1 ? chainStart(toks, wi - 1) : -1;
    if (start < 0) return null;
    const t = exprType(ctx, toks, start, wi);
    let items: PyCompletion[] = [];
    if (t?.kind === "api") {
      items = memberItems(t.owner);
      if (t.owner === "DataFrame" && start === wi - 1) {
        const cols = columnsOf(ctx, toks[start].text, offset);
        if (cols) {
          const taken = new Set(items.map((x) => x.label));
          items.push(...cols.columns.filter((c) => IDENT.test(c) && !taken.has(c)).map((c): PyCompletion => ({ label: c, kind: "column", detail: runLabel(cols), rank: 0 })));
        }
      }
    } else if (t?.kind === "module") {
      items = (PY_MODULES[t.name] ?? []).map((m) => ({ label: m, kind: "function", detail: `${t.name}.${m}`, rank: 1 }));
    }
    return items.length ? { from, to: offset, items, context: "member" } : null;
  }

  if (prev?.kind === "op" && prev.text === "[" && wi >= 1 && toks[wi - 1].kind === "name" && chainStart(toks, wi - 1) === wi - 1) {
    const cols = frameColumns(ctx, toks[wi - 1], offset);
    if (cols) return { from, to: offset, items: cols.columns.map((c) => ({ label: JSON.stringify(c), kind: "column", detail: runLabel(cols), rank: 0 })), context: "column" };
  }

  // `import x` / `from x import`: module names only.
  const lineHead = headOfLine(toks, wi);
  if (lineHead && (lineHead.text === "import" || lineHead.text === "from") && (prev === lineHead || (prev?.text === "," && lineHead.text === "import"))) {
    const mods = ["pandas", "numpy", ...Object.keys(PY_MODULES)];
    return { from, to: offset, items: mods.map((m) => ({ label: m, kind: "module", detail: "module", rank: 1 })), context: "import" };
  }

  const scoped = namesAt(a, from).map(bindingItem);
  const mine = new Set(scoped.map((x) => x.label));
  const builtins = API.builtins;
  const items: PyCompletion[] = [
    ...scoped,
    ...PY_KEYWORDS.map((k): PyCompletion => ({ label: k, kind: "keyword", rank: 2 })),
    ...PY_BUILTINS.filter((b) => !mine.has(b)).map((b): PyCompletion => {
      const e = builtins.get(b);
      return { label: b, kind: "function", detail: e ? shortSig(e) : "built-in", doc: e ? entryDoc(e) : undefined, rank: 2 };
    }),
    ...Object.keys(PY_MODULES).filter((m) => !mine.has(m)).map((m): PyCompletion => ({ label: m, kind: "module", detail: "module", rank: 3 })),
  ];
  return { from, to: offset, items, context: "general" };
}

/** First token of the logical line that holds token `k`. */
function headOfLine(toks: Tok[], k: number): Tok | undefined {
  let j = k;
  while (j > 0 && toks[j - 1].kind !== "newline") j--;
  return j >= 0 && j <= k ? toks[j] : undefined;
}

/** Columns for `name[` when `name` is a DataFrame (known from the code or from recorded runtime columns). */
function frameColumns(ctx: InferCtx, nameTok: Tok, offset: number): ColumnSource | null {
  const t = exprType(ctx, [nameTok], 0, 1);
  if (!(t?.kind === "api" && t.owner === "DataFrame") && !ctx.runtime?.[nameTok.text]) return null;
  return columnsOf(ctx, nameTok.text, offset);
}

/** Inside a string: only `df["…` offers column names. */
function columnInString(ctx: InferCtx, toks: Tok[], i: number, offset: number): PyCompletionResult | null {
  const s = toks[i];
  const open = toks[i - 1];
  const recv = toks[i - 2];
  if (!(open?.text === "[" && recv?.kind === "name" && chainStart(toks, i - 2) === i - 2)) return null;
  if (/^[rRbBuUfF]*('''|""")/.test(s.text)) return null;
  const cols = frameColumns(ctx, recv, offset);
  if (!cols) return null;
  const from = s.from + (s.text.length - stringValue({ ...s, closed: false }).length);
  if (offset < from) return null;
  return { from, to: offset, items: cols.columns.map((c) => ({ label: c, kind: "column", detail: runLabel(cols), rank: 0 })), context: "column-string" };
}
