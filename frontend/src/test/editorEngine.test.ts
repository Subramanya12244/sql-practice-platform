// Hybrid editor: which engine a device gets (CodeMirror on touch, Monaco otherwise) and the overrides, plus the pure helpers of the
// engine-agnostic diagnostics API (lib/editor/api.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENGINE_STORAGE_KEY, __resetEngineChoice, chooseEngine, getEnginePreference, setEnginePreference } from "../site/lib/editor/engine";
import { clampDiagnostic, exposeEditor, lineDiagnosticRange, syncDiagnostics, type EditorApi } from "../site/lib/editor/api";

afterEach(() => { __resetEngineChoice(); localStorage.clear(); window.history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("engine choice", () => {
  it("touch (coarse pointer) gets CodeMirror, a fine pointer gets Monaco", () => {
    expect(chooseEngine({ coarsePointer: true })).toBe("codemirror");
    expect(chooseEngine({ coarsePointer: false })).toBe("monaco");
    expect(chooseEngine({})).toBe("monaco");
  });
  it("localStorage overrides the device; auto or junk means automatic", () => {
    expect(chooseEngine({ coarsePointer: true, stored: "monaco" })).toBe("monaco");
    expect(chooseEngine({ coarsePointer: false, stored: "codemirror" })).toBe("codemirror");
    expect(chooseEngine({ coarsePointer: true, stored: "auto" })).toBe("codemirror");
    expect(chooseEngine({ coarsePointer: false, stored: "vim" })).toBe("monaco");
  });
  it("the URL parameter wins over storage and device", () => {
    expect(chooseEngine({ search: "?editor=codemirror", stored: "monaco" })).toBe("codemirror");
    expect(chooseEngine({ search: "?x=1&editor=monaco", coarsePointer: true, stored: "codemirror" })).toBe("monaco");
    expect(chooseEngine({ search: "?editor=cm" })).toBe("codemirror");
    expect(chooseEngine({ search: "?editor=bogus", coarsePointer: true })).toBe("codemirror");
  });
  it("reads the browser: matchMedia, storage, and remembers the URL choice across client navigation", () => {
    const mm = vi.fn((q: string) => ({ matches: q === "(pointer: coarse)", media: q }));
    const before = window.matchMedia;
    window.matchMedia = mm as never;
    expect(chooseEngine()).toBe("codemirror");
    expect(mm).toHaveBeenCalledWith("(pointer: coarse)");
    localStorage.setItem(ENGINE_STORAGE_KEY, "monaco");
    expect(chooseEngine()).toBe("monaco");
    window.history.replaceState(null, "", "/questions/q01?editor=codemirror");
    expect(chooseEngine()).toBe("codemirror");
    window.history.replaceState(null, "", "/questions/q02"); // SPA navigation drops the parameter
    expect(chooseEngine()).toBe("codemirror");
    window.matchMedia = before;
  });
  it("saves and clears the preference", () => {
    expect(getEnginePreference()).toBe("auto");
    setEnginePreference("codemirror");
    expect(localStorage.getItem(ENGINE_STORAGE_KEY)).toBe("codemirror");
    expect(getEnginePreference()).toBe("codemirror");
    setEnginePreference("auto");
    expect(localStorage.getItem(ENGINE_STORAGE_KEY)).toBeNull();
  });
});

describe("diagnostics API helpers", () => {
  it("clamps to the text and widens a zero-width range", () => {
    expect(clampDiagnostic({ from: 2, to: 2, severity: "error", message: "m" }, 10)).toMatchObject({ from: 2, to: 3 });
    expect(clampDiagnostic({ from: 8, to: 50, severity: "error", message: "m" }, 10)).toMatchObject({ from: 8, to: 10 });
    expect(clampDiagnostic({ from: 10, to: 10, severity: "error", message: "m" }, 10)).toMatchObject({ from: 9, to: 10 });
    expect(clampDiagnostic({ from: -3, to: 1, severity: "info", message: "m" }, 10)).toMatchObject({ from: 0, to: 1 });
  });
  it("a 1-based line becomes its range from the first non-blank character", () => {
    const text = "a = 1\n    print(b)\nz";
    expect(lineDiagnosticRange(text, 2)).toEqual({ from: 10, to: 18 });
    expect(text.slice(10, 18)).toBe("print(b)");
    expect(lineDiagnosticRange(text, 3)).toEqual({ from: 19, to: 20 });
    expect(lineDiagnosticRange(text, 4)).toBeNull();
    expect(lineDiagnosticRange(text, 0)).toBeNull();
  });
  it("syncDiagnostics replaces changed owners and clears removed ones", () => {
    const calls: [string, number][] = [];
    const api = { setDiagnostics: (o: string, l: unknown[]) => calls.push([o, l.length]) } as unknown as EditorApi;
    const a = [{ from: 0, to: 1, severity: "error" as const, message: "x" }];
    let prev = syncDiagnostics(api, { "sql-prepare": a, py: [] }, undefined);
    expect(calls).toEqual([["sql-prepare", 1], ["py", 0]]);
    calls.length = 0;
    prev = syncDiagnostics(api, { "sql-prepare": a }, prev);
    expect(calls).toEqual([["py", 0]]);
    calls.length = 0;
    syncDiagnostics(api, undefined, prev);
    expect(calls).toEqual([["sql-prepare", 0]]);
  });
  it("exposes editors on window.__dfEditors and removes them", () => {
    const api = { engine: "codemirror" } as EditorApi;
    const off = exposeEditor(api);
    expect((window as unknown as { __dfEditors: EditorApi[] }).__dfEditors).toContain(api);
    off();
    expect((window as unknown as { __dfEditors: EditorApi[] }).__dfEditors).not.toContain(api);
  });
});
