/**
 * Palette shortcut registry and workbench preferences (src/site/lib/editorTools/shortcuts.ts): key normalisation (Ctrl and Cmd are
 * one "Mod", macOS Option letters by physical key), conflict detection (browser keys, editor / Debug Studio keys, typing keys,
 * another palette command), persistence of only the learner's changes in one preference key, reset, blocked storage, the inline /
 * accessory preferences, and LOCAL_KEYS registration.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCESSORY_KEY, INLINE_RESULTS_KEY, PALETTE_BINDINGS, SHORTCUTS_KEY, __resetShortcutCache, bindingForCombo, checkBinding, comboFromEvent,
  displayCombo, effectiveBindings, readPref, resetAllBindings, resetBinding, setBinding, writePref,
} from "../site/lib/editorTools/shortcuts";
import { builtinCommands, exportFileName, mergeCommands, type WorkbenchDeps } from "../site/lib/editorTools/builtinCommands";
import type { EditorCommand, ToolContext } from "../site/lib/editorTools/types";
import { kindOf } from "../site/lib/localData";

const ev = (over: Partial<KeyboardEvent>) => ({ key: "", code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...over }) as KeyboardEvent;

beforeEach(() => { localStorage.clear(); __resetShortcutCache(); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); __resetShortcutCache(); });

describe("comboFromEvent", () => {
  it("treats Ctrl and Cmd as one Mod and orders modifiers", () => {
    expect(comboFromEvent(ev({ key: "k", code: "KeyK", ctrlKey: true }))).toBe("Mod+K");
    expect(comboFromEvent(ev({ key: "k", code: "KeyK", metaKey: true }))).toBe("Mod+K");
    expect(comboFromEvent(ev({ key: "S", code: "KeyS", shiftKey: true, altKey: true }))).toBe("Alt+Shift+S");
  });
  it("reads letters by physical key (macOS Option changes `key`)", () => {
    expect(comboFromEvent(ev({ key: "Í", code: "KeyS", shiftKey: true, altKey: true }))).toBe("Alt+Shift+S");
  });
  it("keeps the editors' exact Ctrl keys and ignores a lone modifier", () => {
    expect(comboFromEvent(ev({ key: " ", code: "Space", ctrlKey: true }))).toBe("Ctrl+Space");
    expect(comboFromEvent(ev({ key: "m", code: "KeyM", ctrlKey: true }))).toBe("Ctrl+M");
    expect(comboFromEvent(ev({ key: "Shift", code: "ShiftLeft", shiftKey: true }))).toBeNull();
    expect(comboFromEvent(ev({ key: "F1", code: "F1" }))).toBe("F1");
    expect(comboFromEvent(ev({ key: "/", code: "Slash", ctrlKey: true }))).toBe("Mod+/");
  });
  it("displays Mod the repo's way", () => {
    expect(displayCombo("Mod+K")).toBe("Ctrl/⌘+K");
    expect(displayCombo("")).toBe("");
  });
});

describe("checkBinding", () => {
  const b = () => effectiveBindings();
  it("refuses browser keys, editor keys, typing keys and another command's key", () => {
    expect(checkBinding("tool.schema", "Mod+T", b())).toMatchObject({ ok: false, reason: "browser" });
    expect(checkBinding("tool.schema", "Mod+W", b())).toMatchObject({ ok: false, reason: "browser" });
    expect(checkBinding("tool.schema", "Mod+Enter", b())).toMatchObject({ ok: false, reason: "editor" });
    expect(checkBinding("tool.schema", "Alt+Shift+F", b())).toMatchObject({ ok: false, reason: "editor" });
    expect(checkBinding("tool.schema", "F9", b())).toMatchObject({ ok: false, reason: "editor" });
    expect(checkBinding("tool.schema", "S", b())).toMatchObject({ ok: false, reason: "needs-modifier" });
    expect(checkBinding("tool.schema", "Shift+S", b())).toMatchObject({ ok: false, reason: "needs-modifier" });
    const clash = checkBinding("tool.schema", "Alt+Shift+H", b());
    expect(clash).toMatchObject({ ok: false, reason: "conflict", conflictWith: "tool.history" });
    if (!clash.ok) expect(clash.message).toMatch(/Show or hide history/);
  });
  it("accepts a free key, and a command's own current key", () => {
    expect(checkBinding("tool.schema", "Alt+Shift+Y", b())).toEqual({ ok: true });
    expect(checkBinding("tool.schema", "Alt+Shift+S", b())).toEqual({ ok: true });
  });
  it("no default palette binding collides with a reserved key or another default", () => {
    const seen = new Set<string>();
    for (const p of PALETTE_BINDINGS) {
      if (!p.defaultKeys) continue;
      expect(seen.has(p.defaultKeys), p.defaultKeys).toBe(false);
      seen.add(p.defaultKeys);
      expect(checkBinding(p.id, p.defaultKeys, b())).toEqual({ ok: true });
    }
  });
});

describe("persistence", () => {
  it("stores only the learner's changes in one preference key, and resets", () => {
    expect(localStorage.getItem(SHORTCUTS_KEY)).toBeNull();
    expect(setBinding("tool.schema", "Alt+Shift+Y")).toEqual({ ok: true });
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_KEY)!)).toEqual({ "tool.schema": "Alt+Shift+Y" });
    expect(effectiveBindings()["tool.schema"]).toBe("Alt+Shift+Y");
    expect(bindingForCombo("Alt+Shift+Y")).toBe("tool.schema");
    expect(bindingForCombo("Alt+Shift+S")).toBeNull();

    // A refused key changes nothing.
    expect(setBinding("tool.tests", "Alt+Shift+Y")).toMatchObject({ ok: false, reason: "conflict" });
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_KEY)!)).toEqual({ "tool.schema": "Alt+Shift+Y" });

    // Unbinding is stored as an empty string; binding back to the default removes the entry.
    setBinding("tool.tests", "");
    expect(effectiveBindings()["tool.tests"]).toBe("");
    setBinding("tool.tests", "Alt+Shift+T");
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_KEY)!)).toEqual({ "tool.schema": "Alt+Shift+Y" });

    resetBinding("tool.schema");
    expect(localStorage.getItem(SHORTCUTS_KEY)).toBeNull();
    expect(effectiveBindings()["tool.schema"]).toBe("Alt+Shift+S");

    setBinding("code.export", "Alt+Shift+E");
    resetAllBindings();
    expect(localStorage.getItem(SHORTCUTS_KEY)).toBeNull();
    expect(effectiveBindings()["code.export"]).toBe("");
  });

  it("F1 always opens the palette; corrupt storage falls back to the defaults", () => {
    expect(bindingForCombo("F1")).toBe("palette.open");
    localStorage.setItem(SHORTCUTS_KEY, "{not json");
    __resetShortcutCache();
    expect(effectiveBindings()["palette.open"]).toBe("Mod+K");
    localStorage.setItem(SHORTCUTS_KEY, JSON.stringify({ "tool.schema": 42, unknown: "Alt+Shift+Q" }));
    expect(effectiveBindings()["tool.schema"]).toBe("Alt+Shift+S");
  });

  it("keeps a change in memory when storage refuses it", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    expect(setBinding("tool.history", "Alt+Shift+Y")).toEqual({ ok: true });
    expect(effectiveBindings()["tool.history"]).toBe("Alt+Shift+Y");
    writePref(INLINE_RESULTS_KEY, true);
    expect(readPref(INLINE_RESULTS_KEY)).toBe(true);
  });
});

describe("workbench preferences", () => {
  it("inline results are off by default; the accessory bar defaults to the pointer type", () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q === "(pointer: coarse)", media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    expect(readPref(INLINE_RESULTS_KEY)).toBe(false);
    expect(readPref(ACCESSORY_KEY)).toBe(true);
    writePref(ACCESSORY_KEY, false);
    expect(localStorage.getItem(ACCESSORY_KEY)).toBe("off");
    expect(readPref(ACCESSORY_KEY)).toBe(false);
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    localStorage.removeItem(ACCESSORY_KEY);
    expect(readPref(ACCESSORY_KEY)).toBe(false);
  });

  it("every workbench key is registered as a device preference", () => {
    expect(kindOf(SHORTCUTS_KEY)).toBe("preference");
    expect(kindOf(ACCESSORY_KEY)).toBe("preference");
    expect(kindOf(INLINE_RESULTS_KEY)).toBe("preference");
  });
});

describe("built-in commands", () => {
  const deps: WorkbenchDeps = {
    toggleTool: vi.fn(), openTool: vi.fn(), openShortcuts: vi.fn(), openSettings: vi.fn(), engineChanged: vi.fn(),
    toggleTheme: null, openThemeStudio: vi.fn(), bindings: effectiveBindings(),
  };
  const base: ToolContext = { host: "practice", language: "sql", editorApi: null, source: "SELECT 1", docKey: "q1:main" };
  const ids = (ctx: ToolContext, extra: EditorCommand[] = []) => mergeCommands(ctx, builtinCommands(deps), extra).map((c) => c.id);

  it("hides commands whose host action or language is missing", () => {
    const none = ids(base);
    expect(none).not.toContain("run.all");
    expect(none).not.toContain("edit.format");
    expect(none).not.toContain("debug.toggle");
    expect(none).not.toContain("theme.toggle"); // no theme context
    expect(none).toEqual(expect.arrayContaining(["tool.schema", "tool.history", "code.export", "shortcuts.open", "engine.codemirror"]));

    const sql = ids({ ...base, actions: { run: vi.fn(), format: vi.fn(), debug: vi.fn() } });
    expect(sql).toEqual(expect.arrayContaining(["run.all", "edit.format", "debug.toggle"]));
    expect(sql).not.toContain("run.submit");

    const py = ids({ ...base, host: "python", language: "python" });
    expect(py).not.toContain("tool.schema");
  });

  it("registered commands follow their `when`, and a built-in id wins", () => {
    const list = ids(base, [
      { id: "x.hidden", title: "Hidden", group: "Navigate", when: () => false, run: vi.fn() },
      { id: "x.shown", title: "Shown", group: "Navigate", run: vi.fn() },
      { id: "x.broken", title: "Broken", group: "Navigate", when: () => { throw new Error("no"); }, run: vi.fn() },
      { id: "tool.history", title: "Impostor", group: "View", run: vi.fn() },
    ]);
    expect(list).toContain("x.shown");
    expect(list).not.toContain("x.hidden");
    expect(list).not.toContain("x.broken");
    expect(list.filter((i) => i === "tool.history")).toHaveLength(1);
  });

  it("the engine command saves the preference and tells the workbench", () => {
    const cmd = builtinCommands(deps).find((c) => c.id === "engine.codemirror")!;
    void cmd.run(base);
    expect(localStorage.getItem("sqlp.editor.engine")).toBe("codemirror");
    expect(deps.engineChanged).toHaveBeenCalledWith("codemirror");
    void builtinCommands(deps).find((c) => c.id === "engine.auto")!.run(base);
    expect(localStorage.getItem("sqlp.editor.engine")).toBeNull();
  });

  it("export names the file after the active Python file or the SQL document", () => {
    expect(exportFileName({ ...base, language: "python", activeFile: "helpers/util.py" })).toBe("util.py");
    expect(exportFileName({ ...base, language: "python", activeFile: undefined })).toBe("code.py");
    expect(exportFileName({ ...base, docKey: "q12:main" })).toBe("q12-main.sql");
  });
});
