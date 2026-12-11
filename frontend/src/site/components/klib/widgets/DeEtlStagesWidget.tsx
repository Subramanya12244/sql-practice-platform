/** de-etl-stages widget (D2): raw rows through extract, validate (quarantine), transform (cast, dedupe) and an upsert load. */
import { ETL_SCENARIOS, STAGES, type EtlStep } from "../../../lib/klib/widgets/deEtlStages";
import { DataTable, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

/** Source → stages → target, with the quarantine branch under Validate. Counts on each node; the current stage is emphasised. */
function PipelineSvg({ step }: { step: EtlStep }) {
  const c = step.counts;
  const nodes = [
    { id: "src", label: "orders.csv", sub: `${c.read} rows` },
    { id: "Extract", label: "Extract", sub: "as text" },
    { id: "Validate", label: "Validate", sub: `${c.valid} valid` },
    { id: "Transform", label: "Transform", sub: c.superseded ? `${c.superseded} superseded` : "cast + clean" },
    { id: "Load", label: "Load", sub: "upsert" },
    { id: "tgt", label: "orders table", sub: `${c.loaded} loaded` },
  ];
  const W = 680, bw = 96, gap = (W - nodes.length * bw) / (nodes.length - 1), y = 18, bh = 44;
  const x = (i: number) => i * (bw + gap);
  const cur = STAGES[step.stage];
  const vx = x(2) + bw / 2;
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} 150`} role="img" aria-label={`ETL pipeline. Current stage: ${cur}. ${c.read} read, ${c.valid} valid, ${c.quarantined} quarantined, ${c.loaded} loaded.${step.failed ? " The run failed." : ""}`}>
      {nodes.slice(0, -1).map((_, i) => (
        <g key={i}>
          <line className="arrow" x1={x(i) + bw} x2={x(i + 1) - 7} y1={y + bh / 2} y2={y + bh / 2} />
          <path className="head" d={`M${x(i + 1)} ${y + bh / 2} l-9 -5 v10 z`} />
        </g>
      ))}
      {nodes.map((n, i) => {
        const on = n.id === cur;
        const tone = step.failed && on ? "bad" : on ? "info" : undefined;
        return (
          <g key={n.id} data-tone={tone}>
            <rect className="box" x={x(i)} y={y} width={bw} height={bh} rx={n.id === "tgt" || n.id === "src" ? 4 : 8} strokeWidth={on ? 2.5 : 1} />
            <text x={x(i) + bw / 2} y={y + 18} textAnchor="middle" fontSize={12} fontWeight={on ? 700 : 600}>{n.label}</text>
            <text x={x(i) + bw / 2} y={y + 34} textAnchor="middle" fontSize={11} className="muted">{n.sub}</text>
          </g>
        );
      })}
      <line className="arrow" x1={vx} x2={vx} y1={y + bh} y2={100} strokeDasharray="5 4" />
      <path className="head" d={`M${vx} 106 l-5 -9 h10 z`} />
      <g data-tone={c.quarantined ? "bad" : undefined}>
        <rect className="box" x={vx - 60} y={106} width={120} height={36} rx={4} />
        <text x={vx} y={128} textAnchor="middle" fontSize={12} fontWeight={600}>quarantine: {c.quarantined}</text>
      </g>
      {step.failed ? <text x={x(3)} y={128} fontSize={12} fontWeight={700}>✕ run failed: nothing loaded</text> : null}
    </svg>
  );
}

export default function DeEtlStagesWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="de-etl-stages"
      scenarioLabel="Pipeline behaviour"
      scenarios={ETL_SCENARIOS}
      render={(step) => (
        <>
          <PipelineSvg step={step} />
          <p className="klw-note" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Tag tone="info">{step.counts.read} read</Tag>
            <Tag tone="ok">{step.counts.valid} valid</Tag>
            <Tag tone="bad">{step.counts.quarantined} quarantined</Tag>
            <Tag tone="muted">{step.counts.superseded} superseded</Tag>
            <Tag tone="ok">{step.counts.loaded} loaded</Tag>
          </p>
          <div className="klw-tables">
            {step.tables.map((t, i) => <DataTable key={i} caption={t.caption} columns={t.columns} rows={t.rows} empty="(empty)" />)}
          </div>
        </>
      )}
    />
  );
}
