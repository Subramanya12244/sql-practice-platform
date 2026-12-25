// Python Debug Studio visuals (components/debug/python/*) and the shell polish (DebugStudio.tsx), on canned DebugState values.
// The adapter is a fake that also implements the PyInspector extension (lib/debug/dataInspect.ts), as the real one does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DebugStudio from "../site/components/debug/DebugStudio";
import { clearBreakpointMemory } from "../site/components/debug/useBreakpoints";
import { DataPanel, ExceptionPanel, FramesPanel, VariablesPanel, parseTraceback, recursionLevels } from "../site/components/debug/python";
import type { InspectVariable, PyInspector, PySnapshot } from "../site/lib/debug/dataInspect";
import { NO_CAPABILITIES, emptyState, type DebugAdapter, type DebugCapabilities, type DebugDataPreview, type DebugFrame, type DebugState, type DebugVariable } from "../site/lib/debug/types";
import { lineDiagnosticRange, type EditorApi } from "../site/lib/editor/api";
import { clearRuntimeColumns, getRuntimeColumns } from "../site/lib/pyIntel/runtimeColumns";

vi.mock("../site/lib/debug/load", () => ({ loadDebugAdapter: vi.fn(() => Promise.reject(new Error("not used in tests"))) }));

let wideScreen = true;
beforeEach(() => {
  clearBreakpointMemory();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: q.includes("min-width: 1024px") ? wideScreen : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(() => { cleanup(); wideScreen = true; clearRuntimeColumns(); });

const PY_CAPS: DebugCapabilities = { ...NO_CAPABILITIES, breakpoints: true, conditionalBreakpoints: true, hitCountBreakpoints: true, logpoints: true, stepInto: true, stepOver: true, stepOut: true, stepBack: true, variableInspection: true, stackInspection: true, traceReplay: true };

const frame = (rows: string[][], cols = ["qty", "price"], extra: Partial<DebugDataPreview> = {}): DebugDataPreview => ({
  kind: "dataframe", shape: [rows.length, cols.length], columns: cols, dtypes: cols.map(() => "int64"), index: rows.map((_, i) => String(i)), rows, missing: cols.map(() => 0), truncated: false, ...extra,
});
const BEFORE = frame([["2", "3"], ["1", "4"]]);
const AFTER = frame([["2", "3", "6"], ["1", "4", "4"]], ["qty", "price", "total"]);

function snap(variable: InspectVariable, step: number, line: number, ranLines = [{ line }]): PySnapshot {
  return { step, line, variable, nextStep: step + 1, ranLines, gap: false };
}

/* ───────────── variables + watches ───────────── */

describe("VariablesPanel", () => {
  const vars: InspectVariable[] = [
    { name: "items", type: "list", value: "[{...}, {...}]", scope: "argument" },
    { name: "total", type: "int", value: "6", scope: "local", change: "changed" },
    { name: "it", type: "dict", value: "{'qty': 2}", scope: "local", change: "new" },
    { name: "big", type: "list", value: "[0, 1, 2, …]", scope: "local", truncated: true, size: 40, children: Array.from({ length: 12 }, (_, i) => ({ name: `[${i}]`, type: "int", value: String(i) })) },
    { name: "LIMIT", type: "int", value: "10", scope: "global" },
  ];

  it("groups by scope with counts, marks changes in text and shows truncation as 'N of M items shown' on expand", () => {
    render(<VariablesPanel variables={vars} notes={[]} status="paused" />);
    for (const [title, n] of [["Arguments", "1"], ["Locals", "3"], ["Globals", "1"]]) {
      const h = screen.getByRole("heading", { name: new RegExp(`^${title}`) });
      expect(h.textContent).toBe(`${title}, ${n}`);
      expect(screen.getByRole("tree", { name: new RegExp(`^${title}`) })).toBeInTheDocument();
    }
    expect(screen.getByText("changed")).toBeInTheDocument();
    expect(screen.getByText("new")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Expand big" }));
    expect(screen.getByText("(12 of 40 items shown)")).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: /big/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("pins watches (session state owned by the caller) and says 'not defined here' for a missing name", () => {
    const onWatchesChange = vi.fn();
    const { rerender } = render(<VariablesPanel variables={vars} notes={[]} status="paused" watches={[]} onWatchesChange={onWatchesChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Watch total" }));
    expect(onWatchesChange).toHaveBeenLastCalledWith(["total"]);
    fireEvent.change(screen.getByLabelText("Variable name to watch"), { target: { value: "a + b" } });
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(screen.getByText(/do not evaluate expressions/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Variable name to watch"), { target: { value: "result" } });
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(onWatchesChange).toHaveBeenLastCalledWith(["result"]);

    rerender(<VariablesPanel variables={vars} notes={[]} status="paused" watches={["total", "result"]} onWatchesChange={onWatchesChange} />);
    const rows = screen.getAllByTestId("debug-watch");
    expect(rows[0]).toHaveTextContent("total");
    expect(rows[0]).toHaveTextContent("6");
    expect(rows[1]).toHaveTextContent("result");
    expect(rows[1]).toHaveTextContent("not defined here");
    expect(screen.getByRole("button", { name: "Stop watching total", pressed: true })).toBeInTheDocument();
    fireEvent.click(within(rows[1]).getByRole("button", { name: "Stop watching result" }));
    expect(onWatchesChange).toHaveBeenLastCalledWith(["total"]);
  });

  it("fetches the previous value on demand and copies a value", async () => {
    const inspector: PyInspector = { snapshotBefore: vi.fn(() => snap({ name: "total", type: "int", value: "2" }, 3, 4)) };
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<VariablesPanel variables={vars} notes={[]} status="paused" position={5} frameId="f1" inspector={inspector} />);
    fireEvent.click(screen.getByRole("button", { name: "Previous value of total" }));
    expect(inspector.snapshotBefore).toHaveBeenCalledWith("total", 5, "f1", { changedOnly: true });
    expect(screen.getByTestId("debug-prev-value")).toHaveTextContent("Before: 2 (step 4, line 4)");
    // Only changed variables offer it.
    expect(screen.queryByRole("button", { name: "Previous value of it" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copy the value of total" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("6"));
    expect(await screen.findByText("Copied the value of total.")).toBeInTheDocument();
  });

  it("states loading, empty, error and unsupported in plain words", () => {
    const { rerender } = render(<VariablesPanel variables={[]} notes={[]} status="idle" />);
    expect(screen.getByText("Set a breakpoint by clicking the gutter, or press Start to stop at the first line.")).toBeInTheDocument();
    rerender(<VariablesPanel variables={[]} notes={[]} status="initializing" />);
    expect(screen.getByRole("status")).toHaveTextContent("Recording the run");
    rerender(<VariablesPanel variables={[]} notes={[]} status="failed" />);
    expect(screen.getByText(/the run stopped before anything was recorded/)).toBeInTheDocument();
    rerender(<VariablesPanel variables={[]} notes={[]} status="paused" supported={false} />);
    expect(screen.getByText("This debugger does not inspect variables.")).toBeInTheDocument();
  });
});

/* ───────────── call stack ───────────── */

describe("FramesPanel", () => {
  const frames: DebugFrame[] = [
    { id: "f3", name: "fact", line: 2, current: true, args: [{ name: "n", value: "1" }], returnValue: "1" },
    { id: "f2", name: "fact", line: 4, current: false, args: [{ name: "n", value: "2" }] },
    { id: "f1", name: "helper", file: "helper.py", line: 7, current: false },
    { id: "f0", name: "<module>", line: 9, current: false },
  ];

  it("shows arguments, return value, recursion levels and the file of a frame in another file", () => {
    const onSelect = vi.fn();
    render(<FramesPanel frames={frames} onSelect={onSelect} disabled={false} activeFile="main.py" />);
    expect(recursionLevels(frames).map((l) => `${l.level}/${l.of}`)).toEqual(["2/2", "1/2", "1/1", "1/1"]);
    expect(screen.getByTestId("debug-recursion")).toHaveTextContent("Recursion: fact is on the stack 2 times.");
    expect(screen.getByText("level 2 of 2")).toBeInTheDocument();
    expect(screen.getByTestId("debug-return")).toHaveTextContent("returns 1");
    const helper = screen.getByRole("button", { name: /helper/ });
    expect(helper).toHaveTextContent("in helper.py, line 7");
    expect(screen.getByRole("button", { name: /main program/ })).toHaveTextContent("line 9");
    fireEvent.click(helper);
    expect(onSelect).toHaveBeenCalledWith("f1");
    expect(screen.getByRole("button", { name: /Selected:/ })).toHaveAttribute("aria-pressed", "true");
  });
});

/* ───────────── exception ───────────── */

describe("ExceptionPanel", () => {
  const source = "def f(x):\n    return 10 / x\n\nprint(f(0))\n";
  const error = {
    type: "ZeroDivisionError", message: "division by zero", location: { line: 2 }, explanation: "x is 0 here, and dividing by zero is not defined.",
    raw: 'Traceback (most recent call last):\n  File "main.py", line 4, in <module>\n  File "main.py", line 2, in f\n  File "helper.py", line 1, in g\nZeroDivisionError: division by zero',
  };

  it("parses the learner frames and makes those in the shown file clickable", () => {
    expect(parseTraceback(error.raw)).toEqual([{ file: "main.py", line: 4, fn: "<module>" }, { file: "main.py", line: 2, fn: "f" }, { file: "helper.py", line: 1, fn: "g" }]);
    const revealRange = vi.fn();
    const api = { revealRange } as unknown as EditorApi;
    const locals: DebugVariable[] = Array.from({ length: 10 }, (_, i) => ({ name: `v${i}`, type: "int", value: String(i) }));
    render(<ExceptionPanel error={error} source={source} editorApi={api} activeFile="main.py" stale={false} atException variables={locals} />);
    expect(screen.getByText("What this means")).toBeInTheDocument();
    const at = (line: number) => { const r = lineDiagnosticRange(source, line)!; return [r.from, r.to]; };
    fireEvent.click(screen.getByRole("button", { name: "Go to line 2" }));
    expect(revealRange).toHaveBeenLastCalledWith(...at(2));
    fireEvent.click(screen.getByRole("button", { name: "Show main program, line 4 in the editor" }));
    expect(revealRange).toHaveBeenLastCalledWith(...at(4));
    expect(screen.getByText("g(), line 1 in helper.py")).toBeInTheDocument(); // another file: text, not a button
    expect(screen.getByRole("heading", { name: /Values at the exception/ })).toHaveTextContent("8 of 10");
    expect(within(screen.getByTestId("debug-exc-locals")).getAllByRole("term")).toHaveLength(8);
    expect(screen.getByText("Raw traceback")).toBeInTheDocument();
  });

  it("offers a jump back to the exception step when the learner moved away", () => {
    const onGo = vi.fn();
    render(<ExceptionPanel error={error} source={source} editorApi={null} activeFile="main.py" stale={false} atException={false} onGoToException={onGo} />);
    expect(screen.queryByTestId("debug-exc-locals")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show the exception step" }));
    expect(onGo).toHaveBeenCalled();
    cleanup();
    render(<ExceptionPanel error={null} source="" editorApi={null} stale={false} />);
    expect(screen.getByText(/No errors/)).toBeInTheDocument();
  });
});

/* ───────────── data inspector ───────────── */

describe("DataPanel", () => {
  const source = "import pandas as pd\ndf = pd.DataFrame({'qty': [2, 1], 'price': [3, 4]})\ndf = df.assign(total=df.qty * df.price)\nprint(df)\n";
  const lineText = (line: number) => source.split("\n")[line - 1] ?? null;

  it("shows the column added by assign, the method hint, the scope label and before/after tables", () => {
    const inspector: PyInspector = { snapshotBefore: vi.fn(() => snap({ name: "df", type: "DataFrame", value: "DataFrame", data: BEFORE }, 2, 3)) };
    render(<DataPanel variables={[{ name: "df", type: "DataFrame", value: "DataFrame", data: AFTER }]} position={3} inspector={inspector} location={{ line: 4 }} lineText={lineText} selected={null} onSelect={() => {}} />);
    expect(screen.getByTestId("debug-data-diff")).toHaveTextContent("Changes since step 3 (line 3)");
    expect(screen.getByTestId("debug-data-facts")).toHaveTextContent("Added column: total");
    expect(screen.getByTestId("debug-data-facts")).toHaveTextContent("Shape (2, 2) → (2, 3) (+1 columns)");
    expect(screen.getByTestId("debug-data-hints")).toHaveTextContent("likely from assign on line 3");
    expect(screen.getByTestId("debug-data-scope")).toHaveTextContent("Compared within the recorded preview (first 10 rows × 8 columns)");
    expect(screen.getByText("Before · step 3")).toBeInTheDocument();
    expect(screen.getByText("After · step 4")).toBeInTheDocument();
    expect(screen.getByText("added")).toBeInTheDocument(); // the new column is labelled in text in the after table
  });

  it("falls back to the last different snapshot, says when there is none, and links chained pipelines to the data visualizer", () => {
    const chained = "out = df.dropna().groupby('qty').sum()";
    const inspector: PyInspector = {
      snapshotBefore: vi.fn((_n: string, _s: number, _f?: string, o?: { changedOnly?: boolean }) => o?.changedOnly
        ? snap({ name: "df", type: "DataFrame", value: "DataFrame", data: BEFORE }, 1, 2)
        : snap({ name: "df", type: "DataFrame", value: "DataFrame", data: AFTER }, 4, 5)),
    };
    render(<DataPanel variables={[{ name: "df", type: "DataFrame", value: "DataFrame", data: AFTER }]} position={6} inspector={inspector} location={{ line: 6 }} lineText={() => chained} selected={null} onSelect={() => {}} />);
    expect(screen.getByTestId("debug-data-diff")).toHaveTextContent("Changes since step 2 (line 2); unchanged since step 5.");
    expect(screen.getByRole("link", { name: /data visualizer shows each method step/ })).toHaveAttribute("href", "/visual/data");
    cleanup();
    const none: PyInspector = { snapshotBefore: () => null };
    render(<DataPanel variables={[{ name: "df", type: "DataFrame", value: "DataFrame", data: BEFORE }]} position={1} inspector={none} location={{ line: 3 }} lineText={lineText} selected={null} onSelect={() => {}} />);
    expect(screen.getByTestId("debug-data-first")).toHaveTextContent("First recorded value of df");
  });

  it("explains broadcasting on the current line from recorded shapes and shows an array's shape change", () => {
    const nd = (shape: number[], rows: string[][]): DebugDataPreview => ({ kind: "ndarray", shape, dtype: "int64", rows, truncated: false });
    const a = { name: "a", type: "ndarray", value: "ndarray", data: nd([3, 1], [["0"], ["1"], ["2"]]) };
    const b = { name: "b", type: "ndarray", value: "ndarray", data: nd([4], [["0", "1", "2", "3"]]) };
    const inspector: PyInspector = { snapshotBefore: vi.fn(() => snap({ ...a, data: nd([3], [["0", "1", "2"]]) }, 1, 2)) };
    const onSelect = vi.fn();
    render(<DataPanel variables={[a, b]} position={3} inspector={inspector} location={{ line: 4 }} lineText={() => "c = a + b"} selected="a" onSelect={onSelect} />);
    const exp = screen.getByTestId("debug-broadcast");
    expect(exp).toHaveTextContent("a (3, 1) and b (4,): the result has shape (3, 4).");
    expect(exp).toHaveTextContent("Explanation from recorded shapes; it is not a runtime trace of the operation.");
    expect(screen.getByTestId("debug-array-change")).toHaveTextContent("Shape (3,) → (3, 1) since step 2 (line 2): same number of elements, new shape (a reshape).");
    fireEvent.change(screen.getByLabelText("Value to inspect"), { target: { value: "b" } });
    expect(onSelect).toHaveBeenCalledWith("b");
    cleanup();
    render(<DataPanel variables={[{ ...a, data: nd([2, 3], [["1", "2", "3"]]) }, b]} position={3} inspector={null} location={{ line: 4 }} lineText={() => "c = a * b"} selected="a" onSelect={() => {}} />);
    expect(screen.getByTestId("debug-broadcast")).toHaveTextContent("not compatible (sizes 3 and 4 on the last axis are different and neither is 1)");
  });
});

/* ───────────── shell ───────────── */

function pyState(position: number, extra: Partial<DebugState> = {}): DebugState {
  return {
    ...emptyState("python", "python-replay", "paused", 0), position, total: 5, location: { line: position + 1 },
    frames: [{ id: "f1", name: "add", line: 9, current: true }, { id: "f0", name: "<module>", line: position + 1, current: false }],
    variables: [
      { name: "i", type: "int", value: String(position), change: position ? "changed" : "new", scope: "local" },
      { name: "df", type: "DataFrame", value: "DataFrame", scope: "local", data: position ? AFTER : BEFORE },
    ],
    timeline: Array.from({ length: 5 }, (_, i) => ({ index: i, kind: i === 2 ? "call" as const : "line" as const, line: i + 1, label: i === 2 ? "Call add()" : `Line ${i + 1}` })),
    logs: [],
    ...extra,
  };
}

/** A fake adapter walking a small recording; `docVersion` is copied from the start request, as real adapters do. */
function fakeAdapter() {
  let pos = 0;
  let sel = "f1";
  let doc = 0;
  const at = (i: number): DebugState => {
    pos = Math.max(0, Math.min(4, i));
    const s = pyState(pos);
    return { ...s, docVersion: doc, frames: s.frames.map((f) => ({ ...f, current: f.id === sel })) };
  };
  const a = {
    language: "python" as const, mode: "python-replay" as const, capabilities: PY_CAPS,
    start: vi.fn(async (r: { docVersion: number }) => { sel = "f1"; doc = r.docVersion; return at(0); }),
    resume: vi.fn(async () => at(pos + 2)),
    stepOver: vi.fn(async () => at(pos + 1)), stepInto: vi.fn(async () => at(pos + 1)), stepOut: vi.fn(async () => at(pos + 1)), stepBack: vi.fn(async () => at(pos - 1)),
    goTo: vi.fn(async (i: number) => at(i)),
    selectFrame: vi.fn(async (id: string) => { sel = id; return at(pos); }),
    setBreakpoints: vi.fn(async () => undefined), getVariables: vi.fn(async () => []), getFrames: vi.fn(async () => []),
    cancel: vi.fn(async () => undefined), dispose: vi.fn(async () => undefined),
    snapshotBefore: vi.fn(() => snap({ name: "df", type: "DataFrame", value: "DataFrame", data: BEFORE }, 0, 1)),
  } satisfies DebugAdapter & PyInspector;
  return a;
}

function setupShell() {
  const adapter = fakeAdapter();
  const api = {
    engine: "codemirror" as const, language: "python" as const,
    getValue: () => "", setValue: vi.fn(), getSelection: () => ({ from: 0, to: 0 }), setSelection: vi.fn(), getSelectedText: () => "", focus: vi.fn(),
    toggleComment: vi.fn(), triggerCompletion: vi.fn(), setDiagnostics: vi.fn(), getDiagnostics: () => [], completionLabels: () => [],
    getVersion: () => 1, setGutterMarks: vi.fn(), onGutterToggle: vi.fn(() => () => {}), caretLine: vi.fn(() => 1), setExecutionLine: vi.fn(), setInspectRange: vi.fn(), revealRange: vi.fn(),
  } satisfies EditorApi;
  const source = "import pandas as pd\ndf = pd.DataFrame({'qty': [2, 1]})\ndf = df.assign(total=1)\nprint(df)\nx = 1\n";
  render(<DebugStudio language="python" source={source} editorApi={api} docKey="test:pyvisual" activeFile="main.py" onClose={() => {}} loadAdapter={async () => adapter as DebugAdapter} />);
  return { adapter, api };
}
const ready = () => waitFor(() => expect(screen.getByTestId("debug-status").textContent).toMatch(/Paused/));

describe("Debug Studio shell (Python)", () => {
  it("narrow: tabs include Data when a frame holds a DataFrame; Inspect opens it; the control bar has one primary action", async () => {
    wideScreen = false;
    const { adapter } = setupShell();
    await ready();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Stack", "Variables", "Data", "Timeline", "Output", "Errors", "Breakpoints"]);
    expect(screen.getByTestId("debug-pill")).toHaveTextContent("Paused");
    const bar = screen.getByRole("toolbar", { name: "Debugger controls" });
    const primary = within(bar).getAllByRole("button").filter((b) => b.dataset.primary === "true");
    expect(primary.map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Continue to the next breakpoint"]);
    fireEvent.click(screen.getByRole("tab", { name: "Variables" }));
    fireEvent.click(screen.getByRole("button", { name: "Inspect df in the data inspector" }));
    expect(screen.getByRole("tab", { name: "Data" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("debug-data")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(screen.getByTestId("debug-data-facts")).toHaveTextContent("Added column: total"));
    expect(adapter.snapshotBefore).toHaveBeenCalledWith("df", 1, "f1");
    // The recorded DataFrame columns reach the editor's completion under the shared key `${docKey}:${activeFile}`.
    expect(getRuntimeColumns("test:pyvisual:main.py")).toEqual({ df: ["qty", "price", "total"] });
  });

  it("wide: list and timeline panels with counts beside the tabs, watches survive steps, panel sizes are not stored", async () => {
    const { api } = setupShell();
    await ready();
    expect(screen.queryByRole("tab", { name: "Stack" })).toBeNull();
    expect(screen.getByRole("heading", { name: /^Call stack/ }).textContent).toBe("Call stack, 2");
    expect(screen.getByRole("heading", { name: /^Timeline/ }).textContent).toBe("Timeline, 1 / 5");
    expect(screen.getByTestId("debug-timeline").querySelector('[data-kind="call"]')).toHaveTextContent("call");
    fireEvent.click(screen.getByRole("button", { name: "Watch i" }));
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(screen.getByTestId("debug-status").textContent).toMatch(/step 2 of 5/));
    expect(screen.getByTestId("debug-watch")).toHaveTextContent("i");
    expect(screen.getByTestId("debug-watch")).toHaveTextContent("1");
    expect(Object.keys(localStorage).filter((k) => k.includes("debug-studio"))).toEqual([]);
    // The innermost frame keeps the step's own line; selecting the outer frame moves the execution line to its call site.
    expect(api.setExecutionLine).toHaveBeenLastCalledWith(2, "current");
    fireEvent.click(screen.getByRole("button", { name: /main program/ }));
    await waitFor(() => expect(api.setExecutionLine).toHaveBeenLastCalledWith(2, "current"));
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Step over" })); });
    await waitFor(() => expect(screen.getByTestId("debug-status").textContent).toMatch(/step 3 of 5/));
  });

  it("wide: an outer frame in the same file sets the editor line to that frame's line", async () => {
    const { adapter, api } = setupShell();
    await ready();
    adapter.selectFrame.mockImplementationOnce(async () => ({ ...pyState(0), docVersion: 1, location: { line: 9 }, frames: [{ id: "f1", name: "add", line: 9, current: false }, { id: "f0", name: "<module>", line: 4, current: true }] }));
    fireEvent.click(screen.getByRole("button", { name: /main program/ }));
    await waitFor(() => expect(api.setExecutionLine).toHaveBeenLastCalledWith(4, "current"));
  });
});
