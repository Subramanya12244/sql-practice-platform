/**
 * Small ledger pieces shared by the lab pages: inline code text, a result grid, a validation report, a verdict line, the lazy
 * editor and the lazy original visualizer. Ember is not used here: a pass is green plus a word and a glyph, a failure red plus a
 * word and a glyph (PHASE4B_DESIGN_SYSTEM.md rule 6).
 */
import { Fragment, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import type { ExecuteResult } from "../../../../types";
import type { Cell, ValidationReport } from "../../../lib/lab/contract";
import { explainError, type ErrorHelp } from "../../../lib/errorHelp";
import { Null, RowCount, SchemaEyebrow } from "../../ledger";
import { LedgerTable } from "../datasets/LedgerTable";

const CodeEditor = lazy(() => import("../../CodeEditor"));
// The shared original visualizer (components/VizView), as the other non-SQL-Practice pages use; the classic layer stays
// private to pages/QuestionPage (siteClassicArchitecture.test.ts).
const VizView = lazy(() => import("../../VizView").then((m) => ({ default: m.VizView })));

/** Text with `code` spans (the content uses backticks for column and table names). */
export function InlineText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => (p.startsWith("`") && p.endsWith("`") && p.length > 2 ? <code key={i} className="font-mono text-[0.92em] text-ink">{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

export function cellOf(v: unknown): ReactNode {
  if (v === null || v === undefined) return <Null />;
  if (v instanceof Date) return <span className="font-mono">{Number.isNaN(v.getTime()) ? String(v) : v.toISOString().slice(0, 10)}</span>;
  if (typeof v === "number" || typeof v === "bigint") return <span className="font-mono">{String(v)}</span>;
  if (typeof v === "object") return <span className="font-mono">{JSON.stringify(v)}</span>;
  return String(v);
}

/** A result set: ruled table plus the psql footer. */
export function ResultGrid({ columns, rows, total, caption, label, testId }: { columns: string[]; rows: unknown[][]; total?: number; caption: ReactNode; label: string; testId?: string }) {
  const shown = rows.slice(0, 200);
  const count = total ?? rows.length;
  return (
    <div data-testid={testId}>
      <LedgerTable fit caption={caption} label={label} columns={columns.map((c, i) => ({ key: `${i}:${c}`, label: c }))} rows={shown.map((r) => r.map(cellOf))} />
      <RowCount className="mt-1" count={count} />
      {count > shown.length && <p className="mt-1 text-xs text-ink-faint">The first {shown.length} rows are shown.</p>}
    </div>
  );
}

/** Pass or fail, as a word and a glyph with its colour. */
export function Verdict({ ok, children, testId }: { ok: boolean; children: ReactNode; testId?: string }) {
  return (
    <p data-testid={testId} data-ok={ok ? "true" : "false"} className={`font-mono text-sm ${ok ? "text-success" : "text-danger"}`}>
      <span aria-hidden>{ok ? "✓ " : "✗ "}</span>
      {children}
    </p>
  );
}

const samplesTable = (samples: Cell[][], label: string) => (
  <LedgerTable fit caption="Sample rows" label={label} columns={samples[0].map((_, i) => ({ key: String(i), label: `column ${i + 1}` }))} rows={samples.map((r) => r.map(cellOf))} />
);

/** A validator report: every check with its verdict, what was expected, what was found, and sample rows when there are any. */
export function ReportView({ report, title = "Checks", testId = "lab-report" }: { report: ValidationReport; title?: string; testId?: string }) {
  return (
    <div data-testid={testId} data-ok={report.ok ? "true" : "false"}>
      <SchemaEyebrow className="mb-1">{title}</SchemaEyebrow>
      <ul className="text-sm">
        {report.checks.map((c) => (
          <li key={c.id} data-check={c.id} data-ok={c.ok ? "true" : "false"} className="rule-row py-2">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className={`font-mono text-xs ${c.ok ? "text-success" : "text-danger"}`}><span aria-hidden>{c.ok ? "✓ " : "✗ "}</span>{c.ok ? "PASS" : "FAIL"}</span>
              <span className="font-medium text-ink">{c.label}</span>
            </p>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
              <dt className="font-mono text-ink-faint">expected</dt>
              <dd className="break-words font-mono text-ink-muted">{c.expected}</dd>
              <dt className="font-mono text-ink-faint">actual</dt>
              <dd className="break-words font-mono text-ink-muted">{c.actual}</dd>
            </dl>
            {c.samples && c.samples.length > 0 && <div className="mt-2">{samplesTable(c.samples, `Sample rows for ${c.label}`)}</div>}
          </li>
        ))}
      </ul>
      <RowCount className="mt-1" count={report.checks.length} noun="check" />
    </div>
  );
}

/** An error message plus the matching plain-language help (errorHelp.ts) when one is known. */
export function SqlErrorBox({ message, title = "ERROR" }: { message: string; title?: string }) {
  const help: ErrorHelp | null = explainError(message);
  return (
    <div role="alert" data-testid="lab-error" className="rule-heavy pt-3">
      <p className="font-mono text-sm text-danger">{title}: {message}</p>
      {help && (
        <div className="mt-2 text-sm" data-testid="lab-error-help">
          <p className="font-medium text-ink">{help.title}</p>
          <p className="mt-0.5 text-ink-muted"><InlineText text={help.fix} /></p>
        </div>
      )}
    </div>
  );
}

/** Monaco through the existing CodeEditor (lazy, falls back to a textarea when the CDN is unavailable). Client only. */
export function LabEditor(props: { value: string; onChange: (v: string) => void; onRun?: () => void; label: string; language: "sql" | "python"; height?: number }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const h = props.height ?? 220;
  const wait = <div style={{ height: h }} className="border border-surface-border p-3 text-sm text-ink-muted">Loading the editor...</div>;
  if (!mounted) return wait;
  return (
    <Suspense fallback={wait}>
      <CodeEditor value={props.value} onChange={props.onChange} onRun={props.onRun} label={props.label} language={props.language} height={h} />
    </Suspense>
  );
}

/** The original SQL visualizer for one query, on the same PGlite dataset. Opened on request only. */
export function LabVisualizer({ sql, pgId }: { sql: string; pgId: string }) {
  return (
    <Suspense fallback={<p className="text-sm text-ink-muted">Loading the visualizer...</p>}>
      <VizView sql={sql} dataset={pgId} />
    </Suspense>
  );
}

/** Display-run output: rows or the error with help. */
export function RunOutput({ result, testId = "lab-run-result" }: { result: ExecuteResult; testId?: string }) {
  if (!result.success) return <SqlErrorBox message={result.message ?? "The query failed."} />;
  return <ResultGrid testId={testId} columns={result.columns} rows={result.rows} total={result.row_count ?? result.rows.length} caption={`Your result${result.execution_time_ms != null ? `, ${result.execution_time_ms} ms` : ""}`} label="Your query result" />;
}
