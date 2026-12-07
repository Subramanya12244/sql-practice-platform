import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DailyResume, HomePaths, HomeShowcase } from "../site/components/home/HomeSections";
import { LEARN_PATHS } from "../site/lib/learnPaths";
import type { ProjectMeta } from "../site/lib/projects";
import { dailyResume, lastVisitedDay } from "../site/lib/dailyResume";
import { Breadcrumbs, Badge } from "../site/components/ui";
import { matchRoute } from "../site/routes";
import { sequenceFor } from "../site/lib/daily";
import type { DailyState } from "../site/lib/dailyProgress";

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
const seq = sequenceFor(undefined);

const projects = [
  { slug: "python-data-cleaning", title: "Python data cleaning", level: "Beginner", technologies: ["Python", "pandas"] },
  { slug: "sales-analytics-pipeline", title: "Sales analytics pipeline", level: "Intermediate", technologies: ["PostgreSQL", "SQL"] },
  { slug: "capstone-hr-workforce", title: "Capstone: HR workforce analytics", level: "Advanced", technologies: ["PostgreSQL", "SQL", "pandas"] },
] as unknown as ProjectMeta[];

describe("homepage sections: no dead links (B-07)", () => {
  it("every link in the paths index and the library opens a real page", () => {
    const { container } = wrap(<><HomePaths /><HomeShowcase projects={projects} /></>);
    const hrefs = [...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")!);
    expect(hrefs.length).toBeGreaterThan(25);
    for (const h of new Set(hrefs)) expect(matchRoute(h).route.path, `${h} is not a route`).not.toBe("*");
  });

  it("shows the four learning paths with the skills each builds, in order", () => {
    wrap(<HomePaths />);
    for (const p of LEARN_PATHS) {
      expect(screen.getByRole("heading", { name: p.title })).toBeTruthy();
      const skills = within(screen.getByRole("list", { name: `Skills in ${p.title}` })).getAllByRole("listitem").map((li) => li.textContent);
      expect(skills).toEqual(p.objectives.slice(0, 3));
    }
  });

  it("the library lists the Visual Notes subject maps, every lab dataset and real projects (a capstone among them)", () => {
    wrap(<HomeShowcase projects={projects} />);
    expect(screen.getByRole("heading", { name: "Visual Notes" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /SQL: subject map/ }).getAttribute("href")).toBe("/visual-notes/subject/sql");
    expect(screen.getByRole("link", { name: /lab\.finance/ }).getAttribute("href")).toBe("/datasets/finance");
    expect(screen.getByRole("link", { name: /Capstone: HR workforce analytics/ }).getAttribute("href")).toBe("/projects-lab/capstone-hr-workforce");
    expect(screen.getByText("(3 projects)")).toBeTruthy();
  });
});

describe("continue learning is built from real progress only", () => {
  const view = (state: DailyState) => ({ state, seq, path: state.path });

  it("a new learner is told to start at day 1 and nothing is shown as done", () => {
    const r = dailyResume(view({ days: {} }));
    expect(r.started).toBe(false);
    expect(r.stats.completed).toBe(0);
    expect(r.target?.day).toBe(1);
    wrap(<DailyResume view={{ ...view({ days: {} }), progress: {} as never, revisions: {} }} />);
    expect(screen.getByText(/Start Day 1/)).toBeTruthy();
  });

  it("resumes the lesson that was opened and not finished", () => {
    const [d1, d2] = seq;
    const state: DailyState = { days: { [d1.id]: { completedAt: "2026-01-01T10:00:00Z", lastVisit: "2026-01-01T10:00:00Z" }, [d2.id]: { startedAt: "2026-01-02T09:00:00Z", lastVisit: "2026-01-02T09:30:00Z" } } };
    expect(lastVisitedDay({ state })?.id).toBe(d2.id);
    const r = dailyResume(view(state));
    expect(r.started).toBe(true);
    expect(r.stats.completed).toBe(1);
    expect(r.target?.id).toBe(d2.id);
    wrap(<DailyResume view={{ ...view(state), progress: {} as never, revisions: {} }} />);
    expect(screen.getByText(/1 of 90 days/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Resume lesson/ }).getAttribute("href")).toBe(`/daily/day/${d2.day}`);
  });

  it("moves to the next lesson once the last one opened is complete", () => {
    const [d1, d2] = seq;
    const state: DailyState = { days: { [d1.id]: { completedAt: "2026-01-01T10:00:00Z", lastVisit: "2026-01-01T10:00:00Z" } } };
    const r = dailyResume(view(state));
    expect(r.lastDone).toBe(true);
    expect(r.target?.id).toBe(d2.id);
  });
});

describe("shared primitives", () => {
  it("Breadcrumbs link the trail and mark the current page", () => {
    wrap(<Breadcrumbs items={[{ label: "Learn", to: "/daily" }, { label: "Daily Learning", to: "/daily" }, { label: "Day 1" }]} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/daily", "/daily"]);
    expect(within(nav).getByText("Day 1").getAttribute("aria-current")).toBe("page");
  });

  it("Badge has an information tone", () => {
    wrap(<Badge tone="info">Note</Badge>);
    expect(screen.getByText("Note").className).toContain("text-info");
  });
});
