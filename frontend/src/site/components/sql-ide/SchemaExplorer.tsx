/**
 * Schema explorer for the SQL IDE: the dataset's real tables and columns with types and keys, searchable, with "insert at cursor".
 *
 * It reads the same catalog as completion (lib/sqlEditor/catalog.ts): Northwind's schema.json before the database has started,
 * then the running database's own catalog. Sample rows need the database and load only when a table is opened.
 */
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, KeyRound, Link2, Loader2, Search } from "lucide-react";
import type { EditorCatalog } from "../../lib/sqlEditor/catalog";
import { insertAtCursor } from "../../lib/sqlEditor/editorBridge";
import { quoteIdent } from "../../lib/sqlEditor/lexer";

const cell = (v: unknown) => (v === null || v === undefined ? "∅" : typeof v === "object" ? JSON.stringify(v) : String(v));

export interface SchemaExplorerProps {
  catalog: EditorCatalog | null;
  datasetLabel: string;
  /** Reads up to 5 rows of a table; omitted while the database is not running. */
  sampleRows?: (table: string) => Promise<{ columns: string[]; rows: unknown[][] } | string>;
  /** Used when no Monaco editor is mounted (plain fallback editor): append the text. */
  onInsertFallback: (text: string) => void;
}

export function SchemaExplorer({ catalog, datasetLabel, sampleRows, onInsertFallback }: SchemaExplorerProps) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [sample, setSample] = useState<Record<string, { columns: string[]; rows: unknown[][] } | string>>({});
  const needle = q.trim().toLowerCase();
  const tables = useMemo(() => (catalog?.tables ?? [])
    .map((t) => ({ t, cols: t.columns.filter((c) => !needle || t.name.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle)) }))
    .filter(({ t, cols }) => !needle || t.name.toLowerCase().includes(needle) || cols.length), [catalog, needle]);
  const insert = (text: string) => { if (!insertAtCursor(text)) onInsertFallback(text); };
  const fkOf = (table: string, col: string) => catalog?.foreignKeys?.find((f) => f.table === table && f.columns[0] === col);
  const refsTo = (table: string) => catalog?.foreignKeys?.filter((f) => f.refTable === table) ?? [];
  const loadSample = async (table: string) => {
    if (!sampleRows || sample[table]) return;
    const r = await sampleRows(table).catch(() => "Could not read rows.");
    setSample((s) => ({ ...s, [table]: r }));
  };

  if (!catalog) return <p className="p-3 text-xs text-ink-muted">The schema appears once PostgreSQL has started (click into the editor).</p>;
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="schema-explorer">
      <p className="px-3 pt-2 font-mono text-[10px] uppercase tracking-wider text-ink-faint">
        {catalog.source === "live" ? "From the running database" : "From the schema file · the database starts on first click"}
      </p>
      <label className="relative mx-3 my-2 block">
        <span className="sr-only">Search tables and columns</span>
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${datasetLabel} tables and columns`}
          className="w-full rounded border border-surface-border bg-surface-raised py-1.5 pl-8 pr-2 text-sm text-ink outline-none focus:border-ink" />
      </label>
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {!tables.length && <li className="text-xs text-ink-muted">Nothing matches "{q}".</li>}
        {tables.map(({ t, cols }) => {
          const isOpen = open === t.name || (!!needle && cols.length < t.columns.length);
          const s = sample[t.name];
          const pks = catalog.primaryKeys?.[t.name] ?? [];
          return (
            <li key={t.name} className="rounded border border-surface-border bg-surface-raised">
              <div className="flex items-center gap-1 px-2 py-1.5">
                <button type="button" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : t.name); if (!isOpen) void loadSample(t.name); }} className="flex min-w-0 flex-1 items-center gap-1 text-left">
                  {isOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />}
                  <span className="truncate font-mono text-sm font-semibold text-ink">{t.name}</span>
                  <span className="shrink-0 text-[10px] text-ink-faint">{t.columns.length} cols</span>
                </button>
                <button type="button" className="rounded px-1 text-[11px] text-ink underline underline-offset-2" onClick={() => insert(quoteIdent(t.name))} aria-label={`Insert ${t.name}`}>Insert</button>
              </div>
              {isOpen && (
                <div className="border-t border-surface-border px-2 py-1.5">
                  <ul className="space-y-0.5">
                    {(needle ? cols : t.columns).map((c) => {
                      const fk = fkOf(t.name, c.name);
                      return (
                        <li key={c.name} className="flex items-center gap-1.5 text-xs">
                          <button type="button" className="truncate font-mono text-ink hover:underline" onClick={() => insert(quoteIdent(c.name))} title="Insert column name at the cursor">{c.name}</button>
                          {pks.includes(c.name) && <KeyRound className="h-3 w-3 shrink-0 text-secondary" aria-label="Primary key" />}
                          {fk && <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-ink-muted" title={`References ${fk.refTable}.${fk.refColumns[0]}`}><Link2 className="h-3 w-3" aria-hidden />{fk.refTable}</span>}
                          <span className="ml-auto shrink-0 font-mono text-[10px] text-ink-faint">{c.type}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {refsTo(t.name).length > 0 && <p className="mt-1.5 text-[10px] text-ink-faint">Referenced by {refsTo(t.name).map((f) => `${f.table}.${f.columns[0]}`).join(", ")}</p>}
                  {sampleRows && (
                    <>
                      <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Sample rows</p>
                      {!s ? <Loader2 className="mt-1 h-3.5 w-3.5 animate-spin text-ink-faint" aria-label="Loading rows" />
                        : typeof s === "string" ? <p className="text-[11px] text-danger">{s}</p>
                          : (
                            <div className="mt-1 max-w-full overflow-x-auto">
                              <table className="text-[10px]">
                                <thead><tr>{s.columns.map((c) => <th key={c} className="px-1.5 py-0.5 text-left font-medium text-ink-faint">{c}</th>)}</tr></thead>
                                <tbody>{s.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="whitespace-nowrap px-1.5 py-0.5 font-mono text-ink">{cell(v).slice(0, 40)}</td>)}</tr>)}</tbody>
                              </table>
                            </div>
                          )}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
