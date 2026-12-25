import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import type { ExecuteResult, ResultTab, SubmitResult } from "../types";
import { useToast } from "./Toast";
import { applyResultView, nextSort, type ResultView } from "../utils/resultView";
import { Null, RowCount, SchemaEyebrow } from "../site/components/ledger";
import { columnGlyph, verdictText } from "../site/components/practice-motion/logic";
import { explainError, type ErrorContext } from "../site/lib/errorHelp";
import { onTabListKeyDown } from "../site/lib/rovingTabs";

// "Where it first went wrong" and "Fix it" (audit F1, F4) load on first use, in their own chunk.
const ClauseLine = lazy(() => import("../site/components/ResultExtras").then((m) => ({ default: m.ClauseLine })));
const ErrorFixLine = lazy(() => import("../site/components/ResultExtras").then((m) => ({ default: m.ErrorFixLine })));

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
  /** The active result came from other SQL than the editor now holds (Redesign 1): show a one-line note with "Run again". */
  stale?: boolean;
  onRerun?: () => void;
  /** Put a corrected query in the editor ("Fix it" under an SQL error). Never runs or submits it. */
  onApplyFix?: (sql: string) => void;
}

/** Heading of a failed run's message box, by `error_type`. */
function errorLabel(type: string | null | undefined): string {
  switch (type) {
    case "TIMEOUT": return "Timeout";
    case "FORBIDDEN": return "Not permitted";
    case "STOPPED": return "Stopped";
    case "STARTUP": return "Database not started";
    case "CRASHED": return "Database stopped";
    case "CLIENT": return "Could not finish";
    default: return "SQL Error";
  }
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** What the polite live region says about a finished run or submit (AC-A): "N rows, M columns, T ms", the error, or the verdict. */
export function resultAnnouncement(result: ExecuteResult | null, submitResult: SubmitResult | null | undefined): string {
  const parts: string[] = [];
  if (submitResult) parts.push(`${verdictText(submitResult).text}. ${submitResult.message}`.trim());
  if (result?.success) {
    const n = result.row_count ?? result.rows.length;
    parts.push(`${plural(n, "row", "rows")}, ${plural(result.columns.length, "column", "columns")}${result.execution_time_ms != null ? `, ${result.execution_time_ms} ms` : ""}${result.truncated ? ", truncated" : ""}`);
  } else if (result) {
    parts.push(`${errorLabel(result.error_type)}: ${result.message ?? "the query failed"}`);
  }
  return parts.join(" ");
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
  onApplyFix,
}: {
  result: ExecuteResult | null;
  submitResult?: SubmitResult | null;
  loading?: boolean;
  sql?: string;
  hintCatalog?: ErrorContext["catalog"];
  onApplyFix?: (sql: string) => void;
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

      {submitResult && !result && (
        <p className="mb-2 text-xs text-ink-muted">Run the query to see its rows.</p>
      )}

      {submitResult && (() => {
        const v = verdictText(submitResult);
        const ok = submitResult.correct;
        // The grader's result-derived reasons (optional `diagnosis`): shown as their own list. Their messages also lead `feedback`
        // (on hidden data with a prefix), so those lines are not repeated below.
        const diagnosis = !ok ? submitResult.diagnosis ?? [] : [];
        const said = new Set(diagnosis.flatMap((d) => [d.message, `On the hidden test data: ${d.message}`]));
        const rest = (submitResult.feedback ?? []).filter((f) => !said.has(f));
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
                  {submitResult.your_row_count != null && `${submitResult.your_row_count}${submitResult.rows_truncated ? "+" : ""} rows`}
                  {submitResult.expected_row_count != null && ` (exp ${submitResult.expected_row_count})`}
                </span>
              )}
            </div>
            {diagnosis.length > 0 && (
              <div className="mt-2" data-testid="verdict-diagnosis">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{submitResult.hidden_failed ? "Why the rows differ on the hidden data" : "Why the rows differ"}</p>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-ink">
                  {diagnosis.map((d, i) => (
                    <li key={`${d.kind}-${i}`} data-kind={d.kind}>{d.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {diagnosis.length > 0 && (
              <Suspense fallback={null}>
                <ClauseLine sql={sql} submitResult={submitResult} />
              </Suspense>
            )}
            {rest.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-ink">
                {rest.map((f) => (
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
          {/* No "(0 rows)" here: nothing has run yet. */}
          <p>Run a query to see results here.</p>
        </div>
      )}

      {result && !result.success && (
        <div className="animate-fade-in border-l-2 border-danger bg-danger-dim px-3 py-3 text-sm text-danger">
          <div className="mb-1 flex items-center gap-2 font-medium">
            <XCircle className="h-4 w-4" aria-hidden />
            {errorLabel(result.error_type)}
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs text-ink">
            {result.message}
          </pre>
          <ErrorHint message={result.error_type === "SQL_ERROR" ? result.message : null} sql={sql} catalog={hintCatalog} />
          {result.error_type === "SQL_ERROR" && (
            <Suspense fallback={null}>
              <ErrorFixLine message={result.message} sql={sql} catalog={hintCatalog} position={result.error_position} onApply={onApplyFix} />
            </Suspense>
          )}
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
  stale = false,
  onRerun,
  onApplyFix,
}: Props) {
  const active = tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;
  const activeResult = active?.result ?? null;
  const activeSubmit = active?.submitResult ?? submitResult;

  // AC-A: one always-present polite live region. It speaks when a result arrives (not for what was already on screen at mount);
  // a repeat of the same words gets a trailing no-break space so it is still announced.
  const [said, setSaid] = useState("");
  const mounted = useRef(false);
  const words = loading ? "" : resultAnnouncement(activeResult, activeSubmit);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (!words) return;
    setSaid((prev) => (prev === words ? `${words}\u00a0` : words));
  }, [words, activeResult, activeSubmit]);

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
            // AC-B: tablist with a roving tabindex. Left/Right/Home/End move between results; Delete closes one (the x is for the mouse).
            <div
              role="tablist"
              aria-label="Result tabs"
              className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
              onKeyDown={(e) => onTabListKeyDown(e, tabs.map((t) => t.id), active?.id ?? null, onSelectTab, tabs.length > 1 ? onCloseTab : undefined)}
            >
              {tabs.map((tab) => {
                const isActive = tab.id === (active?.id ?? "");
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`result-tab-${tab.id}`}
                    data-tab-id={tab.id}
                    aria-selected={isActive}
                    aria-controls="result-tabpanel"
                    aria-keyshortcuts={tabs.length > 1 ? "Delete" : undefined}
                    tabIndex={isActive ? 0 : -1}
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
                        aria-hidden
                        className="rounded p-0.5 text-ink-faint hover:bg-surface-border hover:text-ink"
                        title="Close tab (Delete)"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCloseTab(tab.id);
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

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="results-live">{said}</div>

      {!collapsed && (
        <div
          className="min-h-0 flex-1 overflow-auto p-3"
          id="result-tabpanel"
          {...(active && tabs.length > 0 ? { role: "tabpanel", "aria-labelledby": `result-tab-${active.id}` } : {})}
        >
          {stale && !loading && active && (
            <div className="mb-2 flex flex-wrap items-center gap-2 border-l-2 border-warn bg-surface-overlay px-2 py-1 text-xs text-ink" data-testid="stale-result">
              <span>From an earlier version of your query.</span>
              {onRerun && (
                <button type="button" className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline" onClick={onRerun}>
                  <RotateCcw className="h-3 w-3" aria-hidden /> Run again
                </button>
              )}
            </div>
          )}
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
            // A fix rewrites the whole editor text, so only for a full run of exactly the text the editor holds.
            onApplyFix={onApplyFix && !stale && active?.scope === "all" ? onApplyFix : undefined}
          />
        </div>
      )}
    </div>
  );
}
