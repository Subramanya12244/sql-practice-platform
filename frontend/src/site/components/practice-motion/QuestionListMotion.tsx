import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight } from "lucide-react";
import type { QuestionSummary } from "../../types";
import { Difficulty } from "../ui";
import { InlineMarkdown } from "../Markdown";
import { getProgress } from "../../lib/progress";
import { isHeavyWorkBusy } from "../../lib/anim/heavyWork";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { drivesDepth, tiltFromPoint } from "../../lib/anim/usePointerDepth";
import { SEEN_SOLVED_KEY, fillFraction, newlySolved, parseSeen } from "./logic";
import "../../styles/anim.css";
import "./practiceMotion.css";

/** Largest tilt of a list card in degrees. Smaller than the foundation's 7: these cards carry text. */
const CARD_TILT_DEG = 4;

/** Solved tick: a disc, a check and a ring. Static unless the card is `data-fresh` (see practiceMotion.css). */
function SolvedTick() {
  return (
    <svg viewBox="0 0 24 24" className="pm-tick h-3.5 w-3.5" role="img" aria-label="Solved">
      <circle className="pm-tick__ring" cx="12" cy="12" r="9.5" />
      <circle className="pm-tick__disc" cx="12" cy="12" r="9.5" />
      <path className="pm-tick__check" d="M7.6 12.4l3 3 5.8-6.4" />
    </svg>
  );
}

/**
 * One question card. Same content and link as the shared QuestionCard, plus: a glow that follows the mouse, a lifted pose on
 * keyboard focus, and a solved edge and tick. No hooks and no state per card: the grid (QuestionGrid) owns the pointer
 * handling for all cards, so 150 cards cost 150 elements and nothing else. `fresh` is true for a question solved since the list
 * was last shown.
 */
export const PracticeQuestionCard = memo(function PracticeQuestionCard({ q, solved, fresh = false }: { q: QuestionSummary; solved?: boolean; fresh?: boolean }) {
  return (
    <Link
      to={`/questions/${q.slug}`}
      data-qcard={q.number}
      data-pm="idle"
      data-solved={solved ? "true" : undefined}
      data-fresh={fresh ? "true" : undefined}
      className="pm-card group flex flex-col gap-2 rounded-card border border-surface-border bg-surface-raised p-4 shadow-panel"
    >
      <span className="pm-card__fx" aria-hidden><span className="pm-card__glow" /></span>
      <span className="pm-card__edge" aria-hidden />
      <div className="pm-card__layer flex items-center gap-2 text-xs text-ink-faint">
        <span className="font-mono">Q{String(q.number).padStart(2, "0")}</span>
        <span>·</span>
        <span>{q.topicLabel}</span>
        <span className="ml-auto flex items-center gap-1.5">
          {q.isNew && <span className="rounded bg-accent-dim px-1.5 text-[10px] font-semibold uppercase text-accent">New</span>}
          {q.hadMistakes && <AlertTriangle className="h-3.5 w-3.5 text-warn" aria-label="Common trap" />}
          {solved && <SolvedTick />}
          <Difficulty level={q.difficulty} />
        </span>
      </div>
      <h3 className="font-semibold text-ink transition-colors duration-fast group-hover:text-accent">{q.title}</h3>
      {q.problemShort && <p className="line-clamp-2 text-sm text-ink-muted"><InlineMarkdown source={q.problemShort} /></p>}
      <span className="pm-card__layer pm-card__go" aria-hidden>{solved ? "Practise again" : "Open"} <ArrowRight className="h-3.5 w-3.5" /></span>
    </Link>
  );
});

/**
 * The container of all cards on the page: ONE pointer handler (event delegation) for every card, ONE IntersectionObserver for
 * the topic progress bars, and ONE read of the motion gate. Nothing here re-renders when the pointer moves: the tilt is written
 * to CSS variables on the card under the pointer, one write per animation frame.
 *
 *  - Mouse only (touch and pen never tilt). Off for reduced motion, low-end devices and while a query or Python run is busy.
 *  - Keyboard equivalent is pure CSS: `:focus-visible` on a card lifts it and shows the glow (practiceMotion.css).
 *  - Cards solved since the list was last shown get `fresh` after the page settled, for the tick and edge to play once.
 */
export function QuestionGrid({ children, onFresh }: { children: (fresh: ReadonlySet<number>) => ReactNode; onFresh?: (n: number[]) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const gate = useReducedMotionGate();
  const [fresh, setFresh] = useState<ReadonlySet<number>>(() => new Set());

  // Pointer depth: delegated, mouse only, rAF-coalesced, written as CSS variables on the one card under the pointer.
  useEffect(() => {
    const el = root.current;
    if (!el || !gate.canAnimate) return;
    let active: HTMLElement | null = null;
    let raf = 0;
    let last: { x: number; y: number } | null = null;
    const clear = (card: HTMLElement | null) => {
      if (!card) return;
      card.dataset.pm = "idle";
      for (const v of ["--pm-rx", "--pm-ry", "--pm-nx", "--pm-ny"]) card.style.removeProperty(v);
    };
    const flush = () => {
      raf = 0;
      if (!active || !last) return;
      const t = tiltFromPoint(last.x, last.y, active.getBoundingClientRect(), CARD_TILT_DEG);
      active.style.setProperty("--pm-rx", `${t.rx.toFixed(2)}deg`);
      active.style.setProperty("--pm-ry", `${t.ry.toFixed(2)}deg`);
      active.style.setProperty("--pm-nx", t.nx.toFixed(3));
      active.style.setProperty("--pm-ny", t.ny.toFixed(3));
    };
    const onMove = (e: PointerEvent) => {
      if (!drivesDepth(e.pointerType)) return;
      if (isHeavyWorkBusy()) { clear(active); active = null; return; }
      const card = (e.target as Element | null)?.closest("[data-qcard]") as HTMLElement | null;
      if (card !== active) {
        clear(active);
        active = card;
        if (card) card.dataset.pm = "pointer";
      }
      if (!card) return;
      last = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const onLeave = () => { cancelAnimationFrame(raf); raf = 0; clear(active); active = null; };
    el.dataset.depth = "on";
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
      clear(active);
      delete el.dataset.depth;
    };
  }, [gate.canAnimate]);

  // Below-the-fold topic progress bars start empty (JS, after hydration) and fill once as they scroll into view: one observer.
  useEffect(() => {
    const el = root.current;
    if (!el || !gate.canAnimate || typeof IntersectionObserver === "undefined") return;
    const bars = Array.from(el.querySelectorAll<HTMLElement>("[data-pm-fill]")).filter((b) => b.getBoundingClientRect().top > window.innerHeight);
    if (!bars.length) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.seen = "true"; io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    for (const b of bars) { b.dataset.seen = "false"; io.observe(b); }
    return () => {
      io.disconnect();
      for (const b of bars) delete b.dataset.seen;
    };
  }, [gate.canAnimate]);

  // Newly solved since the list was last shown. Read after the page settled (progress arrives from storage just after hydration).
  useEffect(() => {
    if (!gate.ready) return;
    const id = window.setTimeout(() => {
      let seen: number[] | null = null;
      try { seen = parseSeen(localStorage.getItem(SEEN_SOLVED_KEY)); } catch { /* storage blocked */ }
      const solved = Object.entries(getProgress().questions).filter(([, v]) => v?.solvedAt).map(([n]) => Number(n));
      const added = gate.canAnimate ? newlySolved(seen, solved) : [];
      try { localStorage.setItem(SEEN_SOLVED_KEY, JSON.stringify(solved)); } catch { /* ignore */ }
      if (added.length) { setFresh(new Set(added)); onFresh?.(added); }
    }, 220);
    return () => window.clearTimeout(id);
    // Once per mount of the page and per gate answer; onFresh is not a dependency on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate.ready, gate.canAnimate]);

  return <div ref={root} className="pm-grid">{children(fresh)}</div>;
}

/** Topic progress: "3/12" and a bar that fills with transform. `--pm-p` is the final fraction. */
export function TopicProgress({ done, total }: { done: number; total: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-ink-muted" data-testid="topic-progress">
      <span className="tabular-nums">{`${done}/${total} solved`}</span>
      <span className="pm-fill w-16 sm:w-24" data-pm-fill role="progressbar" aria-label="Topic progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="pm-fill__bar" style={{ "--pm-p": fillFraction(done, total) } as CSSProperties} />
      </span>
    </span>
  );
}
