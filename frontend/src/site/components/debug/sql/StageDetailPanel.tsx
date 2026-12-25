/**
 * What one SQL checkpoint did, drawn from the stage run only: the explanation, evidence-based warnings, and a view per kind of
 * stage. JOIN: input counts, matched pairs, unmatched rows, NULL extension by join type, a two-bar proportional diagram and the
 * output with NULL-extended cells marked when the data shows which side is NULL. WHERE / HAVING: kept against removed with the
 * TRUE / FALSE / NULL split and the removed rows. GROUP BY: groups, keys and group sizes. Window: partitions and, for a selected
 * output row, its partition, peers and frame (sqlVisual.windowFrame). Subqueries: per-outer-row results, scalar values, EXISTS
 * verdicts. Recursive CTE: rows added per iteration with the running total and the counting cap.
 *
 * When the session failed before any checkpoint (unsupported construct, refused statement, several statements) the panel explains
 * why and offers the SQL Visualizer or a normal Run instead.
 */
import { useMemo, useState } from "react";
import { ExternalLink, Info, Play } from "lucide-react";
import type { DebugError, DebugRelation, DebugStageDetail, DebugUnit } from "../../../lib/debug/types";
import { FAN_OUT_WARNING, type SqlStageDetail, type SqlStageVisual, type WindowCallView } from "../../../lib/debug/sqlStages";
import { describeFrame, groupStats, iterationTable, joinDiagram, nullExtendedSides, outerVerdicts, verdictSplit, windowFrame, type JoinDiagram } from "../../../lib/debug/sqlVisual";
import { buttonClass } from "../../ui";
import { Bar, Callout, Cell, DataTable, LabelBadge, Section, StackBar, num, plural, subtle, type RowMark } from "./shared";

export interface StageDetailPanelProps {
  stage: DebugStageDetail | null | undefined;
  unit: DebugUnit | undefined;
  notes: string[];
  /** The session's error: an Unsupported / Refused / MultipleStatements failure shows the "cannot debug this" panel. */
  error?: DebugError | null;
  /** The query text and dataset, for "Open in the SQL Visualizer". */
  source?: string;
  dataset?: string;
  /** Run the query normally (the page's Run). */
  onRun?(): void;
}

const NOT_DEBUGGABLE = new Set(["Unsupported", "Refused", "MultipleStatements"]);

export function StageDetailPanel({ stage, unit, notes, error, source, dataset, onRun }: StageDetailPanelProps) {
  if (!stage) {
    if (error && NOT_DEBUGGABLE.has(error.type)) return <UnsupportedPanel error={error} source={source} dataset={dataset} onRun={onRun} />;
    return (
      <div className="space-y-2 p-3" data-testid="debug-stage-empty">
        <p className={subtle}>{error ? "No checkpoint to show: the session stopped before any step ran. The Errors tab says why." : "Select a checkpoint to see its rows. Start the session if nothing is listed yet."}</p>
        <Notes notes={notes} />
      </div>
    );
  }
  const s = stage as SqlStageDetail;
  const v = s.visual;
  const kind = unit?.kind;
  const illustrative = unit?.label === "illustrative";
  return (
    <div className="space-y-4 p-3" data-testid="debug-stage-detail">
      <header className="space-y-1">
        {unit && (
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-ink">{unit.title}</h3>
            <LabelBadge label={unit.label} />
            <span className="font-mono text-xs tabular-nums text-ink-muted">{num(unit.inputRows)} in → {num(unit.outputRows)} out</span>
          </div>
        )}
        <p className="text-sm leading-relaxed text-ink">{s.explanation}</p>
      </header>
      {illustrative && (
        <Callout tone="info" title="Not run" role="note">
          <p>{unit?.reason ?? "This checkpoint was not run."} It shows the structure only; no rows are invented for it.</p>
        </Callout>
      )}
      {s.error && <p role="alert" className="rounded-control border border-danger/50 bg-danger/10 px-3 py-2 text-xs text-ink"><span className="font-semibold">The checkpoint query failed: </span>{s.error}</p>}
      <Warnings stage={s} />
      {s.join && <JoinSection join={s.join} visual={v} outputRows={unit?.outputRows} output={s.output} />}
      {!s.join && v?.join?.type === "cross" && <CrossSection left={unit?.inputRows} output={unit?.outputRows} rightName={v.join.rightName} />}
      {s.verdicts && (kind === "where" || kind === "having" || !kind) && <FilterSection verdicts={s.verdicts} what={kind === "having" ? "group" : "row"} />}
      {kind === "group" && <GroupSection stage={s} />}
      {kind === "window" && s.output && v?.windows?.length ? <WindowSection stage={s} rel={s.output} windows={v.windows} /> : null}
      {v?.semi && <SemiSection visual={v} stage={s} />}
      {v?.perOuterRow && v.perOuterRow.length > 0 && <PerOuterRowSection visual={v} />}
      {v?.scalar && (
        <Section title="Scalar subquery value" testId="debug-scalar">
          <p className="text-sm text-ink">{v.scalar.rows === 0 ? <>It returned no row, so its value is <Cell v={null} />.</> : <>Its one value: <span className="font-mono font-semibold"><Cell v={v.scalar.value} /></span>. The outer query uses this same value for every row.</>}</p>
        </Section>
      )}
      {s.iterations && s.iterations.length > 0 && <RecursiveSection iterations={s.iterations} visual={v} />}
      {s.output && !(kind === "window" && v?.windows?.length) && !(kind === "join" && s.join) && (
        <Section title={kind === "group" ? "Groups formed" : kind === "final" ? "Your query's result" : "Rows after this checkpoint"}>
          <DataTable rel={s.output} caption="Rows after this checkpoint" />
        </Section>
      )}
      {s.removed && (
        <Section title={kind === "having" ? "Groups removed here" : "Rows removed here"} testId="debug-removed">
          <DataTable rel={s.removed} caption="Rows removed by this checkpoint" />
        </Section>
      )}
      {s.partitions && kind !== "window" && <Section title="Partitions"><DataTable rel={s.partitions} caption="Window partitions" /></Section>}
      <Notes notes={[...s.notes, ...notes]} />
    </div>
  );
}

/* ───────────── warnings ───────────── */

function Warnings({ stage }: { stage: SqlStageDetail }) {
  if (!stage.warnings.length) return null;
  const j = stage.join;
  return (
    <ul className="space-y-2" aria-label="Warnings">
      {stage.warnings.map((w, i) => (
        <li key={i}>
          {w === FAN_OUT_WARNING && j ? (
            <Callout tone="warning" title="Rows were multiplied before aggregation" role="note">
              <p>{w}</p>
              <p><span className="font-semibold">Why: </span>the left side had {plural(j.leftRows, "row")} but the join produced {plural(j.matchedPairs, "matching pair")}, so at least one left row matched several right rows. Each copy is counted again by SUM or COUNT later in this query.</p>
            </Callout>
          ) : (
            <Callout tone="warning" title="Warning" role="note"><p>{w}</p></Callout>
          )}
        </li>
      ))}
    </ul>
  );
}

/* ───────────── JOIN ───────────── */

const JOIN_KEEP: Record<string, string> = {
  inner: "INNER keeps matched pairs only.",
  left: "LEFT keeps every left row; a left row with no match gets NULL in every right column.",
  right: "RIGHT keeps every right row; a right row with no match gets NULL in every left column.",
  full: "FULL keeps matched pairs plus unmatched rows of both sides, padded with NULLs.",
  cross: "CROSS pairs every left row with every right row: no condition, no NULLs.",
};

function JoinSection({ join, visual, outputRows, output }: { join: NonNullable<DebugStageDetail["join"]>; visual?: SqlStageVisual; outputRows?: number | null; output?: DebugRelation | null }) {
  const type = visual?.join?.type ?? ((join.kind ?? "inner").split(" ")[0] as JoinDiagram["type"]);
  const d = joinDiagram(join, type, outputRows);
  const pct = (n: number) => d.scale > 0 ? n / d.scale : 0;
  return (
    <Section title={`Join · ${type.toUpperCase()}${visual?.join?.self ? " (self-join)" : ""}`} testId="debug-join">
      <dl className="mb-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" data-testid="debug-join-numbers">
        <Stat label="Left input" value={join.leftRows} />
        <Stat label="Right input" value={join.rightRows} />
        <Stat label="Matched pairs" value={join.matchedPairs} />
        <Stat label="Output rows" value={type === "cross" ? join.leftRows * join.rightRows : d.output} />
      </dl>
      <figure className="space-y-2" aria-label="Join diagram: left and right inputs split into matched and unmatched rows">
        <JoinRow label="Left" total={d.left.total} parts={[{ n: d.left.matched, tone: "bg-success", text: "matched" }, { n: d.left.unmatched, tone: type === "left" || type === "full" ? "bg-warn" : "bg-ink-faint", text: type === "left" || type === "full" ? "unmatched, kept with NULLs" : "unmatched, dropped" }]} scale={pct} />
        <JoinRow label="Right" total={d.right.total} parts={[{ n: d.right.matched, tone: "bg-success", text: "matched" }, { n: d.right.unmatched, tone: type === "right" || type === "full" ? "bg-warn" : "bg-ink-faint", text: type === "right" || type === "full" ? "unmatched, kept with NULLs" : "unmatched, dropped" }]} scale={pct} />
        {type !== "cross" && (
          <JoinRow label="Output" total={d.output} parts={[{ n: d.matchedPairs, tone: "bg-accent", text: "pairs" }, { n: d.nullExtendedLeft, tone: "bg-warn", text: "left rows + NULLs" }, { n: d.nullExtendedRight, tone: "bg-warn", text: "right rows + NULLs" }]} scale={pct} />
        )}
        <figcaption className="font-mono text-xs tabular-nums text-ink">{d.formula}</figcaption>
      </figure>
      <p className={`mt-2 ${subtle}`}>{JOIN_KEEP[type] ?? ""}{d.fanOut && type !== "cross" ? " Matched pairs exceed the left rows: some left rows matched more than one right row." : ""}</p>
      {output && <JoinOutput rel={output} visual={visual} />}
    </Section>
  );
}

/** CROSS / comma join without a measured ON probe: right = output / left, exact when both counts were measured. */
function CrossSection({ left, output, rightName }: { left?: number | null; output?: number | null; rightName: string }) {
  if (left === null || left === undefined || output === null || output === undefined) return null;
  const right = left > 0 && output % left === 0 ? output / left : null;
  return (
    <Section title="Join · CROSS" testId="debug-join">
      <dl className="mb-2 grid grid-cols-3 gap-2 text-xs">
        <Stat label="Left input" value={left} />
        <Stat label={`Right (${rightName})`} value={right} />
        <Stat label="Output rows" value={output} />
      </dl>
      <p className="font-mono text-xs tabular-nums text-ink">{right !== null ? `${num(left)} × ${num(right)} = ${num(output)} rows` : `${num(output)} rows`}</p>
      <p className={`mt-1 ${subtle}`}>{JOIN_KEEP.cross}</p>
    </Section>
  );
}

function JoinRow({ label, total, parts, scale }: { label: string; total: number; parts: { n: number; tone: string; text: string }[]; scale(n: number): number }) {
  const shown = parts.filter((p) => p.n > 0);
  return (
    <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2 text-xs">
      <span className="text-ink-muted">{label}</span>
      <div className="min-w-0 space-y-0.5">
        <div className="flex h-3 overflow-hidden rounded bg-surface-overlay" style={{ width: `${Math.max(4, scale(total) * 100)}%` }} aria-hidden>
          {total > 0 && shown.map((p, i) => <span key={i} className={`${p.tone} h-full`} style={{ width: `${(p.n / total) * 100}%` }} />)}
        </div>
        <p className="font-mono tabular-nums text-ink-muted">{num(total)}{shown.length ? `: ${shown.map((p) => `${num(p.n)} ${p.text}`).join(", ")}` : ""}</p>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <div className="rounded-control border border-surface-border px-2 py-1.5">
      <dt className="text-[10px] uppercase tracking-wide text-ink-faint">{label}</dt>
      <dd className="font-mono text-sm font-semibold tabular-nums text-ink">{num(value ?? null)}</dd>
    </div>
  );
}

/** The join's output preview; with ON + an outer join, rows whose whole other side is NULL are marked as NULL-extended. */
function JoinOutput({ rel, visual }: { rel: DebugRelation; visual?: SqlStageVisual }) {
  const j = visual?.join;
  const sides = useMemo(() => (j ? nullExtendedSides(rel, j.type, j.leftColumns) : rel.rows.map(() => null)), [rel, j]);
  const n = rel.columns.length;
  const left = j?.leftColumns ?? 0;
  const marked = sides.filter(Boolean).length;
  const marks = marked ? sides.map((s): RowMark | null => (s ? { text: s === "right" ? "no match: right side NULL" : "no match: left side NULL", tone: "nullext" } : null)) : undefined;
  const nullCols = marked ? sides.map((s): [number, number] | null => (s === "right" ? [left, n] : s === "left" ? [0, left] : null)) : undefined;
  return (
    <div className="mt-3">
      <Section title="Rows after this join">
        {marked > 0 && <p className={`${subtle} mb-1`}>{plural(marked, "shown row")} had no match: every column of the other side is NULL (NULL extension), marked and tinted below.</p>}
        <DataTable rel={rel} caption="Rows after this join" marks={marks} nullCols={nullCols} testId="debug-join-output" />
      </Section>
    </div>
  );
}

/* ───────────── WHERE / HAVING ───────────── */

function FilterSection({ verdicts, what }: { verdicts: { true: number; false: number; null: number }; what: "row" | "group" }) {
  const sp = verdictSplit(verdicts);
  return (
    <Section title={what === "group" ? "Groups kept and removed" : "Rows kept and removed"} testId="debug-verdicts">
      <p className="mb-2 font-mono text-xs tabular-nums text-ink">
        Kept {plural(sp.kept, what)} of {num(sp.total)}; removed {num(sp.removed)} (FALSE {num(verdicts.false)}, NULL {num(verdicts.null)}).
      </p>
      <StackBar label="Condition results" parts={[
        { key: "t", label: "TRUE (kept)", value: verdicts.true, tone: "success" },
        { key: "f", label: "FALSE (removed)", value: verdicts.false, tone: "muted" },
        { key: "n", label: "NULL (removed)", value: verdicts.null, tone: "warning" },
      ]} />
      {verdicts.null > 0 && (
        <div className="mt-2"><Callout tone="info" title="Why NULL removes rows" role="note">
          <p>SQL uses three-valued logic: a comparison with NULL is neither TRUE nor FALSE but unknown (NULL). {what === "group" ? "HAVING" : "WHERE"} keeps only TRUE, so the {plural(verdicts.null, what)} whose condition was NULL were removed too. Use IS NULL / IS NOT NULL or COALESCE to decide what a NULL should mean.</p>
        </Callout></div>
      )}
    </Section>
  );
}

/* ───────────── GROUP BY ───────────── */

function GroupSection({ stage }: { stage: SqlStageDetail }) {
  const g = groupStats(stage.output, stage.visual?.groupKeys);
  if (!g) return null;
  const maxB = g.sizes ? Math.max(1, ...g.sizes.buckets.map((b) => b.groups)) : 1;
  return (
    <Section title="Groups" testId="debug-groups">
      <dl className="mb-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <Stat label="Groups formed" value={g.groups} />
        {g.sizes && <Stat label="Largest group" value={g.sizes.max} />}
        {g.sizes && <Stat label="Smallest group" value={g.sizes.min} />}
      </dl>
      {g.keys.length > 0 ? (
        <p className="text-xs text-ink">Group key{g.keys.length === 1 ? "" : "s"}: {g.keys.map((k, i) => <span key={k.column}>{i ? ", " : ""}<code className="font-mono">{k.text}</code> <span className="text-ink-faint">({k.column})</span></span>)}</p>
      ) : <p className="text-xs text-ink">No GROUP BY keys: every row forms one group.</p>}
      {g.sizes && g.sizes.buckets.length > 1 && (
        <figure className="mt-2">
          <figcaption className={`${subtle} mb-1`}>Rows per group{g.partial ? ` (over the ${plural(g.sizes.shown, "group")} shown)` : ""}; median {g.sizes.median.toLocaleString("en-US")}.</figcaption>
          <ul className="space-y-0.5" aria-label="Rows per group distribution">
            {g.sizes.buckets.map((b) => (
              <li key={b.from} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-2 text-xs">
                <span className="font-mono tabular-nums text-ink-muted">{b.from === b.to ? `${b.from} row${b.from === 1 ? "" : "s"}` : `${b.from}–${b.to} rows`}</span>
                <Bar frac={b.groups / maxB} />
                <span className="text-right font-mono tabular-nums text-ink">{b.groups}</span>
              </li>
            ))}
          </ul>
        </figure>
      )}
      <p className={`mt-2 ${subtle}`}>The aggregates are computed per group in the SELECT checkpoint that follows; HAVING (if any) then filters whole groups.</p>
    </Section>
  );
}

/* ───────────── window ───────────── */

function WindowSection({ stage, rel, windows }: { stage: SqlStageDetail; rel: DebugRelation; windows: WindowCallView[] }) {
  const [callIdx, setCallIdx] = useState(0);
  const [row, setRow] = useState<number | null>(null);
  const w = windows[Math.min(callIdx, windows.length - 1)];
  const res = useMemo(() => (row === null ? null : windowFrame(rel, w, row)), [rel, w, row]);
  const marks = useMemo<(RowMark | null)[] | undefined>(() => {
    if (!res || row === null) return undefined;
    const frame = new Set(res.frame);
    const peers = new Set(res.peers);
    const part = new Set(res.partition);
    return rel.rows.map((_, i) => {
      if (i === row) return { text: "selected", tone: "selected" };
      if (res.offsetTarget === i) return { text: w.offset?.direction === "back" ? "LAG reads" : "LEAD reads", tone: "target" };
      if (res.status === "ok" && frame.has(i)) return { text: "in frame", tone: "frame" };
      if ((w.peerBased || res.status === "partition-only") && peers.has(i) && peers.size > 1) return { text: "tie", tone: "peer" };
      if (part.has(i)) return { text: "partition", tone: "partition" };
      return null;
    });
  }, [res, row, rel, w]);
  const summary = res && row !== null ? frameSummary(res, w, row, rel) : "Select a row of the output to see its partition, ordering and frame.";
  const partKeys = stage.visual?.partitionKeys;
  const partRel = stage.partitions && partKeys ? { ...stage.partitions, columns: stage.partitions.columns.map((c) => (/^_p\d+$/.test(c.name) ? { ...c, name: partKeys[Number(c.name.slice(2))] ?? c.name } : c)) } : stage.partitions;
  return (
    <Section title="Window inspector" testId="debug-window">
      {windows.length > 1 && (
        <div role="group" aria-label="Window function" className="mb-2 flex flex-wrap gap-1">
          {windows.map((x, i) => (
            <button key={x.key} type="button" aria-pressed={i === callIdx} onClick={() => setCallIdx(i)}
              className={`min-h-[36px] max-w-full truncate rounded-control border px-2 font-mono text-[11px] focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px] ${i === callIdx ? "border-accent/60 bg-accent/10 text-ink" : "border-surface-border text-ink-muted hover:text-ink"}`}
              title={x.text}>{x.text}</button>
          ))}
        </div>
      )}
      <dl className="mb-2 grid gap-1 text-xs text-ink sm:grid-cols-[7rem_1fr]">
        <dt className="text-ink-faint">Function</dt><dd className="truncate font-mono" title={w.text}>{w.text}</dd>
        <dt className="text-ink-faint">PARTITION BY</dt><dd className="font-mono">{w.partition.length ? w.partition.map((p) => p.text).join(", ") : <span className="font-sans text-ink-muted">none: all rows are one partition</span>}</dd>
        <dt className="text-ink-faint">ORDER BY</dt><dd className="font-mono">{w.order.length ? w.order.map((o) => `${o.text} ${o.desc ? "DESC" : "ASC"} NULLS ${o.nullsFirst ? "FIRST" : "LAST"}`).join(", ") : <span className="font-sans text-ink-muted">none: row order inside a partition is not defined</span>}</dd>
        <dt className="text-ink-faint">Frame</dt><dd>{describeFrame(w)}{w.peerBased ? "; tied rows (peers) share a value" : ""}</dd>
      </dl>
      <p role="status" aria-live="polite" className="mb-2 rounded-control bg-surface-overlay px-2 py-1.5 text-xs text-ink" data-testid="debug-window-summary">{summary}</p>
      <DataTable rel={rel} caption="Rows with window values; select a row" marks={marks} onSelect={setRow} selected={row} testId="debug-window-rows" />
      {partRel && <div className="mt-3"><Section title="Partitions (first window)"><DataTable rel={partRel} caption="Window partitions with their row counts" /></Section></div>}
    </Section>
  );
}

function frameSummary(res: ReturnType<typeof windowFrame>, w: WindowCallView, row: number, rel: DebugRelation): string {
  const parts: string[] = [`Row ${row + 1}`];
  if (res.status === "unknown") return `${parts[0]}: ${res.reason ?? "the partition cannot be shown."}`;
  parts.push(`partition of ${plural(res.partition.length, "row")}`);
  if (w.offset) {
    if (res.offsetTarget === null) parts.push(res.reason ?? "no row that far away");
    else if (res.offsetTarget !== undefined) parts.push(`${w.fn.toUpperCase()} reads row ${res.offsetTarget + 1}`);
  } else if (res.status === "ok") parts.push(`frame holds ${plural(res.frame.length, "row")}`);
  if (res.peers.length > 1) parts.push(`${plural(res.peers.length - 1, "tied row")} (peers)`);
  if (w.valueColumn !== null) parts.push(`value ${String(rel.rows[row]?.[w.valueColumn] ?? "NULL")}`);
  let text = `${parts.join("; ")}.`;
  if (res.status === "partition-only" && res.reason) text += ` ${res.reason}`;
  else if (res.status === "not-applicable" && res.reason && res.offsetTarget === undefined) text += ` ${res.reason}`;
  if (res.partial) text += " Only part of the output is shown, so this is computed over the shown rows.";
  return text;
}

/* ───────────── subqueries ───────────── */

function SemiSection({ visual, stage }: { visual: SqlStageVisual; stage: SqlStageDetail }) {
  const semi = visual.semi!;
  const counts = visual.step === "subquery-eval" ? outerVerdicts(stage.output) : null;
  const word = semi.kind === "exists" ? "EXISTS" : semi.kind === "in" ? "IN" : "ANY / ALL";
  return (
    <Section title={`${semi.negated ? "NOT " : ""}${word}: ${semi.negated ? "anti-join" : "semi-join"}`} testId="debug-semi">
      <p className="text-xs text-ink">{semi.negated ? "An outer row is kept only when the subquery finds no match for it; otherwise it is dropped." : "An outer row is kept once when the subquery finds at least one match; extra matches do not duplicate it."}</p>
      {counts && (
        <div className="mt-2">
          {counts.sampled && <p className={`${subtle} mb-1`}>Over the {plural(counts.total, "sampled outer row")} evaluated here; the WHERE checkpoint has the counts for every row.</p>}
          <StackBar label="Outer rows kept and dropped" parts={[
            { key: "k", label: "kept", value: counts.kept, tone: "success" },
            { key: "d", label: "dropped", value: counts.dropped, tone: "muted" },
            ...(counts.unknown ? [{ key: "u", label: "unknown (NULL), dropped", value: counts.unknown, tone: "warning" as const }] : []),
          ]} />
        </div>
      )}
    </Section>
  );
}

function PerOuterRowSection({ visual }: { visual: SqlStageVisual }) {
  const evals = visual.perOuterRow!;
  const refs = [...new Set(evals.flatMap((e) => Object.keys(e.outer)))];
  const hasVerdict = evals.some((e) => e.verdict !== undefined);
  const verdictText = (v: boolean | null | undefined) => (v === true ? "TRUE" : v === false ? "FALSE" : v === null ? "NULL" : "");
  return (
    <Section title={`Evaluated for ${plural(evals.length, "outer row")}`} testId="debug-per-outer">
      <p className={`${subtle} mb-2`}>A correlated subquery runs once per outer row with that row's values. Each line below is a real run for one sampled outer row.</p>
      <div tabIndex={0} role="region" aria-label="Subquery result per outer row" className="max-h-72 overflow-auto rounded-control border border-surface-border focus-visible:outline-2 focus-visible:outline-offset-1">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">Subquery result per outer row</caption>
          <thead className="sticky top-0 bg-surface-overlay">
            <tr>
              {refs.map((r) => <th key={r} scope="col" className="whitespace-nowrap border-b border-surface-border px-2 py-1 font-mono font-semibold text-ink">{r}</th>)}
              {hasVerdict && <th scope="col" className="border-b border-surface-border px-2 py-1 font-semibold text-ink">Condition</th>}
              <th scope="col" className="border-b border-surface-border px-2 py-1 font-semibold text-ink">Subquery result</th>
            </tr>
          </thead>
          <tbody>
            {evals.map((e, i) => (
              <tr key={i} className="odd:bg-surface-overlay/40 align-top">
                {refs.map((r) => <td key={r} className="whitespace-nowrap border-b border-surface-border/60 px-2 py-1 font-mono text-ink"><Cell v={e.outer[r]} /></td>)}
                {hasVerdict && <td className="whitespace-nowrap border-b border-surface-border/60 px-2 py-1 font-mono text-ink">{verdictText(e.verdict)}{e.verdict !== undefined && <span className="ml-1 font-sans text-ink-muted">({e.verdict === true ? "kept" : "dropped"})</span>}</td>}
                <td className="border-b border-surface-border/60 px-2 py-1 text-ink">
                  {e.error ? <span className="text-danger">{e.error}</span> : e.value ? <InnerResult rel={e.value} /> : <span className="text-ink-muted">not captured</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function InnerResult({ rel }: { rel: DebugRelation }) {
  const n = rel.rowCount ?? rel.rows.length;
  if (n === 0) return <span className="text-ink-muted">no rows</span>;
  if (n === 1 && rel.columns.length === 1) return <span className="font-mono"><Cell v={rel.rows[0]?.[0]} /></span>;
  return (
    <details>
      <summary className="cursor-pointer text-ink-muted hover:text-ink">{plural(n, "row")}</summary>
      <div className="mt-1"><DataTable rel={rel} caption="Subquery rows for this outer row" /></div>
    </details>
  );
}

/* ───────────── recursive CTE ───────────── */

function RecursiveSection({ iterations, visual }: { iterations: { iteration: number; rowsAdded: number }[]; visual?: SqlStageVisual }) {
  const rows = iterationTable(iterations);
  const cap = visual?.iterationCap ?? 2000;
  const itRows = visual?.iterationRows;
  const iterCol = itRows ? itRows.columns.findIndex((c) => c.name === "__df_iter") : -1;
  return (
    <Section title="Recursive iterations" testId="debug-iterations">
      <p className={`${subtle} mb-2`}>Iteration 0 is the anchor; each later iteration ran the recursive part on the rows the previous one added, until one added none.</p>
      <ol className="space-y-0.5" aria-label="Rows added per iteration">
        {rows.map((r) => (
          <li key={r.iteration} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2 text-xs">
            <span className="text-ink-muted">{r.iteration === 0 ? "Anchor (0)" : `Iteration ${r.iteration}`}</span>
            <Bar frac={r.frac} />
            <span className="whitespace-nowrap font-mono tabular-nums text-ink">+{num(r.rowsAdded)} <span className="text-ink-faint">= {num(r.total)}</span></span>
          </li>
        ))}
      </ol>
      <p className={`mt-2 ${subtle}`}>
        {visual?.iterationCapped
          ? `Stopped counting after ${cap.toLocaleString("en-US")} rows: the recursion was still adding rows. The ${plural(rows.length, "iteration")} listed are complete.`
          : `Counted over at most the first ${cap.toLocaleString("en-US")} rows of the CTE.`}
      </p>
      {itRows && iterCol >= 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-ink-muted hover:text-ink">Rows with the iteration that added them</summary>
          <div className="mt-1"><DataTable rel={{ ...itRows, columns: itRows.columns.map((c, i) => (i === iterCol ? { ...c, name: "iteration" } : c)) }} caption="Rows with their iteration" /></div>
        </details>
      )}
    </Section>
  );
}

/* ───────────── unsupported ───────────── */

const WHY: Record<string, string> = {
  Unsupported: "The debugger could not find steps it can inspect in this query.",
  Refused: "The debugger inspects one read-only query only. This statement would change data or the schema, so nothing was run.",
  MultipleStatements: "The editor holds more than one statement. The debugger inspects one query at a time: keep one statement, or select it, and start again.",
};

/** Open the SQL Visualizer with this query: a share link for built-in datasets, else the in-tab handoff. */
async function openVisualizer(sql: string, dataset?: string) {
  const { buildShareUrl } = await import("../../../lib/vizShareLink");
  const built = buildShareUrl({ sql, dataset: dataset ?? "northwind" });
  if (built.ok && built.url) { window.location.assign(built.url); return; }
  const { sendTo } = await import("../../../lib/handoff");
  sendTo({ tool: "visualizer", a: sql, ...(dataset ? { db: dataset } : {}) });
  window.location.assign("/query-visualizer");
}

export function UnsupportedPanel({ error, source, dataset, onRun }: { error: DebugError; source?: string; dataset?: string; onRun?(): void }) {
  const canVisualize = error.type === "Unsupported" && Boolean(source?.trim());
  return (
    <div className="space-y-3 p-3" data-testid="debug-unsupported">
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold text-ink">This query cannot be stepped through</h3>
          <p className="text-sm text-ink">{WHY[error.type] ?? error.message}</p>
          {error.message && WHY[error.type] && <p className={subtle}>{error.message}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {canVisualize && (
          <button type="button" className={buttonClass("secondary", "md", "[@media(pointer:coarse)]:min-h-[44px]")} onClick={() => void openVisualizer(source!, dataset)}>
            <ExternalLink className="h-4 w-4" aria-hidden />Open in the SQL Visualizer
          </button>
        )}
        {onRun && (
          <button type="button" className={buttonClass(canVisualize ? "ghost" : "secondary", "md", "[@media(pointer:coarse)]:min-h-[44px]")} onClick={onRun}>
            <Play className="h-4 w-4" aria-hidden />Run normally
          </button>
        )}
      </div>
      {!onRun && <p className={subtle}>Use Run to see PostgreSQL's own result and message for this text.</p>}
    </div>
  );
}

/* ───────────── notes ───────────── */

function Notes({ notes }: { notes: string[] }) {
  const list = [...new Set(notes)].filter(Boolean);
  if (!list.length) return null;
  return (
    <section aria-label="Notes about this view">
      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Notes</h4>
      <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-muted">{list.map((n, i) => <li key={i}>{n}</li>)}</ul>
    </section>
  );
}
