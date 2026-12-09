/**
 * The DataForge SQL language service for Monaco (A stage 2). Loaded lazily by the editors after Monaco is ready, so nothing here
 * reaches an entry chunk. Installed once per Monaco instance; per-editor facts (catalog) live in a WeakMap keyed by the model.
 *
 * Provides, for the `dfsql` language only (decision S13: DataForge SQL editors, `SqlEditor` and `CodeEditor` in SQL mode):
 * - PostgreSQL highlighting (one keyword list shared with completion, lib/sqlEditor/keywords.ts);
 * - schema-, alias-, CTE- and scope-aware completion (completion.ts over B's `scopeAt` or the lexical fallback);
 * - hover with column types and keys (hover.ts);
 * - document and selection formatting with sql-formatter's PostgreSQL dialect, itself loaded on first use (S16);
 * - markers: engine errors (exact PostgreSQL position) and parser diagnostics, debounced (no parse per keystroke).
 */
import type * as Monaco from "monaco-editor";
import type { CursorScope, Diagnostic, SchemaCatalog } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import { complete, type CompletionEntry, type ScopeInput } from "./completion";
import { hoverAt } from "./hover";
import { PG_FUNCTIONS, PG_KEYWORDS, PG_TYPES } from "./keywords";
import { inCommentOrString } from "./lexer";
import { engineMarker, parserMarkers, type EditorMarker, type EngineError } from "./markers";
import { liteScopeAt } from "./scopeLite";

type MonacoNs = typeof Monaco;
export const SQL_LANGUAGE_ID = "dfsql";

/* ───────────────────────────── providers from other agents ───────────────────────────── */

export type ScopeProvider = (sql: string, offset: number, schema?: SchemaCatalog) => CursorScope;
export type Analyzer = (sql: string, opts: { schema?: SchemaCatalog; signal?: AbortSignal }) => Promise<{ diagnostics: Diagnostic[] }>;

let scopeProvider: ScopeProvider | null = null;
let analyzer: Analyzer | null = null;
/** B's parser-backed `scopeAt` (lib/sqlviz/scope.ts) once it is loaded. Until then, and when it can only answer lexically, the local lexical scope is used. */
export function setScopeProvider(p: ScopeProvider | null) { scopeProvider = p; }
/** B's `analyzeSql`, for parse-time markers. Without it, only engine errors are marked. */
export function setAnalyzer(a: Analyzer | null) { analyzer = a; }

export function scopeFor(sql: string, offset: number, catalog: EditorCatalog | null): ScopeInput {
  if (scopeProvider) {
    try {
      const s = scopeProvider(sql, offset, catalog ?? undefined);
      if (s.confidence !== "lexical") return s;
    } catch {
      /* fall through to the lexical scope */
    }
  }
  return liteScopeAt(sql, offset, catalog ?? undefined);
}

/* ───────────────────────────── per-model context ───────────────────────────── */

export interface SqlModelContext {
  catalog: EditorCatalog | null;
}
const contexts = new WeakMap<Monaco.editor.ITextModel, SqlModelContext>();

export function setModelContext(model: Monaco.editor.ITextModel, ctx: SqlModelContext) {
  contexts.set(model, ctx);
}
const catalogOf = (model: Monaco.editor.ITextModel) => contexts.get(model)?.catalog ?? null;

/* ───────────────────────────── grammar ───────────────────────────── */

const languageConfiguration: Monaco.languages.LanguageConfiguration = {
  comments: { lineComment: "--", blockComment: ["/*", "*/"] },
  brackets: [["(", ")"], ["[", "]"]],
  autoClosingPairs: [
    { open: "(", close: ")" },
    { open: "[", close: "]" },
    { open: "'", close: "'", notIn: ["string", "comment"] },
    { open: '"', close: '"', notIn: ["string", "comment"] },
  ],
  surroundingPairs: [{ open: "(", close: ")" }, { open: "'", close: "'" }, { open: '"', close: '"' }],
  wordPattern: /(-?\d*\.\d\w*)|([A-Za-z_\u0080-\uffff][\w$\u0080-\uffff]*)/g,
};

function monarch(): Monaco.languages.IMonarchLanguage {
  return {
    defaultToken: "",
    tokenPostfix: ".sql",
    ignoreCase: true,
    brackets: [{ open: "(", close: ")", token: "delimiter.parenthesis" }, { open: "[", close: "]", token: "delimiter.square" }],
    keywords: PG_KEYWORDS.map((k) => k.toLowerCase()),
    typeKeywords: PG_TYPES.map((k) => k.toLowerCase()),
    builtinFunctions: PG_FUNCTIONS.map((f) => f.name.toLowerCase()),
    operators: ["and", "or", "not", "is", "in", "like", "ilike", "between", "exists", "similar"],
    tokenizer: {
      root: [
        { include: "@comments" },
        [/\s+/, "white"],
        [/[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?/, "number"],
        [/[Ee]'/, { token: "string", next: "@estring" }],
        [/'/, { token: "string", next: "@string" }],
        [/(\$[A-Za-z_]*\$)/, { token: "string", next: "@dollar.$1" }],
        [/"/, { token: "identifier.quote", next: "@qident" }],
        [/\$[0-9]+/, "variable"],
        [/[;,.]/, "delimiter"],
        [/[()[\]]/, "@brackets"],
        [/::/, "operator"],
        [/[A-Za-z_\u0080-\uffff][\w$\u0080-\uffff]*/, {
          cases: { "@operators": "operator", "@builtinFunctions": "predefined", "@typeKeywords": "type", "@keywords": "keyword", "@default": "identifier" },
        }],
        [/[<>=!%&+\-*/|~^#@?:]+/, "operator"],
      ],
      comments: [
        [/--+.*/, "comment"],
        [/\/\*/, { token: "comment.quote", next: "@comment" }],
      ],
      comment: [
        [/[^*/]+/, "comment"],
        [/\/\*/, { token: "comment.quote", next: "@push" }],
        [/\*\//, { token: "comment.quote", next: "@pop" }],
        [/./, "comment"],
      ],
      string: [[/[^']+/, "string"], [/''/, "string"], [/'/, { token: "string", next: "@pop" }]],
      estring: [[/[^'\\]+/, "string"], [/\\./, "string.escape"], [/''/, "string"], [/'/, { token: "string", next: "@pop" }]],
      dollar: [[/(\$[A-Za-z_]*\$)/, { cases: { "$1==$S2": { token: "string", next: "@pop" }, "@default": "string" } }], [/[^$]+/, "string"], [/\$/, "string"]],
      qident: [[/[^"]+/, "identifier"], [/""/, "identifier"], [/"/, { token: "identifier.quote", next: "@pop" }]],
    },
  } as Monaco.languages.IMonarchLanguage;
}

/* ───────────────────────────── install ───────────────────────────── */

const installed = new WeakSet<object>();

const KIND: Record<CompletionEntry["kind"], keyof typeof Monaco.languages.CompletionItemKind> = {
  column: "Field", table: "Class", cte: "Struct", alias: "Variable", keyword: "Keyword", function: "Function", join: "Snippet",
};

/** Positions where a typed space should open the suggestion list (FROM items, after ON, after clause keywords). */
const SPACE_TRIGGERS = new Set(["from", "join", "on", "select", "where", "by", "and", "or", "having", ","]);

export function installSqlLanguage(monaco: MonacoNs) {
  if (installed.has(monaco)) return;
  installed.add(monaco);
  if (!monaco.languages.getLanguages().some((l) => l.id === SQL_LANGUAGE_ID)) {
    monaco.languages.register({ id: SQL_LANGUAGE_ID, aliases: ["SQL", "PostgreSQL"] });
  }
  monaco.languages.setLanguageConfiguration(SQL_LANGUAGE_ID, languageConfiguration);
  monaco.languages.setMonarchTokensProvider(SQL_LANGUAGE_ID, monarch());

  monaco.languages.registerCompletionItemProvider(SQL_LANGUAGE_ID, {
    triggerCharacters: [".", " "],
    provideCompletionItems(model, position, context) {
      const text = model.getValue();
      if (text.length > 100_000) return { suggestions: [] };
      const offset = model.getOffsetAt(position);
      if (context.triggerCharacter === " ") {
        const before = text.slice(Math.max(0, offset - 40), offset - 1).trimEnd();
        const last = (/([A-Za-z_]+|,)$/.exec(before)?.[1] ?? "").toLowerCase();
        if (!SPACE_TRIGGERS.has(last) || inCommentOrString(text, offset)) return { suggestions: [] };
      }
      const catalog = catalogOf(model);
      const scope = scopeFor(text, offset, catalog);
      const entries = complete(text, offset, scope, catalog);
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      return {
        suggestions: entries.map((e) => ({
          label: e.label,
          kind: monaco.languages.CompletionItemKind[KIND[e.kind]],
          insertText: e.insertText,
          detail: e.detail,
          documentation: e.documentation,
          sortText: e.sortText,
          range,
        })),
      };
    },
  });

  monaco.languages.registerHoverProvider(SQL_LANGUAGE_ID, {
    provideHover(model, position) {
      const text = model.getValue();
      if (text.length > 100_000) return null;
      const catalog = catalogOf(model);
      const h = hoverAt(text, model.getOffsetAt(position), (s, o) => scopeFor(s, o, catalog), catalog);
      if (!h) return null;
      const a = model.getPositionAt(h.range.start);
      const b = model.getPositionAt(h.range.end);
      return { range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column), contents: h.lines.map((value) => ({ value })) };
    },
  });

  const formatEdits = async (model: Monaco.editor.ITextModel, range: Monaco.IRange | null): Promise<Monaco.languages.TextEdit[]> => {
    const target = range ?? model.getFullModelRange();
    const src = model.getValueInRange(target);
    if (!src.trim()) return [];
    try {
      const { formatStandardSql } = await import("../../../utils/formatSql");
      const out = formatStandardSql(src);
      return out === src ? [] : [{ range: target, text: out }];
    } catch {
      return []; // not formattable (e.g. half-typed SQL): leave the text exactly as it is
    }
  };
  monaco.languages.registerDocumentFormattingEditProvider(SQL_LANGUAGE_ID, { provideDocumentFormattingEdits: (model) => formatEdits(model, null) });
  monaco.languages.registerDocumentRangeFormattingEditProvider(SQL_LANGUAGE_ID, { provideDocumentRangeFormattingEdits: (model, range) => formatEdits(model, range) });
}

/* ───────────────────────────── markers ───────────────────────────── */

const SEVERITY = { error: 8, warning: 4, info: 2 } as const; // monaco.MarkerSeverity values

function toMonacoMarkers(model: Monaco.editor.ITextModel, ms: EditorMarker[]): Monaco.editor.IMarkerData[] {
  return ms.map((m) => {
    const a = model.getPositionAt(m.start);
    const b = model.getPositionAt(Math.max(m.end, m.start + 1));
    const note = m.source === "heuristic" ? " (approximate position)" : "";
    return { severity: SEVERITY[m.severity], message: m.message + note, startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column, source: m.source === "parser" ? "parser" : "PostgreSQL" };
  });
}

/** Mark (or clear, with null) the error PostgreSQL reported for the last run. */
export function setEngineError(monaco: MonacoNs, model: Monaco.editor.ITextModel, err: EngineError | null) {
  const m = err ? engineMarker(model.getValue(), err) : null;
  monaco.editor.setModelMarkers(model, "df-engine", m ? toMonacoMarkers(model, [m]) : []);
}

/**
 * Parser diagnostics, debounced: re-analysed `delay` ms after the last edit, never per keystroke. The engine marker is cleared on
 * the first edit after a run, because its position no longer refers to the text. Returns a disposer.
 */
export function watchDiagnostics(monaco: MonacoNs, editor: Monaco.editor.IStandaloneCodeEditor, delay = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | null = null;
  const run = () => {
    const model = editor.getModel();
    if (!model || !analyzer) return;
    ctrl?.abort();
    ctrl = new AbortController();
    const signal = ctrl.signal;
    const text = model.getValue();
    if (!text.trim() || text.length > 40_000) { monaco.editor.setModelMarkers(model, "df-parse", []); return; }
    analyzer(text, { schema: catalogOf(model) ?? undefined, signal }).then((a) => {
      if (signal.aborted || model.isDisposed() || model.getValue() !== text) return;
      monaco.editor.setModelMarkers(model, "df-parse", toMonacoMarkers(model, parserMarkers(a.diagnostics, text)));
    }, () => { /* aborted or parser unavailable: keep the editor quiet */ });
  };
  const sub = editor.onDidChangeModelContent(() => {
    const model = editor.getModel();
    if (model) monaco.editor.setModelMarkers(model, "df-engine", []);
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  });
  timer = setTimeout(run, delay);
  return () => { clearTimeout(timer); ctrl?.abort(); sub.dispose(); };
}
