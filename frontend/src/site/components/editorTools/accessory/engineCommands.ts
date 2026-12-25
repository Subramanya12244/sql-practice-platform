/**
 * Undo / redo for the touch accessory bar. `EditorApi` has no history methods yet (requested in the E9 report: optional `undo?()` /
 * `redo?()`), so this uses them when an adapter provides them and otherwise reaches the engine from the focused editor element:
 *  - CodeMirror: `EditorView.findFromDOM` + the history commands. Both modules are already loaded on a CodeMirror page (CmEditor
 *    imports them), so the dynamic import only resolves the shared chunk; it never pulls CodeMirror into a Monaco page.
 *  - Monaco (desktop; the bar is for touch, so this is a fallback): the platform undo/redo key sent to Monaco's input element.
 */
import type { EditorApi } from "../../../lib/editor/api";

type HistoryApi = EditorApi & { undo?: () => void; redo?: () => void };

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** Run undo or redo in the editor behind `api`. Resolves true when a command ran. Focus ends in the editor. */
export async function runHistory(api: EditorApi, which: "undo" | "redo"): Promise<boolean> {
  const h = api as HistoryApi;
  const direct = which === "undo" ? h.undo : h.redo;
  if (typeof direct === "function") {
    direct.call(api);
    return true;
  }
  api.focus();
  const active = typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null);
  if (!active) return false;
  if (api.engine === "codemirror") {
    const root = active.closest(".cm-editor") as HTMLElement | null;
    if (!root) return false;
    const [{ EditorView }, commands] = await Promise.all([import("@codemirror/view"), import("@codemirror/commands")]);
    const view = EditorView.findFromDOM(root);
    if (!view) return false;
    return which === "undo" ? commands.undo(view) : commands.redo(view);
  }
  // Monaco: its keybinding service reads keydown events on the focused textarea.
  const mac = isMac();
  const redoKey = which === "redo";
  const init: KeyboardEventInit = {
    key: redoKey && !mac ? "y" : "z",
    code: redoKey && !mac ? "KeyY" : "KeyZ",
    ctrlKey: !mac,
    metaKey: mac,
    shiftKey: redoKey && mac,
    bubbles: true,
    cancelable: true,
  };
  // keyCode is a legacy field Monaco still maps from; it is not in the init dictionary's type, so set it on the event.
  const ev = new KeyboardEvent("keydown", init);
  Object.defineProperty(ev, "keyCode", { get: () => (init.key === "y" ? 89 : 90) });
  active.dispatchEvent(ev);
  return true;
}
