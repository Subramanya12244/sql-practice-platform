// @vitest-environment node
// Phase 6 stage 3: the Python (pandas) transform path. The stage talks to a PyRuntime; in the browser that is the existing
// Pyodide runner (lib/pyRunner.ts). Here it is a CPython-backed adapter (DAILY_PYTHON, pandas installed) with the same
// contract: files written to the working directory, stdout returned, phase "code" / "timeout" / "stopped" on failure.
// Skipped, with the reason printed, when DAILY_PYTHON is not set.
import { PGlite } from "@electric-sql/pglite";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runPipeline } from "../site/lib/lab/runner";
import type { SqlDb } from "../site/lib/sqlRunner";
import { friendlyPyError } from "../site/lib/pyErrors";
import { buildStages, errorHelpTarget, loadScenario, recordableResults, type LoadedScenario, type PipelineRuntimes, type PyRuntime, type TransformOutput } from "../site/lib/lab/pipeline";
import { parsePythonOutput } from "../site/lib/lab/pipeline/stages";

const PY = process.env.DAILY_PYTHON;
if (!PY) console.warn("[siteLabPipelinePy] skipped: set DAILY_PYTHON to a Python with pandas to run the Python transform tests");

/** CPython stand-in for the Pyodide runner. */
function cpython(bin: string, limitMs = 30_000): PyRuntime & { stops: number } {
  let child: ChildProcess | null = null;
  let stopped = false;
  const rt = {
    stops: 0,
    limitMs,
    run(code: string, files: Record<string, string>, timeoutMs: number) {
      return new Promise<{ ok: boolean; stdout: string; error?: string; phase?: "code" | "timeout" | "stopped" }>((resolve) => {
        const dir = mkdtempSync(path.join(tmpdir(), "dfpipe-"));
        for (const [n, c] of Object.entries(files)) writeFileSync(path.join(dir, n), c);
        writeFileSync(path.join(dir, "main.py"), code);
        stopped = false;
        let out = "";
        let err = "";
        let timedOut = false;
        const p = spawn(bin, ["-I", "main.py"], { cwd: dir });
        child = p;
        const timer = setTimeout(() => ((timedOut = true), p.kill("SIGKILL")), timeoutMs);
        p.stdout.on("data", (d) => (out += d));
        p.stderr.on("data", (d) => (err += d));
        p.on("close", (codeNum) => {
          clearTimeout(timer);
          child = null;
          rmSync(dir, { recursive: true, force: true });
          if (timedOut) resolve({ ok: false, phase: "timeout", stdout: out, error: `Stopped after ${Math.round(timeoutMs / 1000)}s — check for an infinite loop.` });
          else if (stopped) resolve({ ok: false, phase: "stopped", stdout: out, error: "Stopped." });
          else if (codeNum !== 0) resolve({ ok: false, phase: "code", stdout: out, error: err.trim() });
          else resolve({ ok: true, stdout: out });
        });
      });
    },
    stop() {
      rt.stops++;
      stopped = true;
      child?.kill("SIGKILL");
    },
  };
  return rt;
}

let pg: PGlite;
const loaded: Record<string, LoadedScenario> = {};
// PGlite is only needed when the Python suite runs; booting and closing an unused one timed out the hook on a busy CI runner.
beforeAll(async () => {
  if (!PY) return;
  pg = new PGlite();
  for (const id of ["orders", "shipments", "transactions"]) loaded[id] = await loadScenario(id);
}, 60_000);
afterAll(async () => pg?.close(), 60_000);

const rt = (py: PyRuntime): PipelineRuntimes => ({ sql: { db: async () => pg as unknown as SqlDb }, python: py });
const py = (l: LoadedScenario, code: string) => ({ transform: { lang: "python" as const, code }, analyse: l.scenario.analyse.reference });

describe("harness output parsing (no Python needed)", () => {
  it("takes the last marked line and keeps what the learner printed", () => {
    const mark = "\u001eDFTRACE\u001eDFPIPE";
    const r = parsePythonOutput(`hello\n${mark}{"columns":["a"],"rows":[[1],[null]]}\nbye\n`);
    expect(r.table).toEqual({ columns: ["a"], rows: [[1], [null]] });
    expect(r.printed).toBe("hello\nbye");
    expect(parsePythonOutput("no table").table).toBeNull();
  });
});

describe.skipIf(!PY)("Python transform through a CPython-backed adapter", () => {
  it.each(["orders", "shipments", "transactions"])("%s: the reference pandas transform passes every stage", async (id) => {
    const l = loaded[id];
    const res = await runPipeline(buildStages(l, py(l, l.scenario.reference.python), rt(cpython(PY!))), l.sample, { runId: `py${id}` });
    expect(res.map((r) => [r.stage, r.status, r.report?.checks.filter((c) => !c.ok).map((c) => c.id) ?? [], r.error?.message ?? null])).toEqual([
      ["extract", "passed", [], null],
      ["validate", "passed", [], null],
      ["transform", "passed", [], null],
      ["load", "passed", [], null],
      ["analyse", "passed", [], null],
    ]);
    expect((res[2].output as TransformOutput).lang).toBe("python");
    console.info(`[pipeline-py] ${id}: transform ${Math.round(res[2].durationMs)} ms (CPython + pandas start included)`);
  }, 60_000);

  // Review B1: the starter, head(1) and a strip-only half repair (decimal commas left) all fail Transform on its result checks.
  it.each(["orders", "shipments", "transactions"])("%s: the starter, head(1) and a strip-only pandas transform fail Transform", async (id) => {
    const l = loaded[id];
    const stripOnly = l.scenario.reference.python.split("\n").filter((line) => !line.includes('.str.replace(",", "."')).join("\n");
    expect(stripOnly).not.toBe(l.scenario.reference.python);
    for (const [label, code, fails] of [
      ["starter", l.scenario.starter.python, ["rows"]],
      ["head1", `${l.scenario.reference.python}result = result.head(1)\n`, ["row-count", "rows"]],
      ["striponly", stripOnly, ["rows"]],
    ] as const) {
      const res = await runPipeline(buildStages(l, py(l, code), rt(cpython(PY!))), l.sample, { runId: `py${label}` });
      expect([label, res.map((r) => r.status)]).toEqual([label, ["passed", "passed", "failed", "idle", "idle"]]);
      expect([label, res[2].report!.checks.filter((c) => !c.ok).map((c) => c.id)]).toEqual([label, fails]);
      expect(res[2].report!.checks.find((c) => c.id === "rows")!.samples!.length).toBeGreaterThan(0);
    }
  }, 120_000);

  it("a Python error is a code failure with a mistake category and existing help", async () => {
    const l = loaded.orders;
    const res = await runPipeline(buildStages(l, py(l, 'import pandas as pd\nprint("checking")\ndf = pd.read_csv("orders_raw.csv", dtype=str)\nresult = df["no_such_column"]\n'), rt(cpython(PY!))), l.sample, { runId: "pyerr" });
    expect([res[2].status, res[2].error?.phase, res[2].error?.kind]).toEqual(["failed", "code", "dicts"]);
    const help = errorHelpTarget(res[2], "python");
    expect(help).toMatchObject({ engine: "python", kind: "dicts" });
    expect(friendlyPyError(help!.message)).toMatch(/KeyError/);
    const missing = await runPipeline(buildStages(l, py(l, "x = 1\n"), rt(cpython(PY!))), l.sample, { runId: "pynores" });
    expect([missing[2].error?.kind, missing[2].error?.message]).toEqual(["names", expect.stringMatching(/result/)]);
  }, 60_000);

  it("an infinite loop is stopped by the runtime limit (kind timeout)", async () => {
    const l = loaded.orders;
    const res = await runPipeline(buildStages(l, py(l, "while True:\n    pass\n"), rt(cpython(PY!, 2500))), l.sample, { runId: "pyloop" });
    expect([res[2].status, res[2].error?.phase, res[2].error?.kind]).toEqual(["failed", "code", "timeout"]);
    expect(res[3]).toMatchObject({ status: "idle", blockedBy: "transform" });
  }, 30_000);

  it("cancel kills the running Python process (kind cancelled, not recorded)", async () => {
    const l = loaded.orders;
    const py3 = cpython(PY!);
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 300);
    const t0 = Date.now();
    const res = await runPipeline(buildStages(l, py(l, "import time\ntime.sleep(30)\n"), rt(py3)), l.sample, { runId: "pycancel", signal: ctrl.signal });
    expect(Date.now() - t0).toBeLessThan(5000);
    expect([res[2].status, res[2].error?.kind]).toEqual(["failed", "cancelled"]);
    expect(py3.stops).toBe(1);
    expect(recordableResults(res).some((r) => r.stage === "transform")).toBe(false);
  }, 30_000);
});
