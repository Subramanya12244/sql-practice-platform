// Audit C-04: a topic page is part of the learning loop. It names its prerequisites, shows the learner's state (from the learner
// model), and links to a topic review, a topic assessment, the filtered question list and each question's Visual Note.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { QuestionSummary, Topic } from "../site/types";

const INDEX = [
  { number: 1, slug: "q01-product-revenue", title: "Product Revenue", topic: "aggregations", topicLabel: "Aggregations", difficulty: "Easy", concepts: ["SUM"] },
  { number: 40, slug: "q40-running-total", title: "Running Total", topic: "window-functions", topicLabel: "Window Functions", difficulty: "Medium", concepts: ["OVER"] },
  { number: 41, slug: "q41-rank-products", title: "Rank Products", topic: "window-functions", topicLabel: "Window Functions", difficulty: "Hard", concepts: ["RANK"] },
] as unknown as QuestionSummary[];
const TOPICS = [
  { slug: "aggregations", label: "Aggregations", folder: "01", questions: [1] },
  { slug: "group-by-having", label: "GROUP BY & HAVING", folder: "02", questions: [] },
  { slug: "window-functions", label: "Window Functions", folder: "14", questions: [40, 41] },
] as Topic[];
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: { index: INDEX, topics: TOPICS, exercises: [] }, params: { slug: "window-functions" } }) }));
vi.mock("../site/components/learn/WorkspacePractice", () => ({ NextQuestionLink: () => null }));
import { TopicPage } from "../site/pages/TopicPage";
import { replaceProgress, resetProgress, today, type Progress } from "../site/lib/progress";

afterEach(cleanup);
beforeEach(() => { localStorage.clear(); resetProgress(); });

const iso = (offsetMin: number) => new Date(Date.now() + offsetMin * 60000).toISOString();
const page = () => render(<MemoryRouter><TopicPage /></MemoryRouter>);

describe("topic page learning loop", () => {
  it("names the prerequisites and links review, assessment, list and notes", () => {
    page();
    const panel = screen.getByRole("region", { name: "Topic progress" });
    expect(within(panel).getByRole("link", { name: "GROUP BY & HAVING" }).getAttribute("href")).toBe("/topics/group-by-having");
    expect(within(panel).getByRole("link", { name: "Aggregations" }).getAttribute("href")).toBe("/topics/aggregations");
    expect(within(panel).getByRole("link", { name: "Review this topic" }).getAttribute("href")).toBe("/review?topic=sql%3Awindow-functions");
    expect(within(panel).getByRole("link", { name: "Assess this topic" }).getAttribute("href")).toBe("/assessment/practice?topics=sql%3Awindow-functions");
    expect(within(panel).getByRole("link", { name: "Filter the question list" }).getAttribute("href")).toBe("/questions?topic=window-functions");
    const notes = screen.getAllByRole("link", { name: "Visual note" }).map((a) => a.getAttribute("href"));
    expect(notes).toEqual(["/visual-notes/sql/q40-running-total", "/visual-notes/sql/q41-rank-products"]);
  });

  it("shows the mastery state from the learner model and the row state", async () => {
    replaceProgress({
      version: 1, activeDays: [], cards: {},
      questions: { 40: { attempts: 1, practiced: true, startedAt: iso(-10), solvedAt: iso(-5) }, 41: { attempts: 2, practiced: true, startedAt: iso(-4) } },
      events: [
        { id: "a", at: iso(-10), ref: "sql:40", t: "attempt", ok: true },
        { id: "b", at: iso(-4), ref: "sql:41", t: "attempt", ok: false, kind: "Wrong result" },
        { id: "c", at: iso(-3), ref: "sql:41", t: "attempt", ok: false, kind: "Wrong result" },
      ],
      revision: { "sql:41": { due: today(), interval: 1, streak: 0, stage: 0, last: iso(-3), history: [{ at: iso(-4), ok: false }, { at: iso(-3), ok: false }] } },
    } as Progress);
    page();
    await waitFor(() => expect(screen.getByTestId("topic-mastery").textContent).not.toBe("…"));
    expect(screen.getByTestId("topic-mastery").textContent).toMatch(/^(Learning|Practising|Improving|Proficient|Mastered)$/);
    expect(screen.getByTestId("topic-mastery").textContent).not.toBe("Not started");
    expect(document.querySelector('[data-status="due"]')?.textContent).toBe("Review due");
  });
});
