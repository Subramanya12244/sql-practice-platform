import { useState } from "react";
import { loadBuiltinDatasets, loadCustomDatasets, registerAll, type DatasetInfo } from "../lib/datasets";
import { getDb } from "../lib/browserDb";
import { datasetCsvName, fetchTableCsv } from "../lib/pyDatasets";
import { VFS_LIMITS } from "../lib/virtualFs";

/**
 * PY-020: put one table of a site dataset into the workspace as a CSV file. Large tables are sampled (first rows that fit),
 * and the message says how many rows made it. The SQL engine loads only when the learner opens this and asks for a table.
 */
export function PyDatasetPicker({ onAdd }: { onAdd: (name: string, csv: string) => string | null }) {
  const [list, setList] = useState<DatasetInfo[] | null>(null);
  const [ds, setDs] = useState("");
  const [table, setTable] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const open = async () => {
    if (list) return;
    const all = [...(await loadBuiltinDatasets()), ...loadCustomDatasets().map((c) => ({ ...c } as DatasetInfo))];
    registerAll(all.filter((d) => d.kind === "builtin"), loadCustomDatasets());
    setList(all);
    setDs(all[0]?.id ?? "");
    setTable(all[0]?.tables[0] ?? "");
  };
  const current = list?.find((d) => d.id === ds);

  const add = async () => {
    if (!ds || !table) return;
    setBusy(true);
    setMsg(null);
    try {
      const { db } = await getDb(ds);
      const r = await fetchTableCsv(db, table, VFS_LIMITS.MAX_DATA_FILE_BYTES);
      const refused = onAdd(datasetCsvName(ds, table), r.csv);
      if (refused) setMsg({ ok: false, text: refused });
      else {
        const rows = r.truncated ? `the first ${r.rowsIncluded.toLocaleString()} of ${r.rowsTotal.toLocaleString()} rows (the file limit is ${VFS_LIMITS.MAX_DATA_FILE_BYTES / 1024} KB)` : `all ${r.rowsTotal.toLocaleString()} rows`;
        setMsg({ ok: true, text: `Added ${datasetCsvName(ds, table)}: ${rows}. Read it with pd.read_csv("${datasetCsvName(ds, table)}").` });
      }
    } catch (e) {
      setMsg({ ok: false, text: `Could not load the table: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  };

  const sel = "w-full rounded border border-surface-border bg-surface px-1 py-0.5 text-xs text-ink";
  return (
    <details className="mt-3 border-t border-surface-border pt-2" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) void open(); }}>
      <summary className="cursor-pointer font-semibold uppercase tracking-wider text-[10px] text-ink-faint">Dataset as CSV</summary>
      {!list ? <p className="mt-1 text-ink-faint">Loading datasets...</p> : (
        <div className="mt-1 space-y-1">
          <select aria-label="Dataset" className={sel} value={ds} onChange={(e) => { setDs(e.target.value); setTable(list.find((d) => d.id === e.target.value)?.tables[0] ?? ""); setMsg(null); }}>
            {list.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
          </select>
          <select aria-label="Table" className={sel} value={table} onChange={(e) => { setTable(e.target.value); setMsg(null); }}>
            {(current?.tables ?? []).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="button" disabled={busy || !table} onClick={() => void add()} className="w-full rounded chamfer chamfer-sm bg-ink px-2 py-1 text-xs font-semibold text-surface disabled:opacity-60">
            {busy ? "Loading..." : "Add as CSV file"}
          </button>
          <p className="text-[10px] text-ink-faint">Large tables are sampled to fit. Files over 64 KB are not kept when you leave this page: add them again.</p>
          {msg && <p role="status" className={msg.ok ? "text-success" : "text-danger"}>{msg.text}</p>}
        </div>
      )}
    </details>
  );
}
