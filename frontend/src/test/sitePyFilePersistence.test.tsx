// J2 (production closure, Dec 25): the Python workspace never loses a file. Empty and whitespace-only files are files (an empty
// string is not "missing"), several files survive a reload, rename keeps the content, invalid or duplicate names are refused
// without touching anything, and a run that ends in a syntax or runtime error changes no file. Python itself is mocked: only the
// workspace's own file handling is under test.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const py = vi.hoisted(() => ({ runPython: vi.fn() }));
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => true, stopPython: () => undefined, resetPython: () => undefined, runPython: py.runPython,
}));
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, label, onChange }: { value: string; label: string; onChange?: (v: string) => void }) => (
    <textarea aria-label={label} data-testid="editor" value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

import { PythonWorkspace } from "../site/components/PythonWorkspace";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
Element.prototype.scrollIntoView ??= () => undefined;

const SLUG = "py-persist";
const KEY = `sqlp.py.workspace.${SLUG}`;
const TASK = { id: "t", title: "T", type: "python" as const, instructions: "", starter: "def f():\n    return 0\n", solution: "", tests: "assert f() == 1\n" };
const saved = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, string> | null;
const fileList = () => [...document.querySelectorAll("aside li")].map((li) => li.textContent?.trim() ?? "");

function mount() {
  return render(
    <MemoryRouter>
      <PythonWorkspace slug={SLUG} title="T" task={TASK} />
    </MemoryRouter>,
  );
}
async function reload() {
  cleanup();
  await act(async () => { mount(); });
}
async function openFile(name: string) {
  await act(async () => { fireEvent.click(screen.getByText(name, { selector: "aside li span.truncate" })); });
}

let alerts: string[] = [];
beforeEach(() => {
  alerts = [];
  vi.spyOn(window, "alert").mockImplementation((m?: unknown) => { alerts.push(String(m)); });
  vi.spyOn(window, "confirm").mockImplementation(() => true);
  py.runPython.mockReset();
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

describe("empty and whitespace-only files are files", () => {
  it("a saved empty solution.py and a whitespace-only file load as they are (not replaced by the starter)", async () => {
    localStorage.setItem(KEY, JSON.stringify({ "solution.py": "", "main.py": "print(1)\n", "ws.py": "  \n\t\n" }));
    await act(async () => { mount(); });
    expect((screen.getByTestId("editor") as HTMLTextAreaElement).value).toBe("");
    await openFile("ws.py");
    expect((screen.getByTestId("editor") as HTMLTextAreaElement).value).toBe("  \n\t\n");
  });

  it("an emptied solution draft (no workspace saved) loads as empty, not as the starter", async () => {
    localStorage.setItem(`sqlp.py.draft.${SLUG}`, "");
    await act(async () => { mount(); });
    expect((screen.getByTestId("editor") as HTMLTextAreaElement).value).toBe("");
  });

  it("a new empty file is saved at once and survives a reload", async () => {
    await act(async () => { mount(); });
    await act(async () => { fireEvent.click(screen.getByTitle("New file")); });
    const input = screen.getByPlaceholderText("name.py");
    fireEvent.change(input, { target: { value: "notes" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(saved()).toMatchObject({ "notes.py": "" });
    await reload();
    expect(fileList().some((t) => t.includes("notes.py"))).toBe(true);
  });

  it("creating a file whose name exists with empty content does not re-create or clear anything", async () => {
    localStorage.setItem(KEY, JSON.stringify({ "solution.py": "x = 1\n", "main.py": "", "helper.py": "def h():\n    return 2\n" }));
    await act(async () => { mount(); });
    const before = saved();
    await act(async () => { fireEvent.click(screen.getByTitle("New file")); });
    const input = screen.getByPlaceholderText("name.py");
    fireEvent.change(input, { target: { value: "main.py" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(saved()).toEqual(before);
  });
});

describe("rename", () => {
  const start = { "solution.py": "from helper import h\n", "main.py": "", "helper.py": "def h():\n    return 2\n" };

  async function rename(from: string, to: string) {
    await act(async () => { fireEvent.click(screen.getByTitle(`Rename ${from}`)); });
    const input = document.querySelector("aside li input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: to } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
  }

  it("keeps the content byte-for-byte, saves at once and survives a reload", async () => {
    localStorage.setItem(KEY, JSON.stringify(start));
    await act(async () => { mount(); });
    await rename("helper.py", "util.py");
    expect(saved()).toEqual({ "solution.py": start["solution.py"], "main.py": "", "util.py": start["helper.py"] });
    await reload();
    await openFile("util.py");
    expect((screen.getByTestId("editor") as HTMLTextAreaElement).value).toBe(start["helper.py"]);
  });

  it("onto an existing EMPTY file is refused (it used to replace main.py silently)", async () => {
    localStorage.setItem(KEY, JSON.stringify(start));
    await act(async () => { mount(); });
    await rename("helper.py", "main.py");
    expect(alerts).toEqual(['A file named "main.py" already exists.']);
    expect(saved()).toEqual(start);
    expect(fileList().filter((t) => /main\.py|helper\.py/.test(t))).toHaveLength(2);
  });

  it("an invalid name (traversal, absolute, bad characters) is refused and nothing changes", async () => {
    localStorage.setItem(KEY, JSON.stringify(start));
    await act(async () => { mount(); });
    for (const bad of ["../evil.py", "/abs.py", "sp ace.py"]) {
      await rename("helper.py", bad);
      expect(saved(), bad).toEqual(start);
    }
    expect(alerts).toHaveLength(3);
  });
});

describe("a failed run never deletes or changes a file", () => {
  const files = { "solution.py": "def f(:\n", "main.py": "", "data.py": "   \n", "helper.py": "raise ValueError('x')\n" };

  it.each([
    ["syntax error", { ok: false, stdout: "", error: 'File "<exec>", line 1\n    def f(:\n          ^\nSyntaxError: invalid syntax', phase: "code", errorLine: 1, ms: 3 }],
    ["runtime error", { ok: false, stdout: "partial\n", error: 'Traceback (most recent call last):\n  File "<exec>", line 1, in <module>\nValueError: x', phase: "code", errorLine: 1, ms: 3 }],
    ["timeout", { ok: false, stdout: "", error: "Timed out", phase: "timeout", ms: 10000 }],
    ["Python failed to load", { ok: false, stdout: "", error: "Could not load Python", phase: "load", ms: 0 }],
  ])("%s: Run Script keeps every file and its content", async (_label, result) => {
    localStorage.setItem(KEY, JSON.stringify(files));
    py.runPython.mockResolvedValue(result);
    await act(async () => { mount(); });
    await act(async () => { fireEvent.click(screen.getByTitle("Execute active file in script mode")); });
    expect(py.runPython).toHaveBeenCalledTimes(1);
    // The run received every file, empty ones included.
    expect(py.runPython.mock.calls[0][4]).toEqual(files);
    expect(saved()).toEqual(files);
    await reload();
    expect(fileList().join(" ")).toMatch(/solution\.py.*main\.py.*data\.py.*helper\.py/);
  });

  it("Check Tests that error keep the files too", async () => {
    const ok = { ...files, "solution.py": "def f():\n    return 1/0\n" };
    localStorage.setItem(KEY, JSON.stringify(ok));
    py.runPython.mockResolvedValue({ ok: false, stdout: "", error: 'Traceback (most recent call last):\n  File "<exec>", line 2, in f\nZeroDivisionError: division by zero', phase: "tests", ms: 2 });
    await act(async () => { mount(); });
    await act(async () => { fireEvent.click(screen.getByTitle("Grade solution.py with test harness")); });
    expect(py.runPython).toHaveBeenCalled();
    expect(saved()).toEqual(ok);
  });
});
