/**
 * Tests panel (docs/editor-debug/briefs/E8_TESTS.md): the results the host published for this document (lib/testExplorer/store.ts),
 * a summary bar, one row per test or check, expandable details, and for Python "Rerun all" / "Rerun failed".
 *
 * - Python: when the host shares its tests (`publishTestSpec`), the panel runs them itself, one test at a time in one worker run
 *   (lib/testExplorer/pyTests.ts). Those runs call `runPython` directly and are never graded attempts: attempts, progress and
 *   history are recorded only by the host's own Check handler. Without a shared spec the panel shows what the host published.
 * - SQL: the four checks of the last submit (lib/testExplorer/sqlChecks.ts); "Debug this" calls the host's debug action.
 *
 * Lazy chunk, default export. The Python runner loads on the first Run click.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { FlaskConical, LoaderCircle, Play, RotateCcw, Square } from "lucide-react";
import type { ToolPanelProps } from "../../lib/editorTools/types";
import { publishTestResults, useTestResults, useTestSpec } from "../../lib/testExplorer/store";
import { mergeRerun, planPythonTests, runPythonTests, selectFailed } from "../../lib/testExplorer/pyTests";
import type { PythonTestSpec, TestRun } from "../../lib/testExplorer/types";
import { buttonClass } from "../ui";
import { SummaryBar, TestList, quietBtn } from "./tests/TestList";

type Busy = { scope: "all" | "failed"; n: number } | null;

/** The program to test: the host's own resolver, else the graded file of the workspace (with the unsaved editor text), else the editor text. */
export function programFor(spec: PythonTestSpec, ctx: Pick<ToolPanelProps, "source" | "files" | "activeFile">): { code: string; files?: Record<string, string> } {
  if (spec.program) return spec.program();
  if (ctx.files && Object.keys(ctx.files).length) {
    const all = { ...ctx.files };
    if (ctx.activeFile) all[ctx.activeFile] = ctx.source;
    const main = spec.mainFile ?? "solution.py";
    if (main in all) {
      const code = all[main];
      delete all[main];
      return { code, files: all };
    }
  }
  return { code: ctx.source };
}

function busyText(b: Busy): string | null {
  if (!b) return null;
  return b.scope === "failed" ? `Rerunning ${b.n} failed test${b.n === 1 ? "" : "s"}…` : "Running tests…";
}

function RunNote({ run }: { run: TestRun }) {
  if (run.scope === "graded" && run.granularity === "summary") {
    return <p className="text-xs text-ink-muted">From your last check. Passing tests are counted, not listed.</p>;
  }
  if (run.scope === "graded" && run.language === "sql") return <p className="text-xs text-ink-muted">From your last submit. Hidden data is checked by status only; its values are never shown.</p>;
  if (run.scope === "failed") return <p className="text-xs text-ink-muted">Only the failed tests ran again; the other results are from the run before.</p>;
  return null;
}

export default function TestsTool(props: ToolPanelProps) {
  const { language, docKey, actions, host } = props;
  const run = useTestResults(docKey);
  const spec = useTestSpec(docKey);
  const [busy, setBusy] = useState<Busy>(null);
  const [crash, setCrash] = useState<string | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const py = language === "python";
  const planKey = useMemo(() => (py && spec ? planPythonTests(spec).key : null), [py, spec]);
  const failedIds = useMemo(() => selectFailed(run), [run]);
  const canRun = py && Boolean(spec);
  const canRerunFailed = canRun && run?.planKey === planKey && failedIds.length > 0;

  async function start(scope: "all" | "failed") {
    if (!spec || busy) return;
    const only = scope === "failed" ? failedIds : undefined;
    const prev = run;
    setBusy({ scope, n: only?.length ?? 0 });
    setCrash(null);
    try {
      const next = await runPythonTests(spec, programFor(spec, latest.current), { only });
      publishTestResults(docKey, scope === "failed" && prev ? mergeRerun(prev, next) : next);
    } catch (e) {
      if (mounted.current) setCrash(e instanceof Error ? e.message : String(e));
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  function stop() {
    void import("../../lib/pyRunner").then((m) => m.stopPython());
  }

  const unsupported = !run && !busy && !spec && host === "workspace";
  const primary = buttonClass("primary", "sm", "[@media(pointer:coarse)]:min-h-[44px]");
  const secondary = buttonClass("secondary", "sm", "[@media(pointer:coarse)]:min-h-[44px]");

  return (
    <section aria-label="Tests" className="flex min-w-0 flex-col gap-3 p-3 text-sm" data-testid="tests-tool">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SummaryBar run={run} busy={busyText(busy)} />
        <div role="group" aria-label="Test actions" className="flex flex-wrap items-center gap-2">
          {canRun && !busy && (canRerunFailed ? (
            <>
              <button type="button" className={secondary} onClick={() => void start("all")}><RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />Rerun all</button>
              <button type="button" className={primary} onClick={() => void start("failed")}><RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />Rerun failed <span className="tabular-nums">({failedIds.length})</span></button>
            </>
          ) : (
            <button type="button" className={primary} onClick={() => void start("all")}>
              {run ? <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /> : <Play aria-hidden="true" className="h-3.5 w-3.5" />}{run ? "Rerun all" : "Run tests"}
            </button>
          ))}
          {busy && <button type="button" className={secondary} onClick={stop}><Square aria-hidden="true" className="h-3.5 w-3.5" />Stop</button>}
          {!py && !run && actions?.submit && <button type="button" className={primary} onClick={actions.submit}>Submit answer</button>}
        </div>
      </div>

      {canRun && !busy && <p className="text-xs text-ink-faint">Runs here are practice runs: they are not graded and do not count as attempts.</p>}

      {crash && (
        <div role="alert" className="rounded border border-danger/40 bg-danger-dim p-2 text-xs text-ink">
          <p className="font-semibold">The tests could not start.</p>
          <p className="break-words text-ink-muted">{crash}</p>
        </div>
      )}

      {busy && !run && (
        <div className="grid gap-1.5" aria-hidden="true" data-testid="tests-loading">
          <LoaderCircle className="h-4 w-4 animate-spin text-ink-faint motion-reduce:animate-none" />
          {[0, 1, 2].map((i) => <div key={i} className="h-7 animate-pulse rounded bg-surface-soft motion-reduce:animate-none" />)}
        </div>
      )}

      {!run && !busy && (
        <div className="flex flex-col items-center gap-2 rounded border border-dashed border-surface-border px-4 py-6 text-center" data-testid="tests-empty">
          <FlaskConical aria-hidden="true" className="h-5 w-5 text-ink-faint" />
          {unsupported ? (
            <>
              <p className="font-medium text-ink">This editor has no tests.</p>
              <p className="max-w-sm text-xs text-ink-muted">Tests appear on practice problems and projects that come with them.</p>
            </>
          ) : (
            <>
              <p className="font-medium text-ink">Run the tests to see results here</p>
              <p className="max-w-sm text-xs text-ink-muted">
                {py
                  ? spec ? "Each test runs on its own, so one failure never hides the others." : "Check your code to see each test's result here."
                  : "Submit your query to run the checks: columns, rows, order and hidden data."}
              </p>
            </>
          )}
        </div>
      )}

      {run && (
        <>
          <RunNote run={run} />
          {run.status === "error" && run.error && (
            <div role="alert" className="rounded border border-warn/40 bg-warn-dim p-2 text-xs text-ink" data-testid="tests-run-error">
              <p className="font-semibold">The tests could not run.</p>
              <p className="whitespace-pre-wrap break-words text-ink-muted">{run.error}</p>
            </div>
          )}
          {run.setupErrors?.length ? (
            <ul className="list-disc pl-5 text-xs text-warn" aria-label="Setup problems">{run.setupErrors.map((s, i) => <li key={i}>{s}</li>)}</ul>
          ) : null}
          <TestList run={run} onDebug={actions?.debug} />
          {run.output && (
            <details className="text-xs">
              <summary className={`${quietBtn} cursor-pointer`}>Printed output</summary>
              <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded border border-surface-border bg-surface-overlay p-2 font-mono text-[11px] text-ink">{run.output}</pre>
            </details>
          )}
        </>
      )}
    </section>
  );
}
