/**
 * The engine-agnostic editor API. Both adapters (Monaco: monacoApi.ts, CodeMirror: cm/CmEditor.tsx) implement `EditorApi`, so a
 * caller (or a new marker source) never needs to know which engine a learner got. Documented in docs/editor-hybrid/HYBRID_NOTES.md.
 *
 * Diagnostics are keyed by OWNER: each source (the engine error, the parser, a PREPARE check, Python tracebacks, ...) owns its
 * own list and replaces only that list. Offsets are 0-based UTF-16 offsets into the editor text, `to` exclusive.
 *
 *   api.setDiagnostics("py-traceback", [{ from: 10, to: 14, severity: "error", message: "NameError: name 'x' is not defined" }]);
 *   api.setDiagnostics("py-traceback", []); // clear this source only
 *
 * Owners used by the editors themselves: `df-engine` (PostgreSQL's error position of the last run; cleared on the next edit),
 * `df-parse` (parser diagnostics, debounced), `run` (CodeEditor's `errorLine`). Use your own owner name for anything else.
 *
 * Pure module (no engine import): it sits in the page chunks next to the editors.
 */
import type { EditorEngine } from "./engine";

export type DiagnosticSeverity = "error" | "warning" | "info";

export interface EditorDiagnostic {
  /** 0-based offset of the first character. */
  from: number;
  /** 0-based offset after the last character (exclusive). A zero-width range is widened to one character when drawn. */
  to: number;
  severity: DiagnosticSeverity;
  message: string;
  /** Optional label shown with the message (e.g. "PostgreSQL", "parser"). */
  source?: string;
  /** Stable rule / error code (e.g. SQLSTATE "42703", "sql-null-compare"). */
  code?: string;
  /** Plain-language explanation shown under the message. */
  explanation?: string;
  /** Other places that matter (e.g. where an alias is defined). */
  related?: { from: number; to: number; message: string }[];
  /**
   * Deterministic, opt-in fixes (docs/editor-debug/ARCHITECTURE.md §Quick fixes). Never applied automatically: the learner picks one,
   * it is applied as one undoable edit.
   */
  fixes?: QuickFix[];
  /** The document version this diagnostic was computed for (lib/editor/versioned.ts drops it when the text has moved on). */
  version?: number;
}

/** One quick fix: offset edits against the text the diagnostic was computed for, applied together as one undo step. */
export interface QuickFix {
  title: string;
  edits: { from: number; to: number; text: string }[];
  /** Ask before applying (e.g. a schema typo correction that changes which column is read). */
  confirm?: boolean;
}

/** Breakpoint glyph kinds drawn in the gutter. */
export type GutterMarkKind = "breakpoint" | "conditional" | "logpoint" | "disabled";

export interface OwnedDiagnostic extends EditorDiagnostic { owner: string }

export interface EditorApi {
  readonly engine: EditorEngine;
  readonly language: "sql" | "python";
  getValue(): string;
  /** Replace the whole text as one undoable edit (one Ctrl/Cmd+Z restores the previous text). */
  setValue(text: string): void;
  /** The selection as offsets (from === to when it is a caret). */
  getSelection(): { from: number; to: number };
  setSelection(from: number, to?: number): void;
  getSelectedText(): string;
  focus(): void;
  /** Comment or uncomment the selected lines (`--` in SQL, `#` in Python). */
  toggleComment(): void;
  /** Open the suggestion list at the caret. */
  triggerCompletion(): void;
  /** Replace the diagnostics of one owner (empty list = clear that owner). Other owners are untouched. */
  setDiagnostics(owner: string, list: EditorDiagnostic[]): void;
  /** Every diagnostic shown now, all owners. */
  getDiagnostics(): OwnedDiagnostic[];
  /** Labels in the open suggestion list (empty when closed). Used by tests. */
  completionLabels(): string[];
  /** Hover text at an offset, when the language service has some (tests; CodeMirror only answers in SQL mode). */
  hoverText?(offset: number): string | null;

  /* ── Debug Studio extension (docs/editor-debug/ARCHITECTURE.md §Editor API). Optional so older adapters and test doubles still type-check. ── */

  /** Monotonic document version: changes on every edit (Monaco: model version id; CodeMirror: a counter). */
  getVersion?(): number;
  /** Draw breakpoint glyphs in the gutter (replaces the previous set). Turns the breakpoint gutter on. Empty list = none drawn. */
  setGutterMarks?(marks: { line: number; kind: GutterMarkKind }[]): void;
  /** Listen for gutter clicks / taps and Enter on a focused gutter line (keyboard: also `toggleBreakpointAtCaret`). Returns unsubscribe. */
  onGutterToggle?(fn: (line: number) => void): () => void;
  /** The 1-based line of the caret (keyboard breakpoint toggling, F9). */
  caretLine?(): number;
  /** Highlight the line being inspected ("current") or where an exception was raised ("exception"); null clears. Scrolls it into view. */
  setExecutionLine?(line: number | null, kind?: "current" | "exception"): void;
  /** Highlight a source fragment (a SQL stage's clause); null clears. Scrolls it into view. */
  setInspectRange?(range: { from: number; to: number } | null): void;
  /** Reveal and select an offset range (go-to-definition, diagnostics list). */
  revealRange?(from: number, to: number): void;
  /** Apply offset edits as one undoable change (quick fixes). Returns false when the text has changed since `version`. */
  applyEdits?(edits: { from: number; to: number; text: string }[], version?: number): boolean;
}

/** Diagnostics as callers declare them on `SqlEditor` / `CodeEditor` (`diagnostics` prop): owner → list. */
export type DiagnosticsByOwner = Record<string, EditorDiagnostic[]>;

/**
 * Apply a declarative owner map, clearing owners that were in `prev` and are gone now. Returns the map to pass as `prev` next time.
 */
export function syncDiagnostics(api: EditorApi, next: DiagnosticsByOwner | undefined, prev: DiagnosticsByOwner | undefined): DiagnosticsByOwner {
  const now = next ?? {};
  for (const owner of Object.keys(prev ?? {})) if (!(owner in now)) api.setDiagnostics(owner, []);
  for (const [owner, list] of Object.entries(now)) if (prev?.[owner] !== list) api.setDiagnostics(owner, list);
  return now;
}

/** Clamp a diagnostic to a text of `length` characters; a zero-width range becomes one character where possible. */
export function clampDiagnostic(d: EditorDiagnostic, length: number): EditorDiagnostic {
  const from = Math.max(0, Math.min(d.from, length));
  let to = Math.max(from, Math.min(d.to, length));
  if (to === from) {
    if (to < length) to = from + 1;
    else if (from > 0) return { ...d, from: from - 1, to: from };
  }
  return { ...d, from, to };
}

/** The 1-based `line`'s range from its first non-blank character to its end (for line-based errors such as Python's). */
export function lineDiagnosticRange(text: string, line: number): { from: number; to: number } | null {
  if (!Number.isFinite(line) || line < 1) return null;
  let start = 0;
  for (let i = 1; i < line; i++) {
    const nl = text.indexOf("\n", start);
    if (nl < 0) return null;
    start = nl + 1;
  }
  const nl = text.indexOf("\n", start);
  const end = nl < 0 ? text.length : nl;
  const lead = /^\s*/.exec(text.slice(start, end))?.[0].length ?? 0;
  const from = start + (lead < end - start ? lead : 0);
  return { from, to: Math.max(end, from) };
}

/* ───────────────────────────── test hook ───────────────────────────── */

/**
 * `window.__dfEditors`: every mounted editor's API, in mount order. Exposed in every build (it holds only the editor objects the
 * page already has) so e2e helpers drive either engine the same way (e2e/editor-helpers.ts).
 */
type HookWindow = Window & { __dfEditors?: EditorApi[] };

export function exposeEditor(api: EditorApi): () => void {
  if (typeof window === "undefined") return () => {};
  const w = window as HookWindow;
  (w.__dfEditors ??= []).push(api);
  return () => {
    const list = w.__dfEditors;
    const i = list ? list.indexOf(api) : -1;
    if (list && i >= 0) list.splice(i, 1);
  };
}
