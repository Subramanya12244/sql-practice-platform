// The Mistake Notebook after Phase 5: Retry opens a revision session, repeated mistakes are named, a topic can be revised from
// the notebook, and "I understand this now" now works for older progress too and moves the schedule.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { buildNotebook, isRepeated, retryHref, reviewTopicOf, topicReviewHref } from "../site/lib/mistakes";
import { getProgress, replaceProgress, resetProgress } from "../site/lib/progress";
import type { Progress } from "../site/lib/progress";
import type { QuestionSummary } from "../site/types";

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data }) }));
import { MistakeNotebookPage } from "../site/pages/MistakeNotebookPage";

const q = (n: number, topic: string, label: string): QuestionSummary => ({ number: n, slug: `q${n}`, title: `Question ${n}`, topic, topicLabel: label, difficulty: "Easy", concepts: [] }) as unknown as QuestionSummary;
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const T1 = "2026-11-01T10:00:00Z", T2 = "2026-11-02T10:00:00Z";
const view = () => render(<MemoryRouter><MistakeNotebookPage /></MemoryRouter>);

beforeEach(() => {
  localStorage.clear(); resetProgress();
  page.data = { index: [q(1, "left-join", "LEFT JOIN"), q(2, "cte", "CTEs")], exercises: [] };
});
afterEach(cleanup);

describe("notebook helpers", () => {
  it("builds the session and topic links and marks repeated mistakes with the schedule's threshold", () => {
    expect(retryHref("sql:25")).toBe("/review?item=sql%3A25");
    expect(retryHref("daily:d001#g1")).toBe("/review?item=daily%3Ad001%23g1");
    expect(topicReviewHref("sql:joins")).toBe("/review?topic=sql%3Ajoins");
    expect(isRepeated({ count: 2 })).toBe(false);
    expect(isRepeated({ count: 3 })).toBe(true);
    expect(reviewTopicOf({ kind: "sql", topic: "left-join", ref: "sql:1" })).toMatch(/^sql:/);
    expect(reviewTopicOf({ kind: "python", topic: "dsa", ref: "py:a" })).toMatch(/^python:/);
    expect(reviewTopicOf({ kind: "python", topic: "x", ref: "daily:d001#g1" })).toBeNull();
  });
  it("every row carries the record behind it, including rows rebuilt from older progress", () => {
    const progress = { ...empty(), questions: { 1: { attempts: 3, errorKinds: { "Unknown column": 2 } } } };
    const rows = buildNotebook({ index: [q(1, "left-join", "LEFT JOIN")], exercises: [], progress, pyStats: {} });
    expect(rows[0].seed).toMatchObject({ ref: "sql:1", count: 2 });
    expect(getProgress().mistakes?.["sql:1"]).toBeUndefined(); // not stored until the learner acts on it
  });
});

describe("MistakeNotebookPage with revision", () => {
  it("Retry opens a revision session; repeated mistakes and the next review are shown; topic revision links to /review", async () => {
    replaceProgress({ ...empty(),
      mistakes: { "sql:1": { ref: "sql:1", kind: "sql", topic: "left-join", categories: { join: 4 }, count: 4, runErrors: 0, firstAt: T1, lastAt: T2 } },
      revision: { "sql:1": { due: "2026-11-20", interval: 3, streak: 0, stage: 0, last: T2, history: [] } } });
    view();
    const left = await screen.findByRole("region", { name: /LEFT JOIN/ });
    expect(within(left).getByRole("link", { name: /Retry/ })).toHaveAttribute("href", "/review?item=sql%3A1");
    expect(within(left).getByText(/repeated mistake/)).toBeInTheDocument();
    expect(within(left).getByText(/next review 2026-11-20/)).toBeInTheDocument();
    expect(within(left).getByRole("link", { name: "Revise this topic" }).getAttribute("href")).toMatch(/^\/review\?topic=sql/);
  });

  it("keeps the topic and status filters (existing behaviour)", async () => {
    replaceProgress({ ...empty(), mistakes: {
      "sql:1": { ref: "sql:1", kind: "sql", topic: "left-join", categories: { join: 1 }, count: 1, runErrors: 0, firstAt: T1, lastAt: T2 },
      "sql:2": { ref: "sql:2", kind: "sql", topic: "cte", categories: { cte: 1 }, count: 1, runErrors: 0, firstAt: T1, lastAt: T2, solved: T2 } } });
    view();
    fireEvent.change(await screen.findByLabelText("Topic"), { target: { value: "cte" } });
    expect(screen.queryByRole("region", { name: /LEFT JOIN/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "open" } });
    expect(screen.queryByRole("region", { name: /CTEs/ })).not.toBeInTheDocument();
  });

  it("'I understand this now' works for a row rebuilt from older progress and lengthens the schedule", async () => {
    replaceProgress({ ...empty(), questions: { 1: { attempts: 3, practiced: true, errorKinds: { "Unknown column": 2 } } } });
    view();
    const left = await screen.findByRole("region", { name: /LEFT JOIN/ });
    fireEvent.click(within(left).getByRole("button", { name: /I understand this now/ }));
    expect(getProgress().mistakes!["sql:1"]).toMatchObject({ count: 2, understood: expect.any(String) });
    expect(getProgress().revision?.["sql:1"]).toMatchObject({ stage: 1, history: [] });
    expect(within(await screen.findByRole("region", { name: /LEFT JOIN/ })).getByText("Understood")).toBeInTheDocument();
  });
});
