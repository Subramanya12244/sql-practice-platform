import { useId, useMemo, useRef, useState } from "react";
import { PipelineEdge, PipelineNode, PipelineNodeGroup } from "../anim/PipelineNode";
import { CINEMATIC_EASE, sec } from "../../lib/anim/tokens";
import { useGsapContext } from "../../lib/anim/useGsapContext";
import { isFinished, taskState, type TaskRef } from "../../lib/projectsLab";
import type { ProjectProgress } from "../../lib/projects";
import { describeFlow, layoutFlow, projectFlow, NODE_H, type TaskLike } from "./pipelineModel";
import "./projects-motion.css";

type ProjectForPipeline = { slug: string; body: string; dataset: string; tasks: (TaskLike & { type: TaskRef["type"] })[] };

/**
 * The interactive data pipeline of one project. The nodes and edges are the project's own architecture diagram (read from its
 * Markdown), laid out as columns. Hover or focus previews a stage, a click or tap selects it, arrow keys, Home and End walk
 * the stages, and the panel under the diagram says what the stage reads, feeds and which tasks relate to it. Every stage is
 * also in a plain list underneath, so nothing depends on the picture. The first time the diagram scrolls into view its edges
 * draw on (GSAP, loaded lazily, never under reduced motion); it is interrupted by any input and never loops.
 */
export function ProjectPipeline({ project, progress }: { project: ProjectForPipeline; progress: ProjectProgress }) {
  const flow = useMemo(() => projectFlow(project), [project]);
  const layout = useMemo(() => layoutFlow(flow), [flow]);
  const text = useMemo(() => describeFlow(flow, project.tasks), [flow, project.tasks]);
  const textById = useMemo(() => new Map(text.map((t) => [t.id, t])), [text]);
  const ids = useMemo(() => layout.nodes.slice().sort((a, b) => a.layer - b.layer || a.y - b.y).map((n) => n.id), [layout]);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const current = preview ?? selected;
  const cur = current ? textById.get(current) ?? null : null;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const root = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const taskRefs = useMemo(() => new Map(project.tasks.map((t) => [t.id, { id: t.id, type: t.type, title: t.title } as TaskRef])), [project.tasks]);
  /** A stage is marked done only when it has related tasks and every one of them is finished in this browser. */
  const doneOf = (id: string) => {
    const t = textById.get(id)?.tasks ?? [];
    return t.length > 0 && t.every((x) => { const ref = taskRefs.get(x.id); return !!ref && isFinished(taskState(ref, progress)); });
  };
  const neighbours = (id: string | null) => {
    const s = new Set<string>();
    if (id) for (const e of layout.edges) { if (e.from === id) s.add(e.key); if (e.to === id) s.add(e.key); }
    return s;
  };
  const lit = neighbours(current);

  useGsapContext(root, ({ gsap, ScrollTrigger }) => {
    const svg = svgRef.current;
    if (!svg) return;
    // Already on screen when the scene starts: leave it as it is (hiding it now would flash).
    if (svg.getBoundingClientRect().top < window.innerHeight * 0.88) return;
    const edges = Array.from(svg.querySelectorAll<SVGPathElement>(".df-pedge"));
    const heads = Array.from(svg.querySelectorAll<SVGPathElement>(".pl-head"));
    const nodes = Array.from(svg.querySelectorAll<SVGGElement>(".df-pnode"));
    const step = 0.16;
    const layerOf = new Map(layout.nodes.map((n) => [n.id, n.layer]));
    const tl = gsap.timeline({ paused: true, defaults: { ease: CINEMATIC_EASE.out } });
    nodes.forEach((el) => tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: sec("settle"), clearProps: "opacity" }, (layerOf.get(el.getAttribute("data-pipeline-node") ?? "") ?? 0) * step));
    edges.forEach((path, i) => {
      const e = layout.edges[i];
      const at = ((layerOf.get(e.from) ?? 0) + 0.5) * step;
      const len = path.getTotalLength();
      tl.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: sec("settle") * 1.4, clearProps: "strokeDasharray,strokeDashoffset" }, at);
      if (heads[i]) tl.fromTo(heads[i], { opacity: 0 }, { opacity: 1, duration: 0.18, clearProps: "opacity" }, at + sec("settle") * 1.2);
    });
    // Any input finishes the scene at once: it never blocks or delays a click, a key or a tap.
    const finish = () => { tl.progress(1); };
    for (const type of ["pointerdown", "focusin", "keydown"]) svg.addEventListener(type, finish, { once: true });
    ScrollTrigger.create({ trigger: svg, start: "top 88%", once: true, onEnter: () => { tl.play(); } });
  }, [layout]);

  return (
    <section data-help="project-pipeline" className="pl-pipe mt-4 rounded-lg border border-surface-border bg-surface-raised p-3.5" aria-labelledby={`${uid}-h`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={`${uid}-h`} className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Interactive pipeline</h2>
        <p className="text-xs text-ink-muted">
          {flow.origin === "diagram" ? "From this project's own architecture diagram." : "Overview built from the task list (this project has no architecture diagram)."} Hover, focus or tap a stage.
        </p>
      </div>
      <div ref={root}>
        <div className="pl-pipe__scroll mt-3" data-pipe-scroll>
          <svg ref={svgRef} className="pl-pipe__svg" width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} focusable="false">
            <PipelineNodeGroup ids={ids} label={`${flow.nodes.length} pipeline stages in flow order`}>
              {layout.edges.map((e) => (
                <g key={e.key} className="pl-edge" data-lit={lit.has(e.key) ? "true" : "false"}>
                  <PipelineEdge d={e.d} active={lit.has(e.key)} />
                  <path className="pl-head" d={e.head} aria-hidden="true" />
                </g>
              ))}
              {layout.nodes.map((n) => {
                const t = textById.get(n.id)!;
                // The node is drawn at 0,0 inside our own translated group: PipelineNode positions itself with a transform
                // attribute, which the hover and focus CSS transform (translateY(-2px)) would replace, sending the node to the origin.
                return (
                  <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
                  <PipelineNode id={n.id} x={0} y={0} width={n.w} height={NODE_H} label={n.label} kind={n.kind} detail={t.sentence}
                    selected={selected === n.id} active={current === n.id} onSelect={(id) => setSelected((s) => (s === id ? null : id))} onPreview={setPreview}>
                    {doneOf(n.id) && (
                      <g className="pl-done" aria-hidden="true">
                        <circle cx={n.w - 14} cy={14} r={8} />
                        <path d={`M ${n.w - 18} 14 l 3 3 l 6 -6`} />
                      </g>
                    )}
                  </PipelineNode>
                  </g>
                );
              })}
            </PipelineNodeGroup>
          </svg>
        </div>
        <div className="pl-pipe__panel mt-3" data-pipe-panel>
          {cur ? (
            <>
              <p className="text-sm font-semibold text-ink">{cur.label} <span className="ml-1 text-[11px] font-medium uppercase tracking-wider text-ink-faint">{cur.kind}</span></p>
              <p className="mt-0.5 text-sm text-ink-muted">{cur.kindText}.{cur.reads.length > 0 && <> Reads from {cur.reads.join(", ")}.</>}{cur.feeds.length > 0 && <> Feeds {cur.feeds.join(", ")}.</>}{cur.loopsTo.length > 0 && <> Loops back to {cur.loopsTo.join(", ")}.</>}</p>
              {cur.tasks.length > 0 && (
                <p className="mt-1 text-sm text-ink-muted">Related tasks: {cur.tasks.map((t, i) => <span key={t.id}><a href={`#task-${t.id}`} className="text-accent hover:underline">{t.title}</a>{i < cur.tasks.length - 1 ? ", " : ""}</span>)}.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-muted">Pick a stage to see what it reads, what it feeds and which tasks relate to it. Arrow keys move between stages.</p>
          )}
        </div>
      </div>
      <ol aria-label="Pipeline stages, in text" className="pl-pipe__list mt-3 grid gap-x-6 gap-y-1.5 text-sm md:grid-cols-2">
        {ids.map((id, i) => {
          const t = textById.get(id)!;
          return (
            <li key={id} data-current={current === id ? "true" : "false"} className="flex gap-2">
              <span className="w-5 shrink-0 text-right text-xs tabular-nums text-ink-faint">{i + 1}</span>
              <span className="min-w-0 text-ink-muted"><span className="font-medium text-ink">{t.label}</span> ({t.kind}){doneOf(id) ? ", done" : ""}. {t.sentence}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
