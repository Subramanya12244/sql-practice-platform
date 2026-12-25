/**
 * Touch accessory bar (src/site/components/editorTools/AccessoryBar.tsx, lib/editorTools/accessoryKeys.ts): the pure key edits
 * (pairs, wrapping, step-over, words, indent/outdent), the saved key order, and the bar itself against a fake editor API: inserts
 * through applyEdits + setSelection, keeps focus (pointerdown prevented), arrow-key roving, names on every key, the customizer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AccessoryBar from "../site/components/editorTools/AccessoryBar";
// Loaded up front so the bar's lazy import resolves from the module cache inside the test (the chunk split is a build concern).
import "../site/components/editorTools/accessory/AccessoryCustomizer";
import {
  ACCESSORY_KEYS_STORAGE, ACCESSORY_PALETTE, DEFAULT_ACCESSORY_KEYS, accessoryKey, indentEdit, keyEdit, loadAccessoryKeys, moveKey, outdentEdit,
  paletteFor, sanitizeKeyIds, saveAccessoryKeys, type KeyResult,
} from "../site/lib/editorTools/accessoryKeys";
import { kindOf } from "../site/lib/localData";
import type { EditorApi } from "../site/lib/editor/api";

const key = (id: string) => {
  const k = accessoryKey(id);
  if (!k) throw new Error(`no key ${id}`);
  return k;
};
/** Apply a key result to text (edits from the end) and render the selection as `|` (caret) or `[...]`. */
function show(text: string, r: KeyResult | null): string {
  if (!r) return "null";
  let out = text;
  for (const e of [...r.edits].sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  const { from, to } = r.selection;
  return from === to ? `${out.slice(0, from)}|${out.slice(from)}` : `${out.slice(0, from)}[${out.slice(from, to)}]${out.slice(to)}`;
}

describe("accessory keys: edits", () => {
  it("pairs put the caret between, and wrap a selection", () => {
    expect(show("SELECT count", keyEdit(key("paren"), "SELECT count", { from: 12, to: 12 }, "sql"))).toBe("SELECT count(|)");
    expect(show("SELECT a", keyEdit(key("paren"), "SELECT a", { from: 7, to: 8 }, "sql"))).toBe("SELECT ([a])");
    expect(show("x = ", keyEdit(key("dquote"), "x = ", { from: 4, to: 4 }, "python"))).toBe("x = \"|\"");
  });

  it("closers and closing quotes step over the same character instead of doubling it", () => {
    expect(show("f(a)", keyEdit(key("paren-close"), "f(a)", { from: 3, to: 3 }, "python"))).toBe("f(a)|");
    expect(show("'ab'", keyEdit(key("squote"), "'ab'", { from: 3, to: 3 }, "sql"))).toBe("'ab'|");
    expect(show("f(a", keyEdit(key("paren-close"), "f(a", { from: 3, to: 3 }, "python"))).toBe("f(a)|");
  });

  it("plain symbols replace the selection", () => {
    expect(show("a b", keyEdit(key("comma"), "a b", { from: 1, to: 2 }, "sql"))).toBe("a,|b");
  });

  it("words add a separating space before and a trailing space unless one is there", () => {
    expect(show("", keyEdit(key("kw-select"), "", { from: 0, to: 0 }, "sql"))).toBe("SELECT |");
    expect(show("SELECT a", keyEdit(key("kw-from"), "SELECT a", { from: 8, to: 8 }, "sql"))).toBe("SELECT a FROM |");
    expect(show("WHERE x ", keyEdit(key("kw-is-null"), "WHERE x ", { from: 8, to: 8 }, "sql"))).toBe("WHERE x IS NULL |");
    expect(show("a  b", keyEdit(key("kw-and"), "a  b", { from: 2, to: 2 }, "sql"))).toBe("a AND| b");
    expect(show("", keyEdit(key("py-self"), "", { from: 0, to: 0 }, "python"))).toBe("self|");
  });

  it("cursor keys move by one character and collapse a selection to its edge", () => {
    expect(show("abc", keyEdit(key("left"), "abc", { from: 2, to: 2 }, "sql"))).toBe("a|bc");
    expect(show("abc", keyEdit(key("left"), "abc", { from: 0, to: 0 }, "sql"))).toBe("|abc");
    expect(show("abc", keyEdit(key("right"), "abc", { from: 3, to: 3 }, "sql"))).toBe("abc|");
    expect(show("abc", keyEdit(key("right"), "abc", { from: 0, to: 2 }, "sql"))).toBe("ab|c");
  });

  it("undo and redo need the engine (no text edit)", () => {
    expect(keyEdit(key("undo"), "a", { from: 0, to: 0 }, "sql")).toBeNull();
    expect(keyEdit(key("redo"), "a", { from: 0, to: 0 }, "sql")).toBeNull();
  });

  it("Tab inserts spaces to the next indent stop; with a selection it indents every touched line", () => {
    expect(show("x", indentEdit("x", { from: 0, to: 0 }, 4))).toBe("    |x");
    expect(show("ab", indentEdit("ab", { from: 1, to: 1 }, 4))).toBe("a   |b");
    expect(show("a\nb\nc", indentEdit("a\nb\nc", { from: 0, to: 3 }, 2))).toBe("[  a\n  b]\nc");
    expect(show("if x:\npass", keyEdit(key("indent"), "if x:\npass", { from: 6, to: 6 }, "python"))).toBe("if x:\n    |pass");
    expect(show("SELECT\na", keyEdit(key("indent"), "SELECT\na", { from: 7, to: 7 }, "sql"))).toBe("SELECT\n  |a");
  });

  it("outdent removes up to one unit (or a tab) from each touched line and keeps the caret on its text", () => {
    expect(show("      x", outdentEdit("      x", { from: 7, to: 7 }, 4))).toBe("  x|");
    expect(show("  x", outdentEdit("  x", { from: 1, to: 1 }, 4))).toBe("|x");
    expect(show("\tx\n  y", outdentEdit("\tx\n  y", { from: 0, to: 6 }, 2))).toBe("[x\ny]");
    expect(show("x", outdentEdit("x", { from: 1, to: 1 }, 2))).toBe("x|");
  });
});

describe("accessory keys: palette and preference", () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m };
  };

  it("every palette key has a unique id and a spoken name; every default key exists in its language", () => {
    const ids = ACCESSORY_PALETTE.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of ACCESSORY_PALETTE) expect(k.name.length).toBeGreaterThan(2);
    for (const lang of ["sql", "python"] as const) {
      expect(sanitizeKeyIds(DEFAULT_ACCESSORY_KEYS[lang], lang)).toEqual([...DEFAULT_ACCESSORY_KEYS[lang]]);
    }
    expect(paletteFor("sql").some((k) => k.id === "py-def")).toBe(false);
    expect(paletteFor("python").some((k) => k.id === "kw-select")).toBe(false);
    // The brief's sets are all in the defaults.
    for (const id of ["paren", "paren-close", "comma", "semicolon", "squote", "dquote", "dot", "star", "equals", "lt", "gt", "underscore", "colon", "indent", "outdent", "undo", "redo", "left", "right", "kw-select", "kw-from", "kw-where", "kw-join", "kw-group-by", "kw-order-by", "kw-is-null"]) {
      expect(DEFAULT_ACCESSORY_KEYS.sql).toContain(id);
    }
    for (const id of ["colon", "py-self", "py-def", "py-return", "bracket", "bracket-close", "brace", "brace-close", "hash"]) expect(DEFAULT_ACCESSORY_KEYS.python).toContain(id);
  });

  it("is registered as a preference in LOCAL_KEYS", () => {
    expect(kindOf(ACCESSORY_KEYS_STORAGE)).toBe("preference");
  });

  it("saves per language, drops unknown or wrong-language ids, and resets to the default", () => {
    const s = store();
    expect(loadAccessoryKeys("sql", s)).toEqual([...DEFAULT_ACCESSORY_KEYS.sql]);
    saveAccessoryKeys("sql", ["kw-where", "nope", "py-def", "kw-where", "comma"], s);
    saveAccessoryKeys("python", ["hash"], s);
    expect(loadAccessoryKeys("sql", s)).toEqual(["kw-where", "comma"]);
    expect(loadAccessoryKeys("python", s)).toEqual(["hash"]);
    saveAccessoryKeys("sql", null, s);
    expect(loadAccessoryKeys("sql", s)).toEqual([...DEFAULT_ACCESSORY_KEYS.sql]);
    expect(loadAccessoryKeys("python", s)).toEqual(["hash"]);
    saveAccessoryKeys("python", null, s);
    expect(s.m.has(ACCESSORY_KEYS_STORAGE)).toBe(false);
  });

  it("an empty saved bar stays empty; a broken value falls back to the default", () => {
    const s = store();
    saveAccessoryKeys("sql", [], s);
    expect(loadAccessoryKeys("sql", s)).toEqual([]);
    s.setItem(ACCESSORY_KEYS_STORAGE, "{not json");
    expect(loadAccessoryKeys("sql", s)).toEqual([...DEFAULT_ACCESSORY_KEYS.sql]);
  });

  it("moveKey reorders and ignores moves off either end", () => {
    expect(moveKey(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveKey(["a", "b", "c"], 2, -2)).toEqual(["c", "a", "b"]);
    expect(moveKey(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveKey(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

/** A fake editor: plain text + selection, `applyEdits` honours `version`. */
function fakeEditor(initial = "", engine: "codemirror" | "monaco" = "codemirror") {
  let text = initial;
  let sel = { from: initial.length, to: initial.length };
  let version = 1;
  const api = {
    engine,
    language: "sql" as const,
    getValue: () => text,
    setValue: vi.fn((t: string) => { text = t; version++; }),
    getSelection: () => ({ ...sel }),
    setSelection: vi.fn((from: number, to = from) => { sel = { from, to }; }),
    getSelectedText: () => text.slice(sel.from, sel.to),
    focus: vi.fn(),
    toggleComment: vi.fn(),
    triggerCompletion: vi.fn(),
    setDiagnostics: vi.fn(),
    getDiagnostics: () => [],
    completionLabels: () => [],
    getVersion: () => version,
    applyEdits: vi.fn((edits: { from: number; to: number; text: string }[], v?: number) => {
      if (v !== undefined && v !== version) return false;
      for (const e of [...edits].sort((a, b) => b.from - a.from)) text = text.slice(0, e.from) + e.text + text.slice(e.to);
      version++;
      return true;
    }),
    undo: vi.fn(),
    redo: vi.fn(),
  };
  return { api: api as unknown as EditorApi & typeof api, sel: () => sel, text: () => text };
}

describe("AccessoryBar", () => {
  beforeEach(() => { localStorage.removeItem(ACCESSORY_KEYS_STORAGE); });
  afterEach(() => { cleanup(); });

  it("renders nothing without an editor", () => {
    const { container } = render(<AccessoryBar editorApi={null} language="sql" />);
    expect(container.firstChild).toBeNull();
  });

  it("is a labelled toolbar whose keys all have names; symbol keys are spoken in words", () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="sql" />);
    const bar = screen.getByRole("toolbar", { name: "SQL coding keys" });
    const buttons = within(bar).getAllByRole("button");
    expect(buttons.length).toBe(DEFAULT_ACCESSORY_KEYS.sql.length);
    for (const b of buttons) expect(b.getAttribute("aria-label")).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Open parenthesis" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Insert GROUP BY" })).toBeTruthy();
    // Roving tabindex: exactly one key is in the tab order; Customize sits outside the scrolling row as its own tab stop.
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1);
    const customize = screen.getByRole("button", { name: "Customize coding keys" });
    expect(bar.contains(customize)).toBe(false);
    expect(customize.tabIndex).toBe(0);
  });

  it("tapping ( inserts () through applyEdits with the version and leaves the caret between", () => {
    const ed = fakeEditor("SELECT count");
    render(<AccessoryBar editorApi={ed.api} language="sql" />);
    const paren = screen.getByRole("button", { name: "Open parenthesis" });
    fireEvent.click(paren, { detail: 1 });
    expect(ed.api.applyEdits).toHaveBeenCalledWith([{ from: 12, to: 12, text: "()" }], 1);
    expect(ed.text()).toBe("SELECT count()");
    expect(ed.sel()).toEqual({ from: 13, to: 13 });
    expect(ed.api.focus).toHaveBeenCalled();
  });

  it("keeps the editor focused: pointerdown and mousedown are prevented", () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="sql" />);
    const paren = screen.getByRole("button", { name: "Open parenthesis" });
    expect(fireEvent.pointerDown(paren)).toBe(false);
    expect(fireEvent.mouseDown(paren)).toBe(false);
  });

  it("a keyboard activation inserts without moving focus into the editor", () => {
    const ed = fakeEditor("x");
    render(<AccessoryBar editorApi={ed.api} language="sql" />);
    fireEvent.click(screen.getByRole("button", { name: "Comma" }), { detail: 0 });
    expect(ed.text()).toBe("x,");
    expect(ed.api.focus).not.toHaveBeenCalled();
  });

  it("does nothing when the text changed under the edit (applyEdits refuses a stale version)", () => {
    const ed = fakeEditor("ab");
    (ed.api.applyEdits as ReturnType<typeof vi.fn>).mockReturnValueOnce(false);
    render(<AccessoryBar editorApi={ed.api} language="sql" />);
    fireEvent.click(screen.getByRole("button", { name: "Comma" }), { detail: 1 });
    expect(ed.api.setSelection).not.toHaveBeenCalled();
  });

  it("falls back to one setValue when the adapter has no applyEdits", () => {
    const ed = fakeEditor("f");
    (ed.api as { applyEdits?: unknown }).applyEdits = undefined;
    render(<AccessoryBar editorApi={ed.api} language="python" />);
    fireEvent.click(screen.getByRole("button", { name: "Open parenthesis" }), { detail: 1 });
    expect(ed.api.setValue).toHaveBeenCalledWith("f()");
    expect(ed.sel()).toEqual({ from: 2, to: 2 });
  });

  it("undo and redo use the adapter's history methods when present", async () => {
    const ed = fakeEditor("a");
    render(<AccessoryBar editorApi={ed.api} language="sql" />);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }), { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Redo" }), { detail: 1 });
    await waitFor(() => expect(ed.api.undo).toHaveBeenCalledTimes(1));
    expect(ed.api.redo).toHaveBeenCalledTimes(1);
  });

  it("Python gets its own words and a Python label", () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="python" />);
    const bar = screen.getByRole("toolbar", { name: "Python coding keys" });
    expect(within(bar).getByRole("button", { name: "Insert def" })).toBeTruthy();
    expect(within(bar).queryByRole("button", { name: "Insert SELECT" })).toBeNull();
  });

  it("arrow keys, Home and End move focus along the toolbar (roving tabindex)", () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="sql" />);
    const bar = screen.getByRole("toolbar");
    const buttons = within(bar).getAllByRole("button");
    act(() => buttons[0].focus());
    fireEvent.keyDown(bar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons[1].tabIndex).toBe(0);
    expect(buttons[0].tabIndex).toBe(-1);
    fireEvent.keyDown(bar, { key: "End" });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(bar, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(bar, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.keyDown(bar, { key: "Home" });
    expect(document.activeElement).toBe(buttons[0]);
  });

  it("the customizer reorders, removes, adds and resets keys, saved per language", async () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="sql" />);
    fireEvent.click(screen.getByRole("button", { name: "Customize coding keys" }));
    const dialog = await screen.findByRole("dialog", { name: "Customize coding keys" }, { timeout: 10_000 }); // lazy chunk: slow on a loaded machine
    const saved = () => JSON.parse(localStorage.getItem(ACCESSORY_KEYS_STORAGE) ?? "{}").sql as string[] | undefined;

    fireEvent.click(within(dialog).getByRole("button", { name: "Move Open parenthesis earlier" }));
    expect(saved()?.slice(0, 2)).toEqual(["paren", "indent"]);
    expect(within(dialog).getByRole("status").textContent).toContain("Open parenthesis moved earlier, position 1");
    expect(within(dialog).getByRole("button", { name: "Move Open parenthesis earlier" })).toHaveProperty("disabled", true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Remove Semicolon" }));
    expect(saved()).not.toContain("semicolon");
    expect(screen.getByRole("toolbar").querySelector('[data-key="semicolon"]')).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Add Insert AND" }));
    expect(saved()?.at(-1)).toBe("kw-and");
    expect(within(screen.getByRole("toolbar")).getByRole("button", { name: "Insert AND" })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Reset to default" }));
    expect(localStorage.getItem(ACCESSORY_KEYS_STORAGE)).toBeNull();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  }, 20_000);

  it("every key is a 44 px touch target (class contract)", () => {
    const { api } = fakeEditor();
    render(<AccessoryBar editorApi={api} language="sql" />);
    for (const b of [...within(screen.getByRole("toolbar")).getAllByRole("button"), screen.getByRole("button", { name: "Customize coding keys" })]) {
      expect(b.className).toContain("min-h-[44px]");
      expect(b.className).toContain("min-w-[44px]");
    }
  });
});
