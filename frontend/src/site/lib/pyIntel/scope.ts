/**
 * Token-based scope analysis for Python editor intelligence: which names exist where. It finds module globals, function
 * parameters and locals, class bodies, imports and their aliases, loop / with / except targets, walrus targets, lambda
 * parameters and comprehension variables (limited to their brackets). Name lookup follows Python's rules closely enough for
 * suggestions (a class body is not visible from its methods; inner names shadow outer ones). It does no type inference.
 */
import { PY_KEYWORD_SET, stringValue, tokenize, type Tok, type Tokenized } from "./tokens";

export type BindingKind = "variable" | "parameter" | "function" | "class" | "import" | "loop" | "with" | "except" | "comprehension";

export interface Param {
  name: string;
  /** As written, e.g. `how='inner'`, `*args`, `x: int`. */
  text: string;
  /** `/` and bare `*` separators are kept for the label but take no argument. */
  marker?: boolean;
}

export interface Binding {
  name: string;
  kind: BindingKind;
  /** 1-based line of the name. */
  line: number;
  /** Offset of the name token. */
  offset: number;
  scope: Scope;
  /** Imports: the module (`pandas` for `import pandas as pd`, `pandas` for `from pandas import merge`). */
  module?: string;
  /** `from m import member as name`: the imported member. */
  member?: string;
  /** Assignments: the right-hand side tokens (for "what was this built from"). */
  value?: Tok[];
  /** def / class: parameters (class: its `__init__` parameters, filled after analysis), return annotation, first docstring line. */
  params?: Param[];
  returns?: string;
  doc?: string;
  /** Parameters: the function they belong to. */
  owner?: string;
}

export interface Scope {
  kind: "module" | "function" | "class" | "comprehension" | "lambda";
  name: string;
  /** Offsets the scope covers (`to` exclusive, except a scope still open at the end of the text). */
  from: number;
  to: number;
  parent: Scope | null;
  bindings: Binding[];
  /** Indentation of the `def` / `class` line (-1 for the module). */
  indent: number;
  /** The def / class binding that opened this scope. */
  def?: Binding;
}

export interface Analysis {
  src: string;
  tok: Tokenized;
  module: Scope;
  scopes: Scope[];
}

const COMPOUND = new Set(["if", "elif", "else", "while", "for", "try", "except", "finally", "with"]);
const AUG = new Set(["+=", "-=", "*=", "/=", "//=", "%=", "**=", ">>=", "<<=", "&=", "|=", "^=", "@="]);
const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

const isName = (t?: Tok) => !!t && t.kind === "name" && !PY_KEYWORD_SET.has(t.text);
const firstLine = (s: string) => s.trim().split(/\r?\n/)[0].trim();

/** Index of the token closing the bracket at `open` (or -1 when unclosed). */
export function matchClose(toks: Tok[], open: number): number {
  const o = toks[open];
  const want = CLOSE[o.text];
  for (let k = open + 1; k < toks.length; k++) {
    const t = toks[k];
    if (t.kind === "newline") return -1;
    if (t.kind === "op" && t.text === want && t.depth === o.depth) return k;
  }
  return -1;
}

/** Splits `toks[from, to)` at commas at bracket depth `depth`. */
export function splitTop(toks: Tok[], from: number, to: number, depth: number, sep = ","): Tok[][] {
  const parts: Tok[][] = [];
  let cur: Tok[] = [];
  for (let k = from; k < to; k++) {
    const t = toks[k];
    if (t.kind === "op" && t.text === sep && t.depth === depth) { parts.push(cur); cur = []; continue; }
    cur.push(t);
  }
  parts.push(cur);
  return parts;
}

/** Parameters from the tokens inside a def's parentheses (or a lambda's head). */
function parseParams(src: string, toks: Tok[], depth: number): Param[] {
  const out: Param[] = [];
  for (const part of splitTop(toks, 0, toks.length, depth)) {
    if (!part.length) continue;
    const text = src.slice(part[0].from, part[part.length - 1].to).replace(/\s+/g, " ");
    if (part.length === 1 && (part[0].text === "/" || part[0].text === "*")) { out.push({ name: part[0].text, text, marker: true }); continue; }
    const nameTok = part.find((t) => t.kind === "name");
    if (!nameTok) continue;
    out.push({ name: nameTok.text, text });
  }
  return out;
}

/** Names bound by an assignment / for target (`a`, `a, b`, `(a, [b, *c])`); never `x.attr` or `x[i]`. */
function targetNames(seg: Tok[]): Tok[] {
  const out: Tok[] = [];
  if (!seg.length) return out;
  const base = seg[0].depth;
  for (let k = 0; k < seg.length; k++) {
    const t = seg[k];
    if (!isName(t)) continue;
    const prev = seg[k - 1];
    const next = seg[k + 1];
    if (prev && prev.text === ".") continue;
    if (next && (next.text === "." || next.text === "[" || next.text === "(")) continue;
    let ok = true;
    for (let d = t.depth; d > base && ok; d--) {
      let j = k - 1;
      while (j >= 0 && !(seg[j].depth === d - 1 && "([{".includes(seg[j].text) && seg[j].kind === "op")) j--;
      if (j < 0) break;
      const before = seg[j - 1];
      if (seg[j].text === "{" || (before && (before.kind === "name" || before.text === ")" || before.text === "]"))) ok = false;
    }
    if (ok) out.push(t);
  }
  return out;
}

function addBinding(scope: Scope, b: Omit<Binding, "scope">): Binding {
  const full = { ...b, scope } as Binding;
  scope.bindings.push(full);
  return full;
}

/** Analyses the whole text. Never throws on incomplete code. */
export function analyze(src: string): Analysis {
  const tok = tokenize(src);
  const module: Scope = { kind: "module", name: "<module>", from: 0, to: src.length, parent: null, bindings: [], indent: -1 };
  const scopes: Scope[] = [module];
  const stack: Scope[] = [module];
  // def / class waiting for its docstring on the next line (an object: the closures below set it).
  const doc: { pending: Binding | null } = { pending: null };

  const bindTargets = (seg: Tok[], scope: Scope, kind: BindingKind, value?: Tok[]) => {
    for (const t of targetNames(seg)) addBinding(scope, { name: t.text, kind, line: t.line, offset: t.from, value });
  };

  const blockColon = (toks: Tok[], from: number): number => {
    const d = toks[from]?.depth ?? 0;
    for (let k = from; k < toks.length; k++) if (toks[k].kind === "op" && toks[k].text === ":" && toks[k].depth === d) return k;
    return -1;
  };

  const simple = (toks: Tok[], scope: Scope) => {
    if (!toks.length) return;
    const head = toks[0];
    if (head.kind === "name" && (head.text === "import" || head.text === "from")) return imports(toks, scope);
    if (head.kind === "name" && PY_KEYWORD_SET.has(head.text)) return;
    const d = head.depth;
    const eqs: number[] = [];
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k];
      if (t.kind !== "op" || t.depth !== d) continue;
      if (t.text === "=") eqs.push(k);
      else if (AUG.has(t.text)) return;
    }
    // Annotated: `name: T` or `name: T = v`.
    if (isName(head) && toks[1]?.text === ":" && toks[1].depth === d) {
      addBinding(scope, { name: head.text, kind: "variable", line: head.line, offset: head.from, value: eqs.length ? toks.slice(eqs[eqs.length - 1] + 1) : undefined });
      return;
    }
    if (!eqs.length) return;
    const value = toks.slice(eqs[eqs.length - 1] + 1);
    let start = 0;
    for (const e of eqs) { bindTargets(toks.slice(start, e), scope, "variable", value); start = e + 1; }
  };

  const imports = (toks: Tok[], scope: Scope) => {
    if (toks[0].text === "import") {
      for (const part of splitTop(toks, 1, toks.length, toks[0].depth)) {
        const asAt = part.findIndex((t) => t.text === "as");
        const dotted = (asAt >= 0 ? part.slice(0, asAt) : part).map((t) => t.text).join("");
        if (!dotted) continue;
        const nameTok = asAt >= 0 ? part[asAt + 1] : part[0];
        if (!isName(nameTok)) continue;
        addBinding(scope, { name: nameTok.text, kind: "import", line: nameTok.line, offset: nameTok.from, module: asAt >= 0 ? dotted : nameTok.text });
      }
      return;
    }
    const impAt = toks.findIndex((t) => t.text === "import");
    if (impAt < 0) return;
    const mod = toks.slice(1, impAt).map((t) => t.text).join("");
    const rest = toks.slice(impAt + 1).filter((t) => t.text !== "(" && t.text !== ")");
    let cur: Tok[] = [];
    const flush = () => {
      const asAt = cur.findIndex((t) => t.text === "as");
      const member = cur[0];
      const nameTok = asAt >= 0 ? cur[asAt + 1] : member;
      if (member && isName(member) && isName(nameTok)) addBinding(scope, { name: nameTok.text, kind: "import", line: nameTok.line, offset: nameTok.from, module: mod, member: member.text });
      cur = [];
    };
    for (const t of rest) { if (t.text === ",") flush(); else cur.push(t); }
    flush();
  };

  const statement = (toks: Tok[], scope: Scope, indent: number, opensBlock: boolean) => {
    let s = 0;
    if (toks[s]?.text === "async") s++;
    const head = toks[s];
    if (!head) return;
    if (head.text === "@") return;
    if (head.kind === "name" && head.text === "def") {
      const nameTok = toks[s + 1];
      if (!isName(nameTok)) return;
      const open = toks[s + 2]?.text === "(" ? s + 2 : -1;
      const close = open >= 0 ? matchClose(toks, open) : -1;
      const params = open >= 0 ? parseParams(src, toks.slice(open + 1, close >= 0 ? close : toks.length), toks[open].depth + 1) : [];
      const colon = close >= 0 ? blockColon(toks, close + 1) : -1;
      const arrow = close >= 0 ? toks.findIndex((t, k) => k > close && t.text === "->") : -1;
      const returns = arrow >= 0 ? toks.slice(arrow + 1, colon >= 0 ? colon : toks.length).map((t) => t.text).join("") : undefined;
      const b = addBinding(scope, { name: nameTok.text, kind: "function", line: nameTok.line, offset: nameTok.from, params, returns });
      const fs: Scope = { kind: "function", name: nameTok.text, from: open >= 0 ? toks[open].from : nameTok.to, to: src.length, parent: scope, bindings: [], indent, def: b };
      scopes.push(fs);
      for (const p of params) {
        if (p.marker) continue;
        const pt = toks.find((t) => t.kind === "name" && t.text === p.name && t.from >= fs.from);
        addBinding(fs, { name: p.name, kind: "parameter", line: pt?.line ?? nameTok.line, offset: pt?.from ?? nameTok.from, owner: nameTok.text });
      }
      if (opensBlock) stack.push(fs);
      if (colon >= 0 && colon + 1 < toks.length) statement(toks.slice(colon + 1), fs, indent, false);
      else doc.pending = b;
      return;
    }
    if (head.kind === "name" && head.text === "class") {
      const nameTok = toks[s + 1];
      if (!isName(nameTok)) return;
      const colon = blockColon(toks, s);
      const b = addBinding(scope, { name: nameTok.text, kind: "class", line: nameTok.line, offset: nameTok.from });
      const cs: Scope = { kind: "class", name: nameTok.text, from: colon >= 0 ? toks[colon].to : nameTok.to, to: src.length, parent: scope, bindings: [], indent, def: b };
      scopes.push(cs);
      if (opensBlock) stack.push(cs);
      if (colon >= 0 && colon + 1 < toks.length) statement(toks.slice(colon + 1), cs, indent, false);
      else doc.pending = b;
      return;
    }
    if (head.kind === "name" && COMPOUND.has(head.text)) {
      const colon = blockColon(toks, s);
      const end = colon >= 0 ? colon : toks.length;
      if (head.text === "for") {
        const inAt = toks.findIndex((t, k) => k > s && t.text === "in" && t.depth === head.depth);
        bindTargets(toks.slice(s + 1, inAt >= 0 ? inAt : end), scope, "loop");
      } else if (head.text === "with") {
        for (const part of splitTop(toks, s + 1, end, head.depth)) {
          const asAt = part.findIndex((t) => t.text === "as" && t.depth === head.depth);
          if (asAt >= 0) bindTargets(part.slice(asAt + 1), scope, "with");
        }
      } else if (head.text === "except") {
        const asAt = toks.findIndex((t, k) => k > s && k < end && t.text === "as");
        const nt = asAt >= 0 ? toks[asAt + 1] : undefined;
        if (isName(nt)) addBinding(scope, { name: nt!.text, kind: "except", line: nt!.line, offset: nt!.from });
      }
      if (colon >= 0 && colon + 1 < toks.length) body(toks.slice(colon + 1), scope, indent);
      return;
    }
    simple(toks.slice(s), scope);
  };

  /** Simple statements separated by `;` (a block's inline body, or a whole line). */
  const body = (toks: Tok[], scope: Scope, indent: number) => {
    if (!toks.length) return;
    for (const part of splitTop(toks, 0, toks.length, toks[0].depth, ";")) if (part.length) statement(part, scope, indent, false);
  };

  for (const line of tok.lines) {
    while (stack.length > 1 && line.indent <= stack[stack.length - 1].indent) {
      stack[stack.length - 1].to = line.lineStart;
      stack.pop();
    }
    const scope = stack[stack.length - 1];
    if (doc.pending) {
      const first = line.tokens[0];
      if (first?.kind === "string") doc.pending.doc = firstLine(stringValue(first)) || undefined;
      doc.pending = null;
    }
    const head = line.tokens[line.tokens[0]?.text === "async" ? 1 : 0];
    if (head && head.kind === "name" && (head.text === "def" || head.text === "class" || COMPOUND.has(head.text))) statement(line.tokens, scope, line.indent, true);
    else body(line.tokens, scope, line.indent);
  }

  expressionScopes(src, tok.tokens, scopes);
  walrus(tok.tokens, scopes, module);
  // A class's call signature is its __init__ minus `self`.
  for (const sc of scopes) {
    if (sc.kind !== "class" || !sc.def) continue;
    const init = sc.bindings.find((b) => b.kind === "function" && b.name === "__init__");
    if (init?.params) sc.def.params = init.params.slice(1);
  }
  return { src, tok, module, scopes };
}

/** Comprehension scopes (`[x for x in xs]`, limited to their brackets) and lambda parameters. */
function expressionScopes(src: string, toks: Tok[], scopes: Scope[]) {
  const stack: number[] = [];
  const comp = new Map<number, Scope>();
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.kind === "op" && "([{".includes(t.text) && t.text.length === 1) { stack.push(k); continue; }
    if (t.kind === "op" && ")]}".includes(t.text) && t.text.length === 1) { stack.pop(); continue; }
    if (t.kind !== "name") continue;
    if (t.text === "for" && stack.length) {
      const openIdx = stack[stack.length - 1];
      const open = toks[openIdx];
      if (t.depth !== open.depth + 1) continue;
      let sc = comp.get(openIdx);
      if (!sc) {
        const close = matchClose(toks, openIdx);
        sc = { kind: "comprehension", name: "<comprehension>", from: open.to, to: close >= 0 ? toks[close].from : src.length, parent: null, bindings: [], indent: -1 };
        comp.set(openIdx, sc);
        scopes.push(sc);
      }
      let j = k + 1;
      while (j < toks.length && !(toks[j].text === "in" && toks[j].depth === t.depth) && toks[j].kind !== "newline") j++;
      for (const n of targetNames(toks.slice(k + 1, j))) sc.bindings.push({ name: n.text, kind: "comprehension", line: n.line, offset: n.from, scope: sc });
    } else if (t.text === "lambda") {
      let j = k + 1;
      while (j < toks.length && !(toks[j].text === ":" && toks[j].depth === t.depth) && toks[j].kind !== "newline") j++;
      const colon = j;
      let e = colon + 1;
      while (e < toks.length) {
        const u = toks[e];
        if (u.kind === "newline" || u.depth < t.depth || (u.depth === t.depth && u.kind === "op" && (")]}".includes(u.text) || (t.depth > 0 && u.text === ",")))) break;
        e++;
      }
      const sc: Scope = { kind: "lambda", name: "<lambda>", from: t.to, to: e < toks.length ? toks[e].from : src.length, parent: null, bindings: [], indent: -1 };
      for (const p of parseParams(src, toks.slice(k + 1, colon), t.depth)) {
        if (p.marker) continue;
        const pt = toks.slice(k + 1, colon).find((x) => x.kind === "name" && x.text === p.name);
        sc.bindings.push({ name: p.name, kind: "parameter", line: pt?.line ?? t.line, offset: pt?.from ?? t.from, owner: "lambda", scope: sc });
      }
      scopes.push(sc);
    }
  }
}

/** `name := value` binds in the enclosing function or module (never in a comprehension). */
function walrus(toks: Tok[], scopes: Scope[], module: Scope) {
  for (let k = 1; k < toks.length; k++) {
    if (toks[k].text !== ":=" || !isName(toks[k - 1])) continue;
    const at = toks[k - 1].from;
    const block = blockAt(scopes, module, at);
    const value: Tok[] = [];
    for (let j = k + 1; j < toks.length && toks[j].depth >= toks[k].depth && toks[j].kind !== "newline"; j++) {
      if (toks[j].depth === toks[k].depth && (toks[j].text === ")" || toks[j].text === ",")) break;
      value.push(toks[j]);
    }
    block.bindings.push({ name: toks[k - 1].text, kind: "variable", line: toks[k - 1].line, offset: at, value, scope: block });
  }
}

const inside = (s: Scope, offset: number, srcLen: number) => s.from <= offset && (offset < s.to || (s.to === srcLen && offset <= s.to));

/** Innermost function / class scope at `offset` (the module when none). */
function blockAt(scopes: Scope[], module: Scope, offset: number): Scope {
  let best = module;
  for (const s of scopes) {
    if ((s.kind === "function" || s.kind === "class") && inside(s, offset, module.to) && s.to - s.from <= best.to - best.from) best = s;
  }
  return best;
}

/** Scopes whose names are visible at `offset`, innermost first (a class body only when the caret is directly in it). */
export function scopeChainAt(a: Analysis, offset: number): Scope[] {
  const expr = a.scopes.filter((s) => (s.kind === "comprehension" || s.kind === "lambda") && s.from <= offset && offset <= s.to).sort((x, y) => (x.to - x.from) - (y.to - y.from));
  const block = blockAt(a.scopes, a.module, offset);
  const chain: Scope[] = [...expr, block];
  for (let p = block.parent; p; p = p.parent) if (p.kind !== "class") chain.push(p);
  return chain;
}

/** Names visible at the caret: innermost binding of each name first (shadowing), function locals and module globals defined above. */
export function namesAt(a: Analysis, offset: number): Binding[] {
  const chain = scopeChainAt(a, offset);
  const seen = new Set<string>();
  const out: Binding[] = [];
  const nested = chain[chain.length - 1] !== chain[0] || chain[0].kind !== "module";
  const take = (b: Binding) => { if (!seen.has(b.name)) { seen.add(b.name); out.push(b); } };
  for (const sc of chain) {
    const list = [...sc.bindings].sort((x, y) => y.offset - x.offset);
    for (const b of list) {
      if (sc.kind === "comprehension" || sc.kind === "lambda" || b.kind === "parameter") { take(b); continue; }
      // A function body runs later: module-level functions, classes and imports defined below are callable from it.
      if (b.offset < offset || (sc.kind === "module" && nested && (b.kind === "function" || b.kind === "class" || b.kind === "import"))) take(b);
    }
  }
  return out;
}

/**
 * The binding a name refers to at `offset`: the innermost scope that binds it, its last binding before `offset` (never the
 * assignment whose right-hand side contains `offset`, so `df = df.dropna()` refers to the earlier `df`), else its first one.
 */
export function resolve(a: Analysis, name: string, offset: number): Binding | null {
  for (const sc of scopeChainAt(a, offset)) {
    const all = sc.bindings.filter((b) => b.name === name);
    if (!all.length) continue;
    const before = all.filter((b) => b.offset <= offset && !ownValue(b, offset)).sort((x, y) => y.offset - x.offset);
    if (before.length) return before[0];
    const own = all.filter((b) => !ownValue(b, offset));
    if (own.length) return own.sort((x, y) => x.offset - y.offset)[0];
  }
  return null;
}

const ownValue = (b: Binding, offset: number) => {
  const v = b.value;
  if (!v || !v.length) return false;
  return offset >= v[0].from && offset <= v[v.length - 1].to;
};
