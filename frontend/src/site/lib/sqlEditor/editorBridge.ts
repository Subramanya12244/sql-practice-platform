/**
 * Editor ⇄ visualizer sync (A ⇄ D contract, docs/sqlviz-audit/A_STAGE2_NOTES.md "Sync contract").
 *
 * - Visualizer → editor: `highlightRanges(sql, ranges)` decorates ranges of the analysed text in the editor that holds it and
 *   reveals the first one. `sql` is the exact text the ranges index into (B's offsets). If the editor text has changed since,
 *   nothing is highlighted and the call returns "stale" (no guessing where the range moved to).
 * - Editor → visualizer: `onEditorCursor(listener)` reports the cursor offset (debounced) with the editor's current text, so the
 *   visualizer can find the innermost block containing the offset in its own analysis of that text, and ignore it when the text
 *   differs from what it visualised.
 *
 * Pure module state, no Monaco import: editors register a small handle.
 */
import type { SourceRange } from "../sqlviz/types";

export interface EditorHandle {
  id: string;
  getText(): string;
  /** Replace this bridge's decorations with these ranges (empty = clear). */
  decorate(ranges: SourceRange[], kind: HighlightKind): void;
  reveal(offset: number): void;
  focus(): void;
  /** Insert text at the cursor (replacing the selection) as one undoable edit, and focus the editor. */
  insert(text: string): void;
}

export type HighlightKind = "block" | "stage" | "reference";
export type HighlightResult = "ok" | "stale" | "no-editor";

export interface EditorCursorEvent {
  editorId: string;
  /** The editor's full text at the time of the event. */
  sql: string;
  /** 0-based UTF-16 cursor offset into `sql`. */
  offset: number;
  /** The selection, when not empty. */
  selection: SourceRange | null;
}

const editors = new Map<string, EditorHandle>();
const listeners = new Set<(e: EditorCursorEvent) => void>();

export function registerEditor(handle: EditorHandle): () => void {
  editors.set(handle.id, handle);
  return () => { if (editors.get(handle.id) === handle) editors.delete(handle.id); };
}

/** Normalise for the stale check: trailing whitespace and a final semicolon never move offsets that matter. */
const norm = (s: string) => s.replace(/\s+$/, "").replace(/;$/, "");

/**
 * Highlight `ranges` (offsets into `sql`) in the editor whose text is `sql`. `sql` may also be an exact substring of the editor text
 * that occurs once (a selection or one statement was visualised); the ranges are then shifted by its position.
 */
export function highlightRanges(sql: string, ranges: SourceRange[], kind: HighlightKind = "block", opts: { reveal?: boolean } = {}): HighlightResult {
  if (!editors.size) return "no-editor";
  for (const ed of editors.values()) {
    const text = ed.getText();
    let shift = -1;
    if (norm(text) === norm(sql)) shift = 0;
    else {
      const at = text.indexOf(sql);
      if (at >= 0 && text.indexOf(sql, at + 1) < 0 && sql.trim()) shift = at;
    }
    if (shift < 0) continue;
    const moved = ranges.map((r) => ({ start: r.start + shift, end: r.end + shift })).filter((r) => r.end <= text.length && r.start <= r.end);
    ed.decorate(moved, kind);
    if (opts.reveal !== false && moved[0]) ed.reveal(moved[0].start);
    return "ok";
  }
  for (const ed of editors.values()) ed.decorate([], kind);
  return "stale";
}

/** Insert at the cursor of the most recently focused (else the only) editor. Returns false when no editor is mounted. */
export function insertAtCursor(text: string): boolean {
  const ed = (lastFocused && editors.get(lastFocused)) || [...editors.values()].pop();
  if (!ed) return false;
  ed.insert(text);
  return true;
}
let lastFocused: string | null = null;
export function noteEditorFocus(id: string) { lastFocused = id; }

export function clearHighlights(kind: HighlightKind = "block") {
  for (const ed of editors.values()) ed.decorate([], kind);
}

export function onEditorCursor(listener: (e: EditorCursorEvent) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Called by the editor (already debounced there). */
export function emitEditorCursor(e: EditorCursorEvent) {
  for (const l of listeners) l(e);
}

/** Tests only. */
export function __resetBridge() { editors.clear(); listeners.clear(); }
