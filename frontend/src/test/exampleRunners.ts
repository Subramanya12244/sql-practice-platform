/**
 * Shared example runners for the dual-format handwritten notes test (same semantics as klibExamples.test.ts, which keeps
 * its own copy so the released concept-note test stays untouched). Node only.
 */
import { PGlite } from "@electric-sql/pglite";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ConceptExample } from "../site/lib/klib/types";

const repoRoot = resolve(__dirname, "../../..");
const venvPython = join(repoRoot, ".venv-daily/bin/python");
export const PYTHON = process.env.KLIB_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
export const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;

export function runPy(code: string): Promise<{ stdout: string; stderr: string; status: number | null }> {
  const cwd = mkdtempSync(join(tmpdir(), "klib-"));
  return new Promise((done) => {
    const child = spawn(PYTHON, ["-I", "-c", code], { cwd, env: { PATH: process.env.PATH, MPLBACKEND: "Agg", PYTHONHASHSEED: "0", TZ: "UTC", LC_ALL: "C.UTF-8", HOME: cwd } });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 90_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => { clearTimeout(timer); rmSync(cwd, { recursive: true, force: true }); done({ stdout, stderr, status }); });
    // A child that exits before its (empty) stdin is closed makes this write fail with EPIPE. Without a listener that error
    // was unhandled and failed the whole vitest run under load; the run's outcome is still read from "close" above.
    child.stdin.on("error", () => {});
    child.stdin.end("");
  });
}

/** Dates, times, numerics and bigints come back as their PostgreSQL text form, so expected outputs are host-independent. */
const TEXT_TYPES = [20, 1082, 1083, 1114, 1184, 1186, 1700];
const asText = Object.fromEntries(TEXT_TYPES.map((oid) => [oid, (v: string) => v]));
export const cell = (v: unknown) => (v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : String(v));

/** One PGlite for the file; each example gets a freshly recreated public schema, and examples take turns. */
let pgPromise: Promise<PGlite> | undefined;
let tail: Promise<unknown> = Promise.resolve();
export function runSql(ex: ConceptExample): Promise<{ columns: string[]; rows: (string | null)[][] }> {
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
