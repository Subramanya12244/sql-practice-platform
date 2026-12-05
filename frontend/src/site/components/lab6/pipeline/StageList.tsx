/**
 * The pipeline stage list. It renders ONLY StageResult values (contract rule 5): status as a word plus a glyph plus a colour, the
 * error with the matching help, the stage's validation report, and "blocked by <stage>" for a stage that did not run. There is no
 * timer and no animation: a stage shows "passed" only when the runner returned status "passed".
 */
import type { ReactNode } from "react";
import type { StageId, StageResult } from "../../../lib/lab/contract";
import { explainError } from "../../../lib/errorHelp";
import { RowCount, SchemaEyebrow } from "../../ledger";
import { InlineText, ReportView } from "../shared/LabUi";

export const STAGE_LABEL: Record<StageId, string> = {
  extract: "Extract",
  validate: "Validate",
  transform: "Transform",
  load: "Load",
  analyse: "Analyse",
};

const STATUS: Record<StageResult["status"], { word: string; glyph: string; cls: string }> = {
  idle: { word: "NOT RUN", glyph: "○", cls: "text-ink-muted" },
  running: { word: "RUNNING", glyph: "…", cls: "text-ink" },
  passed: { word: "PASSED", glyph: "✓", cls: "text-success" },
  failed: { word: "FAILED", glyph: "✗", cls: "text-danger" },
};

/** The status line of one stage, from its result only. */
export function stageStatusText(r: StageResult): string {
  if (r.status === "idle" && r.blockedBy) return `blocked by ${STAGE_LABEL[r.blockedBy]}`;
  if (r.status === "failed" && r.error?.phase === "runtime") return "FAILED (engine did not start; not counted)";
  if (r.status === "failed" && r.error?.kind === "cancelled") return "CANCELLED (not counted)";
  if (r.status === "failed" && r.error?.kind === "timeout") return "FAILED (timed out)";
  return STATUS[r.status].word;
}

/** Help for a failed stage: errorHelp for SQL, the Python message (already through pyErrors.friendlyPyError) for Python. */
export interface StageHelp {
  engine: "sql" | "python";
  message: string;
}

function ErrorBlock({ r, help }: { r: StageResult; help: StageHelp | null }) {
  if (!r.error) return null;
  const sqlHelp = help?.engine === "sql" ? explainError(help.message) : null;
  return (
    <div role="alert" className="mt-2" data-testid={`stage-error-${r.stage}`}>
      <p className="font-mono text-xs text-danger">
        {r.error.phase === "runtime" ? "ENGINE" : r.error.phase === "check" ? "CHECK FAILED" : "ERROR"}
        {r.error.kind ? ` (${r.error.kind})` : ""}
      </p>
      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-xs text-ink-muted">{r.error.message}</pre>
      {sqlHelp && (
        <div className="mt-2 text-sm" data-testid={`stage-help-${r.stage}`}>
          <p className="font-medium text-ink">{sqlHelp.title}</p>
          <p className="text-ink-muted"><InlineText text={sqlHelp.fix} /></p>
        </div>
      )}
      {help?.engine === "python" && help.message !== r.error.message && (
        <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-xs text-ink-muted" data-testid={`stage-help-${r.stage}`}>{help.message}</pre>
      )}
    </div>
  );
}

export function StageList({ results, helpFor, detail }: {
  results: StageResult[];
  /** Matching help for a failed stage (the facade's errorHelpTarget). */
  helpFor?: (r: StageResult) => StageHelp | null;
  /** Extra rendering of a stage's real output (tables, reconciliation). */
  detail?: (r: StageResult) => ReactNode;
}) {
  return (
    <div data-testid="pipeline-stages">
      <ol>
        {results.map((r, i) => {
          const s = STATUS[r.status];
          return (
            <li key={r.stage} className="rule-row py-3" data-testid={`stage-${r.stage}`} data-status={r.status} data-blocked-by={r.blockedBy ?? ""}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-display text-base font-bold text-ink"><span className="font-mono text-ink-faint">{String(i + 1).padStart(2, "0")}</span> {STAGE_LABEL[r.stage]}</h3>
                <p className={`font-mono text-xs ${r.status === "idle" && r.blockedBy ? "text-ink-muted" : s.cls}`} data-testid={`stage-status-${r.stage}`}>
                  <span aria-hidden>{s.glyph} </span>
                  {stageStatusText(r)}
                  {(r.status === "passed" || r.status === "failed") && (
                    <span className="text-ink-faint">
                      {" · "}
                      {Math.round(r.durationMs)} ms{r.rows !== null ? ` · ${r.rows.toLocaleString("en-US")} rows` : ""}
                    </span>
                  )}
                </p>
              </div>
              {r.status === "failed" && <ErrorBlock r={r} help={helpFor?.(r) ?? null} />}
              {r.report && (
                <div className="mt-2">
                  <ReportView report={r.report} title={`${STAGE_LABEL[r.stage]} checks`} testId={`stage-report-${r.stage}`} />
                </div>
              )}
              {detail?.(r)}
            </li>
          );
        })}
      </ol>
      <RowCount className="mt-1" count={results.length} noun="stage" />
    </div>
  );
}

export function StageSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <SchemaEyebrow className="mb-1">{title}</SchemaEyebrow>
      {children}
    </div>
  );
}
