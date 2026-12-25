/**
 * Monaco navigation (called from attach.ts for every DataForge SQL editor): go to definition (F12 / Ctrl-click), find references
 * (Shift+F12), rename (F2) and the document outline (Ctrl/Cmd+Shift+O). Go to line (Ctrl+G) is Monaco's own.
 *
 * Providers are registered once per Monaco instance and language; they load the pure models (navigation.ts for SQL,
 * lib/pyNavigation.ts for Python) on first use, so this module adds only the glue to the Monaco chunk. Python editors use
 * `attachPythonNavigation` (to be called by the Python editor glue, see docs/editor-debug/briefs/E2_NAV_FIXES.md).
 * The attached editors are remembered so the command palette (editorTools/navCommands.ts) can run the same actions.
 */
import type * as Monaco from "monaco-editor";

type MonacoNs = typeof Monaco;
type Editor = Monaco.editor.IStandaloneCodeEditor;
export type NavAction = "definition" | "references" | "rename" | "symbols" | "line";

/** Same id as languageService.ts SQL_LANGUAGE_ID; repeated so the palette can load this module without the language service. */
const SQL_LANGUAGE_ID = "dfsql";

interface Model {
  definitionAt(text: string, offset: number): { from: number; to: number } | null;
  referencesAt(text: string, offset: number): { from: number; to: number; isDefinition: boolean }[];
  symbols(text: string): { name: string; kind: string; from: number; to: number; depth: number; detail?: string; container?: string }[];
}

const registered = new WeakMap<MonacoNs, Set<string>>();
const editors = new Set<Editor>();

const loadSql = () => import("./navigation");
const loadPy = () => import("../pyNavigation");

const rangeOf = (monaco: MonacoNs, model: Monaco.editor.ITextModel, from: number, to: number) => {
  const a = model.getPositionAt(from);
  const b = model.getPositionAt(to);
  return new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column);
};

function symbolKind(monaco: MonacoNs, kind: string): Monaco.languages.SymbolKind {
  const K = monaco.languages.SymbolKind;
  switch (kind) {
    case "cte": return K.Namespace;
    case "query": return K.Module;
    case "subquery": return K.Struct;
    case "class": return K.Class;
    case "method": return K.Method;
    case "function": return K.Function;
    case "import": return K.Module;
    default: return K.Variable;
  }
}

/** Definition, references and outline providers for one language, from a pure model. */
function registerCommon(monaco: MonacoNs, languageId: string, load: () => Promise<Model>) {
  const L = monaco.languages;
  L.registerDefinitionProvider(languageId, {
    async provideDefinition(model, position) {
      const text = model.getValue();
      const d = (await load()).definitionAt(text, model.getOffsetAt(position));
      if (!d || model.isDisposed() || model.getValue() !== text) return null;
      return { uri: model.uri, range: rangeOf(monaco, model, d.from, d.to) };
    },
  });
  L.registerReferenceProvider(languageId, {
    async provideReferences(model, position, context) {
      const text = model.getValue();
      const refs = (await load()).referencesAt(text, model.getOffsetAt(position));
      if (model.isDisposed() || model.getValue() !== text) return [];
      return refs.filter((r) => context.includeDeclaration || !r.isDefinition).map((r) => ({ uri: model.uri, range: rangeOf(monaco, model, r.from, r.to) }));
    },
  });
  L.registerDocumentSymbolProvider(languageId, {
    displayName: "DataForge outline",
    async provideDocumentSymbols(model) {
      const text = model.getValue();
      const list = (await load()).symbols(text);
      if (model.isDisposed() || model.getValue() !== text) return [];
      return list.map((s) => {
        const range = rangeOf(monaco, model, s.from, s.to);
        return { name: s.name, detail: s.detail ?? (s.container ? `in ${s.container}` : s.kind), kind: symbolKind(monaco, s.kind), tags: [], range, selectionRange: range };
      });
    },
  });
}

function registerSql(monaco: MonacoNs) {
  registerCommon(monaco, SQL_LANGUAGE_ID, loadSql);
  monaco.languages.registerRenameProvider(SQL_LANGUAGE_ID, {
    async provideRenameEdits(model, position, newName) {
      const text = model.getValue();
      const r = (await loadSql()).renameEdits(text, model.getOffsetAt(position), newName);
      if ("error" in r) return { edits: [], rejectReason: r.error };
      if (model.isDisposed() || model.getValue() !== text) return { edits: [], rejectReason: "The text changed. Try again." };
      const versionId = model.getVersionId();
      return { edits: r.edits.map((e) => ({ resource: model.uri, versionId, textEdit: { range: rangeOf(monaco, model, e.from, e.to), text: e.text } })) };
    },
    async resolveRenameLocation(model, position) {
      const text = model.getValue();
      const offset = model.getOffsetAt(position);
      const nav = await loadSql();
      const d = nav.definitionAt(text, offset);
      const here = nav.referencesAt(text, offset).find((r) => r.from <= offset && offset <= r.to);
      const fallback = { range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column), text: "" };
      if (!d || !here) return { ...fallback, rejectReason: "Put the cursor on a table alias, a CTE name or an output alias to rename it." };
      if (!d.renamable) return { ...fallback, rejectReason: `"${d.name}" is a table column. Only aliases, CTE names and output aliases can be renamed here.` };
      return { range: rangeOf(monaco, model, here.from, here.to), text: text.slice(here.from, here.to) };
    },
  });
}

function once(monaco: MonacoNs, languageId: string, register: () => void) {
  let langs = registered.get(monaco);
  if (!langs) registered.set(monaco, (langs = new Set()));
  if (langs.has(languageId)) return;
  langs.add(languageId);
  register();
}

/** SQL navigation for one Monaco editor (providers registered on first call). Returns a disposer. */
export function attachSqlNavigation(editor: Editor, monaco: MonacoNs): () => void {
  once(monaco, SQL_LANGUAGE_ID, () => registerSql(monaco));
  editors.add(editor);
  return () => { editors.delete(editor); };
}

/** Python navigation (definition, references, outline) for one Monaco editor. Returns a disposer. */
export function attachPythonNavigation(editor: Editor, monaco: MonacoNs, languageId = "python"): () => void {
  once(monaco, languageId, () => registerCommon(monaco, languageId, loadPy));
  editors.add(editor);
  return () => { editors.delete(editor); };
}

const ACTION_IDS: Record<NavAction, string> = {
  definition: "editor.action.revealDefinition",
  references: "editor.action.goToReferences",
  rename: "editor.action.rename",
  symbols: "editor.action.quickOutline",
  line: "editor.action.gotoLine",
};

/** Palette entry point: run an action on the attached Monaco editor that contains `el`. False when there is none. */
export function runMonacoNav(el: Element | null, action: NavAction): boolean {
  if (!el) return false;
  for (const editor of editors) {
    if (!editor.getDomNode()?.contains(el)) continue;
    const a = editor.getAction(ACTION_IDS[action]);
    if (!a) return false;
    editor.focus();
    void a.run();
    return true;
  }
  return false;
}
