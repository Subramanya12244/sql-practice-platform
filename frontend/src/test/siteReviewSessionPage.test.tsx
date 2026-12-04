// /review as a revision session (pages/ReviewPage.tsx + components/review/SessionRunner.tsx). The two practice components are
// replaced by stubs that make the same store calls the real ones make on a graded submit (recordAttempt / recordPyAttempt), so the
// review scope, the schedule-once rule and the notebook are exercised for real.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { getProgress, replaceProgress, resetProgress } from "../site/lib/progress";
import type { Progress } from "../site/lib/progress";
import type { RevItem } from "../site/lib/revision";
import type { QuestionSummary } from "../site/types";
import type { PyExerciseMeta } from "../site/lib/pyExercises";

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data }) }));
vi.mock("../site/components/PracticePanel", async () => {
  const { recordAttempt: rec } = await import("../site/lib/progress");
  return {
    default: ({ question, onSolved }: { question: { number: number }; onSolved?: (r: { correct: boolean }, sql: string) => void }) => (
      <div>
        <button onClick={() => { rec(question.number, `q${Math.random()}`, true); onSolved?.({ correct: true }, "s"); }}>stub pass</button>
        <button onClick={() => { rec(question.number, `q${Math.random()}`, false, "Wrong result"); onSolved?.({ correct: false }, "s"); }}>stub fail</button>
      </div>
    ),
  };
});
vi.mock("../site/components/PythonWorkspace", () => ({
  PythonWorkspace: ({ onCheckResult }: { onCheckResult?: (r: { ok: boolean; message: string }, code: string) => void }) => (
    <div>
      <button onClick={() => onCheckResult?.({ ok: true, message: "ok" }, "c")}>py pass</button>
      <button onClick={() => onCheckResult?.({ ok: false, message: "AssertionError: expected 3" }, "c")}>py fail</button>
    </div>
  ),
}));
vi.mock("../site/lib/data", async (orig) => ({
  ...(await orig<typeof import("../site/lib/data")>()),
  loadQuestion: async (slug: string) => ({ number: Number(slug.slice(1)), slug, title: `Question ${slug.slice(1)}`, problem: "Find the rows.", objective: "Return ids.", solution: "select id from t", difficulty: "Medium", topic: "joins", topicLabel: "Joins" }),
}));
vi.mock("../site/lib/pyExercises", async (orig) => ({
  ...(await orig<typeof import("../site/lib/pyExercises")>()),
  loadExercise: async (slug: string) => ({ slug, title: `Py ${slug}`, category: "dsa", difficulty: "Easy", concepts: [], body: "Write a function.", task: { starter: "def f(): pass", solution: "def f(): return 1", tests: "assert f()==1", explanation: "x" } }),
}));
import { ReviewPage } from "../site/pages/ReviewPage";

const q = (n: number, topic: string, label: string, difficulty = "Medium"): QuestionSummary => ({ number: n, slug: `q${n}`, title: `Question ${n}`, topic, topicLabel: label, difficulty, concepts: [] }) as unknown as QuestionSummary;
const py = (slug: string): PyExerciseMeta => ({ slug, code: `PY-${slug}`, title: `Py ${slug}`, category: "dsa", difficulty: "Easy", concepts: [] }) as unknown as PyExerciseMeta;
const sched = (due: string, extra: Partial<RevItem> = {}): RevItem => ({ due, interval: 3, streak: 1, stage: 1, last: "2026-11-01T00:00:00.000Z", history: [{ at: "2026-11-01T00:00:00.000Z", ok: true }], ...extra });
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const mistakeRec = (ref: string, count = 2) => ({ ref, kind: "sql" as const, topic: "joins", categories: { join: count }, count, runErrors: 0, firstAt: "2026-11-01T00:00:00.000Z", lastAt: "2026-11-02T00:00:00.000Z" });
const rev = (k: string) => getProgress().revision?.[k];
const view = (entry = "/review") => render(<MemoryRouter initialEntries={[entry]}><ReviewPage /></MemoryRouter>);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T10:00:00Z"));
  localStorage.clear(); resetProgress();
  page.data = { index: [q(1, "joins", "Joins", "Hard"), q(2, "joins", "Joins"), q(3, "cte", "CTEs")], exercises: [py("a")], topics: [] };
  replaceProgress({ ...empty(), questions: { 1: { attempts: 2, solvedAt: "2026-11-01T00:00:00Z" }, 2: { attempts: 1, solvedAt: "2026-11-01T00:00:00Z" } },
    revision: { "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-09"), "py:a": sched("2026-11-09") }, mistakes: { "sql:1": mistakeRec("sql:1") } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("/review page", () => {
  it("prerenders only the static shell: nothing that depends on progress or the date", () => {
    const html = renderToString(<MemoryRouter><ReviewPage /></MemoryRouter>);
    expect(html).toContain("Review queue");
    expect(html).toContain("How the schedule works");
    expect(html).not.toContain("Start session (");
    expect(html).not.toContain("Due now");
    expect(html).not.toContain("Question 1");
  });

  it("shows the unified due count, the revision streak and the rule table after mount", async () => {
    view();
    const stats = await screen.findByRole("region", { name: "Revision statistics" });
    expect(within(stats).getByText("Due now").closest("div")).toHaveTextContent("3");
    expect(within(stats).getByText("Revision streak").closest("div")).toHaveTextContent("0 days");
    fireEvent.click(screen.getByText("How the schedule works"));
    expect(screen.getByText("R7-recall")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Improvement over time" })).toHaveTextContent(/too short/);
  });

  it("starts a session from the due queue: wrong, retry, schedule changes once, summary from real outcomes", async () => {
    view();
    fireEvent.click(await screen.findByRole("button", { name: /Start session \(3\)/ }));
    // most overdue first: Q1 (2 days, Hard, a recorded mistake)
    expect(await screen.findByRole("heading", { name: /Q1 Question 1/ })).toBeInTheDocument();
    expect(screen.getByText("item 1 of 3")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("stub fail"));
    const out = await screen.findByTestId("review-outcome");
    expect(out).toHaveTextContent(/Not quite\. It comes back in 1 day/);
    expect(rev("sql:1")).toMatchObject({ stage: 0, due: "2026-11-11" });
    const h = rev("sql:1")!.history;
    expect(h).toHaveLength(2);
    expect(h.at(-1)).toMatchObject({ ok: false, rev: true, late: true });

    fireEvent.click(screen.getByText("stub pass")); // the retry
    await waitFor(() => expect(screen.getByTestId("review-outcome")).toHaveTextContent(/Fixed on the retry/));
    expect(rev("sql:1")!.history).toHaveLength(2); // a retry is an attempt, the schedule is not changed again
    expect(getProgress().questions[1].attempts).toBe(4); // but both submits were counted as attempts

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("item 2 of 3")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("stub pass"));
    expect(await screen.findByTestId("review-outcome")).toHaveTextContent(/Remembered\. It moves further out/);
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    const sum = await screen.findByTestId("review-summary");
    expect(sum).toHaveTextContent("1 of 2 remembered on the first try. 1 missed, 1 fixed on a retry.");
    expect(sum).toHaveTextContent(/next review is due 2026-11-11/);
    expect(getProgress().events?.filter((e) => e.t === "review").map((e) => [e.ref, e.ok])).toEqual([["sql:1", false], ["sql:2", true]]);
    // back to the queue: the streak now counts today
    fireEvent.click(within(sum).getByRole("button", { name: "Back to the queue" }));
    const stats = await screen.findByRole("region", { name: "Revision statistics" });
    expect(within(stats).getByText("Revision streak").closest("div")).toHaveTextContent("1 day");
  });

  it("filters by topic: the session and the list only hold that topic's problems", async () => {
    view();
    const select = await screen.findByLabelText("Topic");
    fireEvent.change(select, { target: { value: "sql:joins" } });
    expect(screen.getByRole("button", { name: /Start session \(2\)/ })).toBeInTheDocument();
    expect(screen.queryByText(/PY-a/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Kind"), { target: { value: "python" } });
    expect(screen.getByRole("button", { name: "Start session" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/Nothing scheduled matches/);
  });

  it("marks a mistake understood: the flag, one step longer, never mastered", async () => {
    view();
    fireEvent.click(await screen.findByRole("button", { name: /Start session/ }));
    fireEvent.click(await screen.findByText("stub fail"));
    fireEvent.click(await screen.findByRole("button", { name: /I understand this now/ }));
    expect(getProgress().mistakes!["sql:1"].understood).toBeTruthy();
    expect(rev("sql:1")).toMatchObject({ stage: 1, interval: 3, streak: 0 });
    expect(await screen.findByText(/Marked understood/)).toBeInTheDocument();
  });

  it("re-solves Python inline and counts the check as a review once", async () => {
    replaceProgress({ ...getProgress(), questions: {}, revision: { "py:a": sched("2026-11-05") }, mistakes: {} });
    view();
    fireEvent.click(await screen.findByRole("button", { name: /Start session \(1\)/ }));
    fireEvent.click(await screen.findByText("py fail"));
    expect(await screen.findByTestId("review-outcome")).toHaveTextContent(/Not quite/);
    fireEvent.click(screen.getByText("py fail")); // a retry that fails again
    expect(rev("py:a")!.history.filter((h) => h.rev)).toHaveLength(1);
    expect(getProgress().mistakes!["py:a"].count).toBe(2); // both checks reached the notebook
  });

  it("Daily exercises: open link plus a self-report that moves the schedule but is not logged as mastery evidence", async () => {
    replaceProgress({ ...getProgress(), revision: {}, questions: {}, mistakes: { "daily:d001#g1": { ...mistakeRec("daily:d001#g1", 1), kind: "python", topic: "python-fundamentals" } } });
    view();
    fireEvent.click(await screen.findByRole("button", { name: /Start session \(1\)/ }));
    expect(await screen.findByRole("link", { name: /Open the exercise/ })).toHaveAttribute("target", "_blank");
    fireEvent.click(screen.getByRole("button", { name: "I did not remember it" }));
    expect(await screen.findByTestId("review-outcome")).toBeInTheDocument();
    expect(rev("daily:d001#g1")!.history[0]).toMatchObject({ ok: false, rev: true, self: true });
    expect(getProgress().events?.some((e) => e.ref === "daily:d001#g1")).toBeFalsy();
  });

  it("M-04: a correct review of an item that already passed today says the schedule did not change (and says it in the summary)", async () => {
    replaceProgress({ ...getProgress(), revision: { "sql:2": sched("2026-11-13", { history: [{ at: "2026-11-10T08:00:00.000Z", ok: true }] }) } });
    view("/review?item=sql:2");
    fireEvent.click(await screen.findByText("stub pass"));
    const out = await screen.findByTestId("review-outcome");
    expect(out).toHaveTextContent(/Already reviewed today, so the schedule did not change/);
    expect(out).not.toHaveTextContent(/moves further out/);
    expect(rev("sql:2")!.history).toHaveLength(1); // nothing written, as the R12 rule says
    expect(getProgress().events?.some((e) => e.t === "review")).toBeFalsy();
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(await screen.findByTestId("review-summary")).toHaveTextContent(/already passed today, so the schedule did not change/);
  });

  it("H-02: self-reported Daily reviews are shown apart and are not in the Remembered figure", async () => {
    replaceProgress({ ...getProgress(), revision: {
      "sql:2": sched("2026-11-13", { history: [{ at: "2026-11-10T08:00:00.000Z", ok: true, rev: true }] }),
      "day:d001": sched("2026-11-13", { history: [{ at: "2026-11-10T08:00:00.000Z", ok: false, rev: true, self: true }, { at: "2026-11-09T08:00:00.000Z", ok: true, rev: true, self: true }] }),
    } });
    view();
    const stats = await screen.findByRole("region", { name: "Revision statistics" });
    expect(within(stats).getByText("Reviews this week").closest("div")).toHaveTextContent("1");
    expect(within(stats).getByText("Remembered").closest("div")).toHaveTextContent("100%");
    expect(screen.getByTestId("review-self-note")).toHaveTextContent(/2 this week, 2 in total, 1 remembered\) are not counted/);
  });

  it("?item= (the notebook's Retry) opens that problem as a one-item session, even when it has no schedule", async () => {
    view("/review?item=sql%3A3");
    expect(await screen.findByRole("heading", { name: /Q3 Question 3/ })).toBeInTheDocument();
    expect(screen.getByText("item 1 of 1")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("stub pass"));
    expect(await screen.findByTestId("review-outcome")).toHaveTextContent(/Remembered/);
    expect(rev("sql:3")).toMatchObject({ stage: 0, interval: 1 }); // first correct answer: tomorrow
  });

  it("shows improvement over time once there are reviews in two weeks, and says so plainly when there are not", async () => {
    const h = (at: string, ok: boolean) => ({ at: `${at}T10:00:00.000Z`, ok, rev: true });
    replaceProgress({ ...getProgress(), revision: { "sql:2": sched("2026-11-20", { history: [h("2026-11-02", false), h("2026-11-10", true)] }) } });
    view();
    const sec = await screen.findByRole("region", { name: "Improvement over time" });
    expect(sec).toHaveTextContent(/\+100 points/);
    expect(sec).not.toHaveTextContent(/too short/);
  });
});
