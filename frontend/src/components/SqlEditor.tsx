import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import {
  AlignLeft,
  Check,
  Copy,
  Eraser,
  Loader2,
  Play,
  RotateCcw,
  Send,
  Square,
  TextSelect, MessageSquareCode } from "lucide-react";
import { useToast } from "./Toast";
import { useTheme } from "../contexts/ThemeContext";
import type { ResultTarget, RunScope, TableSchema } from "../types";
import { EditorFallback, EditorLoading } from "../site/components/EditorFallback";
import { FORGE_EDITOR_OPTIONS, remeasureWhenFontsReady } from "../site/lib/monacoTheme";
import { remeasureWhenReady, useEditorAppearance } from "../site/lib/theme/useTheme";
import { buttonClass } from "../site/components/ui";
import { EditorOverflowMenu } from "../site/components/EditorOverflowMenu";
import { catalogFromTableSchemas, type EditorCatalog } from "../site/lib/sqlEditor/catalog";
import type { SqlEditorSession } from "../site/lib/sqlEditor/attach";
import { RUN_SHORTCUT_HINT } from "../site/lib/sqlEditor/shortcuts";
import { useEditorApi, useHybridEditor } from "../site/lib/editor/useHybridEditor";
import { createMonacoApi } from "../site/lib/editor/monacoApi";
import { exposeEditor, type DiagnosticsByOwner, type EditorApi } from "../site/lib/editor/api";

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
  /** Mark a SQL error in the editor: the statement that failed and PostgreSQL's 1-based position (`exact: false` = recovered from the message). */
  errorMarker?: { sql: string; position: number; message: string; offset?: number; exact?: boolean } | null;
  /**
   * What completion and hover may name (decision S13). Defaults to a catalog built from `schemas`. Pass the static
   * schema.json catalog as a warm start and the live catalog (with keys) once the database runs.
   */
  catalog?: EditorCatalog | null;
  /**
   * Public site: the dataset of the page's in-browser database. While set, the editor checks each statement against it before Run
   * (PREPARE, never executed: lib/sqlEditor/sqlCheck.ts) and marks unknown columns, tables and type errors as the learner types.
   */
  checkDataset?: string | null;
  /**
   * Extra diagnostics by owner (lib/editor/api.ts): `{ "sql-prepare": [{ from, to, severity, message }] }`. Shown by either engine;
   * replacing an owner's list replaces only that owner's marks.
   */
  diagnostics?: DiagnosticsByOwner;
  /** The engine-agnostic editor API (Monaco or CodeMirror) once mounted; null on unmount. */
  onEditorApi?: (api: EditorApi | null) => void;
  readOnly?: boolean;
  /** Shown as a Stop button while a run or submit is in flight: ends it (the page terminates the database worker running it). */
  onStop?: () => void;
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
  catalog: catalogProp,
  checkDataset = null,
  diagnostics,
  onEditorApi,
  readOnly = false,
  onStop,
}: Props) {
  const toast = useToast();
  const { resolved: theme } = useTheme();
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  // Completion and hover read the catalog through the editor session (lib/sqlEditor), never a global list.
  const catalog = useMemo<EditorCatalog | null>(() => catalogProp !== undefined ? catalogProp : schemas.length ? catalogFromTableSchemas(schemas, null, `schemas:${schemas.length}`) : null, [catalogProp, schemas]);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const sessionRef = useRef<SqlEditorSession | null>(null);
  const checkDatasetRef = useRef(checkDataset);
  checkDatasetRef.current = checkDataset;
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;
  // Ctrl/Cmd+Shift+S submits (when there is a Submit and it is not already busy or the editor empty).
  const submitRef = useRef<() => void>(() => {});
  submitRef.current = () => { if (onSubmit && !submitting && value.trim()) onSubmit(); };
  const valueRef = useRef(value);
  valueRef.current = value;
  const [hasSelection, setHasSelection] = useState(false);
  const [copied, setCopied] = useState(false);
  // Touch devices get CodeMirror (lazy chunk), others Monaco from a CDN (lib/editor/engine.ts). If Monaco fails, CodeMirror stands in;
  // if that fails too, a plain textarea (SQL still runs: the engine is bundled).
  const hybrid = useHybridEditor();
  const { apiRef, onApi } = useEditorApi(diagnostics, onEditorApi);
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
    return apiRef.current?.getSelectedText() ?? "";
  }, [apiRef]);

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

  const formatRef = useRef<() => void>(() => {});

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.onDidChangeCursorSelection(() => {
      const sel = editor.getSelection();
      setHasSelection(!!sel && !sel.isEmpty());
    });
    // Shortcuts are editor commands, so they fire only while the editor has focus (decision S15). The Run button is unchanged.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runAllRef.current();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        runSelectionRef.current();
      },
    );
    // Format: Shift+Alt+F is Monaco's own Format Document (our formatting provider); Ctrl/Cmd+Shift+F as well.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => formatRef.current());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyS, () => submitRef.current());
    if (themes) remeasureWhenFontsReady(monaco as unknown as typeof import("monaco-editor"));
    if (studioFont) remeasureWhenReady(monaco, studioFont);
    // The SQL language service (completion, hover, markers, formatting) is its own lazy chunk.
    const api = createMonacoApi(editor, monaco as unknown as typeof import("monaco-editor"), "sql");
    unexposeRef.current();
    unexposeRef.current = exposeEditor(api);
    onApi(api);
    void import("../site/lib/sqlEditor/attach").then(({ attachSqlEditor }) => {
      if (editorRef.current !== editor) return;
      sessionRef.current?.dispose();
      sessionRef.current = attachSqlEditor(editor, monaco as unknown as typeof import("monaco-editor"), { catalog: catalogRef.current, checkDataset: checkDatasetRef.current });
      applyMarkerRef.current();
    }).catch(() => { /* the plain Monaco editor keeps working without the language service */ });
  };

  const unexposeRef = useRef<() => void>(() => {});
  useEffect(() => () => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    unexposeRef.current();
    onApi(null);
  }, [onApi]);
  useEffect(() => { sessionRef.current?.setCatalog(catalog); }, [catalog]);
  useEffect(() => { sessionRef.current?.setCheckDataset(checkDataset); }, [checkDataset]);

  // Error squiggle at PostgreSQL's reported position (offset by where the failed text sits). Cleared by the next edit.
  const applyMarkerRef = useRef(() => {});
  applyMarkerRef.current = () => sessionRef.current?.setEngineError(errorMarker ?? null);
  useEffect(() => { applyMarkerRef.current(); }, [errorMarker]);

  const toggleComment = useCallback(() => { apiRef.current?.toggleComment(); }, [apiRef]);

  const formatSql = useCallback(async () => {
    const source = valueRef.current;
    try {
      // sql-formatter (PostgreSQL dialect only) loads on the first Format (decision S16).
      const { formatStandardSql } = await import("../utils/formatSql");
      const formatted = formatStandardSql(source);
      if (valueRef.current !== source) return; // the learner kept typing: do not overwrite
      const api = apiRef.current;
      // One undoable edit inside the editor (either engine), so Ctrl/Cmd+Z restores the original text.
      if (api && api.getValue() === source) api.setValue(formatted);
      else onChange(formatted);
      toast.push("SQL formatted", "success");
    } catch {
      toast.push("Could not format SQL", "error");
    }
  }, [apiRef, onChange, toast]);
  formatRef.current = () => { void formatSql(); };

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
      {/* Below lg (phones, tablets) the toolbar is one row (A-27): Format, Run selection, Run All, Submit and a More menu holding
          the result-tab choice and the secondary actions; touch targets 44 px. From lg up it is exactly the desktop toolbar. */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-3 py-2 max-lg:flex-nowrap" data-testid="sql-editor-toolbar">
        <div className="flex flex-wrap items-center gap-2 max-lg:hidden">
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
          <span className="hidden text-[10px] text-ink-faint 2xl:inline" data-testid="sql-shortcuts">
            {RUN_SHORTCUT_HINT}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 max-lg:ml-auto max-lg:flex-nowrap">
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:!min-h-[44px] max-lg:!min-w-[44px]")} onClick={() => void formatSql()} title="Format SQL (Shift+Alt+F)" aria-label="Format SQL">
            <AlignLeft className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Format</span>
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:hidden")} onClick={toggleComment} title="Comment or uncomment lines (⌘/Ctrl+/)" aria-label="Toggle comment">
            <MessageSquareCode className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:hidden")} onClick={copySql} title="Copy" aria-label="Copy SQL">
            {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:hidden")} onClick={clearSql} title="Clear" aria-label="Clear editor">
            <Eraser className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:hidden")} onClick={resetSql} title="Reset to the starter query" aria-label="Reset to the starter query">
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden 2xl:inline">Reset</span>
          </button>
          <button
            type="button"
            className={buttonClass("secondary", "sm", "!min-h-[32px] !px-2.5 text-xs max-lg:!min-h-[44px] max-lg:!min-w-[44px]")}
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
            className={buttonClass("primary", "sm", "!min-h-[32px] !px-3 text-xs max-lg:!min-h-[44px] max-lg:!min-w-[44px]")}
            onClick={runAll}
            disabled={running || !value.trim()}
            title="Run the entire editor contents"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Play className="h-3.5 w-3.5" />}
            {/* Phones: "Run" (the name stays "Run All"); while busy only the spinner shows and the word is for screen readers. */}
            <span className={running ? "max-sm:sr-only" : undefined}>{running ? "Running…" : <>Run<span className="max-sm:sr-only"> All</span></>}</span>
          </button>
          {onStop && (running || submitting) && (
            <button
              type="button"
              className={buttonClass("secondary", "sm", "!min-h-[32px] !px-3 text-xs")}
              onClick={onStop}
              title="Stop the query (restarts the practice database)"
            >
              <Square className="h-3.5 w-3.5" aria-hidden />
              Stop
            </button>
          )}
          {onSubmit && (
            <button
              type="button"
              className={buttonClass("secondary", "sm", "!min-h-[32px] !px-3 text-xs max-lg:!min-h-[44px] max-lg:!min-w-[44px]")}
              data-help="sql-submit"
              onClick={onSubmit}
              disabled={submitting || !value.trim()}
              title="Submit for grading (Ctrl/⌘+Shift+S)"
              aria-keyshortcuts="Control+Shift+S Meta+Shift+S"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" />}
              <span className={submitting ? "max-sm:sr-only" : undefined}>{submitting ? "Submitting…" : submitLabel || "Submit"}</span>
            </button>
          )}
          <EditorOverflowMenu
            className="lg:hidden"
            items={[
              { id: "same", group: "results", label: "Results in the same tab", checked: resultTarget === "same", onSelect: () => onResultTargetChange("same") },
              { id: "new", group: "results", label: "Results in a new tab", checked: resultTarget === "new", onSelect: () => onResultTargetChange("new") },
              { id: "comment", group: "edit", label: "Toggle comment", icon: <MessageSquareCode className="h-4 w-4" />, onSelect: toggleComment },
              { id: "copy", group: "edit", label: "Copy SQL", icon: <Copy className="h-4 w-4" />, onSelect: () => void copySql() },
              { id: "clear", group: "edit", label: "Clear editor", icon: <Eraser className="h-4 w-4" />, onSelect: clearSql },
              { id: "reset", group: "edit", label: "Reset to the starter query", icon: <RotateCcw className="h-4 w-4" />, onSelect: resetSql },
            ]}
          />
        </div>
      </div>
      <div
        className="min-h-0 flex-1"
        data-editor-engine={hybrid.status === "ready" ? hybrid.engine : undefined}
        onKeyDown={hybrid.status === "failed" || (hybrid.status === "ready" && hybrid.engine === "codemirror") ? (e) => {
          // The plain textarea and CodeMirror: same Ctrl/Cmd+Shift+S as the Monaco command (Monaco handles it itself).
          if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); submitRef.current(); }
        } : undefined}
      >
        {hybrid.status === "loading" ? <EditorLoading /> : hybrid.status === "failed" ? (
          <EditorFallback
            ref={fallbackRef}
            value={value}
            onChange={onChange}
            onRun={runAll}
            onRunSelection={runSelection}
            onRetry={hybrid.retry}
            label="SQL editor"
            onSelect={(e) => setHasSelection(e.currentTarget.selectionStart !== e.currentTarget.selectionEnd)}
            note="You can still type SQL here and run it (Ctrl or Cmd + Enter, or Run All)."
          />
        ) : hybrid.engine === "codemirror" && hybrid.CmEditor ? (
          <hybrid.CmEditor
            value={value}
            onChange={onChange}
            language="sql"
            label="SQL editor"
            height="100%"
            catalog={catalog}
            readOnly={readOnly}
            baseFontSize={14}
            onRun={runAll}
            onRunSelection={runSelection}
            onFormat={() => formatRef.current()}
            onSelectionChange={setHasSelection}
            onApi={onApi}
            engineError={errorMarker ?? null}
            checkDataset={checkDataset}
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
            readOnly,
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
