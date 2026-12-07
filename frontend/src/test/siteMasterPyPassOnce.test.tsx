// Audit C-01: one passing Python check on the practice page is ONE attempt and ONE pass, in the stats, the event log and the
// revision history. Before the fix the page recorded it twice (onCheckResult, then onSolved), which inflated the learner model.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PyResult } from "../site/lib/pyRunner";

let next: (code: string, tests?: string) => PyResult = () => ({ ok: true, stdout: "", ms: 1 });
vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => true, stopPython: () => undefined, resetPython: () => undefined,
  runPython: (code: string, tests?: string) => Promise.resolve(next(code, tests)),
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
import { getProgress, resetProgress } from "../site/lib/progress";
import { resetEventDedupe } from "../site/lib/learning/events";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView ??= () => {};
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

const ref = `py:${EX.slug}`;
const stats = () => JSON.parse(localStorage.getItem("sqlp.py.stats") ?? "{}")[EX.slug];
const attempts = () => (getProgress().events ?? []).filter((e) => e.ref === ref && e.t === "attempt");

beforeEach(() => { localStorage.clear(); resetProgress(); resetEventDedupe(); localStorage.clear(); next = () => ({ ok: true, stdout: "", ms: 1 }); });
afterEach(cleanup);

describe("C-01: a Python pass on the practice page is recorded once", () => {
  it("one passing check: attempts 1, passes 1, one attempt event, one revision entry, exercise completed", async () => {
    render(<MemoryRouter><PythonExercisePage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByText(/All Tests Passed/);
    await waitFor(() => expect(stats()).toBeTruthy());
    expect(stats()).toMatchObject({ attempts: 1, passes: 1, lastOk: true });
    expect(attempts().map((e) => e.ok)).toEqual([true]);
    expect(getProgress().revision?.[ref]?.history).toHaveLength(1);
    expect(getProgress().lessons?.[ref]).toBeTruthy();
  });

  it("a failed check then a pass: attempts 2, passes 1, events [false, true]", async () => {
    next = (_c, tests) => (tests ? { ok: false, phase: "tests", stdout: "", ms: 2, error: "AssertionError" } : { ok: true, stdout: "", ms: 1 });
    render(<MemoryRouter><PythonExercisePage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Check Tests/ }));
    await screen.findByText(/Tests Incomplete/);
    // A real retry lands outside the 2 s dedupe window.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 5000);
    next = () => ({ ok: true, stdout: "", ms: 1 });
    fireEvent.click(screen.getByRole("button", { name: /Check Tests/ }));
    await screen.findByText(/All Tests Passed/);
    vi.useRealTimers();
    expect(stats()).toMatchObject({ attempts: 2, passes: 1 });
    expect(attempts().map((e) => e.ok)).toEqual([false, true]);
  });
});

describe("C-13: the practice page points to the real tracer", () => {
  it("links 'Step through it in the workspace' to this exercise", async () => {
    render(<MemoryRouter><PythonExercisePage /></MemoryRouter>);
    const a = await screen.findByTestId("py-step-through");
    expect(a.getAttribute("href")).toBe(`/workspace?e=${encodeURIComponent(ref)}`);
  });
});
