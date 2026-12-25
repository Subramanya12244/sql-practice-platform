/**
 * SQL editor shortcuts (decision S15). They are bound as Monaco editor commands (and on the fallback textarea), so they act only
 * while the editor has focus: never from the page, a comment box or any other text input. The toolbar buttons are unchanged.
 */
export interface ShortcutInfo { keys: string; action: string }

export const SQL_SHORTCUTS: ShortcutInfo[] = [
  { keys: "Ctrl/⌘+Enter", action: "Run all" },
  { keys: "Ctrl/⌘+Shift+Enter", action: "Run selection" },
  { keys: "Shift+Alt+F", action: "Format" },
  { keys: "Ctrl/⌘+/", action: "Comment or uncomment lines" },
  { keys: "Ctrl+Space", action: "Suggestions" },
  { keys: "Ctrl+M (macOS: Ctrl+Shift+M)", action: "Tab moves focus out of the editor (toggle)" },
];

export const RUN_SHORTCUT_HINT = "⌘/Ctrl+Enter run all · ⌘/Ctrl+Shift+Enter selection · Shift+Alt+F format · Ctrl+M (Mac: Ctrl+Shift+M) tab leaves editor";

/** What a key press in the editor (or its fallback textarea) asks for. Only ever called from the editor's own key handling. */
export function shortcutFor(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): "run-all" | "run-selection" | "format" | null {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === "Enter") return e.shiftKey ? "run-selection" : "run-all";
  if (e.shiftKey && e.altKey && (e.key === "F" || e.key === "f" || e.key === "Ï")) return "format";
  return null;
}
