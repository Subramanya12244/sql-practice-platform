// The multi-file Python workspace marks the exact token in the file Python names (audit A-19), only while that file is shown.
// The runner is mocked with the `errorLocation` the worker sends (positions checked against Pyodide 0.29.5).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PyResult } from "../site/lib/pyRunner";

let next: (code: string, tests?: string) => PyResult = () => ({ ok: true, stdout: "", ms: 1 });
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => true, stopPython: () => undefined, resetPython: () => undefined,
  runPython: (code: string, tests?: string) => Promise.resolve(next(code, tests)),
}));
type Range = { line: number; col: number; endLine: number; endCol: number; kind?: string } | null | undefined;
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, onChange, errorLine, errorRange, errorMessage, docKey, label }: { value: string; onChange: (v: string) => void; errorLine?: number | null; errorRange?: Range; errorMessage?: string; docKey?: string; label: string }) => (
    <textarea aria-label={label} data-doc={docKey} data-error-line={errorLine ?? ""} data-error-range={errorRange ? `${errorRange.line}:${errorRange.col}-${errorRange.endLine}:${errorRange.endCol}:${errorRange.kind}` : ""} data-error-message={errorMessage ?? ""} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
import { PythonWorkspace } from "../site/components/PythonWorkspace";

const FILES = [
  { name: "solution.py", content: "def total(xs):\n    return sum(xs) / len(xs)\n" },
  { name: "main.py", content: "import helpers\nhelpers.go([])\n" },
  { name: "helpers.py", content: "def go(xs):\n    return xs[0]\n" },
];
const TASK = { id: "t", title: "Average", type: "python" as const, instructions: "", starter: FILES[0].content, solution: "", tests: "assert total([2, 4]) == 3\nassert total([]) == 0\n" };
const editor = () => document.querySelector("textarea[data-doc]") as HTMLTextAreaElement;
const openFile = (name: string) => fireEvent.click(within(document.querySelector("ul.space-y-0\\.5") as HTMLElement).getByText(name));

beforeEach(() => localStorage.clear());

describe("PythonWorkspace: exact error markers per file", () => {
  it("Run from main.py: the error in helpers.py marks xs[0] in helpers.py, and nothing in main.py", async () => {
    next = () => ({
      ok: false, phase: "code", stdout: "", ms: 2,
      error: 'Traceback (most recent call last):\n  File "<exec>", line 2, in <module>\n  File "/tmp/run-x/helpers.py", line 2, in go\nIndexError: list index out of range',
      errorLine: 2,
      errorLocation: { file: "helpers.py", line: 2, endLine: 2, col: 11, endCol: 16, unit: "utf8", kind: "runtime" },
    });
    render(<MemoryRouter><PythonWorkspace slug="pymark-a" title="A" defaultFiles={FILES} /></MemoryRouter>);
    await screen.findByLabelText("solution.py editor");
    openFile("main.py");
    await vi.waitFor(() => expect(editor().dataset.doc).toBe("py:pymark-a:main.py"));
    fireEvent.click(await screen.findByRole("button", { name: /Run Script/ }));
    await vi.waitFor(() => expect(document.body.textContent).toMatch(/IndexError: list index out of range/));
    expect(editor().dataset.errorLine).toBe("");
    expect(editor().dataset.errorRange).toBe("");
    openFile("helpers.py");
    await vi.waitFor(() => expect(editor().dataset.doc).toBe("py:pymark-a:helpers.py"));
    expect(editor().dataset.errorRange).toBe("2:12-2:17:runtime");
    expect(editor().dataset.errorLine).toBe("2");
    expect(editor().dataset.errorMessage).toBe("IndexError: list index out of range\nHint: the index is past the end of the list. Remember the last valid index is len(items) - 1.");
  });

  it("Check Tests: a runtime error inside the learner's function marks the token in solution.py (unicode before it)", async () => {
    const src = 'def total(xs):\n    return "é" + sum(xs) / len(xs)\n';
    next = (_c, tests) => tests
      ? { ok: false, phase: "tests", stdout: "", ms: 3, error: 'Traceback (most recent call last):\n  File "<exec>", line 2, in <module>\n  File "<exec>", line 2, in total\nZeroDivisionError: division by zero',
          errorLocation: { file: null, line: 2, endLine: 2, col: 18, endCol: 35, unit: "utf8", kind: "runtime" } }
      : { ok: true, stdout: "", ms: 1 };
    render(<MemoryRouter><PythonWorkspace slug="pymark-b" title="B" task={TASK} defaultFiles={[{ name: "solution.py", content: src }, FILES[1]]} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await vi.waitFor(() => expect(editor().dataset.errorRange).not.toBe(""));
    const r = editor().dataset.errorRange!.match(/^(\d+):(\d+)-(\d+):(\d+)/)!;
    expect(src.split("\n")[Number(r[1]) - 1].slice(Number(r[2]) - 1, Number(r[4]) - 1)).toBe("sum(xs) / len(xs)");
  });

  it("a SyntaxError location carries kind 'syntax' (so the editor can clear it once the syntax check passes)", async () => {
    next = () => ({ ok: false, phase: "code", stdout: "", ms: 1, error: "SyntaxError: '(' was never closed", errorLine: 1, errorLocation: { file: null, line: 1, endLine: 1, col: 4, endCol: null, unit: "codepoint", kind: "syntax" } });
    render(<MemoryRouter><PythonWorkspace slug="pymark-c" title="C" defaultFiles={[{ name: "solution.py", content: "x = (1,\n" }]} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Run Script/ }));
    await vi.waitFor(() => expect(editor().dataset.errorRange).toBe("1:5-1:6:syntax"));
  });
});

describe("the exercise workspace's Python adapter", () => {
  it("toRunOutcome turns the run's error location into the editor range of the code that ran", async () => {
    const { toRunOutcome } = await import("../site/workspace/adapters/python/adapter");
    const code = "x = 1\ny = x + 'a'\n";
    const r: PyResult = { ok: false, phase: "code", stdout: "", ms: 1, error: "TypeError: unsupported operand type(s) for +: 'int' and 'str'", errorLine: 2, errorLocation: { file: null, line: 2, endLine: 2, col: 4, endCol: 11, unit: "utf8", kind: "runtime" } };
    expect(toRunOutcome(r, code).error).toMatchObject({ line: 2, range: { line: 2, col: 5, endLine: 2, endCol: 12, kind: "runtime" } });
    // Without the code, or for a location in another file, only the line is known.
    expect(toRunOutcome(r).error?.range).toBeUndefined();
    expect(toRunOutcome({ ...r, errorLocation: { ...r.errorLocation!, file: "helpers.py" } }, code).error?.range).toBeUndefined();
  });
});
