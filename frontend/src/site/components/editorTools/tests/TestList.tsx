/**
 * The Tests panel's summary bar and result list. Status is always icon + text (never colour alone); a row with details expands in
 * place (button with aria-expanded). Hidden tests render their name and status only, whatever the case carries, so a hidden test's
 * source, values or message can never reach the screen through this list.
 */
import { useId, useState } from "react";
import { Bug, ChevronDown, ChevronRight, CircleCheck, CircleMinus, CircleX, TriangleAlert } from "lucide-react";
import type { TestCase, TestRun, TestStatus } from "../../../lib/testExplorer/types";
import { tally } from "../../../lib/testExplorer/types";
import { ValueCell } from "./cells";

export const quietBtn = "inline-flex min-h-[36px] items-center gap-1.5 rounded-control px-2.5 text-xs font-medium text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50 [@media(pointer:coarse)]:min-h-[44px]";

const STATUS: Record<TestStatus, { text: string; Icon: typeof CircleCheck; cls: string }> = {
  passed: { text: "Passed", Icon: CircleCheck, cls: "text-success" },
  failed: { text: "Failed", Icon: CircleX, cls: "text-danger" },
  error: { text: "Error", Icon: TriangleAlert, cls: "text-warn" },
  notRun: { text: "Not run", Icon: CircleMinus, cls: "text-ink-faint" },
};

export const msText = (ms: number | undefined) => (ms === undefined ? "" : ms < 1 ? "<1 ms" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`);

/** "3 passed, 1 failed · 42 ms" (plus not run), read out politely when it changes. */
export function summaryText(run: TestRun): string {
  const t = tally(run.cases);
  const parts = [`${t.passed} passed`, `${t.failed} failed`];
  if (t.notRun) parts.push(`${t.notRun} not run`);
  return `${parts.join(", ")}${run.durationMs !== undefined ? ` · ${msText(run.durationMs)}` : ""}`;
}

export function SummaryBar({ run, busy }: { run: TestRun | null; busy: string | null }) {
  const t = run ? tally(run.cases) : null;
  return (
    <div className="flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-1 text-xs" data-testid="tests-summary">
      <p role="status" aria-live="polite" className="tabular-nums text-ink">
        {busy ?? (run ? summaryText(run) : "No results yet.")}
      </p>
      {t && !busy && (
        <span aria-hidden="true" className="flex items-center gap-2 tabular-nums">
          <span className="inline-flex items-center gap-1 text-success"><CircleCheck className="h-3.5 w-3.5" />{t.passed}</span>
          <span className="inline-flex items-center gap-1 text-danger"><CircleX className="h-3.5 w-3.5" />{t.failed}</span>
        </span>
      )}
    </div>
  );
}

function hasDetails(c: TestCase): boolean {
  if (c.hidden) return Boolean(c.message) && c.id === "sql:hidden"; // the SQL hidden check's guidance carries no values
  return Boolean(c.message || c.expected !== undefined || c.actual !== undefined || c.notes?.length || c.diff);
}

function DiffSample({ diff }: { diff: NonNullable<TestCase["diff"]> }) {
  const block = (title: string, rows: unknown[][], total: number) => (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {title} <span className="tabular-nums">({total})</span>{rows.length < total ? <span className="font-normal normal-case"> · first {rows.length} shown</span> : null}
      </p>
      {rows.length === 0 ? <p className="text-xs text-ink-muted">None.</p> : (
        <div className="max-w-full overflow-x-auto rounded border border-surface-border">
          <table className="w-full border-collapse text-left font-mono text-[11px]">
            <caption className="sr-only">{title}</caption>
            <thead className="bg-surface-overlay"><tr>{diff.columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 font-semibold text-ink">{c}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i} className="border-t border-surface-border/60">{diff.columns.map((_, j) => <td key={j} className="whitespace-nowrap px-2 py-0.5 text-ink"><ValueCell v={r[j]} /></td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
  return (
    <div className="grid gap-2">
      {block("Missing from your result", diff.missing, diff.missingCount)}
      {block("Extra in your result", diff.extra, diff.extraCount)}
    </div>
  );
}

function TestRow({ c, onDebug }: { c: TestCase; onDebug?: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const s = STATUS[c.status];
  const details = hasDetails(c);
  const canDebug = Boolean(onDebug) && !c.hidden && (c.status === "failed" || c.status === "error") && c.id.startsWith("sql:");
  const name = <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink" title={c.name}>{c.name}</span>;
  return (
    <li className="border-b border-surface-border/60 last:border-b-0" data-testid="test-case" data-status={c.status}>
      <div className="flex min-h-[36px] items-center gap-2 px-2 [@media(pointer:coarse)]:min-h-[44px]">
        <s.Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${s.cls}`} />
        <span className={`w-14 shrink-0 text-[11px] font-semibold ${s.cls}`}>{s.text}</span>
        {details ? (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
            className="flex min-h-[32px] min-w-0 flex-1 items-center gap-1 rounded-control text-left focus-visible:outline-2">
            {open ? <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-ink-faint" /> : <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-ink-faint" />}
            {name}
            <span className="sr-only">{open ? "(hide details)" : "(show details)"}</span>
          </button>
        ) : name}
        {(c.count ?? 1) <= 1 && c.durationMs !== undefined && <span className="shrink-0 text-[11px] tabular-nums text-ink-faint">{msText(c.durationMs)}</span>}
      </div>
      {details && open && (
        <div id={id} className="grid gap-2 px-2 pb-2 pl-8 text-xs">
          {c.message && <p className="whitespace-pre-wrap break-words text-ink">{c.message}</p>}
          {!c.hidden && (c.expected !== undefined || c.actual !== undefined) && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 font-mono text-[11px]">
              {c.expected !== undefined && <><dt className="text-ink-faint">Expected</dt><dd className="break-all text-ink">{c.expected}</dd></>}
              {c.actual !== undefined && <><dt className="text-ink-faint">Got</dt><dd className="break-all text-ink">{c.actual}</dd></>}
            </dl>
          )}
          {!c.hidden && c.notes?.length ? <ul className="list-disc pl-4 text-ink-muted">{c.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}
          {!c.hidden && c.diff && <DiffSample diff={c.diff} />}
          {canDebug && <button type="button" className={`${quietBtn} justify-self-start`} onClick={onDebug}><Bug aria-hidden="true" className="h-3.5 w-3.5" />Debug this</button>}
        </div>
      )}
    </li>
  );
}

/** The results, in run order. `onDebug` (the host's debug action) adds "Debug this" to failed SQL checks. */
export function TestList({ run, onDebug }: { run: TestRun; onDebug?: () => void }) {
  if (run.cases.length === 0) return null;
  return (
    <ul aria-label="Test results" className="rounded border border-surface-border" data-testid="test-list">
      {run.cases.map((c) => <TestRow key={c.id} c={c} onDebug={onDebug} />)}
    </ul>
  );
}
