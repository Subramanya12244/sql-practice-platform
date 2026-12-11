/** sql-window-frame widget (D2): a frame slides over ordered rows; compare ROWS and RANGE frames. */
import { DAY_SALES, FRAME_SCENARIOS } from "../../../lib/klib/widgets/sqlWindowFrame";
import { CodeBlock, DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const ROWS = [...DAY_SALES].sort((a, b) => a.day - b.day || a.id - b.id);

/** Rows as boxes on one line, grouped by day, with a bracket over the current frame. */
function FrameStrip({ current, frame }: { current: number; frame?: [number, number] }) {
  const W = 560, bw = 64, gap = 10, x0 = 20;
  const xs = ROWS.map((_r, i) => x0 + i * (bw + gap));
  const label = frame ? `Frame covers rows ${ROWS.slice(frame[0], frame[1] + 1).map((r) => r.id).join(", ")}; current row ${ROWS[current].id}.` : "No current row yet.";
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} 112`} role="img" aria-label={label}>
      {frame ? (
        <g>
          <path className="arrow is-on" d={`M${xs[frame[0]] - 4} 30 v-10 H${xs[frame[1]] + bw + 4} v10`} />
          <text x={(xs[frame[0]] + xs[frame[1]] + bw) / 2} y={14} textAnchor="middle" fontSize={11} fontWeight={700}>frame</text>
        </g>
      ) : null}
      {ROWS.map((r, i) => {
        const inF = frame && i >= frame[0] && i <= frame[1];
        return (
          <g key={r.id} data-tone={inF ? "info" : undefined}>
            <rect className="box" x={xs[i]} y={34} width={bw} height={40} rx={6} strokeWidth={i === current ? 3 : 1} />
            <text x={xs[i] + bw / 2} y={51} textAnchor="middle" fontSize={11} className="muted">row {r.id}</text>
            <text x={xs[i] + bw / 2} y={67} textAnchor="middle" fontSize={13} fontWeight={650}>{r.amount}</text>
            {i === current ? <text x={xs[i] + bw / 2} y={106} textAnchor="middle" fontSize={11} fontWeight={700}>current</text> : null}
          </g>
        );
      })}
      {[...new Set(ROWS.map((r) => r.day))].map((d) => {
        const idx = ROWS.map((r, i) => (r.day === d ? i : -1)).filter((i) => i >= 0);
        const a = xs[idx[0]], b = xs[idx.at(-1)!] + bw;
        return <g key={d}><line className="line" x1={a} x2={b} y1={80} y2={80} /><text x={(a + b) / 2} y={93} textAnchor="middle" fontSize={11} className="muted">day {d}</text></g>;
      })}
    </svg>
  );
}

export default function SqlWindowFrameWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="sql-window-frame"
      scenarioLabel="Frame"
      scenarios={FRAME_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <CodeBlock code={sc.sql} active={[2, 3]} label="The query" />
          <FrameStrip current={step.current} frame={step.frame} />
          <DataTable caption={step.table.caption} columns={step.table.columns} rows={step.table.rows} />
        </>
      )}
    />
  );
}
