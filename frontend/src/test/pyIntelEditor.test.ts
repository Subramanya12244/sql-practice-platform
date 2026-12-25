// Python intelligence through CodeMirror (lib/editor/cm/python.ts): the completion source with runtime columns, and the
// signature-help tooltip from pythonExtras() (shown while the caret is inside a call, Escape closes it, not hover-only).
import { afterEach, describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, runScopeHandlers } from "@codemirror/view";
import { CompletionContext } from "@codemirror/autocomplete";
import { pythonCompletionSource, pythonExtras, pythonOptions } from "../site/lib/editor/cm/python";
import { clearRuntimeColumns, setRuntimeColumns } from "../site/lib/pyIntel/runtimeColumns";

afterEach(() => clearRuntimeColumns());

const sourceAt = (text: string, explicit = false) => {
  const pos = text.indexOf("|");
  return pythonCompletionSource(new CompletionContext(EditorState.create({ doc: text.replace("|", "") }), pos, explicit));
};

function viewAt(text: string) {
  const pos = text.indexOf("|");
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  const view = new EditorView({ parent, state: EditorState.create({ doc: text.replace("|", ""), selection: EditorSelection.cursor(pos), extensions: pythonExtras() }) });
  return view;
}
const sigText = (view: EditorView) => view.dom.querySelector(".cm-py-sig")?.textContent ?? null;

describe("CodeMirror Python completion", () => {
  it("members open right after `.` for a known DataFrame, not for unknown receivers", () => {
    const r = sourceAt("import pandas as pd\ndf = pd.read_csv('a.csv')\ndf.|");
    expect(r?.options.map((o) => o.label)).toEqual(expect.arrayContaining(["dropna", "merge"]));
    expect(r?.options.find((o) => o.label === "merge")?.type).toBe("method");
    expect(sourceAt("thing.|")).toBeNull();
  });
  it("columns inside `df[\"` come from the recorded run only", () => {
    const doc = "import pandas as pd\ndf = pd.read_csv('a.csv')\ndf[\"c|";
    expect(sourceAt(doc)).toBeNull();
    setRuntimeColumns("main.py", { df: ["city", "country"] });
    const r = sourceAt(doc);
    expect(r?.options.map((o) => o.label)).toEqual(["city", "country"]);
    expect(r?.options[0].detail).toBe("column · from your last run");
    expect(r?.from).toBe(doc.indexOf("c|"));
  });
  it("older call shape still works", () => {
    expect(pythonOptions("import numpy as np\n", "np.").map((o) => o.label)).toContain("array");
  });
});

describe("CodeMirror Python signature help", () => {
  it("shows while the caret is inside a call, with the active parameter marked", () => {
    const view = viewAt("def area(w, h=1):\n    return w * h\narea(2, |)");
    view.dispatch({ selection: { anchor: view.state.selection.main.head } });
    expect(sigText(view)).toContain("area(w, h=1)");
    expect(view.dom.querySelector(".cm-py-sig-active")?.textContent).toBe("h=1");
    expect(view.dom.querySelector(".cm-py-sig")?.getAttribute("aria-live")).toBe("polite");
    view.destroy();
  });
  it("Escape closes it for this call; leaving and re-entering the call needs Ctrl-Shift-Space or a new call", () => {
    const view = viewAt("print(1, |)");
    view.dispatch({ selection: { anchor: view.state.selection.main.head } });
    expect(sigText(view)).toContain("print(");
    const esc = new KeyboardEvent("keydown", { key: "Escape" });
    expect(runScopeHandlers(view, esc, "editor")).toBe(true);
    expect(sigText(view)).toBeNull();
    // Typing inside the same call keeps it closed.
    view.dispatch({ changes: { from: view.state.selection.main.head, insert: "2" }, selection: { anchor: view.state.selection.main.head + 1 } });
    expect(sigText(view)).toBeNull();
    // Escape with nothing open is left for other handlers.
    expect(runScopeHandlers(view, new KeyboardEvent("keydown", { key: "Escape" }), "editor")).toBe(false);
    expect(runScopeHandlers(view, new KeyboardEvent("keydown", { key: " ", code: "Space", ctrlKey: true, shiftKey: true }), "editor")).toBe(true);
    expect(sigText(view)).toContain("print(");
    view.destroy();
  });
  it("hides outside a call", () => {
    const view = viewAt("x = 1|");
    view.dispatch({ selection: { anchor: 5 } });
    expect(sigText(view)).toBeNull();
    view.destroy();
  });
});
