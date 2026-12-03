import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProgressBar } from "../ui";
import { Icon } from "../Icon";
import { StatusChip } from "../projects/ProjectUi";
import { chamferClass } from "../ledger/ChamferBox";
import { Rule } from "../ledger/Rule";
import { RowCount } from "../ledger/RowCount";
import { isMotionReduced } from "../../lib/anim/motionGate";
import { isFinished, type ProjectProgressSummary, type TaskRef, type TaskState } from "../../lib/projectsLab";
import { loadAllProjects, type ProjectMeta } from "../../lib/projects";
import { NextLine, timeLabel, type LevelListProps } from "./ProjectList";
import { PLATE_LAYOUT, describeFlow, layoutFlow, plateLabel, plateWidthRem, projectFlow, stageOrder, type Flow, type Layout, type NodeText } from "./pipelineModel";
import { chamferPoints } from "./StageNode";
import "./projects-motion.css";

/** A project's own drawing: its diagram read from its Markdown, laid out small (numbered balloons), and the text of each stage. */
export interface PlateDrawing { flow: Flow; layout: Layout; stages: NodeText[]; order: string[] }

/**
 * The plates draw each project's own architecture diagram, which lives in the project's Markdown. The library page only has the
 * metadata, so the Markdown is loaded the first time the plates are asked for (`wanted`), not on every visit: the list is the
 * default and needs none of it. Returns null until it has arrived.
 */
export function usePlateDrawings(wanted: boolean): Record<string, PlateDrawing> | null {
  const [drawings, setDrawings] = useState<Record<string, PlateDrawing> | null>(null);
  useEffect(() => {
    if (!wanted || drawings) return;
    let live = true;
    loadAllProjects().then((all) => {
      if (!live) return;
      const out: Record<string, PlateDrawing> = {};
      for (const p of all) {
        const flow = projectFlow(p);
        const layout = layoutFlow(flow, PLATE_LAYOUT);
        out[p.slug] = { flow, layout, stages: describeFlow(flow, p.tasks), order: stageOrder(layout) };
      }
      setDrawings(out);
    }).catch(() => { /* the plates stay as frames; the list view is unaffected */ });
    return () => { live = false; };
  }, [wanted, drawings]);
  return drawings;
}

/** The drawing: numbered chamfered balloons on a ruled grid, ruled edges with 45 degree bends. Decorative (aria-hidden): the parts list under it says the same in words. */
function PlateDrawingSvg({ d, doneStages }: { d: PlateDrawing; doneStages: Set<string> }) {
  const { layout, order } = d;
  const num = new Map(order.map((id, i) => [id, i + 1]));
  return (
    <svg className="pl-plate__svg" viewBox={`0 0 ${layout.width} ${layout.height}`} style={{ maxWidth: layout.width * 1.6 } as CSSProperties} aria-hidden="true" focusable="false">
      {layout.edges.map((e) => (
        <g key={e.key} className="pl-plate__edge">
          <path className="pl-plate__line" d={e.d} />
          <path className="pl-plate__head" d={e.head} />
        </g>
      ))}
      {layout.nodes.map((n) => {
        const done = doneStages.has(n.id);
        return (
          <g key={n.id} transform={`translate(${n.x} ${n.y})`} className="pl-plate__node" data-kind={n.kind} data-done={done ? "true" : "false"}>
            <polygon className="pl-plate__box" points={chamferPoints(n.w, n.h, 8)} />
            {n.kind === "source" && <path className="pl-plate__cue" d={`M 2 0 V ${n.h}`} strokeWidth={4} />}
            {n.kind === "serve" && <path className="pl-plate__cue" d={`M 0 ${n.h - 2} H ${n.w}`} strokeWidth={4} />}
            {n.kind === "store" && <path className="pl-plate__cue" d={`M 0 12 H ${n.w}`} strokeWidth={1} />}
            <text className="pl-plate__num" x={n.w / 2} y={n.kind === "store" ? 31 : n.h / 2 + 5} textAnchor="middle">{String(num.get(n.id) ?? 0).padStart(2, "0")}</text>
            {done && <path className="pl-plate__tick" d={`M ${n.w - 17} 8 l 3 3 l 6 -7`} />}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * One plate: a drawing sheet for one project. A title strip (Plate NN, level, time, task count), the title in the display face,
 * the project's own pipeline drawn large, a parts list that names each numbered stage and its kind, then the technologies and
 * the real progress. The title is the link, stretched over the plate. Width is proportional to the task count.
 */
export function Plate({ p, n, tasks, summary, states, drawing }: { p: ProjectMeta; n: number; tasks: TaskRef[]; summary?: ProjectProgressSummary; states?: TaskState[]; drawing?: PlateDrawing }) {
  const status = summary?.status ?? "Not started";
  const passed = summary?.passed ?? 0;
  const techs = p.technologies.slice(0, 4);
  const more = p.technologies.length - techs.length;
  // A stage is earned when it has related tasks and every one of them is finished in this browser (the project page's rule).
  const doneStages = useMemo(() => {
    const done = new Set<string>();
    if (!drawing || !states) return done;
    const finished = new Set(tasks.filter((_, i) => states[i] && isFinished(states[i])).map((t) => t.id));
    for (const s of drawing.stages) if (s.tasks.length > 0 && s.tasks.every((t) => finished.has(t.id))) done.add(s.id);
    return done;
  }, [drawing, states, tasks]);
  const stageText = (id: string) => drawing?.stages.find((s) => s.id === id);
  return (
    <article data-project={p.slug} className={`pl-plate ${chamferClass("tr", "lg", true)} group relative flex h-full flex-col border border-surface-border bg-surface-raised`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-surface-border px-4 py-2 font-mono text-xs text-ink-muted">
        <span className="font-semibold text-ink">{plateLabel(n)}</span>
        <span>{p.level} · {timeLabel(p.minutes)} · {p.taskCount} tasks</span>
      </div>
      <h3 className="px-4 pt-3 font-serif text-[1.75rem] leading-[1.1] text-ink">
        <Link to={`/projects-lab/${p.slug}`} className="pl-row__link after:absolute after:inset-0">{p.title}</Link>
      </h3>
      <div className="pl-plate__sheet mx-4 mt-3 flex min-h-[13rem] items-center justify-center" data-loading={drawing ? "false" : "true"} aria-busy={drawing ? undefined : true}>
        {drawing ? <PlateDrawingSvg d={drawing} doneStages={doneStages} /> : <p className="font-mono text-xs text-ink-faint">Loading the drawing</p>}
      </div>
      {drawing && (
        <ol aria-label={`${p.title} pipeline stages`} className="pl-plate__parts mx-4 mt-3">
          {drawing.order.map((id, i) => {
            const t = stageText(id)!;
            return (
              <li key={id} className="flex gap-2">
                <span className="shrink-0 font-mono text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 text-ink-muted"><span className="text-ink">{t.label}</span> <span className="font-mono text-[10.5px] uppercase text-ink-faint">{t.kind}{doneStages.has(id) ? ", done" : ""}</span></span>
              </li>
            );
          })}
        </ol>
      )}
      <ul className="mx-4 mt-3 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs text-ink-muted" aria-label="Technologies">
        {techs.map((t) => <li key={t}>{t}</li>)}
        {more > 0 && <li className="text-ink-faint">+{more}</li>}
      </ul>
      <div className="mt-auto px-4 pb-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <StatusChip s={status} />
          <span className="font-mono text-[11px] tabular-nums text-ink-faint">{passed}/{p.automated} passed</span>
        </div>
        <ProgressBar className="mt-2" value={passed} max={p.automated || 1} label={`${p.title}: ${passed} of ${p.automated} checks passed`} tone={status === "Completed" ? "success" : "accent"} />
        <div className="mt-2"><NextLine status={status} summary={summary} /></div>
      </div>
    </article>
  );
}

/**
 * Mouse drag scrolls the rack (native touch and trackpad scrolling are untouched). Snap is switched off while dragging and comes
 * back on release, so the rack settles on a plate by itself. A drag never counts as a click on a plate. Vertical wheel is never
 * touched: the page keeps scrolling.
 */
function useDragScroll(ref: React.RefObject<HTMLElement | null>) {
  const drag = useRef<{ x: number; left: number; moved: boolean; id: number } | null>(null);
  const suppress = useRef(false);
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (e.pointerType !== "mouse" || e.button !== 0 || !el || el.scrollWidth <= el.clientWidth + 1) return;
    drag.current = { x: e.clientX, left: el.scrollLeft, moved: false, id: e.pointerId };
  }, [ref]);
  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = ref.current, d = drag.current;
    if (!el || !d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 6) return;
    if (!d.moved) { d.moved = true; el.dataset.dragging = "true"; try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ } }
    el.scrollLeft = d.left - dx;
  }, [ref]);
  const end = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = ref.current, d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (d.moved && el) {
      suppress.current = true;
      window.setTimeout(() => { suppress.current = false; }, 0);
      delete el.dataset.dragging;
      try { el.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    }
  }, [ref]);
  const onClickCapture = useCallback((e: React.MouseEvent) => { if (suppress.current) { e.preventDefault(); e.stopPropagation(); } }, []);
  return { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture, onDragStart: (e: React.DragEvent) => e.preventDefault() };
}

export interface PlateRackProps extends LevelListProps { drawings: Record<string, PlateDrawing> | null }

/**
 * The plates of one level: a horizontal rack with native scrolling (scroll-snap, drag, arrow keys when it has focus, two
 * buttons) from 768 px up; below that a plain vertical stack, no sideways scroll at all. The scroll region has `tabindex="0"`, a
 * name and a visible focus ring. No wheel handler, no scroll-linked motion.
 */
export function ProjectPlates({ level, label, projects, numberOf, tasksOf, summaries, stateMap, drawings }: PlateRackProps) {
  const rack = useRef<HTMLDivElement>(null);
  // The first render assumes the rack can scroll to the right; the real answer is measured after mount.
  const [edge, setEdge] = useState({ start: true, end: false, overflow: true });
  const measure = useCallback(() => {
    const el = rack.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    const start = el.scrollLeft <= 2;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdge((s) => (s.start === start && s.end === end && s.overflow === overflow ? s : { start, end, overflow }));
  }, []);
  useEffect(() => {
    const el = rack.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onScroll) : null;
    ro?.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", onScroll); ro?.disconnect(); };
  }, [measure, projects.length, drawings]);

  const scrollBy = (dir: 1 | -1) => {
    const el = rack.current;
    if (!el) return;
    // Land on the next plate: the nearest plate edge in that direction (positions measured from the rack's own scroll origin).
    const box = el.getBoundingClientRect();
    const lefts = Array.from(el.querySelectorAll<HTMLElement>(":scope > ul > li")).map((li) => li.getBoundingClientRect().left - box.left + el.scrollLeft);
    const here = el.scrollLeft;
    const target = dir === 1 ? lefts.find((x) => x > here + 8) : [...lefts].reverse().find((x) => x < here - 8);
    el.scrollTo({ left: target ?? (dir === 1 ? el.scrollWidth : 0), behavior: isMotionReduced() ? "auto" : "smooth" });
  };
  const drag = useDragScroll(rack);
  // With the rack itself focused: arrows move one plate, Home and End jump to the ends (Page keys and Tab stay native).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); scrollBy(e.key === "ArrowRight" ? 1 : -1); return; }
    if (e.key === "Home") { e.preventDefault(); e.currentTarget.scrollTo({ left: 0, behavior: isMotionReduced() ? "auto" : "smooth" }); }
    if (e.key === "End") { e.preventDefault(); e.currentTarget.scrollTo({ left: e.currentTarget.scrollWidth, behavior: isMotionReduced() ? "auto" : "smooth" }); }
  };
  const id = `lvl-${level}`;
  return (
    <section data-help="projects-level" className="pl-gallery mb-14" aria-labelledby={id}>
      <Rule weight="heavy" />
      <div className="flex items-center justify-between gap-3 pb-3 pt-3">
        <h2 id={id} className="font-serif text-3xl leading-none text-ink">{label}</h2>
        <div className="pl-gallery__buttons" data-visible={edge.overflow ? "true" : "false"}>
          <button type="button" className={`pl-gallery__btn ${chamferClass("tr", "sm", true)}`} aria-label={`Scroll ${label} plates left`} aria-controls={`${id}-rack`} disabled={edge.start} onClick={() => scrollBy(-1)}><Icon icon={ChevronLeft} size="button" /></button>
          <button type="button" className={`pl-gallery__btn ${chamferClass("tr", "sm", true)}`} aria-label={`Scroll ${label} plates right`} aria-controls={`${id}-rack`} disabled={edge.end} onClick={() => scrollBy(1)}><Icon icon={ChevronRight} size="button" /></button>
        </div>
      </div>
      <div
        ref={rack} id={`${id}-rack`} className="pl-rack" role="region"
        tabIndex={edge.overflow ? 0 : undefined} aria-label={`${label} project plates. Scroll sideways to see more.`}
        onKeyDown={onKeyDown} {...drag}
      >
        <ul>
          {projects.map((p) => (
            <li key={p.slug} style={{ "--plate-w": `${plateWidthRem(p.taskCount)}rem` } as CSSProperties}>
              <Plate p={p} n={numberOf(p.slug)} tasks={tasksOf(p.slug)} summary={summaries[p.slug]} states={stateMap[p.slug]} drawing={drawings?.[p.slug]} />
            </li>
          ))}
        </ul>
      </div>
      <RowCount count={projects.length} noun="plate" className="mt-2" />
    </section>
  );
}
