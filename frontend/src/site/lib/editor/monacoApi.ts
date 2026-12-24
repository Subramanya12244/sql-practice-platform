/**
 * `EditorApi` for a mounted Monaco editor. Glue only: it receives the editor and the Monaco namespace from the caller's onMount,
 * so importing it never loads Monaco.
 */
import type * as Monaco from "monaco-editor";
import { clampDiagnostic, type EditorApi, type EditorDiagnostic, type OwnedDiagnostic } from "./api";

const SEVERITY = { error: 8, warning: 4, info: 2 } as const; // monaco.MarkerSeverity
const fromSeverity = (n: number): EditorDiagnostic["severity"] => (n >= 8 ? "error" : n >= 4 ? "warning" : "info");

export function createMonacoApi(editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco, language: "sql" | "python"): EditorApi {
  const model = () => editor.getModel();
  return {
    engine: "monaco",
    language,
    getValue: () => model()?.getValue() ?? "",
    setValue(text) {
      const m = model();
      if (!m) return;
      editor.pushUndoStop();
      editor.executeEdits("api", [{ range: m.getFullModelRange(), text }]);
      editor.pushUndoStop();
    },
    getSelection() {
      const m = model();
      const sel = editor.getSelection();
      if (!m || !sel) return { from: 0, to: 0 };
      return { from: m.getOffsetAt(sel.getStartPosition()), to: m.getOffsetAt(sel.getEndPosition()) };
    },
    setSelection(from, to = from) {
      const m = model();
      if (!m) return;
      const a = m.getPositionAt(from);
      const b = m.getPositionAt(to);
      editor.setSelection(new monaco.Selection(a.lineNumber, a.column, b.lineNumber, b.column));
      editor.revealPositionInCenterIfOutsideViewport(b);
    },
    getSelectedText() {
      const m = model();
      const sel = editor.getSelection();
      return m && sel && !sel.isEmpty() ? m.getValueInRange(sel) : "";
    },
    focus: () => editor.focus(),
    toggleComment() {
      editor.focus();
      editor.trigger("api", "editor.action.commentLine", null);
    },
    triggerCompletion() {
      editor.focus();
      editor.trigger("api", "editor.action.triggerSuggest", {});
    },
    setDiagnostics(owner, list) {
      const m = model();
      if (!m) return;
      const len = m.getValueLength();
      monaco.editor.setModelMarkers(m, owner, list.map((raw) => {
        const d = clampDiagnostic(raw, len);
        const a = m.getPositionAt(d.from);
        const b = m.getPositionAt(d.to);
        return { severity: SEVERITY[d.severity], message: d.message, source: d.source, startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
      }));
    },
    getDiagnostics(): OwnedDiagnostic[] {
      const m = model();
      if (!m) return [];
      return monaco.editor.getModelMarkers({ resource: m.uri }).map((k) => ({
        owner: k.owner,
        from: m.getOffsetAt({ lineNumber: k.startLineNumber, column: k.startColumn }),
        to: m.getOffsetAt({ lineNumber: k.endLineNumber, column: k.endColumn }),
        severity: fromSeverity(k.severity),
        message: k.message,
        source: k.source,
      }));
    },
    completionLabels() {
      const root = editor.getDomNode();
      return [...(root?.querySelectorAll(".suggest-widget.visible .monaco-list-row .label-name") ?? [])].map((e) => e.textContent ?? "");
    },
  };
}
