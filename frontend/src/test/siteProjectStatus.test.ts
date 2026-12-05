// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { loadAllProjects, projectStatus, withTaskResult, type Project, type ProjectProgress, type ReviewStatus } from "../site/lib/projects";
import { projectActivity } from "../site/lib/dashboardModel";
import { projectFacts } from "../site/lib/useGamification";
import { computeLocal } from "../site/lib/gamification";

/** PY-004: a project whose automated tasks all pass and whose checklist boxes are all ticked is Completed (self-attested). */
let projects: Project[];
beforeAll(async () => { projects = await loadAllProjects(); });

const auto = (p: Pick<Project, "tasks">) => p.tasks.filter((t) => t.type !== "checklist");
const manual = (p: Pick<Project, "tasks">) => p.tasks.filter((t) => t.type === "checklist");

/** Every automated task passed, every checklist box ticked, optionally with one box left unticked. */
function progressFor(p: Pick<Project, "tasks">, opts: { skipBox?: boolean; skipTask?: boolean; submit?: boolean; review?: ReviewStatus } = {}): ProjectProgress {
  const tasks: ProjectProgress["tasks"] = {};
  auto(p).forEach((t, i) => { if (!(opts.skipTask && i === 0)) tasks[t.id] = { passed: true, at: "2026-01-01" }; });
  const checklist: ProjectProgress["checklist"] = {};
  manual(p).forEach((t, ti) => {
    const items = t.type === "checklist" ? t.items.length : 0;
    checklist[t.id] = Array.from({ length: items }, (_, i) => !(opts.skipBox && ti === 0 && i === 0));
  });
  const submission = opts.submit || opts.review ? { at: "2026-01-02", ...(opts.review ? { review: { status: opts.review, comment: "c" } } : {}) } : undefined;
  return { tasks, checklist, ...(submission ? { submission } : {}) };
}

// Changed on purpose in Phase 6 stage 4: 12 -> 18 projects (six capstones, none with a checklist), so still 7 with a checklist.
describe("PY-004: all 18 real projects", () => {
  it("there are 18 projects and 7 of them have a checklist", () => {
    expect(projects).toHaveLength(18);
    expect(projects.filter((p) => manual(p).length > 0)).toHaveLength(7);
    for (const p of projects) expect(auto(p).length, p.slug).toBeGreaterThan(0);
  });

  it("every automated task passed and every box ticked is Completed, submitted or not", () => {
    for (const p of projects) {
      expect(projectStatus(p, progressFor(p)), p.slug).toBe("Completed");
      expect(projectStatus(p, progressFor(p, { submit: true })), p.slug).toBe("Completed");
    }
  });

  it("the same state through the stripped task lists the dashboards use ({ id, type } only) is Completed too", () => {
    for (const p of projects) {
      const stripped = { tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) };
      expect(projectStatus(stripped, progressFor(p)), p.slug).toBe("Completed");
      if (manual(p).length) expect(projectStatus(stripped, progressFor(p, { skipBox: true })), p.slug).not.toBe("Completed");
    }
  });

  it("one box left unticked is not Completed: In progress, or Under evaluation once submitted", () => {
    for (const p of projects.filter((x) => manual(x).length > 0)) {
      expect(projectStatus(p, progressFor(p, { skipBox: true })), p.slug).toBe("In progress");
      expect(projectStatus(p, progressFor(p, { skipBox: true, submit: true })), p.slug).toBe("Under evaluation");
    }
  });

  it("all boxes ticked but one automated task missing is never Completed", () => {
    for (const p of projects) {
      expect(projectStatus(p, progressFor(p, { skipTask: true })), p.slug).toBe("In progress");
      expect(projectStatus(p, progressFor(p, { skipTask: true, submit: true })), p.slug).toBe("Submitted");
    }
  });

  it("a checklist with no boxes ticked at all, every automated task passed, is not Completed", () => {
    for (const p of projects.filter((x) => manual(x).length > 0)) {
      const pr = progressFor(p);
      pr.checklist = {};
      expect(projectStatus(p, pr), p.slug).toBe("In progress");
    }
  });

  it("an admin Changes requested or Rejected wins over self-attestation, an admin Completed is Completed", () => {
    for (const p of projects) {
      expect(projectStatus(p, progressFor(p, { review: "Changes requested" })), p.slug).toBe("Changes requested");
      expect(projectStatus(p, progressFor(p, { review: "Rejected" })), p.slug).toBe("Rejected");
      expect(projectStatus(p, progressFor(p, { review: "Completed" })), p.slug).toBe("Completed");
    }
  });

  it("an admin 'Under evaluation' or 'Submitted' mark does not undo a fully attested project", () => {
    for (const p of projects) {
      expect(projectStatus(p, progressFor(p, { review: "Under evaluation" })), p.slug).toBe("Completed");
      expect(projectStatus(p, progressFor(p, { review: "Submitted" })), p.slug).toBe("Completed");
    }
  });
});

describe("PY-004: the rule on small hand-made projects", () => {
  const sql = { id: "a", type: "sql" } as never;
  const dec = { id: "d", type: "decision" } as never;
  const list = (id: string, n: number) => ({ id, type: "checklist", items: Array.from({ length: n }, (_, i) => `i${i}`) }) as never;
  const P = (tasks: Record<string, boolean>, checklist: Record<string, boolean[]> = {}, extra: Partial<ProjectProgress> = {}): ProjectProgress => ({
    tasks: Object.fromEntries(Object.entries(tasks).map(([k, passed]) => [k, { passed, at: "" }])), checklist, ...extra,
  });

  it("a design-only project (no automated task) is never self-completed, even with every box ticked", () => {
    const p = { tasks: [list("c", 2)] };
    expect(projectStatus(p, P({}, { c: [true, true] }))).toBe("In progress");
    expect(projectStatus(p, P({}, { c: [true, true] }, { submission: { at: "" } }))).toBe("Submitted");
  });

  it("a project with no checklist still completes on its automated tasks alone", () => {
    expect(projectStatus({ tasks: [sql, dec] }, P({ a: true, d: true }))).toBe("Completed");
    expect(projectStatus({ tasks: [sql, dec] }, P({ a: true, d: false }))).toBe("In progress");
  });

  it("with the full task definition, a partly ticked array shorter than the item list is not attested", () => {
    const p = { tasks: [sql, list("c", 3)] };
    expect(projectStatus(p, P({ a: true }, { c: [true, true] }))).toBe("In progress");
    expect(projectStatus(p, P({ a: true }, { c: [true, true, true] }))).toBe("Completed");
  });

  it("every checklist must be fully ticked, not just one of them", () => {
    const p = { tasks: [sql, list("c1", 1), list("c2", 1)] };
    expect(projectStatus(p, P({ a: true }, { c1: [true] }))).toBe("In progress");
    expect(projectStatus(p, P({ a: true }, { c1: [true], c2: [true] }))).toBe("Completed");
  });

  it("a checklist task without items cannot attest anything", () => {
    expect(projectStatus({ tasks: [sql, list("c", 0)] }, P({ a: true }, { c: [] }))).toBe("In progress");
  });
});

describe("PY-004: consumers agree with projectStatus", () => {
  const withManual = () => projects.find((p) => manual(p).length > 0)!;

  it("the dashboard / Learn / Home model lists a fully attested project as completed, a partly attested one as current", () => {
    const p = withManual();
    const meta = [{ slug: p.slug, title: p.title, level: p.level } as never];
    const def = [{ slug: p.slug, tasks: p.tasks }];
    expect(projectActivity(meta, def, () => progressFor(p)).completed.map((r) => r.meta.slug)).toEqual([p.slug]);
    const partly = projectActivity(meta, def, () => progressFor(p, { skipBox: true, submit: true }));
    expect(partly.completed).toEqual([]);
    expect(partly.current[0]?.status).toBe("Under evaluation");
  });

  it("gamification counts the attested project as completed and not the partly attested one", () => {
    const p = withManual();
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    store.set(`sqlp.project.${p.slug}`, JSON.stringify(progressFor(p)));
    const done = projectFacts([{ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) }]);
    expect(done[0].completed).toBe(true);
    store.set(`sqlp.project.${p.slug}`, JSON.stringify(progressFor(p, { skipBox: true })));
    expect(projectFacts([{ slug: p.slug, tasks: p.tasks.map((t) => ({ id: t.id, type: t.type }) as never) }])[0].completed).toBe(false);
    expect(typeof computeLocal).toBe("function");
  });
});

describe("a Python start failure is not a task attempt (Agent D, PY-010/011)", () => {
  const py = { id: "py1", type: "python" } as never;
  const sql = { id: "s1", type: "sql" } as never;
  const base = (): ProjectProgress => ({ tasks: { s1: { passed: true, at: "t" } }, checklist: {} });

  it("a result with a start-failure or stopped phase leaves the progress untouched, so the status and task state do not change", () => {
    for (const phase of ["load", "stopped"] as const) {
      const before = base();
      const after = withTaskResult(before, "py1", { ok: false, message: "Python could not start.", phase }, "code", "2026-01-01");
      expect(after).toBe(before);
      expect(after.tasks.py1).toBeUndefined();
      expect(projectStatus({ tasks: [sql, py] }, after)).toBe("In progress");
    }
    // a project that has never been touched stays Not started after a start failure
    const none: ProjectProgress = { tasks: {}, checklist: {} };
    expect(projectStatus({ tasks: [py] }, withTaskResult(none, "py1", { ok: false, message: "x", phase: "load" }, "c", "t"))).toBe("Not started");
  });

  it("a real failed or passed check is still recorded", () => {
    const failed = withTaskResult(base(), "py1", { ok: false, message: "wrong" }, "code", "t");
    expect(failed.tasks.py1).toEqual({ passed: false, code: "code", at: "t", message: "wrong" });
    const passed = withTaskResult(failed, "py1", { ok: true, message: "ok" }, "code", "t2");
    expect(passed.tasks.py1.passed).toBe(true);
    expect(projectStatus({ tasks: [sql, py] }, passed)).toBe("Completed");
  });
});
