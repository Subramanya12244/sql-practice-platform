/**
 * The sheet a workbench tool opens in (owner brief §9.1–§9.5). From 1024 px it is a non-modal sheet on the right that the learner can
 * resize (drag or arrow keys on its edge); below that it is a modal bottom sheet (drag handle, at most 85 % of the viewport, safe-area
 * padding, focus kept inside). Escape and the close button close it; focus returns to whatever opened it.
 *
 * Tool panels sit at fixed paths and load with React.lazy on first open only, so no tool chunk is requested before a click.
 */
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent, type LazyExoticComponent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import type { ToolContext, ToolId, ToolPanelProps } from "../../lib/editorTools/types";
import { buttonClass } from "../ui";

export type DrawerView = ToolId | "shortcuts";

export const VIEW_TITLE: Record<DrawerView, string> = { schema: "Schema", history: "History", tests: "Tests", shortcuts: "Keyboard shortcuts" };

type Panel = LazyExoticComponent<ComponentType<ToolPanelProps>>;
type ShortcutsComp = LazyExoticComponent<ComponentType<{ language: "sql" | "python" }>>;

const IMPORTERS: Record<ToolId, () => Promise<{ default: ComponentType<ToolPanelProps> }>> = {
  schema: () => import("./SchemaTool"),
  history: () => import("./HistoryTool"),
  tests: () => import("./TestsTool"),
};

// One lazy component per tool, created on first open. A failed chunk is forgotten so Retry asks the network again.
const panels = new Map<ToolId, Panel>();
let shortcuts: ShortcutsComp | null = null;
function panelFor(id: ToolId): Panel {
  let p = panels.get(id);
  if (!p) { p = lazy(IMPORTERS[id]); panels.set(id, p); }
  return p;
}
function shortcutsPanel(): ShortcutsComp {
  return (shortcuts ??= lazy(() => import("./ShortcutsPanel")));
}

class ToolBoundary extends Component<{ name: string; onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-ink">The {this.props.name} tool could not load.</p>
        <p className="text-xs text-ink-muted">Check the connection and try again. Your code is not affected.</p>
        <button type="button" className={buttonClass("secondary", "sm")} onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}>Retry</button>
      </div>
    );
  }
}

const MIN_W = 300;
const DEFAULT_W = 420;
let rememberedWidth = DEFAULT_W; // this visit only: not worth a storage key

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ToolDrawerProps {
  view: DrawerView;
  ctx: ToolContext;
  /** ≥ 1024 px: right-side sheet. Otherwise a modal bottom sheet. */
  wide: boolean;
  onClose: () => void;
  /** Element focused again after closing (the strip button, or the editor when a shortcut opened it). */
  returnFocus?: HTMLElement | null;
  /** Document key for the Tests tool when it differs from `ctx.docKey` (see EditorWorkbench `testsDocKey`). */
  testsDocKey?: string;
}

export default function ToolDrawer({ view, ctx, wide, onClose, returnFocus, testsDocKey }: ToolDrawerProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => clampWidth(rememberedWidth));
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);
  const [retry, setRetry] = useState(0);
  const title = VIEW_TITLE[view];
  const titleId = `df-tool-title-${view}`;

  // Focus moves into the sheet on open and back to the opener on close.
  useEffect(() => {
    sheetRef.current?.focus({ preventScroll: true });
    return () => { if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true }); };
  }, [returnFocus]);
  useEffect(() => { sheetRef.current?.focus({ preventScroll: true }); }, [view]);

  useEffect(() => { rememberedWidth = width; }, [width]);
  useEffect(() => {
    const onResize = () => setWidth((w) => clampWidth(w));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (wide || e.key !== "Tab") return;
    // Phones: the sheet is modal, so Tab cycles inside it.
    const list = [...(sheetRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => !el.closest("[hidden], [inert], [aria-hidden='true']"));
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  // Desktop: drag the left edge, or focus it and use the arrow keys.
  const onEdgeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    const move = (ev: PointerEvent) => setWidth(clampWidth(window.innerWidth - ev.clientX));
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const onEdgeKey = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 96 : 24;
    if (e.key === "ArrowLeft") { e.preventDefault(); setWidth((w) => clampWidth(w + step)); }
    else if (e.key === "ArrowRight") { e.preventDefault(); setWidth((w) => clampWidth(w - step)); }
    else if (e.key === "Home") { e.preventDefault(); setWidth(clampWidth(MIN_W)); }
    else if (e.key === "End") { e.preventDefault(); setWidth(clampWidth(Number.MAX_SAFE_INTEGER)); }
  };

  // Phones: drag the handle down to close (or a short drag springs back).
  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragStart.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    setDrag(Math.max(0, e.clientY - dragStart.current));
  };
  const onHandleUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (drag > 96) onClose();
    setDrag(0);
  };

  const bumpRetry = useCallback(() => {
    if (view !== "shortcuts") panels.delete(view);
    else shortcuts = null;
    setRetry((n) => n + 1);
  }, [view]);

  let body: ReactNode;
  if (view === "shortcuts") {
    const Shortcuts = shortcutsPanel();
    body = <Shortcuts language={ctx.language} />;
  } else if (view === "schema" && ctx.language !== "sql") {
    body = <p className="text-sm text-ink-muted">The schema tool is for SQL editors. This editor runs Python, so there is no database schema to show.</p>;
  } else {
    const Tool = panelFor(view);
    body = <Tool {...ctx} docKey={view === "tests" && testsDocKey ? testsDocKey : ctx.docKey} onClose={onClose} />;
  }

  const content = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-surface-border px-4 py-2">
        <h2 id={titleId} className="text-sm font-semibold text-ink">{title}</h2>
        <button type="button" onClick={onClose} aria-label={`Close ${title}`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-muted hover:bg-hover/5 hover:text-ink focus-visible:outline-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3" data-testid="tool-drawer-body">
        <ToolBoundary key={`${view}:${retry}`} name={title.toLowerCase()} onRetry={bumpRetry}>
          <Suspense fallback={<p role="status" className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> Loading {title.toLowerCase()}…</p>}>
            {body}
          </Suspense>
        </ToolBoundary>
      </div>
    </>
  );

  const sheet = wide ? (
    <div ref={sheetRef} role="dialog" aria-modal="false" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown} data-testid="tool-drawer" data-layout="side"
      style={{ width }} className="fixed bottom-0 right-0 top-0 z-[60] flex max-w-full flex-col border-l border-surface-border bg-surface-raised shadow-overlay outline-none motion-safe:animate-slide-in">
      <div role="separator" aria-orientation="vertical" aria-label="Resize the tool panel" aria-valuemin={MIN_W} aria-valuemax={maxWidth()} aria-valuenow={Math.round(width)} tabIndex={0}
        onPointerDown={onEdgeDown} onKeyDown={onEdgeKey}
        className="absolute inset-y-0 -left-1 w-2 cursor-col-resize touch-none hover:bg-accent/30 focus-visible:bg-accent/40 focus-visible:outline-none" />
      {content}
    </div>
  ) : (
    <div className="fixed inset-0 z-[60]" data-testid="tool-drawer-layer">
      <div className="absolute inset-0 bg-black/40" aria-hidden onClick={onClose} />
      <div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown} data-testid="tool-drawer" data-layout="bottom"
        style={{ transform: drag ? `translateY(${drag}px)` : undefined, paddingBottom: "env(safe-area-inset-bottom)" }}
        className={`absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-card border-t border-surface-border bg-surface-raised shadow-overlay outline-none ${drag ? "" : "motion-safe:transition-transform"}`}>
        <div onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}
          className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center" aria-hidden data-testid="tool-drawer-handle">
          <span className="h-1 w-10 rounded-full bg-ink-faint" />
        </div>
        {content}
      </div>
    </div>
  );

  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}

function maxWidth() { return typeof window === "undefined" ? 900 : Math.max(MIN_W, Math.round(window.innerWidth * 0.7)); }
function clampWidth(w: number) { return Math.max(MIN_W, Math.min(maxWidth(), Math.round(w))); }
