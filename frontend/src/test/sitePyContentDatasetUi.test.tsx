// PY-020 in the Python workspace: a site dataset table is added as a CSV file the learner's code can read.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const runs: { code: string; files?: Record<string, string> }[] = [];
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => true, stopPython: () => undefined, resetPython: () => undefined,
  runPython: (code: string, _t?: string, _ms?: number, _in?: string, files?: Record<string, string>) => { runs.push({ code, files }); return Promise.resolve({ ok: true, stdout: "", ms: 1 }); },
}));
vi.mock("../site/components/CodeEditor", () => ({ default: ({ value }: { value: string }) => <textarea aria-label="editor" value={value} readOnly /> }));
vi.mock("../site/lib/datasets", () => ({
  loadBuiltinDatasets: async () => [{ id: "hr", title: "HR", description: "", tables: ["employees", "jobs"], kind: "builtin" }],
  loadCustomDatasets: () => [],
  registerAll: () => undefined,
}));
const exec = vi.fn(async (sql: string) => (/count\(\*\)/i.test(sql)
  ? [{ rows: [[4000]], fields: [{ name: "n" }] }]
  : [{ rows: Array.from({ length: 4000 }, (_, i) => [i, `employee number ${i} ${"padding ".repeat(14)}`]), fields: [{ name: "id" }, { name: "name" }] }]));
vi.mock("../site/lib/browserDb", () => ({ getDb: async () => ({ db: { exec }, terminate: () => undefined }) }));
import { PythonWorkspace } from "../site/components/PythonWorkspace";

beforeEach(() => { runs.length = 0; localStorage.clear(); exec.mockClear(); });

describe("PythonWorkspace dataset picker", () => {
  it("adds a sampled CSV file, says how many rows it holds, runs with the file, and does not store the big file", async () => {
    render(<MemoryRouter><PythonWorkspace slug="ds-test" title="t" defaultFiles={[{ name: "solution.py", content: "x = 1\n" }, { name: "main.py", content: "print(1)\n" }]} /></MemoryRouter>);
    const summary = screen.getByText("Dataset as CSV");
    (summary.closest("details") as HTMLDetailsElement).open = true;
    fireEvent(summary.closest("details")!, new Event("toggle"));
    fireEvent.change(await screen.findByLabelText("Table"), { target: { value: "employees" } });
    fireEvent.click(screen.getByRole("button", { name: /Add as CSV file/ }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toMatch(/Added hr_employees\.csv: the first [\d,]+ of 4,000 rows/);
    expect(status.textContent).toContain('pd.read_csv("hr_employees.csv")');
    expect(screen.getAllByText("hr_employees.csv").length).toBeGreaterThan(0);
    // Run: the file travels with the run (the worker validates it against the data limits)
    fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    await waitFor(() => expect(runs.length).toBeGreaterThan(0));
    expect(Object.keys(runs[0].files ?? {})).toContain("hr_employees.csv");
    expect(runs[0].files!["hr_employees.csv"].startsWith("id,name\n0,employee number 0")).toBe(true);
    // The big data file is not written to browser storage, the code files are.
    await waitFor(() => expect(localStorage.getItem("sqlp.py.workspace.ds-test")).not.toBeNull(), { timeout: 2000 });
    const saved = JSON.parse(localStorage.getItem("sqlp.py.workspace.ds-test")!);
    expect(Object.keys(saved)).toEqual(expect.arrayContaining(["solution.py"]));
    expect(saved["hr_employees.csv"]).toBeUndefined();
  });
});
