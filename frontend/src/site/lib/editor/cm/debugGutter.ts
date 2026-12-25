/**
 * Debug Studio glue for CodeMirror (docs/editor-debug/ARCHITECTURE.md §Editor API): the breakpoint gutter, the execution line and
 * the inspected range. Same class names as the Monaco adapter (lib/editor/monacoApi.ts), same styles (debugStyles.ts).
 *
 * Nothing here is installed until a debug method is first called: CmEditor keeps a Compartment and reconfigures it with
 * `debugExtension(...)`, so an editor that never debugs has no extra gutter and no extra state.
 *
 * Breakpoints and highlights are stored as positions, so they follow edits until the caller sets them again.
 */
import { RangeSet, RangeValue, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter, type BlockInfo, type DecorationSet } from "@codemirror/view";
import type { GutterMarkKind } from "../api";
import { GUTTER_LABEL } from "./debugStyles";

/* ───────────────────────────── breakpoints ───────────────────────────── */

class MarkValue extends RangeValue {
  constructor(readonly kind: GutterMarkKind) { super(); }
  eq(other: RangeValue) { return other instanceof MarkValue && other.kind === this.kind; }
}

export const setGutterMarksEffect = StateEffect.define<{ line: number; kind: GutterMarkKind }[]>();

/** Breakpoint kinds by line start position, mapped through edits. */
export const gutterMarksField = StateField.define<RangeSet<MarkValue>>({
  create: () => RangeSet.empty,
  update(value, tr) {
    let next = tr.docChanged ? value.map(tr.changes) : value;
    for (const e of tr.effects) {
      if (!e.is(setGutterMarksEffect)) continue;
      const doc = tr.state.doc;
      const seen = new Set<number>();
      const ranges = e.value
        .filter((m) => Number.isInteger(m.line) && m.line >= 1 && m.line <= doc.lines && !seen.has(m.line) && seen.add(m.line))
        .sort((a, b) => a.line - b.line)
        .map((m) => new MarkValue(m.kind).range(doc.line(m.line).from));
      next = RangeSet.of(ranges);
    }
    return next;
  },
});

/** One gutter cell: the breakpoint glyph, the execution arrow, or both. The title names the current line number. */
class DebugMarker extends GutterMarker {
  constructor(readonly kind: GutterMarkKind | null, readonly exec: boolean, readonly line: number) { super(); }
  eq(other: GutterMarker) { return other instanceof DebugMarker && other.kind === this.kind && other.exec === this.exec && other.line === this.line; }
  toDOM() {
    const el = document.createElement("span");
    const cls: string[] = [];
    if (this.kind) cls.push("cm-df-bp", `cm-df-bp--${this.kind}`);
    if (this.exec) cls.push("cm-df-exec-glyph");
    el.className = cls.join(" ");
    el.dataset.line = String(this.line);
    if (this.kind) el.title = `${GUTTER_LABEL[this.kind]} on line ${this.line}`;
    return el;
  }
}

/* ───────────────────────────── execution line + inspect range ───────────────────────────── */

export type ExecKind = "current" | "exception";
export const setExecLineEffect = StateEffect.define<{ line: number; kind: ExecKind } | null>();
export const setInspectRangeEffect = StateEffect.define<{ from: number; to: number } | null>();

/** The highlighted execution line (a line decoration), mapped through edits. */
export const execLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = tr.docChanged ? value.map(tr.changes) : value;
    for (const e of tr.effects) {
      if (!e.is(setExecLineEffect)) continue;
      const v = e.value;
      if (!v || !Number.isInteger(v.line) || v.line < 1 || v.line > tr.state.doc.lines) { next = Decoration.none; continue; }
      const cls = v.kind === "exception" ? "df-exec-line df-exec-line--exception" : "df-exec-line";
      next = Decoration.set([Decoration.line({ class: cls }).range(tr.state.doc.line(v.line).from)]);
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** The highlighted source fragment (a mark decoration), mapped through edits. */
export const inspectRangeField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = tr.docChanged ? value.map(tr.changes) : value;
    for (const e of tr.effects) {
      if (!e.is(setInspectRangeEffect)) continue;
      const len = tr.state.doc.length;
      const from = e.value ? Math.max(0, Math.min(e.value.from, len)) : 0;
      const to = e.value ? Math.max(from, Math.min(e.value.to, len)) : 0;
      next = e.value && to > from ? Decoration.set([Decoration.mark({ class: "df-inspect-range" }).range(from, to)]) : Decoration.none;
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/* ───────────────────────────── the extension ───────────────────────────── */

export interface DebugExtensionOptions {
  /** Draw the breakpoint gutter (set once breakpoints are used; highlights alone do not add a gutter). */
  gutter: boolean;
  /** Called with the 1-based line when the learner clicks or taps a gutter cell. */
  onToggle: (line: number) => void;
  /** Coarse pointer: make the tap target at least 24 px wide. */
  coarse?: boolean;
}

/** A tap fires pointerdown and then a compatibility mousedown; this window drops the second one so a tap toggles once. */
const TOUCH_DEDUPE_MS = 800;

/** The fields always, plus the breakpoint gutter when `gutter` is set. Install through a Compartment (CmEditor). */
export function debugExtension(opts: DebugExtensionOptions): Extension {
  const fields: Extension[] = [gutterMarksField, execLineField, inspectRangeField];
  if (!opts.gutter) return fields;
  let lastTouch = 0;
  const lineOf = (view: EditorView, block: BlockInfo) => view.state.doc.lineAt(block.from).number;
  const width = opts.coarse ? "24px" : "16px";
  return [
    fields,
    gutter({
      class: "cm-df-bp-gutter",
      lineMarker(view, block) {
        const line = view.state.doc.lineAt(block.from);
        let kind: GutterMarkKind | null = null;
        view.state.field(gutterMarksField).between(line.from, line.from, (from, _to, v) => { if (from === line.from) kind = v.kind; });
        let exec = false;
        view.state.field(execLineField).between(line.from, line.from, (from) => { if (from === line.from) exec = true; });
        return kind || exec ? new DebugMarker(kind, exec, line.number) : null;
      },
      lineMarkerChange: (u) => u.docChanged || u.transactions.some((tr) => tr.effects.some((e) => e.is(setGutterMarksEffect) || e.is(setExecLineEffect))),
      initialSpacer: () => new DebugMarker(null, false, 0),
      domEventHandlers: {
        pointerdown(view, block, event) {
          const e = event as PointerEvent;
          if (!e.pointerType || e.pointerType === "mouse") return false;
          lastTouch = Date.now();
          opts.onToggle(lineOf(view, block));
          return true;
        },
        mousedown(view, block, event) {
          if (Date.now() - lastTouch < TOUCH_DEDUPE_MS) return true;
          if ((event as MouseEvent).button > 0) return false;
          event.preventDefault();
          opts.onToggle(lineOf(view, block));
          return true;
        },
      },
    }),
    EditorView.theme({
      ".cm-df-bp-gutter .cm-gutterElement": { minWidth: width, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" },
    }),
  ];
}
