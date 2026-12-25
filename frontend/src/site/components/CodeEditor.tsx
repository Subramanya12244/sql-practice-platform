import { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import { FORGE_EDITOR_OPTIONS, remeasureWhenFontsReady } from "../lib/monacoTheme";
import { remeasureWhenReady, useEditorAppearance } from "../lib/theme/useTheme";
import { EditorFallback, EditorLoading } from "./EditorFallback";
import type { EditorCatalog } from "../lib/sqlEditor/catalog";
import type { SqlEditorSession } from "../lib/sqlEditor/attach";
import { useEditorApi, useHybridEditor } from "../lib/editor/useHybridEditor";
import { createMonacoApi } from "../lib/editor/monacoApi";
import { exposeEditor, lineDiagnosticRange, type DiagnosticsByOwner, type EditorApi } from "../lib/editor/api";
import { checkPythonSyntax } from "../lib/pyRunner";
import { createPySyntaxWatcher, type PySyntaxMark } from "../lib/pySyntaxWatch";
import { rangeToOffsets, type PyMarkRange } from "../lib/pyMarkers";

/** Diagnostic owners (lib/editor/api.ts): the last run's error, and the Python syntax check while typing (each clears only its own). */
const RUN_OWNER = "run";
const PY_SYNTAX_OWNER = "py-syntax";

/** A run error's exact range (1-based, UTF-16 columns, end exclusive; lib/pyMarkers.ts) and what kind of error it was. */
export type EditorErrorRange = PyMarkRange;

type Monaco = Parameters<NonNullable<Parameters<typeof Editor>[0]["beforeMount"]>>[0];
type MonacoNs = typeof import("monaco-editor");
let pyProviders = false;
/** Model of each mounted Python editor to its current `docKey`, so completion reads that document's runtime columns. */
const pyDocKeys = new WeakMap<object, () => string | undefined>();
/** Python intelligence (lib/pyIntel) loads on the first suggestion, signature or hover, not with the editor. */
const loadPyIntel = () => import("../lib/pyIntel");
/** Markdown for a hover line: `code` spans kept, everything else escaped so a learner's docstring cannot inject markup. */
const hoverMarkdown = (line: string) => line.split(/(`[^`]*`)/).map((part) => (part.startsWith("`") && part.endsWith("`") && part.length >= 2 ? part : part.replace(/[\\`*_{}[\]()#+\-.!|<>]/g, "\\$&"))).join("");

/**
 * Python intelligence for Monaco, registered once (workstream E3): completion (names in scope at the caret, keywords,
 * built-ins, stdlib modules, pandas / NumPy members after a known alias or DataFrame, DataFrame columns from the last run),
 * signature help inside a call, and hover facts. CodeMirror gets the same facts from lib/editor/cm/python.ts.
 */
function registerPython(monaco: Monaco) {
  if (pyProviders) return;
  pyProviders = true;
  const m = monaco as unknown as MonacoNs;
  const K = m.languages.CompletionItemKind;
  const KIND = { keyword: K.Keyword, function: K.Function, method: K.Method, property: K.Property, module: K.Module, variable: K.Variable, class: K.Class, parameter: K.Variable, column: K.Field } as const;
  const rangeOf = (model: import("monaco-editor").editor.ITextModel, from: number, to: number) => {
    const s = model.getPositionAt(from);
    const e = model.getPositionAt(to);
    return { startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: e.column };
  };
  const optionsFor = (intel: Awaited<ReturnType<typeof loadPyIntel>>, model: import("monaco-editor").editor.ITextModel) => ({ runtime: intel.getRuntimeColumns(pyDocKeys.get(model)?.()) });
  m.languages.registerCompletionItemProvider("python", {
    triggerCharacters: [".", "[", "\"", "'"],
    async provideCompletionItems(model, pos, context) {
      const intel = await loadPyIntel();
      const r = intel.pyCompletionsAt(model.getValue(), model.getOffsetAt(pos), optionsFor(intel, model));
      // Plain names open on a typed word; `.`, `[` and quotes open only members, columns and imports.
      if (!r || (r.context === "general" && context.triggerKind === m.languages.CompletionTriggerKind.TriggerCharacter)) return { suggestions: [] };
      const range = rangeOf(model, r.from, r.to);
      return {
        suggestions: r.items.map((it) => ({ label: it.label, kind: KIND[it.kind], insertText: it.insert ?? it.label, range, detail: it.detail, documentation: it.doc, sortText: `${it.rank}${it.label}` })),
      };
    },
  });
  m.languages.registerSignatureHelpProvider("python", {
    signatureHelpTriggerCharacters: ["(", ","],
    signatureHelpRetriggerCharacters: [","],
    async provideSignatureHelp(model, pos) {
      const intel = await loadPyIntel();
      const sig = intel.pySignatureAt(model.getValue(), model.getOffsetAt(pos), optionsFor(intel, model));
      if (!sig) return null;
      return {
        value: {
          signatures: [{ label: sig.label, documentation: sig.doc ? `${sig.doc} (${sig.source})` : sig.source, parameters: sig.params.map((p) => ({ label: [p.start, p.end] as [number, number] })) }],
          activeSignature: 0,
          activeParameter: sig.active < 0 ? sig.params.length : sig.active,
        },
        dispose() { /* nothing held */ },
      };
    },
  });
  m.languages.registerHoverProvider("python", {
    async provideHover(model, pos) {
      const intel = await loadPyIntel();
      const h = intel.pyHoverAt(model.getValue(), model.getOffsetAt(pos), optionsFor(intel, model));
      if (!h) return null;
      return { range: rangeOf(model, h.from, h.to), contents: h.lines.map((l) => ({ value: hoverMarkdown(l) })) };
    },
  });
}

/**
 * Small code editor (SQL or Python, no toolbar). Ctrl/⌘+Enter calls onRun while the editor has focus. Loaded lazily.
 * Monaco on desktop, CodeMirror 6 on touch devices or when Monaco's CDN fails (lib/editor/engine.ts); a textarea as last resort.
 * In SQL mode it gets the DataForge SQL language service (lib/sqlEditor): completion from `catalog` and the query's own CTEs and
 * aliases, hover, formatting (Shift+Alt+F) and parser markers.
 */
export default function CodeEditor({ value, onChange, onRun, height = 220, label, language = "sql", errorLine, errorMessage, errorRange, docKey, catalog = null, readOnly = false, diagnostics, onEditorApi }: {
  value: string;
  onChange: (v: string) => void;
  onRun?: () => void;
  height?: number;
  label: string;
  language?: "sql" | "python";
  /** Mark this 1-based line as the error location (the whole line; used when there is no `errorRange`). */
  errorLine?: number | null;
  errorMessage?: string;
  /** Mark exactly this range as the error location (Python: the failing token, from the traceback's positions). */
  errorRange?: EditorErrorRange | null;
  /** Which document is shown (e.g. a workspace file name). When it changes, the syntax-check markers of the last one are cleared. */
  docKey?: string;
  /** SQL mode: the schema completion may suggest from (null = only the query's own names and keywords). */
  catalog?: EditorCatalog | null;
  readOnly?: boolean;
  /** Extra diagnostics by owner (lib/editor/api.ts), shown by either engine. */
  diagnostics?: DiagnosticsByOwner;
  /** The engine-agnostic editor API once mounted; null on unmount. */
  onEditorApi?: (api: EditorApi | null) => void;
}) {
  const appearance = useEditorAppearance();
  // The wrapper applies `theme` on every change before a newly generated theme exists, so hand it the first name and switch in the effect below.
  const firstTheme = useRef(appearance.theme.name).current;
  // Monaco comes from a CDN: wait for it with a time limit; then CodeMirror; then a plain textarea and a Retry, never "Loading..." forever.
  const hybrid = useHybridEditor();
  const { api, onApi } = useEditorApi(diagnostics, onEditorApi);
  const unexpose = useRef<() => void>(() => {});
  // Monaco keeps the command from mount time; read the latest handler through a ref.
  const runRef = useRef(onRun);
  runRef.current = onRun;
  const docKeyRef = useRef(docKey);
  docKeyRef.current = docKey;
  const ed = useRef<{ editor: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[0]; monaco: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[1] } | null>(null);
  const sqlSession = useRef<SqlEditorSession | null>(null);
  // Python on Monaco: go to definition / references / outline (lib/sqlEditor/navMonaco.ts), loaded after mount.
  const pyNav = useRef<(() => void) | null>(null);
  useEffect(() => () => { pyNav.current?.(); pyNav.current = null; }, []);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  useEffect(() => { sqlSession.current?.setCatalog(catalog); }, [catalog]);
  useEffect(() => () => { sqlSession.current?.dispose(); sqlSession.current = null; unexpose.current(); onApi(null); }, [onApi]);
  const apiRef = useRef(api);
  apiRef.current = api;
  // The last run's error (owner "run"), in either engine: the exact range when known, else the whole line.
  const runRange = useRef(errorRange);
  runRange.current = errorRange;
  useEffect(() => {
    if (!api) return;
    const text = api.getValue();
    const r = errorRange ? rangeToOffsets(text, errorRange) : errorLine ? lineDiagnosticRange(text, errorLine) : null;
    api.setDiagnostics(RUN_OWNER, r ? [{ ...r, severity: "error", message: errorMessage ?? "Error" }] : []);
  }, [api, errorLine, errorMessage, errorRange]);

  // Python syntax check while typing (lib/pySyntaxWatch.ts): only once Python is loaded, never during a run, never an attempt.
  const langRef = useRef(language);
  langRef.current = language;
  const syntaxMarks = useRef<PySyntaxMark[]>([]);
  const applySyntaxMarkers = () => {
    const a = apiRef.current;
    if (!a) return;
    const marks = langRef.current === "python" ? syntaxMarks.current : [];
    const len = a.getValue().length;
    // The run already marks this very SyntaxError: one marker, not two with the same text.
    const run = runRange.current;
    const same = (k: PySyntaxMark) => run?.kind === "syntax" && run.line === k.range.line && run.col === k.range.col && run.endLine === k.range.endLine && run.endCol === k.range.endCol;
    a.setDiagnostics(PY_SYNTAX_OWNER, marks.filter((k) => k.diagnostic.to <= len && !same(k)).map((k) => k.diagnostic));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(applySyntaxMarkers, [api, errorRange]);
  const watcher = useRef<ReturnType<typeof createPySyntaxWatcher> | null>(null);
  useEffect(() => {
    if (language !== "python") return;
    const w = createPySyntaxWatcher({
      check: checkPythonSyntax,
      onMarks: (marks) => {
        syntaxMarks.current = marks;
        applySyntaxMarkers();
        // The run stopped on a SyntaxError that is now fixed: its marker goes too (a runtime error's marker stays until the next run).
        if (!marks.length && runRange.current?.kind === "syntax") apiRef.current?.setDiagnostics(RUN_OWNER, []);
      },
    });
    watcher.current = w;
    return () => { w.dispose(); watcher.current = null; syntaxMarks.current = []; applySyntaxMarkers(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);
  useEffect(() => { watcher.current?.update(value); }, [value, language]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { syntaxMarks.current = []; applySyntaxMarkers(); }, [docKey]);
  useEffect(() => {
    const m = ed.current?.monaco;
    if (!m) return;
    appearance.theme.define(m);
    m.editor.setTheme(appearance.theme.name);
  }, [appearance.theme]);
  const { fontFamily, fontWeight } = appearance;
  useEffect(() => remeasureWhenReady(ed.current?.monaco, { theme: appearance.theme, fontFamily, fontWeight }), [fontFamily, fontWeight, appearance.theme]);
  if (hybrid.status !== "ready") {
    return (
      <div className="overflow-hidden border border-surface-border">
        {hybrid.status === "loading"
          ? <EditorLoading height={height} />
          : <EditorFallback value={value} onChange={onChange} onRun={onRun} onRetry={hybrid.retry} label={label} height={height} />}
      </div>
    );
  }
  if (hybrid.engine === "codemirror" && hybrid.CmEditor) {
    return (
      <div className="overflow-hidden border border-surface-border" aria-label={label}>
        <hybrid.CmEditor value={value} onChange={onChange} onRun={onRun} language={language} label={label} height={height} catalog={catalog} readOnly={readOnly} baseFontSize={13} onApi={onApi} />
      </div>
    );
  }
  return (
    <div className="overflow-hidden border border-surface-border" aria-label={label} data-editor-engine="monaco">
      <Editor
        height={height}
        defaultLanguage={language}
        value={value}
        theme={firstTheme}
        beforeMount={(m) => { appearance.theme.define(m); if (language === "python") registerPython(m); }}
        onChange={(v) => onChange(v ?? "")}
        onMount={(editor, monaco) => {
          ed.current = { editor, monaco };
          remeasureWhenFontsReady(monaco);
          remeasureWhenReady(monaco, appearance);
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current?.());
          const editorApi = createMonacoApi(editor, monaco as unknown as typeof import("monaco-editor"), language);
          unexpose.current();
          unexpose.current = exposeEditor(editorApi);
          onApi(editorApi);
          const model = editor.getModel();
          if (language === "python" && model) pyDocKeys.set(model, () => docKeyRef.current);
          if (language === "python") {
            void import("../lib/sqlEditor/navMonaco").then(({ attachPythonNavigation }) => {
              if (ed.current?.editor !== editor) return;
              pyNav.current?.();
              pyNav.current = attachPythonNavigation(editor, monaco as unknown as typeof import("monaco-editor"));
            }).catch(() => { /* navigation is optional */ });
          }
          if (language === "sql") {
            void import("../lib/sqlEditor/attach").then(({ attachSqlEditor }) => {
              if (ed.current?.editor !== editor) return;
              sqlSession.current?.dispose();
              sqlSession.current = attachSqlEditor(editor, monaco as unknown as typeof import("monaco-editor"), { catalog: catalogRef.current });
            }).catch(() => { /* plain Monaco SQL keeps working */ });
          }
        }}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          scrollBeyondLastLine: false,
          wordWrap: "on",
          lineNumbers: "on",
          automaticLayout: true,
          tabSize: language === "python" ? 4 : 2,
          insertSpaces: true,
          autoIndent: "full",
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: true,
          bracketPairColorization: { enabled: true },
          matchBrackets: "always",
          readOnly,
          ...FORGE_EDITOR_OPTIONS,
          // A saved Studio theme (or font choice) sets the code font, weight and size; the default keeps the ledger editor exactly as it is.
          ...(appearance.fontFamily ? { fontFamily: appearance.fontFamily, fontWeight: appearance.fontWeight, fontSize: appearance.fontSize ?? 13 } : {}),
        }}
      />
    </div>
  );
}
