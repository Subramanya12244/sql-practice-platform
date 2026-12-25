// The History tool panel and the useSnapshots hook (lib/snapshots, components/editorTools/HistoryTool.tsx) in jsdom: the hook records
// after 4 s idle and when the document switches; the panel lists named checkpoints first, names a checkpoint, previews a diff,
// restores as one setValue AFTER saving the current text as a safety snapshot, deletes, and is keyboard navigable.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { createElement } from "react";
import HistoryTool from "../site/components/editorTools/HistoryTool";
import { snapshots, type DocRef } from "../site/lib/snapshots/store";
import { useSnapshots } from "../site/lib/snapshots/useSnapshots";
import type { EditorApi } from "../site/lib/editor/api";
import type { ToolPanelProps } from "../site/lib/editorTools/types";

const DOC: DocRef = { docKey: "q-7", language: "sql" };

function fakeApi(initial: string) {
  let text = initial;
  const api = {
    engine: "codemirror",
    language: "sql",
    getValue: () => text,
    setValue: vi.fn((t: string) => { text = t; }),
    getSelection: () => ({ from: text.length, to: text.length }),
    setSelection: vi.fn(),
    getSelectedText: () => "",
    focus: vi.fn(),
    toggleComment: vi.fn(),
    triggerCompletion: vi.fn(),
    setDiagnostics: vi.fn(),
    getDiagnostics: () => [],
    completionLabels: () => [],
  };
  return api as unknown as EditorApi & { setValue: ReturnType<typeof vi.fn> };
}

function props(source: string, editorApi: EditorApi | null): ToolPanelProps {
  return { host: "practice", language: "sql", editorApi, source, docKey: DOC.docKey, onClose: () => undefined };
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

describe("useSnapshots", () => {
  it("records after 4 s without typing, and records the previous document's pending text when docKey changes", () => {
    vi.useFakeTimers();
    const { rerender, unmount } = renderHook((p: { docKey: string; source: string }) => useSnapshots({ docKey: p.docKey, language: "sql", source: p.source }), {
      initialProps: { docKey: "a", source: "SELECT 1" },
    });
    rerender({ docKey: "a", source: "SELECT 1, 2" });
    act(() => { vi.advanceTimersByTime(4_000); });
    expect(snapshots.list({ docKey: "a", language: "sql" }).map((s) => s.text)).toEqual(["SELECT 1, 2"]);
    rerender({ docKey: "a", source: "SELECT 1, 2, 3" });
    rerender({ docKey: "b", source: "SELECT 9" }); // switch before the 4 s pause
    expect(snapshots.list({ docKey: "a", language: "sql" }).map((s) => s.text)).toEqual(["SELECT 1, 2, 3", "SELECT 1, 2"]);
    expect(snapshots.list({ docKey: "b", language: "sql" })).toEqual([]); // the new document's opening text is only the baseline
    unmount();
  });

  it("protect() takes a safety snapshot of the current text (before a page reset)", () => {
    const { result } = renderHook(() => useSnapshots({ docKey: "c", language: "python", source: "print('hello world')" }));
    act(() => { result.current.protect("Before reset"); });
    expect(snapshots.list({ docKey: "c", language: "python" })[0]).toMatchObject({ kind: "safety", reason: "Before reset", text: "print('hello world')" });
  });
});

describe("HistoryTool", () => {
  it("shows an empty state in plain words", () => {
    render(createElement(HistoryTool, props("SELECT 1", fakeApi("SELECT 1"))));
    expect(screen.getByText("No snapshots yet")).toBeTruthy();
    expect(screen.getByText(/4 seconds without typing/)).toBeTruthy();
  });

  it("names a checkpoint and pins it above the day groups", () => {
    snapshots.add(DOC, "SELECT a FROM t", "auto");
    const api = fakeApi("SELECT a, b FROM t");
    render(createElement(HistoryTool, props("SELECT a, b FROM t", api)));
    fireEvent.click(screen.getByRole("button", { name: /Name a checkpoint/ }));
    fireEvent.change(screen.getByLabelText("Checkpoint name"), { target: { value: "two columns" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options[0].textContent).toContain("two columns");
    expect(options[1].textContent).toContain("Automatic");
    expect(screen.getByRole("group", { name: "Checkpoints" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Today" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain('Checkpoint "two columns" saved.');
    expect(snapshots.list(DOC)[0]).toMatchObject({ kind: "named", name: "two columns", text: "SELECT a, b FROM t" });
  });

  it("previews a line diff with a +/− summary and restores only after saving the current text first", () => {
    snapshots.add(DOC, "SELECT a\nFROM t", "auto");
    const current = "SELECT a, b\nFROM t\nWHERE b > 1";
    const api = fakeApi(current);
    let savedBeforeSetValue = false;
    api.setValue.mockImplementation(() => {
      savedBeforeSetValue = snapshots.list(DOC).some((s) => s.kind === "safety" && s.reason === "Before restore" && s.text === current);
    });
    render(createElement(HistoryTool, props(current, api)));
    fireEvent.click(screen.getByRole("option"));
    expect(screen.getByTestId("history-summary").textContent).toBe("+2 −1");
    const diff = screen.getByTestId("history-diff");
    expect(diff.querySelectorAll('[data-kind="add"]')).toHaveLength(2);
    expect(diff.querySelectorAll('[data-kind="del"]')).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /Restore/ }));
    const dialog = screen.getByRole("alertdialog", { name: "Confirm restore" });
    expect(api.setValue).not.toHaveBeenCalled(); // asks first
    fireEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
    expect(api.setValue).toHaveBeenCalledTimes(1);
    expect(api.setValue).toHaveBeenCalledWith("SELECT a\nFROM t");
    expect(savedBeforeSetValue).toBe(true);
    expect(screen.getByRole("status").textContent).toMatch(/Restored/);
  });

  it("restore is disabled with a reason when the editor is not ready", () => {
    snapshots.add(DOC, "SELECT 1", "auto");
    render(createElement(HistoryTool, props("SELECT 2", null)));
    fireEvent.click(screen.getByRole("option"));
    expect((screen.getByRole("button", { name: /Restore/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/The editor is still loading/)).toBeTruthy();
  });

  it("keyboard: arrows move the selection, Delete asks, then deletes", () => {
    snapshots.add(DOC, "SELECT 1", "auto");
    snapshots.add(DOC, "SELECT 2", "auto");
    snapshots.add(DOC, "SELECT 3", "auto");
    render(createElement(HistoryTool, props("SELECT 4", fakeApi("SELECT 4"))));
    const box = screen.getByRole("listbox");
    fireEvent.focus(box);
    const selected = () => within(box).getAllByRole("option").findIndex((o) => o.getAttribute("aria-selected") === "true");
    expect(selected()).toBe(0);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(selected()).toBe(1);
    fireEvent.keyDown(box, { key: "End" });
    expect(selected()).toBe(2);
    fireEvent.keyDown(box, { key: "Home" });
    expect(selected()).toBe(0);
    expect(box.getAttribute("aria-activedescendant")).toBe(within(box).getAllByRole("option")[0].id);
    fireEvent.keyDown(box, { key: "Delete" });
    fireEvent.click(within(screen.getByRole("alertdialog", { name: "Confirm delete" })).getByRole("button", { name: "Delete" }));
    expect(snapshots.list(DOC).map((s) => s.text)).toEqual(["SELECT 2", "SELECT 1"]);
    expect(within(box).getAllByRole("option")).toHaveLength(2);
  });

  it("only lists this document's snapshots", () => {
    snapshots.add(DOC, "SELECT mine", "auto");
    snapshots.add({ docKey: "other", language: "sql" }, "SELECT theirs", "auto");
    snapshots.add({ docKey: DOC.docKey, language: "python" }, "print(1)", "auto");
    render(createElement(HistoryTool, props("SELECT x", fakeApi("SELECT x"))));
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(1);
  });
});
