/**
 * The real output of a finished stage (StageResult.output, typed by the pipeline facade): rows read, the Validate rules with their
 * counts and samples, the transformed rows, what Load inserted and which constraints it hit, and the learner's analysis result with
 * the reconciliation figures. Nothing here decides success; that is StageResult.status, rendered by StageList.
 */
import type { StageResult } from "../../../lib/lab/contract";
import type { AnalyseOutput, ExtractOutput, LoadOutput, TransformOutput, ValidateOutput } from "../../../lib/lab/pipeline";
import { LedgerTable } from "../datasets/LedgerTable";
import { RowCount } from "../../ledger";
import { ResultGrid, cellOf } from "../shared/LabUi";
import { StageSection } from "./StageList";

const PREVIEW = 10;

export function StageDetail({ r, notes }: { r: StageResult; notes: string[] }) {
  if (!r.output || (r.status !== "passed" && r.status !== "failed")) return null;
  switch (r.stage) {
    case "extract": {
      const o = r.output as ExtractOutput;
      return (
        <StageSection title="Rows read">
          <ResultGrid columns={o.columns} rows={o.rows.slice(0, PREVIEW)} total={o.rows.length} caption={`${o.source.name}: the first ${Math.min(PREVIEW, o.rows.length)} raw rows`} label={`Raw rows of ${o.source.name}`} />
        </StageSection>
      );
    }
    case "validate": {
      const o = r.output as ValidateOutput;
      return (
        <StageSection title="Rules">
          <LedgerTable
            fit
            caption={`${o.accepted.rows.length} rows passed on, ${o.rejected.length} quarantined`}
            label="Validation rules"
            columns={[{ key: "rule", label: "rule" }, { key: "column", label: "column" }, { key: "rows", label: "rows", numeric: true }, { key: "action", label: "action" }]}
            rows={o.rules.map((f) => [f.label, <span key="c" className="font-mono">{f.column}</span>, f.count, f.count === 0 ? "none" : f.rejects ? "quarantined" : "passed on for repair"])}
          />
          <RowCount className="mt-1" count={o.rules.length} noun="rule" />
          {o.rejected.length > 0 && (
            <div className="mt-3">
              <LedgerTable
                fit
                caption="Quarantined rows (first 10) and the first reason"
                label="Quarantined rows"
                columns={[{ key: "row", label: "row", numeric: true }, { key: "reason", label: "reason", wrap: true }, ...o.columns.map((c) => ({ key: `c-${c}`, label: c }))]}
                rows={o.rejected.slice(0, PREVIEW).map((x) => [x.row + 1, x.reason, ...x.values.map(cellOf)])}
              />
              <RowCount className="mt-1" count={o.rejected.length} />
            </div>
          )}
          <ul className="mt-3 max-w-3xl list-disc space-y-1 pl-5 text-sm text-ink-muted">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </StageSection>
      );
    }
    case "transform": {
      const o = r.output as TransformOutput;
      return (
        <StageSection title="Transformed rows">
          <ResultGrid columns={o.columns} rows={o.rows.slice(0, PREVIEW)} total={o.rows.length} caption={`${o.lang === "sql" ? "SQL" : "Python"} output from ${o.inputRows} input rows (first ${Math.min(PREVIEW, o.rows.length)})`} label="Transformed rows" />
          {o.stdout && <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap border border-surface-border p-2 font-mono text-xs text-ink-muted">{o.stdout}</pre>}
        </StageSection>
      );
    }
    case "load": {
      const o = r.output as LoadOutput;
      return (
        <StageSection title="Loaded">
          <p className="font-mono text-xs text-ink-muted">{o.schema}.{o.table}: {o.loaded} of {o.offered} rows inserted in {o.batches} batch{o.batches === 1 ? "" : "es"}</p>
          <LedgerTable fit caption="Constraints" label="Load constraints" columns={[{ key: "c", label: "constraint" }, { key: "n", label: "rows refused", numeric: true }]} rows={o.constraints.map((c) => [<span key="c" className="font-mono">{c.id}</span>, c.count])} />
          <RowCount className="mt-1" count={o.constraints.length} noun="constraint" />
        </StageSection>
      );
    }
    case "analyse": {
      const o = r.output as AnalyseOutput;
      const rc = o.reconciliation;
      return (
        <StageSection title="Your analysis">
          <ResultGrid columns={o.learner.columns} rows={o.learner.rows} caption="Your query on the loaded tables" label="Analysis result" />
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 font-mono text-xs">
            <dt className="text-ink-faint">rows loaded</dt><dd className="text-ink-muted">{rc.loadedRows} (clean source rows: {rc.expectedRows})</dd>
            <dt className="text-ink-faint">{rc.totalColumn} total</dt><dd className="text-ink-muted">{rc.loadedTotal} (clean source total: {rc.expectedTotal})</dd>
          </dl>
        </StageSection>
      );
    }
    default:
      return null;
  }
}
