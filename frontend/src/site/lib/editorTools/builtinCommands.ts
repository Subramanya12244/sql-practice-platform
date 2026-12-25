/**
 * The palette's built-in commands (docs/editor-debug/ARCHITECTURE.md §Workbench). Each workbench builds its own list from the page's
 * host actions (`ctx.actions`) and its own controls (`WorkbenchDeps`), so two editors on one page never share a closure. Feature
 * modules add more through `registerCommands` (lib/editorTools/types.ts); the palette merges both, built-ins first.
 *
 * Pure apart from `downloadText` and the engine preference: no React.
 */
import { setEnginePreference, type EnginePreference } from "../editor/engine";
import { downloadText, safeName } from "../workspace";
import { displayCombo, type PaletteBindingId } from "./shortcuts";
import type { EditorCommand, HostAction, ToolContext, ToolId } from "./types";

/** What the workbench lends its commands: its drawer, dialogs, theme and engine notice. */
export interface WorkbenchDeps {
  toggleTool(id: ToolId): void;
  openTool(id: ToolId): void;
  openShortcuts(): void;
  openSettings(): void;
  /** After the preference is saved: tell the learner it applies on the next editor load. */
  engineChanged(p: EnginePreference): void;
  /** Light/dark flip; null when the page has no theme context or a Theme Studio theme owns the mode. */
  toggleTheme: (() => void) | null;
  openThemeStudio(): void;
  bindings: Readonly<Record<PaletteBindingId, string>>;
}

/** Palette display order of the groups. */
export const GROUP_ORDER = ["Run", "Edit", "Navigate", "Debug", "View", "Settings"] as const;

const has = (a: HostAction) => (ctx: ToolContext) => typeof ctx.actions?.[a] === "function";
const call = (a: HostAction) => (ctx: ToolContext) => { ctx.actions?.[a]?.(); };

/** The file name an export downloads: the active Python file, or the document key for SQL. */
export function exportFileName(ctx: ToolContext): string {
  if (ctx.language === "python") {
    const f = ctx.activeFile && /\.\w+$/.test(ctx.activeFile) ? ctx.activeFile : `${ctx.activeFile || "code"}.py`;
    return f.split("/").pop() || "code.py";
  }
  return `${safeName(ctx.docKey.replace(/[:]/g, "-")) || "query"}.sql`;
}

/** Download the editor's text (Python multi-file: the active file only). */
export function exportCode(ctx: ToolContext) {
  const text = ctx.editorApi?.getValue() ?? ctx.source;
  const name = exportFileName(ctx);
  downloadText(name, text, name.endsWith(".py") ? "text/x-python" : "application/sql");
}

export function builtinCommands(deps: WorkbenchDeps): EditorCommand[] {
  const key = (id: PaletteBindingId) => displayCombo(deps.bindings[id] ?? "") || undefined;
  const engine = (p: EnginePreference, title: string, extra: string[]): EditorCommand => ({
    id: `engine.${p}`, title, group: "Settings", keywords: ["editor", "engine", "switch", ...extra],
    run: () => { setEnginePreference(p); deps.engineChanged(p); },
  });
  return [
    { id: "run.all", title: "Run", group: "Run", shortcut: "Ctrl/⌘+Enter", keywords: ["execute", "query", "script"], when: has("run"), run: call("run") },
    { id: "run.selection", title: "Run selection", group: "Run", shortcut: "Ctrl/⌘+Shift+Enter", keywords: ["execute", "highlighted"], when: has("runSelection"), run: call("runSelection") },
    { id: "run.submit", title: "Submit", group: "Run", keywords: ["check", "grade", "tests"], when: has("submit"), run: call("submit") },

    { id: "edit.format", title: "Format", group: "Edit", shortcut: "Shift+Alt+F", keywords: ["pretty", "indent", "beautify"], when: has("format"), run: call("format") },
    {
      id: "code.export", title: "Export code", group: "Edit", shortcut: key("code.export"), keywords: ["download", "save", "file"],
      run: (ctx) => { if (ctx.actions?.export) ctx.actions.export(); else exportCode(ctx); },
    },
    { id: "workspace.reset", title: "Reset workspace", group: "Edit", keywords: ["starter", "restore", "clear"], when: has("reset"), run: call("reset") },

    { id: "debug.toggle", title: "Debug: open or close the Debug Studio", group: "Debug", shortcut: key("debug.toggle"), keywords: ["inspect", "step", "breakpoint"], when: has("debug"), run: call("debug") },

    { id: "tool.schema", title: "Toggle schema", group: "View", shortcut: key("tool.schema"), keywords: ["tables", "columns"], when: (c) => c.language === "sql", run: () => deps.toggleTool("schema") },
    { id: "tool.history", title: "Toggle history", group: "View", shortcut: key("tool.history"), keywords: ["snapshots", "versions"], run: () => deps.toggleTool("history") },
    { id: "tool.tests", title: "Toggle tests", group: "View", shortcut: key("tool.tests"), keywords: ["checks", "cases"], run: () => deps.toggleTool("tests") },
    { id: "history.open", title: "Open history", group: "View", keywords: ["snapshots", "restore", "checkpoint"], run: () => deps.openTool("history") },
    { id: "results.toggle", title: "Toggle results", group: "View", shortcut: key("results.toggle"), keywords: ["output", "panel", "hide", "show"], when: has("toggleResults"), run: call("toggleResults") },

    { id: "theme.toggle", title: "Change theme: light or dark", group: "Settings", keywords: ["dark", "light", "mode", "colour", "color"], when: () => !!deps.toggleTheme, run: () => deps.toggleTheme?.() },
    { id: "theme.studio", title: "Open Theme Studio", group: "Settings", keywords: ["theme", "font", "size", "colour", "color"], run: () => deps.openThemeStudio() },
    engine("auto", "Switch editor engine: automatic", ["auto", "default"]),
    engine("monaco", "Switch editor engine: Monaco", ["monaco", "desktop"]),
    engine("codemirror", "Switch editor engine: CodeMirror", ["codemirror", "touch", "mobile"]),
    { id: "settings.open", title: "Editor settings", group: "Settings", keywords: ["preferences", "options", "accessory"], run: () => deps.openSettings() },
    { id: "shortcuts.open", title: "Keyboard shortcuts", group: "Settings", shortcut: key("shortcuts.open"), keywords: ["keys", "bindings", "rebind", "help"], run: () => deps.openShortcuts() },
  ];
}

/** Built-ins first, then registered commands whose id is not already taken; each filtered by its `when`. */
export function mergeCommands(ctx: ToolContext, builtins: EditorCommand[], registered: EditorCommand[]): EditorCommand[] {
  const seen = new Set<string>();
  const out: EditorCommand[] = [];
  for (const c of [...builtins, ...registered]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    let visible = true;
    try { visible = !c.when || c.when(ctx); } catch { visible = false; }
    if (visible) out.push(c);
  }
  return out;
}
