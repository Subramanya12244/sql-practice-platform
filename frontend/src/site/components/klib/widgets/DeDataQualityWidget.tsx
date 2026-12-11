/** de-data-quality widget (D2): four checks gate a batch; severity decides block, quarantine or warn. */
import { CHECKS, CUSTOMERS, DQ_COLUMNS, DQ_SCENARIOS, type DqScenario, type DqStep } from "../../../lib/klib/widgets/deDataQuality";
import { DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

/** Batch → check gates in sequence → outcome. Each gate shows severity and how many rows failed once it has run. */
function GateSvg({ step, sc }: { step: DqStep; sc: DqScenario }) {
  const W = 680, n = CHECKS.length + 2, bw = 92, gap = (W - n * bw) / (n - 1), y = 24, bh = 62;
  const x = (i: number) => i * (bw + gap);
  const d = step.decision;
  const outcome = !d ? { label: "target", sub: "waiting", tone: undefined } : d.outcome === "blocked" ? { label: "✕ blocked", sub: "nothing loaded", tone: "bad" } : d.outcome === "partial" ? { label: "target", sub: `${d.loaded.length} in, ${d.quarantined.length} quarantined`, tone: "warn" } : { label: "✓ target", sub: `${d.loaded.length} loaded`, tone: "ok" };
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} 110`} role="img" aria-label={`Quality gate. ${step.results.map((r) => `${r.label} ${r.severity}: ${r.failing.length ? `${r.failing.length} failing` : "pass"}`).join("; ") || "No check has run yet"}. Outcome: ${d ? d.outcome : "pending"}.`}>
      {Array.from({ length: n - 1 }, (_, i) => (
        <g key={i}><line className="arrow" x1={x(i) + bw} x2={x(i + 1) - 7} y1={y + bh / 2} y2={y + bh / 2} /><path className="head" d={`M${x(i + 1)} ${y + bh / 2} l-9 -5 v10 z`} /></g>
      ))}
      <g><rect className="box" x={0} y={y} width={bw} height={bh} rx={4} /><text x={bw / 2} y={y + 28} textAnchor="middle" fontSize={12} fontWeight={650}>batch</text><text x={bw / 2} y={y + 46} textAnchor="middle" fontSize={11} className="muted">{CUSTOMERS.length} rows</text></g>
      {CHECKS.map((k, i) => {
        const r = step.results.find((x) => x.check === k.id);
        const on = step.check === i;
        const sev = sc.severities[k.id];
        const tone = !r ? undefined : !r.failing.length ? "ok" : sev === "error" ? "bad" : "warn";
        return (
          <g key={k.id} data-tone={tone}>
            <rect className="box" x={x(i + 1)} y={y} width={bw} height={bh} rx={8} strokeWidth={on ? 2.5 : 1} strokeDasharray={r ? undefined : "4 3"} />
            <text x={x(i + 1) + bw / 2} y={y + 18} textAnchor="middle" fontSize={11} fontWeight={650}>{k.id}</text>
            <text x={x(i + 1) + bw / 2} y={y + 34} textAnchor="middle" fontSize={10} className="muted">{sev}</text>
            <text x={x(i + 1) + bw / 2} y={y + 51} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 500}>{!r ? "not run" : r.failing.length ? `✕ ${r.failing.length} failing` : "✓ pass"}</text>
          </g>
        );
      })}
      <g data-tone={outcome.tone}>
        <rect className="box" x={x(n - 1)} y={y} width={bw} height={bh} rx={4} strokeWidth={d ? 2.5 : 1} />
        <text x={x(n - 1) + bw / 2} y={y + 28} textAnchor="middle" fontSize={12} fontWeight={650}>{outcome.label}</text>
        <text x={x(n - 1) + bw / 2} y={y + 46} textAnchor="middle" fontSize={10} className="muted">{outcome.sub}</text>
      </g>
      <text x={0} y={14} fontSize={11} className="muted">checks run in order; severity error {sc.policy === "quarantine" ? "quarantines failing rows" : "blocks the load"}, warn only reports</text>
    </svg>
  );
}

export default function DeDataQualityWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="de-data-quality"
      scenarioLabel="Policy"
      scenarios={DQ_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <GateSvg step={step} sc={sc} />
          <div className="klw-tables">
            <DataTable caption="customers batch" columns={DQ_COLUMNS} statusLabel="Findings" rows={step.rows} />
            {step.check >= 0 && step.check < CHECKS.length ? <pre className="klw-pre" aria-label="Equivalent SQL that finds the failing rows">{CHECKS[step.check].sql}</pre> : null}
          </div>
        </>
      )}
    />
  );
}
