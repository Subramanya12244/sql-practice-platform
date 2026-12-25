/**
 * Editor workbench contract (docs/editor-debug/ARCHITECTURE.md §Workbench): the tool panels (schema, history, tests), the command
 * palette and the accessory bar all receive the same host context, so one host component (components/editorTools/EditorWorkbench)
 * mounts them in PracticePanel, PythonWorkspace and the /workspace editor without each feature editing those pages.
 *
 * Pure module: types and a tiny command registry, no React.
 */
import type { EditorApi } from "../editor/api";
import type { EditorCatalog } from "../sqlEditor/catalog";

export type ToolHost = "practice" | "python" | "workspace";

/** What every tool panel and command receives from the page that hosts the editor. */
export interface ToolContext {
  host: ToolHost;
  language: "sql" | "python";
  editorApi: EditorApi | null;
  /** The editor text now. */
  source: string;
  /** Stable id of the document (question number, python slug + file, workspace exercise id). History and breakpoints key on it. */
  docKey: string;
  /** SQL: the page database's dataset id. */
  dataset?: string;
  /** SQL: what the editor completes from (live catalog when the database runs, else the static schema). */
  catalog?: EditorCatalog | null;
  /** Python multi-file workspace. */
  files?: Record<string, string>;
  activeFile?: string;
  /** Page actions the palette can call (absent = not offered). */
  actions?: Partial<Record<HostAction, () => void>>;
}

export type HostAction = "run" | "runSelection" | "submit" | "format" | "debug" | "reset" | "export" | "toggleResults";

/** Props of every lazily loaded tool panel (components/editorTools/*Tool.tsx, default export). */
export interface ToolPanelProps extends ToolContext {
  onClose: () => void;
}

export type ToolId = "schema" | "history" | "tests";

export interface EditorCommand {
  id: string;
  title: string;
  /** Group shown in the palette ("Run", "Edit", "Navigate", "Debug", "View", "Settings"). */
  group: string;
  /** Display string, e.g. "Ctrl/⌘+Enter". */
  shortcut?: string;
  /** Hidden when false for this context (language, host, capability). */
  when?: (ctx: ToolContext) => boolean;
  run: (ctx: ToolContext) => void | Promise<void>;
  keywords?: string[];
}

const registry = new Map<string, EditorCommand>();
const listeners = new Set<() => void>();

/** Add commands (a feature module calls this when it loads). Same id replaces. Returns unregister. */
export function registerCommands(list: EditorCommand[]): () => void {
  for (const c of list) registry.set(c.id, c);
  for (const fn of [...listeners]) fn();
  return () => {
    for (const c of list) if (registry.get(c.id) === c) registry.delete(c.id);
    for (const fn of [...listeners]) fn();
  };
}

/** Commands available in this context, in registration order. */
export function commandsFor(ctx: ToolContext): EditorCommand[] {
  return [...registry.values()].filter((c) => !c.when || c.when(ctx));
}

export function onCommandsChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Tests only. */
export function __clearCommands() { registry.clear(); }
