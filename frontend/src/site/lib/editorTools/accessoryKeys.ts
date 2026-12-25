/**
 * Touch accessory bar keys (docs/editor-debug/briefs/E9_MOBILE_QA.md): the palette of keys a learner can put on the bar, the default
 * set per language, the saved order (preference `sqlp.editor.accessory.keys`, registered in lib/localData.ts) and the pure text edits
 * each key makes. The edits are plain offset edits so both engines apply them the same way, through `EditorApi.applyEdits` (one undo
 * step per key).
 *
 * Pure module: no React, no engine import.
 */

export type AccessoryLanguage = "sql" | "python";

/** What a key does. `insert`: put `text` at the selection. `pair`: open + close with the caret between. The rest are editor actions. */
export type AccessoryAction = "insert" | "pair" | "close" | "word" | "indent" | "outdent" | "undo" | "redo" | "left" | "right";

export interface AccessoryKey {
  id: string;
  /** What the key shows (a symbol, a keyword, or an icon name for actions). */
  label: string;
  /** Accessible name ("Open parenthesis"). Contains the visible label for word keys (WCAG 2.5.3). */
  name: string;
  action: AccessoryAction;
  /** `insert` / `word`: the text. `pair`: the opening text. `close`: the closing character. */
  text?: string;
  /** `pair`: the closing text. */
  close?: string;
  /** Only offered in these languages (absent = both). */
  langs?: AccessoryLanguage[];
  /** Palette group, used to separate runs of keys on the bar and to section the customizer. */
  group: "action" | "symbol" | "keyword";
}

const sym = (id: string, text: string, name: string, langs?: AccessoryLanguage[]): AccessoryKey => ({ id, label: text, name, action: "insert", text, group: "symbol", langs });
const pair = (id: string, open: string, close: string, name: string, langs?: AccessoryLanguage[]): AccessoryKey => ({ id, label: open, name, action: "pair", text: open, close, group: "symbol", langs });
const closer = (id: string, text: string, name: string, langs?: AccessoryLanguage[]): AccessoryKey => ({ id, label: text, name, action: "close", text, group: "symbol", langs });
const word = (id: string, text: string, lang: AccessoryLanguage, trailingSpace = true): AccessoryKey => ({
  id, label: text, name: `Insert ${text}`, action: "word", text: trailingSpace ? `${text} ` : text, group: "keyword", langs: [lang],
});

/** Every key a learner can choose from, in palette order. Ids are stable: they are what the preference stores. */
export const ACCESSORY_PALETTE: readonly AccessoryKey[] = [
  { id: "indent", label: "Tab", name: "Indent", action: "indent", group: "action" },
  { id: "outdent", label: "Outdent", name: "Outdent", action: "outdent", group: "action" },
  { id: "left", label: "Left", name: "Move cursor left", action: "left", group: "action" },
  { id: "right", label: "Right", name: "Move cursor right", action: "right", group: "action" },
  { id: "undo", label: "Undo", name: "Undo", action: "undo", group: "action" },
  { id: "redo", label: "Redo", name: "Redo", action: "redo", group: "action" },
  pair("paren", "(", ")", "Open parenthesis"),
  closer("paren-close", ")", "Close parenthesis"),
  pair("bracket", "[", "]", "Open bracket"),
  closer("bracket-close", "]", "Close bracket"),
  pair("brace", "{", "}", "Open brace"),
  closer("brace-close", "}", "Close brace"),
  sym("comma", ",", "Comma"),
  sym("semicolon", ";", "Semicolon"),
  pair("squote", "'", "'", "Single quote"),
  pair("dquote", "\"", "\"", "Double quote"),
  sym("dot", ".", "Dot"),
  sym("star", "*", "Asterisk"),
  sym("equals", "=", "Equals sign"),
  sym("lt", "<", "Less than"),
  sym("gt", ">", "Greater than"),
  sym("underscore", "_", "Underscore"),
  sym("colon", ":", "Colon"),
  sym("hash", "#", "Hash", ["python"]),
  sym("minus", "-", "Minus"),
  sym("plus", "+", "Plus"),
  sym("percent", "%", "Percent"),
  word("kw-select", "SELECT", "sql"),
  word("kw-from", "FROM", "sql"),
  word("kw-where", "WHERE", "sql"),
  word("kw-join", "JOIN", "sql"),
  word("kw-group-by", "GROUP BY", "sql"),
  word("kw-order-by", "ORDER BY", "sql"),
  word("kw-is-null", "IS NULL", "sql"),
  word("kw-and", "AND", "sql"),
  word("kw-as", "AS", "sql"),
  word("py-self", "self", "python", false),
  word("py-def", "def", "python"),
  word("py-return", "return", "python"),
  word("py-for", "for", "python"),
  word("py-in", "in", "python"),
  word("py-none", "None", "python", false),
];

const BY_ID = new Map(ACCESSORY_PALETTE.map((k) => [k.id, k]));

/** The key with this id, or undefined. */
export const accessoryKey = (id: string): AccessoryKey | undefined => BY_ID.get(id);

/** Keys a learner can choose from in this language. */
export function paletteFor(language: AccessoryLanguage): AccessoryKey[] {
  return ACCESSORY_PALETTE.filter((k) => !k.langs || k.langs.includes(language));
}

/** Cursor and history keys: the end of the default row (a 390 px phone shows about six keys before the row scrolls). */
const TRAILING_ACTIONS = ["left", "right", "undo", "redo", "outdent"];

/**
 * The bar a learner gets before customizing. Tab first, then the symbols a phone keyboard hides on its second page (the
 * underscore early: this site's column names use it), then the language's words, then cursor moves and undo/redo.
 */
export const DEFAULT_ACCESSORY_KEYS: Readonly<Record<AccessoryLanguage, readonly string[]>> = {
  sql: ["indent", "paren", "paren-close", "comma", "underscore", "squote", "dot", "star", "equals", "lt", "gt", "dquote", "semicolon", "colon",
    "kw-select", "kw-from", "kw-where", "kw-join", "kw-group-by", "kw-order-by", "kw-is-null", ...TRAILING_ACTIONS],
  python: ["indent", "paren", "paren-close", "colon", "comma", "underscore", "squote", "dot", "equals", "bracket", "bracket-close", "brace", "brace-close",
    "dquote", "star", "lt", "gt", "hash", "py-self", "py-def", "py-return", ...TRAILING_ACTIONS],
};

/* ───────────────────────────── preference ───────────────────────────── */

export const ACCESSORY_KEYS_STORAGE = "sqlp.editor.accessory.keys";

type Stored = Partial<Record<AccessoryLanguage, string[]>>;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const defaultStore = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

function readStored(store: Store | null): Stored {
  try {
    const raw = store?.getItem(ACCESSORY_KEYS_STORAGE);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? (v as Stored) : {};
  } catch {
    return {};
  }
}

/** Keep known ids valid for the language, first occurrence only. */
export function sanitizeKeyIds(ids: unknown, language: AccessoryLanguage): string[] {
  if (!Array.isArray(ids)) return [...DEFAULT_ACCESSORY_KEYS[language]];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const k = typeof id === "string" ? BY_ID.get(id) : undefined;
    if (!k || seen.has(k.id) || (k.langs && !k.langs.includes(language))) continue;
    seen.add(k.id);
    out.push(k.id);
  }
  return out;
}

/** The learner's key order for a language (the default when nothing valid is saved). */
export function loadAccessoryKeys(language: AccessoryLanguage, store: Store | null = defaultStore()): string[] {
  const saved = readStored(store)[language];
  return saved === undefined ? [...DEFAULT_ACCESSORY_KEYS[language]] : sanitizeKeyIds(saved, language);
}

/** Save a language's key order; `null` restores the default for that language. Other languages are kept. */
export function saveAccessoryKeys(language: AccessoryLanguage, ids: string[] | null, store: Store | null = defaultStore()): void {
  if (!store) return;
  const all = readStored(store);
  if (ids === null) delete all[language];
  else all[language] = sanitizeKeyIds(ids, language);
  try {
    if (Object.keys(all).length === 0) store.removeItem(ACCESSORY_KEYS_STORAGE);
    else store.setItem(ACCESSORY_KEYS_STORAGE, JSON.stringify(all));
  } catch { /* storage full or blocked: the bar still works for this visit */ }
}

/** Move the id at `index` by `delta` places (customizer reorder buttons). Out-of-range moves return the list unchanged. */
export function moveKey(ids: readonly string[], index: number, delta: number): string[] {
  const to = index + delta;
  if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  const [k] = next.splice(index, 1);
  next.splice(to, 0, k);
  return next;
}

/* ───────────────────────────── edits ───────────────────────────── */

export interface TextEdit { from: number; to: number; text: string }

/** The result of a key: edits against the current text (may be empty) and the selection to set afterwards (offsets after the edits). */
export interface KeyResult { edits: TextEdit[]; selection: { from: number; to: number } }

/** Indent width per language: PostgreSQL style guides use 2, PEP 8 uses 4. */
export const INDENT_UNIT: Record<AccessoryLanguage, number> = { sql: 2, python: 4 };

const isWordChar = (c: string | undefined) => !!c && /[\w$]/.test(c);

/** Start offsets of every line touched by [from, to] (a selection ending at a line start does not touch that line). */
function lineStarts(text: string, from: number, to: number): number[] {
  const starts: number[] = [];
  let s = text.lastIndexOf("\n", from - 1) + 1;
  const end = to > from && text[to - 1] === "\n" ? to - 1 : to;
  for (;;) {
    starts.push(s);
    const nl = text.indexOf("\n", s);
    if (nl < 0 || nl >= end) break;
    s = nl + 1;
  }
  return starts;
}

/** Map an offset through edits sorted by position (edits before it shift it). */
function mapOffset(offset: number, edits: TextEdit[], assoc: -1 | 1 = 1): number {
  let delta = 0;
  for (const e of edits) {
    if (e.to < offset || (e.to === offset && (e.from < e.to || assoc > 0))) delta += e.text.length - (e.to - e.from);
    else if (e.from < offset) return e.from + e.text.length + delta; // offset inside a removed range: land after the replacement
  }
  return offset + delta;
}

/**
 * The edit a text key makes at the selection. `null` for keys that are editor actions (undo/redo) and need the engine.
 * Pairs wrap a non-empty selection; closers and closing quotes step over the same character instead of doubling it.
 */
export function keyEdit(key: AccessoryKey, text: string, sel: { from: number; to: number }, language: AccessoryLanguage): KeyResult | null {
  const from = Math.max(0, Math.min(sel.from, sel.to, text.length));
  const to = Math.min(text.length, Math.max(sel.from, sel.to));
  const empty = from === to;
  switch (key.action) {
    case "insert": {
      const t = key.text ?? "";
      return { edits: [{ from, to, text: t }], selection: { from: from + t.length, to: from + t.length } };
    }
    case "pair": {
      const open = key.text ?? "";
      const close = key.close ?? "";
      if (!empty) {
        return {
          edits: [{ from, to: from, text: open }, { from: to, to, text: close }],
          selection: { from: from + open.length, to: to + open.length },
        };
      }
      // A closing quote already under the caret: step over it.
      if (open === close && text.slice(from, from + close.length) === close) return { edits: [], selection: { from: from + close.length, to: from + close.length } };
      return { edits: [{ from, to, text: open + close }], selection: { from: from + open.length, to: from + open.length } };
    }
    case "close": {
      const c = key.text ?? "";
      if (empty && text.slice(from, from + c.length) === c) return { edits: [], selection: { from: from + c.length, to: from + c.length } };
      return { edits: [{ from, to, text: c }], selection: { from: from + c.length, to: from + c.length } };
    }
    case "word": {
      let t = key.text ?? "";
      if (isWordChar(text[from - 1]) || text[from - 1] === ")") t = ` ${t}`;
      // Do not double a space the text already has after the caret.
      if (t.endsWith(" ") && /\s/.test(text[to] ?? "x")) t = t.slice(0, -1);
      return { edits: [{ from, to, text: t }], selection: { from: from + t.length, to: from + t.length } };
    }
    case "left": {
      const at = empty ? Math.max(0, from - 1) : from;
      return { edits: [], selection: { from: at, to: at } };
    }
    case "right": {
      const at = empty ? Math.min(text.length, to + 1) : to;
      return { edits: [], selection: { from: at, to: at } };
    }
    case "indent":
      return indentEdit(text, { from, to }, INDENT_UNIT[language]);
    case "outdent":
      return outdentEdit(text, { from, to }, INDENT_UNIT[language]);
    default:
      return null;
  }
}

/**
 * Tab: with a caret, insert spaces up to the next indent stop (column-based, like an editor's Tab). With a selection, indent every
 * touched line by one unit and keep the lines selected.
 */
export function indentEdit(text: string, sel: { from: number; to: number }, unit: number): KeyResult {
  const { from, to } = sel;
  if (from === to) {
    const col = from - (text.lastIndexOf("\n", from - 1) + 1);
    const pad = " ".repeat(unit - (col % unit));
    return { edits: [{ from, to, text: pad }], selection: { from: from + pad.length, to: from + pad.length } };
  }
  const pad = " ".repeat(unit);
  const edits = lineStarts(text, from, to).map((s) => ({ from: s, to: s, text: pad }));
  // A selection that starts at a line start keeps the new indent inside it (assoc -1), so the whole lines stay selected.
  return { edits, selection: { from: mapOffset(from, edits, -1), to: mapOffset(to, edits, 1) } };
}

/** Shift+Tab: remove up to one unit of leading spaces (or one tab) from every touched line. */
export function outdentEdit(text: string, sel: { from: number; to: number }, unit: number): KeyResult {
  const { from, to } = sel;
  const edits: TextEdit[] = [];
  for (const s of lineStarts(text, from, to)) {
    let n = 0;
    if (text[s] === "\t") n = 1;
    else while (n < unit && text[s + n] === " ") n++;
    if (n > 0) edits.push({ from: s, to: s + n, text: "" });
  }
  return { edits, selection: { from: mapOffset(from, edits, -1), to: mapOffset(to, edits, 1) } };
}
