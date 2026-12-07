import { useCallback, useEffect, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { editor as MonacoEditor, languages, IDisposable } from "monaco-editor";
import { formatStandardSql } from "../utils/formatSql";
import {
  AlignLeft,
  Check,
  Copy,
  Eraser,
  Loader2,
  Play,
  RotateCcw,
  Send,
  TextSelect, MessageSquareCode } from "lucide-react";
import { useToast } from "./Toast";
import { useTheme } from "../contexts/ThemeContext";
import type { ResultTarget, RunScope, TableSchema } from "../types";
import { useMonacoLoad } from "../site/lib/monacoLoad";
import { EditorFallback, EditorLoading } from "../site/components/EditorFallback";
import { FORGE_EDITOR_OPTIONS, remeasureWhenFontsReady } from "../site/lib/monacoTheme";
import { remeasureWhenReady, useEditorAppearance } from "../site/lib/theme/useTheme";
import { buttonClass } from "../site/components/ui";

const SQL_KEYWORDS = [
  "SELECT",
  "FROM",
  "WHERE",
  "JOIN",
  "INNER JOIN",
  "LEFT JOIN",
  "RIGHT JOIN",
  "FULL OUTER JOIN",
  "CROSS JOIN",
  "SELF JOIN",
  "ON",
  "AND",
  "OR",
  "NOT",
  "IN",
  "EXISTS",
  "BETWEEN",
  "LIKE",
  "ILIKE",
  "IS NULL",
  "IS NOT NULL",
  "GROUP BY",
  "HAVING",
  "ORDER BY",
  "ASC",
  "DESC",
  "LIMIT",
  "OFFSET",
  "DISTINCT",
  "AS",
  "WITH",
  "UNION",
  "UNION ALL",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "COALESCE",
  "NULLIF",
  "CAST",
  "ROUND",
  "OVER",
  "PARTITION BY",
  "ROW_NUMBER",
  "RANK",
  "DENSE_RANK",
  "LAG",
  "LEAD",
];

export interface RunRequest {
  sql: string;
  scope: RunScope;
}

interface Props {
  value: string;
  onChange: (sql: string) => void;
  onRun: (request: RunRequest) => void;
  /** Omit to hide the Submit button (free-form playground). */
  onSubmit?: () => void;
  running?: boolean;
  submitting?: boolean;
  starterSql?: string;
  schemas?: TableSchema[];
  resultTarget: ResultTarget;
  onResultTargetChange: (target: ResultTarget) => void;
  submitLabel?: string;
  /** Custom Monaco themes (public site). Omitted in the local app, which keeps vs / vs-dark. */
  themes?: { dark: string; light: string; define: (monaco: typeof import("monaco-editor")) => void };
  /** Mark a SQL error in the editor: the statement that failed and PostgreSQL's 1-based position. */
  errorMarker?: { sql: string; position: number; message: string } | null;
}

/** Table names and their aliases from FROM/JOIN clauses, for alias-aware column suggestions. */
export function aliasMap(sql: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /\b(?:from|join)\s+([A-Za-z_][\w.]*)(?:\s+(?:as\s+)?([A-Za-z_]\w*))?/gi;
  const stop = new Set(["on", "where", "join", "left", "right", "inner", "full", "cross", "group", "order", "limit", "using", "natural", "union", "having", "window", "lateral"]);
  for (const m of sql.matchAll(re)) {
    const table = m[1].split(".").pop()!.toLowerCase();
    out[table] = table;
    if (m[2] && !stop.has(m[2].toLowerCase())) out[m[2].toLowerCase()] = table;
  }
  return out;
}

export function SqlEditor({
  value,
  onChange,
  onRun,
  onSubmit,
  running,
  submitting,
  starterSql = "",
  schemas = [],
  resultTarget,
  onResultTargetChange,
  submitLabel,
  themes,
  errorMarker,
}: Props) {
  const toast = useToast();
  const { resolved: theme } = useTheme();
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  const schemasRef = useRef(schemas);
  schemasRef.current = schemas;
  const completionRef = useRef<IDisposable | null>(null);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  const valueRef = useRef(value);
  valueRef.current = value;
  const [hasSelection, setHasSelection] = useState(false);
  const [copied, setCopied] = useState(false);
  // Monaco comes from a CDN: wait for it with a time limit and fall back to a plain textarea (SQL still runs: the engine is bundled).
  const monacoLoad = useMonacoLoad();
  const fallbackRef = useRef<HTMLTextAreaElement | null>(null);

  // Public site (`themes` given): the editor follows the Theme Studio colours and code font (the forge themes while nothing is customised).
  // The local app keeps vs / vs-dark.
  const appearance = useEditorAppearance();
  const themeName = themes ? appearance.theme.name : theme === "dark" ? "vs-dark" : "vs";
  // The wrapper applies `theme` before a newly generated theme exists, so give it the first name and switch in the effect below.
  const firstThemeName = useRef(themeName).current;
  const studioFont = themes ? appearance : null;
  useEffect(() => {
    const m = monacoRef.current;
    if (!m) return;
    if (themes) appearance.theme.define(m);
    m.editor.setTheme(themeName);
  }, [themeName, themes, appearance.theme]);
  const codeFamily = studioFont?.fontFamily;
  const codeWeight = studioFont?.fontWeight;
  useEffect(() => remeasureWhenReady(monacoRef.current, { theme: appearance.theme, fontFamily: codeFamily, fontWeight: codeWeight }), [codeFamily, codeWeight, appearance.theme]);

  const getSelectionSql = useCallback(() => {
    const box = fallbackRef.current;
    if (box) return box.value.slice(box.selectionStart, box.selectionEnd);
    const editor = editorRef.current;
    if (!editor) return "";
    const model = editor.getModel();
    const sel = editor.getSelection();
    if (!model || !sel || sel.isEmpty()) return "";
    return model.getValueInRange(sel);
  }, []);

  const runAll = useCallback(() => {
    const sql = valueRef.current.trim();
    if (!sql) return;
    onRunRef.current({ sql: valueRef.current, scope: "all" });
  }, []);

  const runSelection = useCallback(() => {
    const selected = getSelectionSql();
    if (!selected.trim()) {
      toast.push("Select some SQL first", "info");
      return;
    }
    onRunRef.current({ sql: selected, scope: "selection" });
  }, [getSelectionSql, toast]);

  const runAllRef = useRef(runAll);
  runAllRef.current = runAll;
  const runSelectionRef = useRef(runSelection);
  runSelectionRef.current = runSelection;

  const registerCompletions = useCallback(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;

    completionRef.current?.dispose();
    completionRef.current = monaco.languages.registerCompletionItemProvider("sql", {
      triggerCharacters: [".", " ", "\n"],
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const line = model.getLineContent(position.lineNumber);
        const before = line.slice(0, position.column - 1);
        const dotted = before.match(/([A-Za-z_][\w]*)\.\s*$/);

        const suggestions: languages.CompletionItem[] = [];
        const tables = schemasRef.current;

        if (dotted) {
          const aliasOrTable = dotted[1].toLowerCase();
          const resolved = aliasMap(model.getValue())[aliasOrTable] ?? aliasOrTable;
          const table =
            tables.find((t) => t.table_name.toLowerCase() === resolved) ||
            tables.find((t) => t.table_name.toLowerCase().startsWith(aliasOrTable));
          if (table) {
            for (const col of table.columns) {
              suggestions.push({
                label: col.name,
                kind: monaco.languages.CompletionItemKind.Field,
                insertText: col.name,
                detail: `${table.table_name}.${col.name} : ${col.data_type}`,
                range,
              });
            }
          }
        } else {
          for (const kw of SQL_KEYWORDS) {
            suggestions.push({
              label: kw,
              kind: monaco.languages.CompletionItemKind.Keyword,
              insertText: kw,
              detail: "SQL",
              range,
            });
          }
          for (const table of tables) {
            suggestions.push({
              label: table.table_name,
              kind: monaco.languages.CompletionItemKind.Class,
              insertText: table.table_name,
              detail: `table · ${table.columns.length} columns`,
              range,
            });
            for (const col of table.columns) {
              suggestions.push({
                label: `${table.table_name}.${col.name}`,
                kind: monaco.languages.CompletionItemKind.Field,
                insertText: `${table.table_name}.${col.name}`,
                detail: col.data_type,
                range,
              });
            }
          }
        }

        return { suggestions };
      },
    });
  }, []);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.onDidChangeCursorSelection(() => {
      const sel = editor.getSelection();
      setHasSelection(!!sel && !sel.isEmpty());
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runAllRef.current();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        runSelectionRef.current();
      },
    );
    registerCompletions();
    if (themes) remeasureWhenFontsReady(monaco as unknown as typeof import("monaco-editor"));
    if (studioFont) remeasureWhenReady(monaco, studioFont);
  };

  useEffect(() => {
    registerCompletions();
    return () => {
      completionRef.current?.dispose();
      completionRef.current = null;
    };
  }, [schemas, registerCompletions]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== "Enter") return;
      e.preventDefault();
      if (e.shiftKey) runSelectionRef.current();
      else runAllRef.current();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Error squiggle at PostgreSQL's reported position (offset by where the failed text sits).
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    if (!errorMarker) return monaco.editor.setModelMarkers(model, "pg", []);
    const base = model.getValue().indexOf(errorMarker.sql);
    if (base < 0) return monaco.editor.setModelMarkers(model, "pg", []);
    const at = model.getPositionAt(base + errorMarker.position - 1);
    const word = model.getWordAtPosition(at);
    monaco.editor.setModelMarkers(model, "pg", [{
      severity: monaco.MarkerSeverity.Error,
      message: errorMarker.message,
      startLineNumber: at.lineNumber,
      startColumn: word?.startColumn ?? at.column,
      endLineNumber: at.lineNumber,
      endColumn: word?.endColumn ?? at.column + 1,
    }]);
  }, [errorMarker]);

  const toggleComment = useCallback(() => {
    editorRef.current?.focus();
    editorRef.current?.trigger("toolbar", "editor.action.commentLine", null);
  }, []);

  const formatSql = useCallback(() => {
    try {
      const formatted = formatStandardSql(value);
      onChange(formatted);
      toast.push("SQL formatted", "success");
    } catch {
      toast.push("Could not format SQL", "error");
    }
  }, [value, onChange, toast]);

  const copySql = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
    toast.push("SQL copied", "info");
  };

  const clearSql = () => {
    if (!value.trim()) return;
    if (!window.confirm("Clear the editor?")) return;
    onChange("");
  };

  const resetSql = () => {
    if (!window.confirm("Reset to starter SQL?")) return;
    onChange(starterSql);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden font-mono text-xs text-ink-faint 2xl:inline">
            SQL Editor
          </span>
          <div className="flex items-center border border-[color:var(--color-border-strong)] p-0.5">
            <button
              type="button"
              className={`px-2 py-1 text-[11px] transition-colors duration-fast ${
                resultTarget === "same"
                  ? "bg-ink font-semibold text-surface"
                  : "text-ink-muted hover:text-ink"
              }`}
              onClick={() => onResultTargetChange("same")}
              title="Replace the active results tab"
            >
              Same tab
            </button>
            <button
              type="button"
              className={`px-2 py-1 text-[11px] transition-colors duration-fast ${
                resultTarget === "new"
                  ? "bg-ink font-semibold text-surface"
                  : "text-ink-muted hover:text-ink"
              }`}
              onClick={() => onResultTargetChange("new")}
              title="Open results in a new tab"
            >
              New tab
            </button>
          </div>
          <span className="hidden text-[10px] text-ink-faint 2xl:inline">
            ⌘/Ctrl+Enter run all · ⌘/Ctrl+Shift+Enter selection
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")} onClick={formatSql} title="Format SQL" aria-label="Format SQL">
            <AlignLeft className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Format</span>
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")} onClick={toggleComment} title="Comment or uncomment lines (⌘/Ctrl+/)" aria-label="Toggle comment">
            <MessageSquareCode className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")} onClick={copySql} title="Copy" aria-label="Copy SQL">
            {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")} onClick={clearSql} title="Clear" aria-label="Clear editor">
            <Eraser className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")} onClick={resetSql} title="Reset to the starter query" aria-label="Reset to the starter query">
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Reset</span>
          </button>
          <button
            type="button"
            className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs")}
            onClick={runSelection}
            disabled={running || !hasSelection}
            title="Run selected SQL only"
          >
            <TextSelect className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">{running ? "Running…" : "Run Selection"}</span>
            <span className="sr-only 2xl:hidden">Run selection</span>
          </button>
          <button
            type="button"
            className={buttonClass("primary", "sm", "!min-h-[32px] !px-3 text-xs")}
            onClick={runAll}
            disabled={running || !value.trim()}
            title="Run the entire editor contents"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Running…" : "Run All"}
          </button>
          {onSubmit && (
            <button
              type="button"
              className={buttonClass("secondary", "sm", "!min-h-[32px] !px-3 text-xs")}
              data-help="sql-submit"
              onClick={onSubmit}
              disabled={submitting || !value.trim()}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" />}
              {submitting
                ? "Submitting…"
                : submitLabel || "Submit"}
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        {monacoLoad.status === "loading" ? <EditorLoading /> : monacoLoad.status === "failed" ? (
          <EditorFallback
            ref={fallbackRef}
            value={value}
            onChange={onChange}
            onRetry={monacoLoad.retry}
            label="SQL editor"
            onSelect={(e) => setHasSelection(e.currentTarget.selectionStart !== e.currentTarget.selectionEnd)}
            note="You can still type SQL here and run it (Ctrl or Cmd + Enter, or Run All)."
          />
        ) : (
        <Editor
          height="100%"
          defaultLanguage="sql"
          theme={firstThemeName}
          beforeMount={themes ? (m) => { themes.define(m as unknown as typeof import("monaco-editor")); appearance.theme.define(m as unknown as typeof import("monaco-editor")); } : undefined}
          value={value}
          onChange={(v) => onChange(v ?? "")}
          onMount={handleMount}
          options={{
            fontSize: 14,
            fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
            minimap: { enabled: false },
            lineNumbers: "on",
            tabSize: 2,
            automaticLayout: true,
            scrollBeyondLastLine: false,
            wordWrap: "on",
            padding: { top: 12 },
            suggestOnTriggerCharacters: true,
            cursorBlinking: "smooth",
            cursorSmoothCaretAnimation: "on",
            bracketPairColorization: { enabled: true },
            matchBrackets: "always",
            renderLineHighlight: "all",
            renderLineHighlightOnlyWhenFocus: true,
            smoothScrolling: true,
            quickSuggestions: {
              other: true,
              comments: false,
              strings: false,
            },
            suggest: {
              showKeywords: true,
              showSnippets: true,
              preview: true,
            },
            wordBasedSuggestions: "off",
            parameterHints: { enabled: false },
            // Site practice screens: the mono face and nothing that animates while typing. Last, so it wins over the keys above.
            ...(themes ? FORGE_EDITOR_OPTIONS : {}),
            // A saved Studio theme (or font choice) sets the code font, weight and size; otherwise the editor is exactly as it was.
            ...(studioFont?.fontFamily ? { fontFamily: studioFont.fontFamily, fontWeight: studioFont.fontWeight, fontSize: studioFont.fontSize ?? 14 } : {}),
          }}
        />
        )}
      </div>
    </div>
  );
}
