// Phase 6 review I1: "Show a solution" on a project task. The reference solution is not in the server HTML or in the DOM until
// asked for; while the task is not passed the learner confirms first; on a capstone, opening it writes one `reveal` event for
// cap:<slug>#<task>, so a later pass is assisted (Phase 5 rule, signals S5/S13). Non-capstone projects get the same gate and,
// since E-07 (master audit stage 2), write a `reveal` event for project:<slug>#<task> (intended change: it used to write none).
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import indexJson from "../../public/data/index.json";
import type { QuestionSummary } from "../site/types";
import { loadAllProjects, saveProjectProgress, type Project } from "../site/lib/projects";
import type { SqlTask, PythonTask } from "../site/lib/tasks";
import { getProgress, resetProgress } from "../site/lib/progress";
import { recordProjectCheck, recordProjectReveal } from "../site/lib/lab/record";
import { signalsOf, topicSignals } from "../site/lib/learning/signals";

const page: { data: { project?: Project } } = { data: {} };
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data }) }));
vi.mock("../site/lib/mermaid", () => ({ renderMermaidIn: async () => undefined })); // the diagram is not under test (jsdom unmounts first)
const { ProjectPage } = await import("../site/pages/ProjectsPages");

const index = indexJson as unknown as QuestionSummary[];
let projects: Project[];
beforeAll(async () => { projects = await loadAllProjects(); });
beforeEach(() => { localStorage.clear(); resetProgress(); });
afterEach(() => { vi.restoreAllMocks(); });

const CAP = "capstone-retail-analytics";
/** Server HTML as text: tags dropped, the few entities React writes decoded. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
/** Lines of the reference that the page shows nowhere else (not in the instructions, the starter or the body). */
const ownLines = (p: Project, t: SqlTask | PythonTask) => t.solution.split("\n").map((l) => l.trim()).filter((l) => l.length > 24 && !t.instructions.includes(l) && !t.starter.includes(l) && !p.body.includes(l));
const reveals = (ref: string) => (getProgress().events ?? []).filter((e) => e.ref === ref && e.t === "reveal");

describe("server HTML", () => {
  it.each([CAP, "capstone-hr-workforce", "sales-analytics-pipeline"])("%s: no reference solution line is rendered", (slug) => {
    const p = projects.find((x) => x.slug === slug)!;
    page.data = { project: p };
    const html = textOf(renderToString(<MemoryRouter><ProjectPage /></MemoryRouter>));
    let checked = 0;
    for (const t of p.tasks) {
      if (t.type !== "sql" && t.type !== "python") continue;
      for (const line of ownLines(p, t)) { expect(html.includes(line), `${slug}/${t.id}: ${line}`).toBe(false); checked++; }
    }
    if (slug.startsWith("capstone-")) expect(checked).toBeGreaterThan(20);
    expect(html).toContain("Show a solution");
  });
});

describe("in the browser", () => {
  it("capstone: confirm while unpassed; cancel shows nothing and records nothing; accept shows it and records one reveal", () => {
    const p = projects.find((x) => x.slug === CAP)!;
    page.data = { project: p };
    const t = p.tasks.find((x) => x.type === "sql") as SqlTask;
    const line = ownLines(p, t)[0];
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { container } = render(<MemoryRouter><ProjectPage /></MemoryRouter>);
    expect(container.textContent).not.toContain(line);
    fireEvent.click(screen.getAllByRole("button", { name: "Show a solution" })[0]);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0][0]).toMatch(/assisted/);
    expect(container.textContent).not.toContain(line);
    expect(reveals(`cap:${CAP}#${t.id}`)).toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Show a solution" })[0]);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain(line);
    expect(reveals(`cap:${CAP}#${t.id}`)).toHaveLength(1);
  });

  it("capstone: a passed task opens without asking (and the reveal is still logged)", () => {
    const p = projects.find((x) => x.slug === CAP)!;
    const t = p.tasks.find((x) => x.type === "sql") as SqlTask;
    localStorage.clear();
    page.data = { project: p };
    // A stored pass for the first task, through the project's own progress.
    saveProjectProgress(CAP, { tasks: { [t.id]: { passed: true, at: "2026-12-05T10:00:00Z", message: "Check passed." } }, checklist: {} });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { container } = render(<MemoryRouter><ProjectPage /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole("button", { name: "Show a solution" })[0]);
    expect(confirm).not.toHaveBeenCalled();
    expect(container.textContent).toContain(ownLines(p, t)[0]);
    expect(reveals(`cap:${CAP}#${t.id}`)).toHaveLength(1);
  });

  it("non-capstone project: same gate, one project: reveal event (E-07)", () => {
    const p = projects.find((x) => !x.slug.startsWith("capstone-") && x.tasks.some((t) => t.type === "sql" || t.type === "python"))!;
    page.data = { project: p };
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const before = (getProgress().events ?? []).length;
    const { container } = render(<MemoryRouter><ProjectPage /></MemoryRouter>);
    const t = p.tasks.find((x) => x.type === "sql" || x.type === "python") as SqlTask | PythonTask;
    const line = ownLines(p, t)[0];
    if (line) expect(container.textContent).not.toContain(line);
    fireEvent.click(screen.getAllByRole("button", { name: "Show a solution" })[0]);
    if (line) expect(container.textContent).toContain(line);
    expect((getProgress().events ?? []).length).toBe(before + 1);
    expect(reveals(`project:${p.slug}#${t.id}`)).toHaveLength(1);
  });
});

describe("a reveal before the first pass makes the capstone solve assisted", () => {
  it("reveal then pass: solved, not independent; pass then reveal: independent", async () => {
    const sig = () => signalsOf(topicSignals({ index, exercises: [], progress: getProgress(), pyStats: {}, sessions: [], now: new Date() }), "sql:etl")!;
    vi.useFakeTimers({ now: new Date("2026-12-05T10:00:00Z"), toFake: ["Date"] });
    try {
      expect(recordProjectReveal(CAP, "extract-order-lines")).toBe(true);
      vi.setSystemTime(new Date("2026-12-05T10:05:00Z"));
      expect(recordProjectCheck(CAP, "extract-order-lines", { ok: true, message: "Check passed." })).toBe(true);
      let s = sig();
      expect([s.solved, s.independentSolves, s.assistedSolves]).toEqual([1, 0, 1]);
      await act(async () => { localStorage.clear(); resetProgress(); });
      vi.setSystemTime(new Date("2026-12-05T11:00:00Z"));
      recordProjectCheck(CAP, "extract-order-lines", { ok: true, message: "Check passed." });
      vi.setSystemTime(new Date("2026-12-05T11:05:00Z"));
      recordProjectReveal(CAP, "extract-order-lines");
      s = sig();
      expect([s.solved, s.independentSolves, s.assistedSolves]).toEqual([1, 1, 0]);
      expect(recordProjectReveal("not a slug", "x")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
