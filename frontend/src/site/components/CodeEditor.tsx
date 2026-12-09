import { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import { FORGE_EDITOR_OPTIONS, remeasureWhenFontsReady } from "../lib/monacoTheme";
import { remeasureWhenReady, useEditorAppearance } from "../lib/theme/useTheme";
import { PY_BUILTINS, PY_KEYWORDS, PY_MODULES, pyLocalNames } from "../lib/workspace";
import { useMonacoLoad } from "../lib/monacoLoad";
import { EditorFallback, EditorLoading } from "./EditorFallback";
import type { EditorCatalog } from "../lib/sqlEditor/catalog";
import type { SqlEditorSession } from "../lib/sqlEditor/attach";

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
 * Small Monaco editor (SQL or Python, no toolbar). Ctrl/⌘+Enter calls onRun while the editor has focus. Loaded lazily.
 * In SQL mode it gets the DataForge SQL language service (lib/sqlEditor): completion from `catalog` and the query's own CTEs and
 * aliases, hover, formatting (Shift+Alt+F) and parser markers.
 */
export default function CodeEditor({ value, onChange, onRun, height = 220, label, language = "sql", errorLine, errorMessage, catalog = null }: {
  value: string;
  onChange: (v: string) => void;
  onRun?: () => void;
  height?: number;
  label: string;
  language?: "sql" | "python";
  /** Mark this 1-based line as the error location. */
  errorLine?: number | null;
  errorMessage?: string;
  /** SQL mode: the schema completion may suggest from (null = only the query's own names and keywords). */
  catalog?: EditorCatalog | null;
}) {
  const appearance = useEditorAppearance();
  // The wrapper applies `theme` on every change before a newly generated theme exists, so hand it the first name and switch in the effect below.
  const firstTheme = useRef(appearance.theme.name).current;
  // Monaco comes from a CDN: wait for it with a time limit, then offer a plain textarea and a Retry instead of "Loading..." forever.
  const monacoLoad = useMonacoLoad();
  // Monaco keeps the command from mount time; read the latest handler through a ref.
  const runRef = useRef(onRun);
  runRef.current = onRun;
  const ed = useRef<{ editor: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[0]; monaco: Parameters<NonNullable<Parameters<typeof Editor>[0]["onMount"]>>[1] } | null>(null);
  const sqlSession = useRef<SqlEditorSession | null>(null);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  useEffect(() => { sqlSession.current?.setCatalog(catalog); }, [catalog]);
  useEffect(() => () => { sqlSession.current?.dispose(); sqlSession.current = null; }, []);
  useEffect(() => {
    const m = ed.current;
    const model = m?.editor.getModel();
    if (!m || !model) return;
    m.monaco.editor.setModelMarkers(model, "run", errorLine && errorLine <= model.getLineCount()
      ? [{ severity: m.monaco.MarkerSeverity.Error, message: errorMessage ?? "Error", startLineNumber: errorLine, startColumn: model.getLineFirstNonWhitespaceColumn(errorLine) || 1, endLineNumber: errorLine, endColumn: model.getLineMaxColumn(errorLine) }]
      : []);
  }, [errorLine, errorMessage]);
  useEffect(() => {
    const m = ed.current?.monaco;
    if (!m) return;
    appearance.theme.define(m);
    m.editor.setTheme(appearance.theme.name);
  }, [appearance.theme]);
  const { fontFamily, fontWeight } = appearance;
  useEffect(() => remeasureWhenReady(ed.current?.monaco, { theme: appearance.theme, fontFamily, fontWeight }), [fontFamily, fontWeight, appearance.theme]);
  if (monacoLoad.status !== "ready") {
    return (
      <div className="overflow-hidden border border-surface-border">
        {monacoLoad.status === "loading"
          ? <EditorLoading height={height} />
          : <EditorFallback value={value} onChange={onChange} onRun={onRun} onRetry={monacoLoad.retry} label={label} height={height} />}
      </div>
    );
  }
  return (
    <div className="overflow-hidden border border-surface-border" aria-label={label}>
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
          ...FORGE_EDITOR_OPTIONS,
          // A saved Studio theme (or font choice) sets the code font, weight and size; the default keeps the ledger editor exactly as it is.
          ...(appearance.fontFamily ? { fontFamily: appearance.fontFamily, fontWeight: appearance.fontWeight, fontSize: appearance.fontSize ?? 13 } : {}),
        }}
      />
    </div>
  );
}
