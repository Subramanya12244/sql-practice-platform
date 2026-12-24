/**
 * The DataForge SQL language service for CodeMirror: the same pure modules Monaco uses (lib/sqlEditor completion.ts, hover.ts,
 * markers.ts, service.ts), wrapped as a CodeMirror completion source, hover tooltip and owner diagnostics.
 */
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { hoverTooltip, type EditorView } from "@codemirror/view";
import type { EditorCatalog } from "../../sqlEditor/catalog";
import { explainError, withHint, type ErrorContext } from "../../errorHelp";
import { complete, type CompletionEntry } from "../../sqlEditor/completion";
import { hoverAt } from "../../sqlEditor/hover";
import { inCommentOrString, wordBefore } from "../../sqlEditor/lexer";
import { engineMarker, parserMarkers, type EditorMarker, type EngineError } from "../../sqlEditor/markers";
import { getAnalyzer, scopeFor, spaceTriggers } from "../../sqlEditor/service";
import type { EditorDiagnostic } from "../api";

/** Completion kinds → CodeMirror option types (icons: `cm-completionIcon-<type>`). */
export const CM_KIND: Record<CompletionEntry["kind"], string> = {
  column: "property", table: "class", cte: "type", alias: "variable", keyword: "keyword", function: "function", join: "text",
};

/** Monaco sorts by `sortText` (group digit first); CodeMirror ranks by match quality plus `boost` (-99..99). */
export function boostOf(sortText: string): number {
  const g = Number.parseInt(sortText.charAt(0), 10);
  return Number.isFinite(g) ? 50 - g * 10 : 0;
}

export function toCmOption(e: CompletionEntry): Completion {
  return { label: e.label, apply: e.insertText, type: CM_KIND[e.kind], detail: e.detail, info: e.documentation, boost: boostOf(e.sortText) };
}

/**
 * The SQL completion source. Typing a word, a `.` after a qualifier, or a space after a clause keyword (the Monaco trigger rule)
 * opens the list; Ctrl+Space always asks. Never offers a name the catalog or the query does not define (decision S13).
 */
export function sqlCompletionSource(getCatalog: () => EditorCatalog | null) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const text = ctx.state.doc.toString();
    if (text.length > 100_000) return null;
    const pos = ctx.pos;
    const word = wordBefore(text, pos);
    if (!ctx.explicit && !word.text) {
      const ch = text[pos - 1];
      if (ch !== "." && !(ch === " " && spaceTriggers(text, pos))) return null;
    }
    if (inCommentOrString(text, pos)) return null;
    const catalog = getCatalog();
    const entries = complete(text, pos, scopeFor(text, pos, catalog), catalog);
    if (!entries.length) return null;
    return { from: word.start, options: entries.map(toCmOption), validFor: /^[\w$]*$/ };
  };
}

/** Hover facts (`hoverAt`): lines with `code` spans, as Monaco shows them. */
export function sqlHover(getCatalog: () => EditorCatalog | null) {
  return hoverTooltip((view: EditorView, pos: number) => {
    const text = view.state.doc.toString();
    if (text.length > 100_000) return null;
    const catalog = getCatalog();
    const h = hoverAt(text, pos, (s, o) => scopeFor(s, o, catalog), catalog);
    if (!h) return null;
    return {
      pos: h.range.start,
      end: h.range.end,
      above: true,
      create() {
        const dom = document.createElement("div");
        dom.className = "cm-df-hover";
        for (const line of h.lines) dom.appendChild(renderLine(line));
        return { dom };
      },
    };
  });
}

/** Plain text with `backtick` spans as <code>; nothing else is interpreted (no HTML from names). */
function renderLine(line: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "cm-df-hover-line";
  line.split(/(`[^`]*`)/).forEach((part) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      const c = document.createElement("code");
      c.textContent = part.slice(1, -1);
      row.appendChild(c);
    } else if (part) row.appendChild(document.createTextNode(part));
  });
  return row;
}

/** The hover text at an offset (tests). */
export function sqlHoverText(text: string, pos: number, catalog: EditorCatalog | null): string | null {
  const h = hoverAt(text, pos, (s, o) => scopeFor(s, o, catalog), catalog);
  return h ? h.lines.join("\n") : null;
}

/** One marker as an owner diagnostic, with the same wording Monaco shows. */
export function markerToDiagnostic(m: EditorMarker): EditorDiagnostic {
  return { from: m.start, to: Math.max(m.end, m.start + 1), severity: m.severity, message: m.message + (m.source === "heuristic" ? " (approximate position)" : ""), source: m.source === "parser" ? "parser" : "PostgreSQL" };
}

/** PostgreSQL's error position as diagnostics for the `df-engine` owner (empty when it cannot be located). */
export function engineDiagnostics(text: string, err: EngineError | null, hint?: ErrorContext): EditorDiagnostic[] {
  const m = err ? engineMarker(text, err) : null;
  if (!m || !err) return [];
  // The learner hint (lib/errorHelp.ts) under PostgreSQL's raw message, as Monaco's engine marker shows it.
  if (hint) m.message = withHint(err.message, explainError(err.message, { ...hint, sql: err.sql }));
  return [markerToDiagnostic(m)];
}

/**
 * Parser diagnostics, debounced: `delay` ms after the last edit (never per keystroke). Calls `publish` with the new list for the
 * `df-parse` owner. Returns `{ schedule, dispose }`; call `schedule` on every document change.
 */
export function parserWatcher(getText: () => string, getCatalog: () => EditorCatalog | null, publish: (list: EditorDiagnostic[]) => void, delay = 500) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | null = null;
  const run = () => {
    const analyzer = getAnalyzer();
    if (!analyzer) return;
    ctrl?.abort();
    ctrl = new AbortController();
    const signal = ctrl.signal;
    const text = getText();
    if (!text.trim() || text.length > 40_000) { publish([]); return; }
    analyzer(text, { schema: getCatalog() ?? undefined, signal }).then((a) => {
      if (signal.aborted || getText() !== text) return;
      publish(parserMarkers(a.diagnostics, text).map(markerToDiagnostic));
    }, () => { /* aborted or parser unavailable: keep the editor quiet */ });
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(run, delay); };
  schedule();
  return { schedule, dispose() { clearTimeout(timer); ctrl?.abort(); } };
}
