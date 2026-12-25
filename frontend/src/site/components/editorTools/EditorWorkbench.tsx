/**
 * The editor workbench (docs/editor-debug/ARCHITECTURE.md §Workbench): one per editor host (PracticePanel, PythonWorkspace, the
 * /workspace editor). A compact tool strip (Schema for SQL, History, Tests, Commands, Settings) that opens the tool drawer, the
 * command palette and the settings popover; palette-level shortcuts bound on the host only (capture phase, never on the document);
 * and two small companions the host places under its editor: `WorkbenchInline` (inline results, opt-in) and `WorkbenchAccessory`
 * (the touch accessory bar).
 *
 * Everything heavier than the strip loads on first use: the palette, settings, shortcuts panel and each tool panel are lazy chunks.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useInRouterContext, useNavigate } from "react-router-dom";
import { Command, FlaskConical, History, RefreshCw, Settings2, Table2, X } from "lucide-react";
import { useTheme } from "../../../contexts/ThemeContext";
import type { EditorApi } from "../../lib/editor/api";
import type { EnginePreference } from "../../lib/editor/engine";
import { builtinCommands, mergeCommands, type WorkbenchDeps } from "../../lib/editorTools/builtinCommands";
import { ACCESSORY_KEY, INLINE_RESULTS_KEY, bindingForCombo, comboFromEvent, displayCombo, useBindings, usePref, type PaletteBindingId } from "../../lib/editorTools/shortcuts";
import { commandsFor, onCommandsChanged, type EditorCommand, type ToolContext, type ToolId } from "../../lib/editorTools/types";
import { useSnapshots } from "../../lib/snapshots/useSnapshots";
import ToolDrawer, { type DrawerView } from "./ToolDrawer";
import type { InlineResultsProps } from "./InlineResults";

const CommandPalette = lazy(() => import("./CommandPalette"));
const EditorSettings = lazy(() => import("./EditorSettings"));
const InlineResults = lazy(() => import("./InlineResults"));
const AccessoryBar = lazy(() => import("./AccessoryBar"));

/* ───────────────────────── optional modules from other workstreams ───────────────────────── */

// Navigation commands (E2). A glob, not a plain import(), so a build without the module still compiles; loaded on first palette open.
const navModules = import.meta.glob<{ navCommands?: () => EditorCommand[] }>("../../lib/editorTools/navCommands.ts");
let navPromise: Promise<EditorCommand[]> | null = null;
/** E2's navigation commands, or [] when the module is absent or fails to load (the palette still works). */
export function loadNavCommands(): Promise<EditorCommand[]> {
  if (!navPromise) {
    const load = Object.values(navModules)[0];
    navPromise = load
      ? load().then((m) => (typeof m.navCommands === "function" ? m.navCommands() : [])).catch(() => [])
      : Promise.resolve([]);
  }
  return navPromise;
}
/** Tests only. */
export function __resetNavCommands() { navPromise = null; }

/* ───────────────────────────── small hooks ───────────────────────────── */

function useMedia(query: string): boolean {
  const subscribe = useCallback((cb: () => void) => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener?.("change", cb);
    return () => mq.removeEventListener?.("change", cb);
  }, [query]);
  const get = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? !!window.matchMedia(query)?.matches : false);
  return useSyncExternalStore(subscribe, get, () => false);
}

/** The site theme when the page has a ThemeProvider (tests and embeds may not). */
function useOptionalTheme(): ReturnType<typeof useTheme> | null {
  try { return useTheme(); } catch { return null; }
}

/** Lends react-router's navigate to the workbench. Rendered only inside a router (useNavigate throws outside one). */
function RouterBridge({ navRef }: { navRef: MutableRefObject<((to: string) => void) | null> }) {
  const navigate = useNavigate();
  useEffect(() => {
    navRef.current = (to: string) => { void navigate(to); };
    return () => { navRef.current = null; };
  }, [navigate, navRef]);
  return null;
}

/* ───────────────────────────── workbench ───────────────────────────── */

export interface EditorWorkbenchProps {
  ctx: ToolContext;
  /** The element that holds the editor and this strip: palette shortcuts are bound on it (capture phase). */
  hostRef: RefObject<HTMLElement | null>;
  /** Remount the editor (a new engine preference applies). Absent: the settings offer a page reload after confirming. */
  onReloadEditor?: () => void;
  /** Show the inline results switch in settings (pages with a results panel). */
  inlineResultsAvailable?: boolean;
  /** Document key the Tests tool reads (default `ctx.docKey`). Python: the workspace, since its tests grade solution.py whichever file is open. */
  testsDocKey?: string;
  className?: string;
}

type Notice = { text: string; reload?: boolean; tone?: "info" | "error" };

const stripBtn = (on: boolean) =>
  `inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-control px-2 text-xs font-medium transition-colors duration-fast focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:min-w-[44px] ${on ? "bg-hover/10 text-ink" : "text-ink-muted hover:bg-hover/5 hover:text-ink"}`;

export default function EditorWorkbench({ ctx, hostRef, onReloadEditor, inlineResultsAvailable = false, testsDocKey, className = "" }: EditorWorkbenchProps) {
  const wide = useMedia("(min-width: 1024px)");
  const bindings = useBindings();
  const theme = useOptionalTheme();
  const inRouter = useInRouterContext();
  const navRef = useRef<((to: string) => void) | null>(null);
  // Client-side navigation inside the app's router; a plain page load elsewhere (tests, embeds).
  const navigate = useCallback((to: string) => { if (navRef.current) navRef.current(to); else window.location.assign(to); }, []);
  // Local history (E7): automatic snapshots of this editor's text. docKey and source come from the same render of the host.
  const history = useSnapshots({ docKey: ctx.docKey, language: ctx.language, source: ctx.source });

  const [view, setView] = useState<DrawerView | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [navCmds, setNavCmds] = useState<EditorCommand[] | null>(null);
  const [registryTick, setRegistryTick] = useState(0);
  const drawerReturn = useRef<HTMLElement | null>(null);
  const paletteReturn = useRef<HTMLElement | null>(null);
  const settingsBtn = useRef<HTMLButtonElement>(null);
  // What commands receive: the host context, with Reset taking a safety snapshot first (History can bring the text back).
  const hostReset = ctx.actions?.reset;
  const cmdCtx: ToolContext = hostReset
    ? { ...ctx, actions: { ...ctx.actions, reset: () => { history.protect("Before reset"); hostReset(); } } }
    : ctx;
  const ctxRef = useRef(cmdCtx);
  ctxRef.current = cmdCtx;

  useEffect(() => onCommandsChanged(() => setRegistryTick((n) => n + 1)), []);
  useEffect(() => {
    if (!notice || notice.reload) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const activeEl = () => (typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null);

  const openView = useCallback((v: DrawerView, from?: HTMLElement | null) => {
    drawerReturn.current = from ?? activeEl();
    setSettingsOpen(false);
    setView(v);
  }, []);
  const toggleView = useCallback((v: DrawerView, from?: HTMLElement | null) => {
    setView((cur) => {
      if (cur === v) return null;
      drawerReturn.current = from ?? activeEl();
      return v;
    });
    setSettingsOpen(false);
  }, []);

  const openPalette = useCallback((from?: HTMLElement | null) => {
    paletteReturn.current = from ?? activeEl();
    setSettingsOpen(false);
    setPaletteOpen(true);
    if (!navCmds) void loadNavCommands().then((list) => setNavCmds(list));
  }, [navCmds]);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    const el = paletteReturn.current;
    if (el && el.isConnected) el.focus({ preventScroll: true });
  }, []);

  const engineChanged = useCallback((p: EnginePreference) => {
    const label = p === "auto" ? "automatic" : p === "monaco" ? "Monaco" : "CodeMirror";
    setNotice({ text: `Editor engine set to ${label}. It applies when the editor reloads.`, reload: true });
  }, []);

  const toggleTheme = theme && theme.isOriginal ? () => theme.setPreference(theme.resolved === "dark" ? "light" : "dark") : null;

  const deps: WorkbenchDeps = {
    toggleTool: (id: ToolId) => toggleView(id),
    openTool: (id: ToolId) => openView(id),
    openShortcuts: () => openView("shortcuts"),
    openSettings: () => { setView(null); setSettingsOpen(true); },
    engineChanged,
    toggleTheme,
    openThemeStudio: () => navigate("/settings/theme"),
    bindings,
  };
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const builtins = useMemo(() => builtinCommands({
    toggleTool: (id) => depsRef.current.toggleTool(id),
    openTool: (id) => depsRef.current.openTool(id),
    openShortcuts: () => depsRef.current.openShortcuts(),
    openSettings: () => depsRef.current.openSettings(),
    engineChanged: (p) => depsRef.current.engineChanged(p),
    toggleTheme: toggleTheme ? () => depsRef.current.toggleTheme?.() : null,
    openThemeStudio: () => depsRef.current.openThemeStudio(),
    bindings,
  }), [bindings, !!toggleTheme]); // eslint-disable-line react-hooks/exhaustive-deps

  // Built-ins, then registered feature commands, then E2's navigation commands (once loaded).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const commands = useMemo(() => mergeCommands(cmdCtx, builtins, [...commandsFor(cmdCtx), ...(navCmds ?? [])]), [cmdCtx, builtins, navCmds, registryTick]);
  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  const runCommand = useCallback((cmd: EditorCommand) => {
    try {
      const r = cmd.run(ctxRef.current);
      if (r && typeof (r as Promise<void>).catch === "function") {
        (r as Promise<void>).catch((err: unknown) => setNotice({ text: `${cmd.title} did not finish: ${errText(err)}`, tone: "error" }));
      }
    } catch (err) {
      setNotice({ text: `${cmd.title} did not finish: ${errText(err)}`, tone: "error" });
    }
  }, []);

  const onPick = useCallback((cmd: EditorCommand) => {
    closePalette();
    runCommand(cmd);
  }, [closePalette, runCommand]);

  // Palette-level shortcuts, only while focus is inside this host: capture phase so Monaco's own F1 palette never opens.
  const handlers = useRef({ openPalette, runCommand, bindings });
  handlers.current = { openPalette, runCommand, bindings };
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onKey = (e: KeyboardEvent) => {
      const id: PaletteBindingId | null = bindingForCombo(comboFromEvent(e), handlers.current.bindings);
      if (!id) return;
      if (id === "palette.open") {
        e.preventDefault();
        e.stopPropagation();
        handlers.current.openPalette(activeEl());
        return;
      }
      const cmd = commandsRef.current.find((c) => c.id === id);
      if (!cmd) return; // not offered here (e.g. no Debug on this page): let the key through
      e.preventDefault();
      e.stopPropagation();
      handlers.current.runCommand(cmd);
    };
    host.addEventListener("keydown", onKey, true);
    return () => host.removeEventListener("keydown", onKey, true);
  }, [hostRef]);

  // Settings popover: below its button, kept on screen; Escape or a click outside closes it.
  const popRef = useRef<HTMLDivElement>(null);
  const [popPos, setPopPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const place = () => {
      const r = settingsBtn.current?.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(340, vw - 16);
      const top = r ? Math.min(r.bottom + 6, Math.max(8, vh - 200)) : 64;
      const left = r ? Math.max(8, Math.min(r.right - width, vw - width - 8)) : Math.max(8, vw - width - 8);
      setPopPos({ top, left, width, maxHeight: Math.max(200, vh - top - 8) });
    };
    place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || settingsBtn.current?.contains(t)) return;
      setSettingsOpen(false);
    };
    window.addEventListener("resize", place);
    document.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("resize", place); document.removeEventListener("mousedown", onDown); };
  }, [settingsOpen]);
  useEffect(() => {
    if (!settingsOpen || !popPos) return;
    const first = popRef.current?.querySelector<HTMLElement>("input, button");
    first?.focus({ preventScroll: true });
  }, [settingsOpen, popPos]);
  const closeSettings = () => { setSettingsOpen(false); settingsBtn.current?.focus({ preventScroll: true }); };

  const label = (text: string) => <span className="sr-only lg:not-sr-only">{text}</span>;
  const keyHint = (id: PaletteBindingId) => (bindings[id] ? ` (${displayCombo(bindings[id])})` : "");

  return (
    <>
      {inRouter && <RouterBridge navRef={navRef} />}
      <div role="group" aria-label="Editor tools" data-testid="editor-workbench" className={`flex shrink-0 flex-wrap items-center gap-0.5 ${className}`}>
        {ctx.language === "sql" && (
          <button type="button" className={stripBtn(view === "schema")} aria-pressed={view === "schema"} title={`Schema${keyHint("tool.schema")}`}
            onClick={(e) => toggleView("schema", e.currentTarget)}>
            <Table2 className="h-4 w-4" aria-hidden />{label("Schema")}
          </button>
        )}
        <button type="button" className={stripBtn(view === "history")} aria-pressed={view === "history"} title={`History${keyHint("tool.history")}`}
          onClick={(e) => toggleView("history", e.currentTarget)}>
          <History className="h-4 w-4" aria-hidden />{label("History")}
        </button>
        <button type="button" className={stripBtn(view === "tests")} aria-pressed={view === "tests"} title={`Tests${keyHint("tool.tests")}`}
          onClick={(e) => toggleView("tests", e.currentTarget)}>
          <FlaskConical className="h-4 w-4" aria-hidden />{label("Tests")}
        </button>
        <button type="button" className={stripBtn(paletteOpen)} aria-haspopup="dialog" title={`Commands (${displayCombo(bindings["palette.open"]) || "F1"})`}
          onClick={(e) => openPalette(e.currentTarget)}>
          <Command className="h-4 w-4" aria-hidden />{label("Commands")}
        </button>
        <button ref={settingsBtn} type="button" className={stripBtn(settingsOpen)} aria-haspopup="dialog" aria-expanded={settingsOpen} title="Editor settings"
          onClick={() => setSettingsOpen((v) => !v)}>
          <Settings2 className="h-4 w-4" aria-hidden />{label("Settings")}
        </button>
      </div>

      {view && <ToolDrawer view={view} ctx={cmdCtx} testsDocKey={testsDocKey} wide={wide} onClose={() => setView(null)} returnFocus={drawerReturn.current} />}

      {paletteOpen && (
        <Suspense fallback={<PaletteLoading />}>
          <CommandPalette commands={commands} onClose={closePalette} onPick={onPick} loadingMore={navCmds === null} />
        </Suspense>
      )}

      {settingsOpen && popPos && typeof document !== "undefined" && createPortal(
        <div ref={popRef} role="dialog" aria-modal="false" aria-label="Editor settings" data-testid="editor-settings-popover"
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSettings(); } }}
          style={{ top: popPos.top, left: popPos.left, width: popPos.width, maxHeight: popPos.maxHeight }}
          className="fixed z-[65] overflow-y-auto overscroll-contain rounded-card border border-surface-border bg-surface-raised p-3 shadow-overlay motion-safe:animate-fade-in">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Editor settings</h2>
            <button type="button" onClick={closeSettings} aria-label="Close editor settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:bg-hover/5 hover:text-ink focus-visible:outline-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <Suspense fallback={<p role="status" className="text-xs text-ink-muted">Loading settings…</p>}>
            <EditorSettings currentEngine={ctx.editorApi?.engine ?? null} onReloadEditor={onReloadEditor} inlineResultsAvailable={inlineResultsAvailable}
              onOpenThemeStudio={() => { setSettingsOpen(false); navigate("/settings/theme"); }} />
          </Suspense>
        </div>,
        document.body,
      )}

      {notice && typeof document !== "undefined" && createPortal(
        <div role="status" aria-live="polite" data-testid="workbench-notice"
          className={`fixed bottom-4 left-1/2 z-[65] flex w-max max-w-[calc(100vw-16px)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-card border bg-surface-raised px-3 py-2 text-xs shadow-overlay ${notice.tone === "error" ? "border-danger text-danger" : "border-surface-border text-ink"}`}
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          <span className="min-w-0">{notice.text}</span>
          {notice.reload && (
            <button type="button" onClick={() => { setNotice(null); void reloadNow(onReloadEditor); }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-[color:var(--color-border-strong)] px-2 font-medium text-ink hover:bg-hover/10 focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Reload editor now
            </button>
          )}
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss"
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:text-ink focus-visible:outline-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}

function PaletteLoading() {
  return <span role="status" className="sr-only">Loading the command palette</span>;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : typeof err === "string" ? err : "something went wrong";
}

async function reloadNow(onReloadEditor?: () => void) {
  const m = await import("./EditorSettings");
  m.reloadEditor(onReloadEditor);
}

/* ───────────────────────────── companions under the editor ───────────────────────────── */

/** Inline results under the editor, only when the learner turned them on in settings (off by default). */
export function WorkbenchInline({ result }: { result: InlineResultsProps | null }) {
  const on = usePref(INLINE_RESULTS_KEY);
  if (!on || !result) return null;
  return (
    <Suspense fallback={null}>
      <div data-testid="workbench-inline" className="shrink-0">
        <InlineResults {...result} />
      </div>
    </Suspense>
  );
}

/**
 * The touch accessory bar: coarse pointers only, when the preference is on (default on for coarse pointers). It sits at the bottom
 * of the editor host (sticky, safe-area padded); while the software keyboard is open (the visual viewport is shorter than the
 * layout viewport) and focus is in the host it is pinned just above the keyboard.
 */
export function WorkbenchAccessory({ editorApi, language, hostRef }: { editorApi: EditorApi | null; language: "sql" | "python"; hostRef?: RefObject<HTMLElement | null> }) {
  const coarse = useMedia("(pointer: coarse)");
  const on = usePref(ACCESSORY_KEY);
  const show = coarse && on;
  const [kb, setKb] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!show || typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => { vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); };
  }, [show]);

  useEffect(() => {
    const host = hostRef?.current;
    if (!show || !host) return;
    const onIn = () => setFocused(true);
    const onOut = (e: FocusEvent) => { if (!host.contains(e.relatedTarget as Node | null)) setFocused(false); };
    host.addEventListener("focusin", onIn);
    host.addEventListener("focusout", onOut);
    return () => { host.removeEventListener("focusin", onIn); host.removeEventListener("focusout", onOut); };
  }, [show, hostRef]);

  if (!show) return null;
  const pinned = focused && kb > 80;
  return (
    <div data-testid="workbench-accessory" data-pinned={pinned ? "true" : undefined}
      className={`${pinned ? "fixed inset-x-0 z-[55]" : "sticky bottom-0 z-10"} shrink-0 border-t border-surface-border bg-surface-raised`}
      style={pinned ? { bottom: kb } : { paddingBottom: "env(safe-area-inset-bottom)" }}>
      <Suspense fallback={null}>
        <AccessoryBar editorApi={editorApi} language={language} />
      </Suspense>
    </div>
  );
}
