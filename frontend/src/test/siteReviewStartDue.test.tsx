/**
 * F3: /review?start=due (the dashboard card's link) opens a revision session of what is due, the same queue as "Start session",
 * and removes the parameter so a reload does not start another one. The practice components are stubs, as in
 * siteReviewSessionPage.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { replaceProgress, resetProgress } from "../site/lib/progress";
import type { RevItem } from "../site/lib/revision";
import type { QuestionSummary } from "../site/types";

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data }) }));
vi.mock("../site/components/PracticePanel", () => ({ default: () => <div>practice stub</div> }));
vi.mock("../site/components/PythonWorkspace", () => ({ PythonWorkspace: () => <div>python stub</div> }));
vi.mock("../site/lib/data", async (orig) => ({
  ...(await orig<typeof import("../site/lib/data")>()),
  loadQuestion: async (slug: string) => ({ number: Number(slug.slice(1)), slug, title: `Question ${slug.slice(1)}`, problem: "Find the rows.", objective: "Return ids.", solution: "select id from t", difficulty: "Medium", topic: "joins", topicLabel: "Joins" }),
}));
import { ReviewPage } from "../site/pages/ReviewPage";

const q = (n: number): QuestionSummary => ({ number: n, slug: `q${n}`, title: `Question ${n}`, topic: "joins", topicLabel: "Joins", difficulty: "Medium", concepts: [] }) as unknown as QuestionSummary;
const sched = (due: string): RevItem => ({ due, interval: 3, streak: 1, stage: 1, last: "2026-11-01T00:00:00.000Z", history: [{ at: "2026-11-01T00:00:00.000Z", ok: true }] });
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search}</p>; }
const view = (entry: string) => render(<MemoryRouter initialEntries={[entry]}><ReviewPage /><Where /></MemoryRouter>);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T10:00:00Z"));
  localStorage.clear(); resetProgress();
  page.data = { index: [q(1), q(2), q(3)], exercises: [], topics: [] };
  replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"], tzOffsetMin: 0,
    revision: { "sql:1": sched("2026-11-08"), "sql:2": sched("2026-11-09"), "sql:3": sched("2026-11-20") } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("/review?start=due", () => {
  it("starts a session of the due items and clears the parameter", async () => {
    view("/review?start=due");
    expect(await screen.findByRole("region", { name: "Revision session" })).toBeInTheDocument();
    expect(screen.getByText("item 1 of 2")).toBeInTheDocument(); // Q3 is not due until the 20th
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/review$/);
  });

  it("without the parameter nothing starts by itself", async () => {
    view("/review");
    expect(await screen.findByRole("button", { name: /Start session \(2\)/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Revision session" })).toBeNull();
  });
});
