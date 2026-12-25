/**
 * Python variables of the selected frame, as recorded at the current step (docs/editor-debug/briefs/E6_PY_VISUAL.md §2).
 *
 * - Watches: names the learner pins for this session only (React state in the shell, no storage). A watch reads the recorded
 *   value of that name in the selected frame at every step and says "not defined here" when the frame has no such name. Watches
 *   never evaluate a new expression.
 * - Scope groups (Arguments / Locals / Globals) come from the adapter; children unfold lazily and are already bounded by the
 *   recorder, with "12 of 40 items shown" when the real length is known.
 * - New / changed markers are text chips; the previous value is fetched on demand from the recording (PyInspector).
 */
import { useId, useMemo, useState, type FormEvent } from "react";
import { Check, ChevronDown, ChevronRight, Copy, History, Pin, PinOff, Table2 } from "lucide-react";
import type { DebugStatus, DebugVariable } from "../../../lib/debug/types";
import type { InspectVariable, PyInspector, PySnapshot } from "../../../lib/debug/dataInspect";
import { Notes, PanelHeader, PanelMessage, chip, coarse44, subtle } from "../panels";

export interface VariablesPanelProps {
  variables: DebugVariable[];
  notes: string[];
  /** Session status, for the loading / empty / error wording. */
  status?: DebugStatus;
  /** False when the adapter cannot inspect variables (the "unsupported" state). */
  supported?: boolean;
  /** The selected frame (name and id) whose variables these are. */
  frameName?: string;
  frameId?: string;
  /** Current step, for previous-value lookups. */
  position?: number;
  inspector?: PyInspector | null;
  /** Watched names (session memory, owned by the shell). */
  watches?: string[];
  onWatchesChange?(names: string[]): void;
  /** Open the data inspector for a DataFrame / Series / ndarray variable. */
  onInspect?(name: string): void;
}

const SCOPES: { id: NonNullable<DebugVariable["scope"]>; title: string }[] = [
  { id: "argument", title: "Arguments" },
  { id: "local", title: "Locals" },
  { id: "global", title: "Globals" },
];

const IDENT = /^[A-Za-z_]\w*$/;
const iconBtn = `inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded px-1 text-[11px] text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 ${coarse44}`;

export function VariablesPanel(props: VariablesPanelProps) {
  const { variables, notes, status, supported = true, frameName, frameId, position = 0, inspector, watches = [], onWatchesChange, onInspect } = props;
  const [announce, setAnnounce] = useState("");
  const groups = useMemo(() => {
    if (!variables.some((v) => v.scope)) return [{ id: "all", title: "Variables", list: variables }];
    return SCOPES.map((s) => ({ id: s.id as string, title: s.title, list: variables.filter((v) => (v.scope ?? "local") === s.id) })).filter((g) => g.list.length);
  }, [variables]);
  const toggleWatch = (name: string) => {
    if (!onWatchesChange) return;
    const on = watches.includes(name);
    onWatchesChange(on ? watches.filter((w) => w !== name) : [...watches, name]);
    setAnnounce(on ? `Stopped watching ${name}.` : `Watching ${name}.`);
  };

  const body = () => {
    if (!supported) return <PanelMessage kind="unsupported">This debugger does not inspect variables.</PanelMessage>;
    if (variables.length) return null;
    if (status === "initializing" || status === "running") return <PanelMessage kind="loading">Recording the run… variables appear when it stops.</PanelMessage>;
    if (status === "failed") return <PanelMessage kind="error">No variables: the run stopped before anything was recorded. The Errors tab says why.</PanelMessage>;
    if (status === "paused" || status === "completed") return <PanelMessage kind="empty">No variables recorded in this frame at this step.</PanelMessage>;
    return <PanelMessage kind="empty">Set a breakpoint by clicking the gutter, or press Start to stop at the first line.</PanelMessage>;
  };

  return (
    <div data-testid="debug-variables">
      {supported && onWatchesChange && (
        <Watches watches={watches} variables={variables} onChange={(w) => onWatchesChange(w)} onAnnounce={setAnnounce} />
      )}
      {body() ?? groups.map((g) => (
        <section key={g.id} aria-labelledby={`dbg-vars-${g.id}`}>
          <PanelHeader id={`dbg-vars-${g.id}`} title={g.id === "all" && frameName ? `Variables · ${frameName}` : g.title} count={g.list.length} />
          <ul role="tree" aria-labelledby={`dbg-vars-${g.id}`} className="space-y-px px-1 py-1">
            {g.list.map((v, i) => (
              <VariableNode key={`${v.name}:${i}`} v={v} depth={0} watched={watches.includes(v.name)} onWatch={onWatchesChange ? toggleWatch : undefined}
                onInspect={onInspect} inspector={inspector} position={position} frameId={frameId} onAnnounce={setAnnounce} />
            ))}
          </ul>
        </section>
      ))}
      <p className="sr-only" aria-live="polite">{announce}</p>
      <div className="px-3 pb-3 pt-2"><Notes notes={notes} /></div>
    </div>
  );
}

/** Pinned names, shown first at every step. Values are the recorded ones in the selected frame; nothing is evaluated. */
function Watches({ watches, variables, onChange, onAnnounce }: { watches: string[]; variables: DebugVariable[]; onChange(w: string[]): void; onAnnounce(s: string): void }) {
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const inputId = useId();
  const add = (e: FormEvent) => {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    if (!IDENT.test(name)) { setErr("Enter a variable name such as total (watches read recorded names; they do not evaluate expressions)."); return; }
    setErr(null);
    setDraft("");
    if (!watches.includes(name)) { onChange([...watches, name]); onAnnounce(`Watching ${name}.`); }
  };
  return (
    <section aria-labelledby="dbg-watches" data-testid="debug-watches">
      <PanelHeader id="dbg-watches" title="Watches" count={watches.length || null} />
      <div className="space-y-1.5 px-3 py-2">
        {watches.length > 0 && (
          <ul className="space-y-px" aria-label="Watched variables">
            {watches.map((w) => {
              const v = variables.find((x) => x.name === w);
              return (
                <li key={w} className="flex min-h-[28px] items-center gap-2 font-mono text-xs" data-testid="debug-watch">
                  <Pin className="h-3 w-3 shrink-0 text-ink-faint" aria-hidden />
                  <span className="font-semibold text-ink">{w}</span>
                  {v ? (
                    <>
                      <span className={chip}>{v.type}</span>
                      <span className={`min-w-0 break-all ${v.change ? "rounded bg-accent-dim px-0.5 text-ink" : "text-ink"}`}>{v.value}</span>
                    </>
                  ) : <span className="font-sans italic text-ink-muted">not defined here</span>}
                  <button type="button" className={`${iconBtn} ml-auto`} aria-label={`Stop watching ${w}`} title={`Stop watching ${w}`}
                    onClick={() => { onChange(watches.filter((x) => x !== w)); onAnnounce(`Stopped watching ${w}.`); }}>
                    <PinOff className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form onSubmit={add} className="flex items-center gap-1.5">
          <label htmlFor={inputId} className="sr-only">Variable name to watch</label>
          <input id={inputId} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Watch a variable name" autoComplete="off" spellCheck={false}
            aria-invalid={err ? true : undefined} aria-describedby={err ? `${inputId}-err` : undefined}
            className="min-h-[32px] min-w-0 flex-1 rounded border border-[color:var(--color-border-strong)] bg-surface px-2 font-mono text-xs text-ink placeholder:text-ink-faint [@media(pointer:coarse)]:min-h-[44px]" />
          <button type="submit" className={`${iconBtn} border border-surface-border px-2`}>Watch</button>
        </form>
        {err && <p id={`${inputId}-err`} className="text-xs text-danger">{err}</p>}
        {!watches.length && !err && <p className={subtle}>Pin a name to see its recorded value at every step. Watches do not evaluate new expressions.</p>}
      </div>
    </section>
  );
}

/** One variable; children render only when expanded (lazy), already bounded by the recorder. */
function VariableNode({ v, depth, watched, onWatch, onInspect, inspector, position, frameId, onAnnounce }: {
  v: InspectVariable; depth: number; watched?: boolean; onWatch?(name: string): void; onInspect?(name: string): void;
  inspector?: PyInspector | null; position: number; frameId?: string; onAnnounce(s: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [prev, setPrev] = useState<PySnapshot | "none" | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const expandable = !!(v.children?.length || v.data);
  const top = depth === 0;
  const change = v.change === "new" ? "new" : v.change === "changed" ? "changed" : null;
  const shown = v.children?.length ?? 0;
  const truncation = v.truncated
    ? v.size !== undefined && shown ? `${shown} of ${v.size} items shown` : v.data ? null : "more items existed; not all were recorded"
    : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(v.value);
      setCopied(true);
      onAnnounce(`Copied the value of ${v.name}.`);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      onAnnounce("Copy failed: the browser did not allow access to the clipboard.");
    }
  };
  const showPrev = () => {
    if (prev !== undefined) { setPrev(undefined); return; }
    const s = inspector?.snapshotBefore(v.name, position, frameId, { changedOnly: true }) ?? null;
    setPrev(s ?? "none");
  };

  return (
    <li role="treeitem" aria-expanded={expandable ? open : undefined} aria-selected={false} aria-level={depth + 1} data-var={top ? v.name : undefined}
      style={{ paddingLeft: depth * 14 }}>
      <div className={`group flex min-h-[28px] items-start gap-1 rounded px-1 py-0.5 ${change && top ? "shadow-[inset_2px_0_0_rgb(var(--color-accent))]" : ""}`}>
        {expandable ? (
          <button type="button" onClick={() => setOpen((o) => !o)} className={`${iconBtn} !h-6 !min-w-6 shrink-0 !px-0`} aria-label={`${open ? "Collapse" : "Expand"} ${v.name}`}>
            {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
          </button>
        ) : <span className="w-6 shrink-0" aria-hidden />}
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 py-0.5 font-mono text-xs">
          <span className="font-semibold text-ink">{v.name}</span>
          <span className={chip}>{v.type}</span>
          <span className={`min-w-0 break-all ${change ? "rounded bg-accent-dim px-0.5 text-ink" : "text-ink"}`}>{v.value}</span>
          {change && <span className="font-sans text-[10px] font-semibold uppercase tracking-wide text-accent-muted">{change}</span>}
          {truncation && <span className="font-sans text-[10px] text-ink-muted">({truncation})</span>}
        </span>
        {top && (
          <span className="flex shrink-0 items-center">
            {v.data && onInspect && (
              <button type="button" className={iconBtn} onClick={() => onInspect(v.name)} aria-label={`Inspect ${v.name} in the data inspector`} title="Open in the data inspector">
                <Table2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            {change === "changed" && inspector && (
              <button type="button" className={iconBtn} onClick={showPrev} aria-expanded={prev !== undefined} aria-label={`Previous value of ${v.name}`} title="Show the previous recorded value">
                <History className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            {onWatch && (
              <button type="button" className={iconBtn} onClick={() => onWatch(v.name)} aria-pressed={!!watched} aria-label={watched ? `Stop watching ${v.name}` : `Watch ${v.name}`} title={watched ? "Stop watching" : "Watch at every step"}>
                {watched ? <PinOff className="h-3.5 w-3.5" aria-hidden /> : <Pin className="h-3.5 w-3.5" aria-hidden />}
              </button>
            )}
            <button type="button" className={iconBtn} onClick={() => void copy()} aria-label={`Copy the value of ${v.name}`} title="Copy value">
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            </button>
          </span>
        )}
      </div>
      {prev !== undefined && (
        <p className="ml-7 mt-0.5 font-mono text-xs text-ink-muted" data-testid="debug-prev-value">
          {prev === "none" ? <span className="font-sans">No earlier value recorded in this frame.</span>
            : <>Before: <span className="text-ink">{prev.variable.value}</span> <span className="font-sans">(step {prev.step + 1}, line {prev.line}{prev.gap ? "; some steps in between were not recorded" : ""})</span></>}
        </p>
      )}
      {open && v.data && (
        <div className="my-1 ml-7">
          <p className={subtle}>{v.data.kind} · shape ({v.data.shape.join(", ")}){v.data.truncated ? " · the preview shows part of the data" : ""}</p>
          {onInspect && <button type="button" className={`${iconBtn} mt-1 border border-surface-border px-2`} onClick={() => onInspect(v.name)}>Open the data inspector</button>}
        </div>
      )}
      {open && v.children && (
        <ul role="group" className="space-y-px">
          {v.children.map((c, i) => <VariableNode key={`${c.name}:${i}`} v={c} depth={depth + 1} inspector={inspector} position={position} frameId={frameId} onAnnounce={onAnnounce} />)}
        </ul>
      )}
    </li>
  );
}
