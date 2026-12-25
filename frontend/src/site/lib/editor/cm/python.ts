/**
 * Python intelligence for CodeMirror (workstream E3, lib/pyIntel): completion (names in scope at the caret, keywords,
 * built-ins with signatures, stdlib modules, pandas / NumPy members after a known alias or DataFrame, DataFrame columns from
 * the last run), signature help while the caret is inside a call, and hover facts. Monaco gets the same facts in CodeEditor.tsx.
 */
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { Prec, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap, showTooltip, type Tooltip } from "@codemirror/view";
import { analyze, type Analysis } from "../../pyIntel/scope";
import { MAX_INTEL_CHARS, pyCompletionsAt, type PyCompletion, type PyItemKind } from "../../pyIntel/complete";
import { pySignatureAt, type PySignature } from "../../pyIntel/signature";
import { pyHoverAt, type PyHover } from "../../pyIntel/hover";
import { getRuntimeColumns } from "../../pyIntel/runtimeColumns";

const CM_TYPE: Record<PyItemKind, string> = {
  keyword: "keyword", function: "function", method: "method", property: "property", module: "namespace",
  variable: "variable", class: "class", parameter: "variable", column: "property",
};

/** One analysis per text: completion, signature help and hover on the same keystroke share it. */
let memo: { src: string; a: Analysis } | null = null;
function analysisOf(src: string): Analysis {
  if (memo?.src !== src) memo = { src, a: analyze(src) };
  return memo.a;
}

function toCm(item: PyCompletion): Completion {
  return { label: item.label, type: CM_TYPE[item.kind], detail: item.detail, info: item.doc, apply: item.insert, boost: 10 - item.rank * 5 };
}

/**
 * Suggestions at `pos` in `src` (default: the end of `src` + `lineBefore`, the older call shape). Kept for callers and tests
 * that only have the text before the caret.
 */
export function pythonOptions(src: string, lineBefore: string, pos?: number): Completion[] {
  let text = src;
  let at = pos;
  if (at === undefined) {
    text = src && lineBefore && !src.endsWith("\n") ? `${src}\n${lineBefore}` : src + lineBefore;
    at = text.length;
  }
  const r = pyCompletionsAt(text, at, { runtime: getRuntimeColumns(), analysis: text.length <= MAX_INTEL_CHARS ? analysisOf(text) : undefined });
  return r ? r.items.map(toCm) : [];
}

export function pythonCompletionSource(ctx: CompletionContext): CompletionResult | null {
  const doc = ctx.state.doc.toString();
  if (doc.length > MAX_INTEL_CHARS) return null;
  const word = ctx.matchBefore(/[A-Za-z_]\w*/);
  const r = pyCompletionsAt(doc, ctx.pos, { runtime: getRuntimeColumns(), analysis: analysisOf(doc) });
  if (!r || !r.items.length) return null;
  // Plain names open on a typed word (or Ctrl-Space); members, columns and imports open right after `.`, `[`, `"` or `import `.
  if (r.context === "general" && !word && !ctx.explicit) return null;
  return { from: r.from, to: r.to, options: r.items.map(toCm), validFor: r.context === "column-string" ? /^[^"'\\]*$/ : /^\w*$/ };
}

/** Plain text with `backtick` spans as <code>; nothing else is interpreted (no HTML from the learner's names). */
function renderLines(lines: string[]): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "cm-df-hover";
  for (const line of lines) {
    const row = document.createElement("div");
    row.className = "cm-df-hover-line";
    line.split(/(`[^`]*`)/).forEach((part) => {
      if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
        const c = document.createElement("code");
        c.textContent = part.slice(1, -1);
        row.appendChild(c);
      } else if (part) row.appendChild(document.createTextNode(part));
    });
    dom.appendChild(row);
  }
  return dom;
}

/** The signature with the active parameter in bold and underlined (not colour alone), its doc line and where it comes from. */
function renderSignature(sig: PySignature): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "cm-py-sig";
  dom.setAttribute("role", "status");
  dom.setAttribute("aria-live", "polite");
  const label = document.createElement("div");
  label.className = "cm-py-sig-label";
  let at = 0;
  sig.params.forEach((p, k) => {
    if (p.start > at) label.appendChild(document.createTextNode(sig.label.slice(at, p.start)));
    const span = document.createElement(k === sig.active ? "strong" : "span");
    if (k === sig.active) span.className = "cm-py-sig-active";
    span.textContent = sig.label.slice(p.start, p.end);
    label.appendChild(span);
    at = p.end;
  });
  label.appendChild(document.createTextNode(sig.label.slice(at)));
  dom.appendChild(label);
  const meta = document.createElement("div");
  meta.className = "cm-py-sig-doc";
  meta.textContent = sig.doc ? `${sig.doc} (${sig.source})` : sig.source;
  dom.appendChild(meta);
  return dom;
}

function hoverAt(state: EditorState, pos: number): PyHover | null {
  const text = state.doc.toString();
  if (text.length > MAX_INTEL_CHARS) return null;
  return pyHoverAt(text, pos, { runtime: getRuntimeColumns(), analysis: analysisOf(text) });
}

const tooltipOf = (h: PyHover): Tooltip => ({ pos: h.from, end: h.to, above: true, create: () => ({ dom: renderLines(h.lines) }) });

/** Escape closes the signature for this call (until the caret leaves it); Ctrl-Shift-Space brings it back and shows the name's facts. */
const dismissSignature = StateEffect.define<number>();
const showInfoAt = StateEffect.define<number>();

interface TipState { sig: PySignature | null; sigTip: Tooltip | null; dismissed: number; info: Tooltip | null }
const NO_TIPS: TipState = { sig: null, sigTip: null, dismissed: -1, info: null };

const sameSignature = (a: PySignature | null, b: PySignature) => !!a && a.label === b.label && a.active === b.active && a.open === b.open;

const tipField = StateField.define<TipState>({
  create: () => NO_TIPS,
  update(v, tr) {
    let dismissed = v.dismissed;
    let info = v.info;
    let infoAt: number | null = null;
    for (const e of tr.effects) {
      if (e.is(dismissSignature)) { dismissed = e.value; info = null; }
      if (e.is(showInfoAt)) infoAt = e.value;
    }
    if (tr.docChanged) { dismissed = dismissed >= 0 ? tr.changes.mapPos(dismissed) : -1; info = null; }
    else if (tr.selection) info = null;
    if (infoAt !== null) { const h = hoverAt(tr.state, infoAt); info = h ? tooltipOf(h) : null; }
    if (!tr.docChanged && !tr.selection && dismissed === v.dismissed && info === v.info) return v;
    const sel = tr.state.selection.main;
    const text = tr.state.doc.toString();
    const sig = sel.empty && text.length <= MAX_INTEL_CHARS ? pySignatureAt(text, sel.head, { runtime: getRuntimeColumns(), analysis: analysisOf(text) }) : null;
    if (!sig) return { sig: null, sigTip: null, dismissed: -1, info };
    if (sig.open === dismissed) return { sig, sigTip: null, dismissed, info };
    const sigTip: Tooltip = sameSignature(v.sig, sig) && v.sigTip ? v.sigTip : { pos: sig.open, above: true, create: () => ({ dom: renderSignature(sig) }) };
    return { sig, sigTip, dismissed: -1, info };
  },
  provide: (f) => showTooltip.computeN([f], (s) => {
    const v = s.field(f);
    return [v.sigTip, v.info].filter((t): t is Tooltip => !!t);
  }),
});

const tipKeys = Prec.high(keymap.of([
  {
    key: "Escape",
    run: (view) => {
      const v = view.state.field(tipField, false);
      if (!v || (!v.sigTip && !v.info)) return false;
      view.dispatch({ effects: dismissSignature.of(v.sigTip && v.sig ? v.sig.open : v.dismissed) });
      return true;
    },
  },
  {
    key: "Ctrl-Shift-Space",
    run: (view) => {
      view.dispatch({ effects: [dismissSignature.of(-1), showInfoAt.of(view.state.selection.main.head)] });
      return true;
    },
    preventDefault: true,
  },
]));

const tipTheme = EditorView.baseTheme({
  ".cm-py-sig": { padding: "4px 8px", maxWidth: "32em", whiteSpace: "pre-wrap" },
  ".cm-py-sig-active": { fontWeight: "700", textDecoration: "underline", textUnderlineOffset: "2px", color: "var(--cm-keyword, inherit)" },
  ".cm-py-sig-doc": { marginTop: "2px", fontSize: "12px", color: "var(--cm-gutter-active, inherit)", whiteSpace: "normal" },
});

const pyHover = hoverTooltip((view: EditorView, pos: number) => {
  const h = hoverAt(view.state, pos);
  return h ? tooltipOf(h) : null;
});

/**
 * Extra Python editor extensions (signature help, hover docs; workstream E3, docs/editor-debug/briefs/E3_PY_INTEL.md). Wired by
 * CmEditor.tsx so E3 never edits it.
 */
export function pythonExtras(): Extension[] {
  return [tipField, tipKeys, tipTheme, pyHover];
}
