/**
 * Visual Notes Player (contract §4 D, §5). Animates the note rendered inside `root`: section by section, element by element,
 * using the attributes A's components emit. Lives in the note page chunk (never in the entry bundle).
 *
 * The note is complete unless this component is mounted, motion is allowed and playback is active: it sets data-vn-playing
 * on the root only while playing or paused. Reduced motion (OS, Motion Studio "reduced", low-end device) ⇒ no timeline,
 * Play disabled with a reason and a link to /settings/motion.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Eye, Pause, Play, RotateCcw } from "lucide-react";
import { useMotionConfig } from "../../lib/motion-studio";
import { buildTimeline, collectSections, PlaybackController, type CollectedSection, type PlayState, type SectionTimeline } from "../../lib/vnotes/playback";
import { useVnPrefs, VN_SPEEDS, writePrefs } from "../../lib/vnotes/prefs";
import type { VnPrefs } from "../../lib/vnotes/types";
import { inlinePlain } from "../../lib/vnotes/inline";
import "../../styles/vnotes-motion.css";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface PlayerProps {
  /**
   * The note root element (contains every [data-vn-section]; data-vn-playing is set on it). Pass it from a callback ref held
   * in state, not a RefObject: the Player may render before the root, and a sibling's ref is not attached yet when the
   * Player's layout effect runs. The state update from the callback ref is flushed before paint.
   */
  root: HTMLElement | null;
  /** Headings for the status line, by section id. */
  sections: { id: string; heading: string }[];
  /** Change it whenever the rendered note content changes (spoilers revealed, full Python note loaded). */
  contentKey: string;
  /** Autoplay is allowed for this view (the page passes false when the prerendered note is already on screen). */
  autoplayAllowed?: boolean;
  /** Current section changed (for the TOC). */
  onSectionChange?: (index: number) => void;
}

function applyDom(sections: CollectedSection[], i: number, upTo: number) {
  sections[i]?.items.forEach((el, k) => {
    if (k < upTo) el.setAttribute("data-vn-on", "");
    else el.removeAttribute("data-vn-on");
  });
}
function setDurations(sections: CollectedSection[], tls: SectionTimeline[]) {
  sections.forEach((s, i) => s.items.forEach((el, k) => (el as HTMLElement).style?.setProperty("--vn-dur", `${tls[i]?.entries[k]?.dur ?? 300}ms`)));
}
/**
 * Bring a section's top just below the sticky site header and the sticky Player (`offset` px from the viewport top).
 * `onlyIfNeeded`: leave the page alone when the section top is already in the upper part of the viewport.
 */
function scrollToSection(el: Element | undefined, smooth: boolean, onlyIfNeeded: boolean, offset: number) {
  if (!el || typeof window === "undefined") return;
  const se = document.scrollingElement as HTMLElement | null;
  if (typeof se?.scrollTo !== "function") return;
  const top = el.getBoundingClientRect().top;
  if (onlyIfNeeded && top >= offset - 4 && top < window.innerHeight * 0.6) return;
  se.scrollTo({ top: Math.max(0, top + se.scrollTop - offset), behavior: smooth ? "smooth" : "auto" });
}
/** Where the Player's bottom edge sits once it is stuck (its sticky `top` plus its height), plus a small gap. */
function stuckOffset(player: HTMLElement | null): number {
  if (!player || typeof getComputedStyle !== "function") return 140;
  return (parseFloat(getComputedStyle(player).top) || 72) + player.offsetHeight + 12;
}

export function statusText(state: PlayState | "reduced", section: number, count: number, heading?: string): string {
  if (!count) return "This note has no sections.";
  const where = `Section ${section + 1} of ${count}${heading ? `: ${inlinePlain(heading)}` : ""}`;
  switch (state) {
    case "reduced": return `${where}. Animation is off (reduced motion).`;
    case "playing": return `Playing. ${where}`;
    case "paused": return `Paused. ${where}`;
    case "done": return `Finished. All ${count} sections shown.`;
    case "full": return `Showing everything. ${where}`;
    default: return `Ready to play. ${where}`;
  }
}

export function Player({ root, sections, contentKey, autoplayAllowed = true, onSectionChange }: PlayerProps) {
  const cfg = useMotionConfig();
  const prefs = useVnPrefs();
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<PlayState>("idle");
  const [section, setSection] = useState(0);
  const [count, setCount] = useState(sections.length);
  const ctrl = useRef<PlaybackController | null>(null);
  const dom = useRef<CollectedSection[]>([]);
  const autoplayed = useRef(false);
  /** State of the previous controller, kept across rebuilds (content change, StrictMode re-run, reduced toggled). */
  const carry = useRef<{ key: string; state: PlayState; section: number } | null>(null);
  const autoScrollUntil = useRef(0);
  const playerRef = useRef<HTMLDivElement>(null);
  // Server render sees the static (reduced) motion config, so nothing is hidden there. The page that hosts the Player is
  // never hydrated (see LazyVisualNotes), so the first client render already has the real config: no flash before autoplay.
  const reduced = cfg.reduced;
  const smooth = !cfg.reduced;
  /** Motion Studio profile "minimal": the Play button still works, but the drawing does not start by itself (read-only use of F's prefs). */
  const minimalProfile = cfg.prefs.profile === "minimal";
  const smoothRef = useRef(smooth);
  smoothRef.current = smooth;
  const onSectionRef = useRef(onSectionChange);
  onSectionRef.current = onSectionChange;
  const speedRef = useRef(prefs.speed);
  speedRef.current = prefs.speed;

  useEffect(() => setMounted(true), []);

  const setRootAttrs = useCallback((s: PlayState) => {
    if (!root) return;
    if (s === "playing" || s === "paused") root.setAttribute("data-vn-playing", "");
    else root.removeAttribute("data-vn-playing");
    if (s === "paused") root.setAttribute("data-vn-paused", "");
    else root.removeAttribute("data-vn-paused");
  }, [root]);

  // Build (or rebuild) the controller when the content or the reduced state changes. Layout effect: the hidden state is in
  // place before the browser paints, so autoplay never flashes the full note first.
  useIsoLayoutEffect(() => {
    if (!root) return;
    const collected = collectSections(root);
    dom.current = collected;
    setCount(collected.length);
    const prev = carry.current;
    const prevState = prev?.state ?? "idle";
    const prevSection = Math.min(prev?.section ?? 0, Math.max(0, collected.length - 1));
    const tls = buildTimeline(collected.map((s) => s.specs), { speed: speedRef.current, speedScale: cfg.speedScale, reduced });
    if (!tls) {
      setRootAttrs("idle");
      collected.forEach((s) => s.items.forEach((el) => el.removeAttribute("data-vn-on")));
      setState("idle");
      setSection(prevSection);
      return () => { carry.current = { key: contentKey, state: "idle", section: prevSection }; };
    }
    setDurations(collected, tls);
    const c = new PlaybackController(tls, {
      apply: (i, upTo) => applyDom(dom.current, i, upTo),
      onSection: (i, auto) => {
        setSection(i);
        onSectionRef.current?.(i);
        autoScrollUntil.current = Date.now() + 1000;
        scrollToSection(dom.current[i]?.el, smoothRef.current, auto, stuckOffset(playerRef.current));
      },
      onState: (s, i) => { setRootAttrs(s); setState(s); setSection(i); },
    });
    ctrl.current = c;
    if ((prevState === "playing" || prevState === "paused") && prev?.key !== contentKey) {
      // Content changed mid-playback (a spoiler was revealed, possibly in a section not reached yet): show everything, so
      // what the learner asked to see is on screen at once instead of waiting, hidden, for playback to reach it.
      c.section = prevSection;
      c.showAll();
    } else if (prevState === "playing" || prevState === "paused") {
      // Same content, controller rebuilt (React StrictMode re-run, motion setting changed back): continue at that section.
      c.startAt(prevSection, prevState === "playing");
    } else if (!autoplayed.current && autoplayAllowed && prefs.autoplay && !minimalProfile && collected.length) {
      // Motion Studio "minimal" (D-08) asks for less motion than balanced: the note stays still until the learner presses Play.
      autoplayed.current = true;
      c.play();
    } else {
      c.section = prevSection;
      setRootAttrs("idle");
      setState(prevState === "full" || prevState === "done" ? prevState : "idle");
      setSection(prevSection);
      if (prevState === "full") c.showAll();
    }
    return () => {
      carry.current = { key: contentKey, state: c.state, section: c.section };
      c.dispose();
      if (ctrl.current === c) ctrl.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey, reduced, root]);

  // Speed change (local control or Motion Studio speed): new durations, same position.
  useEffect(() => {
    const c = ctrl.current;
    if (!c || reduced) return;
    const tls = buildTimeline(dom.current.map((s) => s.specs), { speed: prefs.speed, speedScale: cfg.speedScale, reduced });
    if (!tls) return;
    setDurations(dom.current, tls);
    c.retime(tls);
  }, [prefs.speed, cfg.speedScale, reduced]);

  // Leaving the tab pauses; leaving the page cleans up.
  useEffect(() => {
    const onVis = () => { if (document.hidden) ctrl.current?.pause(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => () => {
    root?.removeAttribute("data-vn-playing");
    root?.removeAttribute("data-vn-paused");
  }, [root]);

  // A learner who scrolls ahead of playback: while playing, jump there; while paused, show everything (no blank paper).
  useEffect(() => {
    if (state !== "playing" && state !== "paused") return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const c = ctrl.current;
      if (!c || Date.now() < autoScrollUntil.current) return;
      const cur = dom.current[c.section]?.el.getBoundingClientRect();
      if (!cur || cur.bottom > 0) return;
      const ahead = dom.current.findIndex((s, i) => i > c.section && s.el.getBoundingClientRect().top < window.innerHeight * 0.5 && s.el.getBoundingClientRect().bottom > 0);
      if (ahead < 0) return;
      if (c.state === "playing") { autoScrollUntil.current = Date.now() + 1000; c.goTo(ahead, true); } else c.showAll();
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [state]);

  // D-12: while not playing (idle, showing everything, done, reduced motion) the counter and the TOC follow the reader's
  // scroll: the current section is the last one whose top has passed under the stuck Player bar. In idle, Play then starts here.
  useEffect(() => {
    if (state === "playing" || state === "paused" || typeof window === "undefined") return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const els = dom.current;
      if (!els.length) return;
      const line = stuckOffset(playerRef.current) + 8;
      let idx = 0;
      els.forEach((s, i) => { if (s.el.getBoundingClientRect().top <= line) idx = i; });
      // At the very bottom the last short sections can never reach the line: treat the end of the page as the last section.
      const se = document.scrollingElement;
      if (se && se.scrollHeight > se.clientHeight && se.scrollTop + se.clientHeight >= se.scrollHeight - 2) idx = els.length - 1;
      const c = ctrl.current;
      if (c && c.state === "idle") c.section = idx;
      setSection((cur) => (cur === idx ? cur : idx));
      onSectionRef.current?.(idx);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [state]);

  const goTo = (i: number) => {
    const c = ctrl.current;
    const target = Math.max(0, Math.min(count - 1, i));
    if (c) { c.goTo(target); return; }
    // Reduced motion: Previous/Next still move through the sections.
    setSection(target);
    onSectionChange?.(target);
    scrollToSection(dom.current[target]?.el, false, false, stuckOffset(playerRef.current));
  };
  const playing = state === "playing";
  const heading = sections.find((s) => s.id === dom.current[section]?.id)?.heading ?? sections[section]?.heading;
  const shownState = mounted && reduced ? "reduced" : state;
  const status = statusText(shownState, section, count, heading);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "SELECT" || tag === "INPUT") return;
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(section + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); goTo(section - 1); }
    else if ((e.key === " " || e.key === "Spacebar") && e.target === e.currentTarget) {
      e.preventDefault();
      if (!reduced) ctrl.current?.toggle();
    }
  };

  const btn = "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-control px-2 text-sm text-ink hover:bg-hover/10 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1";
  return (
    <div
      role="group"
      aria-label="Note player. Space plays or pauses, arrow keys move between sections."
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-vn-player
      ref={playerRef}
      data-state={shownState}
      className="sticky top-[4.5rem] z-30 w-full rounded-card border border-surface-border bg-surface-raised/95 p-1.5 shadow-soft backdrop-blur focus-visible:outline focus-visible:outline-2"
    >
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={btn} onClick={() => ctrl.current?.toggle()} disabled={reduced} aria-label={playing ? "Pause" : "Play"}>
          {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          <span className="hidden sm:inline">{playing ? "Pause" : state === "paused" ? "Resume" : "Play"}</span>
        </button>
        <button type="button" className={btn} onClick={() => ctrl.current?.replay()} disabled={reduced} aria-label="Replay from the start">
          <RotateCcw className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className={btn} onClick={() => goTo(section - 1)} disabled={section <= 0} aria-label="Previous section">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-[3.5rem] text-center font-mono text-xs tabular-nums text-ink-muted" aria-hidden>{count ? `${section + 1} / ${count}` : "0 / 0"}</span>
        <button type="button" className={btn} onClick={() => goTo(section + 1)} disabled={section >= count - 1} aria-label="Next section">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <label className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted">
          <span className="sr-only sm:not-sr-only">Speed</span>
          <select
            value={prefs.speed}
            disabled={reduced}
            onChange={(e) => writePrefs({ speed: Number(e.target.value) as VnPrefs["speed"] })}
            className="h-9 rounded-control border border-surface-border bg-surface px-1.5 text-sm text-ink disabled:opacity-40"
            aria-label="Animation speed"
          >
            {VN_SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        <button type="button" className={btn} onClick={() => ctrl.current?.showAll()} disabled={reduced || state === "full" || state === "idle" || state === "done"} aria-label="Show everything">
          <Eye className="h-4 w-4" aria-hidden /><span className="hidden md:inline">Show everything</span>
        </button>
        <label className="inline-flex items-center gap-1.5 px-1.5 text-xs text-ink-muted">
          <input type="checkbox" checked={prefs.autoplay} onChange={(e) => writePrefs({ autoplay: e.target.checked })} disabled={reduced} />
          Autoplay
        </label>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="vn-player-status">{status}</p>
      {mounted && cfg.reduced && (
        <p className="px-2 pb-1 pt-0.5 text-xs text-ink-muted" data-testid="vn-player-reduced">
          Animation is off because reduced motion is on{cfg.reasons.os ? " in your system settings" : ""}. The whole note is shown.{" "}
          <Link to="/settings/motion" className="underline underline-offset-2 hover:text-ink">Motion settings</Link>
        </p>
      )}
    </div>
  );
}

export default Player;
