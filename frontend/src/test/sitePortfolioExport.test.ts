import { describe, expect, it, vi } from "vitest";
import { buildExport, pushToGitHub } from "../site/lib/portfolioExport";

const sel = {
  title: "My portfolio", author: "ana",
  sql: [{ number: 25, slug: "q25", title: "Customers and Order Count", topic: "LEFT JOIN", difficulty: "Medium", objective: "Return every customer.", sql: "SELECT 1;" }],
  python: [{ code: "PY-008", slug: "incremental-load-watermark", title: "Incremental Load", category: "ETL", difficulty: "Hard", source: "def f():\n    return 1\n" }],
  projects: [{ project: { slug: "incremental-loading", title: "Incremental data loading", description: "Load rows.", level: "Intermediate", technologies: ["SQL"], dataset: "banking", prerequisites: [], minutes: 60,
    body: "## Business problem\n\nThe bank grows.\n\n## Architecture\n\n```mermaid\nflowchart LR\n a --> b\n```\n\n## Tasks\n\n<!--task:t1-->",
    tasks: [{ id: "t1", title: "First load", type: "sql", instructions: "", starter: "", solution: "", check: "" }, { id: "d1", title: "Watermark", type: "decision", instructions: "", options: ["created_at", "updated_at"], answer: 1, why: ["misses", "catches corrections"] }] } as never, status: "In progress", tasksPassed: ["t1"] }],
};

describe("portfolio export", () => {
  it("builds the files a learner selected, with a linked README", () => {
    const f = buildExport(sel);
    expect(Object.keys(f).sort()).toEqual(["README.md", "projects/incremental-loading/README.md", "python/incremental_load_watermark.py", "sql/q025-customers-and-order-count.sql"]);
    expect(f["sql/q025-customers-and-order-count.sql"]).toMatch(/^-- Q25 Customers and Order Count\n[\s\S]*SELECT 1;\n$/);
    expect(f["README.md"]).toContain("[Q25 Customers and Order Count](sql/q025-customers-and-order-count.sql)");
    const pr = f["projects/incremental-loading/README.md"];
    expect(pr).toContain("```mermaid");
    expect(pr).toContain("- [x] First load");
    // E-04 (master audit stage 2, intended): a decision the learner never answered is not listed as theirs.
    expect(pr).not.toContain("**Watermark:**");
    const answered = buildExport({ ...sel, projects: [{ ...sel.projects[0], tasksPassed: ["t1", "d1"] }] });
    expect(answered["projects/incremental-loading/README.md"]).toContain("**Watermark:** updated_at. catches corrections");
    expect(buildExport({ ...sel, sql: [], python: [], projects: [] })).toEqual({ "README.md": expect.any(String) });
  });
  it("creates a private repository and one commit with all files", async () => {
    const calls: [string, string, unknown][] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push([init.method!, url.replace("https://api.github.com", ""), body]);
      const res = (o: object) => ({ ok: true, status: 200, json: async () => o }) as Response;
      if (url.endsWith("/user/repos")) return res({ full_name: "ana/dataforge-portfolio", default_branch: "main", html_url: "https://github.com/ana/dataforge-portfolio", private: true });
      if (url.includes("/git/ref/")) return res({ object: { sha: "base" } });
      if (url.endsWith("/git/trees")) return res({ sha: "tree1" });
      if (url.endsWith("/git/commits")) return res({ sha: "c1" });
      return res({});
    });
    vi.stubGlobal("fetch", fetchMock);
    const files = buildExport(sel);
    const r = await pushToGitHub("tok", { repo: "dataforge-portfolio", private: true, description: "x", files, message: "Add" });
    expect(r.url).toBe("https://github.com/ana/dataforge-portfolio");
    expect(calls.map((c) => `${c[0]} ${c[1]}`)).toEqual(["POST /user/repos", "GET /repos/ana/dataforge-portfolio/git/ref/heads/main", "POST /repos/ana/dataforge-portfolio/git/trees", "POST /repos/ana/dataforge-portfolio/git/commits", "PATCH /repos/ana/dataforge-portfolio/git/refs/heads/main"]);
    expect((calls[0][2] as { private: boolean }).private).toBe(true);
    expect((calls[2][2] as { tree: unknown[] }).tree).toHaveLength(Object.keys(files).length);
    expect((calls[3][2] as { parents: string[] }).parents).toEqual(["base"]);
    await expect(pushToGitHub("tok", { repo: "bad name!", private: true, description: "", files, message: "" })).rejects.toThrow(/Repository names/);
    vi.unstubAllGlobals();
  });
  // E-02 to E-05, E-08 (master audit stage 2).
  it("exports the passing code of each passed task, but never an untouched starter", () => {
    const proj = { ...sel.projects[0], project: { ...(sel.projects[0].project as object), tasks: [{ id: "t1", title: "First load", type: "sql", instructions: "", starter: "SELECT 0;", solution: "", check: "" }, { id: "t2", title: "Clean", type: "python", instructions: "", starter: "def f(): pass", solution: "", tests: "" }] } as never,
      tasksPassed: ["t1", "t2"], passed: { t1: { code: "INSERT INTO t SELECT 1;", at: "2026-12-01T10:00:00Z" }, t2: { code: "def f(): pass", at: "2026-12-02T10:00:00Z" } } };
    const f = buildExport({ ...sel, sql: [], python: [], projects: [proj] });
    expect(f["projects/incremental-loading/01-t1.sql"]).toMatch(/^-- Incremental data loading: First load\n-- Passed DataForge's automated check on 2026-12-01\.\n\nINSERT INTO t SELECT 1;\n$/);
    expect(f["projects/incremental-loading/02-t2.py"]).toBeUndefined(); // the stored code is the starter: nothing to show
    const readme = f["projects/incremental-loading/README.md"];
    expect(readme).toContain("- [x] [First load](01-t1.sql) (SQL, check passed 2026-12-01)");
    expect(readme).toContain("- [x] Clean (Python, check passed 2026-12-02)");
  });
  it("reads the capstone 'Problem statement', keeps blank lines between blocks, and states what backs the status", () => {
    const cap = { project: { slug: "capstone-x", title: "Capstone: x", description: "Build x.", level: "Advanced", technologies: ["SQL"], dataset: "ds-sales", prerequisites: [], minutes: 60,
      body: "## Problem statement\n\nRetail needs x.\n\n## Business requirements\n\n- Only completed orders.\n\n## Dataset\n\nThe sales lab dataset.\n\n## Expected outputs\n\n| a |\n| 1 |",
      tasks: [{ id: "a", title: "Extract", type: "sql", instructions: "", starter: "", solution: "", check: "" }] } as never, status: "Completed", tasksPassed: ["a"], passed: { a: { code: "SELECT 1;", at: "2026-12-03T00:00:00Z", assisted: true } } };
    const f = buildExport({ ...sel, sql: [], python: [], projects: [cap] });
    const r = f["projects/capstone-x/README.md"];
    expect(r).toContain("## Business problem\n\nRetail needs x.");
    expect(r).toContain("## Requirements\n\n- Only completed orders.");
    expect(r).toContain("## Dataset\n\nThe sales lab dataset.");
    expect(r).toContain("## Expected outputs");
    expect(r).toMatch(/^# Capstone: x\n\nBuild x\.\n\n\*\*Status:\*\* Completed \(verified by checks\)/);
    expect(r).toContain("(SQL, check passed 2026-12-03, assisted)");
    expect(f["projects/capstone-x/01-a.sql"]).toContain("(assisted: a reference solution was shown first)");
    const self = buildExport({ ...sel, sql: [], python: [], projects: [{ ...cap, selfChecked: true }] });
    expect(self["projects/capstone-x/README.md"]).toContain("Completed (self-checked)");
    expect(self["projects/capstone-x/README.md"]).toContain("not verified");
  });
  it("the top README makes no blanket claim about projects, and groups completed and in-progress work", () => {
    const f = buildExport(sel);
    const top = f["README.md"];
    expect(top).not.toContain("Every solution here passed");
    expect(top).toContain("Every SQL and Python solution listed here passed its automated check on DataForge.");
    expect(top).toContain("## Projects: in progress\n\n- [Incremental data loading](projects/incremental-loading/README.md) · In progress · 1/1 checks");
    expect(top).not.toContain("## Projects: completed");
    expect(top).not.toMatch(/\n\n\n/);
    const none = buildExport({ ...sel, sql: [], python: [] })["README.md"];
    expect(none).not.toContain("Every SQL and Python solution");
  });
});
