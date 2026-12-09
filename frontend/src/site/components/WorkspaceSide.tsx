import { useEffect, useState } from "react";
import { BookOpen, Clock, Copy, Database, Save, Trash2, X } from "lucide-react";
import { ReferencePanel } from "./ReferencePanel";
import { runQuery } from "../lib/browserDb";
import { deleteSnippet, readSnippets, saveSnippet, type Snippet } from "../lib/workspace";
import { getExecs, type ExecRecord } from "../lib/vizHistory";
import type { EditorCatalog } from "../lib/sqlEditor/catalog";
import { SchemaExplorer } from "./sql-ide/SchemaExplorer";

export type SideTab = "schema" | "history" | "snippets" | "reference";
const TABS: { id: SideTab; label: string; icon: typeof Database }[] = [
  { id: "schema", label: "Schema", icon: Database }, { id: "history", label: "Runs", icon: Clock },
  { id: "snippets", label: "Snippets", icon: Save }, { id: "reference", label: "Reference", icon: BookOpen },
];
const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(iso).toLocaleDateString(); };

/** Side panel of the SQL workspace: the live schema, this problem's run history, snippets, reference. */
export function WorkspaceSide({ tab, onTab, onClose, catalog, dbReady, dataset, datasetLabel, historyKey, historyVersion, current, onInsert, onReplace }: {
  tab: SideTab; onTab: (t: SideTab) => void; onClose: () => void;
  /** What the schema tab lists: the same catalog completion uses (schema.json warm start, then the live database). */
  catalog: EditorCatalog | null; dbReady: boolean; dataset: string; datasetLabel: string;
  historyKey: string; historyVersion: number; current: string;
  onInsert: (text: string) => void; onReplace: (text: string) => void;
}) {
  return (
    <aside aria-label="Workspace tools" className="flex h-full min-h-0 flex-col border-l border-surface-border bg-surface">
      <div className="flex items-center gap-0.5 border-b border-surface-border px-1.5 py-1" role="tablist" aria-label="Workspace tools">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${tab === id ? "bg-surface-raised text-ink" : "text-ink-muted hover:text-ink"}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
          </button>
        ))}
        <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-ink-muted hover:bg-hover/5 hover:text-ink" aria-label="Close workspace tools"><X className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1">
        {tab === "schema" && <SchemaExplorer catalog={catalog} datasetLabel={datasetLabel} onInsertFallback={onInsert}
          sampleRows={dbReady ? async (table) => { const r = await runQuery(`SELECT * FROM "${table.replace(/"/g, '""')}" LIMIT 5`, dataset); return r.success ? { columns: r.columns, rows: r.rows } : r.message ?? "Could not read rows."; } : undefined} />}
        {tab === "history" && <HistoryTab historyKey={historyKey} version={historyVersion} onReplace={onReplace} />}
        {tab === "snippets" && <SnippetsTab lang="sql" current={current} onInsert={onInsert} />}
        {tab === "reference" && <ReferencePanel embedded onClose={onClose} onInsert={onInsert} />}
      </div>
    </aside>
  );
}

function HistoryTab({ historyKey, version, onReplace }: { historyKey: string; version: number; onReplace: (t: string) => void }) {
  const [runs, setRuns] = useState<ExecRecord[]>([]);
  useEffect(() => setRuns(getExecs(historyKey)), [historyKey, version]);
  if (!runs.length) return <p className="p-3 text-xs text-ink-muted">Runs and submits of this problem appear here, newest first.</p>;
  return (
    <ul className="h-full min-h-0 space-y-1.5 overflow-y-auto p-3">
      {runs.slice(0, 30).map((r, i) => {
        const label = r.kind === "submit" ? (r.correct ? "Correct" : "Incorrect") : r.ok ? `Ran · ${r.rows ?? 0} rows` : "Error";
        const good = r.kind === "submit" ? r.correct : r.ok;
        return (
          <li key={i} className="rounded border border-surface-border bg-surface-raised p-2">
            <div className="flex items-center gap-2 text-[11px]">
              <span className={`font-semibold ${good ? "text-success" : "text-danger"}`}>{label}</span>
              <span className="ml-auto shrink-0 text-ink-faint">{ago(r.at)}</span>
            </div>
            <pre className="mt-1 max-h-20 overflow-hidden whitespace-pre-wrap font-mono text-[11px] text-ink-muted">{r.sql.slice(0, 300)}</pre>
            <div className="mt-1 flex gap-3 text-[11px]">
              <button type="button" className="text-ink underline underline-offset-2" onClick={() => { if (confirm("Replace the editor with this version?")) onReplace(r.sql); }}>Restore</button>
              <button type="button" className="inline-flex items-center gap-1 text-ink-muted hover:text-ink" onClick={() => void navigator.clipboard?.writeText(r.sql)}><Copy className="h-3 w-3" aria-hidden /> Copy</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function SnippetsTab({ lang, current, onInsert }: { lang: "sql" | "python"; current: string; onInsert: (t: string) => void }) {
  const [items, setItems] = useState<Snippet[]>([]);
  const [name, setName] = useState("");
  useEffect(() => setItems(readSnippets(lang)), [lang]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <form className="flex gap-1.5 border-b border-surface-border p-3" onSubmit={(e) => { e.preventDefault(); if (current.trim()) { setItems(saveSnippet(lang, name || current.trim().split("\n")[0], current)); setName(""); } }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Name for the current code" aria-label="Snippet name"
          className="min-w-0 flex-1 rounded border border-surface-border bg-surface-raised px-2 py-1 text-xs text-ink outline-none focus:border-ink" />
        <button type="submit" disabled={!current.trim()} className="inline-flex items-center gap-1 rounded chamfer chamfer-sm bg-ink px-2 py-1 text-xs font-semibold text-surface disabled:opacity-50"><Save className="h-3 w-3" aria-hidden /> Save</button>
      </form>
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
        {!items.length && <li className="text-xs text-ink-muted">Save code you reuse (a join pattern, a CTE skeleton) and insert it into any {lang === "sql" ? "SQL" : "Python"} editor. Kept in this browser.</li>}
        {items.map((s) => (
          <li key={s.id} className="rounded border border-surface-border bg-surface-raised p-2">
            <div className="flex items-center gap-2"><span className="truncate text-xs font-semibold text-ink">{s.name}</span>
              <button type="button" className="ml-auto text-ink-faint hover:text-danger" aria-label={`Delete ${s.name}`} onClick={() => setItems(deleteSnippet(lang, s.id))}><Trash2 className="h-3 w-3" /></button></div>
            <pre className="mt-1 max-h-20 overflow-hidden whitespace-pre-wrap font-mono text-[11px] text-ink-muted">{s.code.slice(0, 300)}</pre>
            <div className="mt-1 flex gap-3 text-[11px]">
              <button type="button" className="text-ink underline underline-offset-2" onClick={() => onInsert(s.code)}>Insert</button>
              <button type="button" className="inline-flex items-center gap-1 text-ink-muted hover:text-ink" onClick={() => void navigator.clipboard?.writeText(s.code)}><Copy className="h-3 w-3" aria-hidden /> Copy</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
