/**
 * CodeMirror navigation (wired from CmEditor.tsx through `navigationExtras`): the same actions Monaco has, with small accessible
 * panels under the editor.
 *
 *   F12                 go to definition (selects and reveals it)
 *   Shift+F12           find references (a list of lines; Enter jumps)
 *   F2                  rename an alias / CTE / output alias (SQL; Enter applies as one undo step, Escape cancels)
 *   Ctrl/Cmd+Shift+O    go to symbol (type to filter)
 *   Ctrl/Cmd+G          go to line
 *
 * The language models (sqlEditor/navigation.ts, pyNavigation.ts) are pure modules loaded on the first key press, so this file adds
 * only the keymap and the panel code to the CodeMirror chunk. Panels are `role="dialog"`; lists are `role="listbox"` driven with
 * aria-activedescendant; closing a panel returns focus to the editor. Results for text that changed while the model loaded are
 * dropped.
 */
import { EditorSelection, StateEffect, StateField, type Extension } from "@codemirror/state";
import { EditorView, keymap, showPanel, type Panel } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";
import type { EditorCatalog } from "../../sqlEditor/catalog";

type Lang = "sql" | "python";
export type NavAction = "definition" | "references" | "rename" | "symbols" | "line";

interface Item { from: number; to: number; label: string; detail: string }

type PanelState =
  | { kind: "list"; title: string; items: Item[]; filter: boolean; empty: string }
  | { kind: "rename"; from: number; to: number; current: string; title: string }
  | { kind: "line" }
  | { kind: "message"; text: string };

const setPanel = StateEffect.define<PanelState | null>();

const panelField = StateField.define<PanelState | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setPanel)) return e.value;
    // Positions in a list or a rename target are stale once the text changes.
    return tr.docChanged && value && value.kind !== "line" ? null : value;
  },
  provide: (f) => showPanel.from(f, (v) => (v ? (view) => buildPanel(view, v) : null)),
});

/** Shared language model shape (both pure modules fit it). */
interface NavModel {
  definitionAt(text: string, offset: number): { from: number; to: number; name: string; renamable?: boolean; kind: string } | null;
  referencesAt(text: string, offset: number): { from: number; to: number; line: number; isDefinition: boolean }[];
  symbols(text: string): { name: string; kind: string; from: number; to: number; line: number; depth: number; detail?: string; container?: string }[];
  renameEdits?(text: string, offset: number, newName: string): { edits: { from: number; to: number; text: string }[] } | { error: string };
}

const langField = StateField.define<Lang>({ create: () => "sql", update: (v) => v });

export function loadNavModel(language: Lang): Promise<NavModel> {
  return language === "sql" ? import("../../sqlEditor/navigation") : import("../../pyNavigation");
}

const close = (view: EditorView) => {
  view.dispatch({ effects: setPanel.of(null) });
  view.focus();
};
const show = (view: EditorView, state: PanelState) => view.dispatch({ effects: setPanel.of(state) });
const message = (view: EditorView, text: string) => show(view, { kind: "message", text });

/** Run `fn` with the model once loaded, only if the text is still the one the key press saw. */
function withModel(view: EditorView, fn: (nav: NavModel, text: string, head: number) => void): boolean {
  const text = view.state.doc.toString();
  const head = view.state.selection.main.head;
  void loadNavModel(view.state.field(langField)).then((nav) => {
    if (view.state.doc.toString() !== text) return;
    fn(nav, text, head);
  }).catch(() => message(view, "Navigation could not load. Try again in a moment."));
  return true;
}

const lineText = (view: EditorView, pos: number) => view.state.doc.lineAt(Math.min(pos, view.state.doc.length)).text.trim();

const jump = (view: EditorView, from: number, to: number) => {
  const len = view.state.doc.length;
  const a = Math.max(0, Math.min(from, len));
  const b = Math.max(a, Math.min(to, len));
  view.dispatch({ selection: { anchor: a, head: b }, effects: [setPanel.of(null), EditorView.scrollIntoView(EditorSelection.range(a, b), { y: "center" })] });
  view.focus();
};

export function goToDefinition(view: EditorView): boolean {
  return withModel(view, (nav, text, head) => {
    const d = nav.definitionAt(text, head);
    if (d) jump(view, d.from, d.to);
    else message(view, "No definition found for the name at the cursor.");
  });
}

export function findReferences(view: EditorView): boolean {
  return withModel(view, (nav, text, head) => {
    const refs = nav.referencesAt(text, head);
    if (!refs.length) { message(view, "No references found for the name at the cursor."); return; }
    const name = text.slice(refs[0].from, refs[0].to);
    show(view, {
      kind: "list",
      title: `${refs.length} reference${refs.length === 1 ? "" : "s"} to ${name}`,
      items: refs.map((r) => ({ from: r.from, to: r.to, label: `Line ${r.line}${r.isDefinition ? " (definition)" : ""}`, detail: lineText(view, r.from) })),
      filter: false,
      empty: "No references.",
    });
  });
}

export function renameSymbol(view: EditorView): boolean {
  if (view.state.field(langField) !== "sql") { message(view, "Rename works in SQL editors (table aliases, CTE names and output aliases)."); return true; }
  if (view.state.readOnly) { message(view, "This editor is read-only."); return true; }
  return withModel(view, (nav, text, head) => {
    const d = nav.definitionAt(text, head);
    if (!d) { message(view, "Put the cursor on a table alias, a CTE name or an output alias to rename it."); return; }
    if (d.renamable === false) { message(view, `"${d.name}" is a table column. Only aliases, CTE names and output aliases can be renamed here.`); return; }
    show(view, { kind: "rename", from: d.from, to: d.to, current: text.slice(d.from, d.to), title: `Rename ${d.kind === "cte" ? "CTE" : "alias"} ${text.slice(d.from, d.to)}` });
  });
}

export function goToSymbol(view: EditorView): boolean {
  return withModel(view, (nav, text) => {
    const list = nav.symbols(text);
    show(view, {
      kind: "list",
      title: "Go to symbol",
      items: list.map((s) => ({ from: s.from, to: s.to, label: `${"  ".repeat(s.depth)}${s.name}`, detail: `${s.detail ?? s.kind}${s.container ? ` in ${s.container}` : ""} · line ${s.line}` })),
      filter: true,
      empty: "No symbols in this file yet.",
    });
  });
}

export function goToLine(view: EditorView): boolean {
  show(view, { kind: "line" });
  return true;
}

const ACTIONS: Record<NavAction, (view: EditorView) => boolean> = {
  definition: goToDefinition, references: findReferences, rename: renameSymbol, symbols: goToSymbol, line: goToLine,
};

/** Palette entry point (editorTools/navCommands.ts): run an action on the CodeMirror editor that contains `el`. */
export function runCmNav(el: Element | null, action: NavAction): boolean {
  const host = el?.closest(".cm-editor");
  const view = host ? EditorView.findFromDOM(host as HTMLElement) : null;
  if (!view || !view.state.field(langField, false)) return false;
  view.focus();
  return ACTIONS[action](view);
}

/* ───────────────────────────── panels ───────────────────────────── */

let ids = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function frame(view: EditorView, title: string): { dom: HTMLElement; body: HTMLElement } {
  const dom = el("div", "cm-df-nav");
  dom.setAttribute("role", "dialog");
  dom.setAttribute("aria-label", title);
  const head = el("div", "cm-df-nav-head");
  head.appendChild(el("span", "cm-df-nav-title", title));
  const x = el("button", "cm-df-nav-close", "Close");
  x.type = "button";
  x.setAttribute("aria-label", `Close ${title}`);
  x.addEventListener("mousedown", (e) => e.preventDefault());
  x.addEventListener("click", () => close(view));
  head.appendChild(x);
  dom.appendChild(head);
  const body = el("div", "cm-df-nav-body");
  dom.appendChild(body);
  // Escape anywhere in the panel closes it and returns focus to the text.
  dom.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(view); } });
  return { dom, body };
}

function buildPanel(view: EditorView, state: PanelState): Panel {
  if (state.kind === "message") {
    const { dom, body } = frame(view, "Navigation");
    const p = el("p", "cm-df-nav-msg", state.text);
    p.setAttribute("role", "status");
    p.setAttribute("aria-live", "polite");
    body.appendChild(p);
    return { dom, top: false };
  }
  if (state.kind === "line") return linePanel(view);
  if (state.kind === "rename") return renamePanel(view, state);
  return listPanel(view, state);
}

function listPanel(view: EditorView, state: Extract<PanelState, { kind: "list" }>): Panel {
  const { dom, body } = frame(view, state.title);
  const base = `cm-df-nav-${++ids}`;
  const input = el("input", "cm-df-nav-input");
  input.type = "text";
  input.setAttribute("aria-label", "Filter symbols");
  input.placeholder = "Type to filter";
  input.autocomplete = "off";
  input.spellcheck = false;
  const list = el("ul", "cm-df-nav-list");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", state.title);
  list.id = `${base}-list`;
  list.tabIndex = state.filter ? -1 : 0;
  const status = el("p", "cm-df-nav-msg");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  if (state.filter) {
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "true");
    body.appendChild(input);
  }
  body.appendChild(list);
  body.appendChild(status);
  let shown = state.items;
  let active = 0;
  const focusTarget = () => (state.filter ? input : list);
  const render = () => {
    list.textContent = "";
    shown.forEach((it, i) => {
      const li = el("li", "cm-df-nav-item");
      li.id = `${base}-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === active));
      li.appendChild(el("span", "cm-df-nav-label", it.label));
      const det = el("span", "cm-df-nav-detail", it.detail);
      det.title = it.detail;
      li.appendChild(det);
      li.addEventListener("mousedown", (e) => e.preventDefault());
      li.addEventListener("click", () => jump(view, it.from, it.to));
      list.appendChild(li);
    });
    status.textContent = shown.length ? `${shown.length} result${shown.length === 1 ? "" : "s"}` : state.empty;
    focusTarget().setAttribute("aria-activedescendant", shown.length ? `${base}-${active}` : "");
    list.children[active]?.scrollIntoView?.({ block: "nearest" });
  };
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    shown = q ? state.items.filter((it) => it.label.toLowerCase().includes(q) || it.detail.toLowerCase().includes(q)) : state.items;
    active = 0;
    render();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length) active = (active + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length;
      render();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = shown[active];
      if (it) jump(view, it.from, it.to);
    }
  };
  input.addEventListener("keydown", onKey);
  list.addEventListener("keydown", onKey);
  render();
  return { dom, top: false, mount: () => focusTarget().focus() };
}

function renamePanel(view: EditorView, state: Extract<PanelState, { kind: "rename" }>): Panel {
  const { dom, body } = frame(view, state.title);
  const id = `cm-df-nav-${++ids}`;
  const label = el("label", "cm-df-nav-label", "New name");
  label.htmlFor = id;
  const input = el("input", "cm-df-nav-input");
  input.id = id;
  input.type = "text";
  input.value = state.current;
  input.autocomplete = "off";
  input.spellcheck = false;
  const hint = el("p", "cm-df-nav-msg", "Enter renames every use in its scope (one undo step). Escape cancels.");
  hint.setAttribute("role", "status");
  hint.setAttribute("aria-live", "polite");
  body.append(label, input, hint);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const text = view.state.doc.toString();
    void loadNavModel("sql").then((nav) => {
      if (view.state.doc.toString() !== text || !nav.renameEdits) return;
      const r = nav.renameEdits(text, state.from, input.value);
      if ("error" in r) { hint.textContent = r.error; hint.classList.add("cm-df-nav-error"); return; }
      // isolateHistory: never merged with the typing around it, so one Ctrl/Cmd+Z undoes the whole rename.
      if (r.edits.length) view.dispatch({ changes: r.edits.map((x) => ({ from: x.from, to: x.to, insert: x.text })), userEvent: "input.rename", annotations: isolateHistory.of("full"), effects: setPanel.of(null) });
      else view.dispatch({ effects: setPanel.of(null) });
      view.focus();
    });
  });
  return { dom, top: false, mount: () => { input.focus(); input.select(); } };
}

function linePanel(view: EditorView): Panel {
  const lines = view.state.doc.lines;
  const { dom, body } = frame(view, "Go to line");
  const id = `cm-df-nav-${++ids}`;
  const label = el("label", "cm-df-nav-label", `Line (1–${lines}), optionally :column`);
  label.htmlFor = id;
  const input = el("input", "cm-df-nav-input");
  input.id = id;
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  const hint = el("p", "cm-df-nav-msg");
  hint.setAttribute("role", "status");
  hint.setAttribute("aria-live", "polite");
  body.append(label, input, hint);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const m = /^\s*(\d+)\s*(?::\s*(\d+))?\s*$/.exec(input.value);
    const n = m ? Number(m[1]) : NaN;
    const doc = view.state.doc;
    if (!m || n < 1 || n > doc.lines) { hint.textContent = `Enter a line number from 1 to ${doc.lines}.`; hint.classList.add("cm-df-nav-error"); return; }
    const line = doc.line(n);
    const pos = Math.min(line.to, line.from + Math.max(0, Number(m[2] ?? 1) - 1));
    jump(view, pos, pos);
  });
  return { dom, top: false, mount: () => input.focus() };
}

/* ───────────────────────────── theme ───────────────────────────── */

const v = (name: string) => `var(--cm-${name})`;

const navTheme = EditorView.theme({
  ".cm-panels": { backgroundColor: v("widget"), color: v("fg") },
  ".cm-panels-bottom": { borderTop: `1px solid ${v("border")}` },
  ".cm-df-nav": { padding: "8px", fontSize: "13px", maxHeight: "40vh", display: "flex", flexDirection: "column", gap: "4px" },
  ".cm-df-nav-head": { display: "flex", alignItems: "center", gap: "8px" },
  ".cm-df-nav-title": { fontWeight: "600", flex: "1", minWidth: "0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  ".cm-df-nav-close": { font: "inherit", fontSize: "12px", minHeight: "28px", padding: "2px 10px", borderRadius: "4px", border: `1px solid ${v("border")}`, backgroundColor: "transparent", color: v("fg"), cursor: "pointer" },
  ".cm-df-nav-body": { display: "flex", flexDirection: "column", gap: "4px", minHeight: "0" },
  ".cm-df-nav-input": { font: "inherit", minHeight: "32px", padding: "4px 8px", borderRadius: "4px", border: `1px solid ${v("border")}`, backgroundColor: v("bg"), color: v("fg"), width: "100%", boxSizing: "border-box" },
  ".cm-df-nav-list": { listStyle: "none", margin: "0", padding: "0", overflowY: "auto", maxHeight: "28vh", outline: "none" },
  ".cm-df-nav-item": { display: "flex", gap: "8px", alignItems: "baseline", padding: "4px 8px", minHeight: "28px", borderRadius: "4px", cursor: "pointer", fontFamily: "var(--cm-font, monospace)" },
  ".cm-df-nav-item[aria-selected=true]": { backgroundColor: v("widget-selected") },
  ".cm-df-nav-label": { whiteSpace: "pre", fontVariantNumeric: "tabular-nums" },
  ".cm-df-nav-detail": { color: v("gutter-active"), overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: "0" },
  ".cm-df-nav-msg": { margin: "0", color: v("gutter-active"), fontVariantNumeric: "tabular-nums" },
  ".cm-df-nav-error": { color: v("fg"), fontWeight: "600" },
  ".cm-df-nav-close:focus-visible, .cm-df-nav-input:focus-visible, .cm-df-nav-list:focus-visible": { outline: `2px solid ${v("keyword")}`, outlineOffset: "1px" },
  "@media (pointer: coarse)": {
    ".cm-df-nav-item, .cm-df-nav-close, .cm-df-nav-input": { minHeight: "44px" },
  },
});

/** The navigation keys, panels and theme for one editor. `getCatalog` is kept for future catalog-aware targets (tables). */
export function navigationExtras(opts: { language: Lang; getCatalog: () => EditorCatalog | null }): Extension[] {
  return [
    langField.init(() => opts.language),
    panelField,
    navTheme,
    keymap.of([
      { key: "F12", run: goToDefinition, preventDefault: true },
      { key: "Shift-F12", run: findReferences, preventDefault: true },
      { key: "F2", run: renameSymbol, preventDefault: true },
      { key: "Mod-Shift-o", run: goToSymbol, preventDefault: true },
      { key: "Mod-g", run: goToLine, preventDefault: true },
      { key: "Escape", run: (view) => { if (!view.state.field(panelField)) return false; close(view); return true; } },
    ]),
  ];
}
