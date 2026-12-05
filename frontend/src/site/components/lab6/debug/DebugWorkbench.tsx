/**
 * The working part of a debugging challenge: the broken code pre-filled, Run to see the symptom, edit, Check.
 *  - SQL: runSqlDebugCheck (primary data, then the regression variant) through the timed graded exec (labSql.ts).
 *  - Python: lib/tasks.ts runPythonTask (visible then hidden tests) with the challenge's dataset tables written to the virtual FS as
 *    CSV (toCsv under datasetCsvName), wrapped by pyTestCheck.
 * A failed check is one attempt event (record.ts, ref debug:<id>) and one Mistake Notebook entry with the challenge's declared
 * category; a pass marks the notebook entry solved. Python that did not start (phase load or stopped) and an SQL engine that did not
 * start are not attempts and record nothing. The root cause appears after a pass or after stage 4.
 * The Python harness runs through guardTests (pyHarnessGuard.ts), so a module-level name in the learner's code cannot shadow the
 * builtins it calls. The verdict is announced in a polite live region (debug-announce).
 */
import { useEffect, useRef, useState } from "react";
import type { ExecuteResult } from "../../../../types";
import { DEBUG_REF, type DebugChallengeDoc, type PyCheckSpec, type ValidationReport } from "../../../lib/lab/contract";
import { runSqlDebugCheck, type SqlDebugReport } from "../../../lib/lab/checks/sql";
import { pyTestCheck } from "../../../lib/lab/checks/python";
import { markMistakeSolved, recordMistake, useProgress } from "../../../lib/progress";
import { notAnAttemptPhase } from "../../../lib/pyStart";
import { Button } from "../../ui";
import { SchemaEyebrow } from "../../ledger";
import { EngineUnavailable, graded, gradedExec, prepareDataset, runForDisplay } from "../shared/labSql";
import { itemResult, itemStatus, recordRun } from "../shared/evidence";
import { InlineText, LabEditor, LabVisualizer, ReportView, RunOutput, SqlErrorBox, Verdict } from "../shared/LabUi";
import { LabHints } from "../shared/LabHints";
import { guardTests } from "./pyHarnessGuard";

type PyRun = { ok: boolean; stdout: string; error?: string; phase?: string };
type Checked =
  | { kind: "sql"; report: SqlDebugReport }
  | { kind: "py"; report: ValidationReport; message: string; output?: string }
  | { kind: "runtime"; message: string };

const isPy = (d: DebugChallengeDoc): d is DebugChallengeDoc & { check: PyCheckSpec } => d.lang === "python";

/** Dataset tables as CSV files for the Python virtual FS, from the one loader. */
async function pyFiles(doc: DebugChallengeDoc & { check: PyCheckSpec }): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  if (!doc.check.datasets?.length) return files;
  const [{ loadDataset, toCsv }, { datasetCsvName }] = await Promise.all([import("../../../lib/lab/datasets/loader"), import("../../../lib/pyDatasets")]);
  for (const slug of doc.check.datasets) {
    const ds = await loadDataset(slug);
    for (const t of ds.tables) files[datasetCsvName(slug, t.name)] = toCsv(ds, t.name);
  }
  return files;
}

export function DebugWorkbench({ doc }: { doc: DebugChallengeDoc }) {
  const ref = DEBUG_REF(doc.id);
  const progress = useProgress();
  const status = itemStatus(progress.events, ref);
  const [code, setCode] = useState(doc.broken);
  const [ready, setReady] = useState<{ pgId: string | null; files: Record<string, string> } | null>(null);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"run" | "check" | null>(null);
  const [sqlRun, setSqlRun] = useState<{ sql: string; result: ExecuteResult } | null>(null);
  const [pyRun, setPyRun] = useState<PyRun | null>(null);
  const [ran, setRan] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [viz, setViz] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    (async () => {
      if (isPy(doc)) return { pgId: null, files: await pyFiles(doc) };
      return { pgId: await prepareDataset(doc.dataset ?? "northwind"), files: {} };
    })().then((r) => live.current && setReady(r), (e: unknown) => live.current && setPrepError(e instanceof Error ? e.message : String(e)));
    return () => {
      live.current = false;
    };
  }, [doc]);

  const doRun = async () => {
    if (!ready || busy) return;
    setBusy("run");
    setChecked(null);
    try {
      if (isPy(doc)) {
        const { runPython, PY_TIMEOUT_MS } = await import("../../../lib/pyRunner");
        const r = await runPython(code, undefined, PY_TIMEOUT_MS, "", ready.files);
        setPyRun({ ok: r.ok, stdout: r.stdout, error: r.error, phase: r.phase });
        if (!notAnAttemptPhase(r.phase)) setRan(true);
      } else if (ready.pgId) {
        setSqlRun({ sql: code, result: await runForDisplay(ready.pgId, code) });
        setRan(true);
      }
    } catch (e) {
      setChecked({ kind: "runtime", message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const fail = (ms: number, message: string) => {
    recordRun(ref, itemResult(false, ms, null, { phase: "check", message, kind: doc.category }));
    recordMistake({ ref, kind: doc.lang === "sql" ? "sql" : "python", topic: doc.topic, category: doc.category, graded: true });
  };
  const pass = (ms: number, rows: number | null) => {
    recordRun(ref, itemResult(true, ms, rows, null));
    markMistakeSolved(ref);
  };

  const doCheck = async () => {
    if (!ready || busy) return;
    setBusy("check");
    const t0 = performance.now();
    try {
      if (isPy(doc)) {
        const [{ runPythonTask }, { runPython, PY_TIMEOUT_MS }] = await Promise.all([import("../../../lib/tasks"), import("../../../lib/pyRunner")]);
        const task = { id: doc.id, title: doc.title, type: "python" as const, instructions: "", starter: doc.broken, solution: "", tests: doc.check.tests, hidden: doc.check.hidden };
        const res = await runPythonTask(task, code, (c, t) => runPython(c, t === undefined ? t : guardTests(t), PY_TIMEOUT_MS, "", ready.files), { count: true });
        const ms = performance.now() - t0;
        if (notAnAttemptPhase(res.phase)) {
          setChecked({ kind: "runtime", message: res.message });
          return;
        }
        const report = pyTestCheck(ref).check(res);
        if (report.ok) pass(ms, null);
        else fail(ms, res.message);
        setChecked({ kind: "py", report, message: res.message, output: res.output });
      } else if (ready.pgId) {
        const pgId = ready.pgId;
        const exec = await gradedExec(pgId);
        const report = await graded(pgId, () => runSqlDebugCheck(doc, code, exec));
        const ms = performance.now() - t0;
        if (report.ok) pass(ms, null);
        else fail(ms, report.checks.filter((c) => !c.ok).map((c) => c.label).join("; "));
        setChecked({ kind: "sql", report });
      }
    } catch (e) {
      // Engine did not start, or the reference fix itself failed or timed out: not an attempt, nothing recorded.
      const message = e instanceof Error ? e.message : String(e);
      setChecked({ kind: "runtime", message: e instanceof EngineUnavailable ? message : `The check could not run, so it is not counted: ${message}` });
    } finally {
      setBusy(null);
    }
  };

  const passedNow = (checked?.kind === "sql" || checked?.kind === "py") && checked.report.ok;
  const showRootCause = passedNow || status.passed || revealed;
  const lang = doc.lang === "sql" ? "sql" : "python";
  const announce = verdictAnnouncement(busy === "check", checked);

  return (
    <div className="space-y-6" data-testid="debug-workbench">
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="debug-announce">{announce}</p>
      {prepError && <SqlErrorBox title="ERROR" message={`The data for this challenge could not be loaded: ${prepError}`} />}
      <div>
        <LabEditor value={code} onChange={setCode} onRun={doRun} label={`${doc.lang === "sql" ? "SQL" : "Python"} code to fix: ${doc.title}`} language={lang} height={doc.lang === "python" ? 300 : 240} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={doRun} disabled={!ready || busy !== null} data-testid="debug-run">{busy === "run" ? "Running..." : "Run"}</Button>
          <Button size="sm" onClick={doCheck} disabled={!ready || busy !== null} data-testid="debug-check">{busy === "check" ? "Checking..." : "Check the fix"}</Button>
          <Button variant="ghost" size="sm" onClick={() => setCode(doc.broken)} disabled={busy !== null}>Reset to the broken code</Button>
          {doc.lang === "sql" && ready?.pgId && (
            <Button variant="ghost" size="sm" onClick={() => setViz((v) => (v ? null : code))} aria-expanded={viz !== null}>{viz ? "Hide the visualizer" : "Visualize this query"}</Button>
          )}
          {!ready && !prepError && <span className="text-xs text-ink-muted">{doc.lang === "sql" ? "Loading the dataset into PostgreSQL..." : "Preparing the data files..."}</span>}
        </div>
        <p className="mt-2 font-mono text-xs text-ink-faint" data-testid="debug-status">
          {status.attempts === 0 ? "No checked attempts yet." : `${status.attempts} checked attempt${status.attempts === 1 ? "" : "s"}${status.passed ? (status.assisted ? "; fixed with help (assisted)" : "; fixed") : ""}.`}
          {doc.lang === "python" && " The first Python run downloads the runtime (about 10 MB) and can take a while."}
        </p>
      </div>

      {ran && (
        <div className="rule-heavy pt-3" data-testid="debug-symptom">
          <SchemaEyebrow className="mb-1">What was reported</SchemaEyebrow>
          <p className="max-w-3xl text-sm leading-relaxed text-ink"><InlineText text={doc.symptom} /></p>
        </div>
      )}

      {!checked && sqlRun && <RunOutput result={sqlRun.result} />}
      {!checked && pyRun && <PyOutput run={pyRun} />}

      {checked?.kind === "sql" && (
        <div className="space-y-3" data-testid="debug-check-result">
          <Verdict ok={checked.report.ok} testId="debug-verdict">{checked.report.ok ? "FIXED: both data sets match the reference" : "NOT FIXED YET"}</Verdict>
          <ReportView report={checked.report} />
          {(["primary", "regression"] as const).map((p) => {
            const d = checked.report.details[p];
            const err = checked.report.errors[p];
            if (err) return <SqlErrorBox key={p} title={p === "primary" ? "ERROR on the dataset" : "ERROR on the regression data"} message={err} />;
            return d && !d.ok ? <ReportView key={p} report={d} title={p === "primary" ? "Detail: the dataset" : "Detail: the regression data"} testId={`debug-detail-${p}`} /> : null;
          })}
        </div>
      )}
      {checked?.kind === "py" && (
        <div className="space-y-3" data-testid="debug-check-result">
          <Verdict ok={checked.report.ok} testId="debug-verdict">{checked.report.ok ? "FIXED: visible and hidden tests pass" : "NOT FIXED YET"}</Verdict>
          <p className="text-sm text-ink">{checked.message}</p>
          <ReportView report={checked.report} />
          {checked.output && <pre className="max-h-72 overflow-auto whitespace-pre-wrap border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink-muted" data-testid="debug-py-output">{checked.output}</pre>}
        </div>
      )}
      {checked?.kind === "runtime" && (
        <div data-testid="debug-check-result">
          <p className="font-mono text-sm text-ink-muted">NOT CHECKED (not counted as an attempt)</p>
          <SqlErrorBox title="ENGINE" message={checked.message} />
        </div>
      )}
      {(checked?.kind === "sql" || checked?.kind === "py") && !checked.report.ok && (
        <p className="text-xs text-ink-muted" data-testid="debug-mistake-note">Filed in your Mistake Notebook. It is marked solved when you fix it.</p>
      )}

      {viz && ready?.pgId && (
        <div className="rule-heavy pt-3" data-testid="debug-visualizer">
          <SchemaEyebrow className="mb-2">Visualizer</SchemaEyebrow>
          <LabVisualizer sql={viz} pgId={ready.pgId} />
        </div>
      )}

      <LabHints
        itemRef={ref}
        hints={doc.hints}
        passed={status.passed}
        onReveal={(s) => s === 4 && setRevealed(true)}
        solution={() => <pre className="overflow-x-auto border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink" data-testid="debug-fixed">{doc.fixed}</pre>}
      />

      {showRootCause && (
        <div className="rule-heavy pt-3" data-testid="debug-root-cause">
          <SchemaEyebrow className="mb-1">Root cause</SchemaEyebrow>
          <p className="max-w-3xl text-sm leading-relaxed text-ink"><InlineText text={doc.rootCause} /></p>
        </div>
      )}
    </div>
  );
}

/** Text for the polite live region: the check verdict (or that it is running, or did not run), so a screen reader hears it. */
function verdictAnnouncement(checking: boolean, checked: Checked | null): string {
  if (checking) return "Checking the fix...";
  if (!checked) return "";
  if (checked.kind === "runtime") return `Not checked, not counted as an attempt: ${checked.message}`;
  if (checked.report.ok) return checked.kind === "sql" ? "Fixed: both data sets match the reference." : "Fixed: visible and hidden tests pass.";
  const failed = checked.report.checks.filter((c) => !c.ok).map((c) => c.label).join("; ");
  return `Not fixed yet. ${checked.kind === "py" ? checked.message : `Failed: ${failed}.`}`;
}

function PyOutput({ run }: { run: PyRun }) {
  return (
    <div data-testid="lab-run-result" className="space-y-2">
      <SchemaEyebrow>Output</SchemaEyebrow>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink">{run.stdout || "(no output)"}</pre>
      {run.error && (
        <div role="alert">
          <p className="font-mono text-sm text-danger">{notAnAttemptPhase(run.phase) ? "PYTHON DID NOT START" : run.phase === "timeout" ? "TIMED OUT" : "ERROR"}</p>
          <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap font-mono text-xs text-ink-muted">{run.error}</pre>
        </div>
      )}
    </div>
  );
}
