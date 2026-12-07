// Master audit stage 2, agent E: lab cross-links (E-12), dataset "Used in" (E-13), the derived project outline (E-18) and the
// older guided labs writing through the event log (E-11 / D12).
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import routesSrc from "../site/routes.tsx?raw";
import { LAB_GROUPS, relatedLabLinks, type LabGroup } from "../site/lib/labLinks";
import { RelatedPractice } from "../site/components/lab/RelatedPractice";
import { casesForDataset } from "../site/components/lab/DatasetUsedIn";
import { loadAllProjects, loadCapstoneIndex, projectOutline } from "../site/lib/projects";
import { olderLabPassed, recordOlderLabCheck, recordOlderLabReveal } from "../site/lib/lab/record";
import { getProgress, resetProgress } from "../site/lib/progress";

const caseIds = Object.keys(import.meta.glob("../site/content/cases/*.json")).map((p) => p.split("/").pop()!.replace(/\.json$/, ""));

describe("related practice (E-12)", () => {
  it("links only routes that exist, with no counts in the copy", () => {
    for (const g of Object.values(LAB_GROUPS)) for (const l of g.links) {
      expect(routesSrc.includes(`path: "${l.to}"`), l.to).toBe(true);
      expect(l.how, l.to).not.toMatch(/\d/);
    }
  });
  it("never links a page to itself and renders the counterparts", () => {
    for (const [group, g] of Object.entries(LAB_GROUPS)) for (const l of g.links) {
      const rel = relatedLabLinks(group as LabGroup, l.to);
      expect(rel.length).toBe(g.links.length - 1);
      expect(rel.some((r) => r.to === l.to)).toBe(false);
    }
    const html = renderToString(<MemoryRouter><RelatedPractice group="debugging" current="/debug-lab" /></MemoryRouter>);
    expect(html).toContain('data-testid="related-practice"');
    expect(html).toContain('href="/lab/debug"');
    expect(html).not.toContain('href="/debug-lab"');
  });
});

describe("dataset Used in (E-13)", () => {
  it("lists the case studies of a dataset from their own files", () => {
    const sales = casesForDataset("sales");
    expect(sales.length).toBeGreaterThan(0);
    for (const c of sales) expect(caseIds).toContain(c.id);
    expect(casesForDataset("no-such-dataset")).toEqual([]);
  });
  it("maps every capstone to its lab dataset", async () => {
    const caps = await loadCapstoneIndex();
    expect(caps.length).toBe(6);
    expect(caps.find((c) => c.slug === "capstone-retail-analytics")?.datasetSlug).toBe("sales");
    for (const c of caps) expect(c.datasetSlug, c.slug).toBeTruthy();
  });
});

describe("project outline (E-18)", () => {
  it("is derived from the project's own tasks, for every project", async () => {
    for (const p of await loadAllProjects()) {
      const o = projectOutline(p);
      const n = (type: string) => p.tasks.filter((t) => t.type === type).length;
      expect([o.sql.length, o.python.length, o.decisions.length, o.checklists.length], p.slug).toEqual([n("sql"), n("python"), n("decision"), n("checklist")]);
      expect(o.technologies).toEqual(p.technologies);
      for (const title of [...o.sql, ...o.python, ...o.decisions]) expect(p.tasks.some((t) => t.title === title)).toBe(true);
    }
  });
});

describe("older guided labs write through the event log (E-11 / D12)", () => {
  beforeEach(() => { localStorage.clear(); resetProgress(); });
  it("a check writes an attempt event, a pass also a lesson key; Stop or a start failure writes nothing", () => {
    expect(recordOlderLabCheck("dq", "dq-find-dups", { ok: false, ms: 2000 })).toBe(true);
    expect(recordOlderLabCheck("dq", "dq-find-dups", { ok: true, phase: "stopped" })).toBe(false);
    expect(olderLabPassed("dq", getProgress().lessons).size).toBe(0);
    recordOlderLabCheck("dq", "dq-find-dups", { ok: true, ms: 3000 });
    recordOlderLabReveal("schema", "normalize-orders");
    const p = getProgress();
    expect(p.events?.filter((e) => e.ref === "guided:dq:dq-find-dups").map((e) => e.ok)).toEqual([false, true]);
    expect(p.events?.some((e) => e.ref === "guided:schema:normalize-orders" && e.t === "reveal")).toBe(true);
    expect([...olderLabPassed("dq", p.lessons)]).toEqual(["dq-find-dups"]);
  });
  it("still reads the old per-lab record, without rewriting it", () => {
    localStorage.setItem("sqlp.guided.de", JSON.stringify({ "de-idempotent": "2026-01-02T00:00:00.000Z" }));
    expect([...olderLabPassed("de", getProgress().lessons)]).toEqual(["de-idempotent"]);
    expect(localStorage.getItem("sqlp.guided.de")).toContain("de-idempotent");
    expect(olderLabPassed("schema", undefined).size).toBe(0);
  });
});
