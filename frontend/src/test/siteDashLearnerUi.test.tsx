// The three dashboard sheets (Phase 5): the server placeholder, the populated and empty views from fixtures, the facade hook
// (after-mount, memoised, failure-safe) and a hydration check over the prerendered HTML. The engine is a double
// (vi.mock of lib/learning/engine); the real engine is exercised in siteDashLearnerEngine.test.ts.
import { act } from "react-dom/test-utils";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOPICS } from "../site/lib/learning/topics";
import { EXERCISES, INDEX, advancedLearner, due, midLearner, newLearner, rec } from "./siteDashLearnerFixtures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data }) }));

const eng = vi.hoisted(() => ({ models: [] as unknown[], due: [] as unknown[], recs: [] as unknown[], calls: { mastery: 0, due: 0, rec: 0 }, throwIn: "", nows: [] as Date[] }));
vi.mock("../site/lib/learning/engine", () => ({
  loadEngine: async () => ({
    topics: (await import("../site/lib/learning/topics")).TOPICS,
    catalogue: () => [],
    masteryModel: (i: { now: Date }) => { eng.calls.mastery++; eng.nows.push(i.now); if (eng.throwIn === "mastery") throw new Error("boom"); return eng.models; },
    dueItems: () => { eng.calls.due++; return eng.due; },
    recommend: () => { eng.calls.rec++; return eng.recs; },
  }),
}));

import { NOT_READY, useLearnerModel, type LearnerModel } from "../site/lib/learning/index";
import { LearnedSheet, NextSheet, StrugglingSheet } from "../site/components/dash/LearnerSheets";
import { projectsBeforeMount } from "../site/lib/dashboardModel";
import { replaceProgress, getProgress } from "../site/lib/progress";

const model = (o: Partial<LearnerModel>): LearnerModel => ({ ...NOT_READY, ready: true, topics: TOPICS, ...o });
const wrap = (el: React.ReactElement) => <MemoryRouter>{el}</MemoryRouter>;
const ssr = (el: React.ReactElement) => renderToString(<StaticRouter location="/">{el}</StaticRouter>);
const sheets = (m: LearnerModel, extra: { firstLesson?: string; dueCards?: number } = {}) => (
  <>
    <LearnedSheet model={m} activity={projectsBeforeMount([], [])} />
    <StrugglingSheet model={m} index={INDEX} exercises={EXERCISES} dueCards={extra.dueCards ?? 0} />
    <NextSheet model={m} actions={[]} firstLesson={extra.firstLesson} />
  </>
);

beforeEach(() => {
  localStorage.clear();
  page.data = { index: INDEX, exercises: EXERCISES };
  Object.assign(eng, { models: [], due: [], recs: [], throwIn: "", nows: [], calls: { mastery: 0, due: 0, rec: 0 } });
  replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
});
afterEach(cleanup);

describe("server placeholder (ready = false)", () => {
  const html = ssr(sheets(NOT_READY));
  it("renders the three headings and a fixed-height busy body, with no figure and no empty-state claim", () => {
    for (const h of ["What you have learned", "What you are struggling with", "What to do next"]) expect(html).toContain(h);
    expect(html.match(/aria-busy="true"/g)).toHaveLength(3);
    expect(html).toContain("df-ph--learned");
    expect(html).not.toMatch(/\(\d+ (rows?|topics?|actions?)\)/);
    expect(html).not.toContain("Nothing learned yet");
    expect(html).not.toContain("Not started");
  });
  it("is deterministic: two renders are the same string", () => {
    expect(ssr((sheets(NOT_READY)))).toBe(html);
  });
  it("NOT_READY is one constant object with empty arrays", () => {
    expect(NOT_READY.ready).toBe(false);
    expect([NOT_READY.models, NOT_READY.recommendations, NOT_READY.due]).toEqual([[], [], []]);
  });
});

describe("a new learner sees first steps and no fake numbers", () => {
  it("empty learned and struggling sections, first steps under next, links to real routes", () => {
    render(wrap(sheets(model({ models: newLearner() }), { firstLesson: "intro-to-sql" })));
    expect(screen.getByText("Nothing learned yet")).toBeInTheDocument();
    expect(screen.getByText("Nothing flagged")).toBeInTheDocument();
    const next = screen.getByRole("region", { name: "What to do next" });
    expect(within(next).getByRole("link", { name: /Read the first SQL lesson/ })).toHaveAttribute("href", "/learn/intro-to-sql");
    expect(within(next).getByRole("link", { name: /Solve a first SQL question/ })).toHaveAttribute("href", "/questions");
    expect(within(next).getByRole("link", { name: /Run a first Python exercise/ })).toHaveAttribute("href", "/practice/python");
    expect(within(next).getByText("(3 actions)")).toBeInTheDocument();
    // no domain ledger, no state counts, no bar
    expect(screen.queryByText(/not started/i)).toBeNull();
    expect(screen.queryAllByTestId("heat-bar").length).toBe(0);
  });
});

describe("a mid learner", () => {
  const m = () => model({ models: midLearner(), due: [due("sql:12", { overdueDays: 3, reason: "wrong yesterday" }), due("py:sum-list")], recommendations: [rec(), rec({ id: "r2", kind: "advance", title: "Try a harder Aggregations question", why: "5 of 8 solved without hints.", rule: "advance.ready", to: "/topics/aggregations", priority: 40 })] });

  it("learned: domain ledgers with counts, started topics with their one-line reason, the rest behind a toggle", () => {
    render(wrap(sheets(m())));
    const learned = screen.getByRole("region", { name: "What you have learned" });
    const sql = within(learned).getByRole("region", { name: "SQL topics" });
    expect(within(sql).getByText("19 topics: 1 proficient · 1 practising · 1 learning · 16 not started")).toBeInTheDocument();
    expect(within(sql).getByRole("link", { name: "Aggregations" })).toHaveAttribute("href", "/topics/aggregations");
    expect(within(sql).getByText("Solved 6 of 10 with 4 independent.")).toBeInTheDocument();
    expect(within(sql).getByText("(3 topics)")).toBeInTheDocument();
    expect(within(sql).queryByText("Window Functions")).toBeNull(); // only started topics until "Show all"
    const pandas = within(learned).getByRole("region", { name: "Pandas topics" });
    expect(within(pandas).getByText("(1 topic)")).toBeInTheDocument();
    fireEvent.click(within(pandas).getByRole("button", { name: "Show all 4 Pandas topics" }));
    expect(within(pandas).getByText("(4 topics)")).toBeInTheDocument();
    expect(within(pandas).getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");
    // state is a word, not only a glyph
    expect(within(sql).getAllByText("Proficient").length).toBeGreaterThan(0);
  });

  it("learned: improvement comes from the trend, with both figures", () => {
    render(wrap(sheets(m())));
    expect(screen.getByText("+30 points")).toBeInTheDocument();
    expect(screen.getByText("Recent attempts pass 30 points more often than the ones before them. 80% of recent attempts passed.")).toBeInTheDocument();
  });

  it("struggling: weak topics with evidence, repeated mistakes, due rows with links", () => {
    render(wrap(sheets(m(), { dueCards: 2 })));
    const s = screen.getByRole("region", { name: "What you are struggling with" });
    expect(within(s).getByText("30% of recent attempts passed (10 graded attempts) · repeated: JOIN ×4 · 3 hints used")).toBeInTheDocument();
    expect(within(s).getByRole("link", { name: /Q12 Orders per customer/ })).toHaveAttribute("href", "/questions/q12-left-join-orders");
    expect(within(s).getByText(/wrong yesterday · 3 days overdue/)).toBeInTheDocument();
    expect(within(s).getByRole("link", { name: /Flashcards/ })).toHaveAttribute("href", "/flashcards");
    expect(s.textContent).toContain("2 due (1 SQL · 1 Python), 1 overdue.");
  });

  it("next: the first recommendation is the wide line with its rule id, the others are rows, each with its why and link", () => {
    render(wrap(sheets(m())));
    const n = screen.getByRole("region", { name: "What to do next" });
    const first = within(n).getByRole("link", { name: /Revise LEFT JOIN/ });
    expect(first).toHaveAttribute("href", "/topics/left-join");
    expect(first.textContent).toContain("next.revise  weak.recent-failure");
    expect(first.textContent).toContain("6 of your 10 LEFT JOIN attempts failed; 2 reviews are due.");
    expect(within(n).getByRole("link", { name: /Try a harder Aggregations question/ })).toHaveAttribute("href", "/topics/aggregations");
    expect(within(n).getByText("(2 actions)")).toBeInTheDocument();
  });
});

describe("an advanced learner", () => {
  it("struggling is empty with an honest sentence, and next says nothing is recommended when the engine returns none", () => {
    render(wrap(sheets(model({ models: advancedLearner() }))));
    expect(screen.getByText("Nothing flagged")).toBeInTheDocument();
    expect(screen.getByText(/No topic shows trouble, no mistake repeats and nothing is due/)).toBeInTheDocument();
    expect(screen.getByText("Nothing to recommend right now")).toBeInTheDocument();
  });
});

describe("engine failure", () => {
  it("every sheet says the model could not be computed instead of showing numbers", () => {
    render(wrap(sheets(model({ failed: true }))));
    expect(screen.getAllByText("The learning model could not be computed in this browser")).toHaveLength(3);
  });
});

function Probe({ tick }: { tick?: number }) {
  const m = useLearnerModel();
  return <p data-testid="p" data-tick={tick}>{m.ready ? `ready:${m.models.length}:${m.recommendations.length}:${m.due.length}:${m.failed}` : "waiting"}</p>;
}

describe("useLearnerModel", () => {
  it("is not ready on the first render, then computes once the engine has loaded", async () => {
    eng.models = midLearner(); eng.recs = [rec()]; eng.due = [due("sql:12")];
    const first = ssr(<Probe />);
    expect(first).toContain("waiting");
    render(wrap(<Probe />));
    await waitFor(() => expect(screen.getByTestId("p").textContent).toBe(`ready:${TOPICS.length}:1:1:false`));
    expect(eng.calls).toEqual({ mastery: 1, due: 1, rec: 1 });
  });

  it("is memoised: a re-render with the same inputs does not recompute; a progress change does", async () => {
    eng.models = midLearner();
    const { rerender } = render(wrap(<Probe tick={1} />));
    await waitFor(() => expect(screen.getByTestId("p").textContent).toContain("ready"));
    const base = eng.calls.mastery;
    rerender(wrap(<Probe tick={2} />));
    rerender(wrap(<Probe tick={3} />));
    expect(eng.calls.mastery).toBe(base);
    act(() => replaceProgress({ ...getProgress(), activeDays: ["2026-12-01"] }));
    await waitFor(() => expect(eng.calls.mastery).toBe(base + 1));
  });

  it("recomputes with a fresh `now` when the local day changes (focus or visibility), not otherwise (review M-15)", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 3, 23, 50) });
    try {
      eng.models = midLearner();
      render(wrap(<Probe />));
      await waitFor(() => expect(screen.getByTestId("p").textContent).toContain("ready"));
      const base = eng.calls.mastery;
      act(() => { window.dispatchEvent(new Event("focus")); });
      expect(eng.calls.mastery).toBe(base); // same day: nothing recomputes
      vi.setSystemTime(new Date(2026, 11, 4, 0, 10));
      act(() => { window.dispatchEvent(new Event("focus")); });
      await waitFor(() => expect(eng.calls.mastery).toBe(base + 1));
      expect(eng.nows[eng.nows.length - 1].getDate()).toBe(4);
      expect(eng.nows[0].getDate()).toBe(3);
      vi.setSystemTime(new Date(2026, 11, 5, 9, 0));
      act(() => { document.dispatchEvent(new Event("visibilitychange")); });
      await waitFor(() => expect(eng.calls.mastery).toBe(base + 2));
    } finally { vi.useRealTimers(); }
  });

  it("an engine error never throws into the page: ready with failed = true and empty arrays", async () => {
    eng.throwIn = "mastery";
    render(wrap(<Probe />));
    await waitFor(() => expect(screen.getByTestId("p").textContent).toBe("ready:0:0:0:true"));
  });
});

describe("hydration over the prerendered placeholder", () => {
  function Harness() {
    const m = useLearnerModel();
    return <>{sheets(m)}</>;
  }
  it("reports no mismatch, then fills in", async () => {
    eng.models = midLearner(); eng.recs = [rec()];
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = ssr(<Harness />);
    expect(container.innerHTML).toContain("aria-busy");
    const recoverable: unknown[] = [];
    const errors: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => { errors.push(a.map(String).join(" ")); });
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(container, wrap(<Harness />), { onRecoverableError: (e) => recoverable.push(e) }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    spy.mockRestore();
    expect(recoverable).toEqual([]);
    expect(errors.filter((e) => /hydrat|did not match|425|418|423/i.test(e))).toEqual([]);
    expect(container.textContent).toContain("Revise LEFT JOIN");
    expect(container.querySelector("[aria-busy]")).toBeNull();
    root.unmount();
    container.remove();
  });
});

describe("lazy sheet wrappers (LearnerLazy)", () => {
  it("server HTML is the same heading + fixed-height placeholder, with no sheet content and no empty-state claim", async () => {
    const lazy = await import("../site/components/dash/LearnerLazy");
    const html = ssr(<><lazy.LearnedSheet model={NOT_READY} activity={projectsBeforeMount([], [])} /><lazy.StrugglingSheet model={NOT_READY} index={INDEX} exercises={EXERCISES} dueCards={0} /><lazy.NextSheet model={NOT_READY} actions={[]} /></>);
    for (const h of ["What you have learned", "What you are struggling with", "What to do next"]) expect(html).toContain(h);
    expect(html.match(/aria-busy="true"/g)).toHaveLength(3);
    expect(html).not.toMatch(/\(\d+ (rows?|topics?|actions?)\)/);
  });

  it("after mount the lazy chunk loads and the real sheet replaces the placeholder", async () => {
    const lazy = await import("../site/components/dash/LearnerLazy");
    render(wrap(<lazy.NextSheet model={model({})} actions={[]} firstLesson="/daily/day/1" />));
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
    expect(screen.getByText("What to do next")).toBeTruthy();
  });
});
