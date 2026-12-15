/**
 * IDE layout for SQL pages (decision S10): two panes side by side on a laptop, resizable by mouse or keyboard (the splitter is a
 * focusable `role="separator"`; arrow keys resize, Enter collapses or restores the first pane), with sizes kept per page kind in
 * localStorage. The first pane (problem and visualizer) may grow to 75% of the width, well past 40rem.
 *
 * Below 1024 px the panes stack, and a sticky section switcher jumps between them and any extra `sections` (phones keep Monaco,
 * decision S14). Nothing is hidden on a phone: the editor, results and visualizer stay reachable by scrolling. The stacked
 * layout is CSS only, so the server render and hydration are identical at every width and nothing remounts when the window is
 * resized.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels";

/** Matches a media query in the browser; false during the server render and the first hydration pass. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((cb: () => void) => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener?.("change", cb);
    return () => mq.removeEventListener?.("change", cb);
  }, [query]);
  const snapshot = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

export interface IdeLayoutProps {
  /** localStorage key for the pane sizes (react-resizable-panels `autoSaveId`). */
  storageKey: string;
  left: ReactNode;
  right: ReactNode;
  leftLabel: string;
  rightLabel: string;
  /** DOM ids of the two panes (targets of the phone section switcher). */
  leftId: string;
  rightId: string;
  /** More switcher targets inside the panes, in page order (e.g. the results grid below the editor). */
  sections?: { id: string; label: string }[];
  defaultLeft?: number;
  minLeft?: number;
  maxLeft?: number;
  className?: string;
}

const STACK_GROUP = "max-lg:!flex-col max-lg:!h-auto max-lg:!overflow-visible max-lg:gap-4";
const STACK_PANEL = "max-lg:![flex:0_0_auto] max-lg:!overflow-visible";

export function IdeLayout({ storageKey, left, right, leftLabel, rightLabel, leftId, rightId, sections = [], defaultLeft = 46, minLeft = 22, maxLeft = 75, className = "" }: IdeLayoutProps) {
  const leftRef = useRef<ImperativePanelHandle>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [leftSize, setLeftSize] = useState(defaultLeft);
  const targets = [{ id: leftId, label: leftLabel }, { id: rightId, label: rightLabel }, ...sections];
  const targetKey = targets.map((t) => t.id).join(" ");
  const [current, setCurrent] = useState(leftId);

  // Phone switcher: mark the section under a reading line just below the sticky switcher (scrollspy). A later section
  // (results) sits inside a pane, so it wins while it covers the line. F3-04: this used to be a band across the middle of
  // the screen, which a short results panel jumped to by the switcher never reached, so the underline fell back to "Editor".
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const ids = targetKey.split(" ");
    let frame = 0;
    const update = () => {
      frame = 0;
      const nav = navRef.current;
      if (!nav || nav.offsetParent === null) return; // laptop layout: the switcher is hidden
      const line = nav.getBoundingClientRect().bottom + 24;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let pick: string | null = null;
      for (const id of ids) {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (!r || r.height === 0) continue;
        // At the end of the page a section may be unable to scroll up to the line: one that shows on screen counts.
        if ((r.top <= line && r.bottom > line) || (atEnd && r.top < window.innerHeight && r.bottom > line)) pick = id;
      }
      if (pick) setCurrent(pick);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => { window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); cancelAnimationFrame(frame); };
  }, [targetKey]);

  const jump = (id: string) => {
    setCurrent(id);
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  };
  const toggle = () => { const p = leftRef.current; if (!p) return; if (p.isCollapsed()) p.expand(); else p.collapse(); };

  return (
    <div className={`relative ${className}`} data-testid="ide-layout">
      <nav ref={navRef} aria-label="Page sections" className="sticky top-[57px] z-30 -mx-1 mb-2 flex gap-1 border-b border-surface-border bg-surface px-1 py-1 lg:hidden">
        {targets.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={current === t.id ? "true" : undefined}
            onClick={(e) => { e.preventDefault(); jump(t.id); }}
            className={`min-h-[36px] flex-1 px-3 py-2 text-center text-sm font-medium ${current === t.id ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted"}`}>
            {t.label}
          </a>
        ))}
      </nav>
      <PanelGroup direction="horizontal" autoSaveId={storageKey} className={`lg:h-full ${STACK_GROUP}`}>
        <Panel ref={leftRef} id={`${storageKey}-left`} order={1} defaultSize={defaultLeft} minSize={minLeft} maxSize={maxLeft} collapsible collapsedSize={0}
          onCollapse={() => setCollapsed(true)} onExpand={() => setCollapsed(false)} onResize={(size) => setLeftSize(size)} className={`flex min-h-0 min-w-0 flex-col ${STACK_PANEL}`}>
          {left}
        </Panel>
        <PanelResizeHandle className="group relative mx-1 w-2 shrink-0 rounded bg-surface-border/60 hover:bg-[color:var(--color-border-strong)] focus-visible:outline-2 data-[resize-handle-state=drag]:bg-[color:var(--color-border-strong)] max-lg:hidden"
          aria-label={`Resize ${leftLabel} and ${rightLabel}`} />
        <Panel id={`${storageKey}-right`} order={2} minSize={30} className={`relative flex min-h-0 min-w-0 flex-col ${STACK_PANEL}`}>
          {right}
        </Panel>
      </PanelGroup>
      {/* Outside the panels (they clip their overflow): centred on the splitter. Panels share the width left after the
          16 px handle (w-2 plus mx-1 each side), so the splitter's centre is at size% of (100% - 16px) + 8px. */}
      <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-controls={`${storageKey}-left`}
        title={collapsed ? `Show ${leftLabel.toLowerCase()}` : `Hide ${leftLabel.toLowerCase()}`}
        style={{ left: `calc((100% - 16px) * ${(collapsed ? 0 : leftSize) / 100} + 8px)` }}
        className="absolute top-1 z-20 hidden h-6 w-6 -translate-x-1/2 items-center justify-center rounded border border-surface-border bg-surface text-ink-muted hover:text-ink lg:inline-flex">
        {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden /> : <PanelLeftClose className="h-3.5 w-3.5" aria-hidden />}
        <span className="sr-only">{collapsed ? `Show ${leftLabel.toLowerCase()}` : `Hide ${leftLabel.toLowerCase()}`}</span>
      </button>
    </div>
  );
}
