/**
 * Schema tool panel (docs/editor-debug/briefs/E7_SCHEMA_HISTORY.md, SQL only): the page database's tables and views, columns with
 * types, primary / foreign keys (a foreign key jumps to the table it references), indexes, search across tables and columns,
 * "Insert" (the identifier at the caret, quoted only when PostgreSQL requires it) and "Preview" (first 10 rows, read-only).
 *
 * It reads the same catalog the editor completes from (`ctx.catalog`: Northwind's schema file before the database starts, then the
 * running database's own catalog), like components/sql-ide/SchemaExplorer.tsx. Views, indexes and previews need the running database;
 * until then the panel says so and Preview is disabled. Lazy chunk, default export.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Eye, KeyRound, Link2, ListTree, Loader2, Search, Table2 } from "lucide-react";
import type { ToolPanelProps } from "../../lib/editorTools/types";
import { quoteIdent } from "../../lib/sqlEditor/lexer";
import { insertAtSelection } from "./schema/insert";
import { PreviewTable } from "./schema/PreviewTable";
import { loadLiveExtras, previewRows, type LiveExtras, type PreviewResult } from "./schema/liveSchema";

const quietBtn = "inline-flex min-h-[32px] items-center gap-1 rounded-control px-2 text-xs font-medium text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50 [@media(pointer:coarse)]:min-h-[44px]";

interface Rel {
  name: string;
  kind: "table" | "view";
  columns: { name: string; type: string | null }[];
}

type Extras = { state: "idle" } | { state: "loading" } | ({ state: "ready" } & LiveExtras);

export default function SchemaTool({ language, catalog, dataset, editorApi }: ToolPanelProps) {
  const db = dataset ?? "northwind";
  const live = catalog?.source === "live";
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [extras, setExtras] = useState<Extras>({ state: "idle" });
  const [previews, setPreviews] = useState<Record<string, PreviewResult | "loading">>({});
  const [status, setStatus] = useState("");
  const [jump, setJump] = useState<string | null>(null);
  const headers = useRef(new Map<string, HTMLButtonElement>());
  const noteId = useId();

  // Views and indexes: once the live catalog exists (the database is running), read again whenever it changes.
  useEffect(() => {
    if (!live) { setExtras({ state: "idle" }); return; }
    let on = true;
    setExtras({ state: "loading" });
    loadLiveExtras(db).then((x) => { if (on) setExtras({ state: "ready", ...x }); }, () => { if (on) setExtras({ state: "ready", views: [], indexes: null }); });
    return () => { on = false; };
  }, [live, db, catalog?.version]);
  useEffect(() => { setPreviews({}); }, [db, catalog?.version]);

  const rels = useMemo<Rel[]>(() => {
    const tables: Rel[] = (catalog?.tables ?? []).map((t) => ({ name: t.name, kind: "table", columns: t.columns.map((c) => ({ name: c.name, type: c.type })) }));
    const known = new Set(tables.map((t) => t.name));
    const views: Rel[] = extras.state === "ready" ? extras.views.filter((v) => !known.has(v.name)).map((v) => ({ ...v, kind: "view" })) : [];
    return [...tables, ...views].sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog, extras]);

  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => rels
    .map((r) => ({ r, cols: r.columns.filter((c) => !needle || r.name.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle)) }))
    .filter(({ r, cols }) => !needle || r.name.toLowerCase().includes(needle) || cols.length), [rels, needle]);

  // After a foreign-key jump: focus the target table's header once it is rendered and open.
  useEffect(() => {
    if (!jump) return;
    const el = headers.current.get(jump);
    if (el) { el.scrollIntoView?.({ block: "nearest" }); el.focus(); setJump(null); }
  }, [jump, shown]);

  if (language !== "sql") {
    return <Unsupported text="The schema explorer is for SQL editors. Python code has no database schema to show." />;
  }
  if (catalog === undefined) {
    return <div className="flex items-center gap-2 p-3 text-sm text-ink-muted" role="status"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> Loading the schema…</div>;
  }
  if (!catalog) {
    return <Unsupported text="The schema appears once the practice database has started. Run a query to start it." />;
  }

  const pkOf = (t: string) => catalog.primaryKeys?.[t] ?? [];
  const fkOf = (t: string, c: string) => catalog.foreignKeys?.find((f) => f.table === t && f.columns[0] === c);
  const refsTo = (t: string) => catalog.foreignKeys?.filter((f) => f.refTable === t) ?? [];
  const toggle = (name: string) => setOpen((s) => { const n = new Set(s); if (n.has(name)) n.delete(name); else n.add(name); return n; });

  const insert = (ident: string) => {
    const text = quoteIdent(ident);
    if (!editorApi) { setStatus("The editor is still loading. Try again in a moment."); return; }
    setStatus(insertAtSelection(editorApi, text) ? `Inserted ${text} at the caret.` : "Could not insert: the editor changed. Try again.");
  };

  const jumpTo = (table: string) => {
    if (!rels.some((r) => r.name === table)) { setStatus(`${table} is not in this dataset's schema.`); return; }
    if (needle && !table.toLowerCase().includes(needle)) setQ("");
    setOpen((s) => new Set(s).add(table));
    setJump(table);
    setStatus(`Showing ${table}.`);
  };

  const preview = async (name: string) => {
    if (!live) return;
    setOpen((s) => new Set(s).add(name));
    setPreviews((p) => ({ ...p, [name]: "loading" }));
    const r = await previewRows(db, name).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "The preview could not be read." }));
    setPreviews((p) => ({ ...p, [name]: r }));
    setStatus("error" in r ? `Preview of ${name} failed.` : `Preview of ${name}: ${r.rows.length} row${r.rows.length === 1 ? "" : "s"}.`);
  };

  const indexNote = !live ? "Indexes: shown once the database is running." : extras.state !== "ready" ? "Indexes: loading…" : extras.indexes === null ? "Indexes: not available for this dataset." : null;
  const tableCount = rels.filter((r) => r.kind === "table").length;
  const viewCount = rels.length - tableCount;

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label="Schema" data-testid="schema-tool">
      <header className="flex flex-col gap-1 px-3 pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Schema</h2>
          <span className="text-xs tabular-nums text-ink-muted">
            {tableCount} table{tableCount === 1 ? "" : "s"}{viewCount ? ` · ${viewCount} view${viewCount === 1 ? "" : "s"}` : ""}
          </span>
        </div>
        <p id={noteId} className="text-xs text-ink-muted">
          {live ? "From the running database." : "From the schema file. Run a query to start the database for views, indexes and previews."}
        </p>
      </header>
      <label className="relative mx-3 my-2 block">
        <span className="sr-only">Search tables and columns</span>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tables and columns"
          className="min-h-[36px] w-full rounded border border-surface-border bg-surface-raised py-1.5 pl-8 pr-2 text-sm text-ink outline-none focus:border-ink [@media(pointer:coarse)]:min-h-[44px]" />
      </label>
      <p role="status" aria-live="polite" className="sr-only">{status}</p>

      {!rels.length ? (
        <p className="mx-3 rounded border border-dashed border-surface-border px-3 py-4 text-sm text-ink-muted">This dataset has no tables yet.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3" aria-label="Tables and views">
          {!shown.length && <li className="text-xs text-ink-muted">Nothing matches "{q}".</li>}
          {shown.map(({ r, cols }, i) => {
            const isOpen = open.has(r.name) || (!!needle && cols.length < r.columns.length && cols.length > 0);
            const pks = pkOf(r.name);
            const p = previews[r.name];
            const idx = extras.state === "ready" && extras.indexes ? extras.indexes[r.name] ?? [] : null;
            const refs = refsTo(r.name);
            const panelId = `${noteId}-rel-${i}`;
            return (
              <li key={r.name} className="rounded border border-surface-border bg-surface-raised" data-testid={`schema-rel-${r.name}`}>
                <div className="flex flex-wrap items-center gap-1 px-1.5 py-1">
                  <button type="button" ref={(el) => { if (el) headers.current.set(r.name, el); else headers.current.delete(r.name); }}
                    aria-expanded={isOpen} aria-controls={panelId} onClick={() => toggle(r.name)}
                    className="flex min-h-[32px] min-w-0 flex-1 items-center gap-1.5 rounded-control px-1 text-left focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]">
                    {isOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />}
                    {r.kind === "view" ? <Eye className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden /> : <Table2 className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />}
                    <span className="truncate font-mono text-sm font-semibold text-ink" title={r.name}>{r.name}</span>
                    <span className="shrink-0 text-[11px] text-ink-faint">{r.kind === "view" ? "view · " : ""}<span className="tabular-nums">{r.columns.length}</span> cols</span>
                  </button>
                  <button type="button" className={quietBtn} onClick={() => insert(r.name)} aria-label={`Insert ${r.name} at the caret`}>Insert</button>
                  <button type="button" className={quietBtn} disabled={!live || p === "loading"} aria-describedby={live ? undefined : noteId}
                    onClick={() => void preview(r.name)} aria-label={`Preview the first 10 rows of ${r.name}`}>
                    {p === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : null}Preview
                  </button>
                </div>
                {isOpen && (
                  <div id={panelId} className="space-y-2 border-t border-surface-border px-2 py-1.5">
                    <ul className="space-y-0.5" aria-label={`Columns of ${r.name}`}>
                      {(needle && cols.length ? cols : r.columns).map((c) => {
                        const fk = r.kind === "table" ? fkOf(r.name, c.name) : undefined;
                        return (
                          <li key={c.name} className="flex flex-wrap items-center gap-1.5 text-xs">
                            <button type="button" className="min-h-[28px] max-w-[60%] truncate rounded-control px-1 text-left font-mono text-ink hover:underline focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]"
                              onClick={() => insert(c.name)} aria-label={`Insert column ${c.name} at the caret`} title={c.name}>{c.name}</button>
                            {pks.includes(c.name) && <span className="inline-flex items-center gap-0.5 rounded bg-accent-dim px-1 font-mono text-[10px] font-semibold text-accent"><KeyRound className="h-3 w-3" aria-hidden />PK</span>}
                            {fk && (
                              <button type="button" onClick={() => jumpTo(fk.refTable)} aria-label={`Foreign key to ${fk.refTable}.${fk.refColumns[0]}: go to ${fk.refTable}`}
                                className="inline-flex min-h-[24px] items-center gap-0.5 rounded bg-info-dim px-1 font-mono text-[10px] font-semibold text-info hover:underline focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]">
                                <Link2 className="h-3 w-3" aria-hidden />FK → {fk.refTable}.{fk.refColumns[0]}
                              </button>
                            )}
                            <span className="ml-auto shrink-0 font-mono text-[11px] text-ink-faint">{c.type ?? "unknown type"}</span>
                          </li>
                        );
                      })}
                    </ul>
                    {refs.length > 0 && (
                      <p className="flex flex-wrap items-center gap-1 text-xs text-ink-muted">
                        Referenced by
                        {refs.map((f) => (
                          <button key={`${f.table}.${f.columns[0]}`} type="button" onClick={() => jumpTo(f.table)} className="rounded-control px-1 font-mono text-ink underline underline-offset-2 focus-visible:outline-2">
                            {f.table}.{f.columns[0]}
                          </button>
                        ))}
                      </p>
                    )}
                    {r.kind === "table" && (
                      idx === null ? <p className="text-xs text-ink-faint">{indexNote}</p>
                        : !idx.length ? <p className="text-xs text-ink-faint">Indexes: none.</p>
                          : (
                            <div>
                              <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint"><ListTree className="h-3 w-3" aria-hidden />Indexes</p>
                              <ul className="space-y-0.5" aria-label={`Indexes of ${r.name}`}>
                                {idx.map((ix) => (
                                  <li key={ix.name} className="flex flex-wrap items-center gap-1.5 text-xs" title={ix.def}>
                                    <span className="truncate font-mono text-ink">{ix.name}</span>
                                    {ix.unique && <span className="rounded bg-surface-overlay px-1 text-[10px] text-ink-muted">unique</span>}
                                    <span className="ml-auto truncate font-mono text-[11px] text-ink-faint">({ix.columns})</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                    )}
                    {p && (
                      p === "loading" ? <p className="flex items-center gap-1.5 text-xs text-ink-muted"><Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />Reading the first rows…</p>
                        : "error" in p ? <p role="alert" className="rounded border border-danger/30 bg-danger-dim px-2 py-1 text-xs text-danger">{p.error}</p>
                          : <PreviewTable relation={r.name} columns={p.columns} rows={p.rows} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Unsupported({ text }: { text: string }) {
  return (
    <section className="p-3" aria-label="Schema" data-testid="schema-tool">
      <h2 className="mb-1 text-sm font-semibold text-ink">Schema</h2>
      <p className="rounded border border-dashed border-surface-border px-3 py-4 text-sm text-ink-muted">{text}</p>
    </section>
  );
}
