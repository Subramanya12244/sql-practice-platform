/**
 * Insert an identifier at the editor's caret (replacing the selection) as one undoable edit, then put the caret after it.
 * Uses `applyEdits` when the adapter has it; otherwise (older adapters, test doubles) rebuilds the text with `setValue`, which is also
 * one undo step. Quoting is the caller's choice (`quoteIdent` quotes only when PostgreSQL requires it).
 */
import type { EditorApi } from "../../../lib/editor/api";

export function insertAtSelection(api: EditorApi, text: string): boolean {
  const { from, to } = api.getSelection();
  if (api.applyEdits?.([{ from, to, text }], api.getVersion?.())) {
    api.setSelection(from + text.length);
    return true;
  }
  const value = api.getValue();
  if (from < 0 || to > value.length || from > to) return false;
  api.setValue(value.slice(0, from) + text + value.slice(to));
  api.setSelection(from + text.length);
  return true;
}
