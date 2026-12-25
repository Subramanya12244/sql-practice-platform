/**
 * PostgreSQL's physical plan (EXPLAIN FORMAT JSON through the adapter), separate from the logical checkpoints. A collapsible tree
 * with WAI-ARIA tree keyboard semantics (sqlVisual.treeKey): node type, relation, join type, estimated rows and cost, actual rows /
 * loops / time when ANALYZE ran, plain help text and a bar for the node's share of the total cost. "Estimated vs actual" is
 * flagged only when both exist. EXPLAIN ANALYZE runs the query, so it needs an explicit confirmation. No node type is called
 * good or bad.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import type { DebugAdapter, DebugPlan } from "../../../lib/debug/types";
import { planRows, treeKey, type PlanRow, type TreeKey } from "../../../lib/debug/sqlVisual";
import { buttonClass } from "../../ui";
import { Bar, num, subtle } from "./shared";

export const PLAN_STATEMENT = "This is PostgreSQL's physical plan; the Stages tab shows logical order.";

export function PlanPanel({ adapter }: { adapter: DebugAdapter }) {
  const [plan, setPlan] = useState<DebugPlan | null>(null);
  const [busy, setBusy] = useState<false | "plain" | "analyze">(false);
  const [confirming, setConfirming] = useState(false);
  const ask = async (analyze: boolean) => {
    if (!adapter.explain) return;
    setConfirming(false);
    setBusy(analyze ? "analyze" : "plain");
    try { setPlan(await adapter.explain({ analyze })); }
    catch (e) { setPlan({ ok: false, analyze, root: null, message: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 p-3" data-testid="debug-plan">
      <p className="text-sm text-ink">{PLAN_STATEMENT}</p>
      <p className={subtle}>The planner may join and filter in a different order than the logical checkpoints. EXPLAIN ANALYZE runs the query (yours, after the read-only check, inside a read-only transaction that is rolled back) to measure real rows and times.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass("primary", "md", "[@media(pointer:coarse)]:min-h-[44px]")} disabled={!!busy} onClick={() => void ask(false)}>
          {busy === "plain" && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Show plan (EXPLAIN)
        </button>
        {!confirming && (
          <button type="button" className={buttonClass("ghost", "md", "[@media(pointer:coarse)]:min-h-[44px]")} disabled={!!busy} onClick={() => setConfirming(true)}>
            {busy === "analyze" && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}Run EXPLAIN ANALYZE…
          </button>
        )}
      </div>
      {confirming && (
        <div role="group" aria-label="Confirm EXPLAIN ANALYZE" className="space-y-2 rounded-control border border-surface-border bg-surface-overlay px-3 py-2" data-testid="debug-plan-confirm">
          <p className="text-xs text-ink">EXPLAIN ANALYZE runs your query once (read-only checked, rolled back) to measure actual rows per node. Run it?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass("secondary", "sm", "[@media(pointer:coarse)]:min-h-[44px]")} onClick={() => void ask(true)}>Run EXPLAIN ANALYZE</button>
            <button type="button" className={buttonClass("ghost", "sm", "[@media(pointer:coarse)]:min-h-[44px]")} onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      )}
      <div aria-live="polite" aria-busy={!!busy}>
        {busy && <p className={subtle}>{busy === "analyze" ? "Running EXPLAIN ANALYZE…" : "Asking PostgreSQL for the plan…"}</p>}
        {!busy && !plan && <p className={subtle}>No plan yet. Show plan asks for estimates only and does not run the query.</p>}
        {!busy && plan && !plan.ok && <p role="alert" className="text-sm text-danger">{plan.message ?? "The plan is not available."}</p>}
        {!busy && plan?.ok && !plan.root && <p className={subtle}>PostgreSQL returned no plan nodes for this query.</p>}
        {plan?.ok && plan.root && <PlanTree plan={plan} />}
      </div>
    </div>
  );
}

function PlanTree({ plan }: { plan: DebugPlan }) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const rows = useMemo(() => planRows(plan.root, collapsed), [plan.root, collapsed]);
  const [focus, setFocus] = useState<string>(plan.root?.id ?? "");
  const treeRef = useRef<HTMLUListElement>(null);
  const toggle = (id: string) => setCollapsed((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const focusId = (id: string) => {
    setFocus(id);
    requestAnimationFrame(() => treeRef.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)?.focus());
  };
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      const r = rows.find((x) => x.node.id === focus);
      if (r?.node.children.length) { e.preventDefault(); toggle(r.node.id); }
      return;
    }
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = treeKey(rows, focus, e.key as TreeKey, collapsed);
    if (next.toggle) toggle(next.toggle);
    focusId(next.focus);
  };
  const hasActual = rows.some((r) => r.node.actualRows !== undefined);
  return (
    <div className="mt-1 space-y-2">
      {plan.message && <p className="text-xs text-ink">{plan.message}</p>}
      <p className={subtle}>
        {plan.analyze ? "EXPLAIN ANALYZE: this ran the query." : "EXPLAIN: estimates only; the query did not run."}
        {plan.planningMs !== undefined ? ` Planning ${plan.planningMs.toFixed(2)} ms.` : ""}
        {plan.executionMs !== undefined ? ` Execution ${plan.executionMs.toFixed(2)} ms.` : ""}
        {" "}Bars show each node's share of the total estimated cost (children included). Use the arrow keys to move and open nodes.
      </p>
      <ul ref={treeRef} role="tree" aria-label="Execution plan" className="space-y-1" onKeyDown={onKey} data-testid="debug-plan-tree">
        {rows.map((r) => <PlanNodeRow key={r.node.id} row={r} focused={r.node.id === focus} open={!collapsed.has(r.node.id)} onToggle={() => toggle(r.node.id)} onFocus={() => setFocus(r.node.id)} showActual={hasActual} />)}
      </ul>
    </div>
  );
}

/** One visible node, flattened with aria-level (the tree is rendered flat so keyboard focus order equals visual order). */
function PlanNodeRow({ row, focused, open, onToggle, onFocus, showActual }: { row: PlanRow; focused: boolean; open: boolean; onToggle(): void; onFocus(): void; showActual: boolean }) {
  const n = row.node;
  const parent = n.children.length > 0;
  const facts: string[] = [`est. ${num(n.estimatedRows)} row${n.estimatedRows === 1 ? "" : "s"}`];
  if (n.totalCost !== undefined) facts.push(`cost ${n.startupCost !== undefined ? `${n.startupCost.toFixed(2)}..` : ""}${n.totalCost.toFixed(2)}`);
  if (showActual && n.actualRows !== undefined) facts.push(`actual ${num(n.actualRows)} row${n.actualRows === 1 ? "" : "s"}${n.loops && n.loops > 1 ? ` × ${num(n.loops)} loops` : ""}`);
  if (n.actualMs !== undefined) facts.push(`${n.actualMs.toFixed(2)} ms`);
  return (
    <li role="treeitem" aria-level={row.depth + 1} aria-expanded={parent ? open : undefined} aria-selected={focused} tabIndex={focused ? 0 : -1} data-node={n.id}
      onFocus={onFocus} onClick={(e) => { e.stopPropagation(); onFocus(); }}
      className={`rounded-control border px-2 py-1.5 text-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-1 ${focused ? "border-accent/50" : "border-surface-border"}`}
      style={{ marginLeft: `${Math.min(row.depth, 8) * 12}px` }}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {parent ? (
          <button type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-label={open ? `Collapse ${n.type}` : `Expand ${n.type}`}
            className="-ml-1 inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:bg-hover/10 hover:text-ink [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
          </button>
        ) : <span className="inline-block w-5" aria-hidden />}
        <span className="font-mono font-semibold text-ink">{n.type}</span>
        {n.joinType && <span className="text-ink-muted">{n.joinType} join</span>}
        {n.relation && <span className="text-ink">on <span className="font-mono">{n.relation}</span></span>}
        {row.mismatch && (
          <span className="rounded border border-warn/60 bg-warn/10 px-1 text-[10px] font-medium text-ink" data-testid="debug-plan-mismatch">
            Estimated vs actual: {Math.round(row.mismatch.ratio)}× {row.mismatch.direction === "more" ? "more rows than estimated" : "fewer rows than estimated"}
          </span>
        )}
      </div>
      <p className="mt-0.5 font-mono tabular-nums text-ink-muted">{facts.join(" · ")}</p>
      {row.costFrac !== null && (
        <div className="mt-1 grid max-w-sm grid-cols-[1fr_3rem] items-center gap-2"><Bar frac={row.costFrac} /><span className="text-right font-mono text-[10px] tabular-nums text-ink-faint">{Math.round(row.costFrac * 100)}%</span></div>
      )}
      {n.help && <p className="mt-1 text-ink-muted">{n.help}</p>}
    </li>
  );
}
