import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { isPipelineKey, nextPipelineId, type PipelineKey } from "../../lib/anim/pipelineNav";
import "../../styles/anim.css";

export type PipelineKind = "source" | "transform" | "store" | "serve";

/**
 * One node of an interactive SVG data pipeline. Render it inside an <svg>, usually inside a `PipelineNodeGroup`.
 *
 * Pointer: hover (mouse) previews the node (`onPreview(id)`), click selects it. Keyboard: Tab reaches every node, focus
 * previews it exactly as hover does, Enter or Space selects, arrow keys, Home and End move between nodes (when inside a
 * `PipelineNodeGroup`), and a visible focus stroke marks the focused node. Touch: a tap selects. The node's name and
 * description are in the SVG itself (`aria-label`, `<title>`, `<desc>`), so the detail is available without hovering.
 */
export function PipelineNode({ id, x, y, width = 148, height = 56, label, kind = "transform", detail, selected = false, active = false, onSelect, onPreview, children }: {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  label: string;
  kind?: PipelineKind;
  /** What happens at this stage, one sentence. Exposed to assistive technology and as a tooltip. */
  detail: string;
  selected?: boolean;
  /** Highlight without selecting (e.g. data is flowing through it). */
  active?: boolean;
  onSelect?: (id: string) => void;
  /** Called with the id on hover or keyboard focus, and with null when that ends. */
  onPreview?: (id: string | null) => void;
  children?: ReactNode;
}) {
  const select = () => onSelect?.(id);
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(); }
  };
  return (
    <g
      className="df-pnode" role="button" tabIndex={0} aria-pressed={selected} aria-label={`${label}, ${kind}. ${detail}`}
      data-pipeline-node={id} data-kind={kind} data-active={active ? "true" : "false"}
      onClick={select} onKeyDown={onKeyDown}
      onPointerEnter={(e: ReactPointerEvent<SVGGElement>) => { if (e.pointerType === "mouse") onPreview?.(id); }}
      onPointerLeave={(e: ReactPointerEvent<SVGGElement>) => { if (e.pointerType === "mouse") onPreview?.(null); }}
      onFocus={() => onPreview?.(id)} onBlur={() => onPreview?.(null)}
    >
      <title>{label}</title>
      <desc>{detail}</desc>
      {/* Position on an outer group (a presentation attribute), lift on the inner one (a CSS transform replaces an attribute). */}
      <g transform={`translate(${x} ${y})`}>
        <g className="df-pnode__lift">
          <rect className="df-pnode__box" width={width} height={height} rx={12} />
          <text className="df-pnode__kind" x={14} y={20}>{kind}</text>
          <text className="df-pnode__label" x={14} y={40}>{label}</text>
          {children}
        </g>
      </g>
    </g>
  );
}

/** A line between two nodes. `active` lights it (opacity and colour only). */
export function PipelineEdge({ d, active = false }: { d: string; active?: boolean }) {
  return <path className="df-pedge" d={d} data-active={active ? "true" : "false"} aria-hidden="true" />;
}

/**
 * Wrap the nodes of one pipeline: names the group for assistive technology and adds arrow-key, Home and End navigation in
 * flow order (`ids`). Left or up goes back one, right or down forward, no wrap.
 */
export function PipelineNodeGroup({ ids, label, children }: { ids: readonly string[]; label: string; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (!isPipelineKey(e.key)) return;
    const el = (e.target as Element).closest?.("[data-pipeline-node]");
    const current = el?.getAttribute("data-pipeline-node") ?? null;
    const next = nextPipelineId(ids, current, e.key as PipelineKey);
    if (!next) return;
    e.preventDefault();
    const target = e.currentTarget.querySelector<SVGGElement>(`[data-pipeline-node="${CSS.escape(next)}"]`);
    target?.focus();
  };
  return <g role="group" aria-label={label} onKeyDown={onKeyDown}>{children}</g>;
}
