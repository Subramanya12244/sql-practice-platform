/**
 * One case-study task: SQL editor on the case's PGlite dataset, Run (display only, not graded), Check (graded against the reference
 * result computed in the browser on the same data, through sqlResultCheck), the four-stage hints, the explanation after a pass or
 * after stage 4, and the original visualizer for the query on request. Each graded run is one attempt event (record.ts, ref
 * case:<case>#<task>); an engine that did not start is not an attempt.
 */
import { useRef, useState } from "react";
import type { ExecuteResult } from "../../../../types";
import { CASE_REF, type CaseTask, type StageError, type ValidationReport } from "../../../lib/lab/contract";
import { sqlResultCheck, toCell, type SqlResult } from "../../../lib/lab/checks/sql";
import { classifySqlMistake } from "../../../lib/mistakes";
import { explainError } from "../../../lib/errorHelp";
import { markMistakeSolved, recordMistake, useProgress } from "../../../lib/progress";
import { Button } from "../../ui";
import { SchemaEyebrow } from "../../ledger";
import { EngineUnavailable, QueryTimeout, graded, gradedExec, runForDisplay } from "../shared/labSql";
import { itemResult, itemStatus, recordRun } from "../shared/evidence";
import { InlineText, LabEditor, LabVisualizer, ReportView, RunOutput, SqlErrorBox, Verdict } from "../shared/LabUi";
import { LabHints } from "../shared/LabHints";

type Graded =
  | { kind: "report"; report: ValidationReport; rows: number }
  | { kind: "error"; message: string; timeout: boolean }
  | { kind: "runtime"; message: string };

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
  const expected = useRef<SqlResult | null>(null);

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
      setResult({ kind: "error", message: "Write a query first.", timeout: false });
      return;
    }
    setBusy("check");
    const t0 = performance.now();
    try {
      const exec = await gradedExec(pgId);
      const out = await graded(pgId, async () => {
        const exp = (expected.current ??= await exec(task.reference));
        try {
          return { exp, actual: await exec(sql), error: null as unknown };
        } catch (e) {
          return { exp, actual: null, error: e };
        }
      });
      const ms = performance.now() - t0;
      if (out.actual) {
        const report = sqlResultCheck(ref, task.compare, out.exp).check(out.actual);
        const failing = report.checks.filter((c) => !c.ok).map((c) => c.label).join("; ");
        recordRun(ref, itemResult(report.ok, ms, out.actual.rows.length, { phase: "check", message: failing }));
        // Mistake Notebook (stage 5): a wrong result is filed under the task's topic, as the questions file a wrong result.
        if (report.ok) markMistakeSolved(ref);
        else recordMistake({ ref, kind: "sql", topic: task.topic, category: classifySqlMistake("Wrong result", task.topic), graded: true });
        setResult({ kind: "report", report, rows: out.actual.rows.length });
        if (report.ok) onPassed(task.id, out.actual.rows.map((r) => r.map(toCell)));
      } else {
        const timeout = out.error instanceof QueryTimeout;
        const message = out.error instanceof Error ? out.error.message : String(out.error);
        const err: StageError = { phase: "code", message, kind: timeout ? "timeout" : classifySqlMistake(explainError(message)?.title, task.topic) };
        recordRun(ref, itemResult(false, ms, null, err));
        recordMistake({ ref, kind: "sql", topic: task.topic, category: timeout ? "other" : err.kind!, graded: true });
        setResult({ kind: "error", message, timeout });
      }
    } catch (e) {
      // The engine did not start, or the reference itself failed (a content bug): not an attempt, nothing recorded.
      const message = e instanceof Error ? e.message : String(e);
      setResult({ kind: "runtime", message: e instanceof EngineUnavailable ? message : `The reference query could not run, so this check is not counted: ${message}` });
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

      {result?.kind === "report" && (
        <div className="space-y-3" data-testid="case-check-result">
          <Verdict ok={result.report.ok} testId="case-verdict">{result.report.ok ? "ROWS MATCH the reference" : "ROWS DIFFER from the reference"}</Verdict>
          {result.report.ok && status.assisted && <p className="text-xs text-ink-muted">Counted as assisted: help from stage 2 on, or the reference, was opened before this pass.</p>}
          <ReportView report={result.report} />
          {run && <RunOutput result={run.result} />}
        </div>
      )}
      {result?.kind === "error" && (
        <div data-testid="case-check-result">
          <Verdict ok={false} testId="case-verdict">{result.timeout ? "TIMED OUT" : "SQL ERROR"}</Verdict>
          <SqlErrorBox message={result.message} />
        </div>
      )}
      {result?.kind === "runtime" && (
        <div data-testid="case-check-result">
          <p className="font-mono text-sm text-ink-muted">NOT CHECKED (not counted as an attempt)</p>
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
