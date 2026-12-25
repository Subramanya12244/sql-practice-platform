/**
 * Mismatch tab (SQL Debug Studio, lazy): why the last failed submit differs from the expected result, built by
 * lib/debug/resultMismatch.ts. Hints are revealed one level at a time by the learner (locate, explain, what to inspect, which
 * clause). The report never contains the reference SQL or hidden-data rows, so nothing here can show them.
 */
import { useMemo, useState } from "react";
import type { SubmitResult } from "../../../types";
import { buildMismatchReport, hintsUpTo } from "../../lib/debug/resultMismatch";
import { RelationTable, touchBtn } from "./panels";

export default function MismatchPanel({ submit, orderRequired }: { submit: SubmitResult; orderRequired?: boolean }) {
  const report = useMemo(() => buildMismatchReport({ result: submit, orderRequired }), [submit, orderRequired]);
  const [level, setLevel] = useState(0);
  const maxLevel = report.hints.reduce((m, h) => Math.max(m, h.level), 0);
  const shown = hintsUpTo(report, level);
  const sampleRel = (rows: unknown[][]) => ({ columns: (report.sample?.columns ?? []).map((name) => ({ name, type: null })), rows, rowCount: rows.length, exact: true, truncated: false });
  return (
    <div className="space-y-3 p-3" data-testid="debug-mismatch">
      <p className="text-sm text-ink">{report.summary}</p>
      {!report.hidden && (report.counts.yours !== null || report.counts.expected !== null) && (
        <p className="font-mono text-xs tabular-nums text-ink-muted">
          Your rows: {report.counts.yours ?? "?"} · expected: {report.counts.expected ?? "?"}
          {report.counts.missing !== null ? ` · missing: ${report.counts.missing}` : ""}{report.counts.extra !== null ? ` · extra: ${report.counts.extra}` : ""}
        </p>
      )}
      {shown.length > 0 && (
        <ol className="space-y-1.5" aria-label="Hints" aria-live="polite">
          {shown.map((h, i) => <li key={i} className="rounded border border-surface-border px-2 py-1.5 text-sm text-ink"><span className="mr-1 text-xs font-semibold text-ink-muted">Hint {h.level}.</span>{h.text}</li>)}
        </ol>
      )}
      {level < maxLevel
        ? <button type="button" className={touchBtn} onClick={() => setLevel((l) => l + 1)}>{level === 0 ? "Show the first hint" : `Show hint ${level + 1} of ${maxLevel}`}</button>
        : maxLevel > 0 && <p className="text-xs text-ink-muted">That is every hint. The reference query is never shown.</p>}
      {report.sample && level >= 1 && (
        <>
          {report.sample.missing.length > 0 && <section><h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Sample of expected rows you did not return</h4><RelationTable rel={sampleRel(report.sample.missing)} caption="Expected rows missing from your result" /></section>}
          {report.sample.extra.length > 0 && <section><h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Sample of rows you returned that were not expected</h4><RelationTable rel={sampleRel(report.sample.extra)} caption="Extra rows in your result" /></section>}
        </>
      )}
    </div>
  );
}
