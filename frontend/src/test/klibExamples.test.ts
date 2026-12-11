// @vitest-environment node
/**
 * Visual Knowledge Library: every concept note's structure, and every example it claims as executed.
 *
 * - `run: "pglite"`  setup + code run in a fresh PGlite (PostgreSQL 18); the last result set must equal `output` exactly.
 * - `run: "cpython"` code runs with python3 -I in an empty temp dir (TZ=UTC, PYTHONHASHSEED=0); stdout must equal
 *   `output.text` (trailing whitespace ignored). Interpreter: KLIB_PYTHON, else <repo>/.venv-daily (same as CI's Daily
 *   job, see content/daily/requirements.txt), else python3.
 * - `run: "none"` is never executed; the UI labels its output "Illustrative".
 * Contract: docs/roadmap/KNOWLEDGE_LIBRARY_CONTRACT.md, types in src/site/lib/klib/types.ts.
 */
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ConceptNote, ConceptExample } from "../site/lib/klib/types";
import { KLIB_SUBJECTS } from "../site/lib/klib/types";

const files = Object.entries(import.meta.glob<ConceptNote>("../site/content/klib/*/*.ts", { eager: true, import: "default" }));

const repoRoot = resolve(__dirname, "../../..");
const venvPython = join(repoRoot, ".venv-daily/bin/python");
const PYTHON = process.env.KLIB_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;
const needsPython = files.some(([, n]) => n.examples.some((e) => e.run === "cpython"));

function runPy(code: string): Promise<{ stdout: string; stderr: string; status: number | null }> {
  const cwd = mkdtempSync(join(tmpdir(), "klib-"));
  return new Promise((done) => {
    const child = spawn(PYTHON, ["-I", "-c", code], { cwd, env: { PATH: process.env.PATH, MPLBACKEND: "Agg", PYTHONHASHSEED: "0", TZ: "UTC", LC_ALL: "C.UTF-8", HOME: cwd } });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 30_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => { clearTimeout(timer); rmSync(cwd, { recursive: true, force: true }); done({ stdout, stderr, status }); });
    child.stdin.end("");
  });
}

/** Dates, times, numerics and bigints come back as their PostgreSQL text form, so expected outputs are host-independent. */
const TEXT_TYPES = [20, 1082, 1083, 1114, 1184, 1186, 1700];
const asText = Object.fromEntries(TEXT_TYPES.map((oid) => [oid, (v: string) => v]));
const cell = (v: unknown) => (v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : String(v));

/** One PGlite for the file; each example gets a freshly recreated public schema, and examples take turns. */
let pgPromise: Promise<PGlite> | undefined;
let tail: Promise<unknown> = Promise.resolve();
function runSql(ex: ConceptExample): Promise<{ columns: string[]; rows: (string | null)[][] }> {
  const job = async () => {
    const pg = await (pgPromise ??= PGlite.create());
    // Fresh state per example: end any open transaction, drop every user schema (not only public), reset search_path.
    await pg.exec("ROLLBACK").catch(() => undefined);
    await pg.exec(`DO $$ DECLARE s text; BEGIN
      FOR s IN SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema' LOOP
        EXECUTE format('DROP SCHEMA %I CASCADE', s);
      END LOOP; END $$; CREATE SCHEMA public; RESET ALL;`);
    if (ex.setup) await pg.exec(ex.setup);
    const results = await pg.exec(ex.code, { parsers: asText });
    const last = [...results].reverse().find((r) => r.fields.length > 0);
    if (!last) return { columns: [], rows: [] };
    const columns = last.fields.map((f) => f.name);
    return { columns, rows: last.rows.map((r) => columns.map((c) => cell((r as Record<string, unknown>)[c]))) };
  };
  const next = tail.then(job, job);
  tail = next.catch(() => undefined);
  return next;
}

const PREFIX: Record<string, string[]> = {
  sql: ["sql-"], python: ["python-"], apis: ["api-"], "data-engineering": ["de-"], "pandas-numpy": ["pandas-", "numpy-"], devtools: ["dev-"],
};
const SUBJECT_IDS = new Set(KLIB_SUBJECTS.map((s) => s.id));

it.skipIf(!needsPython || hasPython)("has a Python interpreter for cpython examples", () => {
  throw new Error(`No Python at ${PYTHON}. Create .venv-daily (pip install -r frontend/src/site/content/daily/requirements.txt) or set KLIB_PYTHON.`);
});

it("concept note ids are unique and match their file", () => {
  const seen = new Set<string>();
  for (const [path, n] of files) {
    expect(seen.has(n.id), `duplicate id ${n.id}`).toBe(false);
    seen.add(n.id);
    expect(path.endsWith(`/${n.subject}/${n.id}.ts`), `${path} must be content/klib/${n.subject}/${n.id}.ts`).toBe(true);
  }
});

for (const [path, n] of files) {
  describe(`klib ${n.id}`, () => {
    it("has the required structure", () => {
      expect(n.version).toBe(1);
      expect(SUBJECT_IDS.has(n.subject), `subject ${n.subject}`).toBe(true);
      expect(PREFIX[n.subject].some((p) => n.id.startsWith(p)), `${n.id} prefix for ${n.subject}`).toBe(true);
      expect(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n.id), "kebab-case id").toBe(true);
      expect(n.title.length).toBeGreaterThan(3);
      expect(n.summary.length, "summary").toBeGreaterThan(40);
      expect(n.keywords.length, "keywords").toBeGreaterThanOrEqual(3);
      expect(n.topics.length, "topics").toBeGreaterThanOrEqual(1);
      expect(n.learn.length, "learn").toBeGreaterThanOrEqual(3);
      expect(n.definition.length, "definition").toBeGreaterThan(60);
      expect(n.why.length, "why").toBeGreaterThan(80);
      expect(n.howItWorks.length, "howItWorks").toBeGreaterThanOrEqual(1);
      expect(n.visual.length, "visual").toBeGreaterThanOrEqual(1);
      expect(n.examples.length, "examples").toBeGreaterThanOrEqual(1);
      expect(n.mistakes.length, "mistakes").toBeGreaterThanOrEqual(2);
      expect(n.whenToUse.length, "whenToUse").toBeGreaterThanOrEqual(2);
      expect(n.whenNotToUse.length, "whenNotToUse").toBeGreaterThanOrEqual(1);
      expect(n.interview.length, "interview").toBeGreaterThanOrEqual(3);
      expect(n.revision.length, "revision").toBeGreaterThanOrEqual(3);
      expect(n.estMinutes).toBeGreaterThan(0);
      expect(path).toContain(n.subject);
    });

    for (const [i, ex] of n.examples.entries()) {
      const label = `example ${i + 1} "${ex.title}"`;
      it(`${label}: walkthrough covers real lines`, () => {
        const lines = ex.code.split("\n").length;
        expect(ex.walkthrough.length, "walkthrough steps").toBeGreaterThanOrEqual(1);
        for (const w of ex.walkthrough) {
          expect(w.lines[0] >= 1 && w.lines[0] <= w.lines[1] && w.lines[1] <= lines, `lines ${w.lines} of ${lines}`).toBe(true);
        }
        if (ex.run === "pglite") expect(ex.lang).toBe("sql");
        if (ex.run === "cpython") expect(ex.lang).toBe("python");
        if (ex.run !== "none") expect(ex.output, "executed examples must state their output").toBeDefined();
        if (ex.setup !== undefined) expect(ex.lang).toBe("sql");
      });
      if (ex.run === "pglite") {
        it(`${label}: output matches PGlite`, async () => {
          const got = await runSql(ex);
          expect(ex.output?.kind).toBe("table");
          if (ex.output?.kind !== "table") return;
          expect(got.columns).toEqual(ex.output.columns);
          expect(got.rows).toEqual(ex.output.rows.map((r) => r.map(cell)));
        }, 60_000);
      }
      if (ex.run === "cpython") {
        it.skipIf(!hasPython)(`${label}: output matches CPython`, async () => {
          const r = await runPy(ex.code);
          expect(r.status, r.stderr).toBe(0);
          expect(ex.output?.kind).toBe("text");
          if (ex.output?.kind !== "text") return;
          expect(r.stdout.replace(/\s+$/, "")).toBe(ex.output.text.replace(/\s+$/, ""));
        }, 60_000);
      }
    }
  });
}
