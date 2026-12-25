/**
 * The CodeMirror 6 editor (lazy chunk, loaded by lib/editor/cmLoad.ts). Used by `SqlEditor` and `CodeEditor` on touch devices, with
 * `?editor=codemirror`, and on desktop when Monaco's CDN fails. Same behaviour as the Monaco path where it matters to a learner:
 * schema-aware SQL completion, hover, engine and parser markers, the run / format / comment shortcuts (only while focused, S15),
 * Theme Studio colours and fonts, the visualizer bridge. The caller owns the text (`value` / `onChange`), so drafts persist as before.
 */
import { useEffect, useMemo, useRef } from "react";
import { Annotation, Compartment, EditorSelection, EditorState, Prec, type Extension, type StateEffect } from "@codemirror/state";
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory, toggleComment } from "@codemirror/commands";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionStatus, currentCompletions, startCompletion } from "@codemirror/autocomplete";
import { bracketMatching, indentOnInput, indentUnit } from "@codemirror/language";
import { PostgreSQL } from "@codemirror/lang-sql";
import { pythonLanguage } from "@codemirror/lang-python";
import type { EditorCatalog } from "../../sqlEditor/catalog";
import type { EngineError } from "../../sqlEditor/markers";
import { connectSqlviz } from "../../sqlEditor/sqlvizLink";
import { useEditorAppearance, useThemeStudio } from "../../theme/useTheme";
import { exposeEditor, type EditorApi } from "../api";
import { bridgeField, connectBridge } from "./bridge";
import { ENGINE_OWNER, applyFixFacet, diagnosticsExtension, readDiagnostics, setOwnerDiagnostics } from "./diagnostics";
import { debugExtension, setExecLineEffect, setGutterMarksEffect, setInspectRangeEffect } from "./debugGutter";
import { ensureDebugStyles } from "./debugStyles";
import { dfKeyBindings, formatKeyHandler } from "./keymap";
import { pythonCompletionSource, pythonExtras } from "./python";
import { engineDiagnostics, lintWatcher, parserWatcher, sqlCompletionSource, sqlHover, sqlHoverText, sqlExtras } from "./sql";
import { navigationExtras } from "./navigation";
import { SQL_LINT_OWNER } from "../../sqlEditor/sqlLint";
import { createPrepareWatch, type PrepareWatcher } from "../prepareWatch";
import { PG_FUNCTIONS } from "../../sqlEditor/keywords";
import type { ErrorContext } from "../../errorHelp";
import { cmHighlight, cmTheme, cmThemeVars } from "./theme";

export interface CmEditorProps {
  value: string;
  onChange: (v: string) => void;
  language: "sql" | "python";
  /** Accessible name of the text area. */
  label: string;
  /** Pixels, or "100%" to fill the parent. */
  height: number | "100%";
  /** SQL: what completion and hover may name (null = only the query's own names and keywords). */
  catalog?: EditorCatalog | null;
  readOnly?: boolean;
  /** Font size when the Theme Studio sets none (Monaco's default for this editor). */
  baseFontSize?: number;
  onRun?: () => void;
  onRunSelection?: () => void;
  /** Shift+Alt+F. SQL default: format the whole text with the PostgreSQL formatter (one undo restores). */
  onFormat?: () => void;
  onSelectionChange?: (hasSelection: boolean) => void;
  /** The engine-agnostic API once the editor exists (null on unmount). */
  onApi?: (api: EditorApi | null) => void;
  /** SQL: PostgreSQL's error of the last run (owner `df-engine`, cleared by the next edit). */
  engineError?: EngineError | null;
  /** SQL: join the editor ⇄ visualizer bridge (default true). */
  bridge?: boolean;
  /**
   * The page database to check each statement against before Run (PREPARE, never executed: lib/sqlEditor/sqlCheck.ts, owner
   * `sql-prepare`). Null: no pre-run check.
   */
  checkDataset?: string | null;
}

const PREPARE_OWNER = "sql-prepare";
const FUNCTION_NAMES = PG_FUNCTIONS.map((f) => f.name.toLowerCase());

const External = Annotation.define<boolean>();

/** Phones zoom into text fields under 16 px on focus (iOS); a coarse pointer gets at least 16 px. */
const coarse = () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)")?.matches;

/** Format SQL with sql-formatter (loaded on first use, S16) as one undoable change. Resolves false when nothing changed. */
export async function formatSqlInView(view: EditorView): Promise<boolean> {
  const src = view.state.doc.toString();
  if (!src.trim()) return false;
  const { formatStandardSql } = await import("../../../../utils/formatSql");
  const out = formatStandardSql(src);
  if (out === src || view.state.doc.toString() !== src) return false; // unchanged, or the learner kept typing
  view.dispatch({ changes: { from: 0, to: src.length, insert: out }, userEvent: "format" });
  return true;
}

export function CmEditor(props: CmEditorProps) {
  const { value, language, label, height, readOnly = false, catalog = null, engineError = null, baseFontSize = 14 } = props;
  const host = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const hint = (): ErrorContext => ({ catalog: catalogRef.current, functions: FUNCTION_NAMES });
  const prepareRef = useRef<PrepareWatcher | null>(null);
  // Where the last run's engine error is, and the parser's latest syntax errors (with the text they were computed for).
  const engineRanges = useRef<{ from: number; to: number }[]>([]);
  const parsed = useRef<{ ranges: { from: number; to: number }[]; text: string | null }>({ ranges: [], text: null });
  const readOnlyConf = useRef(new Compartment()).current;
  // Debug Studio glue (debugGutter.ts): empty until a debug method is first called.
  const debugConf = useRef(new Compartment()).current;

  // Theme Studio: colours as CSS variables on the wrapper, font family / weight / size likewise.
  const { theme } = useThemeStudio();
  const appearance = useEditorAppearance();
  const vars = useMemo(() => cmThemeVars({ original: theme.isOriginal, mode: theme.mode, colors: theme.colors }), [theme.isOriginal, theme.mode, theme.colors]);
  const size = Math.max(appearance.fontSize ?? baseFontSize, coarse() ? 16 : 0);
  const style = {
    ...vars,
    "--cm-font-size": `${size}px`,
    ...(appearance.fontFamily ? { "--cm-font": appearance.fontFamily } : {}),
    ...(appearance.fontWeight ? { "--cm-font-weight": appearance.fontWeight } : {}),
    height,
  } as React.CSSProperties;

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const sql = language === "sql";
    let parser: ReturnType<typeof parserWatcher> | null = null;
    let lint: ReturnType<typeof lintWatcher> | null = null;
    // Document version for the Debug Studio API: +1 on every change, whoever made it.
    let version = 0;
    let api: EditorApi | null = null;
    let bridge: ReturnType<typeof connectBridge> | null = null;
    let woke = false;
    const wake = () => { if (!woke && sql) { woke = true; connectSqlviz(); } };
    const format = () => {
      const p = latest.current;
      if (p.onFormat) p.onFormat();
      else if (sql && viewRef.current) void formatSqlInView(viewRef.current).catch(() => undefined);
    };
    const extensions: Extension[] = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      drawSelection(),
      history(),
      bracketMatching(),
      closeBrackets(),
      indentOnInput(),
      EditorView.lineWrapping,
      sql ? PostgreSQL.language : pythonLanguage,
      indentUnit.of(sql ? "  " : "    "),
      EditorState.tabSize.of(sql ? 2 : 4),
      autocompletion({ override: [sql ? sqlCompletionSource(() => catalogRef.current) : pythonCompletionSource], icons: true, maxRenderedOptions: 80 }),
      Prec.highest([formatKeyHandler(() => ({ format })), keymap.of(dfKeyBindings(() => ({ runAll: latest.current.onRun, runSelection: latest.current.onRunSelection, format })))]),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
      cmTheme,
      cmHighlight,
      diagnosticsExtension,
      readOnlyConf.of(EditorState.readOnly.of(readOnly)),
      debugConf.of([]),
      applyFixFacet.of((edits, v) => api?.applyEdits?.(edits, v) ?? false),
      // tabindex="0": the content is already the focus target; saying so lets axe's scrollable-region-focusable rule see that a
      // long query's scroll area (.cm-scroller) can be reached with the keyboard.
      EditorView.contentAttributes.of({ "aria-label": label, autocapitalize: "off", autocorrect: "off", spellcheck: "false", tabindex: "0" }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) {
          version++;
          wake();
          parser?.schedule();
          lint?.schedule();
          prepareRef.current?.changed();
          if (!u.transactions.some((tr) => tr.annotation(External))) latest.current.onChange(u.state.doc.toString());
        }
        if (u.selectionSet) {
          bridge?.onSelection();
          latest.current.onSelectionChange?.(!u.state.selection.main.empty);
        }
        if (u.focusChanged && u.view.hasFocus) { wake(); bridge?.onFocus(); prepareRef.current?.focused(); }
      }),
    ];
    if (sql) extensions.push(sqlHover(() => catalogRef.current), ...sqlExtras(() => catalogRef.current));
    else extensions.push(...pythonExtras());
    extensions.push(...navigationExtras({ language, getCatalog: () => catalogRef.current }));
    if (sql && latest.current.bridge !== false) extensions.push(bridgeField);

    const view = new EditorView({ parent, state: EditorState.create({ doc: latest.current.value, extensions }) });
    viewRef.current = view;
    const publish = (owner: string) => (list: Parameters<EditorApi["setDiagnostics"]>[1]) => { if (viewRef.current === view) view.dispatch({ effects: setOwnerDiagnostics.of({ owner, list }) }); };
    if (sql) {
      const publishParse = publish("df-parse");
      parser = parserWatcher(() => view.state.doc.toString(), () => catalogRef.current, (list) => {
        parsed.current = { ranges: list.filter((d) => d.severity === "error").map((d) => ({ from: d.from, to: d.to })), text: view.state.doc.toString() };
        publishParse(list);
        prepareRef.current?.parserChanged();
      });
      prepareRef.current = createPrepareWatch({
        getText: () => view.state.doc.toString(),
        dataset: () => latest.current.checkDataset ?? null,
        parser: (text) => ({ ranges: parsed.current.ranges, active: parsed.current.text === text }),
        engine: () => engineRanges.current,
        hint,
        publish: publish(PREPARE_OWNER),
        // PREPARE quick fixes (lib/sqlEditor/quickFixes.ts) are stamped with the version they were computed for.
        version: () => version,
      });
      lint = lintWatcher(() => view.state.doc.toString(), () => version, publish(SQL_LINT_OWNER), 500, () => catalogRef.current);
      if (latest.current.bridge !== false) bridge = connectBridge(view);
    }

    // Debug glue, installed on first use: 1 = highlight fields, 2 = fields + breakpoint gutter.
    const toggles = new Set<(line: number) => void>();
    let debugLevel = 0;
    const ensureDebug = (withGutter: boolean) => {
      const want = withGutter ? 2 : 1;
      if (debugLevel >= want) return;
      debugLevel = want;
      ensureDebugStyles();
      const ext = debugExtension({ gutter: want === 2, coarse: coarse(), onToggle: (line) => { for (const fn of [...toggles]) fn(line); } });
      view.dispatch({ effects: debugConf.reconfigure(ext) });
    };
    const clamp = (n: number) => Math.max(0, Math.min(n, view.state.doc.length));

    api = {
      engine: "codemirror",
      language,
      getValue: () => view.state.doc.toString(),
      setValue: (text) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: "input.api" }),
      getSelection: () => ({ from: view.state.selection.main.from, to: view.state.selection.main.to }),
      setSelection(from, to = from) {
        const len = view.state.doc.length;
        const a = Math.max(0, Math.min(from, len));
        const b = Math.max(0, Math.min(to, len));
        view.dispatch({ selection: { anchor: a, head: b }, scrollIntoView: true });
      },
      getSelectedText: () => { const s = view.state.selection.main; return view.state.sliceDoc(s.from, s.to); },
      focus: () => view.focus(),
      toggleComment: () => { view.focus(); toggleComment(view); },
      triggerCompletion: () => { view.focus(); startCompletion(view); },
      setDiagnostics: (owner, list) => publish(owner)(list),
      getDiagnostics: () => readDiagnostics(view.state),
      completionLabels: () => (completionStatus(view.state) === "active" ? currentCompletions(view.state).map((c) => c.label) : []),
      hoverText: (offset) => (sql ? sqlHoverText(view.state.doc.toString(), offset, catalogRef.current) : null),
      getVersion: () => version,
      setGutterMarks(marks) {
        ensureDebug(true);
        view.dispatch({ effects: setGutterMarksEffect.of(marks) });
      },
      onGutterToggle(fn) {
        ensureDebug(true);
        toggles.add(fn);
        return () => { toggles.delete(fn); };
      },
      caretLine: () => view.state.doc.lineAt(view.state.selection.main.head).number,
      setExecutionLine(line, kind = "current") {
        ensureDebug(false);
        const doc = view.state.doc;
        if (line === null || !Number.isInteger(line) || line < 1 || line > doc.lines) view.dispatch({ effects: setExecLineEffect.of(null) });
        else view.dispatch({ effects: [setExecLineEffect.of({ line, kind }), EditorView.scrollIntoView(doc.line(line).from, { y: "nearest" })] });
      },
      setInspectRange(range) {
        ensureDebug(false);
        const effects: StateEffect<unknown>[] = [setInspectRangeEffect.of(range)];
        if (range) effects.push(EditorView.scrollIntoView(EditorSelection.range(clamp(range.from), clamp(range.to)), { y: "nearest" }));
        view.dispatch({ effects });
      },
      revealRange(from, to) {
        const a = clamp(from);
        const b = clamp(Math.max(from, to));
        view.dispatch({ selection: { anchor: a, head: b }, effects: EditorView.scrollIntoView(EditorSelection.range(a, b), { y: "center" }) });
      },
      applyEdits(edits, v) {
        if (v !== undefined && v !== version) return false;
        if (view.state.readOnly) return false;
        const changes = edits.map((e) => { const from = clamp(e.from); return { from, to: clamp(Math.max(e.to, from)), insert: e.text }; })
          .sort((x, y) => x.from - y.from);
        for (let i = 1; i < changes.length; i++) if (changes[i].from < changes[i - 1].to) return false; // overlapping edits
        if (!changes.length) return true;
        // isolateHistory: never merged with the typing around it, so one Ctrl/Cmd+Z undoes exactly this fix.
        view.dispatch({ changes, userEvent: "input.quickfix", annotations: isolateHistory.of("full"), scrollIntoView: true });
        return true;
      },
    };
    const unexpose = exposeEditor(api);
    latest.current.onApi?.(api);
    return () => {
      latest.current.onApi?.(null);
      unexpose();
      parser?.dispose();
      lint?.dispose();
      toggles.clear();
      prepareRef.current?.dispose();
      prepareRef.current = null;
      bridge?.dispose();
      viewRef.current = null;
      view.destroy();
    };
    // The editor is built once per language; label, read-only, text and errors are synced by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  // Controlled text: a new `value` from the caller (reset, a loaded draft, an example) replaces the document without echoing onChange.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: External.of(true) });
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: readOnlyConf.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly, readOnlyConf]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || language !== "sql") return;
    const list = engineDiagnostics(view.state.doc.toString(), engineError, hint());
    engineRanges.current = list.map((d) => ({ from: d.from, to: d.to }));
    view.dispatch({ effects: setOwnerDiagnostics.of({ owner: ENGINE_OWNER, list }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineError, language]);

  // A new page database (or none): re-check against it.
  useEffect(() => { prepareRef.current?.poke(); }, [props.checkDataset]);

  return <div ref={host} className="cm-df-host min-h-0 overflow-hidden" style={style} data-editor-engine="codemirror" />;
}

export default CmEditor;
