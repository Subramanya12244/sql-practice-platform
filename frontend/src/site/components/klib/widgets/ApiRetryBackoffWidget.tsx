/** api-retry-backoff widget (D2): attempts and waits on a virtual-clock timeline, with the attempt log as a table. */
import { RETRY_SCENARIOS, fmtS, type RetryEvent, type RetryScenario } from "../../../lib/klib/widgets/apiRetryBackoff";
import { DataTable, KV, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

function Timeline({ sc, shown, clock }: { sc: RetryScenario; shown: number; clock: number }) {
  const W = 680, L = 16, R = 16, total = Math.max(1, Math.ceil(sc.result.totalS));
  const x = (s: number) => L + (s / total) * (W - L - R);
  const ticks = Array.from({ length: total + 1 }, (_, i) => i);
  const ev = sc.events.slice(0, shown);
  const row = (e: RetryEvent) => (e.kind === "attempt" ? 22 : 58);
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} 112`} role="img" aria-label={`Virtual-clock timeline, ${fmtS(clock)} elapsed: ${ev.map((e) => e.label).join(", ") || "nothing sent yet"}.`}>
      <text x={L} y={14} fontSize={11} className="muted">attempts</text>
      <text x={L} y={50} fontSize={11} className="muted">waits</text>
      {ev.map((e, i) => (
        <g key={i} data-tone={e.tone}>
          <rect className="box" x={x(e.start)} y={row(e)} width={Math.max(3, x(e.end) - x(e.start))} height={18} rx={3} strokeDasharray={e.kind === "wait" ? "4 3" : undefined} strokeWidth={i === shown - 1 ? 2.5 : 1} />
          {x(e.end) - x(e.start) > 44 ? <text x={x(e.start) + 4} y={row(e) + 13} fontSize={11} className={i === shown - 1 ? "is-on-text" : undefined}>{e.label}</text> : <text x={x(e.start)} y={row(e) - 3} fontSize={10}>{e.label}</text>}
        </g>
      ))}
      <line className="line" x1={L} x2={W - R} y1={88} y2={88} />
      {ticks.map((t) => (
        <g key={t}>
          <line className="line" x1={x(t)} x2={x(t)} y1={85} y2={91} />
          <text x={x(t)} y={104} fontSize={10} textAnchor="middle" className="muted">{t}s</text>
        </g>
      ))}
      <line x1={x(clock)} x2={x(clock)} y1={16} y2={92} stroke="currentColor" strokeWidth={1.5} className="arrow is-on" />
    </svg>
  );
}

export default function ApiRetryBackoffWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="api-retry-backoff"
      scenarioLabel="Retry policy and server"
      scenarios={RETRY_SCENARIOS}
      render={(step, _i, sc) => {
        const attempts = sc.events.slice(0, step.events).filter((e) => e.kind === "attempt");
        return (
          <>
            <Timeline sc={sc} shown={step.events} clock={step.clock} />
            <div className="klw-tables">
              <DataTable caption="Attempt log (virtual seconds)" columns={["attempt", "sent", "ended", "result"]}
                rows={attempts.map((a, i) => ({ cells: [a.n, fmtS(a.start), fmtS(a.end), a.label.replace(/^#\d+ /, "")], tone: a.tone, status: a.tone === "ok" ? "success" : a.tone === "bad" ? "not retryable" : "transient", active: i === attempts.length - 1 }))}
                empty="(nothing sent yet)" />
              <div className="klw-card">
                <h4>Client policy <Tag tone={sc.result.ok ? "ok" : "bad"}>{sc.result.ok ? "ends in success" : "ends in failure"}</Tag></h4>
                <KV items={[
                  ["Policy", sc.policy.kind === "none" ? "no retry" : sc.policy.kind === "fixed" ? `fixed ${fmtS(sc.policy.fixedS)}` : `base ${fmtS(sc.policy.baseS)} × 2^(n-1), cap ${fmtS(sc.policy.capS)}${sc.policy.kind === "jitter" ? `, full jitter (seed ${sc.policy.seed})` : ""}`],
                  ["Max attempts", String(sc.policy.maxAttempts)],
                  ["Timeout", `${fmtS(sc.policy.timeoutS)} per attempt`],
                  ["Retried on", "timeout, 429, 500, 502, 503, 504"],
                  ["Clock", fmtS(step.clock)],
                ]} />
              </div>
            </div>
          </>
        );
      }}
    />
  );
}
