// UX-003 / PY-010 / PY-011: a Python runtime that cannot start (CDN blocked, offline, timeout) is shown in plain language with a Retry,
// the badge tells the truth, and it is NEVER an attempt: no statistics, history, solve-session count, mistake notebook entry or revision.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PyResult } from "../site/lib/pyRunner";
import { PY_START_MESSAGE } from "../site/lib/pyStart";

const calls: { code: string; tests?: string }[] = [];
let next: (code: string, tests?: string) => PyResult = () => ({ ok: true, stdout: "", ms: 1 });
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => false, stopPython: () => undefined, resetPython: () => undefined,
  runPython: (code: string, tests?: string) => { calls.push({ code, tests }); return Promise.resolve(next(code, tests)); },
}));
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />,
}));
const EX = {
  slug: "cart-line-total", code: "PY-001", title: "Cart line total", description: "d", body: "Compute the total.", difficulty: "Easy", category: "basics", concepts: [], skill: "transformation", topic: "python-basics",
  task: { id: "t", title: "Cart", type: "python", instructions: "", starter: "def total(q, p):\n    return q * p\n", solution: "def total(q, p):\n    return q * p\n", tests: "assert total(2, 3) == 6\n" },
};
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: { exercise: EX, exercises: [EX], notes: [] }, params: {} }) }));
import { PythonExercisePage } from "../site/pages/PythonPracticePages";
import { PythonWorkspace } from "../site/components/PythonWorkspace";
import { getProgress, resetProgress } from "../site/lib/progress";
import { openSession } from "../site/lib/solveSessions";
import { runPythonTask } from "../site/lib/tasks";
import { ExerciseWorkspace } from "../site/workspace/ExerciseWorkspace";
import { createPythonAdapter } from "../site/workspace/adapters/python/adapter";
import type { ExerciseDef, ProgressPort } from "../site/workspace/types";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView ??= () => {};
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

const loadFail = (): PyResult => ({ ok: false, phase: "load", stdout: "", ms: 4, error: PY_START_MESSAGE });
const ok = (): PyResult => ({ ok: true, stdout: "", ms: 4 });
const ref = `py:${EX.slug}`;
const stored = (k: string) => localStorage.getItem(k);

// resetProgress: the record keeps Python counters in memory too (F-03), so clearing localStorage alone leaked them into the next test.
beforeEach(() => { calls.length = 0; localStorage.clear(); resetProgress(); next = ok; });
afterEach(cleanup);

describe("PY-010: a start failure is not an attempt (practice page)", () => {
  function mountPage() {
    openSession({ kind: "python", ref, difficulty: "Easy", topic: "basics" }); // an open solve timer, as on the real page
    return render(<MemoryRouter><PythonExercisePage /></MemoryRouter>);
  }
  const nothingRecorded = () => {
    expect(stored("sqlp.py.stats")).toBeNull();
    expect(stored(`sqlp.py.history.${EX.slug}`)).toBeNull();
    const s = JSON.parse(stored("sqlp.solve.active") ?? "{}")[ref];
    expect(s.attempts).toBe(0);
    expect(s.executions).toBe(0);
    expect(getProgress().mistakes?.[ref]).toBeUndefined();
    expect(getProgress().lessons?.[ref]).toBeUndefined();
  };

  it("Check Tests with Python unable to start records nothing, shows a failed badge and a Retry, never the raw error", async () => {
    next = loadFail;
    mountPage();
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain(PY_START_MESSAGE);
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.getByText(/Python did not start/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/dynamically imported|jsdelivr/i);
    nothingRecorded();
  });

  it("Run Script with Python unable to start records nothing either (no mistake, no execution count)", async () => {
    next = loadFail;
    mountPage();
    fireEvent.click(await screen.findByRole("button", { name: /Run Script/ }));
    await screen.findByRole("alert");
    nothingRecorded();
  });

  it("Retry runs the same action again and, once Python starts, the result is a real attempt", async () => {
    next = loadFail;
    mountPage();
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByRole("alert");
    const before = calls.length;
    next = ok;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(calls.length).toBeGreaterThan(before));
    await screen.findByText(/All Tests Passed/);
    expect(screen.queryByRole("alert")).toBeNull();
    // One check, one attempt: the pass is recorded once, in onCheckResult (audit C-01; before, onSolved recorded it a second time).
    const st = JSON.parse(stored("sqlp.py.stats")!)[EX.slug];
    expect(st).toMatchObject({ attempts: 1, passes: 1 });
  });

  it("a genuine failed check (the learner's code is wrong) is still recorded as before", async () => {
    next = (_c, tests) => (tests ? { ok: false, phase: "tests", stdout: "", ms: 2, error: "AssertionError" } : ok());
    mountPage();
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByText(/Tests Incomplete/);
    expect(JSON.parse(stored("sqlp.py.stats")!)[EX.slug]).toMatchObject({ attempts: 1, passes: 0 });
    expect(getProgress().mistakes?.[ref]).toBeTruthy();
  });
});

describe("PythonWorkspace badge", () => {
  const TASK = { id: "t", title: "Cart", type: "python" as const, instructions: "", starter: "x = 1\n", solution: "", tests: "assert True\n" };
  it("the badge never says Ready after a failed start, and does not for a failed Run either", async () => {
    next = loadFail;
    const onCheck = vi.fn(), onRun = vi.fn();
    render(<MemoryRouter><PythonWorkspace slug="s" title="T" task={TASK} onCheckResult={onCheck} onRunResult={onRun} defaultFiles={[{ name: "solution.py", content: TASK.starter }, { name: "main.py", content: "print(1)\n" }]} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByRole("alert");
    expect(screen.queryByText("Ready")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Run Script/ }));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(screen.queryByText("Ready")).toBeNull();
    expect(onCheck).not.toHaveBeenCalled();
    expect(onRun).not.toHaveBeenCalled();
  });
});

describe("runPythonTask carries the phase", () => {
  it("a load failure is reported with phase 'load' so callers can tell it from a failed test", async () => {
    const r = await runPythonTask({ id: "a", title: "", type: "python", instructions: "", starter: "", solution: "", tests: "assert f()" }, "x", async () => ({ ok: false, phase: "load", stdout: "", error: PY_START_MESSAGE, ms: 1 }));
    expect(r.ok).toBe(false);
    expect(r.phase).toBe("load");
  });
});

describe("PY-010: the exercise workspace never records a start failure", () => {
  const WEX: ExerciseDef = {
    id: "py:demo", domain: "python", source: { kind: "python-exercise", slug: "demo" }, title: "Demo exercise", difficulty: "Easy", topic: "basics", category: "basics",
    statement: "Return it.", objectives: ["Practise"], concepts: ["variables"], starterCode: "def f():\n    return 1\n",
    validation: { kind: "python-tests", tests: "assert f() == 1\n" }, hints: [],
  } as unknown as ExerciseDef;
  const port = () => ({ recordAttempt: vi.fn(), recordHint: vi.fn(), recordReveal: vi.fn(), recordRun: vi.fn() }) satisfies ProgressPort;
  const mountWs = (runner: () => Promise<PyResult>, p: ProgressPort) =>
    render(<MemoryRouter><ExerciseWorkspace exercise={WEX} adapter={createPythonAdapter({ runner: runner as never, stop: () => undefined })} layout="stack" editor="plain" progress={p} /></MemoryRouter>);

  it("Submit with Python unable to start: a visible plain message, no recordAttempt, no recordRun", async () => {
    const p = port();
    mountWs(async () => loadFail(), p);
    fireEvent.click(screen.getByRole("button", { name: /Submit/ }));
    expect((await screen.findByRole("alert")).textContent).toContain(PY_START_MESSAGE);
    expect(p.recordAttempt).not.toHaveBeenCalled();
    expect(p.recordRun).not.toHaveBeenCalled();
  });
  it("Run with Python unable to start is not recorded as a failed run (no Mistake Notebook entry)", async () => {
    const p = port();
    mountWs(async () => loadFail(), p);
    fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    await waitFor(() => expect(screen.queryByText(/Running\.\.\./)).toBeNull());
    expect(p.recordRun).not.toHaveBeenCalled();
    expect(p.recordAttempt).not.toHaveBeenCalled();
  });
  it("a wrong answer is still recorded (the guard only skips engine start failures)", async () => {
    const p = port();
    mountWs(async () => ({ ok: false, phase: "tests", stdout: "", ms: 1, error: "AssertionError" }), p);
    fireEvent.click(screen.getByRole("button", { name: /Submit/ }));
    await waitFor(() => expect(p.recordAttempt).toHaveBeenCalledTimes(1));
    expect(p.recordAttempt.mock.calls[0][1]).toBe(false);
  });
});
