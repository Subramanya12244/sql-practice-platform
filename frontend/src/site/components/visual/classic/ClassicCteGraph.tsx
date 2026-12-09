/**
 * The CTE dependency graph (replaces the mermaid chart in the Structure tab): each CTE is a box in a column one step to the right of
 * the CTEs it reads; the main query is last. Counts are the real row counts of each CTE when they could be run, otherwise no number.
 * Boxes are buttons (a click or Enter highlights the CTE in the editor and moves to its first step); lines are drawn underneath.
 */
import type { CteGraph, CteNode } from "../../../lib/visual/classic/viewModel";
import { SourceChip } from "./SourceChip";

const W = 168, H = 52, GX = 44, GY = 14;

export function ClassicCteGraph({ graph, selected, onSelect }: { graph: CteGraph; selected?: string | null; onSelect: (n: CteNode) => void }) {
  const layers = Math.max(...graph.nodes.map((n) => n.layer)) + 1;
  const rows = Math.max(...graph.nodes.map((n) => n.row)) + 1;
  const width = layers * W + (layers - 1) * GX;
  const height = rows * H + (rows - 1) * GY;
  const pos = new Map(graph.nodes.map((n) => [n.id, { x: n.layer * (W + GX), y: n.row * (H + GY) }]));
  const order = [...graph.nodes].sort((a, b) => a.layer - b.layer || a.row - b.row);
  return (
    <div className="cx-graph-scroll overflow-x-auto" tabIndex={-1}>
      <div className="cx-graph" style={{ width, height }} role="group" aria-label="CTE dependency graph: each box reads the boxes to its left">
        <svg width={width} height={height} aria-hidden className="cx-graph-lines">
          <defs>
            <marker id="cx-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker>
          </defs>
          {graph.nodes.flatMap((n) => n.dependsOn.map((d) => {
            const a = pos.get(d), b = pos.get(n.id);
            if (!a || !b) return null;
            const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 2, y2 = b.y + H / 2, mx = (x1 + x2) / 2;
            return <path key={`${d}>${n.id}`} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} markerEnd="url(#cx-arrow)" />;
          }))}
        </svg>
        {order.map((n) => {
          const p = pos.get(n.id)!;
          const main = n.id === graph.mainId;
          const reads = n.dependsOn.map((d) => graph.nodes.find((x) => x.id === d)?.name).filter(Boolean).join(", ");
          return (
            <button key={n.id} type="button" onClick={() => onSelect(n)} aria-pressed={selected === n.id}
              aria-label={`${main ? "main query" : `CTE ${n.name}`}${n.rows !== undefined ? `, ${n.rows} rows` : ""}${reads ? `, reads ${reads}` : ""}${n.unused ? ", unused" : ""}${n.recursive ? ", recursive" : ""}`}
              className="cx-node" data-main={main || undefined} data-unused={n.unused || undefined} style={{ left: p.x, top: p.y, width: W, height: H }}>
              <span className="cx-node-name font-mono">{main ? "main query" : n.name}{n.recursive && <span className="cx-tag ml-1">recursive</span>}</span>
              <span className="cx-node-meta">
                {n.rows !== undefined ? <span className="font-mono tabular-nums">({n.rows.toLocaleString()} row{n.rows === 1 ? "" : "s"})</span> : n.unused ? <span>unused: never run</span> : <span className="text-ink-faint">no count</span>}
                <SourceChip source={n.source} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
