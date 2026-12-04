// @vitest-environment jsdom
/** Phase 5 fix agent FB: H-01 (help after a clean solve), H-07 (no solution in the DOM), M-09, M-02, M-11. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { Question } from "../site/types";
import { allEvents } from "../site/lib/learning/events";
import { spokenText } from "../site/lib/learning/hintStages";
import { emitHintEvent } from "../site/lib/learning/hintRecord";
import { getProgress, markRevealed, recordAttempt, recordHint, resetProgress } from "../site/lib/progress";
import { HintLadder } from "../site/components/HintLadder";
import { AuthProvider } from "../site/lib/auth";
import { ExerciseWorkspace } from "../site/workspace/ExerciseWorkspace";
import { createFakeAdapter } from "../site/workspace/fake/fakeAdapter";
import type { ExerciseDef } from "../site/workspace/types";

const page = vi.hoisted(() => ({ value: { data: {} as Record<string, unknown>, params: {} as Record<string, string> } }));
vi.mock("../site/SiteApp", () => ({ usePage: () => page.value }));
import { QuestionPage } from "../site/pages/QuestionPage";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver ??= class { observe() {} disconnect() {} unobserve() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

const q28 = Object.values(import.meta.glob<Question>("../../public/data/q/*.json", { eager: true, import: "default" })).find((q) => q.number === 28)!;
const SOLUTION_TEXT = "LEFT JOIN orders o ON o.customer_id = cu.customer_id";
const APPROACH_TEXT = "preserving every customer regardless of order history";
const WHY_TEXT = "preserves every customer, filling unmatched";
const hintEvents = () => allEvents().filter((e) => e.t === "hint");

beforeEach(() => {
  localStorage.clear();
  resetProgress();
  page.value = { data: { index: [], topics: [{ slug: q28.topic, label: q28.topicLabel, folder: "", questions: [28] }], question: q28, notes: [], patterns: [] }, params: {} };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const solveClean = () => { expect(recordAttempt(28, "select 1", true)).toBe(true); };
const flags = () => { const { hintLevel, revealed, assisted, solvedAt } = getProgress().questions[28] ?? {}; return { hintLevel, revealed, assisted, solved: !!solvedAt }; };

describe("FB H-01: help opened after a clean solve changes nothing that was earned", () => {
  it("recordHint and markRevealed leave the flags and the event log alone once solvedAt is set", () => {
    solveClean();
    const before = flags();
    const eventsBefore = allEvents().length;
    recordHint(28, 3, 3);
    markRevealed(28);
    recordHint(28, 5, 4);
    expect(flags()).toEqual(before);
    expect(flags()).toMatchObject({ hintLevel: undefined, revealed: undefined, solved: true });
    expect(allEvents().length).toBe(eventsBefore);
  });
  it("before the solve the same calls still record (unsolved behaviour unchanged)", () => {
    recordHint(28, 2, 2);
    markRevealed(28);
    expect(flags()).toMatchObject({ hintLevel: 2, revealed: true });
  });
  it("HintLadder after a clean solve: walking to level 5 keeps the flags and the text still says independently", async () => {
    solveClean();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => { render(<MemoryRouter><HintLadder q={q28} /></MemoryRouter>); });
    expect(document.body.textContent).toContain("You solved this independently");
    for (const level of [1, 2, 3, 4, 5]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`Show level ${level}:`) }));
    expect(screen.getByText("Why it works")).toBeInTheDocument(); // viewing still works
    expect(flags()).toMatchObject({ hintLevel: undefined, revealed: undefined, assisted: false, solved: true });
    expect(document.body.textContent).toContain("You solved this independently");
    expect(confirm.mock.calls[0][0]).not.toMatch(/count as solved with assistance/);
  });
  it("the confirm text mentions assistance only while the question is unsolved", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await act(async () => { render(<MemoryRouter><HintLadder q={q28} /></MemoryRouter>); });
    for (const level of [1, 2, 3, 4]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`Show level ${level}:`) }));
    fireEvent.click(screen.getByRole("button", { name: /Show level 5:/ }));
    expect(confirm.mock.calls[0][0]).toMatch(/count as solved with assistance/);
  });
  it("QuestionPage Solution tab after a clean solve: opening it changes no flag", async () => {
    solveClean();
    await act(async () => { render(<MemoryRouter><AuthProvider><QuestionPage /></AuthProvider></MemoryRouter>); });
    fireEvent.click(screen.getByRole("tab", { name: "Solution" }));
    const d = screen.getByText("Reveal the solution").closest("details")!;
    d.open = true;
    fireEvent(d, new Event("toggle"));
    expect(document.body.textContent).toContain(SOLUTION_TEXT);
    expect(flags()).toMatchObject({ hintLevel: undefined, revealed: undefined, assisted: false });
  });
});

describe("FB H-07: the solution, approach and why are not in the page until the learner opens them", () => {
  it("SSR (prerender) HTML of a question page has none of the three texts", () => {
    const html = renderToString(<MemoryRouter><AuthProvider><QuestionPage /></AuthProvider></MemoryRouter>);
    expect(html).toContain("Reveal the solution");
    expect(html).toContain("Show the approach");
    expect(html).not.toContain("LEFT JOIN orders o ON");
    expect(html).not.toContain(APPROACH_TEXT);
    expect(html).not.toContain(WHY_TEXT);
  });
  it("client: nothing before the toggle; opening the summaries shows the content and an unsolved reveal is recorded with a stage", async () => {
    await act(async () => { render(<MemoryRouter><AuthProvider><QuestionPage /></AuthProvider></MemoryRouter>); });
    expect(document.body.textContent).not.toContain(SOLUTION_TEXT);
    expect(document.body.textContent).not.toContain(APPROACH_TEXT);
    expect(document.body.textContent).not.toContain(WHY_TEXT);
    fireEvent.click(screen.getByRole("tab", { name: "Solution" }));
    const open = (label: string) => { const d = screen.getByText(label).closest("details")!; d.open = true; fireEvent(d, new Event("toggle")); };
    open("Show the approach");
    expect(document.body.textContent).toContain(APPROACH_TEXT);
    expect(document.body.textContent).not.toContain(SOLUTION_TEXT);
    open("Reveal the solution");
    expect(document.body.textContent).toContain(SOLUTION_TEXT);
    expect(document.body.textContent).toContain(WHY_TEXT);
    expect(flags()).toMatchObject({ hintLevel: 5, revealed: true });
  });
  it("the panel stays a native details/summary (keyboard reachable), with the same labels", () => {
    const html = renderToString(<MemoryRouter><AuthProvider><QuestionPage /></AuthProvider></MemoryRouter>);
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Reveal the solution<\/summary>/);
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Show the approach<\/summary>/);
  });
});

describe("FB M-09: every hint event carries a stage 1..4", () => {
  it("the Solution tab reveal writes lvl 4 (stage), never 5", async () => {
    await act(async () => { render(<MemoryRouter><AuthProvider><QuestionPage /></AuthProvider></MemoryRouter>); });
    fireEvent.click(screen.getByRole("tab", { name: "Solution" }));
    const d = screen.getByText("Reveal the solution").closest("details")!;
    d.open = true;
    fireEvent(d, new Event("toggle"));
    expect(hintEvents().map((e) => e.lvl)).toEqual([4]);
  });
});

describe("FB M-02: one hint event per stage per item", () => {
  it("reopening the same Python or Daily hint on a later visit (more than the dedupe window later) appends nothing", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
      expect(emitHintEvent("py:cart", 1)).not.toBeNull();
      expect(emitHintEvent("daily:d031#g1", 2)).not.toBeNull();
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z")); // next visit: the page shows hint 1 again
      expect(emitHintEvent("py:cart", 1)).toBeNull();
      expect(emitHintEvent("daily:d031#g1", 2)).toBeNull();
      expect(hintEvents().length).toBe(2);
    } finally { vi.useRealTimers(); }
  });
  it("stage 3 holds levels 3 and 4: two clicks more than the dedupe window apart still make one event", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
      recordHint(28, 3, 3);
      vi.setSystemTime(new Date("2026-12-04T10:00:10Z"));
      recordHint(28, 4, 3);
      expect(hintEvents().map((e) => e.lvl)).toEqual([3]);
      expect(getProgress().questions[28]?.hintLevel).toBe(4); // the exact level is still stored
      vi.setSystemTime(new Date("2026-12-04T10:00:20Z"));
      emitHintEvent("py:cart", 3);
      vi.setSystemTime(new Date("2026-12-04T10:00:30Z"));
      expect(emitHintEvent("py:cart", 4)).toBeNull();
      expect(hintEvents().filter((e) => e.ref === "py:cart").length).toBe(1);
    } finally { vi.useRealTimers(); }
  });
  it("different stages, and different items, are still separate events", () => {
    emitHintEvent("py:cart", 1);
    emitHintEvent("py:cart", 2);
    emitHintEvent("py:other", 1);
    expect(hintEvents().length).toBe(3);
  });
});

describe("FB M-11: staged reveals are announced politely, only when revealed", () => {
  it("HintLadder has a polite live region that is empty on mount and gets the new hint on reveal", async () => {
    await act(async () => { render(<MemoryRouter><HintLadder q={q28} /></MemoryRouter>); });
    const region = () => document.querySelector('[data-testid="hint-announcer"]')!;
    expect(region()).toBeTruthy();
    expect(region().getAttribute("aria-live")).toBe("polite");
    expect(region().textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: /Show level 1:/ }));
    expect(region().textContent).toMatch(/Stage 1 of 4/);
    expect(region().textContent!.length).toBeGreaterThan(20);
  });
  it("the workspace ExplanationPanel has the same quiet region: empty on mount, then the revealed hint", () => {
    const ex: ExerciseDef = {
      id: "py:demo-fb", domain: "python", source: { kind: "authored", id: "demo-fb" }, title: "Demo", difficulty: "Easy", topic: "basics",
      statement: "Return the answer.", objectives: [], concepts: ["variables"], starterCode: "# start\n", validation: { kind: "python-stdout", expected: "1" },
      hints: [{ level: 1, title: "Concept", body: "HINT-ONE concept words" }, { level: 2, title: "Approach", body: "HINT-TWO approach words" }],
      solution: { code: "print(1)", explanation: "because" },
    };
    render(<MemoryRouter><ExerciseWorkspace exercise={ex} adapter={createFakeAdapter({ capabilities: ["run", "submit"] })} layout="stack" editor="plain" progress={null} /></MemoryRouter>);
    const b = screen.queryByRole("button", { name: "Expand Explanation" });
    if (b) fireEvent.click(b);
    const region = () => document.querySelector('[data-testid="workspace-explanation"] [data-testid="hint-announcer"]')!;
    expect(region().getAttribute("aria-live")).toBe("polite");
    expect(region().textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: /Show level 1/ }));
    expect(region().textContent).toMatch(/Stage 1 of 4.*HINT-ONE concept words/);
  });
});

describe("FB M-11: the spoken text keeps identifiers and blanks", () => {
  it("strips markdown marks but not underscores", () => {
    expect(spokenText("**Use** `customer_id`:\n```sql\nSELECT ___ FROM t;\n```")).toBe("Use customer_id: SELECT ___ FROM t;");
  });
});
