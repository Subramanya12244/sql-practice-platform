/**
 * Error markers for the SQL editor. Pure: offsets in, offsets out (the language service turns them into Monaco markers).
 *
 * Two sources, never mixed up:
 * - the engine: PostgreSQL's own error `position` (1-based, in the text that was executed), carried across the PGlite worker by C;
 * - the parser: B's `analyzeSql` diagnostics (syntax errors with a range), computed debounced, before Run.
 */
import type { Diagnostic, SourceRange } from "../sqlviz/types";
import { lex } from "./lexer";

export interface EditorMarker extends SourceRange {
  message: string;
  severity: "error" | "warning" | "info";
  /** engine = PostgreSQL reported this position; heuristic = recovered from the message text; parser = B's analysis. */
  source: "engine" | "heuristic" | "parser";
}

export interface EngineError {
  /** The SQL text that was executed (the whole editor text, a selection, or one statement). */
  sql: string;
  /** PostgreSQL's 1-based character position in `sql`. */
  position: number;
  message: string;
  /** Where `sql` starts in the editor text, when known. Otherwise it is found by exact text match (first occurrence). */
  offset?: number;
  /** false when the position was recovered from the message rather than reported by PostgreSQL. */
  exact?: boolean;
}

/** The token at a 0-based offset (or the single character there), as a range. */
export function tokenRangeAt(text: string, at: number): SourceRange {
  const clamped = Math.max(0, Math.min(at, Math.max(0, text.length - 1)));
  for (const t of lex(text)) {
    if (t.start <= clamped && clamped < t.end) return { start: t.start, end: t.end };
    if (t.start > clamped) break;
  }
  return { start: clamped, end: Math.min(text.length, clamped + 1) };
}

/** Marker for an engine error inside the editor text, or null when the failed text cannot be located in it. */
export function engineMarker(editorText: string, err: EngineError): EditorMarker | null {
  if (!err.position || err.position < 1) return null;
  const base = err.offset ?? editorText.indexOf(err.sql);
  if (base < 0) return null;
  const at = base + err.position - 1;
  if (at > editorText.length) return null;
  const r = tokenRangeAt(editorText, at);
  return { ...r, message: err.message, severity: "error", source: err.exact === false ? "heuristic" : "engine" };
}

/** Parser diagnostics as markers: syntax errors as errors; scope findings (unknown alias/column) as warnings. */
export function parserMarkers(diagnostics: Diagnostic[], text: string | number): EditorMarker[] {
  const textLength = typeof text === "string" ? text.length : text;
  return diagnostics
    .filter((d) => d.source === "syntax" || d.source === "scope")
    .map((d) => {
      let start = Math.max(0, Math.min(d.range.start, textLength));
      let end = Math.max(start + (start < textLength ? 1 : 0), Math.min(d.range.end, textLength));
      // "syntax error at end of input" points past the last token: an empty range would draw nothing, so mark that token.
      if (end <= start && typeof text === "string") {
        const last = lex(text).filter((t) => t.kind !== "comment" && t.start < start).pop();
        if (last) ({ start, end } = { start: last.start, end: last.end });
      }
      return { start, end, message: d.message, severity: d.source === "syntax" ? d.severity : "warning", source: "parser" as const };
    });
}
