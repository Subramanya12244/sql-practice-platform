/**
 * The DataForge editor shortcuts for CodeMirror, mirroring Monaco's (lib/sqlEditor/shortcuts.ts, decision S15): they are editor
 * key bindings, so they act only while the editor has focus. Installed with `Prec.highest` so Run wins over any default binding.
 */
import { EditorView, type Command, type KeyBinding } from "@codemirror/view";
import { toggleComment, toggleTabFocusMode } from "@codemirror/commands";
import { startCompletion } from "@codemirror/autocomplete";
import { shortcutFor } from "../../sqlEditor/shortcuts";

export interface ShortcutHandlers {
  runAll?: () => void;
  runSelection?: () => void;
  format?: () => void;
}

const call = (fn: (() => void) | undefined): Command => () => {
  if (!fn) return false;
  fn();
  return true;
};

/** Key → action. Handlers are read at key time through `get`, so a re-render never rebuilds the editor. */
export function dfKeyBindings(get: () => ShortcutHandlers): KeyBinding[] {
  return [
    { key: "Mod-Enter", run: (v) => call(get().runAll)(v), preventDefault: true },
    { key: "Shift-Mod-Enter", run: (v) => call(get().runSelection)(v), preventDefault: true },
    { key: "Shift-Alt-f", run: (v) => call(get().format)(v), preventDefault: true },
    { key: "Shift-Mod-f", run: (v) => call(get().format)(v), preventDefault: true },
    { key: "Mod-/", run: toggleComment, preventDefault: true },
    // Tab-focus mode (Tab then moves focus out of the editor). Monaco binds Ctrl+M on Windows/Linux and Ctrl+Shift+M on macOS
    // (toggleTabFocusMode: mac primary WinCtrl+Shift+M); bind both here so either engine answers to the same keys.
    { key: "Ctrl-m", run: toggleTabFocusMode, preventDefault: true },
    { mac: "Ctrl-Shift-m", run: toggleTabFocusMode, preventDefault: true },
    { key: "Ctrl-Space", run: startCompletion },
  ];
}

/**
 * Shift+Alt+F on macOS arrives as the character "Ï", which a key binding name cannot always match. The same check the fallback
 * textarea uses (`shortcutFor`) catches it; installed at `Prec.highest` before the keymap.
 */
export function formatKeyHandler(get: () => ShortcutHandlers) {
  return EditorView.domEventHandlers({
    keydown(event) {
      const fn = get().format;
      if (!fn || shortcutFor(event) !== "format") return false;
      event.preventDefault();
      fn();
      return true;
    },
  });
}
