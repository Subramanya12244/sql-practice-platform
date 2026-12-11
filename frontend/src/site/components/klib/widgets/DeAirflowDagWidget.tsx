/** de-airflow-dag widget (D2): a DAG run on a virtual clock with task-instance states, retries and upstream_failed. */
import { DAG_SCENARIOS, clock, type DagScenario, type DagStep, type TiState } from "../../../lib/klib/widgets/deAirflowDag";
import type { Tone } from "../../../lib/klib/widgets/core";
import { DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const STATE_LOOK: Record<TiState, { tone?: Tone; glyph: string }> = {
  "no status": { glyph: "○" },
  queued: { tone: "muted", glyph: "…" },
  running: { tone: "info", glyph: "▶" },
  up_for_retry: { tone: "warn", glyph: "↻" },
  success: { tone: "ok", glyph: "✓" },
  failed: { tone: "bad", glyph: "✕" },
  upstream_failed: { tone: "warn", glyph: "⊘" },
};

/** Column/row of each task in the drawing (left to right in dependency order). */
const POS: Record<string, [number, number]> = { extract_orders: [0, 0], extract_customers: [0, 1], transform: [1, 0.5], quality_check: [2, 0.5], load: [3, 0.5], notify: [4, 0.5] };

function DagSvg({ step, sc }: { step: DagStep; sc: DagScenario }) {
  const W = 680, bw = 122, bh = 50, H = 150;
  const gx = (W - bw) / 4;
  const xy = (id: string) => { const [c, r] = POS[id]; return { x: c * gx, y: 10 + r * 78 }; };
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`DAG ${sc.dag.name} at ${clock(step.t)}: ${sc.dag.tasks.map((t) => `${t.id} ${step.states[t.id]}`).join(", ")}.`}>
      {sc.dag.tasks.flatMap((t) => t.deps.map((d) => {
        const a = xy(d), b = xy(t.id);
        const x1 = a.x + bw, y1 = a.y + bh / 2, x2 = b.x - 6, y2 = b.y + bh / 2;
        const on = step.changed.includes(t.id) && step.states[t.id] === "running";
        return (
          <g key={`${d}-${t.id}`}>
            <path className={`arrow${on ? " is-on" : ""}`} d={`M${x1} ${y1} C${x1 + 14} ${y1}, ${x2 - 14} ${y2}, ${x2} ${y2}`} />
            <path className={`head${on ? " is-on" : ""}`} d={`M${b.x} ${y2} l-8 -4.5 v9 z`} />
          </g>
        );
      }))}
      {sc.dag.tasks.map((t) => {
        const s = step.states[t.id];
        const look = STATE_LOOK[s];
        const { x, y } = xy(t.id);
        const on = step.changed.includes(t.id);
        return (
          <g key={t.id} data-tone={look.tone}>
            <rect className="box" x={x} y={y} width={bw} height={bh} rx={8} strokeWidth={on ? 2.5 : 1} strokeDasharray={s === "no status" ? "4 3" : undefined} />
            <text x={x + bw / 2} y={y + 20} textAnchor="middle" fontSize={11} fontWeight={650}>{t.id}</text>
            <text x={x + bw / 2} y={y + 38} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 500}>{look.glyph} {s}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function DeAirflowDagWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="de-airflow-dag"
      scenarioLabel="What happens in this run"
      scenarios={DAG_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <DagSvg step={step} sc={sc} />
          <p className="klw-note">Virtual clock {clock(step.t)} since the run started. Every task: retries=2, retry_delay=5 min, trigger rule all_success. Durations are example values, not measurements.</p>
          <DataTable caption="Task attempts so far" columns={["task", "attempt", "start", "end"]} statusLabel="Result"
            rows={step.attempts.map((a) => {
              const running = a.end > step.t;
              return { cells: [a.task, `${a.attempt} of ${a.of}`, clock(a.start), running ? "…" : clock(a.end)], tone: running ? ("info" as const) : a.ok ? ("ok" as const) : ("bad" as const), status: running ? "running" : a.ok ? "success" : "failed (exception)" };
            })}
            empty="(no attempts yet: tasks are queued)" />
        </>
      )}
    />
  );
}
