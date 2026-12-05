/**
 * One case-study task: SQL editor on the case's PGlite dataset, Run (display only, not graded), Check (graded against the reference
 * result computed in the browser on the same data, through runSqlCaseCheck: sqlResultCheck on the dataset and, when the task has a
 * probeSql, again after the probe's boundary rows are inserted; a pass needs both), the four-stage hints, the explanation after a
 * pass or after stage 4, and the original visualizer for the query on request. Each graded run is one attempt event (record.ts,
 * ref case:<case>#<task>); an engine that did not start is not an attempt. The verdict is announced in a polite live region.
 */
import { useRef, useState } from "react";
import type { ExecuteResult } from "../../../../types";
import { CASE_REF, type CaseTask, type StageError } from "../../../lib/lab/contract";
import { runSqlCaseCheck, toCell, type CasePhase, type SqlCaseReport, type SqlResult } from "../../../lib/lab/checks/sql";
import { classifySqlMistake } from "../../../lib/mistakes";
import { explainError } from "../../../lib/errorHelp";
import { markMistakeSolved, recordMistake, useProgress } from "../../../lib/progress";
import { Button } from "../../ui";
import { SchemaEyebrow } from "../../ledger";
import { EngineUnavailable, TIMEOUT_MESSAGE, graded, gradedExec, runForDisplay } from "../shared/labSql";
import { itemResult, itemStatus, recordRun } from "../shared/evidence";
import { InlineText, LabEditor, LabVisualizer, ReportView, RunOutput, SqlErrorBox, Verdict } from "../shared/LabUi";
import { LabHints } from "../shared/LabHints";

type Graded =
  | { kind: "report"; report: SqlCaseReport; rows: number }
  | { kind: "error"; message: string; timeout: boolean }
  | { kind: "runtime"; message: string };

/** The verdict line, shown under the editor and announced in the live region. */
function verdictText(result: Graded): string {
  if (result.kind === "error") return result.timeout ? "TIMED OUT" : "SQL ERROR";
  if (result.kind === "runtime") return "NOT CHECKED (not counted as an attempt)";
  const { report } = result;
  if (report.ok) return report.checks.some((c) => c.id === "probe") ? "ROWS MATCH the reference, on the dataset and with the boundary rows" : "ROWS MATCH the reference";
  return report.details.primary?.ok ? "ROWS DIFFER from the reference once the boundary rows are added" : "ROWS DIFFER from the reference";
}

/** What the live region says after a check: the verdict, then the failing checks (or the error), in one sentence each. */
function announcement(result: Graded): string {
  const head = `Check finished: ${verdictText(result)}.`;
  if (result.kind === "report") {
    const failing = result.report.checks.filter((c) => !c.ok).map((c) => c.label);
    return failing.length ? `${head} Failing: ${failing.join("; ")}.` : head;
  }
  return `${head} ${result.message}`;
}

const PHASE_TITLE: Record<CasePhase, { error: string; detail: string }> = {
  primary: { error: "ERROR on the dataset", detail: "Detail: the dataset" },
  probe: { error: "ERROR with the boundary rows", detail: "Detail: with the boundary rows added" },
};

export function CaseTaskPanel({ caseId, task, index, pgId, onPassed }: {
  caseId: string;
  task: CaseTask;
  index: number;
  /** PGlite dataset id once the dataset is registered; null while it loads. */
  pgId: string | null;
  /** The learner's own passing rows (canonical cells), for the case summary. */
  onPassed: (taskId: string, rows: unknown[][]) => void;
}) {
  const ref = CASE_REF(caseId, task.id);
  const progress = useProgress();
  const status = itemStatus(progress.events, ref);
  const [sql, setSql] = useState(`-- Task ${index + 1}: ${task.title}\n`);
  const [busy, setBusy] = useState<"run" | "check" | null>(null);
  const [run, setRun] = useState<{ sql: string; result: ExecuteResult } | null>(null);
  const [runtime, setRuntime] = useState<string | null>(null);
  const [result, setResult] = useState<Graded | null>(null);
  const [viz, setViz] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [announce, setAnnounce] = useState("");
  /** Reference results per phase, computed once per panel on this data. */
  const expected = useRef<Partial<Record<CasePhase, SqlResult>>>({});
  const settle = (g: Graded) => {
    setResult(g);
    setAnnounce(announcement(g));
  };

  const doRun = async () => {
    if (!pgId || busy) return;
    setBusy("run");
    try {
      setRun({ sql, result: await runForDisplay(pgId, sql) });
      setRuntime(null);
    } catch (e) {
      setRuntime(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const doCheck = async () => {
    if (!pgId || busy) return;
    if (!sql.replace(/--.*$/gm, "").trim()) {
      settle({ kind: "error", message: "Write a query first.", timeout: false });
      return;
    }
    setBusy("check");
    setAnnounce("");
    const t0 = performance.now();
    try {
      const exec = await gradedExec(pgId);
      const report = await graded(pgId, () => runSqlCaseCheck(ref, task, sql, exec, expected.current));
      const ms = performance.now() - t0;
      const primary = report.results.primary;
      if (primary) {
        // Without a probe the one phase's detailed checks name what failed, as before; with a probe, each failing phase does.
        const failing = (task.probeSql ? report.checks : (report.details.primary?.checks ?? report.checks)).filter((c) => !c.ok).map((c) => c.label).join("; ");
        recordRun(ref, itemResult(report.ok, ms, primary.rows.length, { phase: "check", message: failing }));
        // Mistake Notebook (stage 5): a wrong result is filed under the task's topic, as the questions file a wrong result.
        if (report.ok) markMistakeSolved(ref);
        else recordMistake({ ref, kind: "sql", topic: task.topic, category: classifySqlMistake("Wrong result", task.topic), graded: true });
        settle({ kind: "report", report, rows: primary.rows.length });
        if (report.ok) onPassed(task.id, primary.rows.map((r) => r.map(toCell)));
      } else {
        // The learner's SQL raised an error on the dataset (the probe phase did not run).
        const message = report.errors.primary ?? "The query returned no result.";
        const timeout = message === TIMEOUT_MESSAGE;
        const err: StageError = { phase: "code", message, kind: timeout ? "timeout" : classifySqlMistake(explainError(message)?.title, task.topic) };
        recordRun(ref, itemResult(false, ms, null, err));
        recordMistake({ ref, kind: "sql", topic: task.topic, category: timeout ? "other" : err.kind!, graded: true });
        settle({ kind: "error", message, timeout });
      }
    } catch (e) {
      // The engine did not start, or the reference itself failed (a content bug): not an attempt, nothing recorded.
      const message = e instanceof Error ? e.message : String(e);
      settle({ kind: "runtime", message: e instanceof EngineUnavailable ? message : `The reference query could not run, so this check is not counted: ${message}` });
    } finally {
      setBusy(null);
    }
  };

  const passedNow = result?.kind === "report" && result.report.ok;
  const showExplanation = passedNow || status.passed || revealed;

  return (
    <div data-testid={`case-task-panel-${task.id}`} className="mt-4 space-y-5">
      <div>
        <LabEditor value={sql} onChange={setSql} onRun={doRun} label={`SQL for task ${index + 1}: ${task.title}`} language="sql" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={doRun} disabled={!pgId || busy !== null} data-testid="case-run">{busy === "run" ? "Running..." : "Run"}</Button>
          <Button size="sm" onClick={doCheck} disabled={!pgId || busy !== null} data-testid="case-check">{busy === "check" ? "Checking..." : "Check against the reference"}</Button>
          <Button variant="ghost" size="sm" onClick={() => setViz((v) => (v ? null : run?.sql ?? sql))} disabled={!pgId} aria-expanded={viz !== null} data-testid="case-viz-toggle">{viz ? "Hide the visualizer" : "Visualize this query"}</Button>
          {!pgId && <span className="text-xs text-ink-muted">Loading the dataset into PostgreSQL...</span>}
        </div>
        <p className="mt-2 font-mono text-xs text-ink-faint" data-testid="case-task-status">
          {status.attempts === 0 ? "No checked attempts yet." : `${status.attempts} checked attempt${status.attempts === 1 ? "" : "s"}${status.passed ? (status.assisted ? "; passed with help (assisted)" : "; passed") : ""}.`}
        </p>
      </div>

      {runtime && <SqlErrorBox title="ENGINE" message={runtime} />}
      {run && !result && <RunOutput result={run.result} />}

      <p data-testid="case-announcer" role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announce}</p>

      {result?.kind === "report" && (
        <div className="space-y-3" data-testid="case-check-result">
          <Verdict ok={result.report.ok} testId="case-verdict">{verdictText(result)}</Verdict>
          {result.report.ok && status.assisted && <p className="text-xs text-ink-muted">Counted as assisted: help from stage 2 on, or the reference, was opened before this pass.</p>}
          {task.probeSql ? (
            <>
              <p className="max-w-3xl text-xs text-ink-muted" data-testid="case-probe-note">
                Your query was run twice: on the dataset, and again after a few boundary rows the dataset does not have were added (for example a value exactly on a cut-off). Both results must match the reference.
              </p>
              <ReportView report={result.report} />
              {(["primary", "probe"] as const).map((p) => {
                const d = result.report.details[p];
                const err = result.report.errors[p];
                if (err !== undefined) return <SqlErrorBox key={p} title={PHASE_TITLE[p].error} message={err} />;
                return d && !d.ok ? <ReportView key={p} report={d} title={PHASE_TITLE[p].detail} testId={`case-detail-${p}`} /> : null;
              })}
            </>
          ) : (
            result.report.details.primary && <ReportView report={result.report.details.primary} />
          )}
          {run && <RunOutput result={run.result} />}
        </div>
      )}
      {result?.kind === "error" && (
        <div data-testid="case-check-result">
          <Verdict ok={false} testId="case-verdict">{verdictText(result)}</Verdict>
          <SqlErrorBox message={result.message} />
        </div>
      )}
      {result?.kind === "runtime" && (
        <div data-testid="case-check-result">
          <p className="font-mono text-sm text-ink-muted">{verdictText(result)}</p>
          <SqlErrorBox title="ENGINE" message={result.message} />
        </div>
      )}

      {viz && pgId && (
        <div data-testid="case-visualizer" className="rule-heavy pt-3">
          <SchemaEyebrow className="mb-2">Visualizer</SchemaEyebrow>
          <LabVisualizer sql={viz} pgId={pgId} />
        </div>
      )}

      <LabHints
        itemRef={ref}
        hints={task.hints}
        passed={status.passed}
        onReveal={(s) => s === 4 && setRevealed(true)}
        solution={() => (
          <>
            <pre className="overflow-x-auto border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink" data-testid="case-reference">{task.reference}</pre>
          </>
        )}
      />

      {showExplanation && (
        <div className="rule-heavy pt-3" data-testid="case-explanation">
          <SchemaEyebrow className="mb-1">Why the reference works</SchemaEyebrow>
          <p className="max-w-3xl text-sm leading-relaxed text-ink"><InlineText text={task.explanation} /></p>
        </div>
      )}
    </div>
  );
}
