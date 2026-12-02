import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, ProgressBar } from "../ui";
import { Icon, IconTile } from "../Icon";
import { StatusChip, projectIcon, LEVEL_TONE } from "../projects/ProjectUi";
import { DepthLayer } from "../anim/DepthCard";
import { usePointerDepth } from "../../lib/anim/usePointerDepth";
import { isMotionReduced } from "../../lib/anim/motionGate";
import type { ProjectMeta } from "../../lib/projects";
import type { Level, ProjectProgressSummary, TaskRef, TaskState } from "../../lib/projectsLab";
import { MINI_SHAPE, taskMix } from "./pipelineModel";
import "./projects-motion.css";

const levelTone = (level: string) => LEVEL_TONE[level as Level] ?? "info";

/**
 * One mark per task, in order, joined by a line: the task flow of the project at a glance. Shape carries the task type (circle SQL,
 * square Python, diamond decision, ring manual step) and a filled mark means passed or done, so colour is never the only cue.
 * Decorative: the same facts are in the text caption under it and on the project page.
 */
export function MiniFlow({ tasks, states }: { tasks: TaskRef[]; states?: TaskState[] }) {
  const n = tasks.length;
  const W = 280, H = 22, pad = 8;
  const x = (i: number) => (n === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (n - 1));
  return (
    <svg className="pl-mini" viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">
      <line className="pl-mini__line" x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} />
      {tasks.map((t, i) => {
        const st = states?.[i];
        const filled = st === "passed" || st === "done";
        const cx = x(i), cy = H / 2;
        const cls = `pl-mini__mark${filled ? " is-done" : ""}${st === "failed" ? " is-failed" : ""}`;
        const shape = MINI_SHAPE[t.type];
        return shape === "square" ? <rect key={t.id} className={cls} data-type={t.type} x={cx - 4.5} y={cy - 4.5} width={9} height={9} rx={1.5} />
          : shape === "diamond" ? <rect key={t.id} className={cls} data-type={t.type} x={cx - 4} y={cy - 4} width={8} height={8} rx={1} transform={`rotate(45 ${cx} ${cy})`} />
          : <circle key={t.id} className={`${cls}${shape === "ring" ? " is-ring" : ""}`} data-type={t.type} cx={cx} cy={cy} r={shape === "ring" ? 4 : 4.5} />;
      })}
    </svg>
  );
}

/**
 * One project in the gallery. The card is layered (2.5D): the icon, the status and the task flow sit on their own depth layers and
 * shift with the mouse; keyboard focus on the title link gives the card the same lifted pose. Touch, reduced motion and low-end
 * devices get the flat card. The whole card is the link (the title, stretched), exactly as in the library before.
 */
export function GalleryCard({ p, tasks, summary, states }: { p: ProjectMeta; tasks: TaskRef[]; summary?: ProjectProgressSummary; states?: TaskState[] }) {
  const status = summary?.status ?? "Not started";
  const passed = summary?.passed ?? 0;
  const techs = p.technologies.slice(0, 3);
  const more = p.technologies.length - techs.length;
  const next = summary?.next;
  const started = !!summary && (summary.passed > 0 || summary.failed > 0 || status !== "Not started");
  // DepthCard does not forward attributes, and the card must carry data-project, so it uses the same hook directly.
  const { ref, handlers } = usePointerDepth<HTMLElement>();
  return (
    <article ref={ref as React.RefObject<HTMLElement>} data-project={p.slug} data-depth-state="idle" {...handlers} className="df-depth pl-card group relative flex h-full flex-col rounded-card border border-surface-border bg-surface-raised p-4 shadow-panel">
      <div className="flex items-start gap-3">
        <DepthLayer z={34} shift={10} className="shrink-0"><IconTile icon={projectIcon(p.slug)} tone={levelTone(p.level)} /></DepthLayer>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-semibold leading-snug text-ink">
              <Link to={`/projects-lab/${p.slug}`} className="transition-colors duration-fast after:absolute after:inset-0 after:rounded-card group-hover:text-accent focus-visible:outline-offset-4">{p.title}</Link>
            </h3>
            <DepthLayer z={20} shift={6} className="shrink-0"><StatusChip s={status} /></DepthLayer>
          </div>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-ink-faint"><Badge tone={levelTone(p.level)}>{p.level}</Badge><span>{p.minutes >= 60 ? `${Math.round((p.minutes / 60) * 10) / 10} h` : `${p.minutes} min`}</span></p>
        </div>
      </div>
      <p className="mt-2.5 line-clamp-2 text-sm text-ink-muted">{p.description}</p>
      <DepthLayer z={22} shift={8} className="mt-2.5">
        <MiniFlow tasks={tasks} states={states} />
        <p className="mt-0.5 text-[11px] text-ink-faint">{taskMix(tasks)}</p>
      </DepthLayer>
      <ul className="mt-2.5 flex flex-wrap gap-1" aria-label="Technologies">
        {techs.map((t) => <li key={t}><Badge>{t}</Badge></li>)}
        {more > 0 && <li><Badge>+{more}</Badge></li>}
      </ul>
      <div className="mt-auto pt-3">
        <div className="mb-1 flex justify-between text-[11px] text-ink-faint">
          <span>{p.automated} auto-checked · {p.manual} manual</span>
          <span className="tabular-nums">{passed}/{p.automated} passed</span>
        </div>
        <ProgressBar value={passed} max={p.automated || 1} label={`${p.title}: ${passed} of ${p.automated} checks passed`} tone={status === "Completed" ? "success" : "accent"} />
        <p className="mt-2 flex min-h-[1.25rem] items-center gap-1 text-xs text-ink-muted">
          {summary && status === "Completed" ? <><Icon icon={Check} size="inline" className="text-success" />All checks passed</>
            : summary && next ? <><span className="shrink-0 text-ink-faint">{started ? "Next:" : "Start with:"}</span><span className="min-w-0 truncate font-medium text-ink">{next.title}</span><Icon icon={ArrowRight} size="inline" className="ml-auto text-ink-faint transition-transform duration-fast group-hover:translate-x-0.5" /></>
            : null}
        </p>
      </div>
    </article>
  );
}

/**
 * Mouse drag scrolls the strip (native touch and trackpad scrolling are untouched). Snap is switched off while dragging and comes
 * back on release, so the strip settles on a card by itself. A drag never counts as a click on a card. Vertical wheel is never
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

/**
 * The gallery of one level: a horizontal strip with native scrolling (scroll-snap, drag, arrow keys when it has focus, two
 * buttons), from 768 px up; below that it is a plain vertical stack. No wheel hijack, no scroll-linked motion.
 */
export function ProjectStrip({ level, label, projects, tasksOf, summaries, stateMap }: {
  level: string;
  label: string;
  projects: ProjectMeta[];
  tasksOf: (slug: string) => TaskRef[];
  summaries: Record<string, ProjectProgressSummary>;
  stateMap: Record<string, TaskState[]>;
}) {
  const strip = useRef<HTMLUListElement>(null);
  // The first render (server and client) assumes the strip can scroll to the right; the real answer is measured after mount.
  const [edge, setEdge] = useState({ start: true, end: false, overflow: true });
  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    const start = el.scrollLeft <= 2;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdge((s) => (s.start === start && s.end === end && s.overflow === overflow ? s : { start, end, overflow }));
    el.dataset.moreLeft = String(overflow && !start);
    el.dataset.moreRight = String(overflow && !end);
  }, []);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onScroll) : null;
    ro?.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", onScroll); ro?.disconnect(); };
  }, [measure, projects.length]);

  const scrollBy = (dir: 1 | -1) => {
    const el = strip.current;
    if (!el) return;
    const card = el.querySelector("li");
    const step = (card?.getBoundingClientRect().width ?? 320) + 16;
    el.scrollBy({ left: dir * step, behavior: isMotionReduced() ? "auto" : "smooth" });
  };
  const drag = useDragScroll(strip);
  // With the strip itself focused: arrows move one card, Home and End jump to the ends (Page keys and Tab stay native).
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.target !== e.currentTarget) return;
    // One card per arrow press: the browser's own small arrow step would be pulled back by the snap points and look dead.
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); scrollBy(e.key === "ArrowRight" ? 1 : -1); return; }
    if (e.key === "Home") { e.preventDefault(); e.currentTarget.scrollTo({ left: 0, behavior: isMotionReduced() ? "auto" : "smooth" }); }
    if (e.key === "End") { e.preventDefault(); e.currentTarget.scrollTo({ left: e.currentTarget.scrollWidth, behavior: isMotionReduced() ? "auto" : "smooth" }); }
  };
  const id = `lvl-${level}`;
  return (
    <section data-help="projects-level" className="pl-gallery mb-8" aria-labelledby={id}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2 font-display text-xl font-bold text-ink">{label}<span className="text-sm font-medium tabular-nums text-ink-faint">{projects.length}</span></h2>
        <div className="pl-gallery__buttons" data-visible={edge.overflow ? "true" : "false"}>
          <button type="button" className="pl-gallery__btn" aria-label={`Scroll ${label} projects left`} aria-controls={`${id}-strip`} disabled={edge.start} onClick={() => scrollBy(-1)}><ChevronLeft className="h-4 w-4" aria-hidden /></button>
          <button type="button" className="pl-gallery__btn" aria-label={`Scroll ${label} projects right`} aria-controls={`${id}-strip`} disabled={edge.end} onClick={() => scrollBy(1)}><ChevronRight className="h-4 w-4" aria-hidden /></button>
        </div>
      </div>
      <ul
        ref={strip} id={`${id}-strip`} className="pl-strip mt-3" data-more-left="false" data-more-right="true"
        tabIndex={edge.overflow ? 0 : -1} aria-label={`${label} projects. Scroll sideways to see more.`}
        onKeyDown={onKeyDown} {...drag}
      >
        {projects.map((p) => <li key={p.slug}><GalleryCard p={p} tasks={tasksOf(p.slug)} summary={summaries[p.slug]} states={stateMap[p.slug]} /></li>)}
      </ul>
    </section>
  );
}
