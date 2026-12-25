/**
 * Debug Studio shell (src/site/components/debug) with fake adapters and a fake editor API: controls follow capabilities, the mode
 * label, the stale banner, keys handled only inside, editor sync, breakpoints through the gutter and F9, narrow-screen tabs, and
 * an accessible name on every button.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DebugStudio, { MODE_TEXT, debugKeyAction, type DebugStudioProps } from "../site/components/debug/DebugStudio";
import { clearBreakpointMemory, markKind } from "../site/components/debug/useBreakpoints";
import { timelineWindow } from "../site/components/debug/panels";
import { NO_CAPABILITIES, emptyState, type DebugAdapter, type DebugCapabilities, type DebugLanguage, type DebugState } from "../site/lib/debug/types";
import type { EditorApi } from "../site/lib/editor/api";

// The real loader imports the adapters (and their engines); every test injects a fake adapter instead.
vi.mock("../site/lib/debug/load", () => ({ loadDebugAdapter: vi.fn(() => Promise.reject(new Error("not used in tests"))) }));

let wideScreen = true;
beforeEach(() => {
  clearBreakpointMemory();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: q.includes("min-width: 1024px") ? wideScreen : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  // react-resizable-panels measures with ResizeObserver in the wide layout.
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(() => { cleanup(); wideScreen = true; });

const PY_CAPS: DebugCapabilities = { ...NO_CAPABILITIES, breakpoints: true, conditionalBreakpoints: true, hitCountBreakpoints: true, logpoints: true, stepInto: true, stepOver: true, stepOut: true, stepBack: true, variableInspection: true, stackInspection: true, traceReplay: true };
const SQL_CAPS: DebugCapabilities = { ...NO_CAPABILITIES, breakpoints: true, stepInto: true, stepOver: true, stepOut: true, stepBack: true, intermediateResults: true, executionPlan: true };

function pyState(position: number, extra: Partial<DebugState> = {}): DebugState {
  return {
    ...emptyState("python", "python-replay", "paused", 0), position, total: 5, location: { line: position + 1, file: "solution.py" },
    frames: [{ id: "f0", name: "<module>", line: position + 1, current: true }],
    variables: [{ name: "total", type: "int", value: String(position * 10), change: position ? "changed" : "new" }],
    timeline: Array.from({ length: 5 }, (_, i) => ({ index: i, kind: "line" as const, line: i + 1, label: `line ${i + 1}` })),
    ...extra,
  };
}
function sqlState(position: number): DebugState {
  const units = [
    { id: "u0", title: "FROM orders", kind: "from" as const, label: "executed" as const, inputRows: null, outputRows: 10, location: { line: 2, from: 9, to: 20 } },
    { id: "u1", title: "WHERE amount > 5", kind: "where" as const, label: "executed" as const, inputRows: 10, outputRows: 4, location: { line: 3, from: 21, to: 38 } },
    { id: "u2", title: "SELECT", kind: "select" as const, label: "illustrative" as const, reason: "not supported here", location: { line: 1, from: 0, to: 8 } },
  ];
  return {
    ...emptyState("sql", "sql-logical", "paused", 0), position, total: units.length, units, location: units[position].location,
    stage: { unitId: units[position].id, output: { columns: [{ name: "id", type: "int4" }, { name: "note", type: "text" }], rows: [[1, null], [2, "x"]], rowCount: 2, exact: true, truncated: false }, explanation: `Stage ${position + 1} explanation`, warnings: [], notes: [] },
  };
}

/** A fake adapter that walks a small recorded run. `docVersion` is copied from the start request, as real adapters do. */
function fakeAdapter(language: DebugLanguage, caps: DebugCapabilities) {
  let pos = 0;
  let doc = 0;
  const at = (i: number): DebugState => {
    pos = Math.max(0, Math.min(language === "sql" ? 2 : 4, i));
    return { ...(language === "sql" ? sqlState(pos) : pyState(pos)), docVersion: doc };
  };
  const a = {
    language, mode: language === "sql" ? "sql-logical" as const : "python-replay" as const, capabilities: caps,
    start: vi.fn(async (r: { docVersion: number }) => { doc = r.docVersion; return at(0); }),
    resume: vi.fn(async () => at(pos + 2)),
    stepOver: vi.fn(async () => at(pos + 1)),
    stepInto: vi.fn(async () => at(pos + 1)),
    stepOut: vi.fn(async () => at(pos + 1)),
    stepBack: vi.fn(async () => at(pos - 1)),
    goTo: vi.fn(async (i: number) => at(i)),
    selectFrame: vi.fn(async () => at(pos)),
    setBreakpoints: vi.fn(async () => undefined),
    getVariables: vi.fn(async () => []),
    getFrames: vi.fn(async () => []),
    cancel: vi.fn(async () => undefined),
    dispose: vi.fn(async () => undefined),
    explain: vi.fn(async ({ analyze }: { analyze: boolean }) => ({ ok: true, analyze, root: { id: "n0", type: "Seq Scan", relation: "orders", estimatedRows: 10, children: [] } })),
  } satisfies DebugAdapter;
  return a;
}

function fakeApi(language: "sql" | "python") {
  let version = 1;
  let gutterFn: ((line: number) => void) | null = null;
  const api = {
    engine: "codemirror" as const, language,
    getValue: () => "", setValue: vi.fn(), getSelection: () => ({ from: 0, to: 0 }), setSelection: vi.fn(), getSelectedText: () => "", focus: vi.fn(),
    toggleComment: vi.fn(), triggerCompletion: vi.fn(), setDiagnostics: vi.fn(), getDiagnostics: () => [], completionLabels: () => [],
    getVersion: () => version,
    setGutterMarks: vi.fn(),
    onGutterToggle: vi.fn((fn: (line: number) => void) => { gutterFn = fn; return () => { gutterFn = null; }; }),
    caretLine: vi.fn(() => 3),
    setExecutionLine: vi.fn(),
    setInspectRange: vi.fn(),
    revealRange: vi.fn(),
  } satisfies EditorApi;
  return { api, bump: () => { version++; }, gutterClick: (line: number) => gutterFn?.(line) };
}

function setup(language: DebugLanguage, caps: DebugCapabilities, extra: Partial<DebugStudioProps> = {}) {
  const adapter = fakeAdapter(language, caps);
  const ed = fakeApi(language);
  const loadAdapter = vi.fn(async () => adapter as DebugAdapter);
  const onClose = vi.fn();
  const props: DebugStudioProps = { language, source: "x = 1\n", editorApi: ed.api, docKey: `test:${language}`, activeFile: language === "python" ? "solution.py" : undefined, onClose, loadAdapter, ...extra };
  const view = render(<DebugStudio {...props} />);
  return { adapter, ed, onClose, props, view, loadAdapter };
}

const ready = () => waitFor(() => expect(screen.getByTestId("debug-status").textContent).toMatch(/Paused|Stage 1/));

describe("debugKeyAction", () => {
  const k = (key: string, mods: Partial<KeyboardEvent> = {}) => debugKeyAction({ key, code: "", shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });
  it("maps F-keys and Alt+Shift alternatives, never plain letters or Ctrl combos", () => {
    expect(k("F5")).toBe("continue");
    expect(k("F10")).toBe("stepOver");
    expect(k("F11")).toBe("stepInto");
    expect(k("F11", { shiftKey: true })).toBe("stepOut");
    expect(k("F9")).toBe("toggleBreakpoint");
    expect(k("F10", { shiftKey: true })).toBeNull(); // the keyboard context menu stays the browser's
    expect(k("F5", { ctrlKey: true })).toBeNull();
    expect(k("p", { altKey: true, shiftKey: true, code: "KeyP" })).toBe("stepBack");
    expect(k("n", { code: "KeyN" })).toBeNull();
  });
});

describe("DebugStudio", () => {
  it("shows the mode label in plain words for each language", async () => {
    setup("sql", SQL_CAPS);
    expect(screen.getByTestId("debug-mode").textContent).toBe(MODE_TEXT.sql);
    expect(MODE_TEXT.sql).toContain("Not PostgreSQL breakpoints");
    await ready();
    cleanup();
    setup("python", PY_CAPS);
    expect(screen.getByTestId("debug-mode").textContent).toBe(MODE_TEXT.python);
    expect(MODE_TEXT.python).toContain("not reverse execution");
    await ready();
  });

  it("renders only the controls whose capability is true", async () => {
    setup("python", { ...NO_CAPABILITIES, stepOver: true, stepBack: true, variableInspection: true });
    await ready();
    const bar = screen.getByRole("toolbar", { name: "Debugger controls" });
    expect(within(bar).getByRole("button", { name: "Step over" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Step back (replay)" })).toBeInTheDocument();
    expect(within(bar).queryByRole("button", { name: "Step into" })).toBeNull();
    expect(within(bar).queryByRole("button", { name: "Step out" })).toBeNull();
    expect(within(bar).queryByRole("button", { name: /Continue/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Breakpoints/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Plan" })).toBeNull();
  });

  it("starts on open, steps, and shows the stage list with numeric row counts (SQL)", async () => {
    const { adapter } = setup("sql", SQL_CAPS);
    await ready();
    expect(adapter.start).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("tab", { name: "Plan" })).toBeInTheDocument();
    const rows = screen.getAllByTestId("debug-unit-rows").map((e) => e.textContent);
    expect(rows[1]).toMatch(/10 in → 4 out/);
    expect(screen.getByText("Not run: not supported here")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(screen.getByTestId("debug-status").textContent).toBe("Stage 2 of 3."));
    expect(screen.getByText("Stage 2 explanation")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "null" }).length).toBeGreaterThan(0);
  });

  it("shows the stale banner after an edit and restarts from it", async () => {
    const { adapter, ed, props, view } = setup("python", PY_CAPS);
    await ready();
    expect(screen.queryByTestId("debug-stale")).toBeNull();
    ed.bump();
    view.rerender(<DebugStudio {...props} source={"x = 2\n"} />);
    const banner = await screen.findByTestId("debug-stale");
    expect(banner.textContent).toContain("The code changed after this session started. What you see is for the earlier version.");
    expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(null, "current"); // no highlight on text that moved
    fireEvent.click(within(banner).getByRole("button", { name: "Restart" }));
    await waitFor(() => expect(adapter.start).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId("debug-stale")).toBeNull());
  });

  it("handles F10 only while focus is inside the studio or the editor host", async () => {
    const host = document.createElement("div");
    const inEditor = document.createElement("textarea");
    host.appendChild(inEditor);
    const outside = document.createElement("input");
    document.body.append(host, outside);
    const { adapter } = setup("python", PY_CAPS, { hostRef: { current: host } });
    await ready();

    const outEvent = new KeyboardEvent("keydown", { key: "F10", bubbles: true, cancelable: true });
    act(() => { outside.dispatchEvent(outEvent); });
    expect(outEvent.defaultPrevented).toBe(false);
    expect(adapter.stepOver).not.toHaveBeenCalled();

    const inEvent = new KeyboardEvent("keydown", { key: "F10", bubbles: true, cancelable: true });
    act(() => { inEditor.dispatchEvent(inEvent); });
    expect(inEvent.defaultPrevented).toBe(true);
    await waitFor(() => expect(adapter.stepOver).toHaveBeenCalledTimes(1));

    const studioEvent = new KeyboardEvent("keydown", { key: "F10", bubbles: true, cancelable: true });
    act(() => { screen.getByTestId("debug-studio").dispatchEvent(studioEvent); });
    expect(studioEvent.defaultPrevented).toBe(true);
    await waitFor(() => expect(adapter.stepOver).toHaveBeenCalledTimes(2));

    // A key without a capability is not handled, so the browser keeps it.
    const unhandled = new KeyboardEvent("keydown", { key: "p", code: "KeyP", altKey: true, shiftKey: true, bubbles: true, cancelable: true });
    cleanup();
    setup("python", { ...PY_CAPS, stepBack: false }, { hostRef: { current: host } });
    await ready();
    act(() => { inEditor.dispatchEvent(unhandled); });
    expect(unhandled.defaultPrevented).toBe(false);
    host.remove();
    outside.remove();
  });

  it("syncs the editor: execution line (Python), exception kind, cleanup on close", async () => {
    const { adapter, ed, view } = setup("python", PY_CAPS, { source: "a = 1\nb = 2\nc = 1 / 0\n" });
    await ready();
    expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(1, "current");
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(2, "current"));
    adapter.stepOver.mockImplementationOnce(async () => pyState(2, { error: { type: "ZeroDivisionError", message: "division by zero", location: { line: 3 } }, stopReason: "exception" }));
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(3, "exception"));
    expect(await screen.findByTestId("debug-error")).toHaveTextContent("ZeroDivisionError");
    fireEvent.click(screen.getByRole("button", { name: "Go to line 3" }));
    expect(ed.api.revealRange).toHaveBeenCalledWith(12, 21);
    view.unmount();
    expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(null);
    expect(ed.api.setInspectRange).toHaveBeenLastCalledWith(null);
    expect(ed.api.setGutterMarks).toHaveBeenLastCalledWith([]);
    await waitFor(() => expect(adapter.dispose).toHaveBeenCalled());
  });

  it("does not highlight a Python line in another file", async () => {
    const { adapter, ed } = setup("python", PY_CAPS, { activeFile: "main.py" });
    await ready();
    expect(ed.api.setExecutionLine).toHaveBeenLastCalledWith(null, "current");
    expect(adapter.start.mock.calls[0][0]).toMatchObject({ activeFile: "main.py" });
  });

  it("syncs the editor: inspected fragment (SQL)", async () => {
    const { ed } = setup("sql", SQL_CAPS);
    await ready();
    expect(ed.api.setInspectRange).toHaveBeenLastCalledWith({ from: 9, to: 20 });
    fireEvent.click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(ed.api.setInspectRange).toHaveBeenLastCalledWith({ from: 21, to: 38 }));
    expect(ed.api.setExecutionLine).not.toHaveBeenCalledWith(expect.any(Number), expect.anything());
  });

  it("toggles breakpoints from the gutter and F9, draws them and sends them to the session", async () => {
    const host = document.createElement("div");
    const inEditor = document.createElement("textarea");
    host.appendChild(inEditor);
    document.body.append(host);
    const { adapter, ed } = setup("python", PY_CAPS, { hostRef: { current: host } });
    await ready();
    expect(ed.api.setGutterMarks).toHaveBeenCalledWith([]); // the gutter is turned on so it can be clicked
    act(() => ed.gutterClick(2));
    await waitFor(() => expect(ed.api.setGutterMarks).toHaveBeenLastCalledWith([{ line: 2, kind: "breakpoint" }]));
    expect(adapter.setBreakpoints).toHaveBeenLastCalledWith([expect.objectContaining({ line: 2, file: "solution.py", enabled: true })]);
    // Python replays a recording: a breakpoint added while paused asks for a restart.
    expect(screen.getByTestId("debug-bp-pending")).toHaveTextContent("Restart to apply");
    const f9 = new KeyboardEvent("keydown", { key: "F9", bubbles: true, cancelable: true });
    act(() => { inEditor.dispatchEvent(f9); });
    expect(f9.defaultPrevented).toBe(true);
    await waitFor(() => expect(ed.api.setGutterMarks).toHaveBeenLastCalledWith([{ line: 2, kind: "breakpoint" }, { line: 3, kind: "breakpoint" }]));
    // Condition editing appears because the capability is true; committing it redraws the glyph.
    fireEvent.click(screen.getByRole("tab", { name: /Breakpoints \(2\)/ }));
    const cond = screen.getAllByLabelText("Condition (Python expression)")[0];
    fireEvent.change(cond, { target: { value: "i > 2" } });
    fireEvent.blur(cond);
    await waitFor(() => expect(ed.api.setGutterMarks).toHaveBeenLastCalledWith([{ line: 2, kind: "conditional" }, { line: 3, kind: "breakpoint" }]));
    act(() => ed.gutterClick(2));
    await waitFor(() => expect(ed.api.setGutterMarks).toHaveBeenLastCalledWith([{ line: 3, kind: "breakpoint" }]));
    fireEvent.click(within(screen.getByTestId("debug-bp-pending")).getByRole("button", { name: "Restart to apply" }));
    await waitFor(() => expect(adapter.start).toHaveBeenCalledTimes(2));
    expect(adapter.start.mock.calls[1][0]).toMatchObject({ breakpoints: [expect.objectContaining({ line: 3 })] });
    expect(screen.queryByTestId("debug-bp-pending")).toBeNull();
    host.remove();
  });

  it("uses a tab bar with sticky controls on narrow screens", async () => {
    wideScreen = false;
    setup("python", PY_CAPS);
    await ready();
    expect(screen.getByTestId("debug-studio").dataset.wide).toBe("false");
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Stack", "Variables", "Timeline", "Output", "Errors", "Breakpoints"]);
    fireEvent.click(screen.getByRole("tab", { name: "Variables" }));
    expect(await screen.findByTestId("debug-variables")).toHaveTextContent("total");
    expect(screen.getByText("new")).toBeInTheDocument(); // the change marker is text, not colour only
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Timeline" })).toHaveAttribute("aria-selected", "true");
    for (const b of within(screen.getByRole("toolbar", { name: "Debugger controls" })).getAllByRole("button")) expect(b.className).toContain("min-h-[44px]");
  });

  it("keeps the list and timeline beside the tabs on wide screens", async () => {
    setup("sql", SQL_CAPS);
    await ready();
    expect(screen.getByTestId("debug-studio").dataset.wide).toBe("true");
    expect(screen.queryByRole("tab", { name: "Stages" })).toBeNull();
    expect(screen.getByTestId("debug-units")).toBeInTheDocument();
    expect(screen.getByTestId("debug-timeline")).toBeInTheDocument();
  });

  it("opens the Mismatch tab only for a failed submit and reveals hints one at a time", async () => {
    setup("sql", SQL_CAPS, { submitResult: { correct: false, message: "Wrong rows", feedback: [], level_changed: false, your_row_count: 3, expected_row_count: 5 } });
    await ready();
    fireEvent.click(screen.getByRole("tab", { name: "Mismatch" }));
    const panel = await screen.findByTestId("debug-mismatch");
    expect(within(panel).queryByText(/^Hint 1\./)).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Show the first hint" }));
    expect(within(panel).getByText("Hint 1.")).toBeInTheDocument();
    expect(within(panel).queryByText("Hint 2.")).toBeNull();
    cleanup();
    setup("sql", SQL_CAPS, { submitResult: { correct: true, message: "", feedback: [], level_changed: false } });
    await ready();
    expect(screen.queryByRole("tab", { name: "Mismatch" })).toBeNull();
  });

  it("gives every button an accessible name and states the load failure", async () => {
    setup("sql", SQL_CAPS, { submitResult: { correct: false, message: "x", feedback: [], level_changed: false } });
    await ready();
    for (const tab of ["Detail", "Output", "Errors", "Plan", "Checkpoints"]) {
      fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${tab}`) }));
      for (const b of screen.getAllByRole("button")) expect((b.getAttribute("aria-label") ?? b.textContent ?? "").trim(), b.outerHTML).not.toBe("");
    }
    fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
    expect(screen.getByText(/EXPLAIN ANALYZE runs the query/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show plan (EXPLAIN)" }));
    expect(await screen.findByText("Seq Scan")).toBeInTheDocument();
    expect(screen.getByText(/estimates only; the query did not run/)).toBeInTheDocument();
    cleanup();
    render(<DebugStudio language="python" source="" editorApi={null} docKey="x" onClose={() => {}} loadAdapter={() => Promise.reject(new Error("offline"))} />);
    await waitFor(() => expect(screen.getByTestId("debug-status").textContent).toBe("The debugger did not load: offline"));
  });

  it("closes from the header button", async () => {
    const { onClose } = setup("sql", SQL_CAPS);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Close Debug Studio" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("helpers", () => {
  it("windows a long timeline around the position", () => {
    const ev = Array.from({ length: 5000 }, (_, i) => ({ index: i, kind: "line" as const, label: "" }));
    expect(timelineWindow(ev, 0)).toEqual({ start: 0, end: 200 });
    expect(timelineWindow(ev, 2500)).toEqual({ start: 2400, end: 2600 });
    expect(timelineWindow(ev, 4999)).toEqual({ start: 4800, end: 5000 });
    expect(timelineWindow(ev.slice(0, 50), 10)).toEqual({ start: 0, end: 50 });
  });
  it("picks the gutter glyph from the breakpoint's options", () => {
    expect(markKind({ id: "a", line: 1, enabled: true })).toBe("breakpoint");
    expect(markKind({ id: "a", line: 1, enabled: true, hitCount: 3 })).toBe("conditional");
    expect(markKind({ id: "a", line: 1, enabled: true, logMessage: "x={x}" })).toBe("logpoint");
    expect(markKind({ id: "a", line: 1, enabled: false, condition: "x" })).toBe("disabled");
  });
});

describe("DebugStudio focus (keyboard users)", () => {
  it("closes on Escape pressed inside the studio, but not from a text field or from outside", async () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    const onClose = vi.fn();
    setup("python", PY_CAPS, { onClose });
    await ready();
    fireEvent.keyDown(outside, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    // A breakpoint field keeps its Escape (it may be cancelling an edit).
    act(() => screen.getByTestId("debug-studio").querySelector("button")!.focus());
    fireEvent.click(screen.getByRole("tab", { name: /Breakpoints/ }));
    fireEvent.keyDown(screen.getByRole("toolbar", { name: "Debugger controls" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    outside.remove();
  });

  it("gives focus back to the control that opened it, or to the editor when that control is gone", async () => {
    const opener = document.createElement("button");
    opener.textContent = "Debug";
    document.body.append(opener);
    opener.focus();
    const first = setup("python", PY_CAPS);
    await ready();
    act(() => screen.getByRole("button", { name: "Step over" }).focus());
    first.view.unmount();
    expect(document.activeElement).toBe(opener);
    expect(first.ed.api.focus).not.toHaveBeenCalled();

    opener.focus();
    const second = setup("python", PY_CAPS);
    await ready();
    act(() => screen.getByRole("button", { name: "Close Debug Studio" }).focus());
    opener.remove();
    second.view.unmount();
    expect(second.ed.api.focus).toHaveBeenCalled();

    // Focus the learner moved elsewhere is left alone.
    const elsewhere = document.createElement("input");
    document.body.append(elsewhere);
    const third = setup("python", PY_CAPS);
    await ready();
    elsewhere.focus();
    third.view.unmount();
    expect(document.activeElement).toBe(elsewhere);
    expect(third.ed.api.focus).not.toHaveBeenCalled();
    elsewhere.remove();
  });
});
