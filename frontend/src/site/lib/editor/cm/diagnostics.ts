/**
 * Owner-keyed diagnostics for CodeMirror (the `EditorApi.setDiagnostics` contract, lib/editor/api.ts). One state field holds
 * owner → list; positions follow edits, and the engine owner (`df-engine`) is dropped on the first edit after a run because its
 * position no longer refers to the text (same rule as Monaco). Drawn as wavy underlines with the message on hover.
 */
import { StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, type DecorationSet } from "@codemirror/view";
import { clampDiagnostic, type EditorDiagnostic, type OwnedDiagnostic } from "../api";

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

const diagnosticHover = hoverTooltip((view, pos) => {
  const hits = readDiagnostics(view.state).filter((d) => d.from <= pos && pos <= d.to);
  if (!hits.length) return null;
  return {
    pos: Math.min(...hits.map((d) => d.from)),
    end: Math.max(...hits.map((d) => d.to)),
    above: true,
    create() {
      const dom = document.createElement("div");
      for (const d of hits) {
        const row = document.createElement("div");
        row.className = `cm-df-diag-msg cm-df-diag-msg-${d.severity}`;
        row.textContent = d.source ? `${d.message} (${d.source})` : d.message;
        dom.appendChild(row);
      }
      return { dom };
    },
  };
});

export const diagnosticsExtension: Extension = [diagnosticsField, diagnosticHover];
