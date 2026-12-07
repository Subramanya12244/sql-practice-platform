import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import type { QuestionSummary } from "../../types";
import { InlineMarkdown } from "../Markdown";
import { getProgress } from "../../lib/progress";
import { isHeavyWorkBusy } from "../../lib/anim/heavyWork";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { drivesDepth } from "../../lib/anim/usePointerDepth";
import { RowGutter, chamferClass } from "../ledger";
import { DifficultyGlyph, SolvedStamp } from "./Glyphs";
import { SEEN_SOLVED_KEY, fillFraction, newlySolved, parseSeen } from "./logic";
import "../../styles/anim.css";
import "./practiceMotion.css";

/**
 * One row of the question ledger: number (the real question number, in the margin), title with a one-line problem under it,
 * the concepts in mono, difficulty as three bars and a word, and the ember stamp when solved. The whole row is one link.
 * No hooks and no state per row: the grid (QuestionGrid) owns the pointer handling for every row, so 150 rows cost 150
 * elements and nothing else. `fresh` is true for a question solved since the list was last shown. `showTopic` adds the topic
 * name to the concept column (the filtered list is not grouped by topic).
 */
/** `tried`: submitted at least once and not solved; `due`: on the revision schedule for today or earlier (audit C-06). Both optional. */
export const PracticeQuestionRow = memo(function PracticeQuestionRow({ q, solved, fresh = false, showTopic = false, tried = false, due = false }: { q: QuestionSummary; solved?: boolean; fresh?: boolean; showTopic?: boolean; tried?: boolean; due?: boolean }) {
  const concepts = q.concepts.slice(0, 2).join(" · ");
  return (
    <li>
    <Link
      to={`/questions/${q.slug}`}
      data-qcard={q.number}
      data-pm="idle"
      data-solved={solved ? "true" : undefined}
      data-fresh={fresh ? "true" : undefined}
      className="pq-row group"
    >
      <span className="pq-key"><RowGutter value={String(q.number).padStart(2, "0")} label="Question" width={3} /></span>
      <span className="pq-main">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="pq-title lg:truncate">{q.title}</span>
          {q.isNew && <span className={`${chamferClass("tr", "sm")} shrink-0 bg-accent-dim px-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-accent-muted`}>New</span>}
          {q.hadMistakes && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" aria-label="Common trap" />}
          {due && <span data-status="due" className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide text-warn">Review due</span>}
        </span>
        {q.problemShort && <span className="pq-desc"><InlineMarkdown source={q.problemShort} /></span>}
      </span>
      <span className="pq-concept">
        {showTopic && <span data-topic className="text-ink-faint">{q.topicLabel}</span>}
        <span data-concepts>{concepts || "\u00a0"}</span>
      </span>
      <span className="pq-diff"><DifficultyGlyph level={q.difficulty} /></span>
      <span className="pq-stamp">{solved ? <SolvedStamp /> : tried ? <span data-status="tried" className="font-mono text-[10px] uppercase tracking-wide text-ink-muted">Tried</span> : null}</span>
    </Link>
    </li>
  );
});

/**
 * The container of all rows on the page: ONE pointer handler (event delegation) for every row, ONE IntersectionObserver for
 * the topic progress bars, and ONE read of the motion gate. Nothing here re-renders when the pointer moves.
 *
 *  - The pointer handler marks the row under the mouse (`data-pm="pointer"`, a flat highlight and a bone rule at its edge). Mouse
 *    only (touch and pen never mark), off for reduced motion and low-end devices and while a query or Python run is busy.
 *    Keyboard focus gets the same look from CSS (:focus-visible), so nothing is hover-only.
 *  - Rows solved since the list was last shown get `fresh` after the page settled, for the stamp to press in once.
 */
export function QuestionGrid({ children, onFresh }: { children: (fresh: ReadonlySet<number>) => ReactNode; onFresh?: (n: number[]) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const gate = useReducedMotionGate();
  const [fresh, setFresh] = useState<ReadonlySet<number>>(() => new Set());

  // Row under the pointer: delegated, mouse only, one attribute written on the one row.
  useEffect(() => {
    const el = root.current;
    if (!el || !gate.canAnimate || !gate.fx.hover) return; // the Motion Studio "hover" switch
    let active: HTMLElement | null = null;
    const clear = (row: HTMLElement | null) => { if (row) row.dataset.pm = "idle"; };
    const onMove = (e: PointerEvent) => {
      if (!drivesDepth(e.pointerType)) return;
      if (isHeavyWorkBusy()) { clear(active); active = null; return; }
      const row = (e.target as Element | null)?.closest("[data-qcard]") as HTMLElement | null;
      if (row === active) return;
      clear(active);
      active = row;
      if (row) row.dataset.pm = "pointer";
    };
    const onLeave = () => { clear(active); active = null; };
    el.dataset.depth = "on";
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      clear(active);
      delete el.dataset.depth;
    };
  }, [gate.canAnimate, gate.fx.hover]);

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

/** Topic progress: "3/12 solved" and a flat bar that fills with transform. `--pm-p` is the final fraction. */
export function TopicProgress({ done, total }: { done: number; total: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2 font-mono text-xs text-ink-muted" data-testid="topic-progress">
      <span className="tabular-nums">{`${done}/${total} solved`}</span>
      <span className="pm-fill w-16 sm:w-24" data-pm-fill role="progressbar" aria-label="Topic progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="pm-fill__bar" style={{ "--pm-p": fillFraction(done, total) } as CSSProperties} />
      </span>
    </span>
  );
}
