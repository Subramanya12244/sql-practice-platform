// @vitest-environment node
// Phase 6 stage 4: the six capstones in the Projects Lab (content/projects/capstone-*.md, one project system).
// Every task is executed for real with the app's own graders: SQL tasks with runSqlTask on PGlite loaded from the canonical lab
// dataset (toSql, the same SQL registerWithPglite hands the browser's PGlite worker); Python tasks with runPythonTask (visible then
// hidden tests) in CPython. For every task: the reference passes, the starter fails, and every plausible wrong solution in
// fixtures/labCapstoneMutants.json fails. Load tasks: the check itself re-runs the learner's procedure, and the reference still
// passes when it is called once more before the check (idempotent re-run). The "Expected outputs" table must equal the reference
// report on the real data. Pyodide is NOT exercised here (see docs/roadmap/PHASE6_CAPSTONES_NOTES.md).
// Phase 6 review fixes (I2, I3): every SQL check starts by fingerprinting the source tables (md5 of every row), so SQL that
// deletes, updates, inserts into, alters or shadows a source table fails; views and refresh procedures are read again after the
// check adds boundary rows inside its transaction; report_summary is a view, so typed-in figures fail. Each reviewer
// counterexample is a mutant in fixtures/labCapstoneMutants.json (labels start with "review").
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureProjectDataset, isSelfChecked, labDatasetSlug, loadAllProjects, loadProjectIndex, projectStatus, type Project, type ProjectProgress } from "../site/lib/projects";
import { runPythonTask, runSqlTask, type PythonTask, type SqlTask, type Task } from "../site/lib/tasks";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { datasetSlugs, loadDataset, toSql } from "../site/lib/lab/datasets/loader";
import { parseFlow } from "../site/components/projects-motion/pipelineModel";
import mutantsJson from "./fixtures/labCapstoneMutants.json";

type Mutant = { label: string; from: string; to: string } | { label: string; code: string };
const MUTANTS = mutantsJson as Record<string, Mutant[]>;

const CAPSTONES: Record<string, string> = {
  "capstone-retail-analytics": "sales",
  "capstone-hr-workforce": "hr",
  "capstone-customer-segmentation": "customer",
  "capstone-ecommerce-reporting": "ecommerce",
  "capstone-inventory-monitoring": "inventory",
  "capstone-finance-transactions": "finance",
};
const STAGES = ["extract", "validate", "transform", "load", "analyse", "report"] as const;
const stageOf = (t: Task) => STAGES.find((s) => t.id.startsWith(`${s}-`));

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPandas = spawnSync(PYTHON, ["-c", "import pandas, numpy"]).status === 0;
const SKIP_REASON = hasPandas ? "" : ` (SKIPPED: no Python with pandas at "${PYTHON}"; set DAILY_PYTHON)`;

const mutate = (solution: string, m: Mutant) => ("code" in m ? m.code : solution.replace(m.from, m.to));

let all: Project[];
let capstones: Project[];
beforeAll(async () => {
  all = await loadAllProjects();
  capstones = all.filter((p) => p.slug in CAPSTONES).sort((a, b) => a.slug.localeCompare(b.slug));
});

describe("capstones live in the existing Projects Lab", () => {
  it("the project index lists the six capstones, every task automated, none a self-check", async () => {
    const index = await loadProjectIndex();
    const listed = index.filter((p) => p.slug in CAPSTONES);
    expect(listed.map((p) => p.slug).sort()).toEqual(Object.keys(CAPSTONES).sort());
    for (const p of listed) {
      expect(p.manual, p.slug).toBe(0);
      expect(p.automated, p.slug).toBe(p.taskCount);
      expect(p.level, p.slug).toBe("Advanced");
    }
    // Older projects are untouched: 12 non-capstone projects remain.
    expect(index.filter((p) => !(p.slug in CAPSTONES))).toHaveLength(12);
  });

  it("each names its lab dataset (ds-<slug>), which the loader knows", () => {
    for (const p of capstones) {
      expect(p.dataset, p.slug).toBe(`ds-${CAPSTONES[p.slug]}`);
      expect(labDatasetSlug(p.dataset), p.slug).toBe(CAPSTONES[p.slug]);
      expect(datasetSlugs()).toContain(CAPSTONES[p.slug]);
    }
  });

  it("each has the required sections, a pipeline diagram, and tasks covering extract, validate, transform, load, analyse, report", () => {
    for (const p of capstones) {
      for (const h of ["## Problem statement", "## Business requirements", "## Dataset", "## Technical requirements", "## Architecture", "## Tasks", "## Expected outputs", "## Your project summary"]) {
        expect(p.body.includes(h), `${p.slug}: ${h}`).toBe(true);
      }
      const flow = parseFlow(p.body);
      expect(flow, p.slug).not.toBeNull();
      expect(flow!.nodes.length, p.slug).toBeGreaterThanOrEqual(6);
      expect(new Set(p.tasks.map(stageOf)), p.slug).toEqual(new Set(STAGES));
      expect(p.tasks.every((t) => t.type === "sql" || t.type === "python"), p.slug).toBe(true);
      expect(p.tasks.filter((t) => t.type === "python").length, p.slug).toBeGreaterThanOrEqual(1);
      for (const t of p.tasks) expect(p.body.includes(`<!--task:${t.id}-->`), `${p.slug}/${t.id}`).toBe(true);
    }
  });

  it("completion: Completed only when every check passes, and never self-checked", () => {
    for (const p of capstones) {
      const pass = (ids: string[]): ProjectProgress => ({ tasks: Object.fromEntries(ids.map((id) => [id, { passed: true, at: "2026-12-05" }])), checklist: {} });
      const ids = p.tasks.map((t) => t.id);
      expect(projectStatus(p, pass(ids)), p.slug).toBe("Completed");
      expect(isSelfChecked(p, pass(ids)), p.slug).toBe(false);
      expect(projectStatus(p, pass(ids.slice(1))), p.slug).toBe("In progress");
    }
  });

  it("every checked task has at least one plausible wrong solution, and each replacement really changes the reference", () => {
    for (const p of capstones) for (const t of p.tasks) {
      const ms = MUTANTS[`${p.slug}/${t.id}`];
      expect(ms?.length ?? 0, `${p.slug}/${t.id}`).toBeGreaterThanOrEqual(1);
      if (t.type !== "sql" && t.type !== "python") continue;
      for (const m of ms) if ("from" in m) expect(t.solution.includes(m.from), `${p.slug}/${t.id}: ${m.label}`).toBe(true);
    }
    const known = new Set(capstones.flatMap((p) => p.tasks.map((t) => `${p.slug}/${t.id}`)));
    expect(Object.keys(MUTANTS).filter((k) => !known.has(k))).toEqual([]);
  });
});

describe("the dataset hook", () => {
  it("labDatasetSlug only accepts ds-<slug>; bundled datasets resolve at once", async () => {
    expect(labDatasetSlug("ds-sales")).toBe("sales");
    expect(labDatasetSlug("sales")).toBeNull();
    expect(labDatasetSlug("northwind")).toBeNull();
    await expect(ensureProjectDataset("northwind")).resolves.toBeUndefined();
    await expect(ensureProjectDataset("sales")).resolves.toBeUndefined();
  });
  it("a lab dataset is registered once (same promise); an unknown one rejects and can be retried", async () => {
    const a = ensureProjectDataset("ds-sales");
    expect(ensureProjectDataset("ds-sales")).toBe(a);
    await expect(a).resolves.toBeUndefined();
    const bad = ensureProjectDataset("ds-not-a-dataset");
    await expect(bad).rejects.toThrow(/Unknown dataset/);
    expect(ensureProjectDataset("ds-not-a-dataset")).not.toBe(bad);
    await ensureProjectDataset("ds-not-a-dataset").catch(() => undefined);
  });
});

describe.each(Object.entries(CAPSTONES))("%s on the %s dataset (SQL, PGlite)", (slug, ds) => {
  let pg: PGlite;
  let db: SqlDb;
  let project: Project;
  const run = (sql: string) => execute(db, sql);
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(toSql(await loadDataset(ds)));
    db = pg as unknown as SqlDb;
    project = (await loadAllProjects()).find((p) => p.slug === slug)!;
  }, 120_000);
  afterAll(async () => { await pg?.close(); }, 60_000);

  it("every SQL task: the reference passes, the starter fails, every wrong solution fails", async () => {
    const bad: string[] = [];
    let n = 0;
    for (const t of project.tasks) {
      if (t.type !== "sql") continue;
      n++;
      const good = await runSqlTask(t, t.solution, run);
      if (!good.ok) bad.push(`${t.id}: reference fails: ${good.message}`);
      const start = await runSqlTask(t, t.starter, run);
      if (start.ok) bad.push(`${t.id}: starter passes`);
      for (const m of MUTANTS[`${slug}/${t.id}`] ?? []) {
        const r = await runSqlTask(t, mutate(t.solution, m), run);
        if (r.ok) bad.push(`${t.id}: wrong solution "${m.label}" passes`);
      }
    }
    expect(n).toBeGreaterThanOrEqual(5);
    expect(bad).toEqual([]);
  }, 300_000);

  it("load: the check re-runs the learner's procedure, and the reference load run twice still passes", async () => {
    const loads = project.tasks.filter((t): t is SqlTask => t.type === "sql" && t.id.startsWith("load-"));
    expect(loads).toHaveLength(1);
    const t = loads[0];
    const calls = [...t.solution.matchAll(/^CALL [^;]+;/gm)].map((m) => m[0]);
    expect(calls.length).toBeGreaterThanOrEqual(1);
    const proc = /^CALL (\w+)/.exec(calls[0])![1];
    // The check calls the same procedure again (second run) and after a source correction (third run).
    expect(t.check.split(`CALL ${proc}(`).length - 1).toBeGreaterThanOrEqual(2);
    const twice = await runSqlTask(t, `${t.solution}\n${calls[calls.length - 1]}`, run);
    expect(twice.ok, twice.message).toBe(true);
    // Without conflict handling the second run fails (the starter is exactly that load).
    const once = await runSqlTask(t, t.starter, run);
    expect(once.ok).toBe(false);
  }, 120_000);

  it("every SQL check fingerprints the source first, and the fingerprint is today's dataset", async () => {
    const sqlTasks = project.tasks.filter((t): t is SqlTask => t.type === "sql");
    expect(sqlTasks.length).toBeGreaterThanOrEqual(5);
    for (const t of sqlTasks) {
      const m = /^CREATE TEMP TABLE _df_src AS SELECT \((SELECT pg_catalog\.md5\(.+)\) = '([0-9a-f]{32})' AS pristine;\n/.exec(t.check);
      expect(m, `${t.id}: the check must start with the source fingerprint`).not.toBeNull();
      const res = await run(`SELECT (${m![1]}) AS h;`);
      expect(res.success, res.message ?? undefined).toBe(true);
      // A changed dataset changes this hash: recompute it with the expression above and update every check of this capstone.
      expect(String(res.rows[0][0]), `${t.id}: dataset fingerprint`).toBe(m![2]);
    }
  }, 120_000);

  it("every SQL check fails when the learner's SQL changes what the source tables hold (here: a temp table shadowing one)", async () => {
    const doc = await loadDataset(ds);
    const biggest = [...doc.tables].sort((a, b) => b.rows.length - a.rows.length)[0].name;
    const bad: string[] = [];
    for (const t of project.tasks) {
      if (t.type !== "sql") continue;
      const r = await runSqlTask(t, `CREATE TEMP TABLE ${biggest} AS SELECT * FROM ${biggest} OFFSET 1;\n${t.solution}`, run);
      if (r.ok || !/changed the source tables/.test(r.message)) bad.push(`${t.id}: ${r.ok ? "passes" : r.message}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it("report-summary: typed-in figures fail, as a view of VALUES and as a table (the check changes the source and reads again)", async () => {
    const report = project.tasks.find((t): t is SqlTask => t.type === "sql" && t.id === "report-summary")!;
    const res = await run(`${report.solution}\nSELECT metric, value::text FROM report_summary ORDER BY metric;`);
    expect(res.success, res.message ?? undefined).toBe(true);
    const values = res.rows.map((r) => `('${String(r[0])}', ${String(r[1])}::numeric)`).join(", ");
    const asView = `CREATE VIEW report_summary (metric, value) AS VALUES ${values};\nSELECT metric, value FROM report_summary ORDER BY metric;`;
    const asTable = `CREATE TABLE report_summary (metric text PRIMARY KEY, value numeric NOT NULL);\nINSERT INTO report_summary VALUES ${values};\nSELECT metric, value FROM report_summary ORDER BY metric;`;
    for (const sql of [asView, asTable]) {
      const r = await runSqlTask(report, sql, run);
      expect(r.ok, sql.slice(0, 40)).toBe(false);
    }
    // The view of typed-in figures is right on today's data, so it is the boundary run that catches it.
    expect((await runSqlTask(report, asView, run)).message).toMatch(/do not follow|after the check|wrong/i);
  }, 120_000);

  it("the Expected outputs table is the reference report on the real data", async () => {
    const report = project.tasks.find((t): t is SqlTask => t.type === "sql" && t.id === "report-summary")!;
    const res = await run(`${report.solution}\nSELECT metric, value::text FROM report_summary ORDER BY metric;`);
    expect(res.success, res.message ?? undefined).toBe(true);
    const actual = Object.fromEntries(res.rows.map((r) => [String(r[0]), String(r[1])]));
    const section = project.body.slice(project.body.indexOf("## Expected outputs"));
    const stated = Object.fromEntries([...section.matchAll(/^\| `(\w+)` \| [^|]+ \| ([^|]+) \|$/gm)].map((m) => [m[1], m[2].trim()]));
    expect(stated).toEqual(actual);
    expect(Object.keys(actual).length).toBeGreaterThanOrEqual(6);
  }, 120_000);
});

describe(`capstone Python tasks (CPython stand-in for Pyodide)${SKIP_REASON}`, () => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "df-capstone-"));
  afterAll(() => rmSync(cwd, { recursive: true, force: true }));
  const DONE = "__DF_CODE_DONE__";
  /** Same result shape as the Pyodide worker's run(code, tests): phase "code" when the learner's code raised, "tests" when a test did. */
  const runner = async (code: string, tests?: string) => {
    const r = spawnSync(PYTHON, ["-I", "-c", `${code}\nprint(${JSON.stringify(DONE)})\n${tests ?? ""}`], { cwd, encoding: "utf8", timeout: 90_000 });
    const reached = (r.stdout ?? "").includes(DONE);
    const stdout = (r.stdout ?? "").replace(`${DONE}\n`, "");
    if (r.status === 0) return { ok: true, stdout, ms: 1 };
    if (r.error || r.signal) return { ok: false, stdout, phase: "timeout", error: `Timed out (${r.error?.message ?? r.signal})`, ms: 1 };
    return { ok: false, stdout, phase: reached ? "tests" : "code", error: (r.stderr ?? "").split("\n").slice(-16).join("\n").trim(), ms: 1 };
  };

  it.skipIf(!hasPandas)("every Python task: the reference passes visible and hidden tests, the starter fails, every wrong solution fails", async () => {
    const bad: string[] = [];
    let n = 0;
    for (const p of capstones) for (const t of p.tasks) {
      if (t.type !== "python") continue;
      n++;
      const task = t as PythonTask;
      expect(task.hidden, `${p.slug}/${t.id}`).toBeTruthy();
      const good = await runPythonTask(task, task.solution, runner, { count: true });
      if (!good.ok) bad.push(`${p.slug}/${t.id}: reference fails: ${good.message}`);
      if (good.ok && good.message !== "All visible and hidden tests passed.") bad.push(`${p.slug}/${t.id}: hidden tests did not run`);
      const start = await runPythonTask(task, task.starter, runner);
      if (start.ok) bad.push(`${p.slug}/${t.id}: starter passes`);
      for (const m of MUTANTS[`${p.slug}/${t.id}`] ?? []) {
        const r = await runPythonTask(task, mutate(task.solution, m), runner);
        if (r.ok) bad.push(`${p.slug}/${t.id}: wrong solution "${m.label}" passes`);
      }
    }
    expect(n).toBe(6);
    expect(bad).toEqual([]);
  }, 300_000);
});
