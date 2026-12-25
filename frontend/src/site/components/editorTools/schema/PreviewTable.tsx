/**
 * Inline preview of a relation's first rows for the schema tool: NULL as a muted italic chip (never confused with the text "null"
 * or an empty string), long values truncated with the full value in `title`, horizontal scroll inside the panel only.
 */
import type { ReactNode } from "react";

const MAX_CELL = 40;

function Cell({ v }: { v: unknown }): ReactNode {
  if (v === null || v === undefined) return <span className="rounded bg-surface-overlay px-1 text-[11px] italic text-ink-faint">NULL</span>;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (s === "") return <span className="text-ink-faint" aria-label="empty text">""</span>;
  return s.length > MAX_CELL ? <span title={s}>{s.slice(0, MAX_CELL - 1)}…</span> : <>{s}</>;
}

export function PreviewTable({ relation, columns, rows }: { relation: string; columns: string[]; rows: unknown[][] }) {
  if (!rows.length) return <p className="text-xs text-ink-muted">{relation} has no rows.</p>;
  return (
    <div className="max-h-60 max-w-full overflow-auto rounded border border-surface-border" data-testid="schema-preview">
      <table className="w-full border-collapse text-left font-mono text-xs">
        <caption className="sr-only">First {rows.length} rows of {relation}</caption>
        <thead className="sticky top-0 bg-surface-overlay">
          <tr>{columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-surface-border px-2 py-1 font-semibold text-ink">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="odd:bg-surface-overlay/40">
              {r.map((v, j) => <td key={j} className="whitespace-nowrap px-2 py-0.5 text-ink"><Cell v={v} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
