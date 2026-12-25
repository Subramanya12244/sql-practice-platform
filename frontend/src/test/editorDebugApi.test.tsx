// The Debug Studio methods of the CodeMirror EditorApi (lib/editor/cm/CmEditor.tsx + cm/debugGutter.ts), in jsdom: document
// version, breakpoint gutter (marks + toggle), execution line / inspect range decorations, one-undo applyEdits with stale refusal,
// the `sql-lint` owner and its quick-fix button. Monaco is not loaded in jsdom; monacoApi.ts mirrors this logic.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { undo } from "@codemirror/commands";
import { CmEditor } from "../site/lib/editor/cm/CmEditor";
import { diagnosticRow } from "../site/lib/editor/cm/diagnostics";
import type { EditorApi } from "../site/lib/editor/api";

// jsdom has no layout: scrolling a line into view makes CodeMirror measure text ranges, which jsdom's Range cannot do.
beforeAll(() => {
  const proto = Range.prototype as unknown as { getClientRects?: () => DOMRectList; getBoundingClientRect?: () => DOMRect };
  proto.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  proto.getBoundingClientRect ??= () => new DOMRect(0, 0, 0, 0);
});

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function mount(value = "SELECT 1\nFROM t\nWHERE a = 1", language: "sql" | "python" = "sql") {
  let api: EditorApi | null = null;
  const onChange = vi.fn();
  const utils = render(<CmEditor value={value} onChange={onChange} language={language} label="Editor" height={200} bridge={false} onApi={(a) => { api = a; }} />);
  const view = () => EditorView.findFromDOM(utils.container.querySelector(".cm-editor") as HTMLElement)!;
  return { ...utils, onChange, api: () => api!, view };
}

describe("CodeMirror Debug Studio API", () => {
  it("getVersion increments on every document change (API, typing, a new value prop) and not on selection", () => {
    const { api, view, rerender } = mount();
    const v0 = api().getVersion!();
    act(() => api().setValue("SELECT 2"));
    expect(api().getVersion!()).toBe(v0 + 1);
    act(() => view().dispatch({ changes: { from: 0, insert: "x" }, userEvent: "input.type" }));
    expect(api().getVersion!()).toBe(v0 + 2);
    act(() => api().setSelection(1));
    expect(api().getVersion!()).toBe(v0 + 2);
    rerender(<CmEditor value="SELECT 3" onChange={() => {}} language="sql" label="Editor" height={200} bridge={false} />);
    expect(api().getVersion!()).toBe(v0 + 3);
  });

  it("no breakpoint gutter until it is used; setGutterMarks draws titled glyphs and replaces the previous set", () => {
    const { api, container } = mount();
    expect(container.querySelector(".cm-df-bp-gutter")).toBeNull();
    act(() => api().setGutterMarks!([{ line: 1, kind: "breakpoint" }, { line: 3, kind: "conditional" }, { line: 99, kind: "breakpoint" }]));
    expect(container.querySelector(".cm-df-bp-gutter")).not.toBeNull();
    const marks = [...container.querySelectorAll<HTMLElement>(".cm-df-bp")];
    expect(marks.map((m) => m.title)).toEqual(["Breakpoint on line 1", "Conditional breakpoint on line 3"]);
    expect(marks[1].className).toContain("cm-df-bp--conditional");
    act(() => api().setGutterMarks!([{ line: 2, kind: "logpoint" }]));
    expect([...container.querySelectorAll<HTMLElement>(".cm-df-bp")].map((m) => m.title)).toEqual(["Logpoint on line 2"]);
    act(() => api().setGutterMarks!([]));
    expect(container.querySelectorAll(".cm-df-bp")).toHaveLength(0);
    expect(document.querySelector("style[data-df-debug-styles]")).not.toBeNull();
  });

  it("a gutter mousedown calls the toggle listeners with the 1-based line; a tap toggles once; unsubscribe stops it", () => {
    const { api, container } = mount();
    const fn = vi.fn();
    let off = () => {};
    act(() => { off = api().onGutterToggle!(fn); });
    const cell = container.querySelector(".cm-df-bp-gutter .cm-gutterElement:not([style*='visibility'])") ?? container.querySelector(".cm-df-bp-gutter .cm-gutterElement");
    expect(cell).not.toBeNull();
    act(() => { cell!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })); });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(1);
    // Touch: pointerdown toggles, the compatibility mousedown that follows is ignored.
    const tap = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
    Object.defineProperty(tap, "pointerType", { value: "touch" });
    act(() => { cell!.dispatchEvent(tap); cell!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })); });
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
    act(() => { cell!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })); });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("caretLine is the caret's 1-based line", () => {
    const { api } = mount();
    act(() => api().setSelection(12));
    expect(api().caretLine!()).toBe(2);
  });

  it("setExecutionLine adds a line class (current / exception) and null clears; out-of-range lines clear", () => {
    const { api, container } = mount();
    act(() => api().setExecutionLine!(2));
    const lines = () => [...container.querySelectorAll<HTMLElement>(".cm-line")];
    expect(lines()[1].classList.contains("df-exec-line")).toBe(true);
    expect(lines()[1].classList.contains("df-exec-line--exception")).toBe(false);
    act(() => api().setExecutionLine!(3, "exception"));
    expect(lines()[1].classList.contains("df-exec-line")).toBe(false);
    expect(lines()[2].classList.contains("df-exec-line--exception")).toBe(true);
    act(() => api().setExecutionLine!(null));
    expect(container.querySelector(".df-exec-line")).toBeNull();
    act(() => api().setExecutionLine!(42));
    expect(container.querySelector(".df-exec-line")).toBeNull();
    // Highlights alone do not add the breakpoint gutter.
    expect(container.querySelector(".cm-df-bp-gutter")).toBeNull();
  });

  it("setInspectRange marks the fragment and null clears; revealRange selects", () => {
    const text = "SELECT 1\nFROM t\nWHERE a = 1";
    const { api, container } = mount(text);
    const from = text.indexOf("WHERE");
    act(() => api().setInspectRange!({ from, to: text.length }));
    expect(container.querySelector(".df-inspect-range")?.textContent).toBe("WHERE a = 1");
    act(() => api().setInspectRange!(null));
    expect(container.querySelector(".df-inspect-range")).toBeNull();
    act(() => api().revealRange!(9, 13));
    expect(api().getSelection()).toEqual({ from: 9, to: 13 });
  });

  it("applyEdits: several edits are one undo step, reported through onChange; a stale version is refused", () => {
    const { api, view, onChange } = mount("SELECT a FROM t");
    act(() => view().dispatch({ changes: { from: 15, insert: " x" }, userEvent: "input.type" }));
    const v = api().getVersion!();
    let ok = false;
    act(() => { ok = api().applyEdits!([{ from: 14, to: 15, text: "u" }, { from: 7, to: 8, text: "b" }], v); });
    expect(ok).toBe(true);
    expect(api().getValue()).toBe("SELECT b FROM u x");
    expect(onChange).toHaveBeenLastCalledWith("SELECT b FROM u x");
    act(() => { undo(view()); });
    expect(api().getValue()).toBe("SELECT a FROM t x");
    // The text moved on since `v`: refused, nothing changes.
    act(() => { ok = api().applyEdits!([{ from: 0, to: 6, text: "select" }], v); });
    expect(ok).toBe(false);
    expect(api().getValue()).toBe("SELECT a FROM t x");
    // Overlapping edits are refused.
    act(() => { ok = api().applyEdits!([{ from: 0, to: 4, text: "a" }, { from: 2, to: 6, text: "b" }]); });
    expect(ok).toBe(false);
  });

  it("sql-lint publishes a versioned NULL-comparison warning, and the hover's fix button applies it as one undo", () => {
    vi.useFakeTimers();
    const text = "SELECT * FROM t WHERE a = NULL";
    const { api, view } = mount(text);
    act(() => { vi.advanceTimersByTime(600); });
    const lint = api().getDiagnostics().filter((d) => d.owner === "sql-lint");
    expect(lint).toHaveLength(1);
    expect(lint[0]).toMatchObject({ code: "sql-null-compare", severity: "warning", version: api().getVersion!() });
    expect(lint[0].fixes?.[0].title).toBe("Replace with IS NULL");
    // Applying the fix through the API with the diagnostic's version (what the tooltip button does).
    let ok = false;
    act(() => { ok = api().applyEdits!(lint[0].fixes![0].edits, lint[0].version); });
    expect(ok).toBe(true);
    expect(api().getValue()).toBe("SELECT * FROM t WHERE a IS NULL");
    act(() => { undo(view()); });
    expect(api().getValue()).toBe(text);
    act(() => { vi.advanceTimersByTime(600); });
    expect(api().getDiagnostics().filter((d) => d.owner === "sql-lint")).toHaveLength(1);
  });

  it("the diagnostic hover shows code, explanation, related places and fix buttons; a stale fix is refused with a note", () => {
    vi.useFakeTimers();
    const text = "SELECT * FROM t\nWHERE a = NULL";
    const { api } = mount(text);
    act(() => { vi.advanceTimersByTime(600); });
    const d = { ...api().getDiagnostics().find((x) => x.owner === "sql-lint")!, related: [{ from: 0, to: 6, message: "query starts here" }] };
    const row = diagnosticRow(EditorView.findFromDOM(document.querySelector(".cm-editor") as HTMLElement)!, d);
    expect(row.textContent).toContain("(lint sql-null-compare)");
    expect(row.querySelector(".cm-df-diag-explain")?.textContent).toMatch(/NULL means unknown/);
    expect(row.querySelector(".cm-df-diag-related")?.textContent).toBe("Line 1: query starts here");
    const btn = row.querySelector<HTMLButtonElement>("button.cm-df-fix")!;
    expect(btn.textContent).toBe("Replace with IS NULL");
    act(() => btn.click());
    expect(api().getValue()).toBe("SELECT * FROM t\nWHERE a IS NULL");
    // Clicking again: the text has moved on from the diagnostic's version, so nothing is applied.
    act(() => btn.click());
    expect(api().getValue()).toBe("SELECT * FROM t\nWHERE a IS NULL");
    expect(row.querySelector("[role=status]")?.textContent).toMatch(/text changed/);
  });

  it("Python editors are not linted as SQL", () => {
    vi.useFakeTimers();
    const { api } = mount("x = None\nif x == None:\n    pass", "python");
    act(() => { vi.advanceTimersByTime(600); });
    expect(api().getDiagnostics()).toEqual([]);
  });
});
