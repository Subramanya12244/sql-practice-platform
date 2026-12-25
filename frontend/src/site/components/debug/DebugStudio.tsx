/**
 * Debug Studio shell (docs/editor-debug/ARCHITECTURE.md §Layers). Lazy: PracticePanel and PythonWorkspace import it with
 * React.lazy only after the learner presses Debug, and it loads the language adapter with another dynamic import.
 *
 * It only reads `DebugState` and `DebugCapabilities`: a control whose capability is false is not rendered, and the header always
 * says in plain words what kind of debugging this is (SQL: logical inspection checkpoints over real intermediate results;
 * Python: replay of a recorded run). Keys act only while focus is inside the editor host or the studio, and `preventDefault` is
 * called only for a key that was handled, because F5 and F11 are browser keys everywhere else.
 *
 * Layout: wide screens get resizable panels (list + timeline beside the tabbed detail); the sizes are kept in memory for this
 * visit only (no storage key). Phones get tabs with a sticky control bar. One primary control at a time (Start/Restart, or
 * Continue while paused); step controls are quiet secondary buttons with their shortcut shown.
 */
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, FastForward, Loader2, Play, Redo2, RotateCcw, Square, StepBack, X } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle, type PanelGroupStorage } from "react-resizable-panels";
import type { SubmitResult } from "../../../types";
import type { SchemaCatalog } from "../../lib/sqlviz/types";
import type { EditorApi } from "../../lib/editor/api";
import type { DebugSessionOptions } from "../../lib/debug/session";
import type { DebugAdapter, DebugCapabilities, DebugLanguage, DebugState } from "../../lib/debug/types";
import { loadDebugAdapter, type LoadDebugAdapterOptions } from "../../lib/debug/load";
import { useDebugSession } from "./useDebugSession";
import { useBreakpoints } from "./useBreakpoints";
import { isPyInspector } from "../../lib/debug/dataInspect";
import { columnsFromVariables, setRuntimeColumns, type RuntimeColumnMap } from "../../lib/pyIntel/runtimeColumns";
import { BreakpointsPanel, ErrorsPanel, OutputPanel, PanelHeader, TimelinePanel, statusText, touchBtn } from "./panels";
import { PlanPanel, StageDetailPanel, UnitsPanel } from "./sql";
import { DataPanel, ExceptionPanel, FramesPanel, VariablesPanel, dataVariables } from "./python";

const MismatchPanel = lazy(() => import("./MismatchPanel"));

export const MODE_TEXT: Record<DebugLanguage, string> = {
  sql: "Logical inspection: checkpoints over real intermediate results. Not PostgreSQL breakpoints; see the Plan tab for physical execution.",
  python: "Replay of a recorded run: the program has finished; stepping moves through what was recorded. Stepping back is replay, not reverse execution.",
};

export interface DebugStudioProps {
  language: DebugLanguage;
  source: string;
  editorApi: EditorApi | null;
  /** Identifies the document (SQL: question + query tab; Python: the workspace) for the in-memory breakpoint list. */
  docKey: string;
  dataset?: string;
  schema?: SchemaCatalog | null;
  /** Python: every workspace file (name to text), the file shown in the editor, and the stdin text. */
  files?: Record<string, string>;
  activeFile?: string;
  stdin?: string;
  /** SQL: the page's last submit; a failed one opens the Mismatch tab. */
  submitResult?: SubmitResult | null;
  /** SQL: the exercise requires a row order (an order-only difference is reported only then). */
  orderRequired?: boolean;
  /** The element that holds the editor: debugger keys work while focus is inside it (or inside the studio). */
  hostRef?: RefObject<HTMLElement | null>;
  onClose(): void;
  /** SQL: run the query normally (offered by the "cannot debug this query" panel). Optional; hosts may omit it. */
  onRun?(): void;
  /** Tests: inject a fake adapter instead of the dynamic import. */
  loadAdapter?: (lang: DebugLanguage, opts: LoadDebugAdapterOptions) => Promise<DebugAdapter>;
  /** Tests: timers and timeout for the session. */
  sessionOptions?: DebugSessionOptions;
}

export type DebugKeyAction = "continue" | "stepOver" | "stepInto" | "stepOut" | "stepBack" | "toggleBreakpoint";

/**
 * Key → action. F-keys follow common debugger conventions; Alt+Shift+letter alternatives exist for keyboards whose F-keys are
 * media keys (most laptops). Step back has no F-key: Shift+F10 opens the context menu, which keyboard users rely on.
 * Matched on `code` so macOS Option characters do not matter.
 */
export function debugKeyAction(e: Pick<KeyboardEvent, "key" | "code" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">): DebugKeyAction | null {
  if (e.ctrlKey || e.metaKey) return null;
  if (!e.altKey) {
    if (e.key === "F5" && !e.shiftKey) return "continue";
    if (e.key === "F10" && !e.shiftKey) return "stepOver";
    if (e.key === "F11") return e.shiftKey ? "stepOut" : "stepInto";
    if (e.key === "F9" && !e.shiftKey) return "toggleBreakpoint";
    return null;
  }
  if (!e.shiftKey) return null;
  switch (e.code) {
    case "KeyC": return "continue";
    case "KeyN": return "stepOver";
    case "KeyI": return "stepInto";
    case "KeyO": return "stepOut";
    case "KeyP": return "stepBack";
    case "KeyB": return "toggleBreakpoint";
    default: return null;
  }
}

const SHORTCUTS: Record<DebugKeyAction, string> = {
  continue: "F5 Alt+Shift+C", stepOver: "F10 Alt+Shift+N", stepInto: "F11 Alt+Shift+I", stepOut: "Shift+F11 Alt+Shift+O", stepBack: "Alt+Shift+P", toggleBreakpoint: "F9 Alt+Shift+B",
};

/**
 * Panel sizes for this visit only: react-resizable-panels reads and writes through this object instead of localStorage, so a
 * resized layout survives closing and reopening the studio but not a page reload, and no storage key is added.
 */
const visitSizes = new Map<string, string>();
const VISIT_STORAGE: PanelGroupStorage = { getItem: (k) => visitSizes.get(k) ?? null, setItem: (k, v) => { visitSizes.set(k, v); } };

/** The status pill's word for each session status (the full sentence is in the status line). */
const PILL: Record<DebugState["status"], { text: string; tone: "idle" | "busy" | "ok" | "warn" | "error" }> = {
  idle: { text: "Ready", tone: "idle" },
  initializing: { text: "Starting", tone: "busy" },
  running: { text: "Running", tone: "busy" },
  paused: { text: "Paused", tone: "warn" },
  completed: { text: "Finished", tone: "ok" },
  cancelled: { text: "Stopped", tone: "idle" },
  failed: { text: "Error", tone: "error" },
  disposed: { text: "Closed", tone: "idle" },
};
const PILL_TONE = {
  idle: "border-surface-border text-ink-muted",
  busy: "border-surface-border text-ink",
  ok: "border-success/50 text-success",
  warn: "border-accent/50 text-ink",
  error: "border-danger/50 text-danger",
};

function useWide(): boolean {
  const query = "(min-width: 1024px)";
  const subscribe = useCallback((cb: () => void) => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener?.("change", cb);
    return () => mq.removeEventListener?.("change", cb);
  }, []);
  return useSyncExternalStore(subscribe, () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches, () => false);
}

type TabId = "list" | "detail" | "data" | "timeline" | "output" | "errors" | "plan" | "mismatch" | "breakpoints";

export default function DebugStudio(props: DebugStudioProps) {
  const { language, source, editorApi, docKey, dataset, files, activeFile, stdin, submitResult, orderRequired, hostRef, onClose, onRun, loadAdapter = loadDebugAdapter, sessionOptions } = props;
  const rootRef = useRef<HTMLElement>(null);

  /*
   * Focus for keyboard users: remember the control that had focus when the studio opened (the Debug toggle) and give focus back
   * to it when the studio closes, if focus was inside the studio or was lost to <body> (focus the learner moved elsewhere, for
   * example to the Debug toggle itself, is left alone). If that control is gone, the editor gets focus. The cleanup is a layout
   * effect so it runs while the studio's DOM (and the focused element inside it) is still attached.
   */
  const [opener] = useState<HTMLElement | null>(() => {
    const a = typeof document === "undefined" ? null : document.activeElement;
    return a instanceof HTMLElement && a !== document.body ? a : null;
  });
  const editorRef = useRef(editorApi);
  editorRef.current = editorApi;
  useLayoutEffect(() => () => {
    const active = document.activeElement;
    const inside = !!active && !!rootRef.current?.contains(active);
    if (!inside && active && active !== document.body) return;
    if (opener && opener.isConnected && !rootRef.current?.contains(opener)) opener.focus();
    else editorRef.current?.focus();
  }, [opener]);
  /** Escape closes the studio, only when it was pressed inside it and nothing inside used it (a text field keeps its Escape). */
  const onStudioKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing) return;
    const t = e.target;
    if (!(t instanceof Element) || !rootRef.current?.contains(t)) return;
    if (t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog'], [role='listbox'], [role='menu']")) return;
    e.preventDefault();
    onClose();
  };
  const wide = useWide();

  /* adapter: loaded once per language + dataset (the schema is read when loading, not a reason to reload) */
  const [adapter, setAdapter] = useState<DebugAdapter | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const schemaRef = useRef(props.schema);
  schemaRef.current = props.schema;
  const loaderRef = useRef(loadAdapter);
  loaderRef.current = loadAdapter;
  useEffect(() => {
    let live = true;
    setLoadError(null);
    loaderRef.current(language, { dataset, schema: schemaRef.current ?? undefined }).then(
      (a) => { if (live) setAdapter(a); else void a.dispose(); },
      (e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { live = false; setAdapter(null); };
  }, [language, dataset]);

  // A cold Python download inside the first recording is covered by the adapter's own `startTimeoutMs` (the session honours it).
  const dbg = useDebugSession({ adapter, source, editorApi, sessionOptions });
  const { state, capabilities: caps, session } = dbg;
  const status = state?.status ?? "idle";
  const navigable = status === "paused" || status === "completed";

  const [bpPending, setBpPending] = useState(false);
  const bps = useBreakpoints({
    docKey, editorApi, activeFile, enabled: caps.breakpoints,
    onChange: (list) => {
      void session?.setBreakpoints(list);
      // Python replays a finished recording: added breakpoints are honoured exactly only by the next recording.
      if (language === "python" && session && session.state.status !== "idle" && session.state.status !== "initializing") setBpPending(true);
    },
  });

  const request = useCallback(() => ({
    source, files, activeFile, stdin, dataset, breakpoints: caps.breakpoints ? bps.list : undefined,
  }), [source, files, activeFile, stdin, dataset, caps.breakpoints, bps.list]);
  const requestRef = useRef(request);
  requestRef.current = request;
  const start = useCallback(() => { setBpPending(false); void dbg.start(requestRef.current()); }, [dbg]);

  // Start once the adapter is ready: the learner pressed Debug to see this.
  const autoStarted = useRef<unknown>(null);
  useEffect(() => {
    if (!session || autoStarted.current === session) return;
    autoStarted.current = session;
    setBpPending(false);
    void dbg.start(requestRef.current());
  }, [session, dbg]);

  /* editor sync: execution line (Python) or inspected fragment (SQL); cleared when stale and on close */
  const loc = state?.location ?? null;
  const stale = !!state?.stale;
  const exception = !!state?.error && state?.stopReason === "exception";
  // Python: an outer frame the learner selected moves the execution line to that frame's line (its call site).
  const frames = state?.frames ?? [];
  const selFrame = frames.find((f) => f.current);
  const outerSel = language === "python" && !!selFrame && frames[0] !== selFrame ? selFrame : null;
  const execLine = outerSel ? outerSel.line : loc?.line;
  const execFile = outerSel ? outerSel.file : loc?.file;
  useEffect(() => {
    if (!editorApi) return;
    if (language === "python") {
      const shown = loc && execLine && !stale && (!execFile || !activeFile || execFile === activeFile);
      editorApi.setExecutionLine?.(shown ? execLine : null, exception && !outerSel ? "exception" : "current");
    } else {
      editorApi.setInspectRange?.(loc && !stale && loc.from !== undefined && loc.to !== undefined ? { from: loc.from, to: loc.to } : null);
    }
  }, [editorApi, language, loc, stale, exception, activeFile, execLine, execFile, outerSel]);
  useEffect(() => () => {
    editorApi?.setExecutionLine?.(null);
    editorApi?.setInspectRange?.(null);
    editorApi?.setGutterMarks?.([]);
  }, [editorApi]);

  /* keys */
  const act = useCallback((a: DebugKeyAction): boolean => {
    switch (a) {
      case "continue":
        if (status === "paused") { void dbg.command("resume"); return true; }
        if (status === "running") return false;
        if (!session) return false;
        start();
        return true;
      case "toggleBreakpoint": {
        const line = caps.breakpoints ? editorApi?.caretLine?.() : undefined;
        if (!line) return false;
        bps.toggle(line);
        return true;
      }
      default:
        if (!caps[a] || !navigable) return false;
        void dbg.command(a);
        return true;
    }
  }, [status, dbg, session, start, caps, editorApi, bps, navigable]);
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof Node ? e.target : null;
      if (!t) return;
      const inside = rootRef.current?.contains(t) || hostRef?.current?.contains(t)
        || (!hostRef && t instanceof Element && !!t.closest(".monaco-editor, .cm-editor"));
      if (!inside) return;
      const a = debugKeyAction(e);
      if (!a || !actRef.current(a)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [hostRef]);

  /* tabs */
  const showMismatch = language === "sql" && !!submitResult && !submitResult.correct;
  const showPlan = language === "sql" && caps.executionPlan && !!adapter?.explain;
  const hasData = language === "python" && dataVariables(state?.variables ?? []).length > 0;
  const tabs = useMemo(() => {
    const t: { id: TabId; label: string }[] = [];
    if (!wide) t.push({ id: "list", label: language === "sql" ? "Stages" : "Stack" });
    t.push({ id: "detail", label: language === "sql" ? "Detail" : "Variables" });
    if (hasData) t.push({ id: "data", label: "Data" });
    if (!wide) t.push({ id: "timeline", label: "Timeline" });
    t.push({ id: "output", label: "Output" }, { id: "errors", label: state?.error ? "Errors (1)" : "Errors" });
    if (showPlan) t.push({ id: "plan", label: "Plan" });
    if (showMismatch) t.push({ id: "mismatch", label: "Mismatch" });
    if (caps.breakpoints) t.push({ id: "breakpoints", label: language === "sql" ? `Checkpoints${bps.list.length ? ` (${bps.list.length})` : ""}` : `Breakpoints${bps.list.length ? ` (${bps.list.length})` : ""}` });
    return t;
  }, [wide, language, hasData, state?.error, showPlan, showMismatch, caps.breakpoints, bps.list.length]);
  const [tab, setTab] = useState<TabId>(wide ? "detail" : "list");
  const shownTab = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  // A failure opens the Errors tab once, so the learner sees why it stopped.
  const sawError = useRef<unknown>(null);
  useEffect(() => {
    if (state?.error && sawError.current !== state.error) { sawError.current = state.error; setTab("errors"); }
  }, [state?.error]);

  /*
   * Python: DataFrame columns this replay has shown feed the editor's column completion ("from your last run", memory only).
   * Key convention shared with the editor: `${docKey}:${activeFile ?? "main"}`. Columns seen at any step of the same document
   * version are kept (later steps override per variable), so stepping into a frame without DataFrames does not forget them.
   */
  const runtimeKey = `${docKey}:${activeFile ?? "main"}`;
  const seenCols = useRef<{ doc: number; cols: RuntimeColumnMap }>({ doc: -1, cols: {} });
  useEffect(() => {
    if (language !== "python" || !state) return;
    const cols = columnsFromVariables(state.variables);
    if (!Object.keys(cols).length) return;
    if (seenCols.current.doc !== state.docVersion) seenCols.current = { doc: state.docVersion, cols: {} };
    seenCols.current.cols = { ...seenCols.current.cols, ...cols };
    setRuntimeColumns(runtimeKey, seenCols.current.cols);
  }, [language, state, runtimeKey]);

  /* Python inspection helpers: watches (session memory only), the data inspector's selection, and source lines for hints */
  const [watches, setWatches] = useState<string[]>([]);
  const [dataVar, setDataVar] = useState<string | null>(null);
  const inspector = isPyInspector(adapter) ? adapter : null;
  const lineText = useCallback((line: number, file?: string): string | null => {
    if (stale) return null;
    const text = !file || !activeFile || file === activeFile ? source : files?.[file];
    return text?.split("\n")[line - 1] ?? null;
  }, [stale, source, files, activeFile]);
  const openData = useCallback((name: string) => { setDataVar(name); setTab("data"); }, []);
  const position = state?.position ?? 0;
  const atException = language === "python" && state?.stopReason === "exception";
  const exceptionStep = useMemo(() => {
    const tl = state?.timeline ?? [];
    for (let i = tl.length - 1; i >= 0; i--) if (tl[i].kind === "exception") return tl[i].index;
    return -1;
  }, [state?.timeline]);

  const status_ = statusText(state, language, loadError, bps.list.map((b) => b.id));
  const units = state?.units ?? [];
  const listPanel = language === "sql"
    ? <UnitsPanel units={units} position={position} onGo={(i) => void dbg.goTo(i)} disabled={!navigable} />
    : <FramesPanel frames={frames} onSelect={(id) => void dbg.selectFrame(id)} disabled={!navigable || !caps.stackInspection} activeFile={activeFile} status={state?.status} supported={caps.stackInspection || !adapter} />;
  const timeline = <TimelinePanel events={state?.timeline ?? []} position={position} onGo={(i) => void dbg.goTo(i)} disabled={!navigable} />;
  // The same headers (with counts) in the wide panels and the phone tabs.
  const listHeader = <PanelHeader title={language === "sql" ? "Stages" : "Call stack"} count={language === "sql" ? (units.length || null) : (frames.length || null)} />;
  const timelineHeader = <PanelHeader title="Timeline" count={state?.total ? `${position + 1} / ${state.total}` : null} />;
  const tabContent = (id: TabId): ReactNode => {
    switch (id) {
      case "list": return <>{listHeader}{listPanel}</>;
      case "timeline": return <>{timelineHeader}{timeline}</>;
      case "detail": return language === "sql"
        ? <StageDetailPanel stage={state?.stage} unit={units[position]} notes={state?.notes ?? []} error={state?.error} source={source} dataset={dataset} onRun={onRun} />
        : <VariablesPanel variables={state?.variables ?? []} notes={state?.notes ?? []} status={state?.status} supported={caps.variableInspection || !adapter}
            frameName={selFrame ? (selFrame.name === "<module>" ? "main program" : `${selFrame.name}()`) : undefined} frameId={selFrame?.id} position={position}
            inspector={inspector} watches={watches} onWatchesChange={setWatches} onInspect={openData} />;
      case "data": return <DataPanel variables={state?.variables ?? []} position={position} frameId={selFrame?.id} inspector={inspector} location={loc} lineText={lineText} selected={dataVar} onSelect={setDataVar} />;
      case "output": return <OutputPanel output={state?.output ?? ""} logs={state?.logs} />;
      case "errors": return language === "python"
        ? <ExceptionPanel error={state?.error} source={source} editorApi={editorApi} activeFile={activeFile} stale={stale} atException={atException} variables={state?.variables}
            onGoToException={navigable && exceptionStep >= 0 && exceptionStep !== position ? () => void dbg.goTo(exceptionStep) : undefined} />
        : <ErrorsPanel error={state?.error} source={source} editorApi={editorApi} activeFile={activeFile} stale={stale} />;
      case "plan": return adapter ? <PlanPanel key={state?.docVersion ?? 0} adapter={adapter} /> : null;
      case "mismatch": return submitResult ? <Suspense fallback={<p className="p-3 text-xs text-ink-muted">Loading…</p>}><MismatchPanel submit={submitResult} orderRequired={orderRequired} /></Suspense> : null;
      case "breakpoints": return <BreakpointsPanel list={bps.list} caps={caps} language={language} onUpdate={bps.update} onRemove={bps.remove} />;
    }
  };

  const tabBar = (
    <div role="tablist" aria-label="Debugger panels" className="scroll-fade-x flex shrink-0 gap-1 overflow-x-auto border-b border-surface-border bg-surface-overlay px-2"
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.id === shownTab);
        const next = e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] : e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] : e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[tabs.length - 1] : null;
        if (!next) return;
        e.preventDefault();
        setTab(next.id);
        e.currentTarget.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus();
      }}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" id={`dbg-tab-${t.id}`} data-tab-id={t.id} aria-selected={t.id === shownTab} aria-controls="dbg-tabpanel" tabIndex={t.id === shownTab ? 0 : -1}
          onClick={() => setTab(t.id)}
          className={`min-h-[44px] whitespace-nowrap px-3 text-xs font-medium ${t.id === shownTab ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted hover:text-ink"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
  const tabPanel = (
    <div role="tabpanel" id="dbg-tabpanel" aria-labelledby={`dbg-tab-${shownTab}`} className="min-h-0 flex-1 overflow-auto">{tabContent(shownTab)}</div>
  );

  const controls = (
    <Controls caps={caps} status={status} ready={!!session} navigable={navigable} wide={wide} statusLine={status_}
      onStart={start} onStop={() => void dbg.stop()} onCommand={(c) => void dbg.command(c)} hasError={!!loadError || status === "failed"} />
  );

  return (
    <section ref={rootRef} aria-label="Debug Studio" data-testid="debug-studio" data-wide={wide ? "true" : "false"} onKeyDown={onStudioKeyDown}
      className="relative flex shrink-0 flex-col border-t border-surface-border bg-surface-raised text-ink">
      <header className="flex items-start gap-2 border-b border-surface-border px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">Debug Studio</h2>
            <span className="rounded border border-surface-border px-1.5 text-[10px] font-medium uppercase tracking-wide text-ink-muted">{language === "sql" ? "SQL · logical stages" : "Python · replay"}</span>
            <span data-testid="debug-pill" className={`inline-flex items-center gap-1 rounded-full border px-2 text-[11px] font-medium ${PILL_TONE[loadError ? "error" : PILL[status].tone]}`}>
              {(status === "initializing" || status === "running") && !loadError ? <Loader2 className="h-3 w-3 motion-safe:animate-spin" aria-hidden /> : <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />}
              <span className="sr-only">Session: </span>{loadError ? "Not loaded" : !adapter ? "Loading" : PILL[status].text}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted" data-testid="debug-mode">{MODE_TEXT[language]}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close Debug Studio" title="Close Debug Studio" className={touchBtn}><X className="h-4 w-4" aria-hidden /></button>
      </header>
      {bpPending && !stale && (
        <div role="status" className="flex flex-wrap items-center gap-2 border-b border-surface-border bg-surface-overlay px-3 py-1.5 text-xs text-ink" data-testid="debug-bp-pending">
          <span className="min-w-0 flex-1">Breakpoints changed. Removed ones apply now; Restart to record the run again with the new ones.</span>
          <button type="button" className={touchBtn} onClick={start}>Restart to apply</button>
        </div>
      )}
      {stale && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-warn/50 bg-warn/10 px-3 py-1.5 text-xs text-ink" data-testid="debug-stale">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">The code changed after this session started. What you see is for the earlier version.</span>
          <button type="button" className={touchBtn} onClick={start}>Restart</button>
        </div>
      )}
      {wide ? (
        <>
          {controls}
          <div className="h-[460px] min-h-0">
            <PanelGroup direction="horizontal" autoSaveId={`df-debug-studio-${language}`} storage={VISIT_STORAGE} className="h-full">
              <Panel id="dbg-left" order={1} defaultSize={36} minSize={22} className="flex min-w-0 flex-col">
                <PanelGroup direction="vertical" autoSaveId={`df-debug-studio-left-${language}`} storage={VISIT_STORAGE}>
                  <Panel id="dbg-list" order={1} defaultSize={60} minSize={20} className="overflow-auto" aria-label={language === "sql" ? "Stages" : "Call stack"}>
                    {listHeader}
                    {listPanel}
                  </Panel>
                  <PanelResizeHandle className="h-1.5 border-y border-surface-border bg-surface-overlay hover:bg-surface-soft focus-visible:outline-2" aria-label="Resize list and timeline" />
                  <Panel id="dbg-timeline" order={2} defaultSize={40} minSize={15} className="overflow-auto">
                    {timelineHeader}
                    {timeline}
                  </Panel>
                </PanelGroup>
              </Panel>
              <PanelResizeHandle className="w-1.5 border-x border-surface-border bg-surface-overlay hover:bg-surface-soft focus-visible:outline-2" aria-label="Resize debugger panels" />
              <Panel id="dbg-right" order={2} defaultSize={64} minSize={30} className="flex min-w-0 flex-col">
                {tabBar}
                {tabPanel}
              </Panel>
            </PanelGroup>
          </div>
        </>
      ) : (
        <>
          {tabBar}
          <div className="flex max-h-[55vh] min-h-[240px] flex-col overflow-auto">{tabPanel}</div>
          {/* Sticky at the bottom of the studio so the controls stay reachable while the software keyboard is open. */}
          <div className="sticky bottom-0 z-20 border-t border-surface-border bg-surface-raised pb-[env(safe-area-inset-bottom)]">{controls}</div>
        </>
      )}
    </section>
  );
}

type Cmd = "resume" | "stepOver" | "stepInto" | "stepOut" | "stepBack";

/** Control button shapes: 44 px targets everywhere; the primary one is filled, the rest are quiet. */
const CTL = "inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-control px-2.5 text-xs font-medium focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50";
const CTL_PRIMARY = `${CTL} bg-cta font-semibold text-on-cta hover:bg-cta/85`;
const CTL_QUIET = `${CTL} text-ink-muted hover:bg-hover/5 hover:text-ink`;

/** The first key of a shortcut list, shown as a hint on wide screens (the full list is in the title and aria-keyshortcuts). */
const firstKey = (keys: string) => keys.split(" ")[0];

/**
 * Start/Restart, Stop and the navigation controls the adapter really supports, with the status line. Exactly one primary control:
 * Continue while paused (when breakpoints exist as a capability), otherwise Start/Restart.
 */
function Controls({ caps, status, ready, navigable, wide, statusLine, onStart, onStop, onCommand, hasError }: {
  caps: DebugCapabilities; status: DebugState["status"]; ready: boolean; navigable: boolean; wide: boolean; statusLine: string;
  onStart(): void; onStop(): void; onCommand(c: Cmd): void; hasError: boolean;
}) {
  const busy = status === "initializing" || status === "running";
  const fresh = status === "idle";
  const continuePrimary = status === "paused" && caps.breakpoints;
  const nav: { cmd: Cmd; cap: keyof DebugCapabilities; label: string; short: string; keys: string; icon: ReactNode; enabled: boolean }[] = [
    // Continue is offered whenever the adapter can stop anywhere: at breakpoints/checkpoints, or (without them) at the end.
    { cmd: "resume", cap: "breakpoints", label: "Continue to the next breakpoint", short: "Continue", keys: SHORTCUTS.continue, icon: <FastForward className="h-4 w-4" aria-hidden />, enabled: status === "paused" },
    { cmd: "stepOver", cap: "stepOver", label: "Step over", short: "Over", keys: SHORTCUTS.stepOver, icon: <Redo2 className="h-4 w-4" aria-hidden />, enabled: navigable },
    { cmd: "stepInto", cap: "stepInto", label: "Step into", short: "Into", keys: SHORTCUTS.stepInto, icon: <ArrowDownToLine className="h-4 w-4" aria-hidden />, enabled: navigable },
    { cmd: "stepOut", cap: "stepOut", label: "Step out", short: "Out", keys: SHORTCUTS.stepOut, icon: <ArrowUpFromLine className="h-4 w-4" aria-hidden />, enabled: navigable },
    { cmd: "stepBack", cap: "stepBack", label: "Step back (replay)", short: "Back", keys: SHORTCUTS.stepBack, icon: <StepBack className="h-4 w-4" aria-hidden />, enabled: navigable },
  ];
  const shape = (primary: boolean) => `${primary ? CTL_PRIMARY : CTL_QUIET}${wide ? "" : " flex-col !gap-0.5 !px-1.5 text-[11px]"}`;
  const kbd = (keys: string) => wide ? <kbd aria-hidden className="ml-0.5 rounded border border-current px-1 font-mono text-[10px] font-normal">{firstKey(keys)}</kbd> : null;
  const shown = nav.filter((n) => caps[n.cap]);
  const resume = shown.find((n) => n.cmd === "resume");
  const steps = shown.filter((n) => n.cmd !== "resume");
  const navButton = (n: (typeof nav)[number], primary: boolean) => (
    <button key={n.cmd} type="button" className={shape(primary)} disabled={!n.enabled} onClick={() => onCommand(n.cmd)}
      aria-label={n.label} aria-keyshortcuts={n.keys} title={`${n.label} (${n.keys.replace(" ", " or ")})`} data-cmd={n.cmd} data-primary={primary ? "true" : undefined}>
      {n.icon}<span aria-hidden>{wide ? n.label.replace(" (replay)", "").replace(" to the next breakpoint", "") : n.short}</span>{kbd(n.keys)}
    </button>
  );
  return (
    <div className={`flex flex-wrap items-center gap-1 px-2 py-1 ${wide ? "border-b border-surface-border" : ""}`}>
      <div role="toolbar" aria-label="Debugger controls" className="flex flex-wrap items-center gap-0.5">
        <button type="button" className={shape(!continuePrimary)} disabled={!ready || busy} onClick={onStart} data-primary={!continuePrimary ? "true" : undefined}
          aria-keyshortcuts={status !== "paused" ? "F5" : undefined} title={`${fresh ? "Start" : "Restart"}${status !== "paused" ? " (F5)" : ""}`}>
          {fresh ? <Play className="h-4 w-4" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />}<span>{fresh ? "Start" : "Restart"}</span>{status !== "paused" ? kbd("F5") : null}
        </button>
        {busy && (
          <button type="button" className={shape(false)} onClick={onStop} title="Stop">
            <Square className="h-4 w-4 fill-current" aria-hidden /><span>Stop</span>
          </button>
        )}
        {resume && navButton(resume, continuePrimary)}
        {steps.length > 0 && <span aria-hidden className="mx-1 h-6 w-px bg-surface-border" />}
        {steps.map((n) => navButton(n, false))}
      </div>
      <p role="status" aria-live="polite" data-testid="debug-status" className={`ml-1 flex min-w-0 flex-1 items-center gap-1.5 text-xs ${hasError ? "text-danger" : "text-ink-muted"}`}>
        {busy && <Loader2 className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" aria-hidden />}
        <span className="min-w-0">{statusLine}</span>
      </p>
    </div>
  );
}
