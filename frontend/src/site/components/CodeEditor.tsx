import { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import { FORGE_EDITOR_OPTIONS, remeasureWhenFontsReady } from "../lib/monacoTheme";
import { remeasureWhenReady, useEditorAppearance } from "../lib/theme/useTheme";
import { PY_BUILTINS, PY_KEYWORDS, PY_MODULES, pyLocalNames } from "../lib/workspace";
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
let pyCompletions = false;
/** Python suggestions: keywords, builtins, members after `module.`, and names defined in the file. Registered once. */
function registerPython(monaco: Monaco) {
  if (pyCompletions) return;
  pyCompletions = true;
  const K = monaco.languages.CompletionItemKind;
  monaco.languages.registerCompletionItemProvider("python", {
    triggerCharacters: ["."],
    provideCompletionItems(model: import("monaco-editor").editor.ITextModel, pos: import("monaco-editor").Position) {
      const word = model.getWordUntilPosition(pos);
      const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const before = model.getLineContent(pos.lineNumber).slice(0, word.startColumn - 1);
      const mod = before.match(/([A-Za-z_]\w*)\.$/)?.[1];
      if (mod) {
        const members = PY_MODULES[mod];
        return { suggestions: (members ?? []).map((m) => ({ label: m, kind: K.Function, insertText: m, range, detail: `${mod}.${m}` })) };
      }
      const src = model.getValue();
      const locals = pyLocalNames(src);
      return {
        suggestions: [
          ...PY_KEYWORDS.map((k) => ({ label: k, kind: K.Keyword, insertText: k, range })),
          ...PY_BUILTINS.map((b) => ({ label: b, kind: K.Function, insertText: b, range, detail: "built-in" })),
          ...Object.keys(PY_MODULES).map((m) => ({ label: m, kind: K.Module, insertText: m, range, detail: "module" })),
          ...locals.map((n) => ({ label: n, kind: K.Variable, insertText: n, range, detail: "in this file" })),
        ],
      };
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
  const ed = useRef<{ editor: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[0]; monaco: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[1] } | null>(null);
  const sqlSession = useRef<SqlEditorSession | null>(null);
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
