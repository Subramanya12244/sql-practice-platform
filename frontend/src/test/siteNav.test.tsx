import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { SiteLayout } from "../site/components/SiteLayout";
import { AuthProvider } from "../site/lib/auth";
import { ThemeProvider } from "../contexts/ThemeContext";
import { NAV_GROUPS, activeGroup, breadcrumbFor, isNavItemCurrent, mergedTrail, splitItems } from "../site/lib/navigation";
import { matchRoute } from "../site/routes";

const render = (path: string) =>
  renderToString(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider><AuthProvider><SiteLayout loading={false} error={null}><p>x</p></SiteLayout></AuthProvider></ThemeProvider>
    </MemoryRouter>,
  );

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;

describe("navigation", () => {
  it("has the six groups, in order (R23: Learn, Practice, Labs, Projects, Review, Progress)", () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Learn", "Practice", "Labs", "Projects", "Review", "Progress"]);
    expect(NAV_GROUPS.map((g) => g.id)).toEqual(["learn", "practice", "labs", "projects", "review", "progress"]);
  });
  it("maps paths to the right group", () => {
    expect(activeGroup("/")).toBeNull();
    expect(activeGroup("/learn")).toBe("learn");
    expect(activeGroup("/learn/path/data-analyst")).toBe("learn");
    expect(activeGroup("/learn/topic/left-join")).toBe("learn");
    expect(activeGroup("/learn/select-basics")).toBe("learn");
    expect(activeGroup("/dashboard")).toBe("progress");
    expect(activeGroup("/analytics")).toBe("progress");
    expect(activeGroup("/career/planner")).toBe("practice");
    expect(activeGroup("/portfolio")).toBe("projects");
    expect(activeGroup("/career")).toBe("practice");
    expect(activeGroup("/lab")).toBe("labs");
    expect(activeGroup("/assessments")).toBe("review");
    expect(activeGroup("/interview/sql-analyst")).toBe("practice");
    expect(activeGroup("/portfolio/export")).toBe("projects");
    expect(activeGroup("/leaderboard")).toBe("progress");
    expect(activeGroup("/review")).toBe("review");
    expect(activeGroup("/mistakes")).toBe("review");
    expect(activeGroup("/playground")).toBe("practice");
    expect(activeGroup("/notes/left-join")).toBe("learn");
    expect(activeGroup("/daily")).toBe("learn");
    expect(activeGroup("/daily/day/12")).toBe("learn");
    expect(activeGroup("/daily/analyst/day/120")).toBe("learn");
    expect(activeGroup("/questions/q25-x")).toBe("practice");
    expect(activeGroup("/query-visualizer")).toBe("practice");
    expect(activeGroup("/etl-builder")).toBe("labs");
    expect(activeGroup("/visual/python")).toBe("labs");
    expect(activeGroup("/projects-lab/abc")).toBe("projects");
  });
  it("no path is listed in two groups, so one page never highlights two groups", () => {
    const paths = NAV_GROUPS.flatMap((g) => (g.items ?? []).map((i) => i.to));
    expect(new Set(paths).size).toBe(paths.length);
  });
  it("highlights only the current group and brands the header", () => {
    const html = render("/notes/left-join");
    expect(html).toContain("DataForge");
    expect(html).toContain('data-nav-group="learn" data-active="true" aria-expanded="true"');
    expect(html).toContain('data-nav-group="practice" data-active="false" aria-expanded="false"');
  });
  it("builds breadcrumbs from the navigation; the group crumb links to its hub", () => {
    expect(breadcrumbFor("/")).toEqual([]);
    expect(breadcrumbFor("/etl-builder")).toEqual([{ label: "Labs", to: "/lab" }, { label: "ETL pipeline builder" }]);
    expect(breadcrumbFor("/lab")).toEqual([{ label: "Labs" }, { label: "All labs" }]);
    expect(breadcrumbFor("/notes/left-join")).toEqual([{ label: "Learn", to: "/learn" }, { label: "Theory notes", to: "/notes" }]);
    expect(breadcrumbFor("/daily/day/12")).toEqual([{ label: "Learn", to: "/learn" }, { label: "Daily Learning", to: "/daily" }]);
    expect(breadcrumbFor("/daily/day/1")).toEqual([{ label: "Learn", to: "/learn" }, { label: "Daily Learning", to: "/daily" }]);
    expect(breadcrumbFor("/learn")).toEqual([{ label: "Learn" }, { label: "Learning paths" }]);
    expect(breadcrumbFor("/learn/path/sql-developer")).toEqual([{ label: "Learn" }, { label: "Learning paths", to: "/learn" }]);
    expect(breadcrumbFor("/learn/topic/left-join")).toEqual([{ label: "Learn" }, { label: "Learning paths", to: "/learn" }]);
    expect(breadcrumbFor("/dashboard")).toEqual([{ label: "Progress" }, { label: "Dashboard" }]);
    expect(breadcrumbFor("/career/companies/product")).toEqual([{ label: "Practice" }, { label: "Prep by company type", to: "/career/companies" }]);
    expect(breadcrumbFor("/flashcards")).toEqual([{ label: "Review", to: "/review" }, { label: "Flashcards" }]);
    expect(breadcrumbFor("/practice/python")).toEqual([{ label: "Practice" }, { label: "Python practice" }]);
    expect(breadcrumbFor("/nowhere")).toEqual([]);
  });
  it("R23: six groups of at most five visible entries; the SQL playground is visible under Practice; Career sits under Practice", () => {
    const main = (id: string) => splitItems(NAV_GROUPS.find((g) => g.id === id)!).main.map((i) => i.label);
    expect(main("learn")).toEqual(["Daily Learning", "Learning paths", "Knowledge Library", "Theory notes", "Mind maps"]);
    expect(main("practice")).toEqual(["SQL practice", "SQL playground", "Python practice", "SQL Visualizer", "Interview prep"]);
    expect(main("labs")).toEqual(["Datasets", "SQL case studies", "Debugging challenges", "Pipeline playground", "All labs"]);
    expect(main("projects")).toEqual(["Guided projects", "Data engineering capstones", "Portfolio", "Portfolio export"]);
    expect(main("review")).toEqual(["Revision queue", "Flashcards", "Mistake notebook", "Assessments", "Submission history"]);
    expect(main("progress")).toEqual(["Dashboard", "Progress", "Performance analytics", "Achievements & missions", "Leaderboard"]);
    for (const g of NAV_GROUPS) expect(splitItems(g).main.length, g.id).toBeLessThanOrEqual(5);
    // One name for the visualizer everywhere in the navigation.
    const all = NAV_GROUPS.flatMap((g) => g.items ?? []);
    expect(all.find((i) => i.to === "/query-visualizer")?.label).toBe("SQL Visualizer");
    expect(all.some((i) => /Practice Visualizer|Query Cinema|execution visualizer/i.test(i.label))).toBe(false);
    // Every career page is in the Practice group, reached through its "Interview prep" entry (the /career hub).
    const practice = NAV_GROUPS.find((g) => g.id === "practice")!.items!.map((i) => i.to);
    for (const p of ["/career", "/interview", "/mock-interview", "/career/answers", "/readiness", "/career/planner", "/career/companies"]) expect(practice, p).toContain(p);
    const label = (to: string) => NAV_GROUPS.flatMap((g) => g.items ?? []).find((i) => i.to === to)?.label;
    expect(label("/visual-notes")).toBe("Visual Notes");
    expect(label("/knowledge-library")).toBe("Knowledge Library");
    expect(NAV_GROUPS.find((g) => g.id === "learn")!.items!.find((i) => i.to === "/visual-notes")?.more).toBe(true);
    expect(label("/study-notes")).toBe("My solved-problem PDFs");
    expect(NAV_GROUPS.flatMap((g) => g.items ?? []).some((i) => i.to === "/debug")).toBe(false);
  });
  it("every route that was in the navigation before the regroup is still in it, and every entry opens a route", () => {
    const before = ["/", "/dashboard", "/progress", "/analytics", "/mistakes", "/achievements", "/learn", "/daily", "/data-engineering", "/notes", "/study-notes", "/visual-notes", "/knowledge-library", "/mindmaps", "/patterns", "/concepts", "/shortcuts", "/flashcards", "/review", "/history", "/questions", "/practice/python", "/assessment/practice", "/scenarios", "/assessments", "/practice/python/assessment", "/interview", "/query-visualizer", "/playground", "/solution-comparison", "/ai-tutor", "/challenge", "/leaderboard", "/datasets", "/lab/cases", "/lab/debug", "/lab/pipeline", "/etl-builder", "/dag-simulator", "/schema-designer", "/dq-exercises", "/de-scenarios", "/data-quality", "/data-profiler", "/debug-lab", "/visual", "/data-generator", "/schema", "/projects-lab", "/portfolio/export", "/career/planner", "/career/companies", "/career/answers", "/mock-interview", "/readiness", "/portfolio"];
    const now = new Set(NAV_GROUPS.flatMap((g) => (g.items ?? []).map((i) => i.to)));
    for (const p of before) expect(now.has(p), p).toBe(true);
    for (const p of ["/career", "/lab", "/cheatsheet", "/practice/python?lib=pandas", "/practice/python?lib=numpy", "/projects-lab?q=capstone"]) expect(now.has(p), p).toBe(true);
    for (const p of now) expect(matchRoute(p.split(/[?#]/)[0]).route.path, p).not.toBe("*");
  });
  it("items that share a path are told apart by their query", () => {
    const items = NAV_GROUPS.flatMap((g) => g.items ?? []);
    const py = items.find((i) => i.to === "/practice/python")!;
    const pandas = items.find((i) => i.to === "/practice/python?lib=pandas")!;
    expect(isNavItemCurrent(py, "/practice/python", "")).toBe(true);
    expect(isNavItemCurrent(pandas, "/practice/python", "")).toBe(false);
    expect(isNavItemCurrent(py, "/practice/python", "?lib=pandas")).toBe(false);
    expect(isNavItemCurrent(pandas, "/practice/python", "?lib=pandas&q=x")).toBe(true);
    expect(isNavItemCurrent(py, "/practice/python/chunk-generator", "")).toBe(false);
  });
  it("merges a page's own crumbs under the group into one trail with the menu's labels (B-04)", () => {
    expect(mergedTrail("/lab/cases", [{ label: "Lab" }, { label: "Case studies" }])).toEqual([{ label: "Labs", to: "/lab" }, { label: "SQL case studies" }]);
    expect(mergedTrail("/lab/cases/x", [{ label: "Case studies", to: "/lab/cases" }, { label: "Top products" }])).toEqual([{ label: "Labs", to: "/lab" }, { label: "SQL case studies", to: "/lab/cases" }, { label: "Top products" }]);
    expect(mergedTrail("/daily/day/3", [{ label: "Daily Learning", to: "/daily" }, { label: "Python fundamentals", to: "/daily#roadmap" }, { label: "Day 3" }]))
      .toEqual([{ label: "Learn", to: "/learn" }, { label: "Daily Learning", to: "/daily" }, { label: "Python fundamentals", to: "/daily#roadmap" }, { label: "Day 3" }]);
    expect(mergedTrail("/visual-notes/dataset/northwind", [{ label: "Visual notes", to: "/visual-notes" }, { label: "Dataset notes", to: "/visual-notes" }, { label: "Northwind dataset" }]))
      .toEqual([{ label: "Learn", to: "/learn" }, { label: "Visual Notes", to: "/visual-notes" }, { label: "Northwind dataset" }]);
    expect(mergedTrail("/knowledge-library/sql/sql-cte", [{ label: "Knowledge Library", to: "/knowledge-library" }, { label: "SQL", to: "/knowledge-library/sql" }, { label: "Common Table Expressions (WITH)" }]))
      .toEqual([{ label: "Learn", to: "/learn" }, { label: "Knowledge Library", to: "/knowledge-library" }, { label: "SQL", to: "/knowledge-library/sql" }, { label: "Common Table Expressions (WITH)" }]);
    expect(mergedTrail("/etl-builder", null)).toEqual(breadcrumbFor("/etl-builder"));
  });
  it("the sidebar offers Settings to every visitor, signed in or not", () => {
    const html = render("/notes/left-join");
    const tag = html.match(/<a[^>]*data-sidebar-settings[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('href="/settings"');
  });
  it("renders the breadcrumb in the header of a page that is in the navigation", () => {
    const html = render("/etl-builder");
    expect(html).toContain('aria-label="Breadcrumb"');
    expect(html).toContain("ETL pipeline builder");
  });
});
