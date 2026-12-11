/** de-batch-vs-stream widget (D2): the same clicks counted by an hourly batch job and by a per-event stream with a watermark. */
import { BATCH_AT, BVS_SCENARIOS, hhmm, windowLabel, type BvsScenario, type BvsStep } from "../../../lib/klib/widgets/deBatchVsStream";
import { DataTable, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const SPAN = 80; // 09:00–10:20 on the axis; a backfill at 11:00 is drawn at the right edge

/** Processing-time axis: each event at its arrival time (labelled with its event time), the batch run, the clock and the watermark. */
function TimelineSvg({ step, sc }: { step: BvsStep; sc: BvsScenario }) {
  const W = 680, L = 92, R = 24, px = (m: number) => L + (Math.min(m, SPAN) / SPAN) * (W - L - R);
  const arrived = new Set(step.arrived);
  const wm = step.stream.watermark;
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} 170`} role="img" aria-label={`Timeline at ${hhmm(step.clock)}. ${step.arrived.length} of ${sc.events.length} events arrived.${wm !== null ? ` Stream watermark ${hhmm(wm)}.` : ""}`}>
      <text x={4} y={62} fontSize={11} className="muted">arrivals</text>
      <text x={4} y={118} fontSize={11} className="muted">watermark</text>
      <line className="line" x1={L} x2={W - R} y1={140} y2={140} />
      {[0, 20, 40, 60, 80].map((m) => (
        <g key={m}><line className="line" x1={px(m)} x2={px(m)} y1={136} y2={144} /><text x={px(m)} y={160} fontSize={10} textAnchor="middle" className="muted">{hhmm(m)}</text></g>
      ))}
      {/* window boundary + batch run */}
      <line className="arrow" x1={px(BATCH_AT)} x2={px(BATCH_AT)} y1={18} y2={140} strokeDasharray="4 4" />
      <text x={px(BATCH_AT) + 4} y={14} fontSize={11} fontWeight={step.kind === "batch" ? 700 : 500}>batch run {hhmm(BATCH_AT)}{step.kind === "batch" ? " ◀ now" : ""}</text>
      {sc.backfillAt !== undefined ? <text x={W - R} y={30} fontSize={11} textAnchor="end" fontWeight={step.kind === "backfill" ? 700 : 500}>backfill {hhmm(sc.backfillAt)} →</text> : null}
      {sc.events.map((e) => {
        const on = step.event?.id === e.id;
        const seen = arrived.has(e.id);
        const late = e.arr > e.ev;
        const dropped = step.stream.dropped.includes(e.id);
        const tone = !seen ? undefined : dropped ? "bad" : late ? "warn" : "ok";
        const y = 58 - (sc.events.indexOf(e) % 2) * 18;
        return (
          <g key={e.id} data-tone={tone} className={seen ? undefined : "ghost"}>
            <circle className="box" cx={px(e.arr)} cy={y} r={on ? 8 : 6} strokeWidth={on ? 2.5 : 1} />
            <text x={px(e.arr)} y={y - 11} fontSize={10} textAnchor="middle" fontWeight={on ? 700 : 500}>{e.id} {e.page === "home" ? "H" : "P"} {hhmm(e.ev)}{dropped ? " ✕" : late && seen ? " !" : ""}</text>
            {late ? <line className="line" x1={px(e.ev)} x2={px(e.arr)} y1={y + 10} y2={y + 10} strokeDasharray="2 3" /> : null}
          </g>
        );
      })}
      {wm !== null ? (
        <g data-tone="info">
          <rect className="box" x={px(Math.max(0, wm)) - 4} y={106} width={8} height={18} rx={2} />
          <text x={px(Math.max(0, wm)) + 8} y={119} fontSize={10}>{hhmm(Math.max(0, wm))}</text>
        </g>
      ) : null}
      <line x1={px(step.clock)} x2={px(step.clock)} y1={70} y2={124} stroke="currentColor" strokeWidth={1.5} className="muted" />
      <text x={px(step.clock)} y={134} fontSize={10} textAnchor="middle" fontWeight={700}>now {hhmm(step.clock)}</text>
    </svg>
  );
}

export default function DeBatchVsStreamWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="de-batch-vs-stream"
      scenarioLabel="Events"
      scenarios={BVS_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <TimelineSvg step={step} sc={sc} />
          <p className="klw-note">Dots sit at arrival time and are labelled with page (H home, P pricing) and event time; a dotted tail marks a late event. Legend: <Tag tone="ok">on time</Tag> <Tag tone="warn">late, accepted</Tag> <Tag tone="bad">too late, dropped</Tag></p>
          <div className="klw-tables">
            <DataTable caption="Stream result (updated per event)" columns={["window", "home", "pricing"]} statusLabel="State"
              rows={step.stream.windows.map((w) => ({ cells: [windowLabel(w.start), w.counts.home, w.counts.pricing], tone: w.final ? "ok" : "info", status: w.final ? "final (watermark passed)" : "open, may still change", active: !!step.event && step.event.verdict !== "too late, dropped" && Math.floor(step.event.ev / 60) * 60 === w.start }))}
              empty="(no events yet)" />
            <DataTable caption="Batch result (published per run)" columns={["window", "home", "pricing", "published"]}
              rows={step.batch.published.map((p) => ({ cells: [windowLabel(p.start), p.counts.home, p.counts.pricing, hhmm(p.at)], tone: p.backfill ? "ok" : undefined, status: p.backfill ? "backfill (corrected)" : "regular run" }))}
              empty={`(nothing until ${hhmm(BATCH_AT)})`} />
          </div>
          <p className="klw-note">Waiting for the next batch: {step.batch.pending.length ? step.batch.pending.join(", ") : "none"}. Dropped by the stream: {step.stream.dropped.length ? step.stream.dropped.join(", ") : "none"}.</p>
        </>
      )}
    />
  );
}
