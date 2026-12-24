/**
 * Editor ⇄ visualizer sync for CodeMirror (lib/sqlEditor/editorBridge.ts contract): highlight decorations per kind, reveal, focus,
 * insert at the caret, and the debounced cursor report.
 */
import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { SourceRange } from "../../sqlviz/types";
import { emitEditorCursor, noteEditorFocus, registerEditor, type HighlightKind } from "../../sqlEditor/editorBridge";

const setHighlights = StateEffect.define<{ kind: HighlightKind; ranges: SourceRange[] }>();

const highlightField = StateField.define<Map<HighlightKind, DecorationSet>>({
  create: () => new Map(),
  update(value, tr) {
    let next = value;
    if (tr.docChanged) {
      next = new Map();
      for (const [k, d] of value) next.set(k, d.map(tr.changes));
    }
    for (const e of tr.effects) {
      if (!e.is(setHighlights)) continue;
      if (next === value) next = new Map(value);
      const len = tr.state.doc.length;
      const cls = e.value.kind === "reference" ? "sql-ref-highlight" : "viz-clause-highlight";
      const marks = e.value.ranges.filter((r) => r.start < r.end && r.end <= len).sort((a, b) => a.start - b.start)
        .map((r) => Decoration.mark({ class: cls }).range(r.start, r.end));
      next.set(e.value.kind, Decoration.set(marks, true));
    }
    return next;
  },
  provide: (f) => EditorView.decorations.computeN([f], (s) => [...s.field(f).values()]),
});

export const bridgeField: Extension = highlightField;

let seq = 0;

/** Register `view` with the bridge. Returns a disposer. The caller forwards selection changes to `onSelection`. */
export function connectBridge(view: EditorView): { onSelection: () => void; onFocus: () => void; dispose: () => void } {
  const id = `cm-sql-editor-${++seq}`;
  const unregister = registerEditor({
    id,
    getText: () => view.state.doc.toString(),
    decorate: (ranges, kind) => view.dispatch({ effects: setHighlights.of({ kind, ranges }) }),
    reveal: (offset) => view.dispatch({ effects: EditorView.scrollIntoView(Math.min(offset, view.state.doc.length), { y: "center" }) }),
    focus: () => view.focus(),
    insert(text) {
      const { from, to } = view.state.selection.main;
      view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: "input" });
      view.focus();
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    onSelection() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const sel = view.state.selection.main;
        emitEditorCursor({ editorId: id, sql: view.state.doc.toString(), offset: sel.head, selection: sel.empty ? null : { start: sel.from, end: sel.to } });
      }, 150);
    },
    onFocus: () => noteEditorFocus(id),
    dispose() {
      clearTimeout(timer);
      unregister();
    },
  };
}
