/**
 * One call to turn a mounted Monaco editor into a DataForge SQL editor (used by `SqlEditor` and by `CodeEditor` in SQL mode).
 * Imported lazily (`import("…/lib/sqlEditor/attach")`) after Monaco is ready.
 */
import type * as Monaco from "monaco-editor";
import type { EditorCatalog } from "./catalog";
import { emitEditorCursor, noteEditorFocus, registerEditor, type HighlightKind } from "./editorBridge";
import { SQL_LANGUAGE_ID, installSqlLanguage, setEngineError, setModelContext, watchDiagnostics, watchPrepareChecks } from "./languageService";
import type { EngineError } from "./markers";
import type { PrepareExecutor } from "./sqlCheck";
import { connectSqlviz } from "./sqlvizLink";
import { attachSqlNavigation } from "./navMonaco";
import { hoverInfo } from "./hover";
import { setMonacoHoverText } from "../editor/monacoApi";

export interface SqlEditorSession {
  setCatalog(catalog: EditorCatalog | null): void;
  setEngineError(err: EngineError | null): void;
  /** The dataset whose database the pre-run check may PREPARE against (null = no pre-run check). */
  setCheckDataset(dataset: string | null): void;
  dispose(): void;
}

let seq = 0;

export function attachSqlEditor(editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco, opts: { catalog: EditorCatalog | null; bridge?: boolean; checkDataset?: string | null }): SqlEditorSession {
  installSqlLanguage(monaco);
  // B's parser (a 326 KB gzip wasm) loads only once the learner works in the editor (first focus or edit), never for a page view.
  const intent: Monaco.IDisposable[] = [];
  const wake = () => { connectSqlviz(); intent.forEach((d) => d.dispose()); intent.length = 0; };
  intent.push(editor.onDidFocusEditorText(wake), editor.onDidChangeModelContent(wake));
  const model = editor.getModel();
  if (model && model.getLanguageId() !== SQL_LANGUAGE_ID) monaco.editor.setModelLanguage(model, SQL_LANGUAGE_ID);
  let catalog = opts.catalog;
  if (model) setModelContext(model, { catalog });
  // `api.hoverText` (tests, parity with CodeMirror): the same hover facts the hover provider shows.
  if (model) {
    setMonacoHoverText(model, (offset) => { const h = hoverInfo(model.getValue(), offset, catalog); return h ? h.lines.join("\n") : null; });
  }
  const disposers: (() => void)[] = [watchDiagnostics(monaco, editor), () => intent.forEach((d) => d.dispose()), attachSqlNavigation(editor, monaco), () => { if (model) setMonacoHoverText(model, null); }];

  // Pre-run check (sqlCheck.ts): only for editors bound to a page database. The executor module loads with the first check.
  let checkDataset = opts.checkDataset ?? null;
  let executor: { dataset: string; run: PrepareExecutor } | null = null;
  let loading: string | null = null;
  const currentExecutor = (): PrepareExecutor | null => {
    if (!checkDataset) return null;
    if (executor?.dataset === checkDataset) return executor.run;
    if (loading !== checkDataset) {
      const want = (loading = checkDataset);
      void import("../prepareCheck").then((m) => {
        if (checkDataset === want) { executor = { dataset: want, run: m.prepareExecutor(want) }; prepare.poke(); }
      }).catch(() => undefined).finally(() => { if (loading === want) loading = null; });
    }
    return async () => null; // skipped until the executor has loaded (poke runs it then)
  };
  const prepare = watchPrepareChecks(monaco, editor, currentExecutor);
  disposers.push(() => prepare.dispose());

  if (opts.bridge !== false) {
    const id = `sql-editor-${++seq}`;
    const decorations = new Map<HighlightKind, Monaco.editor.IEditorDecorationsCollection>();
    disposers.push(registerEditor({
      id,
      getText: () => editor.getModel()?.getValue() ?? "",
      decorate(ranges, kind) {
        const m = editor.getModel();
        if (!m) return;
        let coll = decorations.get(kind);
        if (!coll) { coll = editor.createDecorationsCollection(); decorations.set(kind, coll); }
        coll.set(ranges.map((r) => {
          const a = m.getPositionAt(r.start);
          const b = m.getPositionAt(r.end);
          return { range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column), options: { inlineClassName: kind === "reference" ? "sql-ref-highlight" : "viz-clause-highlight", stickiness: 1 } };
        }));
      },
      reveal(offset) {
        const m = editor.getModel();
        if (m) editor.revealLineInCenterIfOutsideViewport(m.getPositionAt(offset).lineNumber);
      },
      focus: () => editor.focus(),
      insert(text) {
        const sel = editor.getSelection();
        if (!sel) return;
        editor.pushUndoStop();
        editor.executeEdits("insert", [{ range: sel, text, forceMoveMarkers: true }]);
        editor.pushUndoStop();
        editor.focus();
      },
    }));
    const focusSub = editor.onDidFocusEditorText(() => noteEditorFocus(id));
    disposers.push(() => focusSub.dispose());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = editor.onDidChangeCursorSelection(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const m = editor.getModel();
        const sel = editor.getSelection();
        if (!m || !sel) return;
        const a = m.getOffsetAt(sel.getStartPosition());
        const b = m.getOffsetAt(sel.getEndPosition());
        emitEditorCursor({ editorId: id, sql: m.getValue(), offset: m.getOffsetAt(sel.getPosition()), selection: a === b ? null : { start: a, end: b } });
      }, 150);
    });
    disposers.push(() => { clearTimeout(timer); sub.dispose(); for (const c of decorations.values()) c.clear(); });
  }

  return {
    setCatalog(next) {
      catalog = next;
      const m = editor.getModel();
      if (m) setModelContext(m, { catalog });
      // A live catalog means the database has loaded: a check skipped while it was starting can run now.
      prepare.poke();
    },
    setCheckDataset(next) {
      checkDataset = next;
      prepare.poke();
    },
    setEngineError(err) {
      const m = editor.getModel();
      if (m) setEngineError(monaco, m, err);
    },
    dispose() { for (const d of disposers) d(); },
  };
}
