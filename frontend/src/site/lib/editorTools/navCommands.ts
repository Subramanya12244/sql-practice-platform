/**
 * Navigation commands for the command palette (imported lazily by E4's palette): Go to definition, Find references, Rename symbol,
 * Go to symbol…, Go to line…. Each runs the editor's own action when the focused editor has one (CodeMirror panels from
 * lib/editor/cm/navigation.ts, Monaco actions through sqlEditor/navMonaco.ts), so the palette and the keyboard behave the same.
 * When neither is found (a Monaco editor without navigation attached, a test double) it falls back to the pure models through
 * `ctx.editorApi`: reveal the definition, step to the next reference, or ask for a line / symbol with a plain prompt.
 *
 * Nothing here is imported statically by an editor: the engine modules are loaded inside `run`.
 */
import type { EditorApi } from "../editor/api";
import type { EditorCommand, ToolContext } from "./types";

type NavAction = "definition" | "references" | "rename" | "symbols" | "line";

const hasEditor = (ctx: ToolContext) => !!ctx.editorApi;

async function runEngine(api: EditorApi, action: NavAction): Promise<boolean> {
  if (typeof document === "undefined") return false;
  api.focus();
  const el = document.activeElement;
  try {
    if (api.engine === "codemirror") return (await import("../editor/cm/navigation")).runCmNav(el, action);
    return (await import("../sqlEditor/navMonaco")).runMonacoNav(el, action);
  } catch {
    return false;
  }
}

const loadModel = (language: "sql" | "python") => (language === "sql" ? import("../sqlEditor/navigation") : import("../pyNavigation"));

/** The fallback: pure models through the engine-agnostic API. */
async function runFallback(api: EditorApi, action: NavAction): Promise<void> {
  const text = api.getValue();
  const offset = api.getSelection().from;
  const nav = await loadModel(api.language);
  const reveal = (from: number, to: number) => (api.revealRange ? api.revealRange(from, to) : api.setSelection(from, to));
  if (action === "definition") {
    const d = nav.definitionAt(text, offset);
    if (d) reveal(d.from, d.to);
    return;
  }
  if (action === "references") {
    const refs = nav.referencesAt(text, offset);
    const next = refs.find((r) => r.from > offset) ?? refs[0];
    if (next) reveal(next.from, next.to);
    return;
  }
  if (typeof window === "undefined" || typeof window.prompt !== "function") return;
  if (action === "line") {
    const answer = window.prompt("Go to line");
    const n = Number(answer);
    if (!answer || !Number.isInteger(n) || n < 1) return;
    let pos = 0;
    for (let i = 1; i < n; i++) {
      const nl = text.indexOf("\n", pos);
      if (nl < 0) return;
      pos = nl + 1;
    }
    reveal(pos, pos);
    return;
  }
  if (action === "symbols") {
    const q = window.prompt("Go to symbol (name)")?.trim().toLowerCase();
    const s = q ? nav.symbols(text).find((x) => x.name.toLowerCase().includes(q)) : null;
    if (s) reveal(s.from, s.to);
    return;
  }
  if (action === "rename" && api.language === "sql" && api.applyEdits) {
    const sql = await import("../sqlEditor/navigation");
    const d = sql.definitionAt(text, offset);
    if (!d) return;
    const name = window.prompt(`Rename ${d.text} to`, d.text);
    if (!name) return;
    const r = sql.renameEdits(text, offset, name);
    if ("error" in r) { window.alert?.(r.error); return; }
    api.applyEdits(r.edits, api.getVersion?.());
  }
}

async function run(ctx: ToolContext, action: NavAction): Promise<void> {
  const api = ctx.editorApi;
  if (!api) return;
  if (await runEngine(api, action)) return;
  await runFallback(api, action);
}

/** The palette's navigation commands (group "Navigate"). */
export function navCommands(): EditorCommand[] {
  return [
    { id: "nav.definition", title: "Go to definition", group: "Navigate", shortcut: "F12", when: hasEditor, run: (ctx) => run(ctx, "definition"), keywords: ["alias", "cte", "jump", "declaration"] },
    { id: "nav.references", title: "Find references", group: "Navigate", shortcut: "Shift+F12", when: hasEditor, run: (ctx) => run(ctx, "references"), keywords: ["usages", "uses"] },
    { id: "nav.rename", title: "Rename symbol", group: "Navigate", shortcut: "F2", when: (ctx) => hasEditor(ctx) && ctx.language === "sql", run: (ctx) => run(ctx, "rename"), keywords: ["alias", "cte", "refactor"] },
    { id: "nav.symbols", title: "Go to symbol…", group: "Navigate", shortcut: "Ctrl/⌘+Shift+O", when: hasEditor, run: (ctx) => run(ctx, "symbols"), keywords: ["outline", "cte", "function", "class"] },
    { id: "nav.line", title: "Go to line…", group: "Navigate", shortcut: "Ctrl/⌘+G", when: hasEditor, run: (ctx) => run(ctx, "line"), keywords: ["line number", "jump"] },
  ];
}
