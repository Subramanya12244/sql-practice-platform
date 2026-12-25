/**
 * Python exception / post-mortem view (docs/editor-debug/briefs/E6_PY_VISUAL.md §4): the exception type and message, the adapter's
 * rule-based explanation (lib/visual/pyDiagnose), a jump to the line, the learner frames of the real traceback (clickable when
 * they are in the file the editor shows), a bounded preview of the locals recorded at the exception step, and the raw traceback
 * behind a disclosure. The shell marks the line in the editor with `setExecutionLine(line, "exception")`.
 */
import { AlertTriangle } from "lucide-react";
import { lineDiagnosticRange, type EditorApi } from "../../../lib/editor/api";
import type { DebugError, DebugVariable } from "../../../lib/debug/types";
import { PanelHeader, PanelMessage, chip, eyebrow, subtle, touchBtn } from "../panels";

/** How many locals the post-mortem preview lists (the Variables tab has the rest). */
export const LOCALS_PREVIEW = 8;

export interface TracebackFrame { file: string; line: number; fn: string }

/** Learner frames of a Python traceback text, outermost first (pure, for tests). */
export function parseTraceback(raw: string | undefined): TracebackFrame[] {
  if (!raw) return [];
  const out: TracebackFrame[] = [];
  for (const m of raw.matchAll(/^\s*File "([^"]+)", line (\d+), in (.+)$/gm)) out.push({ file: m[1], line: Number(m[2]), fn: m[3].trim() });
  return out;
}

export interface ExceptionPanelProps {
  error: DebugError | null | undefined;
  source: string;
  editorApi: EditorApi | null;
  activeFile?: string;
  stale: boolean;
  /** The current step is the exception step: `variables` are the locals there. */
  atException?: boolean;
  variables?: DebugVariable[];
  /** Jump the replay to the exception step (when the learner has moved away from it). */
  onGoToException?(): void;
}

export function ExceptionPanel({ error, source, editorApi, activeFile, stale, atException, variables = [], onGoToException }: ExceptionPanelProps) {
  if (!error) return <PanelMessage kind="empty">No errors. If the program raises an exception, it shows here with its line and the values at that moment.</PanelMessage>;
  const loc = error.location;
  const mainFile = activeFile ?? "main.py";
  const inShown = (file?: string) => !file || !activeFile || file === activeFile;
  const reveal = (line: number) => {
    const r = lineDiagnosticRange(source, line);
    if (r) editorApi?.revealRange?.(r.from, r.to);
  };
  const canReveal = !stale && !!editorApi?.revealRange;
  const frames = parseTraceback(error.raw);
  const locals = atException ? variables.slice(0, LOCALS_PREVIEW) : [];

  return (
    <div data-testid="debug-error">
      <div className="space-y-2 p-3">
        <p className="flex items-start gap-2 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words"><span className="font-semibold">{error.type}</span>: {error.message}</span>
        </p>
        {error.explanation && (
          <div className="rounded border border-surface-border bg-surface-overlay px-2.5 py-2">
            <h4 className={eyebrow}>What this means</h4>
            <p className="text-sm text-ink">{error.explanation}</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {loc && (canReveal && inShown(loc.file)
            ? <button type="button" className={`${touchBtn} border border-surface-border`} onClick={() => reveal(loc.line)}>Go to {loc.file && activeFile ? `${loc.file}, ` : ""}line {loc.line}</button>
            : <p className={subtle}>At {loc.file ? `${loc.file}, ` : ""}line {loc.line}{stale ? " (in the earlier version of the code)" : ""}.</p>)}
          {!atException && onGoToException && <button type="button" className={touchBtn} onClick={onGoToException}>Show the exception step</button>}
        </div>
      </div>

      {frames.length > 0 && (
        <section aria-labelledby="dbg-exc-frames">
          <PanelHeader id="dbg-exc-frames" title="Traceback (your code)" count={frames.length} />
          <ol className="space-y-px p-2" data-testid="debug-traceback">
            {frames.map((f, i) => {
              const here = f.file === mainFile || f.file === "<learner>";
              const last = i === frames.length - 1;
              const label = `${f.fn === "<module>" ? "main program" : `${f.fn}()`}, line ${f.line}${here ? "" : ` in ${f.file}`}`;
              return (
                <li key={i}>
                  {here && canReveal ? (
                    <button type="button" onClick={() => reveal(f.line)} className={`${touchBtn} w-full !justify-start font-mono ${last ? "!text-danger" : ""}`} aria-label={`Show ${label} in the editor`}>
                      <span className="w-5 text-right tabular-nums text-ink-faint">{i + 1}</span>{label}{last && <span className={chip}>raised here</span>}
                    </button>
                  ) : (
                    <p className="flex min-h-[32px] items-center gap-1.5 px-2.5 font-mono text-xs text-ink-muted">
                      <span className="w-5 text-right tabular-nums text-ink-faint">{i + 1}</span>{label}{last && <span className={chip}>raised here</span>}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {locals.length > 0 && (
        <section aria-labelledby="dbg-exc-locals">
          <PanelHeader id="dbg-exc-locals" title="Values at the exception" count={variables.length > LOCALS_PREVIEW ? `${LOCALS_PREVIEW} of ${variables.length}` : variables.length} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 p-3 font-mono text-xs" data-testid="debug-exc-locals">
            {locals.map((v) => (
              <div key={v.name} className="contents">
                <dt className="font-semibold text-ink">{v.name}</dt>
                <dd className="min-w-0 break-all text-ink"><span className={`${chip} mr-1.5`}>{v.type}</span>{v.value}</dd>
              </div>
            ))}
          </dl>
          {variables.length > LOCALS_PREVIEW && <p className={`px-3 pb-2 ${subtle}`}>The Variables tab lists all {variables.length}.</p>}
        </section>
      )}

      {error.raw && (
        <details className="px-3 pb-3">
          <summary className="min-h-[44px] cursor-pointer py-2 text-xs text-ink-muted">Raw traceback</summary>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded bg-surface-overlay p-2 font-mono text-xs text-ink">{error.raw}</pre>
        </details>
      )}
    </div>
  );
}
