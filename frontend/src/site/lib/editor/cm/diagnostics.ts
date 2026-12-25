/**
 * Owner-keyed diagnostics for CodeMirror (the `EditorApi.setDiagnostics` contract, lib/editor/api.ts). One state field holds
 * owner → list; positions follow edits, and the engine owner (`df-engine`) is dropped on the first edit after a run because its
 * position no longer refers to the text (same rule as Monaco). Drawn as wavy underlines with the message on hover; the hover also
 * shows the rule code, the plain-language explanation, related places and one button per quick fix (applied only when clicked).
 */
import { Facet, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, type DecorationSet } from "@codemirror/view";
import { clampDiagnostic, type EditorApi, type EditorDiagnostic, type OwnedDiagnostic, type QuickFix } from "../api";

export const ENGINE_OWNER = "df-engine";

export const setOwnerDiagnostics = StateEffect.define<{ owner: string; list: EditorDiagnostic[] }>();

type OwnerMap = ReadonlyMap<string, EditorDiagnostic[]>;

const RANK = { error: 0, warning: 1, info: 2 } as const;

function build(map: OwnerMap, length: number): DecorationSet {
  const ranges = [...map.values()].flat().map((d) => clampDiagnostic(d, length)).filter((d) => d.to > d.from)
    .sort((a, b) => a.from - b.from || RANK[a.severity] - RANK[b.severity]);
  return Decoration.set(ranges.map((d) => Decoration.mark({ class: `cm-df-diag cm-df-diag-${d.severity}` }).range(d.from, d.to)), true);
}

export const diagnosticsField = StateField.define<{ map: OwnerMap; deco: DecorationSet }>({
  create: () => ({ map: new Map(), deco: Decoration.none }),
  update(value, tr) {
    let map = value.map;
    let changed = false;
    if (tr.docChanged && map.size) {
      const next = new Map<string, EditorDiagnostic[]>();
      for (const [owner, list] of map) {
        if (owner === ENGINE_OWNER) continue;
        next.set(owner, list.map((d) => ({ ...d, from: tr.changes.mapPos(d.from, 1), to: tr.changes.mapPos(d.to, -1) })));
      }
      map = next;
      changed = true;
    }
    for (const e of tr.effects) {
      if (!e.is(setOwnerDiagnostics)) continue;
      const next = new Map(map);
      if (e.value.list.length) next.set(e.value.owner, e.value.list);
      else next.delete(e.value.owner);
      map = next;
      changed = true;
    }
    return changed ? { map, deco: build(map, tr.state.doc.length) } : value;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

export function readDiagnostics(state: EditorState): OwnedDiagnostic[] {
  const out: OwnedDiagnostic[] = [];
  const len = state.doc.length;
  for (const [owner, list] of state.field(diagnosticsField).map) for (const d of list) out.push({ owner, ...clampDiagnostic(d, len) });
  return out;
}

/**
 * How a quick-fix button applies its edits: CmEditor provides its `EditorApi.applyEdits`, so a fix goes through the same
 * version check (refused when the text changed since the diagnostic was computed) and lands as one undo step.
 */
export const applyFixFacet = Facet.define<NonNullable<EditorApi["applyEdits"]>, NonNullable<EditorApi["applyEdits"]> | null>({
  combine: (values) => values[0] ?? null,
});

/** One diagnostic's rows in the hover: message (+ code), explanation, related places, quick-fix buttons. Exported for tests. */
export function diagnosticRow(view: EditorView, d: OwnedDiagnostic): HTMLElement {
  const row = document.createElement("div");
  row.className = `cm-df-diag-msg cm-df-diag-msg-${d.severity}`;
  const head = document.createElement("div");
  const label = [d.source, d.code].filter(Boolean).join(" ");
  head.textContent = label ? `${d.message} (${label})` : d.message;
  row.appendChild(head);
  if (d.explanation) {
    const ex = document.createElement("div");
    ex.className = "cm-df-diag-explain";
    ex.textContent = d.explanation;
    row.appendChild(ex);
  }
  for (const r of d.related ?? []) {
    const rel = document.createElement("div");
    rel.className = "cm-df-diag-related";
    const line = view.state.doc.lineAt(Math.max(0, Math.min(r.from, view.state.doc.length))).number;
    rel.textContent = `Line ${line}: ${r.message}`;
    row.appendChild(rel);
  }
  const apply = view.state.facet(applyFixFacet);
  if (apply && d.fixes?.length) {
    const bar = document.createElement("div");
    bar.className = "cm-df-diag-fixes";
    for (const fix of d.fixes) bar.appendChild(fixButton(view, fix, d.version, apply, row));
    row.appendChild(bar);
  }
  return row;
}

function fixButton(view: EditorView, fix: QuickFix, version: number | undefined, apply: NonNullable<EditorApi["applyEdits"]>, row: HTMLElement): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cm-df-fix";
  btn.textContent = fix.title;
  // Keep the caret in the text: the click must not move focus out of the editor before the edit lands.
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  btn.addEventListener("click", () => {
    if (fix.confirm && typeof window !== "undefined" && !window.confirm(`${fix.title}?`)) return;
    if (apply(fix.edits, version)) { view.focus(); return; }
    let note = row.querySelector<HTMLElement>(".cm-df-diag-stale");
    if (!note) {
      note = document.createElement("div");
      note.className = "cm-df-diag-stale";
      note.setAttribute("role", "status");
      row.appendChild(note);
    }
    note.textContent = "The text changed since this check ran. Wait a moment for it to update, then try again.";
  });
  return btn;
}

const diagnosticHover = hoverTooltip((view, pos) => {
  const hits = readDiagnostics(view.state).filter((d) => d.from <= pos && pos <= d.to);
  if (!hits.length) return null;
  return {
    pos: Math.min(...hits.map((d) => d.from)),
    end: Math.max(...hits.map((d) => d.to)),
    above: true,
    create() {
      const dom = document.createElement("div");
      for (const d of hits) dom.appendChild(diagnosticRow(view, d));
      return { dom };
    },
  };
});

export const diagnosticsExtension: Extension = [diagnosticsField, diagnosticHover];
