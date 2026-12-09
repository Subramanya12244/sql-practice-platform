/**
 * The query's structure as a tree (main query, its clauses and subqueries, then each CTE). Selecting a node highlights its text in
 * the editor (through the host's `onClause`, the same channel the steps use) and, when the node has steps, moves the playback to its
 * first step. WAI-ARIA tree pattern: one tab stop, Up/Down move, Right opens or enters, Left closes or leaves, Home/End, Enter selects.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { TreeNode } from "../../../lib/visual/classic/viewModel";
import { SourceChip } from "./SourceChip";

interface Flat { node: TreeNode; level: number; parent: string | null }

function flatten(nodes: TreeNode[], open: Set<string>, level = 1, parent: string | null = null, out: Flat[] = []): Flat[] {
  for (const n of nodes) {
    out.push({ node: n, level, parent });
    if (n.children.length && open.has(n.id)) flatten(n.children, open, level + 1, n.id, out);
  }
  return out;
}

export function ClassicStructureTree({ nodes, selected, onSelect, label = "Query structure" }: {
  nodes: TreeNode[];
  selected?: string | null;
  onSelect: (n: TreeNode) => void;
  label?: string;
}) {
  // top-level blocks open by default, so every CTE and the main query's clauses are one look away
  const [open, setOpen] = useState<Set<string>>(() => new Set(nodes.map((n) => n.id)));
  const visible = useMemo(() => flatten(nodes, open), [nodes, open]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const current = visible.find((f) => f.node.id === focusId)?.node.id ?? selected ?? visible[0]?.node.id;
  const refs = useRef(new Map<string, HTMLElement>());
  const uid = useId();
  const focus = (id: string | undefined) => { if (!id) return; setFocusId(id); refs.current.get(id)?.focus(); };
  const toggle = (id: string, to?: boolean) => setOpen((s) => { const n = new Set(s); if (to ?? !n.has(id)) n.add(id); else n.delete(id); return n; });

  const onKey = (e: KeyboardEvent, f: Flat) => {
    const i = visible.findIndex((x) => x.node.id === f.node.id);
    const has = f.node.children.length > 0;
    const isOpen = open.has(f.node.id);
    const keys: Record<string, () => void> = {
      ArrowDown: () => focus(visible[i + 1]?.node.id),
      ArrowUp: () => focus(visible[i - 1]?.node.id),
      Home: () => focus(visible[0]?.node.id),
      End: () => focus(visible[visible.length - 1]?.node.id),
      ArrowRight: () => (has ? (isOpen ? focus(f.node.children[0].id) : toggle(f.node.id, true)) : undefined),
      ArrowLeft: () => (has && isOpen ? toggle(f.node.id, false) : focus(f.parent ?? undefined)),
      Enter: () => onSelect(f.node),
      " ": () => onSelect(f.node),
    };
    const k = keys[e.key];
    if (!k) return;
    e.preventDefault();
    e.stopPropagation(); // the visualizer's own Home/End/arrow keys move the playback; inside the tree they move the focus
    k();
  };

  const render = (list: TreeNode[], level: number, parent: string | null) => list.map((n) => {
    const f: Flat = { node: n, level, parent };
    const has = n.children.length > 0;
    return (
      // The name is the node's own label and count only: a treeitem's text would otherwise include its children and its detail.
      <li key={n.id} role="treeitem" aria-level={level}
        aria-label={`${n.label}${n.rows !== undefined ? `, ${n.rows} row${n.rows === 1 ? "" : "s"}` : ""}`} aria-describedby={n.detail ? `${uid}-${n.id}` : undefined} aria-expanded={has ? open.has(n.id) : undefined} aria-selected={selected === n.id}
        tabIndex={current === n.id ? 0 : -1} ref={(el) => { if (el) refs.current.set(n.id, el); else refs.current.delete(n.id); }}
        onKeyDown={(e) => onKey(e, f)} onFocus={(e) => { if (e.target === e.currentTarget) setFocusId(n.id); }}
        onClick={(e) => { e.stopPropagation(); setFocusId(n.id); onSelect(n); }} data-kind={n.kind} className="cx-tree-item">
        <span className="cx-tree-row">
          {has ? <span aria-hidden className="cx-tree-twist" onClick={(e) => { e.stopPropagation(); toggle(n.id); }}>{open.has(n.id) ? "▾" : "▸"}</span> : <span aria-hidden className="cx-tree-twist" />}
          <span className="cx-tree-label font-semibold text-ink">{n.label}</span>
          {n.detail && <span id={`${uid}-${n.id}`} className="cx-tree-detail font-mono text-ink-faint">{n.detail}</span>}
          {n.rows !== undefined && <span className="cx-tree-rows font-mono tabular-nums text-ink-muted">({n.rows.toLocaleString()} row{n.rows === 1 ? "" : "s"})</span>}
          {n.outerRefs && <span className="cx-tag" title="Correlated: reads a column of the outer query, so it is evaluated for each outer row.">uses {n.outerRefs.join(", ")}</span>}
          {n.kind !== "clause" && <SourceChip source={n.source} />}
          {n.fallback && <span className="text-[10px] text-ink-muted" title={n.fallback}>not stepped</span>}
        </span>
        {has && open.has(n.id) && <ul role="group" className="cx-tree-group">{render(n.children, level + 1, n.id)}</ul>}
      </li>
    );
  });

  if (!nodes.length) return null;
  return <ul role="tree" aria-label={label} className="cx-tree text-xs">{render(nodes, 1, null)}</ul>;
}
