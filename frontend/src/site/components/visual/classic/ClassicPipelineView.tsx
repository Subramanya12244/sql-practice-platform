/**
 * The Learning view on C's stage pipeline (lib/visual/exec, `runStages`): one step per stage of every block, in pedagogical order, so a
 * CTE's body, a subquery, each set-operation branch and the main query each get their own steps (S7). Every step shows C's rows and
 * its source label. Main-query steps that match an original `visualize()` stage keep the original row board, teach card and tables (an
 * existing view, unchanged); every other step renders from C's capture. The regions keep the contract test ids and `data-step-index`.
 */
import { useMemo, type RefObject } from "react";
import type { StageRun, StageCapture } from "../../../lib/visual/exec/stageRunner";
import type { Visualization } from "../../../lib/visualize";
import type { RowTrace } from "../../../lib/visual/classic/rowTrace";
import type { ExplainDoc } from "../../../lib/visual/classic/explain";
import { blockLabel, boardStage, correlatedFromCapture, legacyLabel, legacyStageMap, timelineFromPipeline } from "../../../lib/visual/classic/viewModel";
import type { usePlayback } from "../Playback";
import { RowFlow } from "../RowFlowClassic";
import { ClassicSql } from "./ClassicSql";
import { ClassicStepBar } from "./ClassicStepBar";
import { ClassicStepRail } from "./ClassicStepRail";
import { ClassicPlayer } from "./ClassicPlayer";
import { ClassicExplain } from "./ClassicExplain";
import { ClassicTables } from "./ClassicTables";
import { ClassicTable } from "./ClassicTable";
import { ClassicCorrelatedView } from "./ClassicCorrelatedView";
import { SourceChip } from "./SourceChip";
import { useClassicStep } from "./useClassicStep";

type Pb = ReturnType<typeof usePlayback>;
const names = (c?: { columns: { name: string }[] }) => c?.columns.map((x) => x.name) ?? [];
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;

function Explain({ title, cap, items, source, reason, index }: { title: string; cap?: StageCapture; items: ExplainDoc["sections"][number]["items"]; source: import("../../../lib/visual/classic/viewModel").SourceLabel; reason?: string; index: number }) {
  return (
    <section data-testid="classic-explain" data-step-index={index} aria-label="Explanation of this step" className="vizc-explain min-w-0 space-y-1 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">{title} <SourceChip source={source} note={reason} /></p>
      {reason && <p className="text-xs text-ink-muted">{reason}</p>}
      {items.map((it) => <p key={it.id} className="text-ink">{it.text.replace(/`/g, "")}</p>)}
      {cap?.verdicts && <p className="text-xs text-ink-muted">The condition was TRUE for {plural(cap.verdicts.true, "row")}, FALSE for {plural(cap.verdicts.false, "row")} and NULL for {plural(cap.verdicts.null, "row")}; only TRUE rows are kept.</p>}
      {cap?.join && <p className="text-xs text-ink-muted">{plural(cap.join.matchedPairs, "matching pair")}; {plural(cap.join.unmatchedLeft, "left row")} and {plural(cap.join.unmatchedRight, "right row")} had no match.</p>}
      {cap?.rule && <p className="text-xs text-ink-faint">{cap.rule.note}</p>}
      {cap?.notes.map((n, i) => <p key={i} className="text-xs text-ink-muted">{n}</p>)}
    </section>
  );
}

export function ClassicPipelineView({ run, viz, trace, traceFailed, pb, body, rootRef, playerRef, reduced, doc, cards }: {
  run: StageRun & { analysis: NonNullable<StageRun["analysis"]> };
  viz: Visualization | null;
  trace?: RowTrace;
  traceFailed: boolean;
  pb: Pb;
  body: string;
  rootRef: RefObject<HTMLDivElement>;
  playerRef: RefObject<HTMLDivElement>;
  reduced: boolean;
  doc: ExplainDoc | null;
  /** The original teach cards (one per original stage): mapped steps keep their original rail label (COUNT, SUM, JOIN …). */
  cards?: readonly { label: string }[];
}) {
  const a = run.analysis;
  const tl = useMemo(() => timelineFromPipeline(a, run.stages, run.results), [a, run]);
  const map = useMemo(() => legacyStageMap(a, run.stages, viz), [a, run, viz]);
  const n = run.stages.length;
  const i = Math.min(Math.max(pb.index, 0), n - 1);
  const stage = run.stages[i];
  const cap = run.results[stage.id];
  const item = tl.items[i];
  const L = map[i];
  const legacy = useClassicStep(L >= 0 ? viz : null, trace, { index: Math.max(L, 0), count: viz?.stages.length ?? 0, playing: pb.playing });
  const titles = useMemo(() => tl.items.map((x) => x.title), [tl]);
  const labels = useMemo(() => tl.items.map((x, k) => (map[k] >= 0 && viz ? legacyLabel(viz.stages[map[k]], cards?.[map[k]]?.label) : x.label)), [tl, map, viz, cards]);
  const items = useMemo(() => (doc ? doc.sections.flatMap((s) => (s.id === "C" || s.id === "D" ? s.items : [])).filter((x) => x.refs.some((r) => r.stageId === stage.id)) : []), [doc, stage.id]);
  const block = a.blocks[stage.blockId];
  const subText = block ? a.sql.slice(block.range.start, block.range.end) : "";
  const fin = run.results[`${a.rootId}#final`] ?? run.results["main#final"];
  const label = labels[i];
  const title = `${blockLabel(a, stage.blockId)} · ${label}`;
  // the previous step of the same block feeds this one (rows in), for the board's before/after
  const prevStage = i > 0 && run.stages[i - 1].blockId === stage.blockId ? run.stages[i - 1] : undefined;
  const pseudo = useMemo(() => boardStage(a, stage, cap, prevStage ? run.results[prevStage.id] : undefined), [a, stage, cap, prevStage, run.results]);
  const prevPseudo = useMemo(() => (prevStage ? boardStage(a, prevStage, run.results[prevStage.id]) : undefined), [a, prevStage, run.results]);
  // One count source: the teach card's "Logical step n of m" is restated with the pipeline's step number and count.
  const card = useMemo(() => (legacy?.teach ? { ...legacy.teach, operation: legacy.teach.operation.replace(/^Logical step \d+ of \d+/, `Logical step ${i + 1} of ${n}`) } : null), [legacy?.teach, i, n]);
  return (
    <>
      <ClassicStepBar pb={pb} label={label} watch={playerRef} root={rootRef} />
      <div className="vizc-sql"><ClassicSql sql={body} range={item.range} stepIndex={i} /></div>
      <ClassicStepRail labels={labels} titles={titles} index={i} onSeek={(k) => pb.dispatch({ type: "seek", index: k })} groups={tl.groups} sources={tl.items.map((x) => x.source)} blocks={tl.items.map((x) => (x.blockId === a.rootId ? undefined : blockLabel(a, x.blockId)))} />
      <div ref={playerRef} className="vizc-player"><ClassicPlayer pb={pb} count={n} labels={titles} keyRoot={rootRef} /></div>
      <div className="vizc-stage" data-step-index={i} data-stage-id={stage.id}>
        <div className="vizc-board min-w-0 space-y-3">
          {legacy && viz ? (
            <RowFlow stage={legacy.stage} prev={viz.stages[L - 1]} reduced={reduced} frame={legacy.frame} stageIndex={i} speed={pb.speed} refining={!trace && !traceFailed} />
          ) : (
            // every step has a board: C's rows drawn by the original row board (the capture table is in the tables region below)
            <RowFlow stage={pseudo} prev={prevPseudo} reduced={reduced} stageIndex={i} speed={pb.speed} />
          )}
          {stage.step === "subquery-eval" && <ClassicCorrelatedView model={correlatedFromCapture(cap, subText)} />}
          {!(cap && cap.status !== "error" && cap.columns.length) && !legacy && (
            <p role="status" className="rounded border border-dashed border-surface-border px-3 py-2 text-xs text-ink-muted">{cap?.error?.message ?? item.reason ?? "No rows were captured for this step."}</p>
          )}
          {cap?.iterations && <p className="text-xs text-ink-muted">Rows added per iteration: {cap.iterations.map((it) => `${it.iteration}: ${it.rowsAdded}`).join(", ")}.</p>}
          {cap?.partitions && <ClassicTable table={{ title: "Partitions", columns: names(cap.partitions), rows: cap.partitions.rows, total: cap.partitions.rowCount ?? undefined, role: "other" }} />}
        </div>
        {card ? <ClassicExplain card={card} index={i} /> : <Explain title={title} cap={cap} items={items} source={item.source} reason={item.reason} index={i} />}
        {legacy && card && viz ? <ClassicTables stage={legacy.stage} card={card} index={i} /> : (
          <section data-testid="classic-tables" data-step-index={i} aria-label="Rows at this step" className="vizc-tables min-w-0 space-y-2">
            {(pseudo.rowsIn !== undefined || pseudo.rowsOut !== undefined) && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-testid="classic-counts">
                {pseudo.rowsIn !== undefined && <span className="rounded bg-surface-soft px-2 py-0.5 text-ink-muted">in <strong className="tabular-nums text-ink">{pseudo.rowsIn.toLocaleString()}</strong></span>}
                {pseudo.rowsOut !== undefined && <span className="rounded bg-accent-dim px-2 py-0.5 text-accent-muted">out <strong className="tabular-nums">{pseudo.rowsOut.toLocaleString()}</strong></span>}
              </p>
            )}
            {cap && cap.status !== "error" && cap.columns.length > 0 && <ClassicTable table={{ title: `${blockLabel(a, stage.blockId)} · after ${item.label}`, columns: names(cap), rows: cap.rows, total: cap.rowCount?.value, role: "output" }} />}
            {cap?.removed && <ClassicTable table={{ title: "Removed at this step", columns: names(cap.removed), rows: cap.removed.rows, total: cap.removed.rowCount ?? undefined, role: "removed" }} />}
            {cap?.sql && <details className="text-xs"><summary className="cursor-pointer text-ink-muted">Query that produced these rows</summary><pre className="mt-1 overflow-x-auto rounded bg-surface-soft p-2 font-mono text-xs text-ink">{cap.sql}</pre></details>}
          </section>
        )}
      </div>
      {fin && fin.status !== "error" && (
        <div className="vizc-final">
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">Final result ({fin.rowCount?.value ?? fin.rows.length} rows) <SourceChip source="executed" /></p>
          <ClassicTable bare table={{ columns: names(fin), rows: fin.rows, role: "other" }} />
        </div>
      )}
    </>
  );
}
