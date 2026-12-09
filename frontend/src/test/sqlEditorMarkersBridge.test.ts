import { afterEach, describe, expect, it, vi } from "vitest";
import { __resetBridge, emitEditorCursor, highlightRanges, insertAtCursor, onEditorCursor, registerEditor, type EditorHandle } from "../site/lib/sqlEditor/editorBridge";
import { engineMarker, parserMarkers, tokenRangeAt } from "../site/lib/sqlEditor/markers";
import { shortcutFor } from "../site/lib/sqlEditor/shortcuts";

afterEach(() => __resetBridge());

describe("engine markers use PostgreSQL's position", () => {
  it("marks the token at the reported position, also when the name repeats", () => {
    const text = "SELECT nme, nme FROM customers";
    const m = engineMarker(text, { sql: text, position: 13, message: 'column "nme" does not exist' });
    expect(m && text.slice(m.start, m.end)).toBe("nme");
    expect(m?.start).toBe(12);
    expect(m?.source).toBe("engine");
  });
  it("shifts by where the executed text sits (run selection, one statement)", () => {
    const text = "SELECT 1;\nSELECT *\nFORM customers;";
    const m = engineMarker(text, { sql: "SELECT *\nFORM customers;", position: 10, message: "syntax error at or near \"FORM\"", offset: 10 });
    expect(m && text.slice(m.start, m.end)).toBe("FORM");
  });
  it("labels recovered positions and refuses text it cannot locate", () => {
    expect(engineMarker("SELECT x", { sql: "SELECT x", position: 8, message: "m", exact: false })?.source).toBe("heuristic");
    expect(engineMarker("SELECT y", { sql: "SELECT x", position: 8, message: "m" })).toBeNull();
    expect(engineMarker("SELECT y", { sql: "SELECT y", position: 0, message: "m" })).toBeNull();
  });
  it("token ranges handle strings and quoted names", () => {
    const t = `SELECT 'a b', "Odd Name" FROM t`;
    expect(t.slice(tokenRangeAt(t, 9).start, tokenRangeAt(t, 9).end)).toBe("'a b'");
    expect(t.slice(tokenRangeAt(t, 15).start, tokenRangeAt(t, 15).end)).toBe('"Odd Name"');
  });
  it("parser diagnostics: syntax as errors, scope as warnings, clamped to the text", () => {
    const ms = parserMarkers([
      { severity: "error", source: "syntax", message: "syntax error", range: { start: 3, end: 99 } },
      { severity: "error", source: "scope", message: "unknown alias", range: { start: 0, end: 1 } },
      { severity: "info", source: "structure", message: "fallback", range: { start: 0, end: 1 } },
    ], 10);
    expect(ms).toEqual([
      { start: 3, end: 10, message: "syntax error", severity: "error", source: "parser" },
      { start: 0, end: 1, message: "unknown alias", severity: "warning", source: "parser" },
    ]);
  });
  it("an error at the end of input marks the last token, not an empty range", () => {
    const t = "SELECT product_name FROM products WHERE  -- todo";
    const [m] = parserMarkers([{ severity: "error", source: "syntax", message: "syntax error at end of input", range: { start: t.length, end: t.length } }], t);
    expect(t.slice(m.start, m.end)).toBe("WHERE");
  });
});

function fakeEditor(text: string): EditorHandle & { decorated: unknown[]; inserted: string[] } {
  const h = { id: "e1", decorated: [] as unknown[], inserted: [] as string[], getText: () => text, decorate: (r: unknown) => { h.decorated.push(r); }, reveal: vi.fn(), focus: vi.fn(), insert: (t: string) => { h.inserted.push(t); } };
  return h;
}

describe("editor ⇄ visualizer bridge", () => {
  it("highlights ranges of the analysed text and reveals the first", () => {
    const ed = fakeEditor("SELECT a FROM t;");
    registerEditor(ed);
    expect(highlightRanges("SELECT a FROM t", [{ start: 9, end: 15 }])).toBe("ok");
    expect(ed.decorated).toEqual([[{ start: 9, end: 15 }]]);
    expect(ed.reveal).toHaveBeenCalledWith(9);
  });
  it("shifts ranges when the analysed text is a unique part of the editor text", () => {
    const ed = fakeEditor("-- note\nSELECT a FROM t");
    registerEditor(ed);
    expect(highlightRanges("SELECT a FROM t", [{ start: 0, end: 6 }])).toBe("ok");
    expect(ed.decorated[0]).toEqual([{ start: 8, end: 14 }]);
  });
  it("does nothing (stale) once the editor text changed", () => {
    const ed = fakeEditor("SELECT b FROM t");
    registerEditor(ed);
    expect(highlightRanges("SELECT a FROM t", [{ start: 0, end: 6 }])).toBe("stale");
    expect(ed.decorated).toEqual([[]]);
  });
  it("reports cursor events to listeners and inserts at the cursor", () => {
    const seen: number[] = [];
    const off = onEditorCursor((e) => seen.push(e.offset));
    emitEditorCursor({ editorId: "e1", sql: "x", offset: 1, selection: null });
    off();
    emitEditorCursor({ editorId: "e1", sql: "x", offset: 2, selection: null });
    expect(seen).toEqual([1]);
    expect(insertAtCursor("orders")).toBe(false);
    const ed = fakeEditor("");
    registerEditor(ed);
    expect(insertAtCursor("orders")).toBe(true);
    expect(ed.inserted).toEqual(["orders"]);
  });
});

describe("shortcuts", () => {
  const k = (o: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }>) => shortcutFor({ key: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
  it("maps the editor keys", () => {
    expect(k({ key: "Enter", metaKey: true })).toBe("run-all");
    expect(k({ key: "Enter", ctrlKey: true, shiftKey: true })).toBe("run-selection");
    expect(k({ key: "F", shiftKey: true, altKey: true })).toBe("format");
    expect(k({ key: "Enter" })).toBeNull();
  });
});
