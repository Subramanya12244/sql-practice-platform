// Audit C-03: /history lists what to revise from the one revision schedule (lib/revision.ts), so it agrees with /review. Before it
// ran its own rule (`sqlRevision`) and showed "To revise (0)" for a question the review queue had scheduled. SQL submissions come
// from the attempt event log, one row per graded submit.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { QuestionSummary } from "../site/types";
import type { PyExerciseMeta } from "../site/lib/pyExercises";

const INDEX = [
  { number: 1, slug: "q01-product-revenue", title: "Product Revenue", topic: "aggregations", topicLabel: "Aggregations", difficulty: "Easy", concepts: [] },
  { number: 2, slug: "q02-category-revenue", title: "Category Revenue", topic: "aggregations", topicLabel: "Aggregations", difficulty: "Easy", concepts: [] },
] as unknown as QuestionSummary[];
const EXERCISES = [{ slug: "average-ignoring-none", code: "PY-021", title: "Average Ignoring Missing Values", difficulty: "Easy", category: "fundamentals", concepts: [] }] as unknown as PyExerciseMeta[];
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: { index: INDEX, exercises: EXERCISES }, params: {} }) }));
import { HistoryPage } from "../site/pages/HistoryPage";
import { replaceProgress, resetProgress, today, type Progress } from "../site/lib/progress";
import { scheduledItems } from "../site/lib/revision";
import { revisionList } from "../site/lib/revisionList";

afterEach(cleanup);
beforeEach(() => { localStorage.clear(); resetProgress(); });

const day = (offset: number) => { const d = new Date(Date.now() + offset * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const iso = (offsetMin: number) => new Date(Date.now() + offsetMin * 60000).toISOString();

/** The live flow of the audit: Q1 wrong twice then right (scheduled tomorrow); PY-021 missed yesterday (due today). */
function seed(): Progress {
  const p: Progress = {
    version: 1, activeDays: [], cards: {},
    questions: { 1: { attempts: 3, practiced: true, startedAt: iso(-3), solvedAt: iso(-1), lastSql: "SELECT 1", errorKinds: { "Wrong result": 1, "Wrong columns": 1 } } },
    events: [
      { id: "e1", at: iso(-3), ref: "sql:1", t: "attempt", ok: false, kind: "Wrong result" },
      { id: "e2", at: iso(-2), ref: "sql:1", t: "attempt", ok: false, kind: "Wrong columns" },
      { id: "e3", at: iso(-1), ref: "sql:1", t: "attempt", ok: true },
    ],
    revision: {
      "sql:1": { due: day(1), interval: 1, streak: 1, stage: 0, last: iso(-1), history: [{ at: iso(-3), ok: false }, { at: iso(-2), ok: false }, { at: iso(-1), ok: true }] },
      "py:average-ignoring-none": { due: day(0), interval: 1, streak: 0, stage: 0, last: iso(-1440), history: [{ at: iso(-1440), ok: false }] },
    },
    mistakes: { "py:average-ignoring-none": { ref: "py:average-ignoring-none", kind: "python", topic: "fundamentals", categories: { "wrong-output": 1 }, count: 1, runErrors: 0, firstAt: iso(-1440), lastAt: iso(-1440) } },
  } as Progress;
  replaceProgress(p);
  return p;
}

describe("revisionList", () => {
  it("is exactly the review schedule, due first", () => {
    const p = seed();
    const rows = revisionList({ progress: p, index: INDEX, exercises: EXERCISES }, today());
    expect(rows.map((r) => r.ref).sort()).toEqual(scheduledItems({ progress: p, index: INDEX, exercises: EXERCISES }, today()).map((d) => d.ref).sort());
    expect(rows.map((r) => [r.ref, r.dueNow])).toEqual([["py:average-ignoring-none", true], ["sql:1", false]]);
  });
});

describe("/history", () => {
  it("To revise shows the scheduled items (not 0) and links each to a revision session", () => {
    seed();
    render(<MemoryRouter><HistoryPage /></MemoryRouter>);
    const tab = screen.getByRole("tab", { name: /To revise \(1 due\)/ });
    fireEvent.click(tab);
    const now = screen.getByRole("region", { name: "Due now" });
    expect(within(now).getByRole("link", { name: /PY-021 Average Ignoring Missing Values/ })).toBeInTheDocument();
    const later = screen.getByRole("region", { name: "Coming up" });
    expect(within(later).getByRole("link", { name: /Q1 Product Revenue/ })).toBeInTheDocument();
    expect(within(later).getByText(new RegExp(day(1)))).toBeInTheDocument();
    expect(within(now).getByRole("link", { name: "Revise" }).getAttribute("href")).toBe("/review?item=py%3Aaverage-ignoring-none");
  });

  it("Submissions lists every graded SQL submit from the event log", () => {
    seed();
    render(<MemoryRouter><HistoryPage /></MemoryRouter>);
    expect(screen.getByRole("tab", { name: /Submissions \(3\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Submit 1 of 3 · failed · Wrong result/)).toBeInTheDocument();
    expect(screen.getByText(/Submit 2 of 3 · failed · Wrong columns/)).toBeInTheDocument();
    expect(screen.getByText(/Submit 3 of 3 · passed/)).toBeInTheDocument();
  });
});
