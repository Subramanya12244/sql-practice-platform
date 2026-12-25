/**
 * Data inspector for the Python Debug Studio (docs/editor-debug/briefs/E6_PY_VISUAL.md §5, §6).
 *
 * DataFrame / Series: compares the preview recorded at the current step with the closest earlier snapshot of the same name in
 * the same frame (lib/debug/dataInspect.ts `compareData`): shape, added / removed columns, dtype changes, changed cells, missing
 * values and index changes, plus before / after tables. When the line that ran in between calls a known pandas method, it says
 * "likely from <method> on line N" (a text match on that line, never a claim about what pandas did).
 * NumPy: shape, ndim, dtype, the recorded grid, the shape change since the previous value, and a broadcasting explainer for the
 * current line computed from recorded shapes only.
 * Every comparison says it is limited to the recorded preview.
 */
import { useId, useMemo, type ReactNode } from "react";
import { ExternalLink, Sigma } from "lucide-react";
import type { DebugDataPreview, DebugLocation, DebugVariable } from "../../../lib/debug/types";
import {
  arrayOperands, broadcastAll, compareData, detectTransforms, explainBroadcast, formatShape, isMissingText, missingCounts, previewScope, shapeChange,
  type DataDiff, type PyInspector, type PySnapshot, type TransformMethod,
} from "../../../lib/debug/dataInspect";
import { PanelHeader, PanelMessage, chip, eyebrow, subtle } from "../panels";

/** Where the data visualizer lives (shows each method step of a pipeline). */
export const DATA_VISUALIZER_PATH = "/visual/data";

export interface DataPanelProps {
  /** Variables of the selected frame at the current step. */
  variables: DebugVariable[];
  position: number;
  frameId?: string;
  inspector?: PyInspector | null;
  /** The current location (the line about to run), for the broadcasting explainer. */
  location: DebugLocation | null;
  /** Source text of a line (null when unknown or the code changed since the run). */
  lineText(line: number, file?: string): string | null;
  selected?: string | null;
  onSelect(name: string): void;
}

export const dataVariables = (variables: DebugVariable[]) => variables.filter((v) => !!v.data);

export function DataPanel({ variables, position, frameId, inspector, location, lineText, selected, onSelect }: DataPanelProps) {
  const list = dataVariables(variables);
  const pickId = useId();
  const current = list.find((v) => v.name === selected) ?? list[0];
  if (!current) return <PanelMessage kind="empty">No DataFrame, Series or NumPy array in this frame at this step.</PanelMessage>;
  return (
    <div data-testid="debug-data">
      <PanelHeader title="Data inspector" count={list.length > 1 ? `${list.length} values` : null}>
        {list.length > 1 && (
          <>
            <label htmlFor={pickId} className="sr-only">Value to inspect</label>
            <select id={pickId} value={current.name} onChange={(e) => onSelect(e.target.value)}
              className="min-h-[28px] rounded border border-[color:var(--color-border-strong)] bg-surface px-1.5 font-mono text-xs text-ink [@media(pointer:coarse)]:min-h-[44px]">
              {list.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.data!.kind})</option>)}
            </select>
          </>
        )}
      </PanelHeader>
      <BroadcastExplainer variables={list} location={location} lineText={lineText} />
      {current.data!.kind === "ndarray"
        ? <ArrayInspector v={current} position={position} frameId={frameId} inspector={inspector} />
        : <FrameInspector v={current} position={position} frameId={frameId} inspector={inspector} lineText={lineText} />}
    </div>
  );
}

/* ───────────── DataFrame / Series ───────────── */

interface Hint { method: TransformMethod; line: number; chained: boolean }

/** Known pandas methods on the lines that ran between two snapshots, latest line first. */
function transformHints(snap: PySnapshot, lineText: DataPanelProps["lineText"]): { hints: Hint[]; chained: boolean } {
  const hints: Hint[] = [];
  let chained = false;
  for (const l of [...snap.ranLines].reverse()) {
    const text = lineText(l.line, l.file);
    if (!text) continue;
    const found = [...new Set(detectTransforms(text))];
    if (found.length > 1) chained = true;
    for (const m of found) hints.push({ method: m, line: l.line, chained: found.length > 1 });
  }
  return { hints, chained };
}

function FrameInspector({ v, position, frameId, inspector, lineText }: { v: DebugVariable; position: number; frameId?: string; inspector?: PyInspector | null; lineText: DataPanelProps["lineText"] }) {
  const data = v.data!;
  const cmp = useMemo(() => {
    if (!inspector) return null;
    const near = inspector.snapshotBefore(v.name, position, frameId);
    if (!near?.variable.data) return { near: null, base: null, diff: null };
    let diff = compareData(near.variable.data, data);
    let base = near;
    if (diff.same) {
      // Unchanged since the previous snapshot: compare with the last snapshot that was different, when there is one.
      const changed = inspector.snapshotBefore(v.name, position, frameId, { changedOnly: true });
      if (changed?.variable.data) { base = changed; diff = compareData(changed.variable.data, data); }
    }
    return { near, base, diff };
  }, [inspector, v.name, position, frameId, data]);

  const hints = cmp?.base && !cmp.diff?.same ? transformHints(cmp.base, lineText) : { hints: [], chained: false };
  const highlight = cmp?.diff && !cmp.diff.same ? cmp.diff : null;
  return (
    <div className="space-y-3 p-3" data-testid="debug-data-frame">
      <Summary v={v} />
      {!inspector ? <p className={subtle}>Comparison with earlier steps is not available for this recording.</p>
        : !cmp?.base || !cmp.diff ? <p className={subtle} data-testid="debug-data-first">First recorded value of {v.name} in this frame: there is no earlier snapshot to compare with.</p>
          : (
            <section aria-label="Changes" className="space-y-2" data-testid="debug-data-diff">
              <p className="text-xs text-ink">
                {cmp.diff.same
                  ? <>No change within the preview since step <span className="tabular-nums">{cmp.base.step + 1}</span> (line {cmp.base.line}).</>
                  : <>Changes since step <span className="tabular-nums">{cmp.base.step + 1}</span> (line {cmp.base.line}){cmp.near && cmp.base !== cmp.near ? `; unchanged since step ${cmp.near.step + 1}` : ""}.</>}
              </p>
              {hints.hints.length > 0 && (
                <ul className="space-y-0.5" data-testid="debug-data-hints">
                  {hints.hints.slice(0, 4).map((h, i) => (
                    <li key={i} className="flex items-center gap-1.5 text-xs text-ink"><Sigma className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />likely from <code className="font-mono font-semibold">{h.method}</code> on line {h.line}</li>
                  ))}
                </ul>
              )}
              {hints.chained && (
                <p className={subtle}>
                  That line chains several steps; this view only sees the value before and after the whole line.{" "}
                  <a href={DATA_VISUALIZER_PATH} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-2">
                    The data visualizer shows each method step<ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
                  </a>.
                </p>
              )}
              {cmp.base.gap && <p className={subtle}>Some steps between these snapshots were sampled away, so other lines may also have run.</p>}
              {!cmp.diff.same && <DiffFacts d={cmp.diff} />}
            </section>
          )}
      <p className="text-[11px] text-ink-faint" data-testid="debug-data-scope">{previewScope(data.kind)}.</p>
      <div className="grid gap-3 xl:grid-cols-2">
        {cmp?.base?.variable.data && !cmp.diff?.same && (
          <section aria-label={`Before (step ${cmp.base.step + 1})`}>
            <h4 className={eyebrow}>Before · step {cmp.base.step + 1}</h4>
            <DataTable data={cmp.base.variable.data} caption={`${v.name} before, at step ${cmp.base.step + 1}`} removed={highlight?.removedColumns} />
          </section>
        )}
        <section aria-label="Now">
          <h4 className={eyebrow}>{cmp?.base && !cmp.diff?.same ? `After · step ${position + 1}` : `At step ${position + 1}`}</h4>
          <DataTable data={data} caption={`${v.name} at step ${position + 1}`} diff={highlight} />
        </section>
      </div>
    </div>
  );
}

function Summary({ v }: { v: DebugVariable }) {
  const d = v.data!;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-ink">
      <span className="font-mono font-semibold">{v.name}</span>
      <span className={chip}>{d.kind === "dataframe" ? "DataFrame" : d.kind === "series" ? "Series" : "ndarray"}</span>
      <span className="font-mono tabular-nums">shape {formatShape(d.shape)}</span>
      {d.kind === "ndarray" && <span className="font-mono tabular-nums">ndim {d.shape.length}</span>}
      {d.dtype && <span className="font-mono">dtype {d.dtype}</span>}
      {d.truncated && <span className="text-ink-muted">· the preview shows part of the data</span>}
    </p>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** The comparison as a list of plain facts (numbers first). */
function DiffFacts({ d }: { d: DataDiff }) {
  const facts: { key: string; node: ReactNode }[] = [];
  if (d.kindChanged) facts.push({ key: "kind", node: <>Changed from a {d.kindChanged.from} to a {d.kindChanged.to}.</> });
  if (d.rowsDelta !== 0 || d.colsDelta) {
    facts.push({ key: "shape", node: <>Shape <span className="font-mono tabular-nums">{formatShape(d.shape.before)} → {formatShape(d.shape.after)}</span>{d.rowsDelta !== 0 && <> ({signed(d.rowsDelta)} rows{d.colsDelta ? `, ${signed(d.colsDelta)} columns` : ""})</>}{d.rowsDelta === 0 && d.colsDelta ? <> ({signed(d.colsDelta)} columns)</> : null}.</> });
  }
  if (d.addedColumns.length) facts.push({ key: "add", node: <>Added column{d.addedColumns.length > 1 ? "s" : ""}: {d.addedColumns.map((c) => <code key={c} className="mr-1 rounded bg-accent-dim px-1 font-mono">{c}</code>)}</> });
  if (d.removedColumns.length) facts.push({ key: "rm", node: <>Removed column{d.removedColumns.length > 1 ? "s" : ""}: {d.removedColumns.map((c) => <code key={c} className="mr-1 rounded border border-surface-border px-1 font-mono line-through">{c}</code>)}</> });
  for (const t of d.dtypeChanges) facts.push({ key: `dt:${t.column}`, node: <>dtype of <code className="font-mono">{t.column}</code>: <span className="font-mono">{t.from} → {t.to}</span></> });
  if (d.index && (d.index.added.length || d.index.removed.length || d.index.reordered)) {
    const parts: string[] = [];
    if (d.index.added.length) parts.push(`${plural(d.index.added.length, "label")} added (${d.index.added.slice(0, 5).join(", ")}${d.index.added.length > 5 ? ", …" : ""})`);
    if (d.index.removed.length) parts.push(`${plural(d.index.removed.length, "label")} removed (${d.index.removed.slice(0, 5).join(", ")}${d.index.removed.length > 5 ? ", …" : ""})`);
    if (d.index.reordered) parts.push("rows reordered");
    facts.push({ key: "idx", node: <>Index: {parts.join("; ")}.</> });
  }
  const cells = d.changedCells.length + d.changedCellsMore;
  if (cells) facts.push({ key: "cells", node: <>{plural(cells, "cell")} changed in the overlapping preview.</> });
  return (
    <div className="space-y-2">
      {facts.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink" data-testid="debug-data-facts">{facts.map((f) => <li key={f.key}>{f.node}</li>)}</ul>}
      {d.changedCells.length > 0 && (
        <details className="text-xs">
          <summary className="min-h-[32px] cursor-pointer py-1 text-ink-muted [@media(pointer:coarse)]:min-h-[44px]">Changed cells ({cells})</summary>
          <ul className="max-h-40 space-y-0.5 overflow-auto font-mono text-ink" data-testid="debug-data-cells">
            {d.changedCells.map((c, i) => <li key={i}>row {c.index}, {c.column}: {c.before} → {c.after}</li>)}
            {d.changedCellsMore > 0 && <li className="font-sans text-ink-muted">and {d.changedCellsMore} more</li>}
          </ul>
        </details>
      )}
      {d.missing.some((m) => m.before || m.after) && (
        <div>
          <h4 className={eyebrow}>Missing values per column{d.missingExact ? "" : " (in the preview)"}</h4>
          <table className="border-collapse font-mono text-xs" data-testid="debug-data-missing">
            <caption className="sr-only">Missing values before and after</caption>
            <thead><tr><th scope="col" className="px-2 text-left font-normal text-ink-faint">column</th><th scope="col" className="px-2 text-right font-normal text-ink-faint">before</th><th scope="col" className="px-2 text-right font-normal text-ink-faint">after</th></tr></thead>
            <tbody>
              {d.missing.filter((m) => m.before || m.after).map((m) => (
                <tr key={m.column}>
                  <th scope="row" className="px-2 text-left font-normal text-ink">{m.column}</th>
                  <td className="px-2 text-right tabular-nums text-ink">{m.before ?? "–"}</td>
                  <td className={`px-2 text-right tabular-nums ${m.before !== m.after ? "font-semibold text-ink" : "text-ink"}`}>{m.after ?? "–"}{m.before !== m.after && m.before !== null && m.after !== null ? ` (${signed(m.after - m.before)})` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** A missing cell: muted italic chip, never confused with the text "NA". */
function MissingCell({ text }: { text: string }) {
  return <span className="rounded bg-surface-overlay px-1 italic text-ink-faint" title="missing value">{text === "<NA>" ? "NA" : text}<span className="sr-only"> (missing)</span></span>;
}

/** A recorded DataFrame / Series / ndarray preview. Added columns and changed cells are marked with text for screen readers. */
export function DataTable({ data, caption, diff, removed }: { data: DebugDataPreview; caption: string; diff?: DataDiff | null; removed?: string[] }) {
  const cols = data.kind === "series" ? [data.columns?.[0] ?? "value"] : data.columns ?? (data.rows?.[0]?.map((_, i) => String(i)) ?? []);
  const dtypes = data.dtypes ?? (data.dtype && data.kind === "series" ? [data.dtype] : undefined);
  const added = new Set(diff?.addedColumns ?? []);
  const gone = new Set(removed ?? []);
  const changed = new Set((diff?.changedCells ?? []).map((c) => `${c.index}\u0000${c.column}`));
  const miss = missingCounts(data);
  if (!data.rows?.length) return <p className={subtle}>No rows in the recorded preview{data.shape[0] === 0 ? " (it is empty)" : ""}.</p>;
  return (
    // Focusable so keyboard users can scroll a wide or long preview (the region is named by the table caption).
    <div className="max-h-64 overflow-auto rounded border border-surface-border focus-visible:outline-2" tabIndex={0} role="region" aria-label={caption}>
      <table className="border-collapse text-left font-mono text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-overlay">
          <tr>
            {data.index && <th scope="col" className="px-2 py-0.5 font-normal text-ink-faint">index</th>}
            {data.kind === "ndarray" && !data.index && data.shape.length > 1 && <th scope="col" className="px-2 py-0.5 font-normal text-ink-faint"><span className="sr-only">row</span></th>}
            {cols.map((c, i) => (
              <th key={i} scope="col" className={`whitespace-nowrap px-2 py-0.5 text-ink ${added.has(c) ? "bg-accent-dim" : ""} ${gone.has(c) ? "line-through" : ""}`}>
                {c}{dtypes?.[i] && <span className="ml-1 font-normal text-ink-faint">{dtypes[i]}</span>}
                {added.has(c) && <span className="ml-1 font-sans text-[10px] font-semibold uppercase text-accent-muted">added</span>}
                {gone.has(c) && <span className="sr-only"> (removed)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r, i) => {
            const label = data.index?.[i] ?? String(i);
            return (
              <tr key={i} className="odd:bg-surface-overlay/40">
                {data.index && <th scope="row" className="px-2 py-0.5 font-normal text-ink-faint">{data.index[i]}</th>}
                {data.kind === "ndarray" && !data.index && data.shape.length > 1 && <th scope="row" className="px-2 py-0.5 font-normal tabular-nums text-ink-faint">{i}</th>}
                {r.map((c, k) => {
                  const ch = changed.has(`${label}\u0000${cols[k]}`);
                  return (
                    <td key={k} className={`whitespace-nowrap px-2 py-0.5 text-ink ${ch || added.has(cols[k]) ? "bg-accent-dim" : ""}`} title={c && c.length > 18 ? c : undefined}>
                      {isMissingText(c) ? <MissingCell text={c ?? "None"} /> : c}
                      {ch && <span className="sr-only"> (changed)</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {data.missing && miss?.exact && (
            <tr className="border-t border-surface-border">
              {data.index && <th scope="row" className="px-2 py-0.5 font-sans font-normal text-ink-faint">missing</th>}
              {data.missing.map((m, k) => <td key={k} className="px-2 py-0.5 tabular-nums text-ink-muted">{m}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────── NumPy ───────────── */

const CHANGE_TEXT: Record<ReturnType<typeof shapeChange>, string> = {
  same: "same shape",
  reshape: "same number of elements, new shape (a reshape)",
  transpose: "axes reversed (a transpose)",
  resize: "a different number of elements",
};

function ArrayInspector({ v, position, frameId, inspector }: { v: DebugVariable; position: number; frameId?: string; inspector?: PyInspector | null }) {
  const data = v.data!;
  const prev = useMemo(() => inspector?.snapshotBefore(v.name, position, frameId, { changedOnly: true }) ?? null, [inspector, v.name, position, frameId]);
  const before = prev?.variable.data?.kind === "ndarray" ? prev.variable.data : null;
  const change = before ? shapeChange(before.shape, data.shape) : null;
  return (
    <div className="space-y-3 p-3" data-testid="debug-data-array">
      <Summary v={v} />
      {before && prev && (
        <p className="text-xs text-ink" data-testid="debug-array-change">
          {change === "same"
            ? <>Values changed since step {prev.step + 1} (line {prev.line}); the shape stayed <span className="font-mono">{formatShape(data.shape)}</span>{before.dtype && data.dtype && before.dtype !== data.dtype ? <>, dtype <span className="font-mono">{before.dtype} → {data.dtype}</span></> : null}.</>
            : <>Shape <span className="font-mono tabular-nums">{formatShape(before.shape)} → {formatShape(data.shape)}</span> since step {prev.step + 1} (line {prev.line}): {CHANGE_TEXT[change!]}.{before.dtype && data.dtype && before.dtype !== data.dtype ? <> dtype <span className="font-mono">{before.dtype} → {data.dtype}</span>.</> : null}</>}
        </p>
      )}
      {!prev && inspector && <p className={subtle}>No earlier, different value of {v.name} in this frame.</p>}
      <DataTable data={data} caption={`${v.name} at step ${position + 1}`} />
      {data.shape.length > 2 && <p className={subtle}>Arrays with more than 2 dimensions are previewed as their first 2-D slice.</p>}
      <p className="text-[11px] text-ink-faint">{previewScope("ndarray").replace("Compared within", "Shown from")}.</p>
    </div>
  );
}

/** Broadcasting on the current line, from the recorded shapes of the arrays it uses (an explanation, not a runtime trace). */
function BroadcastExplainer({ variables, location, lineText }: { variables: DebugVariable[]; location: DebugLocation | null; lineText: DataPanelProps["lineText"] }) {
  const info = useMemo(() => {
    if (!location) return null;
    const text = lineText(location.line, location.file);
    if (!text) return null;
    const arrays = variables.filter((v) => v.data?.kind === "ndarray").map((v) => ({ name: v.name, shape: v.data!.shape }));
    const ops = arrayOperands(text, arrays);
    const shapes = ops.map((o) => o.shape);
    if (ops.length < 2 || shapes.every((s) => formatShape(s) === formatShape(shapes[0]))) return null;
    const result = broadcastAll(shapes);
    return { ops, result, steps: ops.length === 2 ? explainBroadcast(shapes[0], shapes[1]) : [] };
  }, [variables, location, lineText]);
  if (!info || !location) return null;
  return (
    <section className="m-3 rounded border border-surface-border bg-surface-overlay p-2.5 text-xs" aria-label="Broadcasting on this line" data-testid="debug-broadcast">
      <h4 className={eyebrow}>Broadcasting on line {location.line}</h4>
      <p className="text-ink">
        {info.ops.map((o, i) => <span key={o.name}>{i > 0 && (i === info.ops.length - 1 ? " and " : ", ")}<code className="font-mono">{o.name}</code> <span className="font-mono tabular-nums">{formatShape(o.shape)}</span></span>)}
        {info.result.ok
          ? <>: the result has shape <span className="font-mono font-semibold tabular-nums">{formatShape(info.result.shape)}</span>.</>
          : <>: these shapes are not compatible ({info.result.reason}), so NumPy raises an error here.</>}
      </p>
      {info.steps.length > 0 && <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-ink-muted">{info.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
      <p className="mt-1 text-[11px] text-ink-faint">Explanation from recorded shapes; it is not a runtime trace of the operation.</p>
    </section>
  );
}
