/**
 * The SQL checkpoint list: logical inspection checkpoints grouped by block (CTEs, main query, subqueries), each with a rows-in →
 * rows-out flow bar drawn to scale with the exact numbers, its label (executed / derived / illustrative) and a current marker.
 * Arrow keys move between checkpoints (roving focus); Enter opens one. For a query with two or more CTEs a dependency graph
 * view lays the CTEs out in columns from the analysis's graph; a node opens the first checkpoint of its block.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { GitBranch, List } from "lucide-react";
import type { DebugUnit } from "../../../lib/debug/types";
import type { SqlDebugUnit } from "../../../lib/debug/sqlStages";
import { flowBars, groupUnits, layoutCteGraph } from "../../../lib/debug/sqlVisual";
import { Bar, LabelBadge, num, subtle } from "./shared";

export const CHECKPOINTS_HEADER = "Logical inspection checkpoints (not PostgreSQL breakpoints)";

export function UnitsPanel({ units, position, onGo, disabled }: { units: DebugUnit[]; position: number; onGo(i: number): void; disabled: boolean }) {
  const graph = (units[0] as SqlDebugUnit | undefined)?.visual?.graph;
  const [view, setView] = useState<"list" | "graph">("list");
  const shown = graph ? view : "list";
  if (!units.length) {
    return (
      <div className="space-y-1 p-3" data-testid="debug-units-empty">
        <p className="text-xs font-medium text-ink">{CHECKPOINTS_HEADER}</p>
        <p className={subtle}>No checkpoints yet. Start the session to inspect the query step by step.</p>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1 pt-2">
        <p className="text-[11px] text-ink-muted">{CHECKPOINTS_HEADER}</p>
        {graph && (
          <div role="group" aria-label="Checkpoint view" className="inline-flex rounded-control border border-surface-border p-0.5">
            {(["list", "graph"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={shown === v} onClick={() => setView(v)}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded px-2 text-[11px] font-medium focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px] ${shown === v ? "bg-hover/10 text-ink" : "text-ink-muted hover:text-ink"}`}>
                {v === "list" ? <List className="h-3.5 w-3.5" aria-hidden /> : <GitBranch className="h-3.5 w-3.5" aria-hidden />}
                {v === "list" ? "List" : "CTE graph"}
              </button>
            ))}
          </div>
        )}
      </div>
      {shown === "graph" && graph ? <CteGraphView units={units} position={position} onGo={onGo} disabled={disabled} /> : <CheckpointList units={units} position={position} onGo={onGo} disabled={disabled} />}
    </div>
  );
}

function CheckpointList({ units, position, onGo, disabled }: { units: DebugUnit[]; position: number; onGo(i: number): void; disabled: boolean }) {
  const groups = useMemo(() => groupUnits(units), [units]);
  const bars = useMemo(() => flowBars(units), [units]);
  const listRef = useRef<HTMLOListElement>(null);
  // Roving focus: Up/Down/Home/End move between checkpoint buttons without changing the current checkpoint.
  const onKey = (e: KeyboardEvent<HTMLOListElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const btns = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-unit]") ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : Math.max(0, Math.min(btns.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    btns[next]?.focus();
  };
  return (
    <ol ref={listRef} className="space-y-2 px-2 pb-2" data-testid="debug-units" aria-label="Checkpoints" onKeyDown={onKey}>
      {groups.map((g) => (
        <li key={`${g.block}-${g.items[0].index}`}>
          {(groups.length > 1 || g.kind !== "main") && (
            <p className="px-1 pb-0.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-ink-faint" id={`dbg-grp-${g.items[0].index}`}>{g.title}</p>
          )}
          <ol className="space-y-0.5 border-l border-surface-border pl-1.5" aria-labelledby={groups.length > 1 || g.kind !== "main" ? `dbg-grp-${g.items[0].index}` : undefined}>
            {g.items.map(({ unit: u, index: i }) => {
              const cur = i === position;
              const b = bars[i];
              return (
                <li key={u.id}>
                  <button type="button" data-unit={i} disabled={disabled} onClick={() => onGo(i)} tabIndex={cur ? 0 : -1}
                    aria-current={cur ? "step" : undefined} data-current={cur ? "true" : undefined}
                    className={`flex min-h-[44px] w-full flex-col items-stretch gap-1 rounded-control border px-2 py-1.5 text-left text-xs focus-visible:outline-2 disabled:opacity-60 ${cur ? "border-accent/60 bg-accent/10" : "border-transparent hover:bg-hover/5"}`}>
                    <span className="flex w-full flex-wrap items-center gap-1.5">
                      {cur && <span className="font-semibold text-accent">Current:</span>}
                      <span className="font-medium text-ink">{u.title}</span>
                      <LabelBadge label={u.label} />
                    </span>
                    <span className="grid grid-cols-[2.25rem_1fr] items-center gap-x-1.5 gap-y-0.5" aria-hidden>
                      <span className="text-[10px] text-ink-faint">in</span><Bar frac={b.inFrac} tone="muted" />
                      <span className="text-[10px] text-ink-faint">out</span><Bar frac={b.outFrac} tone={u.label === "illustrative" ? "muted" : "accent"} />
                    </span>
                    <span className="font-mono tabular-nums text-ink-muted" data-testid="debug-unit-rows">{num(u.inputRows)} in → {num(u.outputRows)} out</span>
                    {u.label === "illustrative" && u.reason && <span className="text-ink-muted">Not run: {u.reason}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** CTEs in dependency columns (dependencies left, the main query right); each node is a button to its first checkpoint. */
function CteGraphView({ units, position, onGo, disabled }: { units: DebugUnit[]; position: number; onGo(i: number): void; disabled: boolean }) {
  const graph = (units[0] as SqlDebugUnit).visual!.graph!;
  const layout = useMemo(() => layoutCteGraph(graph), [graph]);
  const curBlock = (units[position] as SqlDebugUnit | undefined)?.visual?.blockId;
  const reads = (id: string) => layout.edges.filter((e) => e.to === id).map((e) => graph.nodes.find((n) => n.id === e.from)?.name ?? e.from);
  return (
    <div className="px-3 pb-3" data-testid="debug-cte-graph">
      <p className={`${subtle} mb-2`}>Each column reads only from columns to its left. Select a CTE to open its first checkpoint.</p>
      <ol className="flex flex-wrap items-start gap-3 sm:flex-nowrap sm:overflow-x-auto" aria-label="CTE dependency graph, in dependency order">
        {layout.columns.map((col, ci) => (
          <li key={ci} className="flex min-w-[9rem] flex-1 flex-col gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{ci === 0 ? "Reads tables only" : `Step ${ci + 1}`}</span>
            <ul className="flex flex-col gap-2">
              {col.map((n) => {
                const from = reads(n.id);
                const here = curBlock !== undefined && (n.id === curBlock || curBlock.startsWith(`${n.id}/`));
                return (
                  <li key={n.id}>
                    <button type="button" disabled={disabled} onClick={() => onGo(n.firstUnit)} aria-current={here ? "true" : undefined}
                      className={`flex min-h-[44px] w-full flex-col items-start rounded-control border px-2 py-1.5 text-left text-xs focus-visible:outline-2 ${here ? "border-accent/60 bg-accent/10" : "border-surface-border hover:bg-hover/5"}`}>
                      <span className="font-mono font-semibold text-ink">{n.name}{n.recursive && <span className="ml-1 font-sans text-[10px] font-normal text-ink-muted">recursive</span>}</span>
                      <span className="text-[11px] text-ink-muted">{from.length ? `reads ${from.join(", ")}` : "reads no CTE"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
