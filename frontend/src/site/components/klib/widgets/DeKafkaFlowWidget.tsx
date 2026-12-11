/** de-kafka-flow widget (D2): keyed writes to three partition logs, a consumer group with committed offsets and rebalances. */
import { GROUP, KAFKA_SCENARIOS, PARTITIONS, TOPIC, type KafkaStep } from "../../../lib/klib/widgets/deKafkaFlow";
import { DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const CELLS = 4;

/** Producer → partition logs (offset cells, committed-offset bar, owner position) → consumers of the group. */
function KafkaSvg({ step }: { step: KafkaStep }) {
  const W = 680, top = 34, rowH = 62, cx0 = 150, cw = 54, cg = 4;
  const H = top + PARTITIONS * rowH + 8;
  const rowY = (p: number) => top + p * rowH;
  const cellX = (o: number) => cx0 + o * (cw + cg);
  const logEnd = cellX(CELLS) + 4;
  const consumers = step.consumers;
  const cy = (i: number) => top + 8 + i * ((PARTITIONS * rowH - 20) / Math.max(1, consumers.length));
  const owner = (p: number) => Object.entries(step.assignment).find(([, ps]) => ps.includes(p))?.[0];
  const focus = new Set(step.focus.msgs ?? []);
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Topic ${TOPIC}, ${PARTITIONS} partitions. ${step.logs.map((l, p) => `P${p}: ${l.length} records, committed ${step.committed[p]}, owner ${owner(p) ?? "none"}`).join(". ")}.`}>
      <text x={cx0} y={14} fontSize={11} className="muted">topic {TOPIC}: offsets per partition</text>
      <text x={W - 4} y={14} fontSize={11} textAnchor="end" className="muted">group {GROUP}</text>
      <g data-tone={step.focus.producer ? "info" : undefined}>
        <rect className="box" x={4} y={top + rowH - 22} width={84} height={44} rx={8} strokeWidth={step.focus.producer ? 2.5 : 1} />
        <text x={46} y={top + rowH + 4} textAnchor="middle" fontSize={12} fontWeight={650}>Producer</text>
      </g>
      {step.logs.map((log, p) => {
        const y = rowY(p);
        const hit = log.some((m) => focus.has(m.id)) && step.focus.producer;
        const own = owner(p);
        return (
          <g key={p}>
            {hit ? <><line className="arrow is-on" x1={88} x2={cx0 - 34} y1={top + rowH} y2={y + 22} /><path className="head is-on" d={`M${cx0 - 30} ${y + 22} l-9 -3 l2 8 z`} /></> : null}
            <text x={cx0 - 26} y={y + 27} fontSize={12} fontWeight={650}>P{p}</text>
            {Array.from({ length: CELLS }, (_, o) => {
              const m = log[o];
              const on = m && focus.has(m.id);
              const done = m && o < step.committed[p];
              return (
                <g key={o} data-tone={!m ? undefined : on ? "info" : done ? "ok" : undefined} className={m ? undefined : "ghost"}>
                  <rect className="box" x={cellX(o)} y={y + 6} width={cw} height={34} rx={3} strokeWidth={on ? 2.5 : 1} />
                  <text x={cellX(o) + cw / 2} y={y + 20} textAnchor="middle" fontSize={10} className="muted">@{o}</text>
                  {m ? <text x={cellX(o) + cw / 2} y={y + 34} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 500}>{m.id} {m.key}</text> : null}
                </g>
              );
            })}
            {/* committed offset: a bar before the next record to read */}
            <line x1={cellX(step.committed[p]) - cg / 2} x2={cellX(step.committed[p]) - cg / 2} y1={y + 1} y2={y + 46} stroke="currentColor" strokeWidth={3} />
            <text x={cellX(step.committed[p]) - cg / 2} y={y + 56} fontSize={9} textAnchor="middle">committed {step.committed[p]}</text>
            {step.position[p] !== step.committed[p] ? <text x={cellX(step.position[p]) - cg / 2} y={y + 4} fontSize={9} textAnchor="middle" fontWeight={700}>▼ pos {step.position[p]}</text> : null}
            {own ? <line className={`arrow${step.focus.consumer === own || step.focus.rebalance ? " is-on" : ""}`} x1={logEnd} x2={W - 128} y1={y + 23} y2={cy(consumers.findIndex((c) => c.id === own)) + 18} /> : null}
          </g>
        );
      })}
      {consumers.map((c, i) => {
        const crashed = c.status === "crashed";
        const on = step.focus.consumer === c.id;
        return (
          <g key={c.id} data-tone={crashed ? "bad" : on ? "info" : undefined}>
            <rect className="box" x={W - 126} y={cy(i)} width={120} height={36} rx={8} strokeWidth={on ? 2.5 : 1} />
            <text x={W - 66} y={cy(i) + 16} textAnchor="middle" fontSize={12} fontWeight={650}>{crashed ? "✕ " : ""}{c.id}{crashed ? " crashed" : ""}</text>
            <text x={W - 66} y={cy(i) + 30} textAnchor="middle" fontSize={10} className="muted">{(step.assignment[c.id] ?? []).map((p) => `P${p}`).join(" ") || (crashed ? "no heartbeat" : "idle")}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function DeKafkaFlowWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="de-kafka-flow"
      scenarioLabel="Scenario"
      scenarios={KAFKA_SCENARIOS}
      render={(step) => (
        <>
          <KafkaSvg step={step} />
          <p className="klw-note">Key to partition in this example: ana → P0, ben and dia → P1, chen → P2 (Kafka's default partitioner computes it as murmur2(key) mod 3; the mapping here is fixed for the example). The bar marks each partition's committed offset: the next record the group will read.</p>
          <div className="klw-tables">
            <DataTable caption="Partitions" columns={["partition", "log end", "committed", "lag", "owner"]}
              rows={step.logs.map((l, p) => ({ cells: [`P${p}`, l.length, step.committed[p], l.length - step.committed[p], Object.entries(step.assignment).find(([, ps]) => ps.includes(p))?.[0] ?? "none"] }))} />
            <DataTable caption="Processing log" columns={["consumer", "record", "partition@offset"]} statusLabel="Delivery"
              rows={step.processed.map((x) => ({ cells: [x.consumer, x.msg, `P${x.partition}@${x.offset}`], tone: x.again ? "bad" : undefined, status: x.again ? "duplicate: delivered again" : "first delivery", active: (step.focus.msgs ?? []).includes(x.msg) && step.focus.consumer === x.consumer }))}
              empty="(nothing processed yet)" />
          </div>
        </>
      )}
    />
  );
}
