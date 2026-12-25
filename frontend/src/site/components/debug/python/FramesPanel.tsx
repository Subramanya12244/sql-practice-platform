/**
 * Python call stack at the current step, innermost first (docs/editor-debug/briefs/E6_PY_VISUAL.md §3). Each frame shows its
 * function, file, line, recorded argument values and, on a return step, the return value. Selecting a frame asks the session to
 * select it (variables follow) and the shell moves the editor's execution line when the frame is in the file the editor shows;
 * otherwise the frame says which file it is in. Repeated function names get a recursion level.
 */
import { CornerUpLeft, Repeat } from "lucide-react";
import type { DebugFrame, DebugStatus } from "../../../lib/debug/types";
import { PanelMessage, chip } from "../panels";

export interface FramesPanelProps {
  frames: DebugFrame[];
  onSelect(id: string): void;
  disabled: boolean;
  /** The file the editor shows; a frame in another file says "in <file>". */
  activeFile?: string;
  status?: DebugStatus;
  supported?: boolean;
}

/** Recursion level of each frame: 1 for the outermost call of a function, counting up towards the innermost (pure, for tests). */
export function recursionLevels(frames: DebugFrame[]): { level: number; of: number }[] {
  const total = new Map<string, number>();
  for (const f of frames) total.set(f.name, (total.get(f.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out: { level: number; of: number }[] = new Array(frames.length);
  // Frames are innermost first, so count from the end (outermost) to give the outermost call level 1.
  for (let i = frames.length - 1; i >= 0; i--) {
    const n = (seen.get(frames[i].name) ?? 0) + 1;
    seen.set(frames[i].name, n);
    out[i] = { level: n, of: total.get(frames[i].name) ?? 1 };
  }
  return out;
}

const fnText = (name: string) => (name === "<module>" ? "main program" : name);

export function FramesPanel({ frames, onSelect, disabled, activeFile, status, supported = true }: FramesPanelProps) {
  if (!supported) return <PanelMessage kind="unsupported">This debugger does not show a call stack.</PanelMessage>;
  if (!frames.length) {
    if (status === "initializing" || status === "running") return <PanelMessage kind="loading">Recording the run…</PanelMessage>;
    if (status === "failed") return <PanelMessage kind="error">No call stack: nothing was recorded. The Errors tab says why.</PanelMessage>;
    return <PanelMessage kind="empty">No call stack yet. Set a breakpoint by clicking the gutter, or press Start to stop at the first line.</PanelMessage>;
  }
  const levels = recursionLevels(frames);
  const deepest = Math.max(...levels.map((l) => l.of));
  return (
    <div>
      {deepest > 1 && (
        <p className="flex items-center gap-1.5 px-3 pt-2 text-xs text-ink-muted" data-testid="debug-recursion">
          <Repeat className="h-3.5 w-3.5 shrink-0" aria-hidden />Recursion: {fnText(frames[levels.findIndex((l) => l.of === deepest)].name)} is on the stack <span className="tabular-nums">{deepest}</span> times.
        </p>
      )}
      <ol className="space-y-1 p-2" aria-label="Call stack" data-testid="debug-frames">
        {frames.map((f, i) => {
          const other = !!f.file && !!activeFile && f.file !== activeFile;
          const lv = levels[i];
          return (
            <li key={f.id}>
              <button type="button" disabled={disabled} onClick={() => onSelect(f.id)} aria-pressed={f.current} data-frame={f.id}
                className={`flex min-h-[44px] w-full flex-col items-start gap-0.5 rounded-control border px-2 py-1.5 text-left text-xs ${f.current ? "border-ink bg-hover/10" : "border-transparent hover:bg-hover/5"}`}>
                <span className="flex w-full min-w-0 flex-wrap items-baseline gap-x-1.5">
                  {f.current && <span className="font-semibold text-ink">Selected:</span>}
                  <span className="min-w-0 break-all font-mono font-medium text-ink">
                    {f.name === "<module>" ? "main program" : <>{f.name}(<span className="font-normal text-ink-muted">{(f.args ?? []).map((a) => `${a.name}=${a.value}`).join(", ")}</span>)</>}
                  </span>
                  {lv.of > 1 && <span className={chip}>level {lv.level} of {lv.of}</span>}
                  {i === 0 && !f.current && <span className={chip}>innermost</span>}
                </span>
                <span className="text-ink-muted">
                  {other ? <>in <span className="font-mono">{f.file}</span>, </> : f.file ? <><span className="font-mono">{f.file}</span>, </> : null}line <span className="tabular-nums">{f.line}</span>
                </span>
                {f.returnValue !== undefined && (
                  <span className="flex items-center gap-1 font-mono text-ink" data-testid="debug-return">
                    <CornerUpLeft className="h-3 w-3 text-ink-faint" aria-hidden />returns <span className="rounded bg-accent-dim px-0.5">{f.returnValue}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
