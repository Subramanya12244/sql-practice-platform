/**
 * Python navigation for the editors (go to definition, find references, outline). Pure: no Monaco, no CodeMirror, no DOM; loaded on
 * first use by lib/editor/cm/navigation.ts, sqlEditor/navMonaco.ts (`attachPythonNavigation`) and editorTools/navCommands.ts.
 *
 * Simple and token-based on purpose: a small tokenizer (strings, comments, brackets, indentation) and Python's scoping rules for one
 * file. Module, class, function, lambda and comprehension scopes; a name assigned anywhere in a function is local to the whole
 * function unless declared `global` / `nonlocal`; class bodies are not visible from their methods.
 * Bindings: def, class, parameters, assignment targets (also tuple, augmented, annotated, walrus), for targets, `with … as`,
 * `except … as`, imports, global / nonlocal.
 * Limits (documented): one file only (no import resolution), no attribute resolution (`self.x`, `obj.method`), names inside
 * f-string braces are not seen, builtins have no definition.
 */

export interface PyDefinition {
  name: string;
  kind: "function" | "method" | "class" | "variable" | "parameter" | "import";
  from: number;
  to: number;
  line: number;
}

export interface PyReference { from: number; to: number; line: number; isDefinition: boolean }

export interface PySymbol {
  name: string;
  kind: "function" | "method" | "class" | "variable" | "import";
  /** The enclosing class or function, when nested. */
  container?: string;
  from: number;
  to: number;
  line: number;
  depth: number;
}

/* ───────────────────────────── tokenizer ───────────────────────────── */

type Kind = "name" | "op" | "string" | "number";
interface Tok { kind: Kind; value: string; start: number; end: number; line: number; depth: number; lineStart: boolean; indent: number }

const KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else", "except",
  "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try",
  "while", "with", "yield",
]);
const OPS3 = ["**=", "//=", ">>=", "<<=", "..."];
const OPS2 = ["->", ":=", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "@=", "**", "//", "<<", ">>"];

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const n = src.length;
  let i = 0;
  let line = 1;
  let depth = 0;
  let atLineStart = true;
  let indent = 0;
  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; if (depth === 0) atLineStart = true; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === "\f") { i++; continue; }
    if (c === "\\" && src[i + 1] === "\n") { i += 2; line++; continue; }
    if (c === "#") { while (i < n && src[i] !== "\n") i++; continue; }
    if (atLineStart) {
      const ls = src.lastIndexOf("\n", i - 1) + 1;
      indent = src.slice(ls, i).replace(/\t/g, "    ").length;
    }
    const start = i;
    const startLine = line;
    const push = (kind: Kind, value: string) => {
      out.push({ kind, value, start, end: i, line: startLine, depth, lineStart: atLineStart, indent });
      atLineStart = false;
    };
    const pre = /^[rRbBuUfF]{0,2}(['"])/.exec(src.slice(i, i + 3));
    if (pre && (pre[0].length === 1 || /[A-Za-z]/.test(c))) {
      i += pre[0].length - 1;
      const q = src[i];
      const triple = src.startsWith(q.repeat(3), i);
      i += triple ? 3 : 1;
      while (i < n) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === "\n") { if (!triple) break; line++; }
        if (triple ? src.startsWith(q.repeat(3), i) : src[i] === q) { i += triple ? 3 : 1; break; }
        i++;
      }
      push("string", src.slice(start, i));
      continue;
    }
    if (/[A-Za-z_\u0080-￿]/.test(c)) {
      while (i < n && /[\w\u0080-￿]/.test(src[i])) i++;
      push("name", src.slice(start, i));
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      while (i < n && /[\w.]/.test(src[i])) i++;
      push("number", src.slice(start, i));
      continue;
    }
    const op = OPS3.find((o) => src.startsWith(o, i)) ?? OPS2.find((o) => src.startsWith(o, i)) ?? c;
    i += op.length;
    if (op === "(" || op === "[" || op === "{") { push("op", op); depth++; continue; }
    if (op === ")" || op === "]" || op === "}") { depth = Math.max(0, depth - 1); push("op", op); continue; }
    push("op", op);
  }
  return out;
}

/* ───────────────────────────── scopes ───────────────────────────── */

interface Scope {
  kind: "module" | "function" | "class" | "lambda" | "comprehension";
  name: string;
  parent: Scope | null;
  /** Token index of the first binding of each name, then every binding. */
  defs: Map<string, number[]>;
  globals: Set<string>;
  nonlocals: Set<string>;
  headerIndent: number;
  depth: number;
}

interface Model {
  text: string;
  toks: Tok[];
  owner: Scope[];
  module: Scope;
  /** Kind of each binding token. */
  bindKind: Map<number, PyDefinition["kind"]>;
  /** Tokens that are names but never references (keyword arguments, attributes). */
  skip: Set<number>;
  /** Function and class definitions in source order, with their scope (the outline). */
  blocks: { tok: number; scope: Scope; kind: "function" | "method" | "class"; container: Scope }[];
}

let cache: Model | null = null;

function newScope(kind: Scope["kind"], name: string, parent: Scope | null, headerIndent: number): Scope {
  return { kind, name, parent, defs: new Map(), globals: new Set(), nonlocals: new Set(), headerIndent, depth: parent ? parent.depth + (kind === "function" || kind === "class" ? 1 : 0) : 0 };
}

function matchClose(toks: Tok[], open: number): number {
  const d = toks[open].depth;
  for (let k = open + 1; k < toks.length; k++) if (toks[k].kind === "op" && /[)\]}]/.test(toks[k].value) && toks[k].depth === d) return k;
  return toks.length;
}

function build(text: string): Model {
  if (cache?.text === text) return cache;
  const toks = text.length > 200_000 ? [] : tokenize(text);
  const module = newScope("module", "", null, -1);
  const m: Model = { text, toks, owner: new Array(toks.length).fill(module), module, bindKind: new Map(), skip: new Set(), blocks: [] };
  const bind = (s: Scope, k: number, kind: PyDefinition["kind"]) => {
    const name = toks[k].value;
    const list = s.defs.get(name);
    if (list) list.push(k); else s.defs.set(name, [k]);
    m.bindKind.set(k, kind);
  };
  const isName = (k: number) => toks[k]?.kind === "name" && !KEYWORDS.has(toks[k].value);
  const isOp = (k: number, ...v: string[]) => toks[k]?.kind === "op" && v.includes(toks[k].value);
  // A binding target: a bare name (not an attribute, subscript or call).
  const targetName = (k: number) => isName(k) && !isOp(k - 1, ".") && !isOp(k + 1, ".", "(", "[");
  const stack: Scope[] = [module];
  const top = () => stack[stack.length - 1];

  // Logical lines.
  const lines: [number, number][] = [];
  for (let k = 0; k < toks.length; k++) {
    if (toks[k].lineStart || k === 0) lines.push([k, k + 1]);
    else lines[lines.length - 1][1] = k + 1;
  }
  const bindStatement = (s: number, e: number, fallback: Scope): void => {
    if (s >= e) return;
    const word = toks[s].kind === "name" ? toks[s].value : "";
    const own = m.owner[s] ?? fallback;
    if (word === "global" || word === "nonlocal") {
      for (let p = s + 1; p < e; p++) if (isName(p)) (word === "global" ? own.globals : own.nonlocals).add(toks[p].value);
      return;
    }
    if (word === "import") {
      for (let p = s + 1; p < e; p++) {
        if (!isName(p)) continue;
        if (isOp(p - 1, ".")) { m.skip.add(p); continue; }
        if (toks[p + 1]?.kind === "name" && toks[p + 1].value === "as") { m.skip.add(p); continue; }
        if (toks[p - 1]?.value === "as" || isOp(p - 1, ",") || p === s + 1) bind(own, p, "import");
        else m.skip.add(p);
      }
      markDotted(s + 1, e);
      return;
    }
    if (word === "from") {
      const imp = toks.findIndex((t, p) => p > s && p < e && t.kind === "name" && t.value === "import");
      if (imp < 0) return;
      for (let p = s + 1; p < imp; p++) if (toks[p].kind === "name") m.skip.add(p);
      for (let p = imp + 1; p < e; p++) {
        if (!isName(p)) continue;
        if (toks[p + 1]?.kind === "name" && toks[p + 1].value === "as") m.skip.add(p);
        else bind(own, p, "import");
      }
      return;
    }
    markDotted(s, e);
    markKeywordArgs(m, s - 1, e);
    scanNested(s, e, own);
    // for … in, with … as, except … as at the start of the statement
    if (word === "for" || (word === "async" && toks[s + 1]?.value === "for")) {
      const f = word === "for" ? s : s + 1;
      for (let p = f + 1; p < e && !(toks[p].kind === "name" && toks[p].value === "in" && toks[p].depth === toks[f].depth); p++) if (targetName(p)) bind(own, p, "variable");
    }
    if (word === "with" || word === "except" || (word === "async" && toks[s + 1]?.value === "with")) {
      for (let p = s; p < e; p++) if (toks[p].kind === "name" && toks[p].value === "as" && targetName(p + 1)) bind(own, p + 1, "variable");
    }
    // Assignments: every segment before a top-level `=` (chained a = b = 1), augmented, annotated.
    const base = toks[s].depth;
    let segStart = s;
    for (let p = s; p < e; p++) {
      if (toks[p].depth !== base || toks[p].kind !== "op") continue;
      const v = toks[p].value;
      if (v === "=") { bindTargets(segStart, p, own); segStart = p + 1; }
      else if (/^(\+|-|\*|\/|%|&|\||\^|@|\*\*|\/\/|>>|<<)=$/.test(v) && targetName(p - 1) && p - 1 === s) bind(own, p - 1, "variable");
      else if (v === ":" && p === s + 1 && targetName(s) && !KEYWORDS.has(word)) bind(own, s, "variable");
    }
  };

  const bindTargets = (s: number, e: number, own: Scope): void => {
    for (let p = s; p < e; p++) {
      const t = toks[p];
      if (t.kind === "op" && !/^[()[\],*]$/.test(t.value)) return; // not a plain target list (a[i] = …, obj.x = …)
      if (targetName(p)) bind(own, p, "variable");
    }
  };

  /** `a.b.c`: names after a dot are attributes, never references. */
  const markDotted = (s: number, e: number): void => {
    for (let p = s; p < e; p++) if (toks[p].kind === "name" && isOp(p - 1, ".")) m.skip.add(p);
  };

  /** Comprehensions, lambdas and walrus targets inside one statement. */
  const scanNested = (s: number, e: number, own: Scope): void => {
    for (let p = s; p < e; p++) {
      const t = toks[p];
      if (t.kind === "op" && t.value === ":=" && targetName(p - 1)) {
        let host = m.owner[p - 1] ?? own;
        while (host.kind === "comprehension" && host.parent) host = host.parent;
        bind(host, p - 1, "variable");
      }
      if (t.kind === "op" && (t.value === "(" || t.value === "[" || t.value === "{")) {
        const close = Math.min(matchClose(toks, p), e);
        const fors: number[] = [];
        for (let q = p + 1; q < close; q++) if (toks[q].depth === t.depth + 1 && toks[q].kind === "name" && toks[q].value === "for") fors.push(q);
        if (fors.length) {
          const parent = m.owner[p] ?? own;
          const comp = newScope("comprehension", "", parent, Infinity);
          for (let q = p + 1; q < close; q++) if (m.owner[q] === parent) m.owner[q] = comp;
          for (const f of fors) {
            for (let q = f + 1; q < close && !(toks[q].kind === "name" && toks[q].value === "in" && toks[q].depth === t.depth + 1); q++) if (targetName(q)) bind(comp, q, "variable");
          }
        }
      }
      if (t.kind === "name" && t.value === "lambda") {
        const parent = m.owner[p] ?? own;
        const lam = newScope("lambda", "", parent, Infinity);
        let colon = p + 1;
        while (colon < e && !(isOp(colon, ":") && toks[colon].depth === t.depth)) colon++;
        let end = colon + 1;
        while (end < e && !(toks[end].depth === t.depth && isOp(end, ",", ")", "]", "}")) && toks[end].depth >= t.depth) end++;
        for (let q = p + 1; q < end; q++) if (m.owner[q] === parent) m.owner[q] = lam;
        for (let q = p + 1; q < colon; q++) if (isName(q) && toks[q].depth === t.depth && (q === p + 1 || isOp(q - 1, ",", "*", "**"))) bind(lam, q, "parameter");
      }
    }
  };

  for (const [a, b] of lines) {
    const indent = toks[a].indent;
    while (stack.length > 1 && indent <= top().headerIndent) stack.pop();
    const scope = top();
    for (let k = a; k < b; k++) m.owner[k] = scope;
    let k = a;
    if (isOp(k, "@")) { markKeywordArgs(m, k, b); continue; } // decorator: references only
    if (toks[k].value === "async" && toks[k].kind === "name") k++;
    const head = toks[k]?.kind === "name" ? toks[k].value : "";
    if ((head === "def" || head === "class") && isName(k + 1)) {
      const nameTok = k + 1;
      const kind = head === "class" ? "class" : scope.kind === "class" ? "method" : "function";
      bind(scope, nameTok, kind);
      const inner = newScope(head === "class" ? "class" : "function", toks[nameTok].value, scope, indent);
      m.blocks.push({ tok: nameTok, scope: inner, kind, container: scope });
      let j = nameTok + 1;
      if (isOp(j, "(")) {
        const close = matchClose(toks, j);
        if (head === "def") {
          // Parameter names belong to the function; defaults and annotations are evaluated outside it.
          for (let p = j + 1; p < close; p++) {
            if (isName(p) && toks[p].depth === toks[j].depth + 1 && (isOp(p - 1, "(", ",", "*", "**")) && !isOp(p + 1, ".")) { m.owner[p] = inner; bind(inner, p, "parameter"); }
          }
        } else markKeywordArgs(m, j, close);
        j = close + 1;
      }
      // The rest of the line after the header's ':' (a one-line body) belongs to the new scope.
      while (j < b && !(isOp(j, ":") && toks[j].depth === toks[a].depth)) j++;
      for (let p = j + 1; p < b; p++) m.owner[p] = inner;
      stack.push(inner);
      bindStatement(j + 1, b, inner);
      continue;
    }
    bindStatement(k, b, scope);
  }
  cache = m;
  return m;
}

/** `f(x=1)`: x is a keyword argument, not a reference. */
function markKeywordArgs(m: Model, s: number, e: number) {
  const { toks } = m;
  for (let p = Math.max(0, s); p < e; p++) {
    if (toks[p].kind !== "name" || toks[p + 1]?.kind !== "op" || toks[p + 1].value !== "=" || toks[p].depth === 0) continue;
    const prev = toks[p - 1];
    if (prev?.kind === "op" && (prev.value === "(" || prev.value === ",")) {
      // The innermost open bracket must be a call's '('.
      let q = p - 1;
      let d = 0;
      for (; q >= 0; q--) {
        const t = toks[q];
        if (t.kind !== "op") continue;
        if (/[)\]}]/.test(t.value)) d++;
        else if (/[([{]/.test(t.value)) { if (d === 0) break; d--; }
      }
      if (q >= 0 && toks[q].value === "(" && toks[q - 1] && (toks[q - 1].kind === "name" || /[)\]]/.test(toks[q - 1].value))) m.skip.add(p);
    }
  }
}

/* ───────────────────────────── resolution ───────────────────────────── */

const isRefToken = (m: Model, k: number) => {
  const t = m.toks[k];
  return !!t && t.kind === "name" && !KEYWORDS.has(t.value) && !m.skip.has(k) && !(m.toks[k - 1]?.kind === "op" && m.toks[k - 1].value === ".");
};

/** The scope that owns the name at token k, or null (builtin / unknown). */
function scopeOf(m: Model, k: number): Scope | null {
  const name = m.toks[k].value;
  let cur: Scope | null = m.owner[k];
  if (m.bindKind.has(k)) {
    // A binding: the scope it was bound in (global / nonlocal declarations redirect it).
    for (let s: Scope | null = cur; s; s = s.parent) if (s.defs.get(name)?.includes(k)) { cur = s; break; }
  }
  let first = true;
  while (cur) {
    if (cur.kind === "class" && !first) { cur = cur.parent; continue; }
    if (cur.globals.has(name)) return m.module;
    if (cur.nonlocals.has(name)) { cur = cur.parent; first = false; continue; }
    if (cur.defs.has(name)) return cur;
    cur = cur.parent;
    first = false;
  }
  return null;
}

function tokenAt(m: Model, offset: number): number {
  let best = -1;
  for (let i = 0; i < m.toks.length; i++) {
    const t = m.toks[i];
    if (t.start > offset) break;
    if (offset <= t.end && isRefToken(m, i)) best = i;
    if (t.start <= offset && offset < t.end) return isRefToken(m, i) ? i : best;
  }
  return best;
}

function bindingFor(m: Model, scope: Scope, name: string, k: number): number | null {
  const list = scope.defs.get(name);
  if (!list?.length) return null;
  if (list.includes(k)) return k;
  const before = list.filter((b) => m.toks[b].start < m.toks[k].start);
  return before.length ? before[before.length - 1] : list[0];
}

/** Where the name under `offset` is bound (the nearest binding before it in its scope, else the first one). */
export function definitionAt(text: string, offset: number): PyDefinition | null {
  const m = build(text);
  const k = tokenAt(m, offset);
  if (k < 0) return null;
  const scope = scopeOf(m, k);
  const b = scope ? bindingFor(m, scope, m.toks[k].value, k) : null;
  if (b === null) return null;
  const t = m.toks[b];
  return { name: t.value, kind: m.bindKind.get(b) ?? "variable", from: t.start, to: t.end, line: t.line };
}

/** Every use and binding of the same name in the same scope as `offset`, in source order. */
export function referencesAt(text: string, offset: number): PyReference[] {
  const m = build(text);
  const k = tokenAt(m, offset);
  if (k < 0) return [];
  const scope = scopeOf(m, k);
  if (!scope) return [];
  const name = m.toks[k].value;
  const out: PyReference[] = [];
  for (let i = 0; i < m.toks.length; i++) {
    if (m.toks[i].value !== name || !isRefToken(m, i) || scopeOf(m, i) !== scope) continue;
    out.push({ from: m.toks[i].start, to: m.toks[i].end, line: m.toks[i].line, isDefinition: m.bindKind.has(i) });
  }
  return out;
}

/** The outline: classes, functions and methods (nested), and module-level variables and imports (first binding). */
export function symbols(text: string): PySymbol[] {
  const m = build(text);
  const out: PySymbol[] = [];
  for (const b of m.blocks) {
    const t = m.toks[b.tok];
    out.push({ name: t.value, kind: b.kind, ...(b.container.kind !== "module" ? { container: b.container.name } : {}), from: t.start, to: t.end, line: t.line, depth: b.container.depth });
  }
  for (const [name, list] of m.module.defs) {
    const k = list[0];
    const kind = m.bindKind.get(k);
    if (kind !== "variable" && kind !== "import") continue;
    const t = m.toks[k];
    out.push({ name, kind, from: t.start, to: t.end, line: t.line, depth: 0 });
  }
  return out.sort((a, b) => a.from - b.from);
}
