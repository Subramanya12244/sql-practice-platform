/** Practice assessment UI pieces (agent D): results, setup, clock announcements, SSR-safe shell. Real A modules, no doubles. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssessmentResult } from "../site/lib/learning/contract";
import { catalogue, TOPICS } from "../site/lib/learning/topics";
import { AssessResults } from "../site/components/assess/AssessResults";
import { AssessSetup } from "../site/components/assess/AssessSetup";
import { AssessClock } from "../site/components/assess/AssessClock";
import { AssessmentPracticePage } from "../site/pages/AssessmentPracticePage";

const result = (over: Partial<AssessmentResult> = {}): AssessmentResult => ({
  id: "as-1", at: "2026-12-04T12:00:00.000Z",
  spec: { domains: ["sql"], count: 3, minutes: null, progression: "fixed" },
  items: [
    { ref: "sql:1", topic: "sql:left-join", difficulty: "Easy", ok: true, sec: 65, hints: 0, explanation: null },
    { ref: "sql:2", topic: "sql:left-join", difficulty: "Medium", ok: false, sec: 125, hints: 0, explanation: "LEFT JOIN keeps unmatched rows; filter in ON, not WHERE." },
    { ref: "py:p1", topic: "python:fundamentals", difficulty: "Hard", ok: false, sec: null, hints: 0, explanation: null },
  ],
  byTopic: [{ topic: "python:fundamentals", correct: 0, total: 1 }, { topic: "sql:left-join", correct: 1, total: 2 }],
  next: [{ id: "r1", kind: "practise", topic: "sql:left-join", title: "Practise SQL LEFT JOIN", why: "1 of 2 items missed in this assessment", rule: "weak.assessed", to: "/questions", priority: 5 }],
  ...over,
});
const meta = (ref: string) => ({ title: `Title ${ref}`, path: `/x/${ref}` });
const props = { unreached: 0, timedOut: false, meta, topicLabel: (t: string) => `Label ${t}`, onAgain: () => {} };
const renderResults = (r: AssessmentResult, extra: Partial<Parameters<typeof AssessResults>[0]> = {}) => render(<MemoryRouter><AssessResults result={r} {...props} {...extra} /></MemoryRouter>);

describe("AssessResults", () => {
  it("shows the real score, per-topic breakdown, items, explanation and next steps", () => {
    renderResults(result(), { stateLabel: (t) => (t === "sql:left-join" ? "Practising" : undefined) });
    expect(screen.getByLabelText("1 of 3 correct on the first try")).toBeTruthy(); // H-06: correct means first try
    expect(screen.getByText(/1 without a hint/)).toBeTruthy();
    const topics = within(screen.getByRole("heading", { name: "By topic" }).closest("section")!);
    expect(topics.getByText("Label sql:left-join")).toBeTruthy();
    expect(topics.getByText("now practising")).toBeTruthy();
    expect(topics.getByText("(2 topics)")).toBeTruthy();
    expect(screen.getAllByText("Incorrect")).toHaveLength(2);
    expect(screen.getByText(/filter in ON, not WHERE/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Practise SQL LEFT JOIN" })).toBeTruthy();
    expect(screen.getByText("time unknown")).toBeTruthy();
  });
  it("says so when an incorrect item has no explanation, and never invents one", () => {
    renderResults(result());
    expect(screen.getAllByText(/no written explanation/)).toHaveLength(1);
    expect(screen.getAllByText("Why the answer works")).toHaveLength(2);
  });
  it("shows a loading note while explanations load", () => {
    renderResults(result(), { loadingExplanations: true });
    expect(screen.getAllByText("Loading the explanation.")).toHaveLength(1);
  });
  it("reports items not reached and a timeout without counting them as wrong", () => {
    renderResults(result(), { unreached: 2, timedOut: true });
    expect(screen.getByText(/2 not reached/)).toBeTruthy();
    expect(screen.getByText(/time ran out/)).toBeTruthy();
    expect(screen.getByText(/do not change mastery/)).toBeTruthy();
  });
  it("an empty run shows no score and no fake zero", () => {
    renderResults(result({ items: [], byTopic: [], next: [] }), { timedOut: true });
    expect(screen.queryByLabelText(/correct$/)).toBeNull();
    expect(screen.getByText(/nothing to score and mastery did not change/)).toBeTruthy();
    expect(screen.getByText(/No recommendation for these topics yet/)).toBeTruthy();
  });
  it("starts a new assessment", () => {
    const onAgain = vi.fn();
    renderResults(result(), { onAgain });
    fireEvent.click(screen.getByRole("button", { name: "New assessment" }));
    expect(onAgain).toHaveBeenCalled();
  });
});

describe("AssessSetup", () => {
  const index = [{ number: 1, topic: "left-join", difficulty: "Easy", concepts: [] }, { number: 2, topic: "aggregations", difficulty: "Medium", concepts: [] }];
  const cat = catalogue(index, [{ slug: "p1", difficulty: "Easy", category: "fundamentals", concepts: [] }, { slug: "np1", difficulty: "Easy", category: "processing", topic: "python-numpy", concepts: ["NumPy vectorisation"] }]);
  const base = { catalogue: cat, topics: TOPICS, models: [], history: [], ready: true };

  it("starts with the chosen spec (domains, count, timer, progression)", () => {
    const onStart = vi.fn();
    render(<AssessSetup {...base} onStart={onStart} />);
    fireEvent.click(screen.getByLabelText(/NumPy/));
    fireEvent.change(screen.getByLabelText("Number of items"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Timer"), { target: { value: "30" } });
    fireEvent.click(screen.getByLabelText(/Fixed ramp/));
    fireEvent.click(screen.getByRole("button", { name: /Start assessment/ }));
    expect(onStart).toHaveBeenCalledWith({ domains: ["sql", "python", "numpy"], count: 5, minutes: 30, progression: "fixed" });
  });
  it("waits for the learner model and refuses an empty selection", () => {
    const { rerender } = render(<AssessSetup {...base} ready={false} onStart={() => {}} />);
    expect((screen.getByRole("button", { name: /Start assessment/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toMatch(/Reading your progress/);
    rerender(<AssessSetup {...base} onStart={() => {}} />);
    fireEvent.click(screen.getByLabelText(/^SQL/));
    fireEvent.click(screen.getByLabelText(/^Python/));
    expect((screen.getByRole("button", { name: /Start assessment/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toMatch(/No items match/);
  });
  it("lists item counts from the catalogue and past runs from events, with a row count", () => {
    render(<AssessSetup {...base} history={[{ sid: "as-a", at: "2026-12-03T10:00:00Z", total: 5, correct: 3, passed: 3, refs: [] }]} onStart={() => {}} />);
    expect(screen.getByLabelText(/^SQL/).closest("label")!.textContent).toMatch(/\(2 items\)/);
    expect(screen.getByText("3/5 correct on the first try")).toBeTruthy();
    expect(screen.getByText("(1 run)")).toBeTruthy();
  });
});

describe("AssessClock announces sparingly", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("says nothing for an untimed run and nothing each second", () => {
    const { container } = render(<AssessClock endsAt={null} onExpire={() => {}} />);
    expect(container.textContent).toBe("");
  });
  it("speaks at 5 minutes, 1 minute and time up only; calls onExpire once at zero", () => {
    let now = 1_000_000;
    const end = now + 6 * 60_000;
    const onExpire = vi.fn();
    render(<AssessClock endsAt={end} now={() => now} onExpire={onExpire} />);
    const live = () => screen.getByRole("status").textContent;
    expect(live()).toBe("");
    const advance = (ms: number) => act(() => { now += ms; vi.advanceTimersByTime(ms); });
    advance(30_000); // 5:30 left
    expect(live()).toBe("");
    advance(40_000); // 4:50 left
    expect(live()).toBe("5 minutes left.");
    advance(60_000); // 3:50
    expect(live()).toBe("5 minutes left."); // unchanged: no per-minute chatter
    advance(170_000); // 1:00 left
    expect(live()).toBe("1 minute left.");
    expect(onExpire).not.toHaveBeenCalled();
    advance(60_000);
    expect(live()).toBe("Time is up. The assessment has ended.");
    expect(onExpire).toHaveBeenCalledTimes(1);
    advance(5000);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
  it("resuming with 40 seconds left says one minute, not five", () => {
    const now = 5_000_000;
    render(<AssessClock endsAt={now + 40_000} now={() => now} onExpire={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("1 minute left.");
  });
  it("the visible clock is hidden from assistive tech and labelled in minutes", () => {
    const now = 5_000_000;
    render(<AssessClock endsAt={now + 125_000} now={() => now} onExpire={() => {}} />);
    expect(screen.getByRole("timer").getAttribute("aria-label")).toBe("3 minutes left");
    expect(screen.getByRole("timer").getAttribute("aria-live")).toBe("off");
  });
});

describe("page shell", () => {
  it("renders the same placeholder on the server, with no progress-dependent text", () => {
    const html = renderToString(<MemoryRouter><AssessmentPracticePage /></MemoryRouter>);
    expect(html).toContain("Practice assessment");
    expect(html).not.toMatch(/Item \d of|correct|Start assessment/);
  });
});
