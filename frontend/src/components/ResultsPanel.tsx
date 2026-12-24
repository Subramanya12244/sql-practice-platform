import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  X,
  XCircle,
} from "lucide-react";
import type { ExecuteResult, ResultTab, SubmitResult } from "../types";
import { useToast } from "./Toast";
import { applyResultView, nextSort, type ResultView } from "../utils/resultView";
import { Null, RowCount, SchemaEyebrow } from "../site/components/ledger";
import { columnGlyph, verdictText } from "../site/components/practice-motion/logic";
import { explainError, type ErrorContext } from "../site/lib/errorHelp";

interface Props {
  tabs: ResultTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  submitResult?: SubmitResult | null;
  loading?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  /** Tables and columns that exist: lets the hint under an SQL error name the likely fix ("Did you mean `product_id`?"). */
  hintCatalog?: ErrorContext["catalog"];
}

function cellDisplay(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const NUMERIC = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;
/** A column is numeric when every non-null value is a number or a numeric string (Postgres returns numeric and bigint as text). */
function numericColumns(columns: string[], rows: unknown[][]): boolean[] {
  return columns.map((_, ci) => {
    let seen = false;
    for (const r of rows) {
      const v = r[ci];
      if (v === null || v === undefined) continue;
      seen = true;
      if (typeof v === "number" || typeof v === "bigint") continue;
      if (typeof v === "string" && NUMERIC.test(v)) continue;
      return false;
    }
    return seen;
  });
}

function ResultBody({
  result,
  submitResult,
  loading,
  sql,
  hintCatalog,
}: {
  result: ExecuteResult | null;
  submitResult?: SubmitResult | null;
  loading?: boolean;
  sql?: string;
  hintCatalog?: ErrorContext["catalog"];
}) {
  const toast = useToast();
  const [copiedCell, setCopiedCell] = useState<string | null>(null);
  const [view, setView] = useState<ResultView>({ sortCol: null, dir: "asc", filter: "" });
  const rows = useMemo(() => (result?.success ? applyResultView(result.rows, view) : []), [result, view]);
  // Numbers line up on the right (tabular digits), the usual way to read a column of figures; text stays left.
  const numeric = useMemo(() => (result?.success ? numericColumns(result.columns, result.rows) : []), [result]);

  const csv = useMemo(() => {
    if (!result?.success || !result.columns.length) return "";
    const header = result.columns.join(",");
    const body = rows
      .map((row) =>
        row
          .map((c) => {
            const s = cellDisplay(c);
            if (s.includes(",") || s.includes('"') || s.includes("\n")) {
              return `"${s.replace(/"/g, '""')}"`;
            }
            return s;
          })
          .join(","),
      )
      .join("\n");
    return `${header}\n${body}`;
  }, [result, rows]);

  const copyAll = async () => {
    if (!csv) return;
    await navigator.clipboard.writeText(csv);
    toast.push("Results copied", "info");
  };

  const exportCsv = () => {
    if (!csv) return;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "query-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    if (!result?.success) return;
    const objects = rows.map((row) => Object.fromEntries(result.columns.map((c, i) => [c, row[i] ?? null])));
    const blob = new Blob([JSON.stringify(objects, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "query-results.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCell = async (value: unknown, key: string) => {
    await navigator.clipboard.writeText(cellDisplay(value));
    setCopiedCell(key);
    setTimeout(() => setCopiedCell(null), 800);
  };

  return (
    <>
      {result?.success && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 font-mono text-xs text-ink-muted">
            {`${result.execution_time_ms ?? "—"} ms`}
            {result.truncated && <span className="text-warn">(truncated)</span>}
            {(view.filter || view.sortCol !== null) && <span className="text-ink-faint">· showing {rows.length}</span>}
          </span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {result.rows.length > 1 && (
              <input
                value={view.filter}
                onChange={(e) => setView((v) => ({ ...v, filter: e.target.value }))}
                placeholder="Filter rows…"
                aria-label="Filter result rows"
                className="w-36 border border-[color:var(--color-border-strong)] bg-surface px-2 py-1 text-xs text-ink outline-none focus:border-ink"
              />
            )}
            <button type="button" className="btn-secondary" onClick={copyAll}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button type="button" className="btn-secondary" onClick={exportJson} title="Download the rows shown as JSON">
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>
        </div>
      )}

      {loading && (
        <div className="space-y-2" role="status" aria-label="Running the query">
          <p className="font-mono text-xs text-ink-muted">running…</p>
          <div className="h-40 bg-surface-overlay" />
        </div>
      )}

      {submitResult && (() => {
        const v = verdictText(submitResult);
        const ok = submitResult.correct;
        return (
          <div className={`mb-3 border-l-2 py-1 pl-3 text-sm ${ok ? "border-success" : "border-danger"}`} data-testid="verdict">
            <p className="pm-verdict" data-kind={v.kind}>
              {ok ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
              <span>{v.text}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink">{submitResult.message}</p>
              {(submitResult.execution_time_ms != null || submitResult.your_row_count != null) && (
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {submitResult.execution_time_ms != null && `${submitResult.execution_time_ms} ms`}
                  {submitResult.execution_time_ms != null && submitResult.your_row_count != null && " · "}
                  {submitResult.your_row_count != null && `${submitResult.your_row_count} rows`}
                  {submitResult.expected_row_count != null && ` (exp ${submitResult.expected_row_count})`}
                </span>
              )}
            </div>
            {submitResult.feedback?.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-ink">
                {submitResult.feedback.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            {submitResult.level_changed && submitResult.suggested_difficulty && (
              <p className="mt-2 text-warn">
                Difficulty updated → {submitResult.suggested_difficulty}
              </p>
            )}
          </div>
        );
      })()}

      {!loading && !result && !submitResult && (
        <div className="flex h-full flex-col items-center justify-center gap-1 text-sm text-ink-faint">
          <p>Run a query to see results here.</p>
          <RowCount count={0} />
        </div>
      )}

      {result && !result.success && (
        <div className="animate-fade-in border-l-2 border-danger bg-danger-dim px-3 py-3 text-sm text-danger">
          <div className="mb-1 flex items-center gap-2 font-medium">
            <XCircle className="h-4 w-4" />
            {result.error_type === "TIMEOUT"
              ? "Timeout"
              : result.error_type === "FORBIDDEN"
                ? "Not permitted"
                : "SQL Error"}
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-ink">
            {result.message}
          </pre>
          <ErrorHint message={result.error_type === "SQL_ERROR" ? result.message : null} sql={sql} catalog={hintCatalog} />
        </div>
      )}

      {result?.success && (
        <>
          <p className="mb-2 text-xs text-ink-muted">{result.message}</p>
          <div key={`${result.execution_time_ms}-${result.row_count}-${result.columns.join(",")}`} tabIndex={0} aria-label="Query result rows" className="animate-fade-in overflow-auto border-y border-[color:var(--color-border-strong)]">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-surface-overlay">
                <tr>
                  <th className="border-b border-surface-border px-2 py-1.5 font-mono text-[11px] text-ink-faint">
                    #
                  </th>
                  {result.columns.map((col, ci) => {
                    const t = columnGlyph(result.rows, ci);
                    return (
                    <th
                      key={`${col}-${ci}`}
                      aria-sort={view.sortCol === ci ? (view.dir === "asc" ? "ascending" : "descending") : "none"}
                      className={`border-b border-[color:var(--color-border-strong)] px-3 py-1.5 font-mono text-xs font-semibold text-ink ${numeric[ci] ? "text-right" : ""}`}
                    >
                      <button type="button" className="inline-flex items-center gap-1.5 hover:underline" onClick={() => setView((v) => nextSort(v, ci))} title={t.type ? `Sort by this column (${t.type})` : "Sort by this column"}>
                        {t.glyph && <span aria-hidden className="font-normal text-ink-faint">{t.glyph}</span>}
                        {col}
                        {view.sortCol === ci && (view.dir === "asc" ? <ChevronUp className="h-3 w-3" aria-hidden /> : <ChevronDown className="h-3 w-3" aria-hidden />)}
                      </button>
                    </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr
                    key={ri}
                    className="hover:bg-surface-overlay/60"
                  >
                    <td className="border-b border-surface-border px-2 py-1 font-mono text-[11px] text-ink-faint">
                      {ri + 1}
                    </td>
                    {row.map((cell, ci) => {
                      const key = `${ri}-${ci}`;
                      const isNull = cell === null || cell === undefined;
                      return (
                        <td
                          key={key}
                          className={`cursor-pointer border-b border-surface-border px-3 py-1 font-mono text-xs ${
                            isNull ? "text-ink-faint" : "text-ink"
                          } ${numeric[ci] ? "text-right tabular-nums" : ""} ${copiedCell === key ? "bg-hover/10" : ""}`}
                          title="Click to copy"
                          onClick={() => void copyCell(cell, key)}
                        >
                          {isNull ? <Null /> : cellDisplay(cell)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={result.columns.length + 1}
                      className="px-3 py-6 text-center text-ink-faint"
                    >
                      {result.rows.length ? "No rows match the filter." : "No rows returned."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <RowCount count={rows.length} className="mt-2" />
        </>
      )}
    </>
  );
}

/** The learner hint under a failed run's raw PostgreSQL message (lib/errorHelp.ts). Nothing when the error is not one it knows. */
function ErrorHint({ message, sql, catalog }: { message?: string | null; sql?: string; catalog?: ErrorContext["catalog"] }) {
  const help = useMemo(() => explainError(message, { sql, catalog }), [message, sql, catalog]);
  if (!help) return null;
  return (
    <p className="mt-2 text-sm text-ink" data-testid="sql-error-hint">
      <strong>{help.title}.</strong> {help.fix.replace(/`/g, "")}
    </p>
  );
}

export function ResultsPanel({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  submitResult = null,
  loading,
  collapsed = false,
  onToggleCollapse,
  hintCatalog,
}: Props) {
  const active = tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;
  const activeResult = active?.result ?? null;
  const activeSubmit = active?.submitResult ?? submitResult;

  const summary =
    activeResult?.success
      ? `${activeResult.row_count ?? 0} rows`
      : activeSubmit
        ? activeSubmit.correct
          ? "Correct"
          : "Incorrect"
        : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border bg-surface-overlay/30 px-2 py-1.5 sm:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <SchemaEyebrow as="h3" className="shrink-0">Results</SchemaEyebrow>
          {tabs.length > 0 && (
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => {
                const isActive = tab.id === (active?.id ?? "");
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`group flex max-w-[160px] items-center gap-1 px-2 py-1 text-xs transition ${
                      isActive
                        ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]"
                        : "text-ink-muted hover:bg-surface-overlay hover:text-ink"
                    }`}
                    title={tab.sql.slice(0, 120)}
                  >
                    <span className="truncate">{tab.title}</span>
                    {tabs.length > 1 && (
                      <span
                        role="button"
                        tabIndex={0}
                        className="rounded p-0.5 text-ink-faint hover:bg-surface-border hover:text-ink"
                        title="Close tab"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseTab(tab.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            e.stopPropagation();
                            onCloseTab(tab.id);
                          }
                        }}
                      >
                        <X className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {collapsed && summary && (
            <span
              className={`truncate text-xs ${
                activeSubmit && !activeSubmit.correct ? "text-danger" : "text-ink-muted"
              }`}
            >
              {summary}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleCollapse && (
            <button
              type="button"
              className="btn-ghost px-2"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand results" : "Minimize results"}
              aria-label={collapsed ? "Expand results" : "Minimize results"}
            >
              {collapsed ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">
                {collapsed ? "Expand" : "Minimize"}
              </span>
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {active && (active.sql || active.scope === "selection") && !loading && (
            <p className="mb-2 truncate font-mono text-[11px] text-ink-faint" title={active.sql}>
              {active.scope === "selection" ? "Selection · " : "Full · "}
              {active.sql.replace(/\s+/g, " ").slice(0, 140) || "(empty)"}
            </p>
          )}
          <ResultBody
            result={activeResult}
            submitResult={activeSubmit}
            loading={loading}
            sql={active?.sql}
            hintCatalog={hintCatalog}
          />
        </div>
      )}
    </div>
  );
}
