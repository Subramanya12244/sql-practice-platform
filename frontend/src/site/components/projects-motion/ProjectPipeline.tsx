import { useId, useMemo, useRef, useState } from "react";
import { PipelineEdge, PipelineNodeGroup } from "../anim/PipelineNode";
import { StageNode } from "./StageNode";
import { CINEMATIC_EASE, sec } from "../../lib/anim/tokens";
import { useGsapContext } from "../../lib/anim/useGsapContext";
import { isFinished, taskState, type TaskRef } from "../../lib/projectsLab";
import type { ProjectProgress } from "../../lib/projects";
import { describeFlow, layoutFlow, projectFlow, stageOrder, type TaskLike } from "./pipelineModel";
import "./projects-motion.css";

type ProjectForPipeline = { slug: string; body: string; dataset: string; tasks: (TaskLike & { type: TaskRef["type"] })[] };

/**
 * The interactive data pipeline of one project, drawn as a plate: the project's own architecture diagram (read from its Markdown)
 * as chamfered boxes on a ruled grid, edges as ruled lines with 45 degree bends. Hover or focus previews a stage, a click or tap
 * selects it, arrow keys, Home and End walk the stages, and the panel under the drawing says what the stage reads, feeds and which
 * tasks relate to it. Every stage is also in a numbered plain list underneath, so nothing depends on the picture.
 * The first time the drawing scrolls into view one row marker travels along each edge in stage order (GSAP, loaded lazily, never
 * under reduced motion). It runs once, any input finishes it at once, and it never loops. The markers are not part of the layout:
 * the stylesheet keeps them hidden until the scene shows them.
 */
export function ProjectPipeline({ project, progress }: { project: ProjectForPipeline; progress: ProjectProgress }) {
  const flow = useMemo(() => projectFlow(project), [project]);
  const layout = useMemo(() => layoutFlow(flow), [flow]);
  const text = useMemo(() => describeFlow(flow, project.tasks), [flow, project.tasks]);
  const textById = useMemo(() => new Map(text.map((t) => [t.id, t])), [text]);
  const ids = useMemo(() => stageOrder(layout), [layout]);
  const numOf = useMemo(() => new Map(ids.map((id, i) => [id, i + 1])), [ids]);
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
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>(".df-pedge"));
    const markers = Array.from(svg.querySelectorAll<SVGRectElement>(".pl-rail"));
    if (!paths.length || paths.length !== markers.length) return;
    const layerOf = new Map(layout.nodes.map((n) => [n.id, n.layer]));
    const step = 0.42;
    const tl = gsap.timeline({ paused: true });
    paths.forEach((path, i) => {
      const e = layout.edges[i];
      const marker = markers[i];
      const len = path.getTotalLength();
      const at = (layerOf.get(e.from) ?? 0) * step;
      const proxy = { t: 0 };
      const place = () => { const pt = path.getPointAtLength(len * proxy.t); marker.setAttribute("transform", `translate(${pt.x} ${pt.y})`); };
      tl.fromTo(proxy, { t: 0 }, {
        t: 1, duration: sec("scene") * 0.8, ease: CINEMATIC_EASE.inOut,
        onStart: () => { place(); gsap.set(marker, { visibility: "visible" }); },
        onUpdate: place,
        onComplete: () => { gsap.set(marker, { visibility: "hidden" }); },
      }, at);
    });
    // Any input finishes the run at once: it never blocks or delays a click, a key or a tap.
    const finish = () => { tl.progress(1); };
    for (const type of ["pointerdown", "focusin", "keydown"]) svg.addEventListener(type, finish, { once: true });
    ScrollTrigger.create({ trigger: svg, start: "top 88%", once: true, onEnter: () => { tl.play(); } });
  }, [layout]);

  return (
    <section data-help="project-pipeline" className="pl-pipe chamfer chamfer-edge mt-6 border border-surface-border bg-surface-raised p-4" aria-labelledby={`${uid}-h`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${uid}-h`} className="schema-eyebrow"><span data-part="mark">--</span><span data-part="label">PIPELINE</span><span data-part="type">{flow.nodes.length} stages</span></h2>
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
              <g className="pl-rails" aria-hidden="true">
                {layout.edges.map((e) => <rect key={e.key} className="pl-rail" x={-3.5} y={-3.5} width={7} height={7} />)}
              </g>
              {layout.nodes.map((n) => {
                const t = textById.get(n.id)!;
                return (
                  <StageNode key={n.id} id={n.id} x={n.x} y={n.y} width={n.w} height={n.h} num={numOf.get(n.id) ?? 0} label={n.label} kind={n.kind} detail={t.sentence}
                    selected={selected === n.id} active={current === n.id} onSelect={(id) => setSelected((s) => (s === id ? null : id))} onPreview={setPreview}>
                    {doneOf(n.id) && (
                      <g className="pl-done" aria-hidden="true">
                        <rect x={n.w - 30} y={7} width={13} height={13} />
                        <path d={`M ${n.w - 27} 13.5 l 3 3 l 5 -6`} />
                      </g>
                    )}
                  </StageNode>
                );
              })}
            </PipelineNodeGroup>
          </svg>
        </div>
        <div className="pl-pipe__panel mt-3" data-pipe-panel>
          {cur ? (
            <>
              <p className="text-sm font-semibold text-ink"><span className="font-mono text-xs tabular-nums text-ink-faint">{String(numOf.get(cur.id) ?? 0).padStart(2, "0")}</span> {cur.label} <span className="ml-1 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-faint">{cur.kind}</span></p>
              <p className="mt-0.5 text-sm text-ink-muted">{cur.kindText}.{cur.reads.length > 0 && <> Reads from {cur.reads.join(", ")}.</>}{cur.feeds.length > 0 && <> Feeds {cur.feeds.join(", ")}.</>}{cur.loopsTo.length > 0 && <> Loops back to {cur.loopsTo.join(", ")}.</>}</p>
              {cur.tasks.length > 0 && (
                <p className="mt-1 text-sm text-ink-muted">Related tasks: {cur.tasks.map((t, i) => <span key={t.id}><a href={`#task-${t.id}`} className="text-ink underline underline-offset-2 hover:decoration-2">{t.title}</a>{i < cur.tasks.length - 1 ? ", " : ""}</span>)}.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-muted">Pick a stage to see what it reads, what it feeds and which tasks relate to it. Arrow keys move between stages.</p>
          )}
        </div>
      </div>
      <ol aria-label="Pipeline stages, in text" className="pl-pipe__list mt-3 grid gap-x-8 text-sm md:grid-cols-2">
        {ids.map((id, i) => {
          const t = textById.get(id)!;
          return (
            <li key={id} data-current={current === id ? "true" : "false"} className="flex gap-3">
              <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 text-ink-muted"><span className="font-medium text-ink">{t.label}</span> ({t.kind}){doneOf(id) ? ", done" : ""}. {t.sentence}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
