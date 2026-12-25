/**
 * `EditorApi` for a mounted Monaco editor. Glue only: it receives the editor and the Monaco namespace from the caller's onMount,
 * so importing it never loads Monaco.
 *
 * The Debug Studio methods mirror the CodeMirror adapter (cm/CmEditor.tsx + cm/debugGutter.ts): same class names, same styles
 * (cm/debugStyles.ts, a pure string module), same version and stale-edit rules. Nothing changes on screen until a debug method is
 * called: the glyph margin is turned on by the first `setGutterMarks` / `onGutterToggle`.
 */
import type * as Monaco from "monaco-editor";
import { clampDiagnostic, type EditorApi, type EditorDiagnostic, type OwnedDiagnostic, type QuickFix } from "./api";
import { GUTTER_LABEL, ensureDebugStyles } from "./cm/debugStyles";

const SEVERITY = { error: 8, warning: 4, info: 2 } as const; // monaco.MarkerSeverity
const fromSeverity = (n: number): EditorDiagnostic["severity"] => (n >= 8 ? "error" : n >= 4 ? "warning" : "info");

type MonacoNs = typeof Monaco;
type Model = Monaco.editor.ITextModel;

/* ───────────────────────────── diagnostics + quick fixes ───────────────────────────── */

/**
 * The latest diagnostics that carry quick fixes, per model and owner, each stamped with the model version its offsets refer to.
 * Monaco markers cannot hold the fixes themselves, so the code-action provider reads them here.
 */
const fixStore = new WeakMap<Model, Map<string, EditorDiagnostic[]>>();
/** Code-action providers registered, per Monaco namespace: language ids. */
const fixProviders = new WeakMap<object, Set<string>>();
let confirmCommand: string | null = null;

const rangeOf = (monaco: MonacoNs, m: Model, from: number, to: number) => {
  const a = m.getPositionAt(from);
  const b = m.getPositionAt(to);
  return new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column);
};

/** Offset edits → Monaco edit operations, sorted; null when two edits overlap. */
function toOperations(monaco: MonacoNs, m: Model, edits: QuickFix["edits"]): Monaco.editor.IIdentifiedSingleEditOperation[] | null {
  const len = m.getValueLength();
  const clamped = edits.map((e) => { const from = Math.max(0, Math.min(e.from, len)); return { from, to: Math.max(from, Math.min(e.to, len)), text: e.text }; })
    .sort((x, y) => x.from - y.from);
  for (let i = 1; i < clamped.length; i++) if (clamped[i].from < clamped[i - 1].to) return null;
  return clamped.map((e) => ({ range: rangeOf(monaco, m, e.from, e.to), text: e.text, forceMoveMarkers: true }));
}

/**
 * Register the quick-fix code-action provider for `languageId` once per Monaco namespace. A fix is offered only while the model is
 * still at the version its diagnostic was computed for; applying it is the learner's choice (lightbulb / Ctrl+.), one undo step.
 */
export function registerQuickFixes(monaco: MonacoNs, languageId: string): void {
  let langs = fixProviders.get(monaco);
  if (!langs) fixProviders.set(monaco, (langs = new Set()));
  if (langs.has(languageId)) return;
  langs.add(languageId);
  // `confirm: true` fixes ask first, so they run as a command instead of a plain edit.
  confirmCommand ??= monaco.editor.registerCommand("dataforge-apply-confirmed-fix", (_accessor, model: Model, version: number, fix: QuickFix) => {
    if (model.isDisposed() || model.getVersionId() !== version) return;
    if (typeof window !== "undefined" && !window.confirm(`${fix.title}?`)) return;
    const ops = toOperations(monaco, model, fix.edits);
    if (!ops) return;
    model.pushStackElement();
    model.pushEditOperations(null, ops, () => null);
    model.pushStackElement();
  }) ? "dataforge-apply-confirmed-fix" : null;
  monaco.languages.registerCodeActionProvider(languageId, {
    provideCodeActions(model, range) {
      const owners = fixStore.get(model);
      const version = model.getVersionId();
      const actions: Monaco.languages.CodeAction[] = [];
      for (const [owner, list] of owners ?? []) {
        for (const d of list) {
          if (!d.fixes?.length || d.version !== version) continue;
          const dr = rangeOf(monaco, model, d.from, d.to);
          if (!monaco.Range.areIntersectingOrTouching(dr, range)) continue;
          const marker = monaco.editor.getModelMarkers({ owner, resource: model.uri }).find((k) => k.startLineNumber === dr.startLineNumber && k.startColumn === dr.startColumn);
          for (const fix of d.fixes) {
            const ops = toOperations(monaco, model, fix.edits);
            if (!ops) continue;
            const base = { title: fix.title, kind: "quickfix", diagnostics: marker ? [marker] : undefined, isPreferred: d.fixes.length === 1 && !fix.confirm };
            if (fix.confirm) {
              if (confirmCommand) actions.push({ ...base, command: { id: confirmCommand, title: fix.title, arguments: [model, version, fix] } });
            } else {
              actions.push({ ...base, edit: { edits: ops.map((op) => ({ resource: model.uri, versionId: version, textEdit: { range: op.range, text: op.text ?? "" } })) } });
            }
          }
        }
      }
      return { actions, dispose() {} };
    },
  });
}

/**
 * Publish one owner's diagnostics as Monaco markers: `code` → marker code, `explanation` on a new line of the message, `related` →
 * related information in the same model. Fixes are kept for the code-action provider (registered on first use).
 */
export function publishMonacoDiagnostics(monaco: MonacoNs, m: Model, owner: string, list: EditorDiagnostic[]): void {
  const len = m.getValueLength();
  const version = m.getVersionId();
  let byOwner = published.get(m);
  if (!byOwner) published.set(m, (byOwner = new Map()));
  if (list.length) byOwner.set(owner, list.map((d) => (d.version === undefined ? { ...d, version } : d)));
  else byOwner.delete(owner);
  monaco.editor.setModelMarkers(m, owner, list.map((raw) => {
    const d = clampDiagnostic(raw, len);
    const r = rangeOf(monaco, m, d.from, d.to);
    const marker: Monaco.editor.IMarkerData = {
      severity: SEVERITY[d.severity],
      message: d.explanation ? `${d.message}\n${d.explanation}` : d.message,
      source: d.source,
      startLineNumber: r.startLineNumber, startColumn: r.startColumn, endLineNumber: r.endLineNumber, endColumn: r.endColumn,
    };
    if (d.code) marker.code = d.code;
    if (d.related?.length) {
      marker.relatedInformation = d.related.map((x) => {
        const rr = rangeOf(monaco, m, Math.max(0, Math.min(x.from, len)), Math.max(0, Math.min(Math.max(x.from, x.to), len)));
        return { resource: m.uri, message: x.message, startLineNumber: rr.startLineNumber, startColumn: rr.startColumn, endLineNumber: rr.endLineNumber, endColumn: rr.endColumn };
      });
    }
    return marker;
  }));
  const withFixes = list.filter((d) => d.fixes?.length).map((d) => (d.version === undefined ? { ...d, version } : d));
  let owners = fixStore.get(m);
  if (withFixes.length) {
    if (!owners) fixStore.set(m, (owners = new Map()));
    owners.set(owner, withFixes);
    registerQuickFixes(monaco, m.getLanguageId());
  } else owners?.delete(owner);
}

/**
 * Everything published through `publishMonacoDiagnostics`, per model and owner, so `getDiagnostics()` returns the same fields as the
 * CodeMirror adapter (explanation, related, fixes, version) instead of only what a Monaco marker can hold. Ranges still come from the
 * live markers (Monaco moves them with edits); the stored record supplies the rest.
 */
const published = new WeakMap<Model, Map<string, EditorDiagnostic[]>>();

/** The text a marker shows for a diagnostic (message, then the explanation on its own line). */
const markerText = (d: EditorDiagnostic) => (d.explanation ? `${d.message}\n${d.explanation}` : d.message);

/**
 * Hover text per model, registered by the language glue that owns hover (SQL: lib/sqlEditor/attach.ts), so `api.hoverText` answers
 * like the CodeMirror adapter without this module importing a language service.
 */
const hoverHooks = new WeakMap<Model, (offset: number) => string | null>();
export function setMonacoHoverText(m: Model, fn: ((offset: number) => string | null) | null): void {
  if (fn) hoverHooks.set(m, fn);
  else hoverHooks.delete(m);
}

/* ───────────────────────────── the adapter ───────────────────────────── */

export function createMonacoApi(editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco, language: "sql" | "python"): EditorApi {
  const model = () => editor.getModel();

  // Debug Studio state, created on first use so an editor that never debugs is untouched.
  let glyphOn = false;
  const glyphMargin = () => {
    ensureDebugStyles();
    if (!glyphOn) { glyphOn = true; editor.updateOptions({ glyphMargin: true }); }
  };
  let bpDecos: Monaco.editor.IEditorDecorationsCollection | null = null;
  let execDecos: Monaco.editor.IEditorDecorationsCollection | null = null;
  let inspectDecos: Monaco.editor.IEditorDecorationsCollection | null = null;
  const toggles = new Set<(line: number) => void>();
  let mouseSub: Monaco.IDisposable | null = null;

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
      if (m) publishMonacoDiagnostics(monaco, m, owner, list);
    },
    getDiagnostics(): OwnedDiagnostic[] {
      const m = model();
      if (!m) return [];
      const stored = published.get(m);
      return monaco.editor.getModelMarkers({ resource: m.uri }).map((k): OwnedDiagnostic => {
        const code = k.code ? (typeof k.code === "string" ? k.code : k.code.value) : undefined;
        const from = m.getOffsetAt({ lineNumber: k.startLineNumber, column: k.startColumn });
        const to = m.getOffsetAt({ lineNumber: k.endLineNumber, column: k.endColumn });
        const rec = stored?.get(k.owner)?.find((d) => markerText(d) === k.message && (d.code ?? undefined) === code);
        if (rec) return { ...rec, owner: k.owner, from, to, severity: fromSeverity(k.severity) };
        return { owner: k.owner, from, to, severity: fromSeverity(k.severity), message: k.message, source: k.source, ...(code ? { code } : {}) };
      });
    },
    hoverText(offset) {
      const m = model();
      const fn = m ? hoverHooks.get(m) : undefined;
      return fn ? fn(offset) : null;
    },
    completionLabels() {
      const root = editor.getDomNode();
      return [...(root?.querySelectorAll(".suggest-widget.visible .monaco-list-row .label-name") ?? [])].map((e) => e.textContent ?? "");
    },

    getVersion: () => model()?.getVersionId() ?? 0,
    setGutterMarks(marks) {
      const m = model();
      if (!m) return;
      glyphMargin();
      bpDecos ??= editor.createDecorationsCollection();
      const lines = m.getLineCount();
      const seen = new Set<number>();
      bpDecos.set(marks.filter((k) => Number.isInteger(k.line) && k.line >= 1 && k.line <= lines && !seen.has(k.line) && seen.add(k.line)).map((k) => ({
        range: new monaco.Range(k.line, 1, k.line, 1),
        options: {
          glyphMarginClassName: `df-bp-glyph df-bp-glyph--${k.kind}`,
          glyphMarginHoverMessage: { value: `${GUTTER_LABEL[k.kind]} on line ${k.line}` },
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      })));
    },
    onGutterToggle(fn) {
      glyphMargin();
      toggles.add(fn);
      mouseSub ??= editor.onMouseDown((e) => {
        const t = e.target;
        const T = monaco.editor.MouseTargetType;
        if (t.type !== T.GUTTER_GLYPH_MARGIN && t.type !== T.GUTTER_LINE_NUMBERS) return;
        const line = t.position?.lineNumber;
        if (line) for (const f of [...toggles]) f(line);
      });
      return () => { toggles.delete(fn); };
    },
    caretLine: () => editor.getPosition()?.lineNumber ?? 1,
    setExecutionLine(line, kind = "current") {
      const m = model();
      if (!m) return;
      ensureDebugStyles();
      execDecos ??= editor.createDecorationsCollection();
      if (line === null || !Number.isInteger(line) || line < 1 || line > m.getLineCount()) { execDecos.clear(); return; }
      execDecos.set([{
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: kind === "exception" ? "df-exec-line df-exec-line--exception" : "df-exec-line", glyphMarginClassName: "df-exec-glyph" },
      }]);
      editor.revealLineInCenterIfOutsideViewport(line);
    },
    setInspectRange(range) {
      const m = model();
      if (!m) return;
      ensureDebugStyles();
      inspectDecos ??= editor.createDecorationsCollection();
      const len = m.getValueLength();
      const from = range ? Math.max(0, Math.min(range.from, len)) : 0;
      const to = range ? Math.max(from, Math.min(range.to, len)) : 0;
      if (!range || to <= from) { inspectDecos.clear(); return; }
      const r = rangeOf(monaco, m, from, to);
      inspectDecos.set([{ range: r, options: { inlineClassName: "df-inspect-range" } }]);
      editor.revealRangeInCenterIfOutsideViewport(r);
    },
    revealRange(from, to) {
      const m = model();
      if (!m) return;
      const len = m.getValueLength();
      const a = Math.max(0, Math.min(from, len));
      const r = rangeOf(monaco, m, a, Math.max(a, Math.min(to, len)));
      editor.setSelection(r);
      editor.revealRangeInCenterIfOutsideViewport(r);
    },
    applyEdits(edits, version) {
      const m = model();
      if (!m) return false;
      if (version !== undefined && version !== m.getVersionId()) return false;
      if (editor.getOption(monaco.editor.EditorOption.readOnly)) return false;
      const ops = toOperations(monaco, m, edits);
      if (!ops) return false;
      if (!ops.length) return true;
      // Undo stops on both sides: one Ctrl/Cmd+Z undoes exactly this change.
      editor.pushUndoStop();
      editor.executeEdits("quickfix", ops);
      editor.pushUndoStop();
      return true;
    },
  };
}
