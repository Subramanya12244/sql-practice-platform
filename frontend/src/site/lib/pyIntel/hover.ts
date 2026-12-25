/**
 * Hover facts for a Python name: a built-in or curated pandas / NumPy member (signature + one line), the learner's own function
 * (signature + first docstring line), a class, an import, a parameter, or a variable ("assigned on line N"). Lines use `code`
 * spans like the SQL hover (lib/sqlEditor), so both editors render them the same way.
 */
import { lookup, OWNER_LABEL } from "./pandasApi";
import { analyze, resolve, type Binding } from "./scope";
import { PY_KEYWORD_SET, tokenIndexBefore, type Tok } from "./tokens";
import { chainStart, columnsOf, exprType, typeLabel, type InferCtx } from "./infer";
import { MAX_INTEL_CHARS, type IntelOptions } from "./complete";

export interface PyHover {
  from: number;
  to: number;
  lines: string[];
}

const ret = (r?: string) => (r && !/^(SELF|AGG|SELFROWS)$/.test(r) ? ` -> ${r}` : "");
const tick = (s: string) => `\`${s.replace(/`/g, "'")}\``;

/** The name token at `offset` (the caret may sit at either end of it). */
function nameAt(toks: Tok[], offset: number): number {
  const i = tokenIndexBefore(toks, offset + 1);
  for (const k of [i, i - 1]) if (k >= 0 && toks[k].kind === "name" && toks[k].from <= offset && offset <= toks[k].to) return k;
  return -1;
}

function bindingLines(b: Binding, ctx: InferCtx): string[] {
  const params = (b.params ?? []).map((p) => p.text).join(", ");
  switch (b.kind) {
    case "function":
      return [tick(`def ${b.name}(${params})${b.returns ? ` -> ${b.returns}` : ""}`), b.doc ?? `Your function, defined on line ${b.line}.`];
    case "class":
      return [tick(`class ${b.name}${b.params ? `(${params})` : ""}`), b.doc ?? `Your class, defined on line ${b.line}.`];
    case "import": {
      const what = b.member ? `from ${b.module} import ${b.member}${b.member !== b.name ? ` as ${b.name}` : ""}` : `import ${b.module}${b.module !== b.name ? ` as ${b.name}` : ""}`;
      return [tick(what), `Imported on line ${b.line}.`];
    }
    case "parameter":
      return [tick(b.name), b.owner === "lambda" ? `Lambda parameter (line ${b.line}).` : `Parameter of ${tick(`${b.owner}()`)} (line ${b.line}).`];
    case "loop":
      return [tick(b.name), `Loop variable, assigned on line ${b.line}.`];
    case "comprehension":
      return [tick(b.name), `Comprehension variable (only inside its brackets), line ${b.line}.`];
    case "with":
      return [tick(b.name), `Bound by ${tick("with … as")} on line ${b.line}.`];
    case "except":
      return [tick(b.name), `The caught exception, line ${b.line}.`];
    default: {
      const lines = [tick(b.name), `Assigned on line ${b.line}.`];
      const v = b.value;
      if (v?.length) {
        const t = exprType(ctx, v, 0, v.length);
        const label = typeLabel(t);
        if (label && t?.kind === "api") lines.push(`Built by a call that returns a ${label}.`);
      }
      const cols = b.kind === "variable" ? columnsOf(ctx, b.name, b.offset + b.name.length) : null;
      if (cols) {
        const shown = cols.columns.slice(0, 8).join(", ");
        lines.push(`Columns ${cols.source === "run" ? "from your last run" : "from this code"}: ${tick(shown)}${cols.columns.length > 8 ? ` and ${cols.columns.length - 8} more` : ""}.`);
      }
      return lines;
    }
  }
}

/** Hover for the name at `offset`, or null (keywords, strings, comments, unknown attributes). */
export function pyHoverAt(src: string, offset: number, opts: IntelOptions = {}): PyHover | null {
  if (src.length > MAX_INTEL_CHARS) return null;
  const a = opts.analysis ?? analyze(src);
  const toks = a.tok.tokens;
  const i = nameAt(toks, offset);
  if (i < 0) return null;
  const tok = toks[i];
  if (PY_KEYWORD_SET.has(tok.text)) return null;
  const ctx: InferCtx = { a, runtime: opts.runtime };
  const range = { from: tok.from, to: tok.to };
  const prev = toks[i - 1];
  if (prev?.text === "." && i >= 2) {
    const start = chainStart(toks, i - 2);
    if (start < 0) return null;
    const t = exprType(ctx, toks, start, i - 1);
    if (t?.kind === "api") {
      const e = lookup(t.owner, tok.text);
      if (e) {
        const head = `${OWNER_LABEL[t.owner] ?? t.owner}.${e.name}${e.kind === "function" ? `(${e.params.join(", ")})` : ""}${ret(e.returns)}`;
        return { ...range, lines: [tick(head), e.doc] };
      }
      if (t.owner === "DataFrame" && start === i - 2) {
        const cols = columnsOf(ctx, toks[start].text, tok.from);
        if (cols?.columns.includes(tok.text)) return { ...range, lines: [tick(`${toks[start].text}.${tok.text}`), `Column ${cols.source === "run" ? "from your last run" : "from this code"}.`] };
      }
    }
    if (t?.kind === "module") return { ...range, lines: [tick(`${t.name}.${tok.text}`), `From the ${tick(t.name)} module.`] };
    return null;
  }
  const b = resolve(a, tok.text, tok.from);
  if (b) return { ...range, lines: bindingLines(b, ctx) };
  const bi = lookup("builtins", tok.text);
  if (bi) return { ...range, lines: [tick(`${bi.name}(${bi.params.join(", ")})${ret(bi.returns)}`), `Built-in. ${bi.doc}`] };
  return null;
}
