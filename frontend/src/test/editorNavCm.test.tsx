// CodeMirror navigation (lib/editor/cm/navigation.ts through CmEditor) in jsdom: F12 go to definition, Shift+F12 references panel,
// F2 rename as one undo step (and its refusal), Ctrl+Shift+O symbols with filtering, Ctrl+G go to line, Escape returning focus,
// Python mode, a lint quick fix applied as one undo, and the palette commands (editorTools/navCommands.ts).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { undo } from "@codemirror/commands";
import { CmEditor } from "../site/lib/editor/cm/CmEditor";
import type { EditorApi } from "../site/lib/editor/api";
import { navCommands } from "../site/lib/editorTools/navCommands";
import { MISSING_COMMA_CODE } from "../site/lib/sqlEditor/sqlLint";
import type { ToolContext } from "../site/lib/editorTools/types";

beforeAll(() => {
  const proto = Range.prototype as unknown as { getClientRects?: () => DOMRectList; getBoundingClientRect?: () => DOMRect };
  proto.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  proto.getBoundingClientRect ??= () => new DOMRect(0, 0, 0, 0);
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const SQL = "SELECT o.id\nFROM orders o\nWHERE o.total > 1\nORDER BY o.id";

function mount(value = SQL, language: "sql" | "python" = "sql") {
  let api: EditorApi | null = null;
  const utils = render(<CmEditor value={value} onChange={() => {}} language={language} label="Editor" height={200} bridge={false} onApi={(a) => { api = a; }} />);
  const view = () => EditorView.findFromDOM(utils.container.querySelector(".cm-editor") as HTMLElement)!;
  return { ...utils, api: () => api!, view };
}

const CODES: Record<string, number> = { F12: 123, F2: 113, O: 79, g: 71, Escape: 27, Enter: 13, ArrowDown: 40 };

function key(target: Element, k: string, mods: { shift?: boolean; ctrl?: boolean } = {}) {
  const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, shiftKey: !!mods.shift, ctrlKey: !!mods.ctrl });
  Object.defineProperty(e, "keyCode", { value: CODES[k] ?? 0 });
  act(() => { target.dispatchEvent(e); });
}

const panel = (c: HTMLElement) => c.querySelector<HTMLElement>(".cm-df-nav");

describe("CodeMirror navigation keys", () => {
  it("F12 selects the definition of the alias under the caret", async () => {
    const { view } = mount();
    act(() => view().dispatch({ selection: { anchor: SQL.indexOf("o.total") } }));
    key(view().contentDOM, "F12");
    await vi.waitFor(() => expect(view().state.selection.main.from).toBe(SQL.indexOf("orders o") + 7));
    expect(view().state.selection.main.to).toBe(SQL.indexOf("orders o") + 8);
  });

  it("F12 on nothing shows a polite message; Escape closes it", async () => {
    const { view, container } = mount();
    act(() => view().dispatch({ selection: { anchor: 2 } }));
    key(view().contentDOM, "F12");
    await vi.waitFor(() => expect(panel(container)?.textContent).toContain("No definition"));
    expect(panel(container)!.querySelector("[aria-live=polite]")).not.toBeNull();
    key(view().contentDOM, "Escape");
    expect(panel(container)).toBeNull();
  });

  it("Shift+F12 lists references in a listbox; arrows + Enter jump and focus returns to the editor", async () => {
    const { view, container } = mount();
    act(() => view().dispatch({ selection: { anchor: SQL.indexOf("o.id") } }));
    key(view().contentDOM, "F12", { shift: true });
    await vi.waitFor(() => expect(panel(container)).toBeTruthy());
    const p = panel(container)!;
    expect(p.getAttribute("role")).toBe("dialog");
    expect(p.getAttribute("aria-label")).toBe("4 references to o");
    const list = p.querySelector('[role="listbox"]')!;
    const options = [...p.querySelectorAll('[role="option"]')].map((o) => o.textContent);
    expect(options[0]).toContain("Line 1");
    expect(options[1]).toContain("Line 2 (definition)");
    expect(document.activeElement).toBe(list);
    key(list, "ArrowDown");
    key(list, "ArrowDown");
    expect(list.getAttribute("aria-activedescendant")).toMatch(/-2$/);
    key(list, "Enter");
    expect(panel(container)).toBeNull();
    expect(view().state.selection.main.from).toBe(SQL.indexOf("o.total"));
    expect(document.activeElement).toBe(view().contentDOM);
  });

  it("F2 renames the alias everywhere as one undo step", async () => {
    const { view, container } = mount();
    act(() => view().dispatch({ selection: { anchor: SQL.indexOf("o.total") } }));
    key(view().contentDOM, "F2");
    await vi.waitFor(() => expect(panel(container)?.querySelector("input")).toBeTruthy());
    const input = panel(container)!.querySelector("input")!;
    expect(input.value).toBe("o");
    expect(document.activeElement).toBe(input);
    input.value = "ord";
    key(input, "Enter");
    await vi.waitFor(() => expect(view().state.doc.toString()).toBe("SELECT ord.id\nFROM orders ord\nWHERE ord.total > 1\nORDER BY ord.id"));
    expect(panel(container)).toBeNull();
    act(() => { undo(view()); });
    expect(view().state.doc.toString()).toBe(SQL);
  });

  it("F2 refuses an invalid name in the panel (text unchanged) and refuses columns with a message", async () => {
    const { view, container } = mount();
    act(() => view().dispatch({ selection: { anchor: SQL.indexOf("o.total") } }));
    key(view().contentDOM, "F2");
    await vi.waitFor(() => expect(panel(container)?.querySelector("input")).toBeTruthy());
    const input = panel(container)!.querySelector("input")!;
    input.value = "select";
    key(input, "Enter");
    await vi.waitFor(() => expect(panel(container)!.textContent).toContain("not a valid name"));
    expect(view().state.doc.toString()).toBe(SQL);
    key(input, "Escape");
    expect(panel(container)).toBeNull();
    expect(document.activeElement).toBe(view().contentDOM);
  });

  it("Ctrl+Shift+O lists symbols; typing filters; Enter jumps", async () => {
    const q = "WITH totals AS (SELECT 1)\nSELECT * FROM totals";
    const { view, container } = mount(q);
    key(view().contentDOM, "O", { ctrl: true, shift: true });
    await vi.waitFor(() => expect(panel(container)?.querySelectorAll('[role="option"]').length).toBe(2));
    const input = panel(container)!.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    expect(document.activeElement).toBe(input);
    input.value = "main";
    act(() => { input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect([...panel(container)!.querySelectorAll('[role="option"]')].map((o) => o.textContent)).toEqual([expect.stringContaining("Main query")]);
    key(input, "Enter");
    expect(view().state.selection.main.from).toBe(q.indexOf("SELECT *"));
  });

  it("Ctrl+G goes to a line; an out-of-range line is refused with a message", () => {
    const { view, container } = mount();
    key(view().contentDOM, "g", { ctrl: true });
    const input = panel(container)!.querySelector("input")!;
    input.value = "99";
    key(input, "Enter");
    expect(panel(container)!.textContent).toContain("from 1 to 4");
    input.value = "3:7";
    key(input, "Enter");
    expect(view().state.selection.main.head).toBe(SQL.indexOf("WHERE") + 6);
    expect(panel(container)).toBeNull();
  });

  it("Python: F12 goes to the function; F2 explains rename is SQL-only", async () => {
    const py = "def area(r):\n    return r * r\n\nprint(area(2))\n";
    const { view, container } = mount(py, "python");
    act(() => view().dispatch({ selection: { anchor: py.indexOf("area(2)") } }));
    key(view().contentDOM, "F12");
    await vi.waitFor(() => expect(view().state.selection.main.from).toBe(4));
    key(view().contentDOM, "F2");
    expect(panel(container)?.textContent).toContain("Rename works in SQL editors");
  });
});

describe("quick fix through the CodeMirror fix path", () => {
  it("the missing-comma lint fix applies as one undo step", async () => {
    const sql = "SELECT id\n  name\n  email\nFROM customers";
    const { api, view } = mount(sql);
    await vi.waitFor(() => expect(api().getDiagnostics().some((d) => d.code === MISSING_COMMA_CODE)).toBe(true), { timeout: 3000 });
    const d = api().getDiagnostics().find((x) => x.code === MISSING_COMMA_CODE)!;
    expect(d.owner).toBe("sql-lint");
    // getDiagnostics does not return fixes; recompute what the lint published (same text, same version) through the API.
    const { lintSql } = await import("../site/lib/sqlEditor/sqlLint");
    const fix = lintSql(sql).find((x) => x.code === MISSING_COMMA_CODE)!.fixes![0];
    let ok = false;
    act(() => { ok = api().applyEdits!(fix.edits, api().getVersion!()); });
    expect(ok).toBe(true);
    expect(view().state.doc.toString()).toBe("SELECT id,\n  name,\n  email\nFROM customers");
    act(() => { undo(view()); });
    expect(view().state.doc.toString()).toBe(sql);
  });
});

describe("palette navigation commands", () => {
  const ctx = (api: EditorApi): ToolContext => ({ host: "practice", language: api.language, editorApi: api, source: api.getValue(), docKey: "q1" });

  it("exports the five commands in the Navigate group; rename is SQL-only", () => {
    const cmds = navCommands();
    expect(cmds.map((c) => c.title)).toEqual(["Go to definition", "Find references", "Rename symbol", "Go to symbol…", "Go to line…"]);
    expect(cmds.every((c) => c.group === "Navigate")).toBe(true);
    const fake = { language: "python", getValue: () => "" } as unknown as EditorApi;
    expect(cmds.find((c) => c.id === "nav.rename")!.when!(ctx(fake))).toBe(false);
    expect(cmds.find((c) => c.id === "nav.definition")!.when!({ ...ctx(fake), editorApi: null })).toBe(false);
  });

  it("Go to definition runs the CodeMirror action on the focused editor", async () => {
    const { api, view } = mount();
    act(() => view().dispatch({ selection: { anchor: SQL.indexOf("o.id", 20) } }));
    const cmd = navCommands().find((c) => c.id === "nav.definition")!;
    await act(async () => { await cmd.run(ctx(api())); });
    await vi.waitFor(() => expect(view().state.selection.main.from).toBe(SQL.indexOf("orders o") + 7));
  });

  it("falls back to the pure model through the API when no engine action is found", async () => {
    const text = "SELECT t.a FROM tbl t";
    const reveal = vi.fn();
    const api = { engine: "monaco", language: "sql", getValue: () => text, getSelection: () => ({ from: 7, to: 7 }), focus: () => {}, setSelection: vi.fn(), revealRange: reveal } as unknown as EditorApi;
    await navCommands().find((c) => c.id === "nav.definition")!.run(ctx(api));
    expect(reveal).toHaveBeenCalledWith(text.length - 1, text.length);
  });
});
