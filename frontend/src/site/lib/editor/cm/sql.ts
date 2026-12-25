/**
 * The DataForge SQL language service for CodeMirror: the same pure modules Monaco uses (lib/sqlEditor completion.ts, hover.ts,
 * markers.ts, service.ts), wrapped as a CodeMirror completion source, hover tooltip and owner diagnostics.
 */
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { EditorView, hoverTooltip, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import type { EditorCatalog } from "../../sqlEditor/catalog";
import { StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { explainError, withHint, type ErrorContext } from "../../errorHelp";
import { complete, type CompletionEntry } from "../../sqlEditor/completion";
import { hoverAt } from "../../sqlEditor/hover";
import { inCommentOrString, wordBefore } from "../../sqlEditor/lexer";
import { engineMarker, parserMarkers, type EditorMarker, type EngineError } from "../../sqlEditor/markers";
import { castTriggers, getAnalyzer, scopeFor, spaceTriggers } from "../../sqlEditor/service";
import { signatureAt, type SignatureInfo } from "../../sqlEditor/signature";
import { lintSql } from "../../sqlEditor/sqlLint";
import type { EditorDiagnostic } from "../api";

/** Completion kinds → CodeMirror option types (icons: `cm-completionIcon-<type>`). */
export const CM_KIND: Record<CompletionEntry["kind"], string> = {
  column: "property", table: "class", cte: "type", alias: "variable", keyword: "keyword", function: "function", join: "text",
  ambiguous: "property", type: "type",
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
      if (ch !== "." && !(ch === " " && spaceTriggers(text, pos)) && !(ch === ":" && castTriggers(text, pos))) return null;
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

/**
 * The deterministic SQL lint (lib/sqlEditor/sqlLint.ts, owner `sql-lint`) on the parser's timing: `delay` ms after the last edit.
 * Each diagnostic is stamped with the document version it was computed for, so a quick fix is refused once the text has moved on.
 * Returns `{ schedule, dispose }`; call `schedule` on every document change.
 */
export function lintWatcher(getText: () => string, getVersion: () => number, publish: (list: EditorDiagnostic[]) => void, delay = 500, getCatalog?: () => EditorCatalog | null) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    const version = getVersion();
    // With a catalog the lint also flags reserved words used as table/column names (rule needs the real names).
    publish(lintSql(getText(), getCatalog?.() ?? null).map((d) => ({ ...d, version })));
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(run, delay); };
  schedule();
  return { schedule, dispose() { clearTimeout(timer); } };
}

/* ───────────────────────────── signature help ───────────────────────────── */

/** Escape hides the signature tooltip for the call whose `(` is at this offset, until the caret leaves that call. */
const dismissSignature = StateEffect.define<number>();

interface SignatureState {
  tooltip: Tooltip | null;
  sig: SignatureInfo | null;
  /** The `(` offset of a call the learner dismissed with Escape, or null. */
  dismissed: number | null;
}

function signatureState(state: EditorState, dismissed: number | null, prev: SignatureState | null): SignatureState {
  const sel = state.selection.main;
  const text = state.doc.toString();
  const sig = sel.empty && text.length <= 100_000 ? signatureAt(text, sel.head) : null;
  const keep = sig && dismissed === sig.open ? dismissed : null;
  if (!sig || keep !== null) return { tooltip: null, sig, dismissed: keep };
  // Same call, same active argument, same caret line: keep the tooltip object so CodeMirror does not rebuild its DOM.
  if (prev?.tooltip && prev.sig && prev.sig.open === sig.open && prev.sig.activeParameter === sig.activeParameter && state.doc.lineAt(prev.tooltip.pos).number === state.doc.lineAt(sel.head).number) {
    return { tooltip: prev.tooltip, sig, dismissed: null };
  }
  return { tooltip: { pos: sel.head, above: true, strictSide: false, arrow: false, create: () => ({ dom: renderSignature(sig) }) }, sig, dismissed: null };
}

/** `NAME(a, b)` with the active argument emphasised, then the one-line doc and the Escape hint. Text nodes only (no HTML). */
export function renderSignature(sig: SignatureInfo): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "cm-df-hover cm-df-signature";
  dom.setAttribute("role", "tooltip");
  dom.setAttribute("aria-label", `Signature help: ${sig.label}`);
  const head = document.createElement("div");
  head.className = "cm-df-hover-line cm-df-sig-label";
  let at = 0;
  sig.params.forEach((p, i) => {
    if (p.start > at) head.appendChild(document.createTextNode(sig.label.slice(at, p.start)));
    const span = document.createElement("span");
    span.textContent = p.label;
    span.className = i === sig.activeParameter ? "cm-df-sig-param cm-df-sig-active" : "cm-df-sig-param";
    head.appendChild(span);
    at = p.end;
  });
  if (at < sig.label.length) head.appendChild(document.createTextNode(sig.label.slice(at)));
  dom.appendChild(head);
  const doc = document.createElement("div");
  doc.className = "cm-df-hover-line";
  doc.textContent = sig.doc;
  dom.appendChild(doc);
  const hint = document.createElement("div");
  hint.className = "cm-df-hover-line cm-df-sig-hint";
  hint.textContent = "Esc to close";
  dom.appendChild(hint);
  return dom;
}

/**
 * Signature help as a caret tooltip (no new dependency): shown while the caret is inside a built-in function call's parentheses,
 * with the active argument emphasised. Follows the caret, not the mouse, so it works on touch and keyboard; Escape dismisses it
 * for that call (the completion list, when open, takes Escape first).
 */
export function sqlSignatureHelp(): Extension[] {
  const field = StateField.define<SignatureState>({
    create: (state) => signatureState(state, null, null),
    update(value, tr) {
      let dismissed = value.dismissed;
      for (const e of tr.effects) if (e.is(dismissSignature)) dismissed = e.value;
      if (!tr.docChanged && !tr.selection && dismissed === value.dismissed) return value;
      if (tr.docChanged && dismissed !== null) dismissed = tr.changes.mapPos(dismissed);
      return signatureState(tr.state, dismissed, value);
    },
    provide: (f) => showTooltip.from(f, (v) => v.tooltip),
  });
  const escape = keymap.of([{
    key: "Escape",
    run(view) {
      const v = view.state.field(field, false);
      if (!v?.tooltip || !v.sig) return false;
      view.dispatch({ effects: dismissSignature.of(v.sig.open) });
      return true;
    },
  }]);
  const theme = EditorView.baseTheme({
    ".cm-df-sig-label": { fontWeight: "400" },
    ".cm-df-sig-active": { fontWeight: "700", textDecoration: "underline", textUnderlineOffset: "3px" },
    ".cm-df-sig-hint": { fontSize: "11px" },
  });
  return [field, escape, theme];
}

/**
 * Extra SQL editor extensions (workstream E1, docs/editor-debug/briefs/E1_SQL_INTEL.md): signature help. The richer hover
 * (CTE previews, function docs, keyword explanations) comes through `sqlHover`, which shares hover.ts with Monaco. Wired by
 * CmEditor.tsx so E1 never edits it.
 */
export function sqlExtras(_getCatalog: () => EditorCatalog | null): Extension[] {
  return sqlSignatureHelp();
}
