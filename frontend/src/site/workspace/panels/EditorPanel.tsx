/**
 * The code editor. Reuses the site's Monaco editor (components/CodeEditor.tsx, loaded lazily) and falls back to an accessible
 * plain textarea while it loads, if it fails to load, or when `editor="plain"` (tests, very small screens).
 */
import { Component, lazy, Suspense, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useStaticCatalog } from "../../lib/sqlEditor/useCatalog";
import type { EditorApi } from "../../lib/editor/api";
import type { ToolContext } from "../../lib/editorTools/types";
import EditorWorkbench, { WorkbenchAccessory } from "../../components/editorTools/EditorWorkbench";

const CodeEditor = lazy(() => import("../../components/CodeEditor"));

export function PlainEditor({ value, onChange, onRun, label, rows = 12 }: { value: string; onChange: (v: string) => void; onRun?: () => void; label: string; rows?: number }) {
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); onRun?.(); }
  };
  return (
    <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} rows={rows} spellCheck={false} autoCapitalize="off" autoCorrect="off"
      className="block w-full resize-y rounded border border-surface-border bg-surface p-3 font-mono text-[13px] leading-relaxed text-ink focus-visible:outline-2" />
  );
}

class EditorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function EditorPanel({ value, onChange, onRun, language, label, editor = "monaco", height = 260, errorLine, errorMessage, errorRange, dataset, docKey }: {
  value: string; onChange: (v: string) => void; onRun?: () => void; language: "sql" | "python"; label: string; editor?: "monaco" | "plain"; height?: number;
  errorLine?: number | null; errorMessage?: string;
  /** The exact error range (Python: the failing token), when the engine reported one. */
  errorRange?: { line: number; col: number; endLine: number; endCol: number; kind?: "syntax" | "runtime" } | null;
  /** SQL: the dataset id, so completion can name its real tables and columns (Northwind: schema.json). */
  dataset?: string;
  /** Stable id of this exercise's document (history snapshots key on it). Default: derived from the language and label. */
  docKey?: string;
}) {
  const catalog = useStaticCatalog(language === "sql" ? dataset ?? "northwind" : "none");
  const hostRef = useRef<HTMLDivElement>(null);
  const [editorApi, setEditorApi] = useState<EditorApi | null>(null);
  // Bumped by the workbench's "Reload editor now" so a new engine preference applies (the text lives in the session, nothing is lost).
  const [editorEpoch, setEditorEpoch] = useState(0);
  const valueRef = useRef(value);
  valueRef.current = value;
  const sqlDataset = language === "sql" ? dataset ?? "northwind" : undefined;
  // Editor workbench (components/editorTools): tools, palette and settings for this editor.
  const toolCtx: ToolContext = {
    host: "workspace",
    language,
    editorApi,
    source: value,
    docKey: docKey ?? `ws:${language}:${label}`,
    dataset: sqlDataset,
    // SchemaTool: undefined while Northwind's schema file loads; other datasets have no static catalog here (null).
    catalog: language === "sql" ? catalog ?? (sqlDataset === "northwind" ? undefined : null) : undefined,
    actions: {
      ...(onRun ? { run: onRun } : {}),
      ...(language === "sql" ? {
        format: async () => {
          const source = valueRef.current;
          const { formatStandardSql } = await import("../../../utils/formatSql");
          const formatted = formatStandardSql(source);
          if (valueRef.current !== source) return; // the learner kept typing: do not overwrite
          if (editorApi && editorApi.getValue() === source) editorApi.setValue(formatted); // one undoable edit
          else onChange(formatted);
        },
      } : {}),
    },
  };
  const plain = <PlainEditor value={value} onChange={onChange} onRun={onRun} label={label} rows={Math.max(6, Math.round(height / 22))} />;
  return (
    <div ref={hostRef} data-testid="workspace-editor">
      <div className="mb-1 flex justify-end">
        <EditorWorkbench ctx={toolCtx} hostRef={hostRef} onReloadEditor={() => setEditorEpoch((n) => n + 1)} />
      </div>
      {editor === "plain" ? plain : (
        <EditorBoundary fallback={plain}>
          <Suspense fallback={plain}>
            <CodeEditor key={editorEpoch} value={value} onChange={onChange} onRun={onRun} height={height} label={label} language={language} errorLine={errorLine} errorMessage={errorMessage} errorRange={errorRange} catalog={language === "sql" ? catalog : null} onEditorApi={setEditorApi} />
          </Suspense>
        </EditorBoundary>
      )}
      <WorkbenchAccessory editorApi={editorApi} language={language} hostRef={hostRef} />
      <p className="mt-1 text-xs text-ink-faint">Ctrl or Cmd + Enter runs your code. In the code editor, Ctrl+M (on a Mac, Ctrl+Shift+M) moves Tab to the next control.</p>
    </div>
  );
}
