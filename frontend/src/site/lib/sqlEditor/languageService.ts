/**
 * The DataForge SQL language service for Monaco (A stage 2). Loaded lazily by the editors after Monaco is ready, so nothing here
 * reaches an entry chunk. Installed once per Monaco instance; per-editor facts (catalog) live in a WeakMap keyed by the model.
 *
 * Provides, for the `dfsql` language only (decision S13: DataForge SQL editors, `SqlEditor` and `CodeEditor` in SQL mode):
 * - PostgreSQL highlighting (one keyword list shared with completion, lib/sqlEditor/keywords.ts);
 * - schema-, alias-, CTE- and scope-aware completion (completion.ts over B's `scopeAt` or the lexical fallback);
 * - hover with column types, nullability and keys, CTE previews, function docs and keyword explanations (hover.ts);
 * - signature help for built-in PostgreSQL functions, active argument highlighted (signature.ts);
 * - document and selection formatting with sql-formatter's PostgreSQL dialect, itself loaded on first use (S16);
 * - markers: engine errors (exact PostgreSQL position) and parser diagnostics, debounced (no parse per keystroke);
 * - the semantic pre-run check (sqlCheck.ts: PREPARE against the page's database, never executed), debounced, owner "df-prepare".
 * Every marker message from PostgreSQL carries the learner hint (errorHelp.ts) under the raw message.
 */
import type * as Monaco from "monaco-editor";
import type { EditorCatalog } from "./catalog";
import { complete, type CompletionEntry } from "./completion";
import { hoverAt } from "./hover";
import { PG_FUNCTIONS, PG_KEYWORDS, PG_TYPES } from "./keywords";
import { inCommentOrString } from "./lexer";
import { engineMarker, parserMarkers, type EditorMarker, type EngineError } from "./markers";
import { checkSql, dedupeAgainstParser, type CheckDiagnostic, type KnownRange, type PrepareExecutor } from "./sqlCheck";
import { explainError, withHint, type ErrorContext } from "../errorHelp";
import { castTriggers, getAnalyzer, scopeFor, spaceTriggers } from "./service";
import { signatureAt } from "./signature";
import { PREPARE_FIX_CODES, SQL_LINT_OWNER, lintSql } from "./sqlLint";
import { publishMonacoDiagnostics } from "../editor/monacoApi";

type MonacoNs = typeof Monaco;
export const SQL_LANGUAGE_ID = "dfsql";

/* ───────────────────────────── providers from other agents ───────────────────────────── */

// Engine-independent: shared with the CodeMirror adapter (lib/editor/cm). Re-exported so existing imports keep working.
export { getAnalyzer, scopeFor, setAnalyzer, setScopeProvider, type Analyzer, type ScopeProvider } from "./service";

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
  ambiguous: "Field", type: "TypeParameter",
};

export function installSqlLanguage(monaco: MonacoNs) {
  if (installed.has(monaco)) return;
  installed.add(monaco);
  if (!monaco.languages.getLanguages().some((l) => l.id === SQL_LANGUAGE_ID)) {
    monaco.languages.register({ id: SQL_LANGUAGE_ID, aliases: ["SQL", "PostgreSQL"] });
  }
  monaco.languages.setLanguageConfiguration(SQL_LANGUAGE_ID, languageConfiguration);
  monaco.languages.setMonarchTokensProvider(SQL_LANGUAGE_ID, monarch());

  monaco.languages.registerCompletionItemProvider(SQL_LANGUAGE_ID, {
    triggerCharacters: [".", " ", ":"],
    provideCompletionItems(model, position, context) {
      const text = model.getValue();
      if (text.length > 100_000) return { suggestions: [] };
      const offset = model.getOffsetAt(position);
      if (context.triggerCharacter === " ") {
        if (!spaceTriggers(text, offset) || inCommentOrString(text, offset)) return { suggestions: [] };
      }
      if (context.triggerCharacter === ":" && (!castTriggers(text, offset) || inCommentOrString(text, offset))) return { suggestions: [] };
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

  // Signature help: the same facts the CodeMirror tooltip shows (signature.ts). Opens on `(` and `,`; Monaco keeps it in step
  // with the caret while it is open and closes it on Escape.
  monaco.languages.registerSignatureHelpProvider(SQL_LANGUAGE_ID, {
    signatureHelpTriggerCharacters: ["(", ","],
    signatureHelpRetriggerCharacters: [","],
    provideSignatureHelp(model, position) {
      const text = model.getValue();
      if (text.length > 100_000) return null;
      const sig = signatureAt(text, model.getOffsetAt(position));
      if (!sig) return null;
      return {
        value: {
          signatures: [{ label: sig.label, documentation: sig.doc, parameters: sig.params.map((p) => ({ label: [p.start, p.end] as [number, number] })) }],
          activeSignature: 0,
          activeParameter: sig.activeParameter < 0 ? sig.params.length : sig.activeParameter,
        },
        dispose() { /* nothing held */ },
      };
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

const FUNCTION_NAMES = PG_FUNCTIONS.map((f) => f.name.toLowerCase());
const hintContext = (model: Monaco.editor.ITextModel): ErrorContext => ({ catalog: catalogOf(model), functions: FUNCTION_NAMES });

/** Mark (or clear, with null) the error PostgreSQL reported for the last run. The marker message carries the learner hint. */
export function setEngineError(monaco: MonacoNs, model: Monaco.editor.ITextModel, err: EngineError | null) {
  const m = err ? engineMarker(model.getValue(), err) : null;
  if (m && err) m.message = withHint(err.message, explainError(err.message, { ...hintContext(model), sql: err.sql }));
  monaco.editor.setModelMarkers(model, "df-engine", m ? toMonacoMarkers(model, [m]) : []);
  // The run's own error replaces a pre-run marker on the same spot (one squiggle, one message).
  if (m) publishPrepare(monaco, model, prepared.get(model) ?? []);
}

/* ───────────────────────────── the pre-run check (sqlCheck.ts) ───────────────────────────── */

const PREPARE_OWNER = "df-prepare";
/** Current pre-run diagnostics per model (re-filtered when the parser or the engine reports). */
const prepared = new WeakMap<Monaco.editor.ITextModel, CheckDiagnostic[]>();
/** The text the parser last analysed per model: while it matches, the parser is the authority on syntax. */
const parsedText = new WeakMap<Monaco.editor.ITextModel, string>();

function publishPrepare(monaco: MonacoNs, model: Monaco.editor.ITextModel, all: CheckDiagnostic[]) {
  // Never a second marker where the last run's engine error already is.
  const engine = monaco.editor.getModelMarkers({ owner: "df-engine", resource: model.uri })
    .map((m) => ({ from: model.getOffsetAt({ lineNumber: m.startLineNumber, column: m.startColumn }), to: model.getOffsetAt({ lineNumber: m.endLineNumber, column: m.endColumn }) }));
  const diags = engine.length ? all.filter((d) => engine.every((e) => d.to <= e.from || d.from >= Math.max(e.to, e.from + 1))) : all;
  prepared.set(model, diags);
  monaco.editor.setModelMarkers(model, PREPARE_OWNER, diags.map((d) => {
    const a = model.getPositionAt(d.from);
    const b = model.getPositionAt(Math.max(d.to, d.from + 1));
    return { severity: SEVERITY[d.severity], message: d.message, code: d.code, source: "PostgreSQL (before running)", startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
  }));
}

/** The parser's syntax diagnostics currently shown, as offsets. */
function parserRanges(monaco: MonacoNs, model: Monaco.editor.ITextModel): KnownRange[] {
  return monaco.editor.getModelMarkers({ owner: "df-parse", resource: model.uri })
    .filter((m) => m.severity === SEVERITY.error)
    .map((m) => ({ from: model.getOffsetAt({ lineNumber: m.startLineNumber, column: m.startColumn }), to: model.getOffsetAt({ lineNumber: m.endLineNumber, column: m.endColumn }) }));
}

export interface PrepareWatch {
  /** Run a check soon if the last one was skipped (database not ready, a run in flight): call when the database becomes ready. */
  poke(): void;
  dispose(): void;
}

/**
 * The pre-run check for one editor: `delay` ms after the last edit (not per keystroke, not on page load), the statements are
 * PREPAREd through `executor()` (null = no database for this editor). A skipped check (database not loaded yet, run in flight, lock
 * busy) is retried a few times and on the next focus or `poke`. Results for text that has changed since are dropped.
 */
export function watchPrepareChecks(monaco: MonacoNs, editor: Monaco.editor.IStandaloneCodeEditor, executor: () => PrepareExecutor | null, delay = 800): PrepareWatch {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | null = null;
  let pending = false;
  let retries = 0;
  const schedule = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void run(), ms); };
  const run = async () => {
    const model = editor.getModel();
    const exec = executor();
    if (!model || model.isDisposed() || !exec) return;
    const text = model.getValue();
    if (!text.trim() || text.length > 40_000) { pending = false; publishPrepare(monaco, model, []); return; }
    ctrl?.abort();
    const c = (ctrl = new AbortController());
    const parser = parserRanges(monaco, model);
    let out: CheckDiagnostic[] | null = null;
    try {
      out = await checkSql(text, exec, { parser, parserActive: parsedText.get(model) === text, hint: hintContext(model), signal: c.signal });
    } catch {
      out = null;
    }
    if (c.signal.aborted || model.isDisposed() || model.getValue() !== text) return;
    if (!out) {
      pending = true;
      if (retries++ < 3) schedule(1500);
      return;
    }
    pending = false;
    publishPrepare(monaco, model, out);
    // Opt-in fixes for what PostgreSQL reported (quickFixes.ts, loaded with the first fixable diagnostic), versioned for the code actions.
    const shown = prepared.get(model) ?? [];
    if (shown.some((d) => d.code && PREPARE_FIX_CODES.has(d.code))) {
      const version = model.getVersionId();
      void import("./quickFixes").then((m) => {
        if (model.isDisposed() || model.getVersionId() !== version || prepared.get(model) !== shown) return;
        const list = m.withPrepareFixes(shown, text, catalogOf(model));
        if (list.some((d) => d.fixes)) publishMonacoDiagnostics(monaco, model, PREPARE_OWNER, list.map((d) => ({ ...d, source: "PostgreSQL (before running)", version })));
      }, () => undefined);
    }
  };
  const subs = [
    editor.onDidChangeModelContent(() => { retries = 0; pending = true; schedule(delay); }),
    editor.onDidFocusEditorText(() => { if (pending) schedule(200); }),
    // The parser reported (or changed its mind): drop what it already says.
    monaco.editor.onDidChangeMarkers((uris) => {
      const model = editor.getModel();
      if (!model || !uris.some((u) => u.toString() === model.uri.toString())) return;
      const cur = prepared.get(model);
      if (!cur?.length) return;
      const next = dedupeAgainstParser(cur, parserRanges(monaco, model), parsedText.get(model) === model.getValue(), model.getValue());
      if (next.length !== cur.length) publishPrepare(monaco, model, next);
    }),
  ];
  return {
    poke() { if (pending) schedule(200); },
    dispose() {
      clearTimeout(timer);
      ctrl?.abort();
      subs.forEach((s) => s.dispose());
      const model = editor.getModel();
      if (model && !model.isDisposed()) monaco.editor.setModelMarkers(model, PREPARE_OWNER, []);
    },
  };
}

/**
 * Parser diagnostics, debounced: re-analysed `delay` ms after the last edit, never per keystroke. The engine marker is cleared on
 * the first edit after a run, because its position no longer refers to the text. The deterministic lint (sqlLint.ts, owner
 * `sql-lint`, with its quick fixes) runs on the same timer. Returns a disposer.
 */
export function watchDiagnostics(monaco: MonacoNs, editor: Monaco.editor.IStandaloneCodeEditor, delay = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | null = null;
  const run = () => {
    const model = editor.getModel();
    if (model && !model.isDisposed()) {
      const version = model.getVersionId();
      publishMonacoDiagnostics(monaco, model, SQL_LINT_OWNER, lintSql(model.getValue(), catalogOf(model)).map((d) => ({ ...d, version })));
    }
    const analyzer = getAnalyzer();
    if (!model || !analyzer) return;
    ctrl?.abort();
    ctrl = new AbortController();
    const signal = ctrl.signal;
    const text = model.getValue();
    if (!text.trim() || text.length > 40_000) { monaco.editor.setModelMarkers(model, "df-parse", []); return; }
    analyzer(text, { schema: catalogOf(model) ?? undefined, signal }).then((a) => {
      if (signal.aborted || model.isDisposed() || model.getValue() !== text) return;
      parsedText.set(model, text);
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
