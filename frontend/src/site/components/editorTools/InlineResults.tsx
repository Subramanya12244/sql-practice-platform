/**
 * Compact result strip under the editor (docs/editor-debug/briefs/E8_TESTS.md §Inline results): row count (exact total or preview),
 * duration, column chips with types, the first rows in a small table (NULL as a muted chip), Copy (TSV) and Export CSV of the
 * preview rows, and "Open full results". The strip reserves its height, so nothing below it jumps when a result arrives, and it
 * scrolls sideways inside itself on a narrow screen. Rendering is bounded: PREVIEW rows, MAX_COLS columns.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Maximize2, TriangleAlert } from "lucide-react";
import { toCsv, toTsv } from "../../lib/testExplorer/tableExport";
import { NullChip, ValueCell } from "./tests/cells";

export interface InlineResultsProps {
  columns: { name: string; type?: string | null }[];
  rows: unknown[][];
  /** Exact total when known (rows may be a bounded preview). */
  rowCount: number | null;
  elapsedMs?: number;
  error?: string | null;
  /** Open the full results panel. */
  onExpand?: () => void;
  /** A run is in progress (the previous result stays visible, dimmed). */
  loading?: boolean;
  /** Rows shown in the strip (default 5, at most 20). */
  previewRows?: number;
  /** File name stem for Export CSV (default "results-preview"). */
  fileName?: string;
}

export const MAX_COLS = 50;
const ERROR_MAX = 240;

const smallBtn = "inline-flex min-h-[32px] items-center gap-1 rounded-control px-2 text-xs font-medium text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50 [@media(pointer:coarse)]:min-h-[44px]";

/** "1,204 rows" when exact, "at least 200 rows (preview)" when the total is unknown. */
export function rowCountText(rowCount: number | null, shown: number): string {
  if (rowCount === null) return `at least ${shown.toLocaleString()} row${shown === 1 ? "" : "s"} (preview)`;
  return `${rowCount.toLocaleString()} row${rowCount === 1 ? "" : "s"}`;
}

/** The first line of an error message, bounded (the full text is in the title). */
export function firstErrorLine(error: string): string {
  const line = error.trim().split("\n")[0] ?? "";
  return line.length > ERROR_MAX ? `${line.slice(0, ERROR_MAX - 1)}…` : line;
}

export default function InlineResults({ columns, rows, rowCount, elapsedMs, error, onExpand, loading = false, previewRows = 5, fileName = "results-preview" }: InlineResultsProps) {
  const limit = Math.max(1, Math.min(20, previewRows));
  const preview = rows.slice(0, limit);
  const cols = columns.slice(0, MAX_COLS);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const hasResult = !error && columns.length > 0;
  const names = columns.map((c) => c.name);

  async function copy() {
    const text = toTsv(names, preview);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setNotice(`Copied ${preview.length} row${preview.length === 1 ? "" : "s"} as tab-separated text.`);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setNotice("Copy failed: the browser did not allow access to the clipboard.");
    }
  }

  function exportCsv() {
    const blob = new Blob([toCsv(names, preview)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setNotice(`Exported ${preview.length} preview row${preview.length === 1 ? "" : "s"} as CSV.`);
  }

  let status: string;
  if (loading) status = "Running…";
  else if (error) status = "The query failed.";
  else if (!hasResult) status = rowCount === 0 || (rows.length === 0 && rowCount !== null) ? "No rows." : "No results yet.";
  else status = `${rowCountText(rowCount, rows.length)}${elapsedMs !== undefined ? ` · ${elapsedMs < 1000 ? `${Math.round(elapsedMs)} ms` : `${(elapsedMs / 1000).toFixed(2)} s`}` : ""}${rowCount !== null && rowCount > preview.length && preview.length > 0 ? ` · first ${preview.length} shown` : ""}`;

  return (
    <section aria-label="Result preview" aria-busy={loading || undefined} data-testid="inline-results"
      className="flex h-[12.5rem] min-w-0 max-w-full flex-col overflow-hidden rounded border border-surface-border bg-surface-raised text-xs">
      <div className="flex min-h-[36px] flex-wrap items-center gap-x-2 gap-y-1 border-b border-surface-border px-2 py-1">
        <p role="status" aria-live="polite" className="min-w-0 flex-1 truncate tabular-nums text-ink" data-testid="inline-results-status">{status}</p>
        {hasResult && preview.length > 0 && (
          <>
            <button type="button" className={smallBtn} onClick={() => void copy()} aria-label={`Copy ${preview.length} preview rows as tab-separated text`}>
              {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}Copy
            </button>
            <button type="button" className={smallBtn} onClick={exportCsv} aria-label={`Export ${preview.length} preview rows as CSV`}>
              <Download aria-hidden="true" className="h-3.5 w-3.5" />CSV
            </button>
          </>
        )}
        {onExpand && (hasResult || error) && (
          <button type="button" className={smallBtn} onClick={onExpand}><Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />Open full results</button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{notice}</p>

      {/* Focusable so keyboard users can scroll the preview sideways (axe: scrollable-region-focusable). */}
      <div tabIndex={0} role="region" aria-label="Preview rows" className={`min-h-0 flex-1 overflow-auto focus-visible:outline-2 ${loading ? "opacity-60 motion-safe:transition-opacity" : ""}`}>
        {error ? (
          <div className="flex items-start gap-2 p-2 text-danger" data-testid="inline-results-error">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="min-w-0 break-words font-mono text-[11px]" title={error.length > 2000 ? `${error.slice(0, 2000)}…` : error}>{firstErrorLine(error)}</p>
          </div>
        ) : !hasResult ? (
          <p className="p-2 text-ink-muted">{loading ? "Waiting for the result." : "Run a query to see the first rows here."}</p>
        ) : (
          <>
            <ul aria-label="Columns" className="flex gap-1 overflow-x-auto whitespace-nowrap px-2 py-1">
              {cols.map((c, i) => (
                <li key={i} className="inline-flex items-baseline gap-1 rounded-sm border border-surface-border px-1.5 py-0.5">
                  <span className="font-mono text-ink">{c.name}</span>
                  {c.type && <span className="text-[10px] text-ink-faint">{c.type}</span>}
                </li>
              ))}
              {columns.length > MAX_COLS && <li className="px-1 py-0.5 text-ink-faint">+{columns.length - MAX_COLS} more</li>}
            </ul>
            {preview.length === 0 ? <p className="px-2 py-1 text-ink-muted">The query returned no rows.</p> : (
              <table className="w-max min-w-full border-collapse text-left font-mono text-[11px]" data-testid="inline-results-table">
                <caption className="sr-only">First {preview.length} rows of the result</caption>
                <thead className="sticky top-0 bg-surface-overlay">
                  <tr>{cols.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-2 py-0.5 font-semibold text-ink">{c.name}</th>)}</tr>
                </thead>
                <tbody>
                  {preview.map((r, i) => (
                    <tr key={i} className="border-t border-surface-border/60">
                      {cols.map((_, j) => <td key={j} className="max-w-[16rem] truncate whitespace-nowrap px-2 py-0.5 text-ink">{r[j] === null || r[j] === undefined ? <NullChip /> : <ValueCell v={r[j]} />}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </section>
  );
}
