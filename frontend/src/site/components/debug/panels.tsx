/**
 * Debug Studio panels (lazy chunk, used only by DebugStudio.tsx). Each panel renders one part of `DebugState` and nothing else:
 * values come from the adapter's real run, bounds come from lib/debug/types.ts, and anything not recorded or not run says so.
 * No hover-only information: every badge and change marker is text, so it reads the same on touch screens and to screen readers.
 */
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { AlertTriangle, Ban, CornerDownRight, CornerUpLeft, Ellipsis, Info, Layers, Loader2, LogIn, MessageSquareText, Terminal } from "lucide-react";
import { Null } from "../ledger/Null";
import { lineDiagnosticRange, type EditorApi } from "../../lib/editor/api";
import { PREVIEW_ROWS, type DebugAdapter, type DebugBreakpoint, type DebugCapabilities, type DebugError, type DebugPlan, type DebugPlanNode, type DebugRelation, type DebugStageDetail, type DebugState, type DebugTimelineEvent, type DebugUnit } from "../../lib/debug/types";

export const subtle = "text-xs text-ink-muted";
export const eyebrow = "mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint";
/** Coarse pointers (fingers) get 44 px targets even on compact rows. */
export const coarse44 = "[@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px]";
/** A small muted label for a type or a kind (never colour alone: it is text). */
export const chip = "inline-flex items-center rounded border border-surface-border bg-surface-overlay px-1 font-sans text-[10px] leading-4 text-ink-muted";
export const touchBtn = "inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-control px-2.5 text-xs font-medium text-ink-muted hover:bg-hover/5 hover:text-ink focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50";

/**
 * The same header on every Debug Studio panel: a small uppercase title, an optional count (tabular figures) and quiet actions.
 * Sticky so the title stays visible while the panel scrolls.
 */
export function PanelHeader({ title, count, children, id }: { title: string; count?: number | string | null; children?: ReactNode; id?: string }) {
  return (
    <div className="sticky top-0 z-10 flex min-h-[32px] items-center gap-2 border-b border-surface-border bg-surface-raised px-3 py-1">
      <h3 id={id} className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {title}
        {count !== undefined && count !== null && <><span className="sr-only">, </span><span className="ml-1.5 font-mono font-normal normal-case tabular-nums text-ink-muted">{count}</span></>}
      </h3>
      {children && <div className="ml-auto flex items-center gap-1">{children}</div>}
    </div>
  );
}

const MESSAGE_ICON: Record<"empty" | "loading" | "error" | "unsupported", ComponentType<{ className?: string }>> = { empty: Info, loading: Loader2, error: AlertTriangle, unsupported: Ban };

/** Loading, empty, error and unsupported states, in plain words, with an icon that repeats (never replaces) the text. */
export function PanelMessage({ kind, children, testId }: { kind: "empty" | "loading" | "error" | "unsupported"; children: ReactNode; testId?: string }) {
  const Icon = MESSAGE_ICON[kind];
  return (
    <div className={`flex items-start gap-2 p-3 text-xs ${kind === "error" ? "text-danger" : "text-ink-muted"}`} data-testid={testId} data-state={kind} role={kind === "loading" ? "status" : undefined}>
      <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${kind === "loading" ? "motion-safe:animate-spin" : ""}`} aria-hidden />
      <div className="min-w-0 space-y-1">{children}</div>
    </div>
  );
}

/** One cell value as text; NULL gets the ledger's NULL glyph so it is never confused with the string "null" or an empty string. */
function Cell({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <Null />;
  if (typeof v === "object") { const s = JSON.stringify(v); return <>{s.length > 120 ? `${s.slice(0, 119)}…` : s}</>; }
  const s = String(v);
  return <>{s.length > 120 ? `${s.slice(0, 119)}…` : s}</>;
}

/** A bounded relation preview: at most PREVIEW_ROWS rows, column types in the header, an honest row count. */
export function RelationTable({ rel, caption }: { rel: DebugRelation; caption: string }) {
  const rows = rel.rows.slice(0, PREVIEW_ROWS);
  const count = rel.rowCount === null ? "unknown number of rows" : `${rel.exact ? "" : "about "}${rel.rowCount} row${rel.rowCount === 1 ? "" : "s"}`;
  return (
    <div className="min-w-0">
      <div className="max-h-72 overflow-auto rounded border border-surface-border">
        <table className="w-full border-collapse text-left font-mono text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-surface-overlay">
            <tr>{rel.columns.map((c, i) => (
              <th key={i} scope="col" className="whitespace-nowrap border-b border-surface-border px-2 py-1 font-semibold text-ink">
                {c.name}{c.type && <span className="ml-1 font-normal text-ink-faint">{c.type}</span>}
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="odd:bg-surface-overlay/40">
                {rel.columns.map((_, j) => <td key={j} className="whitespace-nowrap border-b border-surface-border/60 px-2 py-0.5 text-ink">{<Cell v={r[j]} />}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={`mt-1 ${subtle}`}>{count}{rel.truncated || rows.length < rel.rows.length ? ` · showing the first ${rows.length}` : ""}</p>
    </div>
  );
}

/* ───────────── SQL: stages ───────────── */

const LABEL_TEXT: Record<DebugUnit["label"], string> = { executed: "executed", derived: "derived", illustrative: "illustrative" };
const LABEL_CLASS: Record<DebugUnit["label"], string> = {
  executed: "border-success/50 text-success",
  derived: "border-accent/50 text-accent",
  illustrative: "border-[color:var(--color-border-strong)] text-ink-muted",
};

const rowsText = (n: number | null | undefined) => (n === null || n === undefined ? "?" : String(n));

/** The stage list: one button per logical checkpoint, the current one marked in text and with aria-current. */
export function UnitsPanel({ units, position, onGo, disabled }: { units: DebugUnit[]; position: number; onGo(i: number): void; disabled: boolean }) {
  if (!units.length) return <p className={`p-3 ${subtle}`}>No stages yet. Start the session to inspect the query stage by stage.</p>;
  return (
    <ol className="space-y-1 p-2" data-testid="debug-units" aria-label="Stages">
      {units.map((u, i) => {
        const cur = i === position;
        return (
          <li key={u.id}>
            <button type="button" disabled={disabled} onClick={() => onGo(i)} aria-current={cur ? "step" : undefined} data-current={cur ? "true" : undefined}
              className={`flex min-h-[44px] w-full flex-col items-start gap-0.5 rounded-control border px-2 py-1.5 text-left text-xs ${cur ? "border-ink bg-hover/10" : "border-transparent hover:bg-hover/5"}`}>
              <span className="flex w-full flex-wrap items-center gap-1.5">
                {cur && <span className="font-semibold text-ink">Current:</span>}
                <span className="font-medium text-ink">{u.title}</span>
                <span className={`rounded border px-1 text-[10px] uppercase tracking-wide ${LABEL_CLASS[u.label]}`}>{LABEL_TEXT[u.label]}</span>
                {u.block && u.block !== "main" && <span className="text-[10px] text-ink-faint">in {u.block}</span>}
              </span>
              <span className="font-mono tabular-nums text-ink-muted" data-testid="debug-unit-rows">
                {rowsText(u.inputRows)} in → {rowsText(u.outputRows)} out
              </span>
              {u.label === "illustrative" && u.reason && <span className="text-ink-muted">Not run: {u.reason}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** What the selected stage did, its bounded output, removed rows, verdicts and join cardinalities. */
export function StageDetailPanel({ stage, unit, notes }: { stage: DebugStageDetail | null | undefined; unit: DebugUnit | undefined; notes: string[] }) {
  if (!stage) return <div className="p-3"><p className={subtle}>Select a stage to see its rows.</p><Notes notes={notes} /></div>;
  const j = stage.join;
  return (
    <div className="space-y-3 p-3" data-testid="debug-stage-detail">
      {unit && <h3 className="text-sm font-semibold text-ink">{unit.title}</h3>}
      <p className="text-sm text-ink">{stage.explanation}</p>
      {stage.error && <p role="alert" className="text-sm text-danger">{stage.error}</p>}
      {stage.warnings.length > 0 && (
        <ul className="space-y-1" aria-label="Warnings">
          {stage.warnings.map((w, i) => <li key={i} className="rounded border border-warn/50 bg-warn/10 px-2 py-1 text-xs text-ink"><span className="font-semibold">Warning: </span>{w}</li>)}
        </ul>
      )}
      {stage.verdicts && (
        <p className="font-mono text-xs tabular-nums text-ink" data-testid="debug-verdicts">
          Condition was TRUE for {stage.verdicts.true}, FALSE for {stage.verdicts.false}, NULL (unknown) for {stage.verdicts.null} row(s). Only TRUE rows are kept.
        </p>
      )}
      {j && <JoinBar join={j} />}
      {stage.output && <section><h4 className={eyebrow}>Rows after this stage</h4><RelationTable rel={stage.output} caption="Rows after this stage" /></section>}
      {stage.removed && <section><h4 className={eyebrow}>Rows removed here</h4><RelationTable rel={stage.removed} caption="Rows removed by this stage" /></section>}
      {stage.partitions && <section><h4 className={eyebrow}>Partitions</h4><RelationTable rel={stage.partitions} caption="Window partitions" /></section>}
      {stage.iterations && stage.iterations.length > 0 && (
        <section><h4 className={eyebrow}>Recursive iterations</h4>
          <ol className="font-mono text-xs text-ink">{stage.iterations.map((it) => <li key={it.iteration}>Iteration {it.iteration}: {it.rowsAdded} row(s) added</li>)}</ol>
        </section>
      )}
      <Notes notes={[...stage.notes, ...notes]} />
    </div>
  );
}

/** Matched pairs against unmatched rows on each side, as numbers first and a proportional bar second. */
function JoinBar({ join }: { join: NonNullable<DebugStageDetail["join"]> }) {
  const total = Math.max(1, join.matchedPairs + join.unmatchedLeft + join.unmatchedRight);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <section data-testid="debug-join">
      <h4 className={eyebrow}>Join{join.kind ? ` (${join.kind})` : ""}</h4>
      <p className="font-mono text-xs tabular-nums text-ink">
        {join.leftRows} left row(s), {join.rightRows} right row(s): {join.matchedPairs} matched pair(s), {join.unmatchedLeft} unmatched left, {join.unmatchedRight} unmatched right.
      </p>
      <div className="mt-1 flex h-2 w-full overflow-hidden rounded bg-surface-overlay" aria-hidden>
        <span className="bg-success" style={{ width: pct(join.matchedPairs) }} />
        <span className="bg-warn" style={{ width: pct(join.unmatchedLeft) }} />
        <span className="bg-danger/70" style={{ width: pct(join.unmatchedRight) }} />
      </div>
    </section>
  );
}

export function Notes({ notes }: { notes: string[] }) {
  const list = [...new Set(notes)].filter(Boolean);
  if (!list.length) return null;
  return (
    <section aria-label="Notes about this view">
      <h4 className={eyebrow}>Notes</h4>
      <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-muted">{list.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </section>
  );
}

/* ───────────── timeline ───────────── */

/** How many events are rendered around the current position (the rest stay in state, not in the DOM). */
export const TIMELINE_WINDOW = 200;

/** The slice of the timeline to render: TIMELINE_WINDOW events centred on the current position (pure, for tests). */
export function timelineWindow(events: DebugTimelineEvent[], position: number, size = TIMELINE_WINDOW): { start: number; end: number } {
  if (events.length <= size) return { start: 0, end: events.length };
  let at = events.findIndex((e) => e.index >= position);
  if (at < 0) at = events.length - 1;
  const start = Math.max(0, Math.min(events.length - size, at - Math.floor(size / 2)));
  return { start, end: start + size };
}

/** Timeline event kinds: an icon plus a short word, so the kind never depends on the icon alone. */
const EVENT_KIND: Record<DebugTimelineEvent["kind"], { icon: ComponentType<{ className?: string }>; text: string }> = {
  line: { icon: CornerDownRight, text: "line" },
  call: { icon: LogIn, text: "call" },
  return: { icon: CornerUpLeft, text: "return" },
  exception: { icon: AlertTriangle, text: "exception" },
  output: { icon: Terminal, text: "output" },
  stage: { icon: Layers, text: "stage" },
  log: { icon: MessageSquareText, text: "logpoint" },
  gap: { icon: Ellipsis, text: "gap" },
};

export function TimelinePanel({ events, position, onGo, disabled }: { events: DebugTimelineEvent[]; position: number; onGo(i: number): void; disabled: boolean }) {
  const [shift, setShift] = useState(0);
  useEffect(() => { setShift(0); }, [position]);
  const base = useMemo(() => timelineWindow(events, position), [events, position]);
  if (!events.length) return <PanelMessage kind="empty" testId="debug-timeline">The timeline fills in once the session starts: one row per recorded step or stage.</PanelMessage>;
  const start = Math.max(0, Math.min(events.length - (base.end - base.start), base.start + shift));
  const end = Math.min(events.length, start + (base.end - base.start));
  const slice = events.slice(start, end);
  const step = Math.floor(TIMELINE_WINDOW / 2);
  return (
    <div className="p-2" data-testid="debug-timeline">
      {start > 0 && <button type="button" className={touchBtn} onClick={() => setShift((s) => s - step)}>Show earlier ({start} not shown)</button>}
      <ol aria-label="Timeline" className="space-y-px">
        {slice.map((e, i) => {
          const cur = e.index === position;
          const kind = EVENT_KIND[e.kind];
          const Icon = kind.icon;
          return (
            <li key={`${e.kind}:${e.index}:${i}`} data-kind={e.kind}>
              {e.kind === "gap" ? (
                // Not a step: what was not recorded, and how to get past it.
                <div className="flex items-start gap-2 rounded border border-dashed border-surface-border px-2 py-1 text-xs text-ink-muted">
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <p className="min-w-0"><span className="font-medium text-ink">Gap: </span>{e.label}. <span className="text-ink-faint">Step commands stop at a gap; Continue to a breakpoint or pick a later row.</span></p>
                </div>
              ) : (
                <button type="button" disabled={disabled} onClick={() => onGo(e.index)} aria-current={cur ? "step" : undefined}
                  className={`flex min-h-[32px] w-full items-center gap-2 rounded px-2 text-left font-mono text-xs ${coarse44} ${cur ? "bg-hover/10 font-semibold text-ink shadow-[inset_2px_0_0_rgb(var(--color-ink))]" : "text-ink-muted hover:bg-hover/5 hover:text-ink"}`}>
                  <span className="w-10 shrink-0 text-right tabular-nums text-ink-faint">{e.index + 1}</span>
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${e.kind === "exception" ? "text-danger" : ""}`} aria-hidden />
                  <span className="w-16 shrink-0 font-sans text-[10px] uppercase tracking-wide">{kind.text}</span>
                  <span className="min-w-0 truncate" title={`${e.label}${e.line ? ` · line ${e.line}` : ""}`}>{e.label}{e.line && !/^Line \d/.test(e.label) ? ` · line ${e.line}` : ""}{e.file ? ` · ${e.file}` : ""}</span>
                  {cur && <span className="sr-only">(current)</span>}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {end < events.length && <button type="button" className={touchBtn} onClick={() => setShift((s) => s + step)}>Show later ({events.length - end} not shown)</button>}
    </div>
  );
}

/* ───────────── output, errors ───────────── */

/** Program output and logpoint messages, kept apart: logpoints never write to the program's stdout. */
export function OutputPanel({ output, logs }: { output: string; logs?: string[] }) {
  const lines = output ? output.replace(/\n$/, "").split("\n").length : 0;
  return (
    <div data-testid="debug-output">
      <section aria-labelledby="dbg-out-stdout">
        <PanelHeader id="dbg-out-stdout" title="Program output" count={output ? `${lines} line${lines === 1 ? "" : "s"}` : null} />
        <div className="p-3">
          {output ? <pre tabIndex={0} className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-overlay p-2 font-mono text-xs text-ink focus-visible:outline-2">{output}</pre>
            : <p className={subtle}>Nothing printed up to this point of the run.</p>}
        </div>
      </section>
      {logs !== undefined && (
        <section aria-labelledby="dbg-out-logs">
          <PanelHeader id="dbg-out-logs" title="Logpoint messages" count={logs.length} />
          <div className="p-3">
            {logs.length ? <ol className="max-h-48 space-y-0.5 overflow-auto font-mono text-xs text-ink">{logs.map((l, i) => <li key={i} className="flex gap-2"><MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden /><span className="min-w-0 break-words">{l}</span></li>)}</ol>
              : <p className={subtle}>No logpoint messages yet. A breakpoint with a log message records a line here instead of stopping.</p>}
          </div>
        </section>
      )}
    </div>
  );
}

/** Errors with a jump to the source: SQL by offsets, Python by line (only in the file the editor shows). */
export function ErrorsPanel({ error, source, editorApi, activeFile, stale }: { error: DebugError | null | undefined; source: string; editorApi: EditorApi | null; activeFile?: string; stale: boolean }) {
  if (!error) return <p className={`p-3 ${subtle}`}>No errors.</p>;
  const loc = error.location;
  const sameFile = !loc?.file || !activeFile || loc.file === activeFile;
  const range = !loc || !sameFile || stale ? null
    : loc.from !== undefined && loc.to !== undefined ? { from: loc.from, to: loc.to }
    : lineDiagnosticRange(source, loc.line);
  return (
    <div className="space-y-2 p-3" data-testid="debug-error">
      <p className="text-sm text-danger"><span className="font-semibold">{error.type}</span>: {error.message}</p>
      {error.explanation && <p className="text-sm text-ink">{error.explanation}</p>}
      {loc && (range && editorApi?.revealRange
        ? <button type="button" className={touchBtn} onClick={() => editorApi.revealRange?.(range.from, range.to)}>Go to {loc.file && activeFile ? `${loc.file}, ` : ""}line {loc.line}</button>
        : <p className={subtle}>At {loc.file ? `${loc.file}, ` : ""}line {loc.line}{stale ? " (in the earlier version of the code)" : ""}.</p>)}
      {error.raw && (
        <details>
          <summary className="min-h-[44px] cursor-pointer py-2 text-xs text-ink-muted">Raw message</summary>
          <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded bg-surface-overlay p-2 font-mono text-xs text-ink">{error.raw}</pre>
        </details>
      )}
    </div>
  );
}

/* ───────────── breakpoints ───────────── */

export function BreakpointsPanel({ list, caps, language, onUpdate, onRemove }: { list: DebugBreakpoint[]; caps: DebugCapabilities; language: "sql" | "python"; onUpdate(id: string, patch: Partial<DebugBreakpoint>): void; onRemove(id: string): void }) {
  const noun = language === "sql" ? "checkpoint" : "breakpoint";
  return (
    <div className="space-y-2 p-3" data-testid="debug-breakpoints">
      <p className={subtle}>
        {language === "sql"
          ? "Checkpoints mark lines of the query; Continue moves to the next stage that starts on a checkpointed line. Click the editor gutter or press F9 (Alt+Shift+B) at a line."
          : "Click the editor gutter or press F9 (Alt+Shift+B) at a line. Breakpoints set before Start are always recorded; Restart after adding one to be sure it is."}
      </p>
      {!list.length ? <p className={subtle}>No {noun}s.</p> : (
        <ul className="space-y-2">
          {list.map((b) => (
            <li key={b.id} className="space-y-1 rounded border border-surface-border p-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[44px] items-center gap-2">
                  <input type="checkbox" checked={b.enabled} onChange={(e) => onUpdate(b.id, { enabled: e.target.checked })} className="h-4 w-4" />
                  <span className="font-mono text-ink">{b.file ? `${b.file}:` : "Line "}{b.line}</span>
                </label>
                <button type="button" className={`${touchBtn} ml-auto`} onClick={() => onRemove(b.id)} aria-label={`Remove ${noun} at line ${b.line}`}>Remove</button>
              </div>
              {caps.conditionalBreakpoints && <Field label="Condition (Python expression)" value={b.condition ?? ""} onCommit={(v) => onUpdate(b.id, { condition: v || undefined })} />}
              {caps.hitCountBreakpoints && <Field label="Stop from hit number" type="number" value={b.hitCount ? String(b.hitCount) : ""} onCommit={(v) => onUpdate(b.id, { hitCount: v ? Math.max(1, Math.floor(Number(v))) || undefined : undefined })} />}
              {caps.logpoints && <Field label="Log message instead of stopping (f-string body)" value={b.logMessage ?? ""} onCommit={(v) => onUpdate(b.id, { logMessage: v || undefined })} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A text field that commits on blur or Enter, so each keystroke does not re-send the breakpoint list. */
function Field({ label, value, onCommit, type = "text" }: { label: string; value: string; onCommit(v: string): void; type?: "text" | "number" }) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-ink-muted">{label}</span>
      <input type={type} min={type === "number" ? 1 : undefined} value={v} onChange={(e) => setV(e.target.value)}
        onBlur={() => { if (v !== value) onCommit(v.trim()); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (v !== value) onCommit(v.trim()); } }}
        className="min-h-[36px] rounded border border-[color:var(--color-border-strong)] bg-surface px-2 font-mono text-xs text-ink" />
    </label>
  );
}

/* ───────────── plan (SQL) ───────────── */

/** PostgreSQL's physical plan, separate from the logical stages. ANALYZE runs the query, so it needs its own explicit press. */
export function PlanPanel({ adapter }: { adapter: DebugAdapter }) {
  const [plan, setPlan] = useState<DebugPlan | null>(null);
  const [busy, setBusy] = useState<false | "plain" | "analyze">(false);
  const ask = async (analyze: boolean) => {
    if (!adapter.explain) return;
    setBusy(analyze ? "analyze" : "plain");
    try { setPlan(await adapter.explain({ analyze })); }
    catch (e) { setPlan({ ok: false, analyze, root: null, message: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 p-3" data-testid="debug-plan">
      <p className={subtle}>The physical plan is how PostgreSQL would execute the query. It is not the same as the logical stages: the planner may reorder joins and filters.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={touchBtn} disabled={!!busy} onClick={() => void ask(false)}>{busy === "plain" && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden />}Show plan (EXPLAIN)</button>
        <button type="button" className={touchBtn} disabled={!!busy} onClick={() => void ask(true)}>{busy === "analyze" && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden />}Run EXPLAIN ANALYZE</button>
      </div>
      <p className={subtle}>EXPLAIN ANALYZE runs the query (inside a rolled-back, read-only transaction) to measure real row counts and times.</p>
      <div aria-live="polite">
        {plan && !plan.ok && <p className="text-sm text-danger">{plan.message ?? "The plan is not available."}</p>}
        {plan?.ok && plan.root && (
          <>
            {plan.message && <p className="text-xs text-ink">{plan.message}</p>}
            <p className={subtle}>{plan.analyze ? "EXPLAIN ANALYZE: this ran the query." : "EXPLAIN: estimates only; the query did not run."}{plan.planningMs !== undefined ? ` Planning ${plan.planningMs.toFixed(2)} ms.` : ""}{plan.executionMs !== undefined ? ` Execution ${plan.executionMs.toFixed(2)} ms.` : ""}</p>
            <ul role="tree" aria-label="Execution plan" className="font-mono text-xs"><PlanNodeView node={plan.root} /></ul>
          </>
        )}
      </div>
    </div>
  );
}

function PlanNodeView({ node }: { node: DebugPlanNode }) {
  const facts: ReactNode[] = [`est. ${node.estimatedRows} row(s)`];
  if (node.totalCost !== undefined) facts.push(`cost ${node.totalCost}`);
  if (node.actualRows !== undefined) facts.push(`actual ${node.actualRows} row(s)${node.loops && node.loops > 1 ? ` × ${node.loops} loops` : ""}`);
  if (node.actualMs !== undefined) facts.push(`${node.actualMs.toFixed(2)} ms`);
  return (
    <li role="treeitem" aria-expanded={node.children.length ? true : undefined} aria-selected={false} className="my-1 border-l border-surface-border pl-2">
      <span className="font-semibold text-ink">{node.type}</span>{node.joinType && <span className="text-ink-muted"> ({node.joinType})</span>}{node.relation && <span className="text-ink"> on {node.relation}</span>}
      <span className="ml-2 text-ink-muted">{facts.join(" · ")}</span>
      {node.help && <p className="font-sans text-ink-muted">{node.help}</p>}
      {node.children.length > 0 && <ul role="group" className="pl-3">{node.children.map((c) => <PlanNodeView key={c.id} node={c} />)}</ul>}
    </li>
  );
}

/** Plain status text, always visible, announced politely. */
export function statusText(s: DebugState | null, language: "sql" | "python", loadError: string | null, breakpointIds: string[] = []): string {
  if (loadError) return `The debugger did not load: ${loadError}`;
  if (!s) return "Loading the debugger…";
  const line = s.location?.line;
  switch (s.status) {
    case "idle": return "Ready. Press Start.";
    case "initializing": return language === "sql" ? "Running the stage queries…" : "Recording the run…";
    case "running": return "Running…";
    case "paused":
      return language === "sql"
        ? `Stage ${s.position + 1} of ${s.total}.`
        : `Paused at step ${s.position + 1} of ${s.total}${line ? `, line ${line}` : ""}${s.stopReason && breakpointIds.includes(s.stopReason) ? " (breakpoint)" : s.stopReason === "exception" ? " (exception)" : ""}.`;
    case "completed": return language === "sql" ? `At the final stage (${s.total} of ${s.total}).` : `End of the recorded run${line ? `, line ${line}` : ""}.`;
    case "failed": return `Stopped with an error${s.error ? `: ${s.error.type}` : ""}.`;
    case "cancelled": return "Stopped.";
    case "disposed": return "Closed.";
  }
}
