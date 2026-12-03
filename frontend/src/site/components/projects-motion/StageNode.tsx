import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import type { PipelineKind } from "../anim/PipelineNode";

/** The chamfered outline of a stage box: a rectangle with the top-right corner cut at 45 degrees (the anvil mark's horn). */
export const chamferPoints = (w: number, h: number, c: number) => `0,0 ${w - c},0 ${w},${c} ${w},${h} 0,${h}`;

/**
 * One stage of the project's pipeline, drawn as a chamfered box on the ruled grid. It behaves exactly like the foundation's
 * `PipelineNode` (it is the same control, drawn differently, because a rounded SVG rect cannot be chamfered from outside):
 * Tab reaches every node (`role="button"`, `tabIndex 0`), focus previews it like hover, Enter or Space select, the arrow keys, Home
 * and End are handled by the surrounding `PipelineNodeGroup`, a tap selects, and the name and description are in the SVG itself
 * (`aria-label`, `<title>`, `<desc>`). The kind is also a shape cue so colour is never the only difference: a source has a heavy
 * left edge, a stored table a header rule, an output a heavy base, a processing step is plain.
 */
export function StageNode({ id, x, y, width, height, num, label, kind, detail, selected, active, onSelect, onPreview, children }: {
  id: string; x: number; y: number; width: number; height: number;
  /** Reading-order number, shown as 01, 02 ... and matching the text list and the plate's parts list. */
  num: number;
  label: string; kind: PipelineKind; detail: string;
  selected: boolean; active: boolean;
  onSelect: (id: string) => void; onPreview: (id: string | null) => void;
  children?: ReactNode;
}) {
  const select = () => onSelect(id);
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(); } };
  const n = String(num).padStart(2, "0");
  return (
    <g
      className="pl-node" role="button" tabIndex={0} aria-pressed={selected} aria-label={`${n}, ${label}, ${kind}. ${detail}`}
      data-pipeline-node={id} data-kind={kind} data-active={active ? "true" : "false"}
      onClick={select} onKeyDown={onKeyDown}
      onPointerEnter={(e: ReactPointerEvent<SVGGElement>) => { if (e.pointerType === "mouse") onPreview(id); }}
      onPointerLeave={(e: ReactPointerEvent<SVGGElement>) => { if (e.pointerType === "mouse") onPreview(null); }}
      onFocus={() => onPreview(id)} onBlur={() => onPreview(null)}
    >
      <title>{label}</title>
      <desc>{detail}</desc>
      <g transform={`translate(${x} ${y})`}>
        <polygon className="pl-node__box" points={chamferPoints(width, height, 10)} />
        {kind === "source" && <path className="pl-node__cue" d={`M 2.5 0 V ${height}`} strokeWidth={5} />}
        {kind === "store" && <path className="pl-node__cue" d={`M 0 24 H ${width}`} strokeWidth={1} />}
        {kind === "serve" && <path className="pl-node__cue" d={`M 0 ${height - 2.5} H ${width}`} strokeWidth={5} />}
        <text className="pl-node__kind" x={14} y={17}>{n}  {kind}</text>
        <text className="pl-node__label" x={14} y={height - 12}>{label}</text>
        {children}
      </g>
    </g>
  );
}
