// Audit C-08: a failed Python check inside the mixed practice assessment reaches the mistake notebook, the same as on the practice
// page. Audit C-05: /assessment/practice?topics=... pre-fills the setup form (nothing starts on its own).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../site/lib/pyExercises", () => ({
  loadExercise: async (slug: string) => ({ slug, code: "PY-001", title: "Sum a list", difficulty: "Easy", category: "fundamentals", concepts: [], body: "Sum it.", task: { starter: "def f(x):\n    return 0\n", tests: [] } }),
}));
vi.mock("../site/lib/tasks", () => ({
  runPythonTask: vi.fn(async () => ({ ok: false, message: "AssertionError: expected 6, got 0", counts: { visible: { passed: 0, total: 2 }, hidden: { passed: 0, total: 1 } } })),
}));
vi.mock("../site/lib/pyRunner", async (orig) => ({ ...(await orig<typeof import("../site/lib/pyRunner")>()), runPython: vi.fn() }));
vi.mock("../site/components/CodeEditor", () => ({ default: ({ value }: { value: string }) => <textarea aria-label="Python editor" defaultValue={value} /> }));

import { PyItem } from "../site/components/assess/AssessItems";
import { AssessSetup } from "../site/components/assess/AssessSetup";
import { catalogue, TOPICS } from "../site/lib/learning/topics";
import { getProgress, resetProgress } from "../site/lib/progress";
import { resetEventDedupe } from "../site/lib/learning/events";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });
beforeEach(() => { localStorage.clear(); resetProgress(); resetEventDedupe(); });

describe("assessment Python failure", () => {
  it("records a graded mistake for the exercise", async () => {
    const onAttempt = vi.fn();
    render(<MemoryRouter><PyItem slug="sum-a-list" onAttempt={onAttempt} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /Check/ }));
    await waitFor(() => expect(onAttempt).toHaveBeenCalledWith(false));
    const m = getProgress().mistakes?.["py:sum-a-list"];
    expect(m).toMatchObject({ kind: "python", topic: "fundamentals", count: 1 });
    expect(Object.keys(m!.categories)).toHaveLength(1);
  });
});

describe("assessment setup deep link", () => {
  const index = [{ number: 1, topic: "left-join", difficulty: "Easy", concepts: [] }, { number: 2, topic: "aggregations", difficulty: "Medium", concepts: [] }];
  const cat = catalogue(index, [{ slug: "p1", difficulty: "Easy", category: "fundamentals", concepts: [] }]);
  it("pre-fills domains and topics from ?topics= and starts only on submit", async () => {
    window.history.replaceState(null, "", "/assessment/practice?topics=sql:left-join");
    const onStart = vi.fn();
    render(<AssessSetup catalogue={cat} topics={TOPICS} models={[]} history={[]} ready onStart={onStart} />);
    await waitFor(() => expect((screen.getByLabelText(/^Python/) as HTMLInputElement).checked).toBe(false));
    expect((screen.getByLabelText(/^SQL/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/^LEFT JOIN/) as HTMLInputElement).checked).toBe(true);
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Start assessment/ }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ domains: ["sql"], topics: ["sql:left-join"] }));
  });
});

describe("the three assessment flows link each other (C-09, D6)", () => {
  it("names the current one and links the other two", async () => {
    const { AssessFlows } = await import("../site/components/assess/AssessFlows");
    render(<MemoryRouter><AssessFlows current="/practice/python/assessment" /></MemoryRouter>);
    const list = screen.getByRole("list", { name: "Assessment kinds" });
    expect(list.querySelector('[aria-current="page"]')?.textContent).toBe("Timed Python assessment (this page)");
    expect(screen.getByRole("link", { name: "Practice assessment" }).getAttribute("href")).toBe("/assessment/practice");
    expect(screen.getByRole("link", { name: "Account assessments" }).getAttribute("href")).toBe("/assessments");
  });
});
