/**
 * PostgreSQL's plan as a ledger (Database plan mode): one row per plan node, indented by depth, with the planner's estimate and,
 * after EXPLAIN ANALYZE, the actual rows per loop and the loop count (PostgreSQL reports actual rows as an average per loop; a
 * correlated SubPlan runs once per outer row, so its loops are the outer row count). Timings are hidden by default: they vary
 * from run to run and machine to machine. Physical order only: this view never claims to be the logical order.
 */
import { useId, useState } from "react";
import { planRows, type PlanNodeLike } from "../../../lib/visual/classic/viewModel";
import { SourceChip } from "./SourceChip";

const num = (n: number | undefined) => (n === undefined ? "" : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));

export function ClassicPlanLedger({ plan, actual = false, ms }: { plan: PlanNodeLike; actual?: boolean; ms?: number }) {
  const rows = planRows(plan);
  const [timing, setTiming] = useState(false);
  const id = useId();
  const loops = actual && rows.some((r) => (r.loops ?? 1) > 1);
  return (
    <figure className="cx-plan min-w-0" data-testid={actual ? "plan-actual" : "plan-estimate"}>
      <figcaption className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <SourceChip source="plan" note={actual ? "EXPLAIN ANALYZE: actual rows." : "EXPLAIN: estimates only."} />
        {actual
          ? <span>Actual run (EXPLAIN ANALYZE){ms !== undefined ? `, ${ms} ms in this browser` : ""}. Actual rows are per loop.</span>
          : <span>Planner estimates (EXPLAIN). Nothing was executed.</span>}
        {actual && (
          <label htmlFor={id} className="ml-auto inline-flex items-center gap-1">
            <input id={id} type="checkbox" checked={timing} onChange={(e) => setTiming(e.target.checked)} /> Show timings
          </label>
        )}
      </figcaption>
      <div className="vizc-scroll overflow-x-auto" tabIndex={0} role="region" aria-label={actual ? "Actual plan" : "Estimated plan"}>
        <table className="cx-plan-table w-full font-mono text-xs">
          <thead>
            <tr>
              <th scope="col">Plan node</th>
              <th scope="col" className="cx-num" title="The planner's estimate of rows this node returns (per loop).">Est. rows</th>
              {actual && <th scope="col" className="cx-num" title="PostgreSQL reports actual rows as an average per loop.">Actual rows / loop</th>}
              {actual && <th scope="col" className="cx-num" title="How many times this node ran. A SubPlan runs once per outer row.">Loops</th>}
              {actual && timing && <th scope="col" className="cx-num">ms (total)</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-depth={r.depth}>
                <th scope="row" style={{ paddingLeft: `${0.4 + r.depth * 1.1}em` }} className="cx-plan-node">
                  {r.depth > 0 && <span aria-hidden className="text-ink-faint">└ </span>}
                  <span className="text-ink">{r.label}</span>
                  {r.tag && <span className="cx-tag ml-1">{r.tag}</span>}
                  {r.detail && <span className="block truncate text-ink-faint" title={r.detail}>{r.detail}</span>}
                </th>
                <td className="cx-num">{num(r.estRows)}</td>
                {actual && <td className="cx-num">{num(r.actualRowsPerLoop)}</td>}
                {actual && <td className="cx-num" data-many={(r.loops ?? 1) > 1 || undefined}>{num(r.loops)}</td>}
                {actual && timing && <td className="cx-num">{num(r.actualMs)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loops && <p className="mt-1 text-xs text-ink-muted">A node with more than one loop ran repeatedly; its total rows are rows per loop × loops.</p>}
    </figure>
  );
}
